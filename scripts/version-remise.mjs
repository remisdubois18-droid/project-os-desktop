// Numéro de version et étiquette d'un installateur remis (OPS-N01, audit du 2026-12-16, chantier B8).
//
// Règle : 0.9.N, N augmente à chaque installateur remis à quelqu'un ; 1.0.0 à la première diffusion. Chaque version
// remise a son étiquette git « v<version> » et son entrée « ## <version> » dans docs/guide/NOUVEAUTES.md (une ligne en français
// simple par changement visible, montrée dans l'aide de l'application).
//
//   node scripts/version-remise.mjs verifier    avant la construction : refuse une version sans entrée dans les nouveautés,
//                                               ou dont l'étiquette existe déjà sur un AUTRE commit (deux installateurs
//                                               de deux commits différents ne portent jamais le même numéro) ;
//   node scripts/version-remise.mjs etiqueter   après une construction acceptée : pose l'étiquette légère v<version> sur
//                                               le commit construit (sans rien publier) et dit comment la publier.
//
// Enchaîné par `npm run dist:win` et `npm run dist:win:complet` (package.json). Le paquet de recette (POS_DIST_RECETTE=1,
// jamais remis) n'est ni contrôlé ni étiqueté. Une copie de travail modifiée (fichiers suivis) est construite, mais jamais
// étiquetée : son installateur ne doit pas être remis. Les versions déjà remises avant cette règle restent refusées par
// scripts/distributed-versions.mjs.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isEntryPoint, isRecetteBuild } from './check-package.mjs';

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
  if (existing === commit) return { code: 0, messages: [`Étiquette ${tag} déjà posée sur ${commit.slice(0, 9)}.`, `Pour la publier dans GitHub : git push origin ${tag}`] };
  if (existing) return { code: 1, messages: [`L'étiquette ${tag} désigne un autre commit (${existing.slice(0, 9)}) : rien n'a été changé.`] };
  const r = fx.git(['tag', tag, commit]);
  if (r.status !== 0 || r.error != null) return { code: 1, messages: [`Échec de « git tag ${tag} » : étiquette non posée.`] };
  return { code: 0, messages: [`Étiquette ${tag} posée sur ${commit.slice(0, 9)} (sur ce poste seulement).`, `Pour la publier dans GitHub au moment de remettre l'installateur : git push origin ${tag}`] };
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
    if (problems.length) console.error('Construction de l’installateur refusée (numéro de version, OPS-N01).');
    process.exit(problems.length ? 1 : 0);
  } else if (step === 'etiqueter') {
    const { code, messages } = etiqueter(fx);
    for (const m of messages) (code ? console.error : console.log)(m);
    process.exit(code);
  } else {
    console.error('Usage : node scripts/version-remise.mjs verifier|etiqueter');
    process.exit(2);
  }
}
