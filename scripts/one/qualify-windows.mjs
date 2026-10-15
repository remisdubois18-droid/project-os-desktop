// Qualification tooling only. No product activation, account creation or Job launcher lives here.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { z } from 'zod';
import { ONE_LIMITS, oneCapabilitiesSchema, oneComponentManifestSchema } from '../../src/core/documents/one.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const sourceSha = z.string().regex(/^[a-f0-9]{40}$/);
const shortText = z.string().max(160).regex(/^[\x20-\x7e]*$/);
const names = ['rustc', 'cargo', 'rust-std'];
// Archives .tar.gz officielles (empreintes du manifeste du canal, lui-même épinglé par channelSha256) : le tar fourni avec
// Windows lit gzip sans aide, alors que pour xz il délègue à un programme `xz` externe — celui de Git (MSYS) sur les
// machines hébergées, avec lequel la liste des membres est restée bloquée 35 minutes (runs 38751269700, 38777564906).
export const toolchainSchema = z.strictObject({
  schema: z.literal('project-os-one-windows-toolchain/1'), release: z.literal('1.90.0'), date: z.literal('2025-09-18'),
  triple: z.literal('x86_64-pc-windows-msvc'), rustc: z.literal('rustc 1.90.0 (1159e78c4 2025-09-14)'),
  cargo: z.literal('cargo 1.90.0 (840b83a10 2025-07-30)'), channelSha256: digest, stdlibNoticeSha256: digest,
  archives: z.array(z.strictObject({ name: z.enum(names), url: z.string().max(180), sha256: digest,
    bytes: z.number().int().positive().max(160 * 1024 * 1024), archiveRoot: z.string().max(80), component: z.string().max(80),
  })).length(3),
}).superRefine((value, ctx) => {
  for (const [index, entry] of value.archives.entries()) {
    const archiveRoot = `${names[index]}-1.90.0-x86_64-pc-windows-msvc`;
    if (entry.name !== names[index] || entry.archiveRoot !== archiveRoot ||
        entry.component !== (entry.name === 'rust-std' ? 'rust-std-x86_64-pc-windows-msvc' : entry.name) ||
        entry.url !== `https://static.rust-lang.org/dist/2025-09-18/${archiveRoot}.tar.gz`) {
      ctx.addIssue({ code: 'custom', message: 'Official ordered archive identities required.', path: ['archives', index] });
    }
  }
});
export const preparationSchema = z.strictObject({
  schema: z.literal('project-os-one-windows-preparation/1'), status: z.literal('PREPARED_UNQUALIFIED'), sourceSha,
  toolchainManifestSha256: digest, compiler: z.strictObject({ rustc: shortText, cargo: shortText, triple: z.literal('x86_64-pc-windows-msvc') }),
  stdlibNoticeSha256: digest, archives: z.array(z.strictObject({ name: z.enum(names), sha256: digest, bytes: z.number().int().positive() })).length(3),
  manifestSha256: digest, binarySha256: digest, testBinarySha256: digest,
  host: z.strictObject({ imageVersion: shortText, imageOS: shortText, osVersion: shortText, linkerVersion: shortText }),
  rustUnitTestsPassed: z.literal(true), productWindowsQualified: z.literal(false),
});
const quotaObservation = z.strictObject({
  exitCode: z.number().int().nullable(), signal: z.string().regex(/^SIG[A-Z0-9]+$/).max(16).nullable(),
  elapsedMs: z.number().int().min(0).max(ONE_LIMITS.timeoutMs - 1), parentTimeout: z.literal(false), stdoutBytes: z.literal(0),
}).refine((r) => r.signal !== null || (r.exitCode !== null && r.exitCode !== 0));
const childObservation = z.strictObject({
  created: z.boolean(), errorCode: z.number().int().positive().nullable(), exitCode: z.number().int().nullable(),
  succeeded: z.literal(false), stdoutBytes: z.literal(0), stderrBytes: z.literal(0),
}).refine((r) => r.created ? r.errorCode === null && r.exitCode !== null && r.exitCode !== 0 : r.errorCode !== null && r.exitCode === null);
const testSummarySchema = z.strictObject({ passed: z.literal(31), failed: z.literal(0), skipped: z.literal(0), suites: z.literal(2) });
export const qualificationSchema = z.strictObject({
  schema: z.literal('project-os-one-windows-qualification/1'), status: z.enum(['FAILED', 'INCOMPLETE']), sourceSha,
  executionContext: z.literal('runner-diagnostic'), productWindowsQualified: z.literal(false),
  reasons: z.array(z.enum(['WINDOWS_X64_REQUIRED', 'PREPARATION_INVALID', 'SOURCE_MISMATCH', 'COMPONENT_INVALID',
    'NATIVE_TESTS_FAILED', 'NATIVE_REPORT_INVALID', 'CAPABILITIES_INVALID', 'STANDARD_ACCOUNT_NOT_ATTESTED', 'JOB_REFUSAL_NOT_TESTED'])).min(1).max(3),
  component: z.strictObject({ manifestSha256: digest, binarySha256: digest, testBinarySha256: digest, probeSha256: digest,
    targetQualified: z.literal(false) }).nullable(),
  tests: testSummarySchema.nullable(), capabilities: oneCapabilitiesSchema.nullable(),
  native: z.strictObject({ memory: quotaObservation, cpu: quotaObservation, child: childObservation }).nullable(),
}).superRefine((value, ctx) => {
  if (value.status === 'INCOMPLETE' && (!value.component || !value.tests || !value.capabilities || !value.native ||
      value.capabilities.osLimits.kind !== 'windows-job-object' ||
      JSON.stringify(value.reasons) !== JSON.stringify(['STANDARD_ACCOUNT_NOT_ATTESTED', 'JOB_REFUSAL_NOT_TESTED']))) {
    ctx.addIssue({ code: 'custom', message: 'Complete native diagnostics required before INCOMPLETE.' });
  }
});

function ordinary(path, max) {
  const st = lstatSync(path);
  if (!st.isFile() || st.isSymbolicLink() || st.size > max) throw new Error('Invalid evidence file.');
  const bytes = readFileSync(path);
  if (bytes.length !== st.size) throw new Error('Unstable evidence file.');
  return bytes;
}
function jsonFile(path, max = 128 * 1024) { return JSON.parse(ordinary(path, max).toString('utf8')); }
export function parseArguments(args) {
  const allowed = new Set(['--validate-toolchain', '--work', '--component', '--preparation', '--evidence']);
  const values = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index], value = args[index + 1];
    if (!allowed.has(key) || !value || value.startsWith('--') || key in values) throw new Error('Invalid arguments.');
    values[key] = value;
  }
  if ('--validate-toolchain' in values) {
    if (Object.keys(values).length !== 1) throw new Error('Invalid validation arguments.');
  } else if (Object.keys(values).length !== 4) throw new Error('Four diagnostic paths are required.');
  return values;
}
export function summarizeNativeTests(raw) {
  // Input is generated locally by Vitest. Only closed numeric outcomes enter uploaded evidence.
  if (!raw || raw.success !== true || raw.numTotalTests !== 31 || raw.numPassedTests !== 31 ||
      raw.numFailedTests !== 0 || raw.numPendingTests !== 0 || raw.numTodoTests !== 0 ||
      !Array.isArray(raw.testResults) || raw.testResults.length !== 2) throw new Error('Incomplete native test report.');
  const files = new Map();
  for (const file of raw.testResults) {
    const name = typeof file.name === 'string' ? file.name.replaceAll('\\', '/').split('/').at(-1) : '';
    if (files.has(name) || !Array.isArray(file.assertionResults) || file.status !== 'passed' ||
        file.assertionResults.some((r) => r.status !== 'passed')) throw new Error('Invalid native test results.');
    files.set(name, file.assertionResults);
  }
  if (files.get('one-contract.test.ts')?.length !== 6 || files.get('one-component.test.ts')?.length !== 25 ||
      !files.get('one-component.test.ts').some((r) => r.title === 'le Job Windows empêche réellement le descendant du même exécutable') ||
      !files.get('one-component.test.ts').some((r) => r.title === 'le noyau arrête le dépassement mémoire et CPU réellement tenté')) {
    throw new Error('Required native tests are absent.');
  }
  return testSummarySchema.parse({ passed: 31, failed: 0, skipped: 0, suites: 2 });
}

function diagnostic(options) {
  const evidence = resolve(options['--evidence']);
  if (existsSync(evidence)) throw new Error('A new evidence directory is required.');
  mkdirSync(evidence, { recursive: true });
  const report = { schema: 'project-os-one-windows-qualification/1', status: 'FAILED', sourceSha: '0'.repeat(40),
    executionContext: 'runner-diagnostic', productWindowsQualified: false, reasons: ['PREPARATION_INVALID'],
    component: null, tests: null, capabilities: null, native: null };
  try {
    const preparation = preparationSchema.parse(jsonFile(resolve(options['--preparation'])));
    report.sourceSha = preparation.sourceSha;
    const metadataPath = join(root, 'scripts/one/windows-toolchain.json');
    const metadata = toolchainSchema.parse(jsonFile(metadataPath));
    if (sha(ordinary(metadataPath, 32 * 1024)) !== preparation.toolchainManifestSha256 ||
        preparation.compiler.rustc !== metadata.rustc || preparation.compiler.cargo !== metadata.cargo ||
        preparation.stdlibNoticeSha256 !== metadata.stdlibNoticeSha256 ||
        JSON.stringify(preparation.archives.map((x) => [x.name, x.sha256, x.bytes])) !==
          JSON.stringify(metadata.archives.map((x) => [x.name, x.sha256, x.bytes]))) throw new Error('Preparation pin mismatch.');
    report.reasons = ['WINDOWS_X64_REQUIRED'];
    if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Native Windows x64 required.');
    report.reasons = ['SOURCE_MISMATCH'];
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 8000, maxBuffer: 4096 });
    if (head.error || head.status !== 0 || head.stdout.trim() !== preparation.sourceSha) throw new Error('Source mismatch.');
    report.reasons = ['COMPONENT_INVALID'];
    const directory = resolve(options['--component']), work = resolve(options['--work']);
    const manifestBytes = ordinary(join(directory, 'manifest.json'), 1024 * 1024);
    if (sha(manifestBytes) !== preparation.manifestSha256) throw new Error('Manifest mismatch.');
    const manifest = oneComponentManifestSchema.parse(JSON.parse(manifestBytes.toString('utf8')));
    if (manifest.target.platform !== 'win32' || manifest.target.arch !== 'x64' ||
        manifest.target.triple !== metadata.triple || manifest.target.qualified !== false) throw new Error('Candidate target invalid.');
    for (const entry of manifest.files) {
      const bytes = ordinary(join(directory, entry.path), 64 * 1024 * 1024);
      if (bytes.length !== entry.bytes || sha(bytes) !== entry.sha256) throw new Error('Component integrity failure.');
    }
    const binary = join(directory, 'project-os-one.exe');
    const testBinary = join(work, 'target-test/release/project-os-one.exe');
    const binaryHash = sha(ordinary(binary, 32 * 1024 * 1024)), testHash = sha(ordinary(testBinary, 32 * 1024 * 1024));
    if (binaryHash !== preparation.binarySha256 || testHash !== preparation.testBinarySha256) throw new Error('Binary mismatch.');
    report.component = { manifestSha256: preparation.manifestSha256, binarySha256: binaryHash, testBinarySha256: testHash,
      probeSha256: sha(ordinary(join(directory, 'probe.one'), ONE_LIMITS.inputBytes)), targetQualified: false };
    report.reasons = ['NATIVE_TESTS_FAILED'];
    const observations = join(evidence, 'observations'); mkdirSync(observations);
    const nativeReport = join(evidence, 'native-tests.json');
    const test = spawnSync(process.execPath, [join(root, 'scripts/one/test-native.mjs'), '--work', work, '--stage', 'test', '--report', nativeReport], {
      cwd: root, env: { ...process.env, PROJECT_OS_ONE_COMPONENT: directory, PROJECT_OS_ONE_NATIVE_OBSERVATIONS: observations },
      stdio: 'inherit', timeout: 120_000,
    });
    if (test.error || test.status !== 0) throw new Error('Native suite failed.');
    report.reasons = ['NATIVE_REPORT_INVALID'];
    report.tests = summarizeNativeTests(jsonFile(nativeReport, 2 * 1024 * 1024));
    report.native = { memory: quotaObservation.parse(jsonFile(join(observations, 'memory.json'), 1024)),
      cpu: quotaObservation.parse(jsonFile(join(observations, 'cpu.json'), 1024)),
      child: childObservation.parse(jsonFile(join(observations, 'child.json'), 1024)) };
    report.reasons = ['CAPABILITIES_INVALID'];
    const caps = spawnSync(binary, ['--capabilities'], { timeout: ONE_LIMITS.timeoutMs, maxBuffer: 64 * 1024 });
    if (caps.error || caps.status !== 0 || caps.stderr.length !== 0) throw new Error('Native capabilities failed.');
    report.capabilities = oneCapabilitiesSchema.parse(JSON.parse(caps.stdout.toString()));
    if (report.capabilities.osLimits.kind !== 'windows-job-object') throw new Error('Windows Job evidence required.');
    // The exact AUDIO/COORD standard-account port has not yet been attributed. Do not accept an invented receipt.
    // The incompatible-parent-Job negative also requires its separate native recipe and review.
    report.status = 'INCOMPLETE'; report.reasons = ['STANDARD_ACCOUNT_NOT_ATTESTED', 'JOB_REFUSAL_NOT_TESTED'];
  } catch {
    report.status = 'FAILED';
  }
  const canonical = qualificationSchema.parse(report);
  writeFileSync(join(evidence, 'qualification.json'), JSON.stringify(canonical, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ status: canonical.status, reasons: canonical.reasons, productWindowsQualified: false }));
  return canonical.status === 'INCOMPLETE' ? 2 : 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const options = parseArguments(process.argv.slice(2));
    if (options['--validate-toolchain']) { toolchainSchema.parse(jsonFile(resolve(options['--validate-toolchain']))); }
    else process.exitCode = diagnostic(options);
  } catch {
    console.error('ONE_WINDOWS_DIAGNOSTIC_ARGUMENTS_OR_REPORT_INVALID'); process.exitCode = 1;
  }
}
