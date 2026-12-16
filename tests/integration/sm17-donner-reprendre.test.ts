/**
 * SM-17 (5) — donner puis reprendre un projet dont `items.method_element` est rempli (UC-42), et migration `core.0016` (§3.3, Q-FORMAT).
 * Postes simulés, jamais deux PC. Modèles : `sm14-donner-reprendre`, `sm13-fichier-projet`.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { NOM_ARCHIVE } from '../fixtures/espace-reference/construire';
import { poste, recognizes, setForgeSigner, testEnv, type TestEnv } from './f1a-montage';
import { call, signKit, takeFile, type SignKit } from './f1b-montage';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DOSSIER = join(__dirname, '..', 'fixtures', 'espace-reference');

function methode(key: string): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.name = 'Méthode à documents';
  d.formatVersion = 2;
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
  ];
  d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }];
  return d as MethodDefinition;
}

describe('SM-17 (5) — donner puis reprendre un projet dont `method_element` est rempli', () => {
  let kit: SignKit;
  beforeAll(async () => {
    kit = await signKit();
    await call(kit.paul.app, 'projectfile.createSigner', {});
    setForgeSigner(kit.paul.vault.inner);
  }, 240_000);
  afterAll(() => kit?.env.cleanup());

  it('le fichier est accepté ; `method_element` est gardé ; le même document est fourni chez la personne qui reprend ; elle peut finir l’étape', async () => {
    const def = methode('user.sm17_donne');
    await call(kit.paul.app, 'methods.importDefinition', { definition: def });
    const id = (await call(kit.paul.app, 'projects.create', { name: 'Projet à documents', code: 'SM17', methodKey: def.key })).id as string;
    const note = await call(kit.paul.app, 'items.create', { projectId: id, typeKey: 'livrable', title: 'Note signée', methodElement: 'doc_note' });
    await call(kit.paul.app, 'items.transition', { id: note.id, rev: note.rev, to: 'valide' });
    const vue = async (app: typeof kit.paul.app) => (await call(app, 'phases.overview', { projectId: id })) as Json;
    const chezPaul = await vue(kit.paul.app);
    const detail = (o: Json) => o.checks.find((c: Json) => c.message === 'Documents obligatoires fournis');
    expect(detail(chezPaul)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });

    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: id, plain: true });
    const path = join(kit.reserved, dep.fileName);
    await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' }).catch(() => undefined);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.blockers ?? []).toEqual([]);
    const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    expect(taken.projectId).toBe(id);

    const lignes = kit.marie.app.requireSession().db.all<Json>('SELECT title, method_element FROM items WHERE project_id = ?', id);
    expect(lignes).toEqual([{ title: 'Note signée', method_element: 'doc_note' }]);
    const chezMarie = await vue(kit.marie.app);
    expect(detail(chezMarie)).toEqual(detail(chezPaul));
    const rev = (await call(kit.marie.app, 'projects.get', { id })).project.rev;
    const fin = await call(kit.marie.app, 'phases.decide', { projectId: id, rev, phaseKey: 'cadrage', kind: 'approved' });
    expect(fin.current).toBe('realisation');
  }, 180_000);
});

describe('SM-17 — migration core.0016 : colonne facultative, à sens unique, rien de réécrit', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = testEnv();
  });
  afterEach(() => env.cleanup());

  it('l’espace « avant Studio » mis à jour : la colonne existe, nulle pour tout élément d’avant', async () => {
    const app = env.makeApp();
    const dir = join(env.root, 'restaure');
    await app.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory: dir });
    await app.call('workspace.open', { directory: dir, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    const db = app.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM _migrations').some((m) => m.id === 'core.0016_item_method_element')).toBe(true);
    expect(db.all<{ name: string }>('PRAGMA table_info(items)').map((c) => c.name)).toContain('method_element');
    for (const r of db.all<{ method_element: string | null }>('SELECT method_element FROM items')) expect(r.method_element).toBeNull();
  });

  it('un poste sans cette migration refuse le fichier du projet d’un poste à jour : « version plus récente », jamais « hostile »', async () => {
    const neuf = (await poste(env, 'Neuf')).app;
    await neuf.call('methods.importDefinition', { definition: methode('user.sm17_refus') });
    const projet = await neuf.call('projects.create', { name: 'Projet à documents', methodKey: 'user.sm17_refus' });
    const fichier = join(env.root, 'echanges', 'projet.posprojet');
    (await import('node:fs')).mkdirSync(join(env.root, 'echanges'), { recursive: true });
    await neuf.call('projectfile.build', { projectId: projet.id, filePath: fichier, plain: true });
    const sansCette = BACKEND_MODULES.map((m) => (m.id === 'core' ? { ...m, migrations: m.migrations.filter((x) => !/^core\.0016_/.test(x.id)) } : m));
    const ancien = env.makeApp({ settingsDir: join(env.root, 'reglages-ancien'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Ancien', modules: sansCette });
    const dir = join(env.root, 'ancien');
    await ancien.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory: dir });
    await ancien.call('workspace.open', { directory: dir, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    expect(ancien.requireSession().db.all<{ id: string }>('SELECT id FROM _migrations').some((m) => m.id.startsWith('core.0016_'))).toBe(false);
    await recognizes(ancien, fichier).catch(() => undefined);
    const err = await call(ancien, 'projectfile.inspect', { filePath: fichier }).then(() => null, (e) => e as Json);
    expect(err, 'le fichier doit être refusé').not.toBeNull();
    expect(err).toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'file-newer' } });
  });
});
