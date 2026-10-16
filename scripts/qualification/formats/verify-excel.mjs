/**
 * Recette Excel/XLSB (FMT.recette-excel-vm) : contrôle hors ligne des cas publiés et comparaison d'une observation
 * Excel avec l'oracle. Ne lance pas Excel, aucun réseau, n'écrit aucun résultat par-dessus un fichier existant.
 *   --prepared <dossier> --manifest-sha <empreinte>                       → INPUTS_MATCH_MANIFEST (code 0)
 *   --prepared <dossier> --manifest-sha <empreinte> --observation <json>  → OBSERVED_MATCH 0, MISMATCH 1, NOT_TESTED 2
 * Entrée invalide : code 3. Le code 0 de la comparaison ne prouve pas la fin d'Excel : `verify-supervised-excel.mjs`.
 */
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import { assertOrdinaryAncestors } from './export-publication.mjs';
import { pathToFileURL } from 'node:url';
import { compareExcel, decodeEvidence, digest, readEvidence, validateManifest } from './excel-contract.mjs';

export function run(args) {
  const values = Object.create(null);
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i], value = args[i + 1];
    if (!['--prepared', '--observation', '--manifest-sha'].includes(key) || !value || value.startsWith('--') || Object.hasOwn(values, key)) throw new Error('ARGUMENTS_INVALID');
    values[key] = value;
  }
  if (!values['--prepared'] || !/^[0-9a-f]{64}$/.test(values['--manifest-sha'] ?? '')) throw new Error('ARGUMENTS_INVALID');
  const root = resolve(values['--prepared']);
  assertOrdinaryAncestors(root, false);
  // Publication interrompue : refusée même si un manifeste est présent.
  if (existsSync(join(root, 'INCOMPLETE.json'))) throw new Error('INCOMPLETE_PUBLICATION');
  const bytes = readEvidence(join(root, 'manifest.json'), 16384);
  if (digest(bytes) !== values['--manifest-sha']) throw new Error('MANIFEST_CHANGED');
  const manifest = validateManifest(decodeEvidence(bytes));
  for (const item of manifest.cases) {
    assertOrdinaryAncestors(join(root, item.file), true);
    const data = readEvidence(join(root, item.file), 10 * 1024 * 1024);
    if (data.length !== item.bytes || digest(data) !== item.sha256 || !data.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4]))) throw new Error('INPUT_CHANGED');
  }
  if (!values['--observation']) return { code: 0, report: { schema: 'project-os-excel-preflight/1', status: 'INPUTS_MATCH_MANIFEST',
    sourceSha: manifest.sourceSha, manifestSha256: digest(bytes), productWindowsQualified: false, authenticityAttested: false } };
  const result = compareExcel(manifest, decodeEvidence(readEvidence(resolve(values['--observation']))), digest(bytes));
  return { code: result.status === 'OBSERVED_MATCH' ? 0 : result.status === 'NOT_TESTED' ? 2 : 1, report: result };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { const result = run(process.argv.slice(2)); process.stdout.write(JSON.stringify(result.report) + '\n'); process.exitCode = result.code; }
  catch { process.stderr.write('FORMAT_EVIDENCE_INVALID\n'); process.exitCode = 3; }
}
