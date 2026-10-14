/** Qualification-only source attestation and publication. No exporter, dependency download or workbook parser. */
import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, lstatSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { digest, readEvidence, validateManifest } from './excel-contract.mjs';
const invalid = () => { throw new Error('FORMAT_EXPORT_PUBLICATION_INVALID'); };
export function assertOrdinaryAncestors(path, expectFile) {
  const resolved = resolve(path);
  let item = resolved;
  for (;;) {
    const stat = lstatSync(item);
    if (stat.isSymbolicLink() || (item === resolved && expectFile ? !stat.isFile() : !stat.isDirectory())) invalid();
    const parent = dirname(item); if (parent === item) break; item = parent;
  }
  return resolved;
}
export function attestSource(root, expected) {
  if (!/^[0-9a-f]{40}$/.test(expected)) invalid();
  const environment = { ...process.env };
  for (const key of Object.keys(environment)) if (key.startsWith('GIT_')) delete environment[key];
  const run = args => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: environment, timeout: 8000,
    maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  if (realpathSync(run(['rev-parse', '--show-toplevel']).trim()) !== realpathSync(root)) invalid();
  const stage = run(['ls-files', '--stage', '-z', '--', 'src', 'scripts', 'package.json', 'package-lock.json']);
  if (stage.split('\0').filter(Boolean).some(record => record.startsWith('120000 ') || record.startsWith('160000 '))) invalid();
  const head = run(['rev-parse', 'HEAD']).trim();
  if (head !== expected || run(['status', '--porcelain', '--untracked-files=no']).trim()) invalid();
  // Do not overlook an untracked or ignored .js file shadowing a tracked TypeScript import.
  if (run(['ls-files', '--others', '-z', '--', 'src', 'scripts', 'package.json', 'package-lock.json'])) invalid();
  const lockPath = join(root, 'package-lock.json'); assertOrdinaryAncestors(lockPath, true);
  const lockSha256 = digest(readEvidence(lockPath, 8 * 1024 * 1024));
  const tree = run(['rev-parse', 'HEAD^{tree}']).trim();
  if (!/^[0-9a-f]{40}$/.test(tree)) invalid();
  return { sourceSha: head, tree, lockSha256 };
}
export function outsideOutput(root, requested) {
  const output = resolve(requested), parent = assertOrdinaryAncestors(dirname(output), false);
  const rel = relative(realpathSync(root), output);
  if (!rel || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')))) invalid();
  if (parent !== dirname(output)) invalid();
  return output;
}
/** The manifest is the commit marker. Partial outputs remain explicitly INCOMPLETE, never ready for Excel. */
export function publishPreparedCases(stage, output, manifest, recheckSource = () => {}) {
  validateManifest(manifest); assertOrdinaryAncestors(stage, false);
  assertOrdinaryAncestors(dirname(output), false);
  const expected = manifest.cases.map(c => c.file).sort();
  if (JSON.stringify(readdirSync(stage).sort()) !== JSON.stringify(expected)) invalid();
  for (const c of manifest.cases) {
    assertOrdinaryAncestors(join(stage, c.file), true);
    const b = readEvidence(join(stage, c.file), 10 * 1024 * 1024);
    if (b.length !== c.bytes || digest(b) !== c.sha256) invalid();
  }
  recheckSource();
  mkdirSync(output, { mode: 0o700 }); // Atomic reservation, no recursive option, no overwrite.
  const identity = lstatSync(output);
  const assertOwner = () => {
    const current = lstatSync(output);
    if (!current.isDirectory() || current.isSymbolicLink() || current.dev !== identity.dev || current.ino !== identity.ino) invalid();
  };
  const pending = join(output, 'INCOMPLETE.json');
  writeFileSync(pending, '{"status":"INCOMPLETE","productWindowsQualified":false}\n', { flag: 'wx', mode: 0o400 });
  for (const c of manifest.cases) {
    assertOwner(); copyFileSync(join(stage, c.file), join(output, c.file), constants.COPYFILE_EXCL);
    const b = readEvidence(join(output, c.file), 10 * 1024 * 1024);
    if (b.length !== c.bytes || digest(b) !== c.sha256) invalid();
  }
  recheckSource(); assertOwner();
  const bytes = Buffer.from(JSON.stringify(manifest) + '\n');
  writeFileSync(join(output, 'manifest.json'), bytes, { flag: 'wx', mode: 0o400 });
  // A failure removing the marker is safe: the consumer explicitly refuses INCOMPLETE even with a manifest.
  rmSync(pending);
  return { manifestSha256: digest(bytes), cases: manifest.cases.length };
}
