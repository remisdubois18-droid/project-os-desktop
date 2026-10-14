#!/usr/bin/env python3
"""Run this standalone diagnostic's tests; no Project OS or Windows execution."""
from pathlib import Path
import hashlib
import io
import json
import platform
import sys
import unittest


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    suite = unittest.defaultTestLoader.discover(str(root / 'tests'))
    log = io.StringIO()
    result = unittest.TextTestRunner(stream=log, verbosity=2).run(suite)
    transcript = log.getvalue()
    sys.stderr.write(transcript)
    summary = {
        'schema': 'project-os-recovery-local-tests/2',
        'python': platform.python_version(),
        'platform': sys.platform,
        'testsRun': result.testsRun,
        'failures': len(result.failures),
        'errors': len(result.errors),
        'skipped': len(result.skipped),
        'successful': result.wasSuccessful(),
        'logSha256': hashlib.sha256(transcript.encode()).hexdigest(),
        'scope': 'STANDALONE_OFFLINE_EVIDENCE_DIAGNOSTIC',
        'windowsExecuted': False,
        'productNonRegressionExecuted': False,
        'independentReviewCompleted': False,
    }
    print(json.dumps(summary, indent=2, sort_keys=True))
    return 0 if result.wasSuccessful() else 1


if __name__ == '__main__':
    sys.exit(main())
