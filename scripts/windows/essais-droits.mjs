// EFC-04 (audit du 21/12/2026) : les essais des droits et des disques Windows, ignorés par le contrôle Linux de chaque
// demande, sont-ils vraiment joués par la recette Windows ? Relit le rapport JSON de Vitest, écrit leur nombre au journal et dans
// le compte rendu du passage GitHub, et échoue si un fichier en joue moins que son minimum.
//
//   node scripts/windows/essais-droits.mjs <rapport.json> [--partielle]
//     --partielle : une part de la suite, ou une recette de quelques fichiers ; n'avoir aucun de ces essais est alors admis, et
//     écrit. Chaque part ne contient que ses fichiers : elle compte et contrôle les siens.
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PLAFOND, ignoresParFichier } from '../ci/essais-ignores.mjs';

/**
 * Essais joués au moins, par fichier : relevé du passage Windows 50317638185 du 18/12/2026 (suite complète en 6 parts, serveur
 * hébergé par GitHub). À monter quand des essais sont ajoutés ; à baisser seulement si des essais sont retirés, jamais parce
 * qu'ils sont ignorés. Baissés le 23/12/2026 : les trois essais du dossier d'un lot d'import (26 → 25, 22 → 20), retiré avec les
 * fichiers importés chiffrés (D-500).
 */
export const JOUES_AU_MOINS = Object.freeze({
  'tests/integration/d229-copies-sans-lien-r2.test.ts': 25,
  'tests/integration/d229-copies-sans-lien-revue.test.ts': 20,
  'tests/integration/d234-import-document-sans-lien.test.ts': 149,
  'tests/integration/f1a-deux-espaces.test.ts': 6,
  'tests/integration/f2-liste.test.ts': 23,
  'tests/integration/g1-creation-windows.test.ts': 1,
  'tests/integration/proxy-sspi-windows.test.ts': 4,
  'tests/integration/windows-extension-qualification.test.ts': 9,
  'tests/integration/workspace-acl.test.ts': 5,
  'tests/unit/acl-ntfs.test.ts': 42,
  'tests/unit/d229-dossier-reserve.test.ts': 42,
  'tests/unit/d231-paquet-wx.test.ts': 68,
  'tests/unit/d233-disque-sans-lettre-windows.test.ts': 4,
  'tests/unit/d233-marche-place.test.ts': 39,
  'tests/unit/d234-changement-dossier-windows.test.ts': 8,
  'tests/unit/f1a-lecture-lien-windows.test.ts': 10,
  'tests/unit/f2-liste-lien-windows.test.ts': 15,
});

/**
 * Tableau et refus d'un passage.
 * @param {Map<string, { ignores: number, total: number }>} parFichier
 * @param {Record<string, number>} plafondLinux essais que le contrôle Linux ignore, par fichier
 */
export function releverDroits(parFichier, plafondLinux, { partielle = false } = {}) {
  const lignes = [];
  const refus = [];
  let joues = 0;
  let ignores = 0;
  let ignoresLinux = 0;
  for (const [f, minimum] of Object.entries(JOUES_AU_MOINS)) {
    const r = parFichier.get(f);
    if (!r) continue;
    const ici = r.total - r.ignores;
    joues += ici;
    ignores += r.ignores;
    ignoresLinux += plafondLinux[f] ?? 0;
    lignes.push(`| ${f.replace(/^tests\//, '')} | ${ici} | ${minimum} | ${r.ignores} | ${plafondLinux[f] ?? 0} |`);
    if (ici < minimum) refus.push(`${f} : ${ici} essai(s) joué(s), minimum ${minimum}`);
  }
  if (!lignes.length && !partielle) refus.push('aucun essai des droits Windows dans ce rapport');
  const total = `Droits et disques Windows : ${joues} essais joués ici (dont ${ignoresLinux} que le contrôle Linux ignore), ${ignores} ignorés ici.`;
  const texte = lignes.length
    ? `### Essais des droits Windows (EFC-04)\n\n${total}\n\n| Fichier | Joués ici | Minimum | Ignorés ici | Ignorés par le contrôle Linux |\n|---|---:|---:|---:|---:|\n${lignes.join('\n')}\n`
    : '### Essais des droits Windows (EFC-04)\n\nAucun essai des droits Windows dans ce passage.\n';
  return { texte, refus };
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const args = process.argv.slice(2);
  const rapport = args.find((a) => !a.startsWith('--'));
  if (!rapport) throw new Error('Usage : node scripts/windows/essais-droits.mjs <rapport.json> [--partielle]');
  const { texte, refus } = releverDroits(ignoresParFichier(JSON.parse(readFileSync(rapport, 'utf8'))), JSON.parse(readFileSync(PLAFOND, 'utf8')), { partielle: args.includes('--partielle') });
  console.log(texte);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texte}\n`);
  if (refus.length) {
    console.error(`Essais des droits Windows non joués :\n- ${refus.join('\n- ')}`);
    process.exit(1);
  }
}
