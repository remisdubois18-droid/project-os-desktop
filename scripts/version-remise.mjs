// Numéro de version et étiquette d'un installateur remis (OPS-N01, audit du 2026-12-16, chantier B8).
//
// Règle : 0.9.N, N augmente à chaque installateur remis à quelqu'un ; 1.0.0 à la première diffusion. Chaque version
// remise a son étiquette git « v<version> » et son entrée « ## <version> » dans docs/guide/NOUVEAUTES.md (une ligne en français
// simple par changement visible, montrée dans l'aide de l'application).
//
//   node scripts/version-remise.mjs verifier    avant la construction : refuse une version sans entrée dans les nouveautés,
//                                               ou dont l'étiquette existe déjà sur un AUTRE commit (deux installateurs
//                                               de deux commits différents ne portent jamais le même numéro) ;
//                                               Puis, en ligne (OPS-R01, audit du 2026-12-17 ; au moment de la remise,
//                                               jamais en passage récurrent) : le commit appartient à main (origin) ;
//                                               l'étiquette publiée v<version>, si elle existe, désigne ce commit ; les
//                                               sources des logiciels libres que promet l'avis livré sont en ligne, au
//                                               complet ; un passage vert des « Parcours d'écran » existe pour ce commit
//                                               (sinon confirmation demandée, ou POS_REMISE_SANS_PARCOURS=1) ;
//                                               Audit du 18/12/2026 (chantier S6) : les « Vérifications automatiques »
//                                               (contrôles, essais unitaires, suite complète) et la « Sécurité du code »
//                                               (CodeQL, gitleaks) ont un passage vert sur ce commit, sinon refus sans
//                                               contournement ; une « Recette Windows » en échec sur ce commit est un
//                                               refus ; sans recette concluante, confirmation demandée (ou
//                                               POS_REMISE_SANS_RECETTE=1) ;
//   node scripts/version-remise.mjs etiqueter   après une construction acceptée : pose l'étiquette légère v<version> sur
//                                               le commit construit, la publie (git push origin v<version>) et vérifie
//                                               qu'elle est en ligne (OPS-N01).
//
// Enchaîné par `npm run dist:win` et `npm run dist:win:complet` (package.json). Le paquet de recette (POS_DIST_RECETTE=1,
// jamais remis) n'est ni contrôlé ni étiqueté. Une copie de travail modifiée (fichiers suivis) est construite, mais jamais
// étiquetée : son installateur ne doit pas être remis. Les versions déjà remises avant cette règle restent refusées par
// scripts/distributed-versions.mjs.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { isEntryPoint, isRecetteBuild } from './check-package.mjs';
import { SOURCES_REPO, assetNames, releaseTag } from './publier-sources-tierces.mjs';

export const CHANGELOG = 'docs/guide/NOUVEAUTES.md';

/** Étiquette git d'une version. */
export const tagOf = (version) => `v${version}`;

/** Vrai si NOUVEAUTES.md a un titre « ## <version> » (suivi d'une fin de ligne, d'une espace ou d'un tiret). */
export function hasChangelogEntry(text, version) {
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^## ${escaped}(?:[ \\t]|$)`, 'm').test(text);
}

/**
 * Effets git : `git(args)` rend `{ status, stdout }` (stdout texte, sans fin de ligne finale).
 * @typedef {{ git: (args: string[]) => { status: number | null, stdout?: string, error?: unknown }, readFile: (path: string) => string, env: NodeJS.ProcessEnv }} Fx
 */

/** Commit courant (empreinte complète) ou `null` si git est absent ou si le dossier n'est pas un dépôt. */
function head(fx) {
  const r = fx.git(['rev-parse', '--verify', 'HEAD^{commit}']);
  return r.status === 0 && r.error == null ? String(r.stdout ?? '').trim() || null : null;
}

/** Commit désigné par l'étiquette, ou `null` si elle n'existe pas. */
function tagged(fx, tag) {
  const r = fx.git(['rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`]);
  return r.status === 0 && r.error == null ? String(r.stdout ?? '').trim() || null : null;
}

/** Vrai si des fichiers suivis ont des modifications non enregistrées. */
function dirty(fx) {
  const r = fx.git(['status', '--porcelain', '--untracked-files=no']);
  return r.status !== 0 || r.error != null || String(r.stdout ?? '').trim() !== '';
}

/** Version de package.json. */
function versionOf(fx) {
  return JSON.parse(fx.readFile('package.json')).version;
}

/**
 * Contrôle d'avant construction. Rend la liste des problèmes (vide : construction permise) et les avertissements.
 * @param {Fx} fx
 */
export function verifier(fx) {
  if (isRecetteBuild(fx.env)) return { problems: [], warnings: [] };
  const problems = [];
  const warnings = [];
  let version;
  try {
    version = versionOf(fx);
  } catch (e) {
    return { problems: [`package.json illisible (${e instanceof Error ? e.message : String(e)}).`], warnings };
  }
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return { problems: [`Version de package.json invalide : ${JSON.stringify(version)}.`], warnings };
  let changelog = '';
  try {
    changelog = fx.readFile(CHANGELOG);
  } catch {
    problems.push(`${CHANGELOG} introuvable : il dit ce qui change dans chaque version remise.`);
  }
  if (changelog && !hasChangelogEntry(changelog, version)) problems.push(`${CHANGELOG} n'a pas d'entrée « ## ${version} » : écrivez ce qui change pour la personne qui recevra l'installateur.`);
  const commit = head(fx);
  if (!commit) {
    problems.push('Commit courant introuvable (git absent ou dossier hors dépôt) : un installateur remis doit pouvoir être relié à son commit.');
    return { problems, warnings };
  }
  const tag = tagOf(version);
  const existing = tagged(fx, tag);
  if (existing && existing !== commit)
    problems.push(
      `L'étiquette ${tag} existe déjà sur un autre commit (${existing.slice(0, 9)}) : montez la version (package.json) et ajoutez son entrée dans ${CHANGELOG}. ` +
        `Si cette étiquette vient d'un essai jamais remis ni publié, retirez-la : git tag -d ${tag}`,
    );
  if (dirty(fx)) warnings.push(`Modifications non enregistrées dans la copie de travail : l'installateur sera construit mais pas étiqueté ; ne le remettez à personne.`);
  return { problems, warnings };
}

/**
 * Étiquette d'après construction (seulement après une construction acceptée). Rend les messages à afficher et le code.
 * @param {Fx} fx
 */
export function etiqueter(fx) {
  if (isRecetteBuild(fx.env)) return { code: 0, messages: ['Paquet de recette : aucune étiquette (il n’est jamais remis).'] };
  let version;
  try {
    version = versionOf(fx);
  } catch (e) {
    return { code: 1, messages: [`package.json illisible (${e instanceof Error ? e.message : String(e)}) : aucune étiquette posée.`] };
  }
  const tag = tagOf(version);
  const commit = head(fx);
  if (!commit) return { code: 1, messages: ['Commit courant introuvable : aucune étiquette posée.'] };
  if (dirty(fx)) return { code: 0, messages: [`Modifications non enregistrées : aucune étiquette posée ; cet installateur n’est pas à remettre.`] };
  const existing = tagged(fx, tag);
  if (existing === commit) return publier(fx, tag, commit, [`Étiquette ${tag} déjà posée sur ${commit.slice(0, 9)}.`]);
  if (existing) return { code: 1, messages: [`L'étiquette ${tag} désigne un autre commit (${existing.slice(0, 9)}) : rien n'a été changé.`] };
  const r = fx.git(['tag', tag, commit]);
  if (r.status !== 0 || r.error != null) return { code: 1, messages: [`Échec de « git tag ${tag} » : étiquette non posée.`] };
  return publier(fx, tag, commit, [`Étiquette ${tag} posée sur ${commit.slice(0, 9)}.`]);
}

/**
 * Publie l'étiquette dans le dépôt d'origine et vérifie qu'elle y désigne le commit construit (OPS-N01, audit du 17/12).
 * Un clone sans dépôt « origin » (essai jetable) garde l'étiquette sur le poste, avec un avertissement.
 */
function publier(fx, tag, commit, messages) {
  const origin = fx.git(['remote', 'get-url', 'origin']);
  if (origin.status !== 0 || origin.error != null) return { code: 0, messages: [...messages, `Aucun dépôt « origin » : étiquette gardée sur ce poste seulement.`] };
  const push = fx.git(['push', 'origin', `refs/tags/${tag}`]);
  if (push.status !== 0 || push.error != null) {
    const remote = remoteTag(fx, tag);
    if (remote && remote !== commit) return { code: 1, messages: [...messages, `L'étiquette ${tag} existe déjà dans GitHub sur un autre commit (${remote.slice(0, 9)}) : ne remettez pas cet installateur ; montez la version et reconstruisez.`] };
    return { code: 1, messages: [...messages, `Échec de la publication de l'étiquette : l'installateur est construit, mais ne le remettez qu'après « git push origin ${tag} ».`] };
  }
  const remote = remoteTag(fx, tag);
  if (remote !== commit) return { code: 1, messages: [...messages, `L'étiquette ${tag} publiée ne désigne pas ${commit.slice(0, 9)} (${remote ? remote.slice(0, 9) : 'absente'}) : ne remettez pas cet installateur.`] };
  return { code: 0, messages: [...messages, `Étiquette ${tag} publiée dans GitHub et vérifiée.`] };
}

/** Commit désigné par l'étiquette dans le dépôt d'origine, `null` si elle n'y est pas, `undefined` si le dépôt est injoignable. */
export function remoteTag(fx, tag) {
  const r = fx.git(['ls-remote', '--tags', 'origin', `refs/tags/${tag}`, `refs/tags/${tag}^{}`]);
  if (r.status !== 0 || r.error != null) return undefined;
  const lines = String(r.stdout ?? '').trim().split('\n').filter(Boolean).map((l) => l.split(/\s+/));
  // Étiquette annotée : la ligne « ^{} » donne le commit ; étiquette légère : la seule ligne le donne.
  const peeled = lines.find(([, ref]) => ref === `refs/tags/${tag}^{}`) ?? lines.find(([, ref]) => ref === `refs/tags/${tag}`);
  return peeled ? peeled[0] : null;
}

/**
 * Flux GitHub regardés avant une remise : passage vert exigé sans contournement (vérifications automatiques, sécurité
 * du code), exigé ou confirmé (parcours d'écran), refus si en échec et confirmation s'il manque (recette Windows).
 */
export const PARCOURS = 'parcours-ecran.yml';
export const RECETTE_WINDOWS = 'recette-windows.yml';
export const VERIFICATIONS = 'verifications.yml';
export const SECURITE = 'securite.yml';

/** Conclusions GitHub qui disent qu'un flux a joué et trouvé un défaut (les autres — annulé, sauté… — ne concluent rien). */
const ECHECS = new Set(['failure', 'timed_out', 'startup_failure']);

/**
 * Dernier passage terminé d'un flux pour un commit : `{ conclusion, url }` (un vert l'emporte), `null` si aucun passage
 * terminé (`enCours` : nombre de passages pas encore terminés), ou `{ erreur }`. `event` restreint aux passages lancés par
 * cet évènement (« push » : la suite complète, jamais un lancement manuel allégé).
 */
async function lastRun(fx, workflow, commit, { event } = {}) {
  const r = await fx.fetchJson(`https://api.github.com/repos/${SOURCES_REPO}/actions/workflows/${workflow}/runs?head_sha=${commit}&per_page=30`);
  if (!r.ok) return { erreur: r.erreur ?? `réponse ${r.status}` };
  const all = (r.json?.workflow_runs ?? []).filter((x) => x.head_sha === commit && (event == null || x.event === event));
  const runs = all.filter((x) => x.status === 'completed');
  if (runs.length === 0) return all.length ? { enCours: all.length } : null;
  const green = runs.find((x) => x.conclusion === 'success');
  const chosen = green ?? runs[0];
  return { conclusion: chosen.conclusion, url: chosen.html_url };
}

/** Tâche de la recette qui essaie l'application installée (recette-windows.yml, job « installateur »). */
const INSTALLATEUR = /^Installateur\b/;

/**
 * Recette Windows d'un commit, lue tâche par tâche (relecture du 20/12/2026, chantier S6) : un passage refusé par la
 * demande (exécution non autorisée, révision différente) finit « success » sans rien jouer, et chaque recette est un
 * passage distinct (portées « tests », « installateur »…). On garde donc, pour chaque tâche jouée (parts d'une matrice
 * réunies), le résultat de son passage le plus récent. Rend `{ echecs, installateur, joues, enCours }` ou `{ erreur }` :
 * `echecs` nomme les tâches dont le dernier passage joué est en échec ; `installateur` est l'adresse du dernier passage
 * vert de la tâche « installateur » s'il n'est pas suivi d'un échec de celle-ci.
 */
async function recetteWindows(fx, commit) {
  const base = `https://api.github.com/repos/${SOURCES_REPO}/actions`;
  const r = await fx.fetchJson(`${base}/workflows/${RECETTE_WINDOWS}/runs?head_sha=${commit}&per_page=30`);
  if (!r.ok) return { erreur: r.erreur ?? `réponse ${r.status}` };
  const all = (r.json?.workflow_runs ?? []).filter((x) => x.head_sha === commit);
  const runs = all.filter((x) => x.status === 'completed').sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')) || (b.id ?? 0) - (a.id ?? 0));
  const dernier = new Map(); // tâche → { conclusion, url }, passage le plus récent qui l'a jouée
  for (const run of runs) {
    const j = await fx.fetchJson(`${base}/runs/${run.id}/jobs?per_page=100`);
    if (!j.ok) return { erreur: j.erreur ?? `réponse ${j.status}` };
    const parRun = new Map();
    for (const job of j.json?.jobs ?? []) {
      if (job.status !== 'completed' || job.conclusion === 'skipped' || /^Demande de recette/.test(job.name ?? '')) continue;
      const nom = String(job.name ?? '').replace(/\s*\(part [^)]*\)\s*$/, '');
      const prev = parRun.get(nom);
      // Parts d'une matrice : un échec l'emporte, puis tout ce qui n'est pas vert.
      if (!prev || ECHECS.has(job.conclusion) || (prev === 'success' && job.conclusion !== 'success')) parRun.set(nom, ECHECS.has(prev) ? prev : job.conclusion);
    }
    for (const [nom, conclusion] of parRun) if (!dernier.has(nom)) dernier.set(nom, { conclusion, url: run.html_url });
  }
  const echecs = [...dernier].filter(([, v]) => ECHECS.has(v.conclusion)).map(([nom, v]) => `${nom} : ${v.conclusion} (${v.url})`);
  const inst = [...dernier].find(([nom]) => INSTALLATEUR.test(nom))?.[1];
  return { echecs, installateur: inst?.conclusion === 'success' ? inst.url : null, joues: dernier.size, enCours: all.length - runs.length };
}

/** État lisible d'un passage rendu par `lastRun`. */
const etatDe = (run) =>
  run === null ? 'aucun passage' : run.erreur ? `état illisible (${run.erreur})` : run.enCours ? 'passage en cours, pas encore terminé' : `${run.conclusion} (${run.url})`;

/**
 * Contrôles en ligne d'une remise (OPS-R01, audit du 18/12/2026). Rend `{ problems, warnings, infos, aConfirmer }` :
 * `aConfirmer` est la question à poser quand le passage vert des parcours d'écran ou une recette Windows concluante
 * manque (refus si personne ne confirme).
 * @param {Fx & { fetchJson: (url: string) => Promise<{ ok: boolean, status?: number, json?: any, erreur?: string }> }} fx
 */
export async function verifierEnLigne(fx) {
  const out = { problems: [], warnings: [], infos: [], aConfirmer: null };
  if (isRecetteBuild(fx.env)) return out;
  const commit = head(fx);
  if (!commit) return out; // déjà refusé par verifier()
  const short = commit.slice(0, 9);
  const version = versionOf(fx);
  // 1. Le commit vient de main.
  const fetched = fx.git(['fetch', '--quiet', 'origin', '+refs/heads/main:refs/remotes/origin/main']);
  if (fetched.status !== 0 || fetched.error != null) out.problems.push('Dépôt GitHub injoignable (git fetch origin main) : la remise se vérifie en ligne.');
  else if (fx.git(['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main']).status !== 0)
    out.problems.push(`Le commit ${short} n'est pas dans main : un installateur remis se construit depuis main à jour (git switch main && git pull).`);
  // 2. L'étiquette publiée, si elle existe, désigne ce commit.
  const tag = tagOf(version);
  const remote = remoteTag(fx, tag);
  if (remote === undefined) out.problems.push(`Étiquettes du dépôt GitHub illisibles (git ls-remote origin) : impossible de vérifier que ${tag} est libre.`);
  else if (remote && remote !== commit) out.problems.push(`L'étiquette ${tag} publiée dans GitHub désigne un autre commit (${remote.slice(0, 9)}) : montez la version (package.json) et ajoutez son entrée dans ${CHANGELOG}.`);
  // 3. Les sources promises par l'avis livré sont en ligne, au complet.
  const sources = releaseTag();
  const rel = await fx.fetchJson(`https://api.github.com/repos/${SOURCES_REPO}/releases/tags/${sources}`);
  if (!rel.ok && rel.status === 404)
    out.problems.push(`Sources des logiciels libres absentes en ligne (${sources}) : l'avis livré promet cette adresse. Attendez la fin du flux « Sources des logiciels libres » sur main, ou lancez-le (Actions, « Run workflow »).`);
  else if (!rel.ok) out.problems.push(`Publication des sources illisible (${rel.erreur ?? `réponse ${rel.status}`}) : impossible de vérifier que ${sources} est en ligne.`);
  else {
    const uploaded = new Set((rel.json?.assets ?? []).filter((a) => a.state === 'uploaded').map((a) => a.name));
    const missing = assetNames().filter((n) => !uploaded.has(n));
    if (rel.json?.draft) out.problems.push(`Publication des sources ${sources} encore en brouillon : relancez le flux « Sources des logiciels libres ».`);
    else if (missing.length) out.problems.push(`Publication des sources ${sources} incomplète (manque : ${missing.join(', ')}) : relancez le flux « Sources des logiciels libres ».`);
    else out.infos.push(`Sources des logiciels libres en ligne : ${sources}.`);
  }
  // 4. Vérifications automatiques et sécurité du code vertes sur ce commit (audit du 18/12/2026, S6) : refus sans contournement.
  for (const [workflow, nom] of [
    [VERIFICATIONS, 'Vérifications automatiques'],
    [SECURITE, 'Sécurité du code'],
  ]) {
    const run = await lastRun(fx, workflow, commit, { event: 'push' });
    if (run?.conclusion === 'success') out.infos.push(`${nom} sur ${short} : vert (${run.url}).`);
    else
      out.problems.push(
        `${nom} sur ${short} : ${etatDe(run)}. Un installateur remis se construit sur un commit dont « ${nom} » est vert : ` +
          (run?.enCours ? 'attendez la fin du passage.' : run?.conclusion ? 'corrigez le défaut sur main, ou relancez le passage s’il s’agit d’un aléa (Actions, « Re-run jobs »).' : 'attendez la fin de son passage, ou construisez depuis la pointe de main (un commit intermédiaire d’une fusion n’a pas de passage à lui).'),
      );
  }
  // 5. Parcours d'écran joués et verts sur ce commit (confirmation sinon).
  const aConfirmer = [];
  const parcours = await lastRun(fx, PARCOURS, commit);
  const quoi = `Parcours d'écran sur ${short}`;
  if (parcours?.conclusion === 'success') out.infos.push(`${quoi} : vert (${parcours.url}).`);
  else {
    const comment = 'lancez « Parcours d’écran » sur main (Actions, « Run workflow ») et attendez qu’il soit vert';
    if (fx.env.POS_REMISE_SANS_PARCOURS === '1') out.warnings.push(`${quoi} : ${etatDe(parcours)}. Remise acceptée sans passage vert (POS_REMISE_SANS_PARCOURS=1).`);
    else aConfirmer.push(`${quoi} : ${etatDe(parcours)} ; ${comment}`);
  }
  // 6. Recette Windows (audit du 18/12/2026, S6) : en échec, refus ; installateur essayé avec succès, annoncée ; sinon
  // (absente, non autorisée, portée sans l'installateur, annulée), confirmation.
  const recette = await recetteWindows(fx, commit);
  const quoiR = `Recette Windows sur ${short}`;
  if (recette.erreur) aConfirmer.push(`${quoiR} : état illisible (${recette.erreur})`);
  else if (recette.echecs.length)
    out.problems.push(`${quoiR} : en échec (${recette.echecs.join(' ; ')}). Une version en échec sur Windows n’est pas remise : corrigez le défaut, ou relancez la partie en échec s’il s’agit d’un aléa.`);
  else if (recette.installateur) out.infos.push(`${quoiR} : installateur essayé, vert (${recette.installateur}).`);
  if (!recette.erreur && !recette.echecs.length && !recette.installateur) {
    const etat = recette.enCours ? 'passage en cours, pas encore terminé' : recette.joues ? 'aucun passage n’a essayé l’installateur' : 'aucun passage qui ait joué un essai';
    const comment = 'la version n’a pas été essayée sur l’application installée ; lancez « Recette Windows (diagnostic manuel) » sur ce commit, portée « installateur » ou « tout », exécution facturable autorisée (Actions, « Run workflow »)';
    if (fx.env.POS_REMISE_SANS_RECETTE === '1') out.warnings.push(`${quoiR} : ${etat}. Remise acceptée sans recette Windows concluante (POS_REMISE_SANS_RECETTE=1).`);
    else aConfirmer.push(`${quoiR} : ${etat} ; ${comment}`);
  }
  if (aConfirmer.length) out.aConfirmer = `${aConfirmer.join('. ')}. Remettre quand même cet installateur ?`;
  return out;
}

/** Lecture JSON d'une adresse de l'API GitHub (jeton facultatif : GH_TOKEN ou GITHUB_TOKEN). */
async function fetchJson(url) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  try {
    const res = await fetch(url, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'project-os-remise', ...(token ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(30_000) });
    return { ok: res.ok, status: res.status, json: res.ok ? await res.json() : undefined };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : String(e) };
  }
}

/** Question oui/non dans le terminal ; `false` sans terminal (construction automatique : refus). */
async function confirmer(question) {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^o(ui)?$/i.test((await rl.question(`${question} (oui/non) `)).trim());
  } finally {
    rl.close();
  }
}

if (isEntryPoint(import.meta.url)) {
  const fx = {
    git: (args) => spawnSync('git', args, { encoding: 'utf8' }),
    readFile: (path) => readFileSync(path, 'utf8'),
    env: process.env,
  };
  const step = process.argv[2];
  if (step === 'verifier') {
    const { problems, warnings } = verifier(fx);
    for (const w of warnings) console.warn(w);
    for (const p of problems) console.error(p);
    if (problems.length) {
      console.error('Construction de l’installateur refusée (numéro de version, OPS-N01).');
      process.exit(1);
    }
    const online = await verifierEnLigne({ ...fx, fetchJson });
    for (const i of online.infos) console.log(i);
    for (const w of online.warnings) console.warn(w);
    for (const p of online.problems) console.error(p);
    if (online.problems.length) {
      console.error('Construction de l’installateur refusée (contrôles de remise, OPS-R01).');
      process.exit(1);
    }
    if (online.aConfirmer && !(await confirmer(online.aConfirmer))) {
      console.error(`${online.aConfirmer.replace(/ Remettre quand même cet installateur \?$/, '')}`);
      console.error(
        'Construction de l’installateur refusée : pas de passage vert des parcours d’écran ou de la recette Windows pour ce commit (OPS-R01, audit du 18/12/2026). ' +
          'Pour passer outre en connaissance de cause : POS_REMISE_SANS_PARCOURS=1 (parcours d’écran) ou POS_REMISE_SANS_RECETTE=1 (recette Windows) ; PowerShell : $env:POS_REMISE_SANS_RECETTE=1 ; cmd : set POS_REMISE_SANS_RECETTE=1.',
      );
      process.exit(1);
    }
    process.exit(0);
  } else if (step === 'etiqueter') {
    const { code, messages } = etiqueter(fx);
    for (const m of messages) (code ? console.error : console.log)(m);
    process.exit(code);
  } else {
    console.error('Usage : node scripts/version-remise.mjs verifier|etiqueter');
    process.exit(2);
  }
}
