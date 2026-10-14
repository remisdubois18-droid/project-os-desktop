"""Acceptance of the two unchanged real artifacts and narrow delivery contract."""
import ast
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

from test_evidence import m, one, pack, SHA, ROOT

FIXTURES = {
    'one': ('132e18f3004fd6b19712db7f6cad5f50e7263595',
            '3d1a27bad5da93017fac866a9bffd83e895524e5f5ffffa194a2d58eb670ee94'),
    'extensions': ('848c76ff537f9cdf6d057f8c63d52bb28d4cd4ce',
                   '739125770c416a78249d525bdce015bcf862a331fa86ab9c7299687cd52b10e5'),
}


class DeliveryTests(unittest.TestCase):
    def artifact(self, kind):
        return ROOT / 'archives_originales' / (kind + '.zip')

    def actual(self, kind):
        source, digest = FIXTURES[kind]
        data = self.artifact(kind).read_bytes()
        self.assertEqual(hashlib.sha256(data).hexdigest(), digest)
        return m.inspect(data, kind, source)

    def test_real_one_bytes_and_last_stage(self):
        report = self.actual('one')
        self.assertEqual(report['summary']['lastReportedStage'], 'OFFICIAL_ARCHIVES')
        self.assertIs(report['productWindowsQualified'], False)

    def test_real_extensions_bytes_and_failure(self):
        report = self.actual('extensions')
        self.assertEqual(report['summary']['diagnosticCode'], 'REPORT_READ_FAILED')
        self.assertEqual(report['summary']['childExitCode'], 1)
        self.assertIs(report['summary']['bootCaptured'], False)

    def test_real_account_attestation_is_not_invented(self):
        report = self.actual('extensions')
        self.assertEqual(report['summary']['standardAccountAttestation'], 'MISSING')
        self.assertEqual(report['summary']['nativeOperations'], 'NOT_TESTED')

    def test_root_causes_remain_unknown(self):
        for kind in FIXTURES:
            with self.subTest(kind=kind):
                self.assertEqual(self.actual(kind)['summary']['rootCause'], 'NOT_DETERMINED')

    def test_authentication_not_inferred_from_hashes(self):
        for kind in FIXTURES:
            with self.subTest(kind=kind):
                self.assertEqual(self.actual(kind)['evidenceAuthenticity'],
                                 'NOT_ATTESTED_BY_THIS_OFFLINE_TOOL')

    def test_actual_cli_with_digest_matches_library(self):
        for kind, (source, digest) in FIXTURES.items():
            with self.subTest(kind=kind):
                command = [sys.executable, str(ROOT / 'tools/inspect_windows_evidence.py'),
                           kind, str(self.artifact(kind)), '--source-sha', source,
                           '--archive-sha256', digest]
                result = subprocess.run(command, capture_output=True, text=True, timeout=5)
                self.assertEqual(result.returncode, 2)
                self.assertEqual(result.stderr, '')
                self.assertEqual(json.loads(result.stdout), self.actual(kind))

    def test_cross_assigned_source_sha_rejected(self):
        with self.assertRaises(m.EvidenceError):
            m.inspect(self.artifact('one').read_bytes(), 'one', FIXTURES['extensions'][0])

    def test_swapped_archive_kind_rejected(self):
        with self.assertRaises(m.EvidenceError):
            m.inspect(self.artifact('extensions').read_bytes(), 'one', FIXTURES['extensions'][0])

    def test_offline_library_never_extracts_archive(self):
        with mock.patch('zipfile.ZipFile.extract', side_effect=AssertionError('extraction')), \
             mock.patch('zipfile.ZipFile.extractall', side_effect=AssertionError('extraction')):
            self.actual('one')
            self.actual('extensions')

    def test_import_has_no_process_network_or_file_write(self):
        # Structural guard, not an independent security audit.
        source = (ROOT / 'tools/inspect_windows_evidence.py').read_text()
        tree = ast.parse(source)
        imports = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imports.update(alias.name.split('.')[0] for alias in node.names)
            elif isinstance(node, ast.ImportFrom):
                imports.add((node.module or '').split('.')[0])
        self.assertTrue(imports <= {'__future__', 'argparse', 'hashlib', 'io', 'json',
                                    'os', 're', 'stat', 'sys', 'zipfile', 'zlib',
                                    'pathlib', 'typing'})
        self.assertNotIn('eval(', source)
        self.assertNotIn('exec(', source)
        self.assertNotIn('subprocess', imports)

    def test_snapshot_read_is_identical(self):
        path = self.artifact('one')
        self.assertEqual(m.read_archive_file(path), path.read_bytes())

    def test_snapshot_read_checks_post_read_identity(self):
        path = self.artifact('one')
        actual = path.lstat()
        changed = mock.Mock(wraps=actual)
        for field in ('st_dev', 'st_ino', 'st_size', 'st_mtime_ns', 'st_ctime_ns', 'st_mode'):
            setattr(changed, field, getattr(actual, field))
        changed.st_file_attributes = 0
        changed.st_ino += 1
        with mock.patch.object(Path, 'lstat', side_effect=[actual, changed]):
            with self.assertRaisesRegex(m.EvidenceError, '^INPUT_CHANGED$'):
                m.read_archive_file(path)

    def test_invalid_api_input_type_is_closed(self):
        for value in (None, 1, [], 'not bytes'):
            with self.subTest(value=value):
                with self.assertRaises(m.EvidenceError):
                    m.inspect(value, 'one', SHA)

    def test_invalid_api_kind_type_is_closed(self):
        for value in (None, 1, [], {}):
            with self.subTest(value=value):
                with self.assertRaises(m.EvidenceError):
                    m.inspect(pack(one()), value, SHA)

    def test_json_depth_ignores_brackets_inside_strings(self):
        result = m.strict_json(b'{"text":"[[[\\\"[[[\\\\]]]]"}')
        self.assertIsInstance(result['text'], str)

    def test_json_number_limit_is_explicit(self):
        with self.assertRaisesRegex(m.EvidenceError, '^JSON_NUMBER_LIMIT$'):
            m.strict_json(b'{"x":' + b'9' * 21 + b'}')

    def test_invalid_json_has_fixed_error(self):
        with self.assertRaisesRegex(m.EvidenceError, '^INVALID_JSON$'):
            m.strict_json(b'{"text":"invalid}')

    def test_stored_archive_supported(self):
        import zipfile
        self.assertIs(m.inspect(pack(one(), zipfile.ZIP_STORED), 'one', SHA)
                      ['productWindowsQualified'], False)

    def test_source_reports_are_stable(self):
        for kind in FIXTURES:
            with self.subTest(kind=kind):
                self.assertEqual(self.actual(kind), self.actual(kind))

    def test_original_bytes_unchanged_after_all_diagnostics(self):
        for kind in FIXTURES:
            self.actual(kind)
            self.assertEqual(hashlib.sha256(self.artifact(kind).read_bytes()).hexdigest(),
                             FIXTURES[kind][1])


if __name__ == '__main__':
    unittest.main(verbosity=2)
