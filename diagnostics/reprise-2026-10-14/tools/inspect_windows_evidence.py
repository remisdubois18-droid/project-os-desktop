#!/usr/bin/env python3
"""Offline inspector of failed Project OS Windows receipts, never a qualifier.

Read bounded ZIP members in memory, without extraction, network, or process
execution. Unknown schemas fail closed. No source receipt or exception text
is copied to stdout. A valid diagnostic report always exits 2, not success.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import stat
import sys
import zipfile
from pathlib import Path
from typing import Any

MAX_ARCHIVE = 2 * 1024 * 1024
MAX_MEMBER = 64 * 1024
MAX_TOTAL = 256 * 1024
MAX_FILES = 8
SHA40 = re.compile(r"[0-9a-f]{40}\Z")
SHA64 = re.compile(r"[0-9a-f]{64}\Z")
ONE_PATHS = {"preparation.json", "project-os-one-preparation/preparation.json"}
X4_PATHS = {"recipe.json", "cleanup.json", "infra-error.json", "standard-recipe.json"}
PREP_STAGES = {"SOURCE", "OFFICIAL_ARCHIVES", "MSVC", "OFFLINE_BUILD", "TEST_BINARY", "DEPENDENCIES"}
DIAG_STAGES = {"PRECHECK", "SOURCE", "ACCOUNT", "ACL", "RUNTIME_COPY", "HARNESS_BUILD", "INPUTS", "ENVIRONMENT", "LAUNCH", "REPORT", "REPORT_VALIDATION", "CLEANUP"}
DIAG_CODES = {"PREPARATION_FAILED", "JOB_CREATE_FAILED", "JOB_CONFIG_FAILED", "STANDARD_PROCESS_CREATE_FAILED", "JOB_ASSIGN_FAILED", "CHILD_START_FAILED", "CHILD_WAIT_FAILED", "CHILD_EXIT_QUERY_FAILED", "JOB_CLOSE_FAILED", "REPORT_READ_FAILED", "REPORT_VALIDATION_FAILED", "CLEANUP_FAILED"}
NATIVE_CODES = DIAG_CODES - {"PREPARATION_FAILED", "REPORT_READ_FAILED", "REPORT_VALIDATION_FAILED", "CLEANUP_FAILED"}
ENV_NAMES = {"APPDATA", "COMSPEC", "LOCALAPPDATA", "PATH", "PATHEXT", "SystemDrive", "SystemRoot", "TEMP", "TMP", "USERDOMAIN", "USERNAME", "USERPROFILE", "WINDIR"}


class EvidenceError(ValueError):
    """Only fixed diagnostic codes belong in this exception."""


def require(condition: bool, code: str = "INVALID_RECEIPT") -> None:
    if not condition:
        raise EvidenceError(code)


def closed(value: Any, required: set[str], optional: set[str] | None = None) -> dict[str, Any]:
    require(type(value) is dict)
    require(required <= value.keys() and value.keys() <= required | (optional or set()), "UNSUPPORTED_SCHEMA")
    return value


def exact(value: Any, expected: Any) -> None:
    require(type(value) is type(expected) and value == expected)


def boolean(value: Any) -> None:
    require(type(value) is bool)


def integer(value: Any, minimum: int = 0, maximum: int = 2**32 - 1) -> None:
    require(type(value) is int and minimum <= value <= maximum)


def digest(value: Any, pattern: re.Pattern[str] = SHA64) -> None:
    require(type(value) is str and pattern.fullmatch(value) is not None)


def strict_json(raw: bytes) -> dict[str, Any]:
    def pairs(items: list[tuple[str, Any]]) -> dict[str, Any]:
        result: dict[str, Any] = {}
        for key, value in items:
            require(key not in result, "DUPLICATE_JSON_KEY")
            result[key] = value
        return result

    def nonfinite(_: str) -> Any:
        raise EvidenceError("NONFINITE_JSON")

    try:
        value = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=pairs, parse_constant=nonfinite)
    except (UnicodeError, json.JSONDecodeError, RecursionError) as exc:
        raise EvidenceError("INVALID_JSON") from exc
    require(type(value) is dict, "INVALID_JSON")
    return value


def read_archive(data: bytes, kind: str) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
    require(kind in {"one", "extensions"}, "INVALID_KIND")
    require(len(data) <= MAX_ARCHIVE, "ARCHIVE_TOO_LARGE")
    allowed = ONE_PATHS if kind == "one" else X4_PATHS
    documents: dict[str, dict[str, Any]] = {}
    hashes: list[dict[str, Any]] = []
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
            require(0 < len(entries) <= MAX_FILES, "INVALID_MEMBER_COUNT")
            require(sum(entry.file_size for entry in entries) <= MAX_TOTAL, "EXPANDED_SIZE_LIMIT")
            for entry in entries:
                # Exact names prevent traversal, drive/UNC paths, aliases and unapproved logs.
                require(entry.filename in allowed, "UNEXPECTED_MEMBER")
                require(entry.filename not in documents, "DUPLICATE_MEMBER")
                require(not entry.flag_bits & 1, "ENCRYPTED_MEMBER")
                require(entry.compress_type in {zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED}, "UNSUPPORTED_COMPRESSION")
                mode = entry.external_attr >> 16
                require(stat.S_IFMT(mode) in {0, stat.S_IFREG}, "NON_REGULAR_MEMBER")
                require(0 < entry.file_size <= MAX_MEMBER, "MEMBER_SIZE_LIMIT")
                with archive.open(entry) as stream:
                    raw = stream.read(MAX_MEMBER + 1)
                    require(len(raw) == entry.file_size and len(raw) <= MAX_MEMBER, "MEMBER_SIZE_LIMIT")
                documents[entry.filename] = strict_json(raw)
                hashes.append({"file": entry.filename, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()})
    except (zipfile.BadZipFile, NotImplementedError, RuntimeError, OSError, EOFError) as exc:
        raise EvidenceError("INVALID_ARCHIVE") from exc
    if kind == "one":
        require(len(documents) == 1, "AMBIGUOUS_PREPARATION_RECEIPT")
    else:
        require(documents.keys() == X4_PATHS, "MISSING_RECEIPT")
    return documents, sorted(hashes, key=lambda item: item["file"])


def one_summary(documents: dict[str, dict[str, Any]], source: str) -> dict[str, Any]:
    value = next(iter(documents.values()))
    closed(value, {"schema", "stage", "status", "productWindowsQualified", "sourceSha"})
    exact(value["schema"], "project-os-one-windows-preparation/1")
    exact(value["status"], "FAILED")
    exact(value["productWindowsQualified"], False)
    exact(value["sourceSha"], source)
    require(type(value["stage"]) is str and value["stage"] in PREP_STAGES)
    return {"status": "PREPARATION_FAILED", "lastReportedStage": value["stage"], "windowsQualification": "NOT_PROVEN", "rootCause": "NOT_DETERMINED"}


def extensions_summary(documents: dict[str, dict[str, Any]], source: str) -> dict[str, Any]:
    recipe, cleanup = documents["recipe.json"], documents["cleanup.json"]
    diag, standard = documents["infra-error.json"], documents["standard-recipe.json"]
    closed(recipe, {"lockSha256", "bootCaptured", "electron", "runtimeSha256", "testAccountAdministrator", "jobClosed", "imageOS", "childExitCode", "schemaVersion", "nativeOperations", "sourceSha", "timedOut", "childPid", "osVersion", "imageVersion", "nativeReason", "closedEnvironmentNames", "testAccountCreated"})
    exact(recipe["schemaVersion"], 1)
    exact(recipe["sourceSha"], source)
    for key in ("lockSha256", "runtimeSha256"):
        digest(recipe[key])
    for key in ("bootCaptured", "testAccountAdministrator", "jobClosed", "timedOut", "testAccountCreated"):
        boolean(recipe[key])
    integer(recipe["childExitCode"])
    integer(recipe["childPid"], 1)
    for key in ("electron", "imageOS", "osVersion", "imageVersion"):
        require(type(recipe[key]) is str and re.fullmatch(r"[A-Za-z0-9._-]{1,160}", recipe[key]) is not None)
    exact(recipe["nativeOperations"], "NOT_TESTED")
    exact(recipe["nativeReason"], "NO_RENDERER_NATIVE_INSTRUMENTATION_IN_AUTHORIZED_SCOPE")
    names = recipe["closedEnvironmentNames"]
    require(type(names) is list and all(type(name) is str for name in names))
    require(len(names) == len(set(names)) and set(names) <= ENV_NAMES)
    closed(cleanup, {"schemaVersion", "recipeRootRemoved", "accountRemoved", "cleanupSucceeded"})
    exact(cleanup["schemaVersion"], 1)
    for key in ("recipeRootRemoved", "accountRemoved", "cleanupSucceeded"):
        boolean(cleanup[key])
    require(not cleanup["cleanupSucceeded"] or (cleanup["recipeRootRemoved"] and cleanup["accountRemoved"]), "CONTRADICTORY_RECEIPTS")
    closed(diag, {"schemaVersion", "status", "stage", "code", "nativeOperations"}, {"win32Error", "cleanupFailed"})
    exact(diag["schemaVersion"], 1)
    exact(diag["status"], "INFRA_ERROR")
    exact(diag["nativeOperations"], "NOT_TESTED")
    require(type(diag["stage"]) is str and diag["stage"] in DIAG_STAGES)
    require(type(diag["code"]) is str and diag["code"] in DIAG_CODES)
    if "win32Error" in diag:
        integer(diag["win32Error"], maximum=2**31 - 1)
        require(diag["stage"] == "LAUNCH" and diag["code"] in NATIVE_CODES)
    if "cleanupFailed" in diag:
        boolean(diag["cleanupFailed"])
        require(diag["cleanupFailed"] == (not cleanup["cleanupSucceeded"]), "CONTRADICTORY_RECEIPTS")
    closed(standard, {"protocol", "qualificationOnly", "recipe", "sourceSha", "lockSha256", "runtimeSha256", "observedPreparerAdmin", "provisionedAccountAdministrator", "launchedPid", "observedChildToken", "identity", "childExitCode", "timedOut", "jobClosed", "cleanupSucceeded", "recipeRootRemoved", "accountRemoved", "status"})
    for key, expected in {"protocol": "project-os-standard-recipe/1", "qualificationOnly": True, "recipe": "Extensions", "sourceSha": source, "observedChildToken": None, "status": "INCOMPLETE"}.items():
        exact(standard[key], expected)
    boolean(standard["observedPreparerAdmin"])
    for key in ("lockSha256", "runtimeSha256", "childExitCode", "timedOut", "jobClosed"):
        exact(standard[key], recipe[key])
    exact(standard["launchedPid"], recipe["childPid"])
    exact(standard["provisionedAccountAdministrator"], recipe["testAccountAdministrator"])
    for key in ("cleanupSucceeded", "recipeRootRemoved", "accountRemoved"):
        exact(standard[key], cleanup[key])
    closed(standard["identity"], {"pidMatchesLaunched", "parentCreationTimeCompared"})
    for value in standard["identity"].values():
        exact(value, False)
    return {"status": "INFRA_ERROR", "lastReportedStage": diag["stage"], "diagnosticCode": diag["code"], "childExitCode": recipe["childExitCode"], "bootCaptured": recipe["bootCaptured"], "standardAccountAttestation": "MISSING", "nativeOperations": "NOT_TESTED", "cleanupReportedSuccessful": cleanup["cleanupSucceeded"], "windowsQualification": "NOT_PROVEN", "rootCause": "NOT_DETERMINED"}


def inspect(data: bytes, kind: str, expected_source: str) -> dict[str, Any]:
    digest(expected_source, SHA40)
    documents, hashes = read_archive(data, kind)
    summary = one_summary(documents, expected_source) if kind == "one" else extensions_summary(documents, expected_source)
    return {"schema": "project-os-recovery-diagnostic/1", "kind": kind, "sourceSha": expected_source, "archiveSha256": hashlib.sha256(data).hexdigest(), "files": hashes, "summary": summary, "productWindowsQualified": False, "evidenceAuthenticity": "NOT_ATTESTED_BY_THIS_OFFLINE_TOOL"}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=("one", "extensions"))
    parser.add_argument("archive", type=Path)
    parser.add_argument("--source-sha", required=True)
    args = parser.parse_args(argv)
    try:
        # Bounded input read; no extraction and no file modifications.
        with args.archive.open("rb") as stream:
            data = stream.read(MAX_ARCHIVE + 1)
        report = inspect(data, args.kind, args.source_sha)
    except EvidenceError as exc:
        print(json.dumps({"status": "INVALID_EVIDENCE", "code": str(exc), "productWindowsQualified": False}))
        return 3
    except (OSError, ValueError, TypeError, RecursionError):
        print(json.dumps({"status": "INVALID_EVIDENCE", "code": "INPUT_OR_SCHEMA_ERROR", "productWindowsQualified": False}))
        return 3
    print(json.dumps(report, indent=2, sort_keys=True))
    return 2


if __name__ == "__main__":
    sys.exit(main())
