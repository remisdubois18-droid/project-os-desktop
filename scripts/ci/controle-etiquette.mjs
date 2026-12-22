// P2 (décision du propriétaire du 21/12/2026, EFC-01) : la fabrication d'un installateur REMIS, lancée sur GitHub par
// l'étiquette v<version>, ne part que d'une étiquette juste. Contrôlé sur la machine GitHub avant toute construction :
//   - l'étiquette est exactement « v » + la version de package.json ;
//   - cette version a son entrée « ## <version> » dans docs/guide/NOUVEAUTES.md ;
//   - elle n'est pas une version déjà remise (scripts/distributed-versions.mjs) ;
//   - le commit étiqueté est dans main (origin/main, relu par git fetch).
// Les contrôles en ligne de la remise (sources des logiciels libres publiées, parcours d'écran verts) sont faits sur le
// poste par `npm run remise:github` avant de poser l'étiquette (scripts/version-remise.mjs).
//
//   node scripts/ci/controle-etiquette.mjs <étiquette>      (dans le flux : $GITHUB_REF_NAME)
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DISTRIBUTED_VERSIONS } from '../distributed-versions.mjs';
import { CHANGELOG, hasChangelogEntry, tagOf } from '../version-remise.mjs';

/**
 * @param {{ tag: string, version: unknown, changelog: string, inMain: boolean }} a
 * @returns {string[]} problèmes (vide : fabrication permise)
 */
export function problemesEtiquette({ tag, version, changelog, inMain }) {
  const out = [];
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return [`Version de package.json invalide : ${JSON.stringify(version)}.`];
  if (tag !== tagOf(version)) out.push(`Étiquette « ${tag} » différente de la version de package.json (${tagOf(version)}) : rien n'est fabriqué.`);
  if (!hasChangelogEntry(changelog, version)) out.push(`${CHANGELOG} n'a pas d'entrée « ## ${version} ».`);
  if (DISTRIBUTED_VERSIONS.includes(version)) out.push(`Version ${version} déjà remise : montez la version avant d'étiqueter.`);
  if (!inMain) out.push(`Le commit étiqueté n'est pas dans main : un installateur remis se fabrique depuis main.`);
  return out;
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const tag = process.argv[2] ?? '';
  const git = (args) => spawnSync('git', args, { encoding: 'utf8' });
  // main relu ; à défaut, celui que le checkout complet (fetch-depth: 0) a déjà rapporté. Ni l'un ni l'autre : refus dit
  // comme tel, jamais un faux « hors de main ».
  git(['fetch', '--quiet', 'origin', '+refs/heads/main:refs/remotes/origin/main']);
  if (git(['rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main']).status !== 0) {
    console.error('Fabrication refusée : la branche main du dépôt est illisible ici (git fetch origin main) ; relancez le passage.');
    process.exit(1);
  }
  const inMain = git(['merge-base', '--is-ancestor', 'HEAD', 'refs/remotes/origin/main']).status === 0;
  const problemes = problemesEtiquette({
    tag,
    version: JSON.parse(readFileSync('package.json', 'utf8')).version,
    changelog: readFileSync(CHANGELOG, 'utf8'),
    inMain,
  });
  if (problemes.length) {
    console.error(`Fabrication refusée :\n- ${problemes.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`Étiquette ${tag} : version, nouveautés et commit de main conformes.`);
}
