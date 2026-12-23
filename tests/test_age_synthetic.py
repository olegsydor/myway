"""Control-flow tests only. Stand-ins do not implement or qualify cryptography."""
import contextlib
import io
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import Mock, patch

from scripts import age_synthetic as runner


class Controls(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.dest = self.root / 'fixture.age'
        self.key = 'age1' + 'q' * 58
        self.kid = 'myway-backup-key-001'
        self.registry = {self.kid: self.key}
        self.tool = Mock()
        self.blob = b'age-encryption.org/v1\n-> X25519 fixture'
        self.tool.encrypt.return_value = self.blob
        self.tool.derive.return_value = self.key
        self.tool.decrypt.return_value = b'complete'
        self.expected = runner.digest(b'complete')

    def publish(self, source=(b'complete',), recipient=None):
        def verify(record, data):
            runner.recover(self.tool, self.registry, record, 'fixture', data, self.expected)
        return runner.seal(self.tool, self.registry, self.kid, recipient or self.key,
                           source, self.expected, self.dest, verify)

    def tearDown(self):
        self.assertEqual(list(self.root.iterdir()), [])

    def test_bad_binding(self):
        for value in ['age1' + 'z' * 58, 'age1pq1bad', self.key + '\n', 'ssh-test']:
            with self.assertRaises(runner.Reject):
                self.publish(recipient=value)
        self.tool.encrypt.assert_not_called()

    def test_failed_producer(self):
        def broken():
            yield b'complete'
            raise OSError()
        with self.assertRaises(OSError):
            self.publish(broken())
        with self.assertRaises(runner.Reject):
            self.publish([b'prefix'])
        self.tool.encrypt.assert_not_called()

    def test_incomplete_output(self):
        for output in [b'', b'bad', self.blob[:-1]]:
            self.tool.encrypt.return_value = output
            self.tool.decrypt.side_effect = runner.Reject()
            with self.assertRaises(runner.Reject):
                self.publish()

    def test_wrong_plaintext(self):
        self.tool.decrypt.return_value = b'prefix'
        with self.assertRaises(runner.Reject):
            self.publish()

    def test_failed_writer(self):
        for name in ['fsync', 'link']:
            with patch.object(runner.os, name, side_effect=OSError()):
                with self.assertRaises(OSError):
                    self.publish()

    def test_no_overwrite(self):
        record = self.publish()
        with self.assertRaises(FileExistsError):
            self.publish()
        self.assertEqual(self.dest.read_bytes(), self.blob)
        self.dest.unlink()
        self.tool.decrypt.reset_mock()
        with self.assertRaises(runner.Reject):
            runner.recover(self.tool, self.registry, record, 'fixture',
                           self.blob[:-1] + b'x', self.expected)
        self.tool.decrypt.assert_not_called()

    def test_failed_cli_no_diagnostics(self):
        out = io.StringIO()
        result = subprocess.CompletedProcess([], 1, self.blob, b'private-marker')
        with patch.object(subprocess, 'run', return_value=result), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            self.tool.encrypt.side_effect = lambda key, data: runner.cli(['age'], data)
            with self.assertRaises(runner.Reject):
                self.publish()
        self.assertEqual(out.getvalue(), '')

    def test_profiles(self):
        for version in [b'1.1.1', b'1.3.1', b'1.4.0', b'unknown']:
            with patch.object(runner, 'cli', return_value=version) as command:
                if version == b'unknown':
                    with self.assertRaises(runner.Reject):
                        runner.Profile(self.root)
                    continue
                profile = runner.Profile(self.root)
                with self.assertRaises(FileNotFoundError):
                    profile.generate(self.dest)
                self.assertEqual('-pq=false' in command.call_args.args[0],
                                 version != b'1.1.1')
