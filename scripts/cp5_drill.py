"""Operator-run private restore drill. No production connection, UI, or message delivery."""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import resource
import secrets
import signal
import subprocess as sp
import sys
import tempfile
import time

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import cp5_reader as reader
from cp5_producers import BASE, ARCHIVE, IMAGE, PIN
from cp5_backup import digest

PG='postgres:17@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9'
APP='sha256:15e5afda42fa194cec511cef3255fcc03a14367a518b2c79e34d49a95b5ec0aa'
DB='myway_cp5_drill'
REF='myway'
READER=reader.OUT/'reader.json.age'
IDENTITY=BASE/'cp5.3/myway-backup-key-001/identity.age'
READER_SHA='e3c4c963eec7edb7f853f0c2afca5f54b4f50035a315d3760cef9c660dabec44'
COMMON=['--pull=never','--platform','linux/amd64','--read-only','--log-driver=none',
        '--cap-drop=ALL','--security-opt=no-new-privileges','--ulimit','core=0',
        '--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777']
phase='init'


def check(value):
    if not value:
        raise RuntimeError('guard')


def mark(label):
    global phase
    phase=label
    print('CP5',label,flush=True)


def docker(*args,data=None,timeout=120,tty=False):
    # Raw output, including errors, must not appear in operator logs.
    result=sp.run(['docker',*args],input=data,stdout=None if tty else sp.PIPE,
                  stderr=None if tty else sp.DEVNULL,timeout=timeout,check=True)
    return result.stdout


def age_at(incident,receipt):
    age=incident-receipt['snapshot']
    check(age>=0 and incident*1000 < receipt['until_ms'])
    return age


def schema_sections(raw):
    # Compare complete objects after equivalent PG17 dump/restore paths, not sorted SQL lines.
    sections={}
    current='header'
    for line in raw.splitlines():
        if line.startswith(b'-- Name: '):
            current=line.decode('utf-8')
        if not line or line.startswith((b'--',b'\\restrict ',b'\\unrestrict ')):
            continue
        sections.setdefault(current,[]).append(line)
    return {key:hashlib.sha256(b'\n'.join(lines)).digest() for key,lines in sections.items()}


def compare_sections(ref,actual):
    expected,found=schema_sections(ref),schema_sections(actual)
    check(expected and b'CREATE TABLE public.users' in ref and b'CREATE TABLE public.users' in actual)
    diff=[key for key in sorted(expected.keys()|found.keys()) if expected.get(key)!=found.get(key)]
    if diff:
        print('Schema mismatch count:',len(diff),flush=True)
        for key in diff[:8]:
            # Report only names from the clean reference. Never emit target SQL.
            if key in expected and re.fullmatch(r'-- Name: [a-zA-Z0-9_ ]+; Type: [A-Z ]+; Schema: [a-z_-]+; Owner: [a-z_-]+',key):
                print(key,flush=True)
            else:
                print('Unrecognized object or header',flush=True)
        raise RuntimeError('schema mismatch')


def compare_acl(ref,actual):
    def unpack(raw):
        return {tuple(json.loads(line)) for line in raw.splitlines()}
    expected,found=unpack(ref),unpack(actual)
    check(expected and {'database','schema','column','r','S'} <= {row[0] for row in expected})
    if expected!=found:
        for kind in ('database','schema','column','r','S','default'):
            print('ACL',kind,'missing',sum(x[0]==kind for x in expected-found),
                  'extra',sum(x[0]==kind for x in found-expected),flush=True)
        raise RuntimeError('acl mismatch')


def cleanup(label):
    for _ in range(3):
        ids=docker('ps','-aq','--filter','label='+label).decode().split()
        if not ids:
            break
        for cid in ids:
            try:
                docker('rm','-fv',cid)
            except sp.CalledProcessError:
                pass
    for command in [('ps','-aq'),('volume','ls','-q'),('network','ls','-q')]:
        check(not docker(*command,'--filter','label='+label).strip())


def exercise(label,tmp,receipt):
    start=reader.FIRST
    mark('unlock-reader')
    box=docker('run','-d','--label',label,*COMMON,'--network','none',
        '--user',f'{os.getuid()}:{os.getgid()}','--tmpfs','/work:rw,exec,nosuid,nodev,size=256m,mode=1777',
        '--mount',f'type=bind,src={ARCHIVE},dst=/tools.tar.gz,readonly',
        '--mount',f'type=bind,src={IDENTITY},dst=/identity.age,readonly',
        '--mount',f'type=bind,src={READER},dst=/reader.age,readonly',
        IMAGE,'sleep','1200').decode().strip()
    print('Enter recovery passphrase A locally.',flush=True)
    docker('exec','-it',box,'bash','-ceu',"""
        umask 077
        mkdir /work/p
        cd /work/p
        tar -xzf /tools.tar.gz age/age
        echo "6626cb0c408c915ed7a0142e07a372407b7026acc851ae9850bdfed17f5707af  age/age" | sha256sum -c -
        age/age -d -o identity /identity.age
        age/age -d -i identity -o reader.json /reader.age
    """,timeout=300,tty=True)
    cfg=json.loads(docker('exec',box,'cat','/work/p/reader.json'))
    mark('independent-download')
    api,token=reader.session(cfg)
    del cfg
    archive=tmp/'snapshot.age'
    reader.download(api,token,start,archive)
    del token
    mark('decrypt')
    docker('exec','-i',box,'bash','-ceu',"""
        umask 077
        cd /work/p
        rm reader.json
        age/age -d -i identity -o database.dump
        rm identity
        test "$(head -c 5 database.dump)" = PGDMP
    """,data=archive.read_bytes())
    archive.unlink()
    mark('private-postgres')
    path='/var/lib/postgresql/data'
    pg=docker('run','-d','--label',label,*COMMON,'--network','none','--user','postgres',
        '--tmpfs',path+':rw,noexec,nosuid,nodev,size=768m,mode=1777','--entrypoint','bash',PG,
        '-ceu',"""
        umask 077
        export PGDATA=/var/lib/postgresql/data/private
        head -c 32 /dev/urandom | base64 > /tmp/initial
        initdb -U myway_admin --locale=en_US.utf8 --encoding=UTF8 --auth-local=trust --auth-host=scram-sha-256 --pwfile=/tmp/initial
        rm /tmp/initial
        exec postgres -k /tmp -c listen_addresses=127.0.0.1 -c cp5.isolated=yes -c log_statement=none
        """).decode().strip()
    info=json.loads(docker('inspect',pg))[0]
    check(info['HostConfig']['NetworkMode']=='none' and not info['HostConfig']['PortBindings'])
    check(path in info['HostConfig']['Tmpfs'] and not any(
        m['Type'] in ('bind','volume') for m in info['Mounts']))
    args=['-h','/tmp','-U','myway_admin']
    def sql(db,statement):
        return docker('exec','-i',pg,'psql','-X','-qAt','-v','ON_ERROR_STOP=1',*args,'-d',db,
                      data=statement.encode()).strip()
    for _ in range(60):
        try:
            if sql('postgres','SELECT 1;')==b'1':
                break
        except sp.CalledProcessError:
            time.sleep(0.5)
    else:
        raise RuntimeError('startup')
    runtime=secrets.token_hex(24)
    migrate=secrets.token_hex(24)
    seed=secrets.token_hex(18)
    roundtrip='cp5_reference_roundtrip'
    mark('roles-locale')
    sql('postgres',f"""
    CREATE ROLE myway_migrate LOGIN PASSWORD '{migrate}';
    CREATE ROLE myway_runtime LOGIN PASSWORD '{runtime}';
    CREATE DATABASE {REF} TEMPLATE template0;
    CREATE DATABASE {roundtrip} TEMPLATE template0;
    CREATE DATABASE {DB} TEMPLATE template0;
    """)
    for name in (REF,DB,roundtrip):
        sql(name,f"""REVOKE ALL ON DATABASE {name} FROM PUBLIC;
            GRANT CONNECT ON DATABASE {name} TO myway_migrate, myway_runtime;
            ALTER SCHEMA public OWNER TO myway_migrate;
            REVOKE ALL ON SCHEMA public FROM PUBLIC;
            GRANT USAGE ON SCHEMA public TO myway_runtime;""")
        check(sql(name,"""SELECT current_setting('server_version_num')='170012'
             AND datcollate='en_US.utf8' AND datctype='en_US.utf8' AND datlocprovider='c'
             AND datcollversion='2.41' AND datcollversion=pg_database_collation_actual_version(oid)
             FROM pg_database WHERE datname=current_database();""")==b't')
    def backend(action):
        ref=action in ('reference','acl')
        env=dict(APP_ENV='production',REGISTRATION_ENABLED='false',POSTGRES_HOST='127.0.0.1',
                 POSTGRES_DB=REF if ref else DB,POSTGRES_USER='myway_migrate' if ref else 'myway_runtime',
                 POSTGRES_PASSWORD=migrate if ref else runtime,AUTH_SECRET=auth_secret,DRILL_SEED=seed,
                 PUBLIC_ORIGIN='https://drill.invalid',SMTP_STARTTLS='true',SMTP_HOST='127.0.0.1',
                 SMTP_USERNAME='cp5',SMTP_PASSWORD=secrets.token_hex(16),SMTP_PORT='1')
        opts=[arg for k,v in env.items() for arg in ('-e',k+'='+v)]
        cmd=['-B','-m','alembic','upgrade','head'] if ref else ['-B','-',action]
        if action=='acl':
            cmd=['-B','-m','app.commands.database_acl']
        src=None if ref else (ROOT/'deploy/cp5-functional.py').read_bytes()
        result=sp.run(['docker','run','--rm','-i','--label',label,*COMMON,'--network','container:'+pg,
                       *opts,'--entrypoint','python',APP,*cmd],input=src,capture_output=True,timeout=150)
        if result.returncode:
            for err in (b'InsufficientPrivilegeError',b'UndefinedColumnError',b'UndefinedTableError',
                        b'InvalidPasswordError',b'IntegrityError',b'UniqueViolationError',b'PermissionError',
                        b'ValidationError',b'ModuleNotFoundError',b'ConnectionRefusedError'):
                if err in result.stderr:
                    print('Diagnostic:',err.decode(),flush=True)
            for line in result.stdout.splitlines():
                if re.fullmatch(rb'STOP [a-z_]{1,35} [a-zA-Z]{1,50}',line):
                    print(line.decode(),flush=True)
            raise RuntimeError('backend')
        if not ref:
            check(result.stdout.strip().endswith(('PASS '+action).encode()))
    auth_secret=secrets.token_hex(32)
    mark('reference-migrations')
    backend('reference')
    mark('reference-roundtrip')
    # Round-trip the clean reference through exactly the same parser as the real archive.
    # Preserve the migrated reference separately for an independent privilege comparison.
    reference=docker('exec',pg,'pg_dump',*args,'-d',REF,'--format=custom','--schema-only')
    restore=['pg_restore',*args,'--exit-on-error','--single-transaction','--no-owner',
             '--no-privileges','--role=myway_migrate']
    docker('exec','-i',pg,*restore,'-d',roundtrip,data=reference)
    mark('restore')
    with sp.Popen(['docker','exec',box,'cat','/work/p/database.dump'],stdout=sp.PIPE,stderr=sp.DEVNULL) as src:
        try:
            sp.run(['docker','exec','-i',pg,*restore,'-d',DB],stdin=src.stdout,stdout=sp.DEVNULL,
                   stderr=sp.DEVNULL,check=True,timeout=180)
            src.stdout.close()
            check(src.wait(timeout=15)==0)
        finally:
            if src.poll() is None:
                src.kill()
    docker('rm','-fv',box)
    mark('schema-objects')
    def schema(db):
        return docker('exec',pg,'pg_dump',*args,'-d',db,'--schema-only','--no-privileges','--schema=public')
    compare_sections(schema(roundtrip),schema(DB))
    mark('owners-and-counts')
    check(sql(DB,"""SELECT count(*) FILTER (WHERE relkind='r')=13 AND
              count(*) FILTER (WHERE relkind='S')=9 AND bool_and(relowner='myway_migrate'::regrole)
              FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','S');""")==b't')
    check(sql(DB,"SELECT version_num FROM public.alembic_version;")==b'a24b01e4b901')
    mark('acl-reconcile')
    # The release command requires current_database() = myway. Rename only in this disposable cluster.
    pristine='cp5_pristine'
    sql('postgres',f'ALTER DATABASE {REF} RENAME TO {pristine}; ALTER DATABASE {DB} RENAME TO {REF};')
    backend('acl')
    sql('postgres',f'ALTER DATABASE {REF} RENAME TO {DB};')
    mark('acl-compare')
    privileges=(ROOT/'deploy/cp5-privileges.sql').read_text()
    compare_acl(sql(pristine,privileges),sql(DB,privileges))
    print('Schema, ownership and ACL PASS',flush=True)
    mark('sequences')
    sql(DB,"""DO $$
    DECLARE rec record; next_id bigint; max_id bigint;
    BEGIN
    FOR rec IN SELECT c.relname AS tbl,pg_get_serial_sequence(format('public.%I',c.relname),'id') AS seq
        FROM pg_class c JOIN pg_attribute a ON c.oid=a.attrelid
        WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' AND a.attname='id' AND NOT a.attisdropped
    LOOP
        IF rec.seq IS NOT NULL THEN
            EXECUTE format('SELECT last_value + is_called::int FROM %s',rec.seq) INTO next_id;
            EXECUTE format('SELECT max(id) FROM public.%I',rec.tbl) INTO max_id;
            IF next_id <= max_id THEN RAISE EXCEPTION 'sequence behind'; END IF;
        END IF;
    END LOOP;
    END $$;""")
    mark('synthetic-fixtures')
    backend('seed')
    mark('tenant-integrity-quarantine')
    sql(DB,(ROOT/'deploy/cp5-drill.sql').read_text())
    mark('account-and-api-checks')
    backend('check')
    mark('functional-checks-passed')
    receipt['technical_seconds']=round(time.monotonic()-receipt.pop('_start'),2)


def main():
    os.umask(0o077)
    if sys.argv[1:]==['--cleanup'] and sys.stdin.isatty():
        ident=input('Drill ID (16 hex characters): ').strip()
        check(re.fullmatch('[0-9a-f]{16}',ident) and docker('context','show').strip()==b'desktop-linux')
        cleanup('myway.cp5.drill='+ident)
        print('No drill resources remain for',ident)
        return
    resource.setrlimit(resource.RLIMIT_CORE,(0,0))
    check(sys.stdin.isatty() and sys.stdout.isatty() and sys.argv[1:]==['--run'])
    check(docker('context','show').strip()==b'desktop-linux' and
          not os.environ.get('DOCKER_HOST') and not os.environ.get('DOCKER_CONTEXT'))
    check(digest(ARCHIVE)==PIN and digest(READER)==READER_SHA and IDENTITY.is_file())
    mark('image-check')
    for image in [APP,PG,IMAGE]:
        check(docker('image','inspect','--format','{{.Architecture}}',image).strip()==b'amd64')
    ident=secrets.token_hex(8)
    label='myway.cp5.drill='+ident
    start=time.monotonic()
    now=int(time.time())
    age=age_at(now,reader.FIRST)
    report=dict(id=ident,incident_utc=dt.datetime.fromtimestamp(now,dt.timezone.utc).isoformat(),incident_epoch=now,age_seconds=age,rpo_target_seconds=21600,
                rpo_met=age<=21600,version=reader.FIRST['version'],_start=start)
    print('DRILL',ident,'snapshot age (s)',age,flush=True)
    signal.signal(signal.SIGTERM,lambda *_:sys.exit(1))
    ok=False
    try:
        with tempfile.TemporaryDirectory(dir=BASE,prefix='drill-') as folder:
            exercise(label,Path(folder),report)
        ok=True
    except (Exception,KeyboardInterrupt) as e:
        print('STOP',phase,type(e).__name__,flush=True)
    finally:
        report.pop('_start',None)
        report.update(checks_passed=ok,phase=phase,cleanup=False)
        try:
            cleanup(label)
            report['cleanup']=True
        finally:
            report['total_seconds']=round(time.monotonic()-start,2)
            reader.ops.save(BASE/('drill-'+ident+'.json'),json.dumps(report,indent=2).encode())
            print(json.dumps(report),flush=True)
    if not ok or not report['cleanup']:
        sys.exit(1)
    print('CP5 ISOLATED RESTORE PASS' if report['rpo_met'] else 'RESTORE PASS / RPO EXCEEDED')


if __name__=='__main__':
    try:
        main()
    except Exception as e:
        sys.exit('STOP '+phase+' '+type(e).__name__+'. Verify cleanup if a drill ID was printed.')
