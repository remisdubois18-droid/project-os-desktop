// Taille des fichiers de code (US-053, constat ARCH-03 de l'audit du 2026-12-11, D-343) : aucun fichier de `src/` ne
// dépasse 1 500 lignes. Un fichier qui grossit se découpe par sous-domaine (exemple : les couches de
// `src/backend/modules/documents/service*.ts`). Les quelques fichiers déjà au-delà le jour de la règle sont listés
// ci-dessous avec leur taille de ce jour : ils ne doivent pas grossir ; une exception devenue inutile (fichier passé
// sous la limite ou retiré) fait échouer le contrôle pour qu'on la retire de la liste.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const MAX_LINES = 1500;
const ROOT = resolve('src');
/** Fichiers au-delà de la limite le 2026-12-15 → nombre de lignes à ne pas dépasser (dette restante, hors backend). */
const KNOWN = new Map([
  ['src/core/documents/wordml.ts', 1886],
  ['src/core/contracts/api/documents.ts', 1792],
  ['src/renderer/features/projects/views/KanbanView.tsx', 1555],
  ['src/core/connectors/spreadsheet.ts', 1533],
]);

const lineCount = (text) => (text.length === 0 ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0));

function* codeFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* codeFiles(p);
    else if (/\.(ts|tsx|mts|mjs|js)$/.test(e.name)) yield p;
  }
}

const problems = [];
const seen = new Set();
for (const file of codeFiles(ROOT)) {
  const rel = relative(resolve('.'), file).split(sep).join('/');
  const lines = lineCount(readFileSync(file, 'utf8'));
  const known = KNOWN.get(rel);
  if (known !== undefined) {
    seen.add(rel);
    if (lines > known) problems.push(`${rel} : ${lines} lignes, plus que les ${known} tolérées (fichier déjà trop long : le découper plutôt que l'allonger).`);
    else if (lines <= MAX_LINES) problems.push(`${rel} : ${lines} lignes, sous la limite : retirer son exception de scripts/check-file-size.mjs.`);
  } else if (lines > MAX_LINES) {
    problems.push(`${rel} : ${lines} lignes (limite ${MAX_LINES}) : découper par sous-domaine.`);
  }
}
for (const rel of KNOWN.keys()) if (!seen.has(rel)) problems.push(`${rel} : fichier absent : retirer son exception de scripts/check-file-size.mjs.`);

if (problems.length > 0) {
  console.error(`Taille des fichiers de code : ${problems.length} écart(s).`);
  for (const p of problems) console.error(`- ${p}`);
  process.exit(1);
}
console.log(`Taille des fichiers de code : conforme (aucun fichier au-delà de ${MAX_LINES} lignes hors ${KNOWN.size} exceptions qui ne grossissent pas).`);
