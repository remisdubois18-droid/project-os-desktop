// Passages des flux GitHub sur un commit : lus par la remise d'un installateur (scripts/version-remise.mjs, D-387) et par sa fabrication à la demande
// (scripts/ci/controle-essai.mjs, D-1448). Aucun paquet à installer.

/** Dépôt lu, public : aucun jeton n'est exigé. */
export const DEPOT = 'remisdubois18-droid/project-os-desktop';
export const VERIFICATIONS = 'verifications.yml';
export const SECURITE = 'securite.yml';
export const PARCOURS = 'parcours-ecran.yml';
export const RECETTE_WINDOWS = 'recette-windows.yml';

/**
 * Dernier passage terminé d'un flux pour un commit : `{ conclusion, url }`, le vert d'abord ; `null` si aucun, `{ enCours, url }` s'il n'est pas fini, ou
 * `{ erreur }`.
 * @param {{ fetchJson: (url: string) => Promise<{ ok: boolean, status?: number, json?: any, erreur?: string }> }} fx
 * @param {string} workflow
 * @param {string} commit
 */
export async function dernierPassage(fx, workflow, commit) {
  const r = await fx.fetchJson(`https://api.github.com/repos/${DEPOT}/actions/workflows/${workflow}/runs?head_sha=${commit}&per_page=30`);
  if (!r.ok) return { erreur: r.erreur ?? `réponse ${r.status}` };
  const runs = (r.json?.workflow_runs ?? []).filter((x) => x.head_sha === commit);
  const finis = runs.filter((x) => x.status === 'completed');
  const choisi = finis.find((x) => x.conclusion === 'success') ?? (runs.length > finis.length ? null : finis[0]);
  if (choisi) return { conclusion: choisi.conclusion, url: choisi.html_url };
  const enCours = runs.find((x) => x.status !== 'completed');
  return enCours ? { enCours: true, url: enCours.html_url } : null;
}

/** État d'un passage, à lire : « aucun passage », « en cours (adresse) », « failure (adresse) ». */
export function etatDe(passage) {
  if (passage === null) return 'aucun passage';
  if (passage.erreur) return `état illisible (${passage.erreur})`;
  return `${passage.enCours ? 'en cours' : passage.conclusion} (${passage.url})`;
}

/** Lecture JSON d'une adresse de l'API GitHub (jeton facultatif : GH_TOKEN ou GITHUB_TOKEN). */
export async function fetchJson(url) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  try {
    const res = await fetch(url, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'project-os-remise', ...(token ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(30_000) });
    return { ok: res.ok, status: res.status, json: res.ok ? await res.json() : undefined };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : String(e) };
  }
}

/** Flux qui doivent être verts sur le commit d'un installateur. */
export const EXIGES = [
  { flux: VERIFICATIONS, nom: 'Vérifications automatiques' },
  { flux: SECURITE, nom: 'Sécurité du code' },
  { flux: PARCOURS, nom: "Parcours d'écran" },
];

/**
 * Ce qui est vert et ce qui ne l'est pas, une ligne par flux exigé.
 * @returns {Promise<{ verts: string[], manquants: string[] }>}
 */
export async function passagesExiges(fx, commit) {
  const out = { verts: [], manquants: [] };
  for (const { flux, nom } of EXIGES) {
    const passage = await dernierPassage(fx, flux, commit);
    const vert = passage?.conclusion === 'success';
    (vert ? out.verts : out.manquants).push(`${nom} sur ${commit.slice(0, 9)} : ${vert ? `vert (${passage.url})` : etatDe(passage)}`);
  }
  return out;
}
