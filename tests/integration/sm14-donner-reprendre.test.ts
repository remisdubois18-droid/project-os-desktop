/**
 * SM-14 — donner puis reprendre une décision de point (UC-42 ; critère (3) du plan), migration `core.0015` (§3.3, Q-FORMAT) et deux
 * postes (rejeu). Modèles : `sm13-fichier-projet`, `sm11-espace-avant-studio`, `sm11-deux-postes`. Postes simulés, jamais deux PC.
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { NOM_ARCHIVE } from '../fixtures/espace-reference/construire';
import { poste, recognizes, setForgeSigner, testEnv, type TestEnv } from './f1a-montage';
import { call, signKit, takeFile, type SignKit } from './f1b-montage';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DOSSIER = join(__dirname, '..', 'fixtures', 'espace-reference');
const CHECK = { kind: 'min_items', typeKeys: ['livrable'], scope: 'phase', min: 1, message: 'Au moins un livrable.' };

function methode(key: string): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.name = 'Méthode à points';
  d.formatVersion = 2;
  d.phases[0].points = [
    { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [CHECK] },
    { id: 'pt_oblig', label: 'Revue obligatoire', level: 'required', derogable: true, checks: [CHECK] },
  ];
  return d as MethodDefinition;
}

describe('SM-14 (3) — donner puis reprendre un projet qui a des décisions de point', () => {
  let kit: SignKit;
  beforeAll(async () => {
    kit = await signKit();
    await call(kit.paul.app, 'projectfile.createSigner', {});
    setForgeSigner(kit.paul.vault.inner);
  }, 240_000);
  afterAll(() => kit?.env.cleanup());

  it('le fichier est accepté ; `point_key` est gardé ; l’état des points est le même chez la personne qui reprend ; elle peut finir l’étape', async () => {
    const def = methode('user.sm14_donne');
    await call(kit.paul.app, 'methods.importDefinition', { definition: def });
    const id = (await call(kit.paul.app, 'projects.create', { name: 'Projet à points', code: 'SM14', methodKey: def.key })).id as string;
    const rev = async (app: BackendApp, pid: string) => (await call(app, 'projects.get', { id: pid })).project.rev as number;
    await call(kit.paul.app, 'phases.decide', { projectId: id, rev: await rev(kit.paul.app, id), phaseKey: 'cadrage', pointKey: 'pt_info', kind: 'approved' });
    await call(kit.paul.app, 'phases.decide', { projectId: id, rev: await rev(kit.paul.app, id), phaseKey: 'cadrage', pointKey: 'pt_oblig', kind: 'derogation', comment: 'Urgence' });
    const chezPaul = (await call(kit.paul.app, 'phases.overview', { projectId: id })) as Json;

    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: id, plain: true });
    const path = join(kit.reserved, dep.fileName);
    await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' }).catch(() => undefined);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.blockers ?? []).toEqual([]);
    const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    expect(taken.projectId).toBe(id);

    const lignes = kit.marie.app.requireSession().db.all<Json>('SELECT phase_key, point_key, kind FROM milestone_decisions WHERE project_id = ? ORDER BY rowid', id);
    expect(lignes).toEqual([
      { phase_key: 'cadrage', point_key: 'pt_info', kind: 'approved' },
      { phase_key: 'cadrage', point_key: 'pt_oblig', kind: 'derogation' },
    ]);
    const chezMarie = (await call(kit.marie.app, 'phases.overview', { projectId: id })) as Json;
    const forme = (o: Json) => o.points.map((p: Json) => [p.key, p.level, p.state, p.decidedBy]);
    expect(forme(chezMarie)).toEqual(forme(chezPaul));
    expect(forme(chezMarie)).toEqual([['pt_info', 'info', 'approved', expect.any(String)], ['pt_oblig', 'required', 'derogated', expect.any(String)]]);
    expect(chezMarie.missingPoints).toEqual([]);
    const fin = await call(kit.marie.app, 'phases.decide', { projectId: id, rev: await rev(kit.marie.app, id), phaseKey: 'cadrage', kind: 'derogation', comment: 'Sortie' });
    expect(fin.current).toBe('realisation');
  }, 180_000);
});

describe('SM-14 — migration core.0015 : colonne facultative, à sens unique, rien de réécrit', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = testEnv();
  });
  afterEach(() => env.cleanup());

  it('l’espace « avant Studio » mis à jour : la colonne existe, nulle pour toute décision d’avant ; les déclencheurs d’immuabilité restent', async () => {
    const app = env.makeApp();
    const dir = join(env.root, 'restaure');
    await app.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory: dir });
    await app.call('workspace.open', { directory: dir, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    const db = app.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM _migrations').some((m) => m.id === 'core.0015_decision_point_key')).toBe(true);
    expect(db.all<{ name: string }>('PRAGMA table_info(milestone_decisions)').map((c) => c.name)).toContain('point_key');
    for (const r of db.all<{ point_key: string | null }>('SELECT point_key FROM milestone_decisions')) expect(r.point_key).toBeNull();
    const declencheurs = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'milestone_decisions' ORDER BY name").map((t) => t.name);
    expect(declencheurs).toEqual(['milestone_decisions_no_delete', 'milestone_decisions_no_update']);
  });

  it('un poste sans cette migration refuse le fichier du projet d’un poste à jour : « version plus récente », jamais « hostile »', async () => {
    const neuf = (await poste(env, 'Neuf')).app;
    await neuf.call('methods.importDefinition', { definition: methode('user.sm14_refus') });
    const projet = await neuf.call('projects.create', { name: 'Projet à points', methodKey: 'user.sm14_refus' });
    const fichier = join(env.root, 'echanges', 'projet.posprojet');
    (await import('node:fs')).mkdirSync(join(env.root, 'echanges'), { recursive: true });
    await neuf.call('projectfile.build', { projectId: projet.id, filePath: fichier, plain: true });
    const sansCette = BACKEND_MODULES.map((m) => (m.id === 'core' ? { ...m, migrations: m.migrations.filter((x) => !/^core\.0015_/.test(x.id)) } : m));
    const ancien = env.makeApp({ settingsDir: join(env.root, 'reglages-ancien'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Ancien', modules: sansCette });
    const dir = join(env.root, 'ancien');
    await ancien.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory: dir });
    await ancien.call('workspace.open', { directory: dir, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    expect(ancien.requireSession().db.all<{ id: string }>('SELECT id FROM _migrations').some((m) => m.id.startsWith('core.0015_'))).toBe(false);
    await recognizes(ancien, fichier).catch(() => undefined);
    const err = await call(ancien, 'projectfile.inspect', { filePath: fichier })
      .then(() => null, (e) => e as Json);
    expect(err, 'le fichier doit être refusé').not.toBeNull();
    expect(err).toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'file-newer' } });
  });
});
