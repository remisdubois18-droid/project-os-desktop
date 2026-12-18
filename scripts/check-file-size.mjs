// Taille des fichiers de code (US-053, constat ARCH-03 de l'audit du 2026-12-11, D-343) : aucun fichier de `src/` ne
// dépasse 1 500 lignes. Un fichier qui grossit se découpe par sous-domaine (exemple : les couches de
// `src/backend/modules/documents/service*.ts`). Les quelques fichiers déjà au-delà le jour de la règle sont listés
// ci-dessous avec leur taille de ce jour : ils ne doivent pas grossir ; une exception devenue inutile (fichier passé
// sous la limite ou retiré) fait échouer le contrôle pour qu'on la retire de la liste.
// ARCH-N03 (audit du 2026-12-16, D-426) : le plafond toléré suit le fichier quand il raccourcit (cliquet : un fichier
// plus court que son plafond fait échouer le contrôle jusqu'à ce qu'on abaisse le plafond), et les essais (`tests/`) ont
// leur propre limite, plus large : 2 000 lignes.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

/** Zones contrôlées : dossier, limite, et fichiers déjà au-delà le jour de la règle → plafond (nombre de lignes actuel). */
const ZONES = [
  {
    label: 'fichiers de code',
    root: 'src',
    max: 1500,
    // Au-delà de la limite le 2026-12-15 (dette restante, hors backend) ; plafonds abaissés le 2026-12-17 (D-426).
    known: new Map([
      ['src/core/documents/wordml.ts', 1886],
      ['src/core/contracts/api/documents.ts', 1791],
      ['src/renderer/features/projects/views/KanbanView.tsx', 1537],
      ['src/core/connectors/spreadsheet.ts', 1532],
    ]),
  },
  {
    label: 'fichiers d’essais',
    root: 'tests',
    max: 2000,
    // Aucun fichier d'essai au-delà de 2 000 lignes le 2026-12-17 (le plus long : tests/unit/acl-ntfs.test.ts, 1 661).
    known: new Map(),
  },
];

const lineCount = (text) => (text.length === 0 ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0));

function* codeFiles(dir) {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* codeFiles(p);
    else if (/\.(ts|tsx|mts|mjs|js)$/.test(e.name)) yield p;
  }
}

const problems = [];
const summary = [];
for (const zone of ZONES) {
  const seen = new Set();
  for (const file of codeFiles(resolve(zone.root))) {
    const rel = relative(resolve('.'), file).split(sep).join('/');
    const lines = lineCount(readFileSync(file, 'utf8'));
    const known = zone.known.get(rel);
    if (known !== undefined) {
      seen.add(rel);
      if (lines > known) problems.push(`${rel} : ${lines} lignes, plus que les ${known} tolérées (fichier déjà trop long : le découper plutôt que l'allonger).`);
      else if (lines <= zone.max) problems.push(`${rel} : ${lines} lignes, sous la limite : retirer son exception de scripts/check-file-size.mjs.`);
      else if (lines < known) problems.push(`${rel} : ${lines} lignes, moins que son plafond de ${known} : abaisser ce plafond à ${lines} dans scripts/check-file-size.mjs.`);
    } else if (lines > zone.max) {
      problems.push(`${rel} : ${lines} lignes (limite ${zone.max} pour les ${zone.label}) : découper par sous-domaine.`);
    }
  }
  for (const rel of zone.known.keys()) if (!seen.has(rel)) problems.push(`${rel} : fichier absent : retirer son exception de scripts/check-file-size.mjs.`);
  summary.push(`${zone.root}/ : ${zone.max} lignes, ${zone.known.size} exception(s) qui ne grossissent pas`);
}

if (problems.length > 0) {
  console.error(`Taille des fichiers : ${problems.length} écart(s).`);
  for (const p of problems) console.error(`- ${p}`);
  process.exit(1);
}
console.log(`Taille des fichiers : conforme (${summary.join(' ; ')}).`);
