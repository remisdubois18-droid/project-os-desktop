import copy
import importlib.util
import io
import json
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest
import warnings
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('evidence', ROOT/'tools/inspect_windows_evidence.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
SHA='a'*40
H='b'*64

def one():
    return {'preparation.json': {'schema':'project-os-one-windows-preparation/1','stage':'OFFICIAL_ARCHIVES','status':'FAILED','productWindowsQualified':False,'sourceSha':SHA}}

def x4():
    return {
        'recipe.json': {'lockSha256':H,'runtimeSha256':H,'bootCaptured':False,'electron':'44.7.0','testAccountAdministrator':False,'jobClosed':True,'imageOS':'win22','childExitCode':1,'schemaVersion':1,'nativeOperations':'NOT_TESTED','sourceSha':SHA,'timedOut':False,'childPid':42,'osVersion':'10.0.20348.0','imageVersion':'20261004.326.1','nativeReason':'NO_RENDERER_NATIVE_INSTRUMENTATION_IN_AUTHORIZED_SCOPE','closedEnvironmentNames':['PATH','TEMP'],'testAccountCreated':True},
        'cleanup.json': {'schemaVersion':1,'recipeRootRemoved':True,'accountRemoved':True,'cleanupSucceeded':True},
        'infra-error.json': {'schemaVersion':1,'status':'INFRA_ERROR','stage':'REPORT','code':'REPORT_READ_FAILED','nativeOperations':'NOT_TESTED'},
        'standard-recipe.json': {'protocol':'project-os-standard-recipe/1','qualificationOnly':True,'recipe':'Extensions','sourceSha':SHA,'lockSha256':H,'runtimeSha256':H,'observedPreparerAdmin':True,'provisionedAccountAdministrator':False,'launchedPid':42,'observedChildToken':None,'identity':{'pidMatchesLaunched':False,'parentCreationTimeCompared':False},'childExitCode':1,'timedOut':False,'jobClosed':True,'cleanupSucceeded':True,'recipeRootRemoved':True,'accountRemoved':True,'status':'INCOMPLETE'}}

def pack(documents, compression=zipfile.ZIP_DEFLATED):
    data=io.BytesIO()
    with zipfile.ZipFile(data, 'w', compression=compression) as z:
        for name, value in documents.items():
            z.writestr(name, value if isinstance(value,(str,bytes)) else json.dumps(value))
    return data.getvalue()

class EvidenceTests(unittest.TestCase):
    def rejected(self, docs, kind='one', source=SHA):
        with self.assertRaises(m.EvidenceError): m.inspect(pack(docs),kind,source)
    def test_one_keeps_failure(self):
        r=m.inspect(pack(one()),'one',SHA)
        self.assertFalse(r['productWindowsQualified']); self.assertEqual(r['summary']['status'],'PREPARATION_FAILED')
    def test_extensions_never_infers_identity(self):
        r=m.inspect(pack(x4()),'extensions',SHA)
        self.assertEqual(r['summary']['standardAccountAttestation'],'MISSING'); self.assertFalse(r['productWindowsQualified'])
    def test_does_not_claim_root_cause(self):
        self.assertEqual(m.inspect(pack(x4()),'extensions',SHA)['summary']['rootCause'],'NOT_DETERMINED')
    def test_checksum_is_deterministic(self):
        data=pack(one()); self.assertEqual(m.inspect(data,'one',SHA),m.inspect(data,'one',SHA))
    def test_input_source_must_be_exact_sha(self): self.rejected(one(),source='not-sha')
    def test_source_mismatch(self): self.rejected(one(),source='c'*40)
    def test_unknown_member(self):
        d=one(); d['secret.txt']='do-not-print'; self.rejected(d)
    def test_traversal(self): self.rejected({'../preparation.json':next(iter(one().values()))})
    def test_backslash(self): self.rejected({'..\\preparation.json':next(iter(one().values()))})
    def test_absolute_path(self): self.rejected({'/preparation.json':next(iter(one().values()))})
    def test_both_one_aliases_are_ambiguous(self):
        d=one(); d['project-os-one-preparation/preparation.json']=d['preparation.json']; self.rejected(d)
    def test_single_prefixed_one_path(self):
        d={'project-os-one-preparation/preparation.json':next(iter(one().values()))}
        self.assertFalse(m.inspect(pack(d),'one',SHA)['productWindowsQualified'])
    def test_empty_archive(self): self.rejected({})
    def test_malformed_archive(self):
        with self.assertRaises(m.EvidenceError): m.inspect(b'not zip','one',SHA)
    def test_duplicate_archive_names(self):
        b=io.BytesIO()
        with warnings.catch_warnings():
            warnings.simplefilter('ignore',UserWarning)
            with zipfile.ZipFile(b,'w') as z:
                for _ in range(2): z.writestr('preparation.json',json.dumps(one()['preparation.json']))
        with self.assertRaises(m.EvidenceError): m.inspect(b.getvalue(),'one',SHA)
    def test_symlink_member(self):
        b=io.BytesIO()
        with zipfile.ZipFile(b,'w') as z:
            e=zipfile.ZipInfo('preparation.json'); e.create_system=3; e.external_attr=(stat.S_IFLNK|0o777)<<16
            z.writestr(e,'/private')
        with self.assertRaises(m.EvidenceError): m.inspect(b.getvalue(),'one',SHA)
    def test_unsupported_compression(self):
        with self.assertRaises(m.EvidenceError): m.inspect(pack(one(),zipfile.ZIP_BZIP2),'one',SHA)
    def test_large_member(self): self.rejected({'preparation.json':'x'*(m.MAX_MEMBER+1)})
    def test_large_archive(self):
        with self.assertRaises(m.EvidenceError): m.inspect(b'x'*(m.MAX_ARCHIVE+1),'one',SHA)
    def test_invalid_json(self): self.rejected({'preparation.json':'{bad}'})
    def test_invalid_utf8(self): self.rejected({'preparation.json':b'\xff'})
    def test_bom_allowed(self):
        d={'preparation.json':b'\xef\xbb\xbf'+json.dumps(one()['preparation.json']).encode()}
        self.assertFalse(m.inspect(pack(d),'one',SHA)['productWindowsQualified'])
    def test_duplicate_json_key(self): self.rejected({'preparation.json':'{"status":"FAILED","status":"PASS"}'})
    def test_nonfinite_json(self): self.rejected({'preparation.json':'{"x":NaN}'})
    def test_unknown_json_field(self):
        d=one(); d['preparation.json']['token']='secret'; self.rejected(d)
    def test_qualified_cannot_be_forged(self):
        d=one(); d['preparation.json']['productWindowsQualified']=True; self.rejected(d)
    def test_boolean_not_integer(self):
        d=one(); d['preparation.json']['productWindowsQualified']=0; self.rejected(d)
    def test_preparation_status_success_rejected(self):
        d=one(); d['preparation.json']['status']='PREPARED_UNQUALIFIED'; self.rejected(d)
    def test_unrecognized_stage_rejected(self):
        d=one(); d['preparation.json']['stage']='secret/path'; self.rejected(d)
    def test_missing_extensions_receipt(self):
        d=x4(); del d['cleanup.json']; self.rejected(d,'extensions')
    def test_contradictory_pid(self):
        d=x4(); d['standard-recipe.json']['launchedPid']=43; self.rejected(d,'extensions')
    def test_contradictory_source(self):
        d=x4(); d['standard-recipe.json']['sourceSha']='c'*40; self.rejected(d,'extensions')
    def test_identity_not_accepted_without_token(self):
        d=x4(); d['standard-recipe.json']['identity']['pidMatchesLaunched']=True; self.rejected(d,'extensions')
    def test_report_pass_is_unsupported(self):
        d=x4(); d['standard-recipe.json']['status']='PASS'; self.rejected(d,'extensions')
    def test_native_pass_not_accepted(self):
        d=x4(); d['recipe.json']['nativeOperations']='PASS'; self.rejected(d,'extensions')
    def test_duplicate_environment_names(self):
        d=x4(); d['recipe.json']['closedEnvironmentNames']=['PATH','PATH']; self.rejected(d,'extensions')
    def test_arbitrary_environment_names_rejected(self):
        d=x4(); d['recipe.json']['closedEnvironmentNames']=['SECRET']; self.rejected(d,'extensions')
    def test_mismatched_cleanup(self):
        d=x4(); d['cleanup.json']['cleanupSucceeded']=False; self.rejected(d,'extensions')
    def test_impossible_cleanup_success(self):
        d=x4(); d['cleanup.json']['recipeRootRemoved']=False; d['standard-recipe.json']['recipeRootRemoved']=False; self.rejected(d,'extensions')
    def test_native_error_requires_launch_stage(self):
        d=x4(); d['infra-error.json']['win32Error']=5; self.rejected(d,'extensions')
    def test_integer_cannot_be_boolean(self):
        d=x4(); d['recipe.json']['childPid']=True; self.rejected(d,'extensions')
    def test_receipt_version_cannot_be_boolean(self):
        d=x4(); d['recipe.json']['schemaVersion']=True; self.rejected(d,'extensions')
    def test_cli_valid_incomplete_exit_two(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'input.zip'; p.write_bytes(pack(one()))
            r=subprocess.run([sys.executable,str(ROOT/'tools/inspect_windows_evidence.py'),'one',str(p),'--source-sha',SHA],capture_output=True,text=True)
            self.assertEqual(r.returncode,2); self.assertFalse(json.loads(r.stdout)['productWindowsQualified'])
    def test_cli_error_redacts_private_input(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'input.zip'; p.write_bytes(pack({'preparation.json':'PRIVATE_SECRET'}))
            r=subprocess.run([sys.executable,str(ROOT/'tools/inspect_windows_evidence.py'),'one',str(p),'--source-sha',SHA],capture_output=True,text=True)
            self.assertEqual(r.returncode,3); self.assertNotIn('PRIVATE_SECRET',r.stdout+r.stderr); self.assertNotIn(t,r.stdout+r.stderr)
    def test_cli_missing_path_is_redacted(self):
        with tempfile.TemporaryDirectory() as t:
            r=subprocess.run([sys.executable,str(ROOT/'tools/inspect_windows_evidence.py'),'one',str(Path(t)/'private-missing.zip'),'--source-sha',SHA],capture_output=True,text=True)
            self.assertEqual(r.returncode,3); self.assertNotIn(t,r.stdout+r.stderr)

if __name__=='__main__': unittest.main(verbosity=2)
