"""Adversarial regressions: fixtures are synthetic and contain no real secrets."""
import contextlib
import copy
import hashlib
import io
import json
import os
from pathlib import Path
import random
import stat
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
import zipfile

from test_evidence import m, one, x4, pack, SHA, ROOT

CLI = ROOT / 'tools/inspect_windows_evidence.py'
MARKER = 'SYNTHETIC_PRIVATE_MARKER_987654'


def broken_deflate():
    raw = bytearray(pack(one()))
    offset = 30 + struct.unpack_from('<H', raw, 26)[0] + struct.unpack_from('<H', raw, 28)[0]
    raw[offset] = 7  # Reserved DEFLATE block type, in synthetic test input only.
    return bytes(raw)


def nul_member():
    docs = {'preparation.jsonXREJECT': next(iter(one().values()))}
    return pack(docs).replace(b'preparation.jsonXREJECT', b'preparation.json\0REJECT')


class HardeningTests(unittest.TestCase):
    def cli(self, *args, timeout=5):
        return subprocess.run([sys.executable, str(CLI), *map(str, args)],
                              capture_output=True, text=True, timeout=timeout)

    def cli_bytes(self, data, *extra):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'input.zip'
            path.write_bytes(data)
            return self.cli('one', path, '--source-sha', SHA, *extra)

    def invalid(self, result, code=None):
        self.assertEqual(result.returncode, 3, result.stderr)
        self.assertEqual(result.stderr, '')
        report = json.loads(result.stdout)
        self.assertEqual(report['status'], 'INVALID_EVIDENCE')
        self.assertIs(report['productWindowsQualified'], False)
        self.assertNotIn(MARKER, result.stdout + result.stderr)
        self.assertNotIn('Traceback', result.stdout + result.stderr)
        if code is not None:
            self.assertEqual(report['code'], code)

    def rejected(self, data, kind='one'):
        with self.assertRaises(m.EvidenceError):
            m.inspect(data, kind, SHA)

    def test_nul_filename_not_normalized_into_allowlist(self):
        self.rejected(nul_member())

    def test_corrupt_deflate_api_is_closed(self):
        self.rejected(broken_deflate())

    def test_corrupt_deflate_cli_is_redacted(self):
        self.invalid(self.cli_bytes(broken_deflate()))

    def test_invalid_kind_does_not_echo_arguments(self):
        self.invalid(self.cli(MARKER, MARKER, '--source-sha', SHA))

    def test_unknown_option_does_not_echo_arguments(self):
        self.invalid(self.cli_bytes(pack(one()), '--' + MARKER))

    def test_missing_arguments_is_not_incomplete_receipt(self):
        self.invalid(self.cli())

    def test_abbreviated_options_refused(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'input.zip'
            path.write_bytes(pack(one()))
            self.invalid(self.cli('one', path, '--source', SHA))

    def test_duplicate_source_option_refused(self):
        self.invalid(self.cli_bytes(pack(one()), '--source-sha', SHA))

    def test_archive_symlink_refused(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'real.zip'
            path.write_bytes(pack(one()))
            link = Path(directory) / 'link.zip'
            link.symlink_to(path)
            self.invalid(self.cli('one', link, '--source-sha', SHA))

    @unittest.skipUnless(hasattr(os, 'mkfifo'), 'requires a POSIX FIFO')
    def test_fifo_is_refused_without_waiting_for_writer(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'input.zip'
            os.mkfifo(path)
            self.invalid(self.cli('one', path, '--source-sha', SHA, timeout=2))

    def test_directory_is_refused(self):
        with tempfile.TemporaryDirectory() as directory:
            self.invalid(self.cli('one', directory, '--source-sha', SHA))

    def test_expected_archive_digest_match(self):
        data = pack(one())
        result = self.cli_bytes(data, '--archive-sha256', hashlib.sha256(data).hexdigest())
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIs(json.loads(result.stdout)['productWindowsQualified'], False)

    def test_expected_archive_digest_mismatch(self):
        self.invalid(self.cli_bytes(pack(one()), '--archive-sha256', '0' * 64),
                     'ARCHIVE_DIGEST_MISMATCH')

    def test_expected_archive_digest_is_not_free_text(self):
        self.invalid(self.cli_bytes(pack(one()), '--archive-sha256', MARKER))

    def test_boot_claim_requires_boot_receipt_not_supported_here(self):
        docs = x4()
        docs['recipe.json']['bootCaptured'] = True
        self.rejected(pack(docs), 'extensions')

    def test_launched_pid_requires_created_account(self):
        docs = x4()
        docs['recipe.json']['testAccountCreated'] = False
        self.rejected(pack(docs), 'extensions')

    def test_successful_cleanup_requires_closed_job(self):
        docs = x4()
        for name in ('recipe.json', 'standard-recipe.json'):
            docs[name]['jobClosed'] = False
        self.rejected(pack(docs), 'extensions')

    def test_non_dictionary_receipts_rejected(self):
        for value in ('[]', 'null', 'true', '123', '"text"'):
            with self.subTest(value=value):
                self.rejected(pack({'preparation.json': value}))

    def test_zip_crc_corruption(self):
        data = bytearray(pack(one(), zipfile.ZIP_STORED))
        offset = 30 + struct.unpack_from('<H', data, 26)[0]
        data[offset] ^= 1
        self.rejected(bytes(data))

    def test_zip_local_header_name_mismatch(self):
        data = bytearray(pack(one()))
        data[30] = ord('X')
        self.rejected(bytes(data))

    def test_zip_truncation(self):
        data = pack(one())
        for removed in (1, 22, 50, len(data)):
            with self.subTest(removed=removed):
                self.rejected(data[:-removed])

    def test_json_depth_is_bounded(self):
        self.rejected(pack({'preparation.json': '{"x":' + '[' * 2000 + '0' + ']' * 2000 + '}'}))

    def test_huge_integer_is_controlled(self):
        self.invalid(self.cli_bytes(pack({'preparation.json': '{"x":' + '9' * 5000 + '}'})))

    def test_float_and_infinite_exponent_cannot_enter_receipts(self):
        for number in ('1.0', '1e9999', '-1e9999', 'Infinity', '-Infinity'):
            with self.subTest(number=number):
                self.rejected(pack({'preparation.json': '{"x":' + number + '}'}))

    def test_unknown_nested_metadata_is_not_echoed(self):
        docs = x4()
        docs['standard-recipe.json']['identity'][MARKER] = MARKER
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'input.zip'
            path.write_bytes(pack(docs))
            self.invalid(self.cli('extensions', path, '--source-sha', SHA))

    def test_receipts_are_not_modified_in_memory(self):
        docs = x4()
        original = copy.deepcopy(docs)
        m.extensions_summary(docs, SHA)
        self.assertEqual(docs, original)

    def test_archive_and_directory_remain_unchanged(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'input.zip'
            data = pack(one())
            path.write_bytes(data)
            before = sorted(p.name for p in Path(directory).iterdir())
            result = self.cli('one', path, '--source-sha', SHA)
            self.assertEqual(result.returncode, 2)
            self.assertEqual(path.read_bytes(), data)
            self.assertEqual(sorted(p.name for p in Path(directory).iterdir()), before)

    def test_help_has_no_qualification_payload(self):
        result = self.cli('--help')
        self.assertEqual(result.returncode, 0)
        self.assertNotIn('productWindowsQualified', result.stdout)
        self.assertNotIn(str(ROOT), result.stdout + result.stderr)

    def test_empty_member_rejected(self):
        self.rejected(pack({'preparation.json': b''}))

    def test_byte_mutations_never_qualify(self):
        rng = random.Random(20261014)
        original = pack(one())
        for case in range(512):
            data = bytearray(original)
            for _ in range(rng.randint(1, 4)):
                data[rng.randrange(len(data))] ^= rng.randint(1, 255)
            with self.subTest(case=case):
                try:
                    result = m.inspect(bytes(data), 'one', SHA)
                except m.EvidenceError:
                    continue
                self.assertIs(result['productWindowsQualified'], False)
                self.assertEqual(result['summary']['windowsQualification'], 'NOT_PROVEN')


if __name__ == '__main__':
    unittest.main(verbosity=2)
