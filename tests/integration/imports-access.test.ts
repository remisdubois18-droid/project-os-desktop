import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi, type TestContext } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import * as accessReader from '../../src/backend/modules/imports/access';
import { testEnv, type TestEnv } from '../helpers/backend';
const fixtures = resolve('tests/fixtures/imports/access');
let env: TestEnv, app: BackendApp, projectId: string;
let closeWorkspace: (() => void) | undefined;
/**
 * Lecteur Access FACULTATIF (docs/formats/COMPOSANTS_FACULTATIFS.md). Ses essais réels exigent le composant préparé sur ce
 * poste (`npm run prepare:access`, JDK 21) : `component.json` là où le produit le cherche hors paquet (PROJECT_OS_ACCESS_DIR,
 * sinon build/access). Absent, chaque essai s'ignore avec ce motif au lieu d'échouer, et n'est jamais compté comme réussi :
 * la matrice des formats écrit alors `formats:accdb:import` « non éprouvée sur ce poste ». PROJECT_OS_REQUIRE_ACCESS=1 (recette
 * qui a préparé le composant) fait de cette absence un échec. Présent, le composant est toujours éprouvé : altéré, ou sans
 * Java 21 sur le poste, ses essais échouent. Même règle dans tests/e2e/imports-access.spec.ts et tests/unit/formats-matrix.test.ts.
 */
function requireAccessComponent(context: TestContext): void {
  const configured = process.env.PROJECT_OS_ACCESS_DIR;
  if (existsSync(join(configured ? resolve(configured) : resolve('build/access'), 'component.json'))) return;
  const where = configured ? 'PROJECT_OS_ACCESS_DIR' : 'build/access';
  if (process.env.PROJECT_OS_REQUIRE_ACCESS === '1') throw new Error(`PROJECT_OS_REQUIRE_ACCESS=1 : composant Access exigé mais non préparé (component.json absent de ${where}). Lancez npm run prepare:access avec un JDK 21.`);
  context.skip(`Composant Access non préparé sur ce poste (component.json absent de ${where} ; npm run prepare:access, JDK 21) : essai Access non exécuté, rien n’est prouvé`);
}
const mapping = ['title', 'field:debut', 'field:description', 'field:access_montant', 'field:access_actif', 'field:access_octet', 'field:access_precis'];
const params = (file: string, settings = { sheet: 'Actions', mapping }) => ({ target: { projectId }, typeKey: 'action', sourcePath: join(fixtures, file), settings });
const defaultDescription = 'Valeur injectée par défaut';
async function projectWithDefault(required = false): Promise<void> {
  const method = pilotageSimpleMethod();
  method.key = required ? 'exemple.access_required' : 'exemple.access_default';
  const field = method.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'description')!;
  field.defaultValue = defaultDescription;
  field.required = required;
  await app.call('methods.importDefinition', { definition: method });
  projectId = (await app.call('projects.create', { name: 'NULL et défaut', methodKey: method.key })).id;
}
async function projectWithPhases(): Promise<void> {
  const method = pilotagePhasesMethod();
  await app.call('methods.importDefinition', { definition: method });
  projectId = (await app.call('projects.create', { name: 'NULL système', methodKey: method.key })).id;
}
const systemParams = (target: 'phase' | 'state') => ({
  ...params('V2010.accdb'),
  settings: { sheet: 'Actions', mapping: ['title', '', target, '', '', '', ''], valueMappings: {
    [target]: { 'Deux lignes\nFictives': target === 'phase' ? 'cadrage' : 'a_faire', 'Texte fictif': target === 'phase' ? 'realisation' : 'en_cours' },
  } },
});
async function openWorkspace(): Promise<void> {
  env = testEnv(); closeWorkspace = () => env.cleanup(); app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Access fictif' });
  const method = pilotageSimpleMethod();
  method.objectTypes.find((t) => t.key === 'action')!.fields.push(
    { key: 'access_montant', label: 'Montant Access', type: 'number' },
    { key: 'access_actif', label: 'Actif Access', type: 'boolean' },
    { key: 'access_octet', label: 'Octet Access', type: 'number' },
    { key: 'access_precis', label: 'Précis Access', type: 'text' },
  );
  await app.call('methods.importDefinition', { definition: method });
  projectId = (await app.call('projects.create', { name: 'Tables Access', methodKey: method.key })).id;
}
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); closeWorkspace?.(); closeWorkspace = undefined; });

describe('real MDB/ACCDB via Java and the guarded API', () => {
  // Contrôle du composant d'abord : un essai ignoré n'ouvre pas d'espace.
  beforeEach((context) => requireAccessComponent(context));
  beforeEach(openWorkspace);
  it('capability verifies Java and both binary formats with the real component', async () => {
    const s = await app.call('imports.accessStatus', { refresh: true });
    expect(s.state, s.message).toBe('available'); expect(s.component).toMatchObject({ protocol: 1, engineVersion: '5.0.3' });
    expect(Number(s.runtime!.version.split('.')[0])).toBeGreaterThanOrEqual(21);
  });
  it.each(['V2000.mdb', 'V2003.mdb', 'V2007.accdb', 'V2010.accdb', 'V2019.accdb'])('%s: preview, typed values, original source, transaction and revert (formats:accdb:import)', async (file) => {
    const p = params(file), original = readFileSync(p.sourcePath);
    const preview = await app.call('imports.preview', p);
    expect(preview.problems).toEqual([]); expect(preview.source).toMatchObject({ format: 'accdb', dataRows: 3, sheet: 'Actions' });
    expect(preview.source.sheets).toEqual(expect.arrayContaining(['Actions', 'Autre table']));
    expect(preview.source.sheets).not.toContain('Source externe');
    expect(preview.source.access!.diagnostics).toContainEqual(expect.objectContaining({ code: 'EXTERNAL_TABLE' }));
    expect(preview.rows[1]!.cells.find((c) => c.target === 'field:description')?.sourceKind).toBe('null');
    expect(await app.call('items.list', { projectId })).toEqual([]);
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 3, error: 0 });
    const items = await app.call('items.list', { projectId });
    expect(items.find((i) => i.title === 'Été 漢字 😀')).toMatchObject({ fields: { debut: '2024-02-29', description: 'Deux lignes\nFictives', access_montant: 1234.5678, access_actif: true, access_octet: 255, access_precis: '12345678901234567890.12345678' }, origin: { kind: 'import' } });
    expect(items.find((i) => i.title === 'Note absente')).toMatchObject({ fields: { access_montant: 0, access_actif: false, access_octet: 128 } });
    expect(readFileSync(p.sourcePath)).toEqual(original);
    expect(readFileSync(join(app.requireSession().info.directory, batch.storedPath!))).toEqual(original);
    const history = app.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'import' AND entity_id = ?", batch.id);
    expect(JSON.parse(history!.data).access).toMatchObject(preview.source.access!);
    await app.call('imports.revert', { id: batch.id, reason: 'Retour arrière du témoin Access' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it('selects another table; a linked table cannot be selected', async () => {
    const p = params('V2010.accdb', { sheet: 'Autre table', mapping: ['title'] });
    const preview = await app.call('imports.preview', p); expect(preview.problems).toEqual([]);
    expect(preview.rows.map((r) => r.title)).toEqual(['Table secondaire']);
    await expect(app.call('imports.preview', { ...p, settings: { ...p.settings, sheet: 'Source externe' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it('mapped empty/space/precision/time/complex values block the whole import; explicit exclusions succeed', async () => {
    const p = params('losses.accdb', { sheet: 'Pertes', mapping: ['title', 'field:description', 'field:access_montant', 'field:access_octet', 'field:debut', 'field:access_precis', '', '', '', ''] });
    const preview = await app.call('imports.preview', p);
    expect(preview.source.access!.diagnostics.map((d) => d.code)).toEqual(expect.arrayContaining(['EMPTY_TEXT_LOSS', 'WHITESPACE_LOSS', 'NUMERIC_PRECISION_LOSS', 'DATETIME_LOSS', 'UNSUPPORTED_COLUMN']));
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    const exclude = { ...p, settings: { sheet: 'Pertes', mapping: ['title', '', '', '', '', '', '', '', '', ''] } };
    const allowed = await app.call('imports.preview', exclude); expect(allowed.problems).toEqual([]);
    expect((await app.call('imports.execute', { ...exclude, fingerprint: allowed.fingerprint })).counts.created).toBe(3);
  });
  it('does not silently exclude unmatched columns before a mapping decision', async () => {
    const p = { ...params('V2010.accdb'), settings: { sheet: 'Actions' } };
    const preview = await app.call('imports.preview', p);
    expect(preview.source.access!.diagnostics.some((d) => d.code === 'EXCLUSION_REQUIRED')).toBe(true);
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('NULL leaves an existing field unchanged and revert restores updates', async () => {
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Note absente', fields: { description: 'À garder', access_octet: 12 } });
    const p = params('V2010.accdb'), preview = await app.call('imports.preview', p);
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect((await app.call('items.get', { id: item.id })).fields).toMatchObject({ description: 'À garder', access_octet: 128 });
    await app.call('imports.revert', { id: batch.id, reason: 'Annuler la mise à jour' });
    expect((await app.call('items.get', { id: item.id })).fields).toMatchObject({ description: 'À garder', access_octet: 12 });
  });
  it('a mapped NULL on creation suppresses a nonempty method default before simulation and writing', async () => {
    await projectWithDefault();
    const p = params('V2010.accdb', { sheet: 'Actions', mapping: ['title', '', 'field:description', '', '', '', ''] });
    const preview = await app.call('imports.preview', p);
    expect(preview.problems).toEqual([]); expect(preview.counts).toMatchObject({ create: 3, error: 0 });
    expect(preview.rows[1]!.cells.find((c) => c.target === 'field:description')?.sourceKind).toBe('null');
    expect(await app.call('items.list', { projectId })).toEqual([]);
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    const items = await app.call('items.list', { projectId });
    expect(items.find((i) => i.title === 'Note absente')!.fields).not.toHaveProperty('description');
    expect(items.find((i) => i.title === 'Été 漢字 😀')!.fields.description).toBe('Deux lignes\nFictives');
    await app.call('imports.revert', { id: batch.id, reason: 'Vérifier la restitution du lot NULL' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it.each(['update', 'create'] as const)('mapped NULL with a default and an existing match: explicit %s remains faithful', async (decision) => {
    await projectWithDefault();
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Note absente', fields: { description: 'À garder' } });
    const p = { ...params('V2010.accdb'), settings: { sheet: 'Actions', mapping: ['title', '', 'field:description', '', '', '', ''], decisions: { '1': decision } } };
    const preview = await app.call('imports.preview', p);
    expect(preview.problems).toEqual([]); expect(preview.rows[1]!.decision).toBe(decision);
    expect(preview.rows[1]!.status).toBe(decision === 'create' ? 'create' : 'unchanged');
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect((await app.call('items.get', { id: item.id })).fields.description).toBe('À garder');
    const sameTitle = (await app.call('items.list', { projectId })).filter((i) => i.title === item.title);
    expect(sameTitle).toHaveLength(decision === 'create' ? 2 : 1);
    if (decision === 'create') expect(sameTitle.find((i) => i.id !== item.id)!.fields).not.toHaveProperty('description');
    await app.call('imports.revert', { id: batch.id, reason: 'Annuler sans modifier le témoin existant' });
    expect((await app.call('items.list', { projectId })).map((i) => i.id)).toEqual([item.id]);
  });
  it('explicitly excluding the NULL column retains the method default', async () => {
    await projectWithDefault();
    const p = params('V2010.accdb', { sheet: 'Actions', mapping: ['title', '', '', '', '', '', ''] });
    const preview = await app.call('imports.preview', p); expect(preview.problems).toEqual([]);
    await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect((await app.call('items.list', { projectId })).map((i) => i.fields.description)).toEqual([defaultDescription, defaultDescription, defaultDescription]);
  });
  it('a required mapped NULL is visible before any write, even when a nonempty default exists', async () => {
    await projectWithDefault(true);
    const p = params('V2010.accdb', { sheet: 'Actions', mapping: ['title', '', 'field:description', '', '', '', ''] });
    const preview = await app.call('imports.preview', p);
    const row = preview.rows.find((r) => r.title === 'Note absente')!;
    expect(row.cells.find((c) => c.target === 'field:description')?.sourceKind).toBe('null');
    expect(row.status).toBe('error');
    expect(row.errors).toContainEqual(expect.objectContaining({ message: expect.stringMatching(/Description.*obligatoire/) }));
    expect(await app.call('items.list', { projectId })).toEqual([]);
    expect(await app.call('imports.list', { projectId })).toEqual([]);
    const isolatedNull = { ...p, settings: { ...p.settings, decisions: { '0': 'skip' as const, '2': 'skip' as const } } };
    const isolated = await app.call('imports.preview', isolatedNull);
    await expect(app.call('imports.execute', { ...isolatedNull, fingerprint: isolated.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    expect(await app.call('imports.list', { projectId })).toEqual([]);
    const files = join(app.requireSession().info.directory, 'files', 'imports');
    expect(existsSync(files) ? readdirSync(files) : []).toEqual([]);
    // Normal import policy still permits the two valid rows, with the invalid one reported explicitly.
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 2, error: 1 });
    expect((await app.call('items.list', { projectId })).map((i) => i.title).sort()).toEqual(['Troisième action', 'Été 漢字 😀'].sort());
    await app.call('imports.revert', { id: batch.id, reason: 'Annuler les seules lignes valides' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it('a mapped NULL phase on creation remains absent instead of inheriting the project phase', async () => {
    await projectWithPhases();
    const p = systemParams('phase'), preview = await app.call('imports.preview', p);
    expect(preview.problems).toEqual([]); expect(preview.counts).toMatchObject({ create: 3, error: 0 });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    const items = await app.call('items.list', { projectId });
    expect(items.find((i) => i.title === 'Note absente')!.phase).toBeNull();
    expect(items.find((i) => i.title === 'Été 漢字 😀')!.phase).toBe('cadrage');
    expect(items.find((i) => i.title === 'Troisième action')!.phase).toBe('realisation');
    await app.call('imports.revert', { id: batch.id, reason: 'Restitution des phases importées' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it('a mapped NULL state rejects only the created row; exclusion explicitly accepts the initial state', async () => {
    await projectWithPhases();
    const p = systemParams('state'), preview = await app.call('imports.preview', p);
    expect(preview.problems).toEqual([]); expect(preview.counts).toMatchObject({ create: 2, error: 1 });
    const row = preview.rows.find((r) => r.title === 'Note absente')!;
    expect(row).toMatchObject({ status: 'error', proposed: null, decision: null, state: null, decisionTaken: false });
    expect(row.errors).toContainEqual(expect.objectContaining({ column: 'Note', message: expect.stringMatching(/statut NULL.*Excluez cette colonne/) }));
    expect(await app.call('items.list', { projectId })).toEqual([]);
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 2, error: 1 });
    expect((await app.call('items.list', { projectId })).some((i) => i.title === 'Note absente')).toBe(false);
    await app.call('imports.revert', { id: batch.id, reason: 'Tester le choix explicite d’exclusion' });
    const excluded = params('V2010.accdb', { sheet: 'Actions', mapping: ['title', '', '', '', '', '', ''] });
    const accepted = await app.call('imports.preview', excluded); expect(accepted.counts).toMatchObject({ create: 3, error: 0 });
    await app.call('imports.execute', { ...excluded, fingerprint: accepted.fingerprint });
    expect((await app.call('items.list', { projectId })).find((i) => i.title === 'Note absente')).toMatchObject({ phase: 'cadrage', state: 'a_faire' });
  });
  it.each(['phase', 'state'] as const)('a mapped NULL %s on update preserves the existing phase and state', async (target) => {
    await projectWithPhases();
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Note absente', phase: 'realisation' });
    await app.call('items.transition', { id: item.id, rev: item.rev, to: 'en_cours' });
    const p = systemParams(target), preview = await app.call('imports.preview', p);
    expect(preview.problems).toEqual([]);
    expect(preview.rows.find((r) => r.title === 'Note absente')).toMatchObject({ status: 'unchanged', decision: 'update', errors: [] });
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect((await app.call('items.get', { id: item.id }))).toMatchObject({ phase: 'realisation', state: 'en_cours' });
    await app.call('imports.revert', { id: batch.id, reason: 'Conserver les valeurs de l’objet rapproché' });
    expect((await app.call('items.list', { projectId })).map((i) => i.id)).toEqual([item.id]);
  });
  it.each(['phase', 'state'] as const)('explicit creation despite a match applies the NULL %s creation rule', async (target) => {
    await projectWithPhases();
    const original = await app.call('items.create', { projectId, typeKey: 'action', title: 'Note absente', phase: 'realisation' });
    const input = systemParams(target), p = { ...input, settings: { ...input.settings, decisions: { '1': 'create' as const } } };
    const preview = await app.call('imports.preview', p);
    expect(preview.rows[1]!.status).toBe(target === 'phase' ? 'create' : 'error');
    await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    const matching = (await app.call('items.list', { projectId })).filter((i) => i.title === original.title);
    expect(matching).toHaveLength(target === 'phase' ? 2 : 1);
    expect(matching.find((i) => i.id === original.id)!.phase).toBe('realisation');
    if (target === 'phase') expect(matching.find((i) => i.id !== original.id)!.phase).toBeNull();
  });
  it('source changed after preview requires a fresh confirmation', async () => {
    const file = join(env.root, 'source.accdb'); cpSync(join(fixtures, 'V2010.accdb'), file);
    const p = { ...params('V2010.accdb'), sourcePath: file }, preview = await app.call('imports.preview', p);
    cpSync(join(fixtures, 'V2019.accdb'), file);
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it.each(['truncated.accdb', 'too-many.accdb'])('%s refuses without a partial batch', async (file) => {
    await expect(app.call('imports.preview', params(file, { sheet: file.startsWith('too') ? 'Trop' : 'Actions', mapping: ['title'] }))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId })).toEqual([]); expect(await app.call('imports.list', { projectId })).toEqual([]);
  });
  it('missing Java and a modified engine have explicit unavailable diagnostics', async () => {
    vi.stubEnv('PROJECT_OS_ACCESS_JAVA', 'none');
    expect((await app.call('imports.accessStatus', {})).state).toBe('missing');
    await expect(app.call('imports.preview', params('V2010.accdb'))).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    vi.unstubAllEnvs(); const dir = join(env.root, 'component');
    // Copie du composant configuré (PROJECT_OS_ACCESS_DIR, sinon build/access), liens suivis : la copie altérée ne touche jamais l'original.
    cpSync(process.env.PROJECT_OS_ACCESS_DIR ? resolve(process.env.PROJECT_OS_ACCESS_DIR) : resolve('build/access'), dir, { recursive: true, dereference: true });
    writeFileSync(join(dir, 'jackcess-5.0.3.jar'), 'modified'); vi.stubEnv('PROJECT_OS_ACCESS_DIR', dir);
    const status = await app.call('imports.accessStatus', { refresh: true }); expect(status.state).toBe('incomplete'); expect(status.message).toContain('empreinte');
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it('late failure rolls back items, history, batch and retained source together', async () => {
    const p = params('V2010.accdb'), preview = await app.call('imports.preview', p), session = app.requireSession();
    const record = session.record.bind(session);
    vi.spyOn(session, 'record').mockImplementation((event) => {
      if (event.entityKind === 'import') throw new Error('Panne fictive après les écritures du lot');
      return record(event);
    });
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(await app.call('items.list', { projectId })).toEqual([]); expect(await app.call('imports.list', { projectId })).toEqual([]);
    const imports = join(session.info.directory, 'files', 'imports');
    expect(existsSync(imports) ? readdirSync(imports) : []).toEqual([]);
  });
  it('read permission is checked before preview and write permission before execute', async () => {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Lecteur Access' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: reader.id });
    const p = params('V2010.accdb'), preview = await app.call('imports.preview', p);
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: owner.id });
    const noRights = await app.call('access.createAccount', { name: 'Sans accès' });
    await app.call('access.selectAccount', { accountId: noRights.id });
    const read = vi.spyOn(accessReader, 'readAccess');
    await expect(app.call('imports.preview', p)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(read).not.toHaveBeenCalled();
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it('a workspace closed while the actual reader runs cannot receive results or writes', async () => {
    const original = accessReader.readAccess;
    let release!: () => void, entered!: () => void;
    const pending = new Promise<void>((r) => { release = r; });
    const started = new Promise<void>((r) => { entered = r; });
    vi.spyOn(accessReader, 'readAccess').mockImplementation(async (...args) => {
      const actual = await original(...args); entered(); await pending; return actual;
    });
    const preview = app.call('imports.preview', params('V2010.accdb'));
    await started; await app.call('workspace.close'); release();
    await expect(preview).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('reads the private snapshot even when the original changes before Java runs', async () => {
    const file = join(env.root, 'concurrent.accdb'); cpSync(join(fixtures, 'V2010.accdb'), file);
    const original = accessReader.readAccess;
    vi.spyOn(accessReader, 'readAccess').mockImplementationOnce(async (...args) => {
      cpSync(join(fixtures, 'V2019.accdb'), file);
      return original(...args);
    });
    const p = { ...params('V2010.accdb'), sourcePath: file };
    const preview = await app.call('imports.preview', p);
    expect(preview.source.access?.fileFormat).toBe('V2010');
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });
  it('ambient JVM options cannot enable linked databases or inject a Java agent', async () => {
    vi.stubEnv('JAVA_TOOL_OPTIONS', '-javaagent:/does-not-exist/injected.jar');
    vi.stubEnv('JDK_JAVA_OPTIONS', '-Dcom.healthmarketscience.jackcess.allowLinkResolution=true');
    vi.stubEnv('_JAVA_OPTIONS', '-Xmx1m');
    vi.stubEnv('CLASSPATH', '/does-not-exist');
    const status = await app.call('imports.accessStatus', { refresh: true });
    expect(status.state, status.message).toBe('available');
    const preview = await app.call('imports.preview', params('V2010.accdb'));
    expect(preview.problems).toEqual([]); expect(preview.source.sheets).not.toContain('Source externe');
  });

});

// Témoins CSV des règles NULL ci-dessus : ils n'utilisent pas le lecteur Access et s'exécutent sur tout poste.
describe('CSV counterparts of the Access NULL rules (no Access component needed)', () => {
  beforeEach(openWorkspace);
  it('CSV empty cells still use the method default on creation', async () => {
    await projectWithDefault();
    const sourcePath = join(env.root, 'default.csv'); writeFileSync(sourcePath, 'Titre;Description\nTémoin CSV;\n');
    const p = { target: { projectId }, typeKey: 'action', sourcePath, settings: { mapping: ['title', 'field:description'] } };
    const preview = await app.call('imports.preview', p); expect(preview.problems).toEqual([]);
    await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect((await app.call('items.list', { projectId }))[0]!.fields.description).toBe(defaultDescription);
  });
  it('CSV empty system columns still accept the project phase and initial state', async () => {
    await projectWithPhases();
    const sourcePath = join(env.root, 'system.csv'); writeFileSync(sourcePath, 'Titre;Phase;Statut\nTémoin CSV système;;\n');
    const p = { target: { projectId }, typeKey: 'action', sourcePath, settings: { mapping: ['title', 'phase', 'state'] } };
    const preview = await app.call('imports.preview', p); expect(preview.problems).toEqual([]);
    await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect((await app.call('items.list', { projectId }))[0]).toMatchObject({ phase: 'cadrage', state: 'a_faire' });
  });
});
