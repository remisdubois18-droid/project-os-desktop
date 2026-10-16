/**
 * Recette Excel/XLSB (FMT.recette-excel-vm) : contrat strict du reçu de `supervise-excel.ps1`. Un fichier JSON relu
 * n'est pas une attestation du système : il n'établit que la cohérence interne de ce que le superviseur déclare.
 */
const fail = () => { throw new Error('EXCEL_SUPERVISION_INVALID'); };
const requireValue = value => { if (!value) fail(); };
export const SUPERVISION_FIELDS = Object.freeze(['schema','manifestSha256','status','reason','excelExecutableSha256','timeoutSeconds','timedOut',
  'workerExitCode','activationAttempted','excelIdentityVerified','excelAssignedToJob','excelPid','excelCreationTime',
  'workerExited','excelExited','jobEmpty','jobClosed','untrackedActivationPossible','unexpectedExcelPresent',
  'cleanupSucceeded','observationSha256','windowsExecuted','productWindowsQualified']);
const reasons = ['PRECHECK_FAILED','WORKER_START_FAILED','IDENTITY_FAILED','TIMEOUT','OBSERVATION_FAILED','CLEANUP_UNPROVEN'];
export function validateSupervision(value, manifestSha256) {
  requireValue(value !== null && typeof value === 'object' && !Array.isArray(value));
  requireValue(Object.keys(value).length === SUPERVISION_FIELDS.length && SUPERVISION_FIELDS.every(k => Object.hasOwn(value,k)));
  requireValue(/^[0-9a-f]{64}$/.test(manifestSha256) && value.manifestSha256 === manifestSha256);
  requireValue(value.schema === 'project-os-excel-supervision/1');
  requireValue(['FAILED','OBSERVATION_COMPLETE'].includes(value.status));
  requireValue(value.reason === null || reasons.includes(value.reason));
  requireValue(Number.isSafeInteger(value.timeoutSeconds) && value.timeoutSeconds >= 10 && value.timeoutSeconds <= 300);
  for (const k of ['timedOut','activationAttempted','excelIdentityVerified','excelAssignedToJob','workerExited','excelExited',
    'jobEmpty','jobClosed','untrackedActivationPossible','unexpectedExcelPresent','cleanupSucceeded','windowsExecuted','productWindowsQualified']) {
    requireValue(typeof value[k] === 'boolean');
  }
  requireValue(value.productWindowsQualified === false);
  requireValue(value.excelExecutableSha256 === null || (typeof value.excelExecutableSha256 === 'string' && /^[0-9a-f]{64}$/.test(value.excelExecutableSha256)));
  requireValue(value.workerExitCode === null || (Number.isSafeInteger(value.workerExitCode) && value.workerExitCode >= -2147483648 && value.workerExitCode <= 4294967295));
  requireValue(value.excelPid === null || (Number.isSafeInteger(value.excelPid) && value.excelPid > 0 && value.excelPid <= 4294967295));
  requireValue(value.excelCreationTime === null || (typeof value.excelCreationTime === 'string' && /^[1-9][0-9]{0,18}$/.test(value.excelCreationTime) && BigInt(value.excelCreationTime) <= 9223372036854775807n));
  requireValue(value.observationSha256 === null || (typeof value.observationSha256 === 'string' && /^[0-9a-f]{64}$/.test(value.observationSha256)));
  requireValue(value.excelIdentityVerified === (value.excelPid !== null && value.excelCreationTime !== null));
  requireValue((value.excelPid === null) === (value.excelCreationTime === null));
  if (value.excelIdentityVerified) requireValue(value.activationAttempted && value.windowsExecuted && value.excelExecutableSha256 !== null);
  if (value.excelAssignedToJob || value.excelExited) requireValue(value.excelIdentityVerified);
  requireValue(value.untrackedActivationPossible === (value.activationAttempted && !value.excelIdentityVerified));
  if (value.cleanupSucceeded) requireValue(value.workerExited && value.jobEmpty && value.jobClosed &&
    !value.untrackedActivationPossible && !value.unexpectedExcelPresent && (!value.excelIdentityVerified || value.excelExited));
  if (value.status === 'OBSERVATION_COMPLETE') requireValue(value.reason === null && value.windowsExecuted && !value.timedOut &&
    value.workerExitCode === 0 && value.activationAttempted && value.excelIdentityVerified && value.excelAssignedToJob &&
    value.cleanupSucceeded && value.observationSha256 !== null);
  else requireValue(reasons.includes(value.reason));
  if (value.reason === 'TIMEOUT') requireValue(value.timedOut);
  if (value.reason === 'CLEANUP_UNPROVEN') requireValue(!value.cleanupSucceeded);
  return value;
}
