/**
 * OPS-R01 et OPS-N01 (audit du 2026-12-17, chantier F4) : au moment de la remise d'un installateur (`npm run dist:win`),
 * `scripts/version-remise.mjs` vérifie en ligne que le commit vient de main, que l'étiquette publiée est libre ou désigne
 * ce commit, que les sources promises par l'avis livré sont publiées au complet, et qu'un passage vert des parcours
 * d'écran existe pour ce commit ; après la construction, l'étiquette est publiée puis relue.
 * Dépôts git jetables (un dépôt nu sert d'« origin ») ; l'API GitHub est simulée.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { assetNames, releaseTag, SOURCES_REPO } from '../../scripts/publier-sources-tierces.mjs';
import { etiqueter, PARCOURS, RECETTE_WINDOWS, SECURITE, VERIFICATIONS, verifierEnLigne } from '../../scripts/version-remise.mjs';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const git = (cwd: string) => (args: string[]) => spawnSync('git', args, { cwd, encoding: 'utf8' });

/** Dépôt de travail cloné d'un dépôt nu « origin », avec un commit sur main publié. */
function setup() {
  const root = mkdtempSync(join(tmpdir(), 'ops-r01-'));
  dirs.push(root);
  const bare = join(root, 'origin.git');
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', bare]);
  const d = join(root, 'travail');
  spawnSync('git', ['clone', '-q', bare, d]);
  const g = git(d);
  g(['config', 'user.email', 'essai@example.invalid']);
  g(['config', 'user.name', 'Essai']);
  g(['config', 'commit.gpgsign', 'false']);
  g(['checkout', '-q', '-b', 'main']);
  writeFileSync(join(d, 'package.json'), JSON.stringify({ version: '0.9.2' }));
  g(['add', '.']);
  g(['commit', '-q', '-m', 'premier']);
  g(['push', '-q', 'origin', 'main']);
  const commit = () => String(g(['rev-parse', 'HEAD']).stdout).trim();
  return { d, g, bare, commit };
}

type Json = Record<string, unknown>;
/** API GitHub simulée : publication des sources et passages des flux, réglables. */
function api(opts: { release?: Json | null | 'panne'; runs?: Record<string, Json[]> } = {}) {
  const calls: string[] = [];
  const ids = new Map<Json, number>();
  const release = opts.release === undefined ? { draft: false, assets: (assetNames() as string[]).map((name) => ({ name, state: 'uploaded' })) } : opts.release;
  const fetchJson = async (url: string) => {
    calls.push(url);
    if (url.includes('/releases/tags/')) {
      if (release === 'panne') return { ok: false, erreur: 'getaddrinfo ENOTFOUND api.github.com' };
      return release ? { ok: true, status: 200, json: release } : { ok: false, status: 404 };
    }
    const wf = /\/actions\/workflows\/([^/]+)\/runs\?head_sha=([0-9a-f]+)/.exec(url);
    if (wf)
      return {
        ok: true,
        status: 200,
        json: { workflow_runs: (opts.runs?.[wf[1]!] ?? []).map((r: Json, i: number) => ({ id: ids.get(r) ?? ids.set(r, ids.size + 1).get(r), head_sha: wf[2], status: 'completed', event: 'push', html_url: `https://exemple/${wf[1]}`, created_at: `2026-12-18T10:0${9 - i}:00Z`, ...r })) },
      };
    // Tâches d'un passage (recette Windows) : celles données avec le passage.
    const jobs = /\/actions\/runs\/(\d+)\/jobs/.exec(url);
    if (jobs) {
      const run = [...ids].find(([, id]) => id === Number(jobs[1]))?.[0];
      return { ok: true, status: 200, json: { jobs: ((run?.jobs as Json[] | undefined) ?? []).map((j) => ({ status: 'completed', ...j })) } };
    }
    return { ok: false, status: 404 };
  };
  return { fetchJson, calls };
}

/** Vérifications automatiques et sécurité du code vertes (exigées sans contournement, audit du 18/12/2026, S6). */
const essais = { [VERIFICATIONS]: [{ conclusion: 'success' }], [SECURITE]: [{ conclusion: 'success' }] };
/** Tâches d'un passage de la recette Windows (noms de recette-windows.yml). */
const DEMANDE = { name: 'Demande de recette', conclusion: 'success' };
const INSTALLATEUR = "Installateur, installation silencieuse et parcours sur l'application installée";
const TESTS = (part: number, conclusion: string) => ({ name: `Contrôles et tests unitaires et d'intégration (part ${part}/2)`, conclusion });
/** Passage de recette (les plus récents en premier dans les listes données à `api`). */
const passage = (conclusion: string, jobs: Json[]) => ({ conclusion, event: 'workflow_dispatch', jobs: [DEMANDE, ...jobs] });
const recetteVerte = () => passage('success', [{ name: INSTALLATEUR, conclusion: 'success' }]);
const vert = { ...essais, [PARCOURS]: [{ conclusion: 'success' }], [RECETTE_WINDOWS]: [recetteVerte()] };

describe('contrôles en ligne de la remise (OPS-R01)', () => {
  it('tout est en ordre : aucun problème, sources, essais, sécurité, parcours et recette Windows annoncés', async () => {
    const { d, g, commit } = setup();
    const { fetchJson, calls } = api({ runs: vert });
    const r = await verifierEnLigne({ git: g, readFile: (p) => readFileSync(join(d, p), 'utf8'), env: {}, fetchJson });
    expect(r.problems).toEqual([]);
    expect(r.aConfirmer).toBeNull();
    expect(r.infos.join('\n')).toContain(`Sources des logiciels libres en ligne : ${releaseTag()}.`);
    expect(r.infos.join('\n')).toContain(`Parcours d'écran sur ${commit().slice(0, 9)} : vert`);
    expect(r.infos.join('\n')).toContain(`Recette Windows sur ${commit().slice(0, 9)} : installateur essayé, vert`);
    expect(r.infos.join('\n')).toContain(`Vérifications automatiques sur ${commit().slice(0, 9)} : vert`);
    expect(r.infos.join('\n')).toContain(`Sécurité du code sur ${commit().slice(0, 9)} : vert`);
    expect(calls).toContain(`https://api.github.com/repos/${SOURCES_REPO}/releases/tags/${releaseTag()}`);
    expect(calls).toContain(`https://api.github.com/repos/${SOURCES_REPO}/actions/workflows/${PARCOURS}/runs?head_sha=${commit()}&per_page=30`);
  });

  it('commit hors de main : refus', async () => {
    const { d, g } = setup();
    g(['checkout', '-q', '-b', 'essai']);
    writeFileSync(join(d, 'autre.txt'), 'x');
    g(['add', '.']);
    g(['commit', '-q', '-m', 'branche']);
    const r = await verifierEnLigne({ git: g, readFile: (p) => readFileSync(join(d, p), 'utf8'), env: {}, fetchJson: api({ runs: vert }).fetchJson });
    expect(r.problems.join('\n')).toMatch(/n'est pas dans main/);
  });

  it('dépôt injoignable : refus (la remise se vérifie en ligne)', async () => {
    const { d, g } = setup();
    g(['remote', 'set-url', 'origin', join(d, 'introuvable.git')]);
    const r = await verifierEnLigne({ git: g, readFile: (p) => readFileSync(join(d, p), 'utf8'), env: {}, fetchJson: api({ runs: vert }).fetchJson });
    expect(r.problems.join('\n')).toContain('Dépôt GitHub injoignable');
  });

  it('étiquette publiée sur un autre commit : refus', async () => {
    const { d, g } = setup();
    g(['tag', 'v0.9.2']);
    g(['push', '-q', 'origin', 'refs/tags/v0.9.2']);
    writeFileSync(join(d, 'autre.txt'), 'x');
    g(['add', '.']);
    g(['commit', '-q', '-m', 'second']);
    g(['push', '-q', 'origin', 'main']);
    g(['tag', '-d', 'v0.9.2']); // étiquette locale retirée : seule la publiée compte ici
    const r = await verifierEnLigne({ git: g, readFile: (p) => readFileSync(join(d, p), 'utf8'), env: {}, fetchJson: api({ runs: vert }).fetchJson });
    expect(r.problems.join('\n')).toContain("L'étiquette v0.9.2 publiée dans GitHub désigne un autre commit");
  });

  it('sources absentes, en brouillon, incomplètes ou illisibles : refus avec la marche à suivre', async () => {
    const { d, g } = setup();
    const fx = (release: Json | null | 'panne') => ({ git: g, readFile: (p: string) => readFileSync(join(d, p), 'utf8'), env: {}, fetchJson: api({ release, runs: vert }).fetchJson });
    expect((await verifierEnLigne(fx(null))).problems.join('\n')).toContain(`Sources des logiciels libres absentes en ligne (${releaseTag()})`);
    expect((await verifierEnLigne(fx({ draft: true, assets: [] }))).problems.join('\n')).toContain('encore en brouillon');
    const [first, ...rest] = assetNames() as string[];
    const partial = { draft: false, assets: [{ name: first, state: 'starter' }, ...rest.map((name) => ({ name, state: 'uploaded' }))] };
    expect((await verifierEnLigne(fx(partial))).problems.join('\n')).toContain(`incomplète (manque : ${first})`);
    expect((await verifierEnLigne(fx('panne'))).problems.join('\n')).toContain('Publication des sources illisible (getaddrinfo ENOTFOUND');
  });

  it('parcours d’écran absents ou rouges : confirmation demandée ; POS_REMISE_SANS_PARCOURS=1 la remplace par un avertissement', async () => {
    const { d, g } = setup();
    const read = (p: string) => readFileSync(join(d, p), 'utf8');
    const recette = { [RECETTE_WINDOWS]: [recetteVerte()] };
    const sans = await verifierEnLigne({ git: g, readFile: read, env: {}, fetchJson: api({ runs: { ...essais, ...recette } }).fetchJson });
    expect(sans.problems).toEqual([]);
    expect(sans.aConfirmer).toMatch(/^Parcours d'écran sur [0-9a-f]{9} : aucun passage ; lancez « Parcours d’écran » sur main .* Remettre quand même cet installateur \?$/);
    const rouge = await verifierEnLigne({ git: g, readFile: read, env: {}, fetchJson: api({ runs: { ...essais, ...recette, [PARCOURS]: [{ conclusion: 'failure' }] } }).fetchJson });
    expect(rouge.aConfirmer).toContain('failure (https://exemple/parcours-ecran.yml)');
    // Un passage vert parmi plusieurs suffit (relance après un échec).
    const relance = await verifierEnLigne({ git: g, readFile: read, env: {}, fetchJson: api({ runs: { ...essais, ...recette, [PARCOURS]: [{ conclusion: 'failure' }, { conclusion: 'success' }] } }).fetchJson });
    expect(relance.aConfirmer).toBeNull();
    const force = await verifierEnLigne({ git: g, readFile: read, env: { POS_REMISE_SANS_PARCOURS: '1' }, fetchJson: api({ runs: { ...essais, ...recette } }).fetchJson });
    expect(force.aConfirmer).toBeNull();
    expect(force.warnings.join('\n')).toContain('Remise acceptée sans passage vert (POS_REMISE_SANS_PARCOURS=1)');
  });

  it('vérifications automatiques ou sécurité du code pas vertes sur ce commit : refus, sans contournement (audit du 18/12/2026, S6)', async () => {
    const { d, g } = setup();
    const read = (p: string) => readFileSync(join(d, p), 'utf8');
    // Même avec tous les contournements posés : les essais ne se contournent pas.
    const env = { POS_REMISE_SANS_PARCOURS: '1', POS_REMISE_SANS_RECETTE: '1' };
    const avec = (runs: Record<string, Json[]>) => verifierEnLigne({ git: g, readFile: read, env, fetchJson: api({ runs: { ...vert, ...runs } }).fetchJson });
    const rouge = await avec({ [VERIFICATIONS]: [{ conclusion: 'failure' }] });
    expect(rouge.problems.join('\n')).toMatch(/^Vérifications automatiques sur [0-9a-f]{9} : failure \(https:\/\/exemple\/verifications\.yml\)\. .*corrigez le défaut/);
    const absent = await avec({ [SECURITE]: [] });
    expect(absent.problems.join('\n')).toMatch(/^Sécurité du code sur [0-9a-f]{9} : aucun passage\./);
    const enCours = await avec({ [VERIFICATIONS]: [{ status: 'in_progress', conclusion: null }] });
    expect(enCours.problems.join('\n')).toContain('passage en cours, pas encore terminé');
    expect(enCours.problems.join('\n')).toContain('attendez la fin du passage');
    // Un lancement manuel (suite allégée possible) ne remplace pas le passage de la fusion sur main.
    const manuel = await avec({ [VERIFICATIONS]: [{ conclusion: 'success', event: 'workflow_dispatch' }] });
    expect(manuel.problems.join('\n')).toMatch(/^Vérifications automatiques sur [0-9a-f]{9} : aucun passage\./);
    // Relancé après un aléa : un vert parmi plusieurs suffit.
    const relance = await avec({ [SECURITE]: [{ conclusion: 'failure' }, { conclusion: 'success' }] });
    expect(relance.problems).toEqual([]);
    // API illisible : refus (rien ne prouve que les essais passent).
    const panne = await verifierEnLigne({
      git: g,
      readFile: read,
      env,
      fetchJson: async (url: string) => (url.includes('/actions/') ? { ok: false, erreur: 'getaddrinfo ENOTFOUND api.github.com' } : api({ runs: vert }).fetchJson(url)),
    });
    expect(panne.problems.join('\n')).toContain('Vérifications automatiques sur');
    expect(panne.problems.join('\n')).toContain('état illisible (getaddrinfo ENOTFOUND api.github.com)');
  });

  it('recette Windows : en échec, refus ; installateur vert, annoncée ; sinon confirmation ; POS_REMISE_SANS_RECETTE=1 la remplace par un avertissement (S6)', async () => {
    const { d, g } = setup();
    const read = (p: string) => readFileSync(join(d, p), 'utf8');
    const avec = (runs: Json[], env: Record<string, string> = {}) =>
      verifierEnLigne({ git: g, readFile: read, env, fetchJson: api({ runs: { ...vert, [RECETTE_WINDOWS]: runs } }).fetchJson });
    // Échec d'une tâche jouée (une part de matrice suffit), même avec le contournement posé : refus.
    for (const conclusion of ['failure', 'timed_out']) {
      const r = await avec([passage('failure', [TESTS(1, 'success'), TESTS(2, conclusion), { name: INSTALLATEUR, conclusion: 'success' }])], { POS_REMISE_SANS_RECETTE: '1' });
      expect(r.problems.join('\n')).toMatch(new RegExp(`^Recette Windows sur [0-9a-f]{9} : en échec \\(Contrôles et tests unitaires et d'intégration : ${conclusion} .*n’est pas remise`));
    }
    // Un passage vert plus récent d'une autre portée ne cache pas l'échec de l'installateur.
    const cache = await avec([passage('success', [TESTS(1, 'success')]), passage('failure', [{ name: INSTALLATEUR, conclusion: 'failure' }])]);
    expect(cache.problems.join('\n')).toContain('en échec (Installateur, installation silencieuse');
    // Relancée sur la même tâche et verte : l'échec ancien est dépassé.
    const relancee = await avec([recetteVerte(), passage('failure', [{ name: INSTALLATEUR, conclusion: 'failure' }])]);
    expect(relancee.problems).toEqual([]);
    expect(relancee.aConfirmer).toBeNull();
    // Demande non autorisée : le passage finit « success » sans rien jouer ; il ne vaut pas recette.
    const vide = await avec([passage('success', [{ name: INSTALLATEUR, conclusion: 'skipped' }])]);
    expect(vide.problems).toEqual([]);
    expect(vide.aConfirmer).toMatch(/^Recette Windows sur [0-9a-f]{9} : aucun passage qui ait joué un essai ; la version n’a pas été essayée sur l’application installée ; .* Remettre quand même cet installateur \?$/);
    // Portée « tests » seule, verte : l'application installée n'a pas été essayée.
    const tests = await avec([passage('success', [TESTS(1, 'success'), TESTS(2, 'success')])]);
    expect(tests.problems).toEqual([]);
    expect(tests.aConfirmer).toContain('aucun passage n’a essayé l’installateur');
    // Installateur annulé : non concluant.
    expect((await avec([passage('cancelled', [{ name: INSTALLATEUR, conclusion: 'cancelled' }])])).aConfirmer).toContain('aucun passage n’a essayé l’installateur');
    const sans = await avec([]);
    expect(sans.problems).toEqual([]);
    expect(sans.aConfirmer).toContain('aucun passage qui ait joué un essai');
    const force = await avec([], { POS_REMISE_SANS_RECETTE: '1' });
    expect(force.aConfirmer).toBeNull();
    expect(force.warnings.join('\n')).toContain('Remise acceptée sans recette Windows concluante (POS_REMISE_SANS_RECETTE=1)');
    // Parcours et recette manquent tous deux : une seule question, qui nomme les deux.
    const deux = await verifierEnLigne({ git: g, readFile: read, env: {}, fetchJson: api({ runs: essais }).fetchJson });
    expect(deux.aConfirmer).toMatch(/^Parcours d'écran sur .*\. Recette Windows sur .* Remettre quand même cet installateur \?$/);
  });

  it('paquet de recette (jamais remis) : aucun contrôle en ligne', async () => {
    const { d, g } = setup();
    const { fetchJson, calls } = api();
    const r = await verifierEnLigne({ git: g, readFile: (p) => readFileSync(join(d, p), 'utf8'), env: { POS_DIST_RECETTE: '1' }, fetchJson });
    expect(r).toEqual({ problems: [], warnings: [], infos: [], aConfirmer: null });
    expect(calls).toEqual([]);
  });
});

describe('étiquette publiée et relue après la construction (OPS-N01)', () => {
  it('posée, publiée dans « origin », relue ; reconstruite sur le même commit : republiée sans changement', () => {
    const { d, g, bare, commit } = setup();
    const fx = { git: g, readFile: (p: string) => readFileSync(join(d, p), 'utf8'), env: {} };
    const r = etiqueter(fx);
    expect(r.code).toBe(0);
    expect(r.messages.join('\n')).toContain('Étiquette v0.9.2 publiée dans GitHub et vérifiée.');
    expect(String(spawnSync('git', ['rev-parse', 'refs/tags/v0.9.2'], { cwd: bare, encoding: 'utf8' }).stdout).trim()).toBe(commit());
    expect(etiqueter(fx)).toMatchObject({ code: 0 });
  });

  it('publication impossible : code d’échec et consigne de ne pas remettre', () => {
    const { d, g } = setup();
    g(['remote', 'set-url', 'origin', join(d, 'introuvable.git')]);
    const r = etiqueter({ git: g, readFile: (p: string) => readFileSync(join(d, p), 'utf8'), env: {} });
    expect(r.code).toBe(1);
    expect(r.messages.join('\n')).toContain('ne le remettez qu\'après « git push origin v0.9.2 »');
  });
});
