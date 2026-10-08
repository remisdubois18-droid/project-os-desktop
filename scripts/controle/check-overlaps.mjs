// Contrôle des chevauchements entre chantiers (registre, fiches, suivi, branches). Lecture seule : aucune écriture,
// aucun accès réseau (faire `git fetch --all --prune` avant pour comparer les dernières branches poussées).
//
// Usage :
//   node scripts/controle/check-overlaps.mjs [--chantier <Id>] [--base <réf git>] [--branche <Id>=<réf git>]…
//                                            [--registre <chemin>] [--racine <dossier>] [--sans-git | --statique] [--json]
// Codes de sortie : 0 « aucun chevauchement trouvé », 1 « chevauchement à résoudre », 2 « vérification incomplète ».
// --statique : registre, fiches et suivi seulement, sans git (garde-fou de `npm run check`) ; les chevauchements
// connus y sont rappelés sans bloquer.
// Branches contrôlées pour chaque chantier : la branche du registre (`origin/…` puis locale), plus les branches
// locales `devin/*` rattachées par convention (`devin/chantier-<id>-…`, `devin/<id>-…`, `devin/ctrl-…` ou
// `devin/controle-…` pour CTRL, `devin/docs-…`/`devin/coord-…` pour COORD) ou par `--branche` (répétable). La
// branche d'assemblage locale `devin/preparation-*` n'est pas une branche de chantier : se passer par `--base`
// (ex. `--base devin/preparation-locale`). Une branche `devin/*` non rattachée est signalée en note (EC-63).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COORD,
  activeOwners,
  aggregateNameStatus,
  applyKnown,
  checkRegistry,
  checkTracking,
  computeVerdict,
  detectAttributionOverlaps,
  detectBaseDuplicates,
  detectBranchOverlaps,
  exitCodeOf,
  exportedNames,
  inScope,
  isLocalAssemblyBranch,
  localBranchChantier,
  mergeConflictFindings,
  relaxUntouched,
  parseFiche,
  parseRegistry,
  renderReport,
  splitTransients,
} from './overlaps-lib.mjs';

const DEFAULT_REGISTRY = 'docs/chantiers/controle/REGISTRE_RESPONSABILITES.md';

function parseArgs(argv) {
  const opts = { scope: null, base: null, registry: DEFAULT_REGISTRY, root: process.cwd(), git: true, json: false, static: false, branches: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      // Valeur vide refusée : elle était prise pour l'option absente (`--chantier ""` élargissait le contrôle, MC24-COORD-2).
      if (v === undefined || v.trim() === '') throw new Error(`Valeur manquante après ${a}.`);
      return v;
    };
    if (a === '--chantier') opts.scope = value();
    else if (a === '--base') opts.base = value();
    else if (a === '--branche') {
      // Rattachement explicite `--branche <Id>=<réf>` : pour une référence hors convention `devin/*` (EC-63).
      const v = value();
      const m = /^([^=]+)=(.+)$/.exec(v);
      if (!m || !m[1].trim() || !m[2].trim()) throw new Error(`--branche attend <Id>=<réf> (reçu « ${v} »).`);
      opts.branches.push({ id: m[1].trim(), ref: m[2].trim() });
    }
    else if (a === '--registre') opts.registry = value();
    else if (a === '--racine') opts.root = resolve(value());
    else if (a === '--sans-git') opts.git = false;
    else if (a === '--statique') {
      opts.git = false;
      opts.static = true;
    }
    else if (a === '--json') opts.json = true;
    else if (a === '--aide' || a === '--help') opts.help = true;
    else throw new Error(`Option inconnue : ${a}`);
  }
  return opts;
}

/** Commande git en lecture ; `null` si elle échoue (ex. `git grep` sans résultat). */
function git(root, args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    return null;
  }
}

/**
 * Fusion à blanc (`git merge-tree --write-tree`, git 2.38 ou plus) : aucune branche ni arbre de travail n'est modifié.
 * Retourne les chemins en conflit, ou `null` si la commande n'est pas disponible.
 */
function trialMerge(root, base, branch) {
  const r = spawnSync('git', ['merge-tree', '--write-tree', '--name-only', '--no-messages', base, branch], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status === 0) return [];
  if (r.status !== 1) return null;
  const lines = r.stdout.split('\n');
  const end = lines.indexOf('', 1);
  return lines.slice(1, end < 0 ? undefined : end).filter(Boolean);
}

const readText = (root, path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null);

/** Réf. git d'une branche : d'abord la branche distante `origin/…`, sinon la branche locale. */
function resolveRef(root, branch) {
  for (const candidate of [`origin/${branch}`, branch]) {
    const sha = git(root, ['rev-parse', '--verify', '--quiet', `${candidate}^{commit}`]);
    if (sha) return { ref: candidate, sha: sha.trim() };
  }
  return null;
}

/**
 * Chemins touchés par les commits (hors fusions) atteignables depuis `to` mais pas depuis `from`, les plus récents
 * d'abord dans l'ordre du graphe (`--topo-order`, MC88-C-3) ; chemins transitoires absents de `mergeBase` mis à part.
 */
function commitChanges(root, from, to, mergeBase) {
  const all = aggregateNameStatus(git(root, ['log', '--no-merges', '--no-renames', '--topo-order', '--format=', '--name-status', `${from}..${to}`]) ?? '');
  return splitTransients(all, (p) => git(root, ['cat-file', '-e', `${mergeBase}:${p}`]) !== null);
}

/** Noms exportés déclarés dans les sources TypeScript de `src/` (tout l'arbre, ou les chemins donnés). */
function exportsAt(root, sha, paths = null) {
  const spec = paths ?? ['src/*.ts', 'src/*.tsx'];
  if (paths && paths.length === 0) return new Map();
  const out = git(root, ['grep', '-n', '-E', '^export[[:space:]]', sha, '--', ...spec]) ?? '';
  const map = new Map();
  for (const line of out.split('\n')) {
    if (!line.startsWith(`${sha}:`)) continue;
    const rest = line.slice(sha.length + 1);
    const m = /^(.*?):(\d+):(.*)$/.exec(rest);
    if (!m) continue;
    for (const name of exportedNames(m[3])) {
      const set = map.get(name) ?? new Set();
      set.add(m[1]);
      map.set(name, set);
    }
  }
  return map;
}

export function run(argv) {
  const opts = parseArgs(argv);
  if (opts.help) {
    return { code: 0, output: readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 8).join('\n') };
  }
  const root = opts.root;
  const incomplete = [];
  const notes = [];

  const registryText = readText(root, opts.registry);
  if (registryText === null) {
    const verdict = computeVerdict([], [`registre introuvable : ${opts.registry}`]);
    return { code: exitCodeOf(verdict), output: renderReport({ verdict, findings: [], incomplete: [`registre introuvable : ${opts.registry}`] }), verdict };
  }
  const registry = parseRegistry(registryText);
  incomplete.push(...registry.errors);
  // `--chantier l` vaut `--chantier L` ; une lettre inconnue est refusée, jamais un contrôle vide en silence (MC23-L-2).
  const known = registry.chantiers.map((c) => c.id);
  if (opts.scope) {
    const id = known.find((k) => k.toLowerCase() === opts.scope.toLowerCase());
    if (!id) throw new Error(`Chantier inconnu : ${opts.scope} (chantiers du registre : ${known.join(', ')}).`);
    opts.scope = id;
  }
  for (const b of opts.branches) {
    const id = known.find((k) => k.toLowerCase() === b.id.toLowerCase());
    if (!id) throw new Error(`Chantier inconnu : ${b.id} (chantiers du registre : ${known.join(', ')}).`);
    b.id = id;
  }

  const gitOk = opts.git && git(root, ['rev-parse', '--is-inside-work-tree'])?.trim() === 'true';
  if (!opts.git && !opts.static) incomplete.push('contrôles de branches non exécutés (--sans-git)');
  if (opts.static) notes.push('Mode statique : registre, fiches et suivi seulement ; branches, fusions à blanc et symboles non contrôlés.');
  else if (!gitOk) incomplete.push(`dépôt git introuvable dans ${root} : contrôles de branches non exécutés`);

  let base = null;
  if (gitOk) {
    const coordBranch = registry.chantiers.find((c) => c.id === COORD)?.branch;
    base = opts.base ? resolveRef(root, opts.base.replace(/^origin\//, '')) ?? resolveRef(root, opts.base) : coordBranch ? resolveRef(root, coordBranch) : null;
    if (!base) incomplete.push(`branche d'assemblage introuvable (${opts.base ?? coordBranch ?? 'non déclarée au registre'})`);
  }

  const branches = [];
  const ahead = {};
  if (gitOk && base) {
    // Livraisons locales : branches `devin/*` rattachées à chaque chantier par convention de nommage (EC-63).
    const localNames = (git(root, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/']) ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const localByChantier = new Map();
    const stray = [];
    for (const name of localNames) {
      const id = localBranchChantier(name, known);
      if (id) localByChantier.set(id, [...(localByChantier.get(id) ?? []), name]);
      else if (name.startsWith('devin/') && name !== base.ref && !isLocalAssemblyBranch(name)) stray.push(name);
    }
    const overrides = new Map();
    for (const b of opts.branches) overrides.set(b.id, [...(overrides.get(b.id) ?? []), b.ref]);

    for (const c of registry.chantiers) {
      // Références contrôlées pour ce chantier : branche du registre, puis branches locales en complément (EC-63).
      const refs = [];
      const seen = new Set();
      const pushRef = (ref, sha, how) => {
        if (!seen.has(sha)) {
          seen.add(sha);
          refs.push({ ref, sha, how });
        }
      };
      if (c.id !== COORD && c.branch) {
        const r = resolveRef(root, c.branch);
        if (!r) {
          if (c.state === 'prévu' || c.state === 'clos') notes.push(`${c.id} : branche \`${c.branch}\` absente (chantier ${c.state}).`);
          else incomplete.push(`${c.id} : branche \`${c.branch}\` introuvable (chantier ${c.state}) — faire \`git fetch --all --prune\``);
        } else pushRef(r.ref, r.sha, 'registre');
      }
      for (const name of localByChantier.get(c.id) ?? []) {
        const sha = git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}^{commit}`])?.trim();
        if (sha) pushRef(name, sha, 'branche locale');
      }
      for (const spec of overrides.get(c.id) ?? []) {
        const r = resolveRef(root, spec.replace(/^origin\//, '')) ?? resolveRef(root, spec);
        if (!r) incomplete.push(`${c.id} : référence \`${spec}\` introuvable (--branche)`);
        else pushRef(r.ref, r.sha, '--branche');
      }
      for (const r of refs) {
        const mergeBase = git(root, ['merge-base', base.sha, r.sha])?.trim();
        if (!mergeBase) {
          incomplete.push(`${c.id} : aucune base commune entre \`${r.ref}\` et l'assemblage`);
          continue;
        }
        const count = Number(git(root, ['rev-list', '--count', `${base.sha}..${r.sha}`])?.trim() ?? 0);
        ahead[c.id] = (ahead[c.id] ?? 0) + count;
        const own = count > 0 ? commitChanges(root, base.sha, r.sha, mergeBase) : { changed: [], transients: [] };
        const changed = own.changed;
        const transients = own.transients;
        const baseChanged = count > 0 ? commitChanges(root, r.sha, base.sha, mergeBase).changed : [];
        const tsPaths = changed.filter((x) => x.status !== 'D' && /^src\/.*\.tsx?$/.test(x.path)).map((x) => x.path);
        const conflicts = count > 0 ? trialMerge(root, base.sha, r.sha) : [];
        if (conflicts === null) notes.push(`${c.id} : fusion à blanc non exécutée (git merge-tree --write-tree indisponible, git 2.38 ou plus requis).`);
        branches.push({ id: c.id, ref: r.ref, sha: r.sha, mergeBase, ahead: count, changed, transients, baseChanged, conflicts: conflicts ?? [], exports: count > 0 ? exportsAt(root, r.sha, tsPaths) : new Map() });
        notes.push(`${c.id} : \`${r.ref}\` ${r.sha.slice(0, 7)}, base commune ${mergeBase.slice(0, 7)}, ${count} commit(s) non intégré(s)${conflicts?.length ? `, ${conflicts.length} conflit(s) de fusion` : ''}${r.how === 'registre' ? '' : ` (${r.how})`}.`);
      }
    }
    for (const name of stray) {
      notes.push(`Branche locale \`${name}\` non rattachée à un chantier (conventions \`devin/chantier-<id>-…\`, \`devin/<id>-…\` ; sinon \`--branche <Id>=<réf>\`) : non contrôlée.`);
    }
  }

  // Fiches : version de la branche si le chantier l'a modifiée (n'importe laquelle de ses branches), sinon arbre de travail.
  const fiches = {};
  for (const c of registry.chantiers) {
    if (!c.fiche) continue;
    const b = branches.find((x) => x.id === c.id && x.changed.some((y) => y.path === c.fiche && y.status !== 'D'));
    let text = null;
    if (b) {
      text = git(root, ['show', `${b.sha}:${c.fiche}`]);
      if (text !== null) notes.push(`${c.id} : fiche lue sur sa branche \`${b.ref}\` (modifiée depuis la base commune).`);
    }
    text ??= readText(root, c.fiche);
    if (text === null) {
      if (c.state !== 'clos') incomplete.push(`${c.id} : fiche introuvable (${c.fiche})`);
      continue;
    }
    fiches[c.id] = parseFiche(text);
    if (!fiches[c.id].hasAttributions && c.state !== 'clos') notes.push(`${c.id} : aucune section « Fichiers attribués » dans ${c.fiche}.`);
  }

  const files = new Set(gitOk && base ? (git(root, ['ls-tree', '-r', '--name-only', base.sha]) ?? '').split('\n').filter(Boolean) : []);
  for (const b of branches) for (const x of b.changed) files.add(x.path);
  const fileList = [...files];

  const owners = activeOwners(registry, fiches);
  const baseExports = gitOk && base ? exportsAt(root, base.sha) : new Map();
  let findings = [
    ...detectAttributionOverlaps(owners, fileList),
    ...checkRegistry(registry, fiches, fileList),
    ...checkTracking({
      statusText: readText(root, 'docs/STATUS.md'),
      readmeText: readText(root, 'docs/chantiers/README.md'),
      trackingDocs: [{ name: 'docs/coordination/LIVRAISONS.md', text: readText(root, 'docs/coordination/LIVRAISONS.md') }],
      registry,
      fiches,
      ahead,
    }),
    ...(branches.length ? detectBranchOverlaps({ owners, branches, baseExports }) : []),
    ...branches.flatMap((b) => mergeConflictFindings(b.id, b.ref, b.conflicts)),
    ...(gitOk && base ? detectBaseDuplicates(baseExports) : []),
  ];
  findings = applyKnown(findings, registry.known, fileList);
  if (opts.static) {
    findings = findings.map((f) => (f.code === 'CONNU_NON_RESOLU' ? { ...f, severity: 'information' } : f));
  }
  findings = inScope(findings, opts.scope);
  if (opts.scope) findings = relaxUntouched(findings, branches.filter((b) => b.id === opts.scope), fileList);
  const seen = new Set();
  findings = findings.filter((f) => {
    const key = `${f.code}|${f.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const verdict = computeVerdict(findings, incomplete);
  const meta = {
    Registre: opts.registry,
    Assemblage: base ? `${base.ref} ${base.sha.slice(0, 7)}` : 'non déterminé',
    Portée: opts.scope ? `chantier ${opts.scope}` : 'tous les chantiers',
    Mode: opts.static ? 'statique (sans git)' : opts.git ? 'complet' : 'sans git',
  };
  const output = opts.json
    ? JSON.stringify({ verdict, meta, findings, incomplete, notes }, null, 2)
    : renderReport({ verdict, findings, incomplete, notes, meta });
  return { code: exitCodeOf(verdict), output, verdict, findings, incomplete, notes };
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const { code, output } = run(process.argv.slice(2));
    console.log(output);
    process.exit(code);
  } catch (e) {
    console.error(`Contrôle des chevauchements : ${e instanceof Error ? e.message : String(e)}`);
    process.exit(2);
  }
}
