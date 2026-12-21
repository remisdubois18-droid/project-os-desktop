// EFC-04 (audit du 21/12/2026) : essais ignorés, par composant, avec un plafond qui échoue s'il augmente.
//
// Un essai ignoré ne prouve rien : un composant absent du poste d'essai (lecteur .mpp, ODB, OneNote, Java…) ou un essai propre
// à Windows. Ce script lit le rapport JSON de Vitest (`--reporter=json --outputFile.json=…`), publie un tableau par composant
// (journal, et résumé du passage GitHub si GITHUB_STEP_SUMMARY est défini), puis compare, FICHIER PAR FICHIER, le nombre
// d'essais ignorés au plafond de scripts/ci/plafond-essais-ignores.json. Plafond par fichier, et non par passage : le compte
// d'un fichier ne dépend pas de la part (--shard) où il tourne, chaque part se contrôle seule.
//   - un fichier qui ignore plus d'essais que son plafond (0 s'il n'est pas listé) : échec, avec le fichier et le motif ;
//   - un fichier qui en ignore moins : simple avis « plafond à baisser » (jamais un échec).
//
//   node scripts/ci/essais-ignores.mjs <rapport.json> [--plafond <fichier.json>]
//   node scripts/ci/essais-ignores.mjs <rapport.json> --relever     (écrit sur la sortie le plafond constaté, à relire)
import { appendFileSync, readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PLAFOND = 'scripts/ci/plafond-essais-ignores.json';

/** Composant d'un fichier d'essai (premier motif qui correspond) ; « autre » sinon. */
export const COMPOSANTS = [
  ['Lecteur .mpp (MPXJ)', /mpp/],
  ['Lecteur ODB (bases LibreOffice)', /odb/],
  ['Lecteur OneNote', /(^|[/-])one[-.]|onenote/],
  ['Lecteur Access', /access|d341-java|java-embarque/],
  ['LibreOffice', /libreoffice/],
  ['Sources des logiciels libres', /sources-tierces/],
  ['Windows (droits NTFS, disques, liens)', /acl|ntfs|windows|d229|d233|d234|f1a|f2-liste|paquet-wx/],
];
export const composant = (fichier) => COMPOSANTS.find(([, motif]) => motif.test(fichier))?.[0] ?? 'autre';

const IGNORE = new Set(['skipped', 'pending', 'todo']);

/**
 * Essais ignorés par fichier (chemin relatif à `racine`, séparateur « / »).
 * @param {{ testResults: { name: string, assertionResults: { status: string }[] }[] }} rapport
 * @returns {Map<string, { ignores: number, total: number }>}
 */
export function ignoresParFichier(rapport, racine = process.cwd()) {
  const out = new Map();
  for (const t of rapport.testResults ?? []) {
    const f = relative(racine, t.name).split(sep).join('/');
    const total = t.assertionResults.length;
    const ignores = t.assertionResults.filter((a) => IGNORE.has(a.status)).length;
    out.set(f, { ignores, total });
  }
  return out;
}

/** Tableau Markdown par composant (seulement les composants qui ont des essais ignorés). */
export function tableau(parFichier) {
  const groupes = new Map();
  for (const [f, { ignores, total }] of parFichier) {
    if (!ignores) continue;
    const g = groupes.get(composant(f)) ?? { ignores: 0, total: 0, fichiers: [] };
    g.ignores += ignores;
    g.total += total;
    g.fichiers.push(`${f.replace(/^tests\//, '')} (${ignores})`);
    groupes.set(composant(f), g);
  }
  if (!groupes.size) return 'Aucun essai ignoré.\n';
  const lignes = ['| Composant | Essais ignorés | sur | Fichiers |', '|---|---:|---:|---|'];
  for (const [nom, g] of [...groupes].sort((a, b) => b[1].ignores - a[1].ignores)) lignes.push(`| ${nom} | ${g.ignores} | ${g.total} | ${g.fichiers.join(', ')} |`);
  return `${lignes.join('\n')}\n`;
}

/** Écarts au plafond : `trop` fait échouer, `aBaisser` informe. */
export function comparer(parFichier, plafond) {
  const trop = [];
  const aBaisser = [];
  for (const [f, { ignores }] of parFichier) {
    const max = plafond[f] ?? 0;
    if (ignores > max) trop.push(`${f} : ${ignores} essai(s) ignoré(s), plafond ${max} (${composant(f)})`);
    else if (ignores < max) aBaisser.push(`${f} : ${ignores} ignoré(s), plafond ${max}`);
  }
  return { trop, aBaisser };
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const args = process.argv.slice(2);
  const rapportFichier = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--plafond');
  if (!rapportFichier) throw new Error('Usage : node scripts/ci/essais-ignores.mjs <rapport.json> [--plafond <fichier.json>] [--relever]');
  const parFichier = ignoresParFichier(JSON.parse(readFileSync(rapportFichier, 'utf8')));
  if (args.includes('--relever')) {
    const constate = Object.fromEntries([...parFichier].filter(([, v]) => v.ignores > 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, v]) => [f, v.ignores]));
    process.stdout.write(`${JSON.stringify(constate, null, 2)}\n`);
    process.exit(0);
  }
  const i = args.indexOf('--plafond');
  const plafond = JSON.parse(readFileSync(i >= 0 ? args[i + 1] : PLAFOND, 'utf8'));
  delete plafond._lisez_moi;
  const texte = `### Essais ignorés (EFC-04)\n\n${tableau(parFichier)}`;
  console.log(texte);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texte}\n`);
  const { trop, aBaisser } = comparer(parFichier, plafond);
  if (aBaisser.length) console.log(`Plafond à baisser (${PLAFOND}) :\n- ${aBaisser.join('\n- ')}`);
  if (trop.length) {
    console.error(`Essais ignorés au-delà du plafond (${PLAFOND}) : un composant manque sur le poste d'essai, ou un essai a été mis de côté.\n- ${trop.join('\n- ')}`);
    // Relevé de ce passage, à recopier dans le plafond seulement si l'écart est voulu (raison dite dans la demande).
    const releve = Object.fromEntries([...parFichier].filter(([, v]) => v.ignores > 0).map(([f, v]) => [f, v.ignores]));
    console.error(`Relevé de ce passage : ${JSON.stringify(releve)}`);
    process.exit(1);
  }
  console.log('Essais ignorés : aucun fichier au-delà de son plafond.');
}
