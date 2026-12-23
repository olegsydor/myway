"""CP5.3.2 disposable fixture runner. No production inputs or storage operations."""
import argparse
import hashlib
import io
import os
from pathlib import Path
import re
import subprocess
import tarfile
import tempfile


class Reject(Exception):
    pass


def require(ok):
    if not ok:
        raise Reject()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def cli(argv, data=b''):
    result = subprocess.run(argv, input=data, capture_output=True, timeout=30,
                            env={'PATH': '/usr/bin:/bin', 'LC_ALL': 'C'})
    if result.returncode != 0 and result.returncode != 1:
        raise OSError()
    require(result.returncode == 0)
    return result.stdout


class Profile:
    def __init__(self, directory):
        root = Path(directory).resolve(strict=True)
        self.age = str(root / 'age')
        self.keygen = str(root / 'age-keygen')
        versions = [cli([exe, '--version']).strip().removeprefix(b'v')
                    for exe in (self.age, self.keygen)]
        require(versions[0] == versions[1] and
                versions[0] in (b'1.1.1', b'1.3.1', b'1.4.0'))
        self.version = versions[0].decode()

    def generate(self, path):
        opts = ['-pq=false'] if self.version in ('1.3.1', '1.4.0') else []
        cli([self.keygen, *opts, '-o', str(path)])
        require(path.stat().st_mode & 0o077 == 0)
        return self.derive(path)

    def derive(self, path):
        key = cli([self.keygen, '-y', str(path)]).rstrip(b'\n')
        require(re.fullmatch(rb'age1[023456789acdefghjklmnpqrstuvwxyz]{58}', key))
        return key.decode('ascii')

    def encrypt(self, recipient, data):
        return cli([self.age, '-r', recipient], data)

    def decrypt(self, identity, data):
        return cli([self.age, '-d', '-i', str(identity)], data)


def seal(tool, registry, key_id, recipient, source, expected, dest, verify):
    """Publish only a complete local synthetic candidate. No backup success state."""
    require(re.fullmatch(r'myway-backup-key-[0-9]{3}', key_id))
    require(re.fullmatch(r'age1[023456789acdefghjklmnpqrstuvwxyz]{58}', recipient))
    require(registry.get(key_id) == recipient)
    data = b''.join(source)
    require(data and digest(data) == expected)
    encrypted = tool.encrypt(recipient, data)
    require(encrypted.startswith(b'age-encryption.org/v1\n-> X25519 '))
    record = (key_id, recipient, len(encrypted), digest(encrypted))
    verify(record, encrypted)  # independent synthetic reader, before publication
    with tempfile.NamedTemporaryFile(dir=dest.parent) as partial:
        require(partial.write(encrypted) == len(encrypted))
        partial.flush()
        os.fsync(partial.fileno())
        require(Path(partial.name).read_bytes() == encrypted)
        os.link(partial.name, dest)  # same filesystem, never replace a prior run
    return record


def recover(tool, registry, record, identity, data, expected):
    key_id, recipient, size, checksum = record
    require(registry.get(key_id) == recipient == tool.derive(identity))
    require(len(data) == size and digest(data) == checksum)
    require(digest(tool.decrypt(identity, data)) == expected)


def rejects(action):
    try:
        action()
    except Reject:
        return
    raise Reject()


def kit(writer, reader, root):
    # Only age reads the private terminal. Never provide a real phrase here.
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode='w') as archive:
        entry = tarfile.TarInfo('synthetic.txt')
        entry.size = 4
        archive.addfile(entry, io.BytesIO(b'test'))
    payload = stream.getvalue()
    print('Synthetic kit only. Enter a nonempty disposable phrase twice, then repeat it.', flush=True)
    target = root / 'myway-secret-recovery-kit.tar.age'
    cli([writer.age, '-p', '-o', str(target)], payload)
    blob = target.read_bytes()
    require(blob.startswith(b'age-encryption.org/v1\n-> scrypt '))
    require(cli([reader.age, '-d'], blob) == payload)
    print('Enter a different disposable phrase for rejection.', flush=True)
    rejects(lambda: cli([reader.age, '-d'], blob))


def exercise(writer, reader, root, interactive):
    identity, other = root / 'first', root / 'other'
    recipient = reader.generate(identity)
    require(writer.derive(identity) == recipient)
    require(reader.generate(other) != recipient)
    key_id = 'myway-backup-key-001'
    registry = {key_id: recipient}
    fixture = bytes(range(256)) * 1025
    expected = digest(fixture)
    dest = root / 'fixture.age'
    def verify(record, encrypted):
        recover(reader, registry, record, identity, encrypted, expected)

    record = seal(writer, registry, key_id, recipient, [fixture], expected, dest, verify)
    blob = dest.read_bytes()
    recover(reader, registry, record, identity, blob, expected)
    print('PASS binding round-trip integrity')
    rejects(lambda: reader.decrypt(other, blob))
    for damaged in (blob[:-1], blob[:-1] + bytes([blob[-1] ^ 1])):
        rejects(lambda: recover(reader, registry, record, identity, damaged, expected))
        rejects(lambda: reader.decrypt(identity, damaged))
    print('PASS wrong-key truncation corruption')
    if interactive:
        kit(writer, reader, root)
        print('PASS kit round-trip wrong-phrase')


def main():
    parser = argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument('writer_bin')
    parser.add_argument('reader_bin', nargs='?')
    parser.add_argument('--kit', action='store_true')
    args = parser.parse_args()
    os.umask(0o077)
    try:
        writer = Profile(args.writer_bin)
        reader = Profile(args.reader_bin) if args.reader_bin else writer
        print('Profiles', writer.version, reader.version)
        if not args.kit:
            print('SKIP interactive kit')
        with tempfile.TemporaryDirectory(prefix='myway-synthetic-') as tmp:
            exercise(writer, reader, Path(tmp), args.kit)
        print('PASS cleanup')
    except (OSError, Reject, subprocess.SubprocessError, KeyboardInterrupt):
        print('FAIL synthetic validation incomplete')
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
