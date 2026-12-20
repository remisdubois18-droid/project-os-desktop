// Empreinte SHA-256 d'un installateur remis, publiée à un endroit que seul le propriétaire contrôle (audit du 18/12/2026,
// chantier S6, constat RES-01).
//
// Pourquoi : l'installateur n'est pas signé (D-338, D-389) et la valeur de référence voyageait dans le même paquet que les
// morceaux (assembler-installateur.cmd). Qui remplace tout le paquet remplace aussi l'empreinte. Publiée dans la page
// « v<version> » des publications GitHub du dépôt (écriture réservée au propriétaire), elle se compare par un autre chemin.
//
//   node scripts/empreinte-remise.mjs [complet]   après `version-remise.mjs etiqueter` (enchaîné par `npm run dist:win`
//                                                 et `npm run dist:win:complet`) :
//     1. calcule l'empreinte de release/Project-OS-Setup-<version>[-complet].exe et l'écrit à côté (.sha256) ;
//     2. vérifie que l'étiquette v<version> publiée désigne le commit construit ;
//     3. crée la publication « v<version> » (ou complète son texte) avec la ligne « <EMPREINTE>  <fichier> », sans jamais
//        remplacer une empreinte déjà publiée pour le même fichier (deux fichiers différents sous un même nom : refus) ;
//     4. relit la publication et vérifie que la ligne y figure.
//   Jeton d'écriture du propriétaire : GH_TOKEN ou GITHUB_TOKEN, sinon celui de `gh auth token` s'il est connecté. Sans
//   jeton : code d'échec et consigne de ne pas remettre l'installateur avant publication. Aucun installateur n'est déposé
//   en ligne : seule l'empreinte l'est.
// Le paquet de recette (POS_DIST_RECETTE=1, jamais remis) et une copie de travail modifiée (jamais étiquetée) sont ignorés.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isEntryPoint, isRecetteBuild } from './check-package.mjs';
import { SOURCES_REPO } from './publier-sources-tierces.mjs';
import { remoteTag, tagOf } from './version-remise.mjs';

/** Nom de l'installateur d'une version (« complet » : D-334). */
export const installerName = (version, edition = 'leger') => `Project-OS-Setup-${version}${edition === 'complet' ? '-complet' : ''}.exe`;

/** Page publique où le propriétaire publie les empreintes d'une version. */
export const pageOf = (version) => `https://github.com/${SOURCES_REPO}/releases/tag/${tagOf(version)}`;

/** Ligne publiée (même forme que `sha256sum`, empreinte en majuscules comme Get-FileHash et certutil). */
export const lineOf = (file, hash) => `${hash.toUpperCase()}  ${file}`;

const LINE = /^([0-9A-Fa-f]{64}) {2}(\S+)$/gm;

/**
 * Empreintes publiées dans un texte : nom de fichier → empreinte (majuscules). Un nom écrit avec deux empreintes
 * différentes (texte retouché à la main) vaut `null` : il n'a plus de valeur de référence sûre.
 */
export function publishedHashes(body) {
  const out = new Map();
  for (const m of String(body ?? '').matchAll(LINE)) {
    const h = m[1].toUpperCase();
    out.set(m[2], out.has(m[2]) && out.get(m[2]) !== h ? null : h);
  }
  return out;
}

/** Texte d'une nouvelle publication. */
export function newBody(version, file, hash) {
  return [
    `Empreintes SHA-256 des installateurs Project OS ${version} remis à la main. Aucun installateur n'est déposé ici.`,
    '',
    'Avant d’installer, tapez dans PowerShell : Get-FileHash .\\<installateur>.exe -Algorithm SHA256',
    'puis comparez la valeur avec la ligne du même nom ci-dessous. Une seule lettre différente : n’installez pas.',
    '',
    '```',
    lineOf(file, hash),
    '```',
    '',
  ].join('\n');
}

/**
 * Ajoute la ligne d'un fichier au texte d'une publication existante. Rend `{ body }` (texte à écrire, `null` si la ligne y
 * est déjà) ou `{ conflict }` (une autre empreinte est déjà publiée sous ce nom).
 */
export function addLine(body, file, hash) {
  const hashes = publishedHashes(body);
  if (hashes.has(file)) {
    const known = hashes.get(file);
    if (known === hash.toUpperCase()) return { body: null };
    return { conflict: known ?? 'plusieurs empreintes différentes' };
  }
  const text = String(body ?? '');
  // Ligne ajoutée juste après la dernière empreinte déjà publiée (dans son bloc) ; sinon un bloc neuf en fin de texte.
  const last = [...text.matchAll(LINE)].at(-1);
  if (last) {
    const at = last.index + last[0].length;
    return { body: `${text.slice(0, at)}\n${lineOf(file, hash)}${text.slice(at)}` };
  }
  return { body: `${text.trimEnd()}\n\n\`\`\`\n${lineOf(file, hash)}\n\`\`\`\n` };
}

/**
 * Séquence complète. Effets en paramètres (essais sans réseau).
 * @param {{
 *   edition: 'leger' | 'complet',
 *   env: NodeJS.ProcessEnv,
 *   git: (args: string[]) => { status: number | null, stdout?: string, error?: unknown },
 *   readFile: (path: string) => Buffer,
 *   writeFile: (path: string, text: string) => void,
 *   exists: (path: string) => boolean,
 *   token: () => string | null,
 *   api: (method: string, url: string, token: string, body?: object) => Promise<{ ok: boolean, status?: number, json?: any, erreur?: string }>,
 * }} fx
 * @returns {Promise<{ code: number, messages: string[] }>}
 */
export async function publierEmpreinte(fx) {
  if (isRecetteBuild(fx.env)) return { code: 0, messages: ['Paquet de recette : aucune empreinte publiée (il n’est jamais remis).'] };
  let version;
  try {
    ({ version } = JSON.parse(String(fx.readFile('package.json'))));
  } catch (e) {
    return { code: 1, messages: [`package.json illisible (${e instanceof Error ? e.message : String(e)}) : aucune empreinte publiée.`] };
  }
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return { code: 1, messages: [`Version de package.json invalide : ${JSON.stringify(version)}.`] };
  const status = fx.git(['status', '--porcelain', '--untracked-files=no']);
  if (status.status !== 0 || status.error != null || String(status.stdout ?? '').trim() !== '')
    return { code: 0, messages: ['Modifications non enregistrées : aucune empreinte publiée ; cet installateur n’est pas à remettre.'] };

  const file = installerName(version, fx.edition);
  const path = `release/${file}`;
  if (!fx.exists(path)) return { code: 1, messages: [`${path} introuvable : aucune empreinte publiée.`] };
  const hash = createHash('sha256').update(fx.readFile(path)).digest('hex').toUpperCase();
  fx.writeFile(`${path}.sha256`, `${lineOf(file, hash)}\n`);
  const messages = [`Empreinte SHA-256 de ${file} : ${hash} (écrite dans ${path}.sha256).`];
  const stop = (m) => ({ code: 1, messages: [...messages, m, `Ne remettez pas cet installateur avant que son empreinte soit publiée : relancez « node scripts/empreinte-remise.mjs${fx.edition === 'complet' ? ' complet' : ''} ».`] });

  const head = fx.git(['rev-parse', '--verify', 'HEAD^{commit}']);
  const commit = head.status === 0 && head.error == null ? String(head.stdout ?? '').trim() : '';
  const tag = tagOf(version);
  const remote = remoteTag(fx, tag);
  if (!commit || remote !== commit) return stop(`L'étiquette ${tag} publiée ne désigne pas le commit construit (${remote ? remote.slice(0, 9) : remote === null ? 'absente' : 'dépôt injoignable'}).`);

  const token = fx.token();
  if (!token)
    return stop(
      'Aucun jeton d’écriture GitHub (GH_TOKEN, GITHUB_TOKEN, ou « gh auth login ») : empreinte non publiée. Jeton du propriétaire seulement, avec le droit « Contents : écriture » sur le dépôt ; ne l’écrivez dans aucun fichier.',
    );
  const api = `https://api.github.com/repos/${SOURCES_REPO}/releases`;
  const existing = await fx.api('GET', `${api}/tags/${tag}`, token);
  if (existing.ok) {
    const next = addLine(existing.json?.body, file, hash);
    if (next.conflict) return stop(`Une autre empreinte est déjà publiée pour ${file} (${next.conflict}) : deux fichiers différents ne portent jamais le même nom. Montez la version et reconstruisez.`);
    if (next.body !== null) {
      const r = await fx.api('PATCH', `${api}/${existing.json.id}`, token, { body: next.body });
      if (!r.ok) return stop(`Mise à jour de la publication ${tag} refusée (${r.erreur ?? `réponse ${r.status}`}).`);
    }
  } else if (existing.status === 404) {
    const r = await fx.api('POST', api, token, { tag_name: tag, name: `Project OS ${version} — empreintes`, body: newBody(version, file, hash), draft: false, prerelease: false, make_latest: 'false' });
    if (!r.ok) return stop(`Création de la publication ${tag} refusée (${r.erreur ?? `réponse ${r.status}`}).`);
  } else return stop(`Publication ${tag} illisible (${existing.erreur ?? `réponse ${existing.status}`}).`);

  // Relecture : la page publique porte bien cette empreinte.
  const check = await fx.api('GET', `${api}/tags/${tag}`, token);
  if (!check.ok || check.json?.draft || publishedHashes(check.json?.body).get(file) !== hash) return stop(`Relecture de la publication ${tag} : l'empreinte de ${file} n'y figure pas.`);
  return { code: 0, messages: [...messages, `Empreinte publiée et relue : ${pageOf(version)}`, `Donnez cette adresse à la personne qui reçoit l’installateur, par un autre moyen que le fichier lui-même.`] };
}

/** Jeton d'écriture : variable d'environnement, sinon `gh auth token` (GitHub CLI connecté), sinon `null`. */
function token() {
  const env = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (env) return env;
  const r = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8', shell: process.platform === 'win32' });
  const t = r.status === 0 && r.error == null ? String(r.stdout ?? '').trim() : '';
  return t || null;
}

async function api(method, url, tok, body) {
  try {
    const res = await fetch(url, {
      method,
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'project-os-remise', authorization: `Bearer ${tok}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    return { ok: res.ok, status: res.status, json: res.ok ? await res.json() : undefined };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : String(e) };
  }
}

if (isEntryPoint(import.meta.url)) {
  const arg = process.argv[2];
  if (arg !== undefined && arg !== 'complet') {
    console.error('Usage : node scripts/empreinte-remise.mjs [complet]');
    process.exit(2);
  }
  const { code, messages } = await publierEmpreinte({
    edition: arg === 'complet' ? 'complet' : 'leger',
    env: process.env,
    git: (args) => spawnSync('git', args, { encoding: 'utf8' }),
    readFile: (path) => readFileSync(path),
    writeFile: (path, text) => writeFileSync(path, text),
    exists: existsSync,
    token,
    api,
  });
  for (const m of messages) (code ? console.error : console.log)(m);
  process.exit(code);
}
