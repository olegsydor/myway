import io
import tempfile
from pathlib import Path
import json
import unittest
from unittest.mock import patch
from scripts import cp5_drill as d


class DrillTests(unittest.TestCase):
    def test_schema(self):
        users=b'-- Name: users; Type: TABLE; Schema: public; Owner: myway_migrate\nCREATE TABLE public.users (\n x int,\n y text,\n CONSTRAINT ck_users_status CHECK (x>0)\n);\n'
        nodes=b'-- Name: nodes; Type: TABLE; Schema: public; Owner: myway_migrate\nCREATE TABLE public.nodes (id int);\n'
        d.compare_sections(b'\\restrict x\n'+users+nodes,nodes+users+b'\\unrestrict y\n')
        for change in [users, users+nodes.replace(b'int',b'text'),(users+nodes).replace(b'x>0',b'x>=0'),
                       (users+nodes).replace(b'x int,\n y text,',b'y text,\n x int,')]:
            with self.assertRaises(RuntimeError):
                d.compare_sections(users+nodes,change)

    def test_acl(self):
        rows=[json.dumps([k,'test',1,1,2,'SELECT',False]).encode() for k in
              ['schema','database','r','S','column','default']]
        ref=b'\n'.join(rows)
        d.compare_acl(ref,b'\n'.join(reversed(rows)))
        for altered in [ref.replace(b'SELECT',b'DELETE',1),ref.replace(b'false',b'true',1),
                        b'\n'.join(rows[:-1]),ref+b'\n'+rows[0].replace(b', 2,',b', 0,')]:
            with self.assertRaises(RuntimeError):
                d.compare_acl(ref,altered)

    def test_diagnostic_redaction(self):
        ref=b'-- Name: users; Type: TABLE; Schema: public; Owner: myway_migrate\nCREATE TABLE public.users (id int);'
        with patch.object(d.sys,'stdout',io.StringIO()) as out, self.assertRaises(RuntimeError):
            d.compare_sections(ref,ref+b'\n-- Name: forbidden; Type: TABLE; Schema: public; Owner: myway_migrate\nSECRET')
        self.assertNotIn('SECRET',out.getvalue())
        self.assertNotIn('forbidden',out.getvalue())

    def test_rpo(self):
        r=d.reader.FIRST
        self.assertEqual(d.age_at(r['snapshot']+21601,r),21601)
        for t in (r['snapshot']-1,r['until_ms']//1000+1):
            with self.assertRaises(RuntimeError):
                d.age_at(t,r)

    def test_cleanup_scope(self):
        def commands(*args):
            if args[0]=='rm':
                self.assertEqual(args,('rm','-fv','unit'))
                return b''
            self.assertEqual(args[-1],'label=myway.cp5.drill=fixture')
            return b'unit' if run.call_count==1 else b''
        with patch.object(d,'docker',side_effect=commands) as run:
            d.cleanup('myway.cp5.drill=fixture')
            self.assertEqual(run.call_count,6)

    def test_failed_drill_cleanup(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(d,'BASE',Path(tmp)), \
             patch.object(d,'docker',side_effect=[b'desktop-linux',b'amd64',b'amd64',b'amd64']), \
             patch.object(d,'exercise',side_effect=RuntimeError('sensitive message')), \
             patch.object(d,'cleanup') as clean,patch.object(d,'digest',side_effect=[d.PIN,d.READER_SHA]), \
             patch.object(d,'IDENTITY',Path(__file__)),patch.object(d.sys,'argv',['x','--run']), \
             patch.object(d.sys,'stdin') as stdin,patch.object(d.sys,'stdout',io.StringIO()) as out, \
             patch.object(d.resource,'setrlimit'),patch.object(d.signal,'signal'), \
             patch.dict(d.os.environ,{'DOCKER_HOST':'','DOCKER_CONTEXT':''}), \
             patch.object(d.time,'time',return_value=d.reader.FIRST['snapshot']+60):
            stdin.isatty.return_value=True
            out.isatty=lambda:True
            with self.assertRaises(SystemExit):
                d.main()
            clean.assert_called_once()
            record=json.loads(next(Path(tmp).glob('*.json')).read_text())
            self.assertTrue(record['cleanup'])
            self.assertFalse(record['checks_passed'])
            self.assertNotIn('sensitive message',out.getvalue())
