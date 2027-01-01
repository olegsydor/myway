"""Run on the quarantined drill DB using the pinned backend, never on production."""
import asyncio
import contextlib
import io
import os
import secrets
import sys
from types import SimpleNamespace

import httpx
import asyncpg
from app.commands import auth as operator
from app.core.security import hash_password, digest
from app.core.database import engine
from app.main import app, settings

stage = 'guard'


def check(ok):
    if not ok:
        raise RuntimeError


async def exercise():
    global stage
    check(settings.postgres_db == 'myway_cp5_drill' and settings.postgres_host == '127.0.0.1'
          and settings.postgres_user == 'myway_runtime' and settings.is_production
          and not settings.registration_enabled)
    seed = os.environ['DRILL_SEED']
    # External synthetic decisions. Unknown real identities always stay blocked.
    emails = [f'cp5-{seed[:16]}-{i}@example.com' for i in range(5)]
    old, oldsession, oldtoken = (seed + x for x in ('password','session','token'))
    db = await asyncpg.connect(user=settings.postgres_user, database=settings.postgres_db,
                               password=settings.postgres_password,host='127.0.0.1')
    check(await db.fetchval("select current_setting('cp5.isolated', true)") == 'yes')
    if sys.argv[1]=='seed':
        stage='seed'
        async with db.transaction():
            encoded=await hash_password(old)
            users=[]
            for address in emails:
                users.append(await db.fetchval("""insert into users(email,email_normalized,display_name,
                    password_hash,email_verified_at) values ($1,$1,'CP5 fixture',$2,now()) returning id""",
                    address,encoded))
            await db.execute("""insert into auth_sessions(user_id,token_hash,csrf_token,created_at,
                last_seen_at,absolute_expires_at) values($1,$2,$3,now(),now(),now()+interval '1 day')""",
                users[0],digest(oldsession),secrets.token_hex(20))
            await db.execute("""insert into auth_action_tokens(user_id,token_hash,purpose,created_at,expires_at)
                values ($1,$2,'reset_password',now(),now()+interval '1 hour')""",users[0],digest(oldtoken))
            await db.execute("""insert into nodes(user_id,node_type_id,display_name,properties)
                select $1,id,'delete-fixture','{}' from node_types where code='person'""",users[3])
            check(await db.fetchval('select count(*) from nodes where user_id=$1',users[3])==1)
        await db.close()
        return

    stage='quarantine'
    check(sys.argv[1]=='check')
    users=[await db.fetchval('select id from users where email_normalized=$1',x) for x in emails]
    check(None not in users and len(set(users))==5)
    check(await db.fetchval("""select not exists(select from users where status <> 'blocked'
        or password_hash is not null or email_verified_at is not null or blocked_until is not null
        or activation_allowed) and not exists(select from auth_sessions)
        and not exists(select from auth_action_tokens)"""))
    # Only the synthetic tombstone may be reconciled here. Never run global purge.
    stage='synthetic_deletion'
    async with db.transaction():
        await db.execute('delete from edges where user_id=$1',users[3])
        check(await db.execute('delete from users where id=$1 and email_normalized=$2',
                               users[3],emails[3])=='DELETE 1')
        for table in ('nodes','edges','layouts','layout_node_positions','layout_annotations',
                      'auth_sessions','auth_action_tokens','entitlement_grants'):
            check(not await db.fetchval(f'select exists(select from {table} where user_id=$1)',users[3]))

    origin=settings.public_origin
    def client():
        return httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url=origin,
                                 headers={'Origin':origin},trust_env=False)
    async def csrf(c):
        c.headers['X-CSRF-Token']=(await c.get('/auth/csrf')).json()['csrf_token']
    async def login(c,i,pw):
        await csrf(c)
        res=await c.post('/auth/login',json={'email':emails[i],'password':pw})
        if res.status_code==200:
            check(res.json()['user']['id']==users[i])
            c.headers['X-CSRF-Token']=res.json()['csrf_token']
        return res.status_code

    stage='old_credentials'
    async with client() as c:
        check((await c.get('/health')).json()['database']=='ok')
        c.cookies.set(settings.session_cookie,oldsession)
        check((await c.get('/auth/me')).status_code==401)
        c.cookies.clear()
        await csrf(c)
        check((await c.post('/auth/password/reset',json={'token':oldtoken,'password':old})).status_code==400)
        for i in (0,2,3,4):
            check(await login(c,i,old)==401)
    # Two independently allowed fixtures. Intercept only mail delivery, never auth.
    issued={}
    async def capture(email,purpose,token):
        check(email in emails[:2] and purpose=='verify_email')
        issued[email]=token
        return True
    operator.send_action=capture
    async with client() as a,client() as b:
        for i,c in enumerate((a,b)):
            stage='bootstrap'
            with contextlib.redirect_stdout(io.StringIO()):
                for action in ('unblock','bootstrap'):
                    await operator.run(SimpleNamespace(action=action,user_id=users[i],email=emails[i]))
            await csrf(c)
            new=secrets.token_urlsafe(30)
            stage='activation'
            check((await c.post('/auth/email/verify',json={'token':issued[emails[i]],'password':new})).status_code==204)
            check(await login(c,i,old)==401)
            check(await login(c,i,new)==200)
        stage='nodes'
        nt=next(x['id'] for x in (await a.get('/node-types')).json() if x['code']=='person')
        et=next(x['id'] for x in (await a.get('/edge-types')).json() if x['code']=='connected_to')
        ids=[]
        for label in ('Example A','Example B'):
            res=await a.post('/nodes',json=dict(node_type_id=nt,display_name=label))
            check(res.status_code==201)
            ids.append(res.json()['id'])
        stage='edge'
        res=await a.post('/edges',json=dict(edge_type_id=et,source_node_id=ids[0],target_node_id=ids[1]))
        check(res.status_code==201)
        stage='layout'
        positions=[dict(node_id=n,x=10*j,y=-10) for j,n in enumerate(ids)]
        layout=await a.post('/layouts',json=dict(name='CP5 drill',positions=positions))
        check(layout.status_code==201)
        path='/layouts/'+str(layout.json()['id'])
        check((await a.get(path)).json()['positions']==positions)
        stage='graph'
        graph=(await a.get('/graph')).json()
        check({x['id'] for x in graph['nodes']}==set(ids) and len(graph['edges'])==1)
        stage='tenant'
        check((await b.get(path)).status_code==404 and
              (await b.get('/nodes/'+str(ids[0]))).status_code==404)
        check((await b.get('/graph')).json()['meta']==dict(nodes_count=0,edges_count=0))
    check(await db.fetchval("""select not exists(select from users where id not in ($1,$2)
        and (status <> 'blocked' or password_hash is not null or activation_allowed))""",*users[:2]))
    await db.close()
    await engine.dispose()


if __name__=='__main__':
    try:
        asyncio.run(exercise())
    except Exception as e:
        print('STOP',stage,type(e).__name__,flush=True)
        sys.exit(1)
    print('PASS',sys.argv[1],flush=True)
