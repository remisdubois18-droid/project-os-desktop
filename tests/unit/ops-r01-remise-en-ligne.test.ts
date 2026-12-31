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
import { PARCOURS, RECETTE_WINDOWS, SECURITE, VERIFICATIONS } from '../../scripts/ci/passages.mjs';
import { etiqueter, verifierEnLigne } from '../../scripts/version-remise.mjs';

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
  const release = opts.release === undefined ? { draft: false, assets: (assetNames() as string[]).map((name) => ({ name, state: 'uploaded' })) } : opts.release;
  const fetchJson = async (url: string) => {
    calls.push(url);
    if (url.includes('/releases/tags/')) {
      if (release === 'panne') return { ok: false, erreur: 'getaddrinfo ENOTFOUND api.github.com' };
      return release ? { ok: true, status: 200, json: release } : { ok: false, status: 404 };
    }
    const wf = /\/actions\/workflows\/([^/]+)\/runs\?head_sha=([0-9a-f]+)/.exec(url);
    if (wf) return { ok: true, status: 200, json: { workflow_runs: (opts.runs?.[wf[1]!] ?? []).map((r: Json) => ({ head_sha: wf[2], event: wf[1] === PARCOURS ? 'workflow_dispatch' : 'push', status: 'completed', html_url: `https://exemple/${wf[1]}`, ...r })) } };
    return { ok: false, status: 404 };
  };
  return { fetchJson, calls };
}

const verts = { [VERIFICATIONS]: [{ conclusion: 'success' }], [SECURITE]: [{ conclusion: 'success' }] };
const vert = { ...verts, [PARCOURS]: [{ conclusion: 'success' }], [RECETTE_WINDOWS]: [{ conclusion: 'failure' }] };

describe('contrôles en ligne de la remise (OPS-R01)', () => {
  it('tout est en ordre : aucun problème, sources et parcours annoncés, état de la recette Windows montré', async () => {
    const { d, g, commit } = setup();
    const { fetchJson, calls } = api({ runs: vert });
    const r = await verifierEnLigne({ git: g, readFile: (p) => readFileSync(join(d, p), 'utf8'), env: {}, fetchJson });
    expect(r.problems).toEqual([]);
    expect(r.aConfirmer).toBeNull();
    expect(r.infos.join('\n')).toContain(`Sources des logiciels libres en ligne : ${releaseTag()}.`);
    expect(r.infos.join('\n')).toContain(`Parcours d'écran sur ${commit().slice(0, 9)} : vert`);
    expect(r.infos.join('\n')).toContain('Recette Windows sur');
    expect(calls).toContain(`https://api.github.com/repos/${SOURCES_REPO}/releases/tags/${releaseTag()}`);
    expect(calls).toContain(`https://api.github.com/repos/${SOURCES_REPO}/actions/workflows/${PARCOURS}/runs?head_sha=${commit()}&per_page=30&event=workflow_dispatch`);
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
    const sans = await verifierEnLigne({ git: g, readFile: read, env: {}, fetchJson: api({ runs: verts }).fetchJson });
    expect(sans.problems).toEqual([]);
    expect(sans.aConfirmer).toMatch(/Parcours d'écran sur [0-9a-f]{9} : aucun passage ; lancez « Parcours d’écran » sur main .* Remettre quand même cet installateur \?$/);
    const rouge = await verifierEnLigne({ git: g, readFile: read, env: {}, fetchJson: api({ runs: { ...verts, [PARCOURS]: [{ conclusion: 'failure' }] } }).fetchJson });
    expect(rouge.aConfirmer).toContain('failure (https://exemple/parcours-ecran.yml)');
    // Un passage vert parmi plusieurs suffit (relance après un échec).
    const relance = await verifierEnLigne({ git: g, readFile: read, env: {}, fetchJson: api({ runs: { ...verts, [PARCOURS]: [{ conclusion: 'failure' }, { conclusion: 'success' }] } }).fetchJson });
    expect(relance.aConfirmer).toBeNull();
    const force = await verifierEnLigne({ git: g, readFile: read, env: { POS_REMISE_SANS_PARCOURS: '1' }, fetchJson: api({ runs: verts }).fetchJson });
    expect(force.aConfirmer).toBeNull();
    expect(force.warnings.join('\n')).toContain('Remise acceptée sans passage vert (POS_REMISE_SANS_PARCOURS=1)');
  });

  it('D-1448 : vérifications rouges ou sécurité encore en cours, même avec des parcours verts : confirmation demandée', async () => {
    const { d, g } = setup();
    const runs = { ...vert, [VERIFICATIONS]: [{ conclusion: 'failure' }], [SECURITE]: [{ status: 'in_progress', conclusion: null }] };
    const r = await verifierEnLigne({ git: g, readFile: (p) => readFileSync(join(d, p), 'utf8'), env: {}, fetchJson: api({ runs }).fetchJson });
    expect(r.aConfirmer).toMatch(/^Vérifications automatiques sur [0-9a-f]{9} : failure \(https:\/\/exemple\/verifications\.yml\) ; Sécurité du code sur [0-9a-f]{9} : en cours \(/);
    expect(r.aConfirmer).not.toContain('Parcours d\'écran sur');
    expect(r.infos.join('\n')).toContain("Parcours d'écran sur");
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
