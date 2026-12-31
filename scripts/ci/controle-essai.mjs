// Installateur d'essai, fabriqué à la demande sur main ou version-2 (VIT-29, audit du 31/12/2026, D-1448) : il s'installe sur un vrai poste, avec de vraies
// données. Il ne se fabrique donc que d'un commit dont les vérifications, l'analyse de sécurité et les parcours d'écran complets sont verts. La case
// « Fabriquer quand même » du lancement passe outre ; ce qui manque est alors écrit dans le résumé du passage.
//
//   node scripts/ci/controle-essai.mjs <commit>      (dans le flux : $GITHUB_SHA ; QUAND_MEME=true si la case est cochée)
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fetchJson, passagesExiges } from './passages.mjs';

/**
 * @param {{ fetchJson: (url: string) => Promise<{ ok: boolean, status?: number, json?: any, erreur?: string }> }} fx
 * @param {string} commit
 * @param {boolean} quandMeme
 * @returns {Promise<{ code: 0 | 1, lignes: string[] }>}
 */
export async function controlerEssai(fx, commit, quandMeme) {
  const { verts, manquants } = await passagesExiges(fx, commit);
  if (manquants.length === 0) return { code: 0, lignes: ['Tout est vert sur ce commit :', ...verts.map((l) => `- ${l}`)] };
  const liste = [...manquants, ...verts].map((l) => `- ${l}`);
  if (quandMeme) return { code: 0, lignes: ['Installateur d’essai fabriqué quand même, à la demande. Tout n’est pas vert sur ce commit :', ...liste] };
  return {
    code: 1,
    lignes: [
      'Fabrication refusée : tout n’est pas vert sur ce commit.',
      ...liste,
      'Attendez la fin de ce qui court, relancez ce qui est rouge (« Re-run failed jobs ») et lancez « Parcours d’écran » sur cette branche s’il n’a pas été joué, puis relancez la fabrication. Pour un essai pressé, cochez « Fabriquer quand même ».',
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const commit = process.argv[2] ?? '';
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    console.error('Usage : node scripts/ci/controle-essai.mjs <commit en 40 signes>');
    process.exit(2);
  }
  const { code, lignes } = await controlerEssai({ fetchJson }, commit, process.env.QUAND_MEME === 'true');
  (code ? console.error : console.log)(lignes.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Vérifications de ce commit\n\n${lignes.join('\n')}\n`);
  process.exit(code);
}
