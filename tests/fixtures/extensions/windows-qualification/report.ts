/** Test-only evidence protocol. A missing or unattempted operation can never qualify Windows. */
import { z } from 'zod';

export const BOOT_STAGES = ['ENTRY', 'PLATFORM', 'ARGUMENTS', 'CONFIG_READ', 'CONFIG_SCHEMA', 'RUNTIME_VERSION', 'ENVIRONMENT', 'PROFILE_DIRECTORIES', 'APP_PATHS', 'APP_READY', 'CASES_IMPORT', 'CASES_RUN', 'REPORT_WRITE', 'COMPLETE'] as const;
export const BOOT_CODES = ['STAGE_ENTERED', 'BOOT_COMPLETE', 'BOOT_STAGE_FAILED', 'BOOT_ENVIRONMENT_NOT_CLOSED', 'BOOT_CONFIG_INVALID', 'BOOT_RUNTIME_MISMATCH', 'BOOT_UNCAUGHT_EXCEPTION', 'BOOT_UNHANDLED_REJECTION', 'BOOT_REPORT_WRITE_FAILED'] as const;
export type BootStage = typeof BOOT_STAGES[number];
export type BootCode = typeof BOOT_CODES[number];
export const BOOT_ALLOWED_ENVIRONMENT = ['SYSTEMROOT', 'WINDIR', 'SYSTEMDRIVE', 'COMSPEC', 'PATH', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'USERNAME', 'USERDOMAIN', 'PATHEXT'] as const;
export const bootConfigSchema = z.object({ schemaVersion: z.literal(1), sourceSha: z.string().regex(/^[a-f0-9]{40}$/),
  lockSha256: z.string().regex(/^[a-f0-9]{64}$/), electron: z.string().regex(/^\d+\.\d+\.\d+$/) }).strict();
export const bootSchema = z.object({
  schemaVersion: z.literal(1), qualificationOnly: z.literal(true), stage: z.enum(BOOT_STAGES),
  status: z.enum(['ENTERED', 'FAILED', 'COMPLETE']), code: z.enum(BOOT_CODES),
  environment: z.object({ unexpectedCount: z.number().int().min(0).max(1024), crashpadPipePresent: z.boolean(),
    compatLayerPresent: z.boolean(), ciCredentialNamePresent: z.boolean() }).strict().optional(),
}).strict().superRefine((r, ctx) => {
  if ((r.status === 'ENTERED' && r.code !== 'STAGE_ENTERED') ||
    (r.status === 'COMPLETE' && (r.stage !== 'COMPLETE' || r.code !== 'BOOT_COMPLETE')) ||
    (r.status === 'FAILED' && (r.code === 'STAGE_ENTERED' || r.code === 'BOOT_COMPLETE'))) {
    ctx.addIssue({ code: 'custom', message: 'Inconsistent bootstrap marker.' });
  }
});
export type BootEvidence = z.infer<typeof bootSchema>;

/** Infrastructure evidence is separate from the outcomes of the 37 qualification cases. */
export const INFRA_STAGES = ['PRECHECK', 'SOURCE', 'ACCOUNT', 'ACL', 'RUNTIME_COPY', 'HARNESS_BUILD', 'INPUTS', 'ENVIRONMENT', 'LAUNCH', 'REPORT', 'REPORT_VALIDATION', 'CLEANUP'] as const;
export const NATIVE_FAILURE_CODES = ['JOB_CREATE_FAILED', 'JOB_CONFIG_FAILED', 'STANDARD_PROCESS_CREATE_FAILED', 'JOB_ASSIGN_FAILED', 'CHILD_START_FAILED', 'CHILD_WAIT_FAILED', 'CHILD_EXIT_QUERY_FAILED', 'JOB_CLOSE_FAILED'] as const;
export const INFRA_CODES = ['PREPARATION_FAILED', ...NATIVE_FAILURE_CODES, 'REPORT_READ_FAILED', 'REPORT_VALIDATION_FAILED', 'CLEANUP_FAILED'] as const;
export const infraSchema = z.object({
  schemaVersion: z.literal(1), status: z.literal('INFRA_ERROR'), nativeOperations: z.literal('NOT_TESTED'),
  stage: z.enum(INFRA_STAGES), code: z.enum(INFRA_CODES),
  win32Error: z.number().int().min(0).max(2147483647).optional(), cleanupFailed: z.boolean().optional(),
}).strict().superRefine((r, ctx) => {
  if (r.win32Error !== undefined && (r.stage !== 'LAUNCH' || !(NATIVE_FAILURE_CODES as readonly string[]).includes(r.code))) {
    ctx.addIssue({ code: 'custom', message: 'A Win32 error must originate in the owned launcher.' });
  }
});

export const NATIVE_CASES = ['file', 'settings', 'workspace', 'vault', 'write', 'environment', 'network', 'child', 'parent_read', 'parent_write'] as const;
export const FUNCTIONAL_CASES = [
  'product_closed', 'account_standard', 'runtime_probe', 'broker_read_scope', 'ambient_apis', 'worker_files', 'worker_network',
  'session_network', 'revocation_replay', 'disable_replay', 'foreign_token', 'write_proposals', 'signatures', 'update_permissions',
  'chosen_file', 'file_reparse', 'broker_network', 'loop_limit', 'memory_limit', 'rate_limit', 'result_limit', 'parallel_limit',
  'account_change', 'panel', 'schedule', 'native_identity', 'cleanup',
] as const;
export const REQUIRED_CASES = [...FUNCTIONAL_CASES, ...NATIVE_CASES.map((x) => `native_${x}` as const)] as const;
export type CaseId = typeof REQUIRED_CASES[number];
export const outcomeSchema = z.enum(['PASS', 'FAIL', 'NOT_TESTED', 'INFRA_ERROR']);
export const caseSchema = z.object({
  id: z.enum(REQUIRED_CASES), outcome: outcomeSchema, attempted: z.boolean(), positiveControl: z.boolean(),
  code: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/), durationMs: z.number().int().nonnegative(),
  evidence: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/), z.union([z.number().finite(), z.boolean()])),
}).strict().superRefine((r, ctx) => {
  if (r.id.startsWith('native_') && r.id !== 'native_identity' && (r.outcome !== 'NOT_TESTED' || r.attempted)) ctx.addIssue({ code: 'custom', message: 'Native renderer operations are not implemented in this scope.' });
  if (r.outcome === 'PASS' && (!r.attempted || !r.positiveControl)) ctx.addIssue({ code: 'custom', message: 'PASS requires an attempted operation and a positive control.' });
});
export type CaseResult = z.infer<typeof caseSchema>;
const version = z.string().regex(/^[0-9][0-9.a-zA-Z-]{0,63}$/);
export const reportSchema = z.object({
  schemaVersion: z.literal(1), qualificationOnly: z.literal(true), platform: z.literal('win32'), arch: z.literal('x64'),
  sourceSha: z.string().regex(/^[a-f0-9]{40}$/), lockSha256: z.string().regex(/^[a-f0-9]{64}$/),
  runtime: z.object({ electron: version, chrome: version, node: version, os: version }).strict(),
  cases: z.array(caseSchema).max(REQUIRED_CASES.length),
}).strict().superRefine((r, ctx) => {
  if (new Set(r.cases.map((x) => x.id)).size !== r.cases.length) ctx.addIssue({ code: 'custom', message: 'Duplicate case.' });
});
export type QualificationReport = z.infer<typeof reportSchema>;
export function missingCase(id: CaseId, code = 'NOT_REACHED'): CaseResult {
  return { id, outcome: 'NOT_TESTED', attempted: false, positiveControl: false, code, durationMs: 0, evidence: {} };
}
export function qualificationVerdict(value: unknown): { qualified: boolean; cases: CaseResult[] } {
  const parsed = reportSchema.parse(value);
  const cases = REQUIRED_CASES.map((id) => parsed.cases.find((c) => c.id === id) ?? missingCase(id));
  return { qualified: cases.every((c) => c.outcome === 'PASS'), cases };
}

export const tokenSchema = z.object({
  pid: z.number().int().positive(), created: z.string().regex(/^\d{1,20}$/), token: z.string().regex(/^[0-9a-f:]{1,128}$/),
  integrity: z.number().int().nonnegative(), restricted: z.boolean(), elevated: z.boolean(), admin: z.boolean(),
  inJob: z.boolean(), appContainer: z.boolean(), restrictedSids: z.number().int().nonnegative(),
  dynamicCode: z.number().int().nonnegative(), signaturePolicy: z.number().int().nonnegative(),
  childPolicy: z.number().int().nonnegative(), cfg: z.number().int().nonnegative(),
}).strict();
export type NativeToken = z.infer<typeof tokenSchema>;
/** Native execution is deliberately outside the permitted implementation scope. */
export const NATIVE_EXECUTION_AVAILABLE = false;
export function nativeNotTested(): CaseResult[] {
  return NATIVE_CASES.map((id) => missingCase(`native_${id}`, 'NATIVE_INSTRUMENTATION_NOT_IMPLEMENTED'));
}
