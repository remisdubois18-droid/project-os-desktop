/**
 * UC-08, tranche uc08-REGEN (fuite prouvée : relecture du tour 2, majeur 1 ; sondes du tour 3) — décisions REV-DR-8
 * (« pour modifier, il faut voir », génération de documents comprise), REV-DO-3 (a) (générer exige de tout voir ; ici,
 * le PC) et UC08-REGEN (« celui qui génère le CDC complet doit tout voir »).
 *
 * `documents.generate` (régénération d'un document existant ou création d'un document rempli depuis un modèle) n'est
 * permise qu'au compte qui lit **chaque élément** que le remplissage reprend : fiche du projet, document, tous les
 * éléments vivants des types listés (quel que soit le filtre), éléments désignés par un champ « référence » repris.
 * Jamais « portée `entire` » (détenir « Lire un projet ») ni « lit tout l'espace ». Refus `FORBIDDEN`
 * (`reason: 'generation_unread'`), avant toute écriture (aucune version, aucun document, aucun événement, copie de
 * travail intacte), avec un message unique quel que soit l'élément caché.
 *
 * Méthode `noteMethod` (type « Note » de trait document) et modèle « Note » (`NOTE_BINDINGS` : fiche, document, liste
 * des actions ouvertes), étendue d'un champ « référence » des actions vers une décision pour le cas `Ref`.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import { noteBody, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const SECRET = 'SECRET-REGEN';
const SECRET_REF = 'SECRET-REF';
const SECRET_SHEET = 'SECRET-PREF';
const SECRET_DOC = 'SECRET-DREF';

const readProject: AccessPermission = { grant: { kind: 'capability', method: 'projects.get' }, scope: WS };
const readType = (typeKey: string, rule?: AccessPermission['rule']): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey }, ...(rule ? { rule } : {}) });
const writeType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey } });
const readAll: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const writeAll: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
const mine = { op: 'eq', field: 'responsable', value: '@moi' } as unknown as NonNullable<AccessPermission['rule']>;

/** Modèle « Note » plus une colonne « Décision liée » (champ référence des actions). */
const REF_BINDINGS = NOTE_BINDINGS.map((b) =>
  b.kind === 'list' ? { ...b, columns: [...b.columns, { column: 'decision', source: 'fields.decision_liee', label: 'Décision liée' }] } : b,
) as unknown as Binding[];

interface Setup {
  app: BackendApp;
  projectId: string;
  templateId: string;
  docId: string;
  adminId: string;
}

/**
 * Espace d'équipe : CDC généré (v1) par la personne du poste, puis « Action de Rul » (nommant Rul, créée la première,
 * lisible sous « @moi »), puis l'action secrète ; avec `withRef`, une décision secrète désignée par l'action de Rul ;
 * avec `sheetRef`, par un champ « référence » de la fiche (emplacement « responsable ») ; avec `docRef`, par un champ
 * « référence » du document (emplacement « redacteur »), vivante ou supprimée.
 */
async function setup(opts: { closedSecret?: boolean; withRef?: boolean; noSecret?: boolean; sheetRef?: boolean; docRef?: 'live' | 'deleted' } = {}): Promise<Setup> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const def = noteMethod();
  def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'decision_liee', label: 'Décision liée', type: 'reference', refType: 'decision' });
  def.objectTypes.find((t) => t.key === 'note')!.fields.push({ key: 'dec', label: 'Décision', type: 'reference', refType: 'decision' });
  def.projectFields.push({ key: 'ref_decision', label: 'Décision de référence', type: 'reference', refType: 'decision' });
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Travaux', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'O', responsable: 'Zed' } });
  // Avec `withRef`, la cellule « Échéance » rend aussi la décision liée (« réf. — titre »).
  const body = opts.withRef ? noteBody().replace('{{actions.echeance}}', '{{actions.echeance}} / {{actions.decision}}') : noteBody();
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx'), body), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const bindings = ((opts.withRef ? REF_BINDINGS : NOTE_BINDINGS) as unknown as Binding[]).map((b) =>
    opts.sheetRef && b.slot === 'responsable' ? { ...b, source: 'project.fields.ref_decision' } : opts.docRef && b.slot === 'redacteur' ? { ...b, source: 'doc.fields.dec' } : b,
  ) as Binding[];
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const gen1 = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'CDC' });
  if (opts.sheetRef) {
    const d = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: `Décision ${SECRET_SHEET}` });
    await app.call('projects.update', { id: p.id, rev: app.requireSession().projects.get(p.id).rev, fields: { ref_decision: d.id } });
  }
  if (opts.docRef) {
    const d = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: `Décision ${SECRET_DOC}` });
    const doc = await app.call('items.get', { id: gen1.document.item.id });
    await app.call('items.update', { id: doc.id, rev: doc.rev, fields: { dec: d.id } });
    if (opts.docRef === 'deleted') await app.call('items.delete', { id: d.id, rev: d.rev });
  }
  const fields: Record<string, string> = { responsable: 'Rul' };
  if (opts.withRef) {
    const d = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: `Décision ${SECRET_REF}` });
    fields.decision_liee = d.id;
  }
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action de Rul', fields });
  if (!opts.noSecret) {
    const secret = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action ${SECRET}`, fields: { responsable: 'Autre' } });
    if (opts.closedSecret) await app.call('items.transition', { id: secret.id, rev: secret.rev, to: 'terminee' });
  }
  const st = await app.call('access.enableTeam', { confirm: true });
  return { app, projectId: p.id, templateId: t.id, docId: gen1.document.item.id, adminId: st.currentAccount!.id };
}

async function account(app: BackendApp, name: string, perms: AccessPermission[]): Promise<string> {
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: perms });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  return acc.id;
}

/** Tout ce qu'une génération écrit : versions, documents, éléments, événements, fichiers du document, copie de travail. */
function footprint(app: BackendApp, docId: string): string {
  const s = app.requireSession();
  const n = (sql: string, ...args: unknown[]) => s.db.get<{ n: number }>(sql, ...args)!.n;
  const dir = s.info.directory;
  const files = (rel: string): string[] => {
    const abs = join(dir, rel);
    if (!existsSync(abs)) return [];
    return readdirSync(abs, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${rel}/${e.name}`) : [`${rel}/${e.name}`])).sort();
  };
  const working = s.db.get<{ working_path: string }>('SELECT working_path FROM document_details WHERE document_id = ?', docId)!.working_path;
  const workingSha = createHash('sha256').update(readFileSync(join(dir, ...working.split('/')))).digest('hex');
  return JSON.stringify({
    versions: n('SELECT COUNT(*) AS n FROM document_versions'),
    details: n('SELECT COUNT(*) AS n FROM document_details'),
    items: n('SELECT COUNT(*) AS n FROM items'),
    events: n('SELECT COUNT(*) AS n FROM events'),
    files: files('files/documents'),
    workingSha,
  });
}

/** Décisions de lecture « à blanc » prises pour la génération (opération de nature `document`). */
function countDecisions(app: BackendApp): { n: number } {
  const s = app.requireSession();
  const original = s.checkServiceWrite.bind(s);
  const counter = { n: 0 };
  s.checkServiceWrite = (input) => {
    if ((input.operation.kind as string) === 'document') counter.n += 1;
    return original(input);
  };
  return counter;
}

type Outcome = { ok: true } | { ok: false; code: string; message: string; details: unknown };
const outcome = (p: Promise<unknown>): Promise<Outcome> =>
  p.then(
    () => ({ ok: true as const }),
    (e: { code: string; message: string; details?: unknown }) => ({ ok: false as const, code: e.code, message: e.message, details: e.details ?? null }),
  );

const expectedRefusal = (name: string): Outcome => ({
  ok: false,
  code: 'FORBIDDEN',
  message: `Génération refusée : le modèle reprend des éléments que le compte « ${name} » ne peut pas lire ; celui qui génère un document complet doit pouvoir lire tout ce qu’il reprend. Demandez cette lecture à une personne qui gère les droits de l’espace.`,
  details: { capability: 'documents.generate', reason: 'generation_unread' },
});

async function previewText(app: BackendApp, docId: string): Promise<string> {
  return JSON.stringify(await app.call('documents.previewFile', { documentId: docId }));
}

/** Régénère (ou crée, `create`) en tant que `name` ; rend l'issue et l'empreinte avant/après, relue par l'administratrice. */
async function attempt(s: Setup, name: string, perms: AccessPermission[], create = false) {
  const id = await account(s.app, name, perms);
  await s.app.call('access.selectAccount', { accountId: id });
  const before = footprint(s.app, s.docId);
  const result = await outcome(
    s.app.call('documents.generate', create ? { projectId: s.projectId, templateId: s.templateId, title: 'CDC 2' } : { projectId: s.projectId, templateId: s.templateId, documentId: s.docId }),
  );
  const after = footprint(s.app, s.docId);
  await s.app.call('access.selectAccount', { accountId: s.adminId });
  const docs = await s.app.call('documents.list', { projectId: s.projectId });
  return { result, before, after, docs, preview: await previewText(s.app, s.docId) };
}

describe('uc08-REGEN — rouges : générer sans lire chaque élément repris est refusé, rien n’est écrit', () => {
  it('Zed (« Lire un projet », lit et écrit les notes ; portée entire) : régénération refusée, aucune trace', async () => {
    const s = await setup();
    const r = await attempt(s, 'Zed', [readProject, readType('note'), writeType('note')]);
    expect(r.result).toEqual(expectedRefusal('Zed'));
    expect(r.after).toBe(r.before);
    expect(r.preview).not.toContain(SECRET);
    expect((await s.app.call('documents.get', { documentId: s.docId })).versions).toHaveLength(1);
  }, 120_000);

  it('Wno (écrit les notes, ne lit rien ; portée none) : régénération refusée', async () => {
    const s = await setup();
    const r = await attempt(s, 'Wno', [writeType('note')]);
    expect(r.result).toEqual(expectedRefusal('Wno'));
    expect(r.after).toBe(r.before);
  }, 120_000);

  it('Zcr (« Lire un projet », lit les notes, écrit tout) : création refusée, aucun document créé', async () => {
    const s = await setup();
    const r = await attempt(s, 'Zcr', [readProject, readType('note'), writeAll], true);
    expect(r.result).toEqual(expectedRefusal('Zcr'));
    expect(r.after).toBe(r.before);
    expect(r.docs).toHaveLength(1);
  }, 120_000);

  it('Rul (lit les actions sous « @moi », la seconde ne le nomme pas) : refusée — chaque élément est décidé, pas seulement le premier', async () => {
    const s = await setup();
    const r = await attempt(s, 'Rul', [readProject, readType('note'), readType('action', mine), writeType('note')]);
    expect(r.result).toEqual(expectedRefusal('Rul'));
    expect(r.after).toBe(r.before);
  }, 120_000);

  it('RulF (comme Rul, l’action cachée est terminée, hors de la liste « ouvertes ») : refusée', async () => {
    const s = await setup({ closedSecret: true });
    const r = await attempt(s, 'Rul', [readProject, readType('note'), readType('action', mine), writeType('note')]);
    expect(r.result).toEqual(expectedRefusal('Rul'));
    expect(r.after).toBe(r.before);
  }, 120_000);

  it('Ref (lit tout sauf les décisions ; une colonne « référence » désigne une décision) : refusée', async () => {
    const s = await setup({ withRef: true, noSecret: true });
    const r = await attempt(s, 'Ref', [readProject, readType('note'), readType('action'), writeType('note')]);
    expect(r.result).toEqual(expectedRefusal('Ref'));
    expect(r.after).toBe(r.before);
    expect(r.preview).not.toContain(SECRET_REF);
  }, 120_000);

  it('Pref (lit tout sauf les décisions ; un champ « référence » de la fiche désigne une décision) : refusée', async () => {
    const s = await setup({ sheetRef: true, noSecret: true });
    const r = await attempt(s, 'Pref', [readProject, readType('note'), readType('action'), writeType('note')]);
    expect(r.result).toEqual(expectedRefusal('Pref'));
    expect(r.after).toBe(r.before);
    expect(r.preview).not.toContain(SECRET_SHEET);
  }, 120_000);

  it('Dref (lit tout sauf les décisions ; un champ « référence » du document désigne une décision) : refusée', async () => {
    const s = await setup({ docRef: 'live', noSecret: true });
    const r = await attempt(s, 'Dref', [readProject, readType('note'), readType('action'), writeType('note')]);
    expect(r.result).toEqual(expectedRefusal('Dref'));
    expect(r.after).toBe(r.before);
    expect(r.preview).not.toContain(SECRET_DOC);
  }, 120_000);

  it('copie de travail modifiée hors application : le refus passe avant sa conservation, aucune version de plus, copie gardée', async () => {
    const s = await setup();
    const ses = s.app.requireSession();
    const working = ses.db.get<{ working_path: string }>('SELECT working_path FROM document_details WHERE document_id = ?', s.docId)!.working_path;
    const abs = join(ses.info.directory, ...working.split('/'));
    const edited = Buffer.concat([readFileSync(abs), Buffer.from('modification hors application')]);
    writeFileSync(abs, edited);
    const r = await attempt(s, 'Rul', [readProject, readType('note'), readType('action', mine), writeType('note')]);
    expect(r.result).toEqual(expectedRefusal('Rul'));
    expect(r.after).toBe(r.before);
    expect((await s.app.call('documents.get', { documentId: s.docId })).versions).toHaveLength(1);
    // La modification n'est ni perdue ni figée : la copie reste telle quelle sur le disque.
    expect(readFileSync(abs).equals(edited)).toBe(true);
  }, 120_000);
});

describe('uc08-REGEN — gardes : qui lit chaque élément génère, comme avant', () => {
  it('Lea (lit tout l’espace, écrit les notes) : régénération acceptée, document complet, trois décisions', async () => {
    const s = await setup();
    const id = await account(s.app, 'Lea', [readAll, writeType('note')]);
    await s.app.call('access.selectAccount', { accountId: id });
    const decisions = countDecisions(s.app);
    const r = await s.app.call('documents.generate', { projectId: s.projectId, templateId: s.templateId, documentId: s.docId });
    expect(r.document.versions).toHaveLength(2);
    // Fiche, type « note » (le document), type « action » : aucune décision élément par élément.
    expect(decisions.n).toBe(3);
    await s.app.call('access.selectAccount', { accountId: s.adminId });
    expect(await previewText(s.app, s.docId)).toContain(SECRET);
  }, 120_000);

  it('Typ (« Lire un projet », lit les types note et action sans règle, sans lire tout l’espace) : acceptée', async () => {
    const s = await setup();
    const r = await attempt(s, 'Typ', [readProject, readType('note'), readType('action'), writeType('note')]);
    expect(r.result).toEqual({ ok: true });
    expect(r.after).not.toBe(r.before);
    expect(r.preview).toContain(SECRET);
  }, 120_000);

  it('Rul sans action cachée (lit sous « @moi » chaque action listée) : acceptée, une décision par action', async () => {
    const s = await setup({ noSecret: true });
    const r = await attempt(s, 'Rul', [readProject, readType('note'), readType('action', mine), writeType('note')]);
    expect(r.result).toEqual({ ok: true });
  }, 120_000);

  it('Lcr (lit et écrit tout) : création acceptée', async () => {
    const s = await setup();
    const r = await attempt(s, 'Lcr', [readAll, writeAll], true);
    expect(r.result).toEqual({ ok: true });
    expect(r.docs).toHaveLength(2);
  }, 120_000);

  it('Administratrice en mode équipe, et mode individuel : génération inchangée', async () => {
    const s = await setup({ withRef: true });
    const r = await s.app.call('documents.generate', { projectId: s.projectId, templateId: s.templateId, documentId: s.docId });
    expect(r.document.versions).toHaveLength(2);
    expect(await previewText(s.app, s.docId)).toContain(SECRET_REF);
    // Mode individuel (l'espace de `setup` y a généré la v1) : nouvelle génération, sans décision refusée.
    env.cleanup();
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'O', responsable: 'Zed' } });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g1 = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'CDC' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action ${SECRET}` });
    const g2 = await app.call('documents.generate', { projectId: p.id, templateId: t.id, documentId: g1.document.item.id });
    expect(g2.document.versions).toHaveLength(2);
    expect(await previewText(app, g1.document.item.id)).toContain(SECRET);
  }, 120_000);
});

describe('uc08-REGEN — aucun oracle : même réponse quel que soit l’élément caché', () => {
  it('fiche, action ouverte, action terminée, action sous règle, décision désignée : réponse identique', async () => {
    const cases: { opts: Parameters<typeof setup>[0]; perms: AccessPermission[] }[] = [
      // Fiche du projet cachée (lit tous les éléments, pas « Lire un projet »).
      { opts: { noSecret: true }, perms: [readType('note'), readType('action'), writeType('note')] },
      // Action ouverte cachée (type non lu).
      { opts: {}, perms: [readProject, readType('note'), writeType('note')] },
      // Action terminée cachée (hors de la liste rendue).
      { opts: { closedSecret: true }, perms: [readProject, readType('note'), writeType('note')] },
      // Action cachée par une règle « @moi ».
      { opts: {}, perms: [readProject, readType('note'), readType('action', mine), writeType('note')] },
      // Décision désignée par une colonne « référence ».
      { opts: { withRef: true, noSecret: true }, perms: [readProject, readType('note'), readType('action'), writeType('note')] },
    ];
    const seen: string[] = [];
    for (const c of cases) {
      env?.cleanup();
      const s = await setup(c.opts);
      const r = await attempt(s, 'Zoé', c.perms);
      expect(r.after).toBe(r.before);
      seen.push(JSON.stringify(r.result));
    }
    expect(new Set(seen).size).toBe(1);
    expect(JSON.parse(seen[0]!)).toEqual(expectedRefusal('Zoé'));
    expect(seen[0]).not.toMatch(/SECRET|A-\d|D-\d|action|décision/i);
  }, 300_000);
});

describe('uc08-REGEN — aucun oracle d’existence : identifiant d’un élément supprimé', () => {
  it('le document désigne une décision illisible, vivante ou supprimée : refusée dans les deux cas, même réponse', async () => {
    const seen: string[] = [];
    for (const docRef of ['live', 'deleted'] as const) {
      env?.cleanup();
      const s = await setup({ docRef, noSecret: true });
      const r = await attempt(s, 'Dref', [readProject, readType('note'), readType('action'), writeType('note')]);
      expect(r.after).toBe(r.before);
      seen.push(JSON.stringify(r.result));
    }
    expect(seen[1]).toBe(seen[0]);
    expect(JSON.parse(seen[0]!)).toEqual(expectedRefusal('Dref'));
  }, 300_000);
});

describe('uc08-REGEN — charge', () => {
  it('1 500 actions listées, lecteur sous règle nommé dans toutes : acceptée, 1 503 décisions, sous 5 s', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'O', responsable: 'Zed' } });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g1 = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'CDC' });
    const s = app.requireSession();
    s.tx(() => {
      for (let i = 0; i < 1500; i++) s.items.create({ projectId: p.id, typeKey: 'action', title: `Action ${i}`, fields: { responsable: 'Rul' } });
    });
    await app.call('access.enableTeam', { confirm: true });
    const id = await account(app, 'Rul', [readProject, readType('note'), readType('action', mine), writeType('note')]);
    await app.call('access.selectAccount', { accountId: id });
    const decisions = countDecisions(app);
    const t0 = Date.now();
    const r = await outcome(app.call('documents.generate', { projectId: p.id, templateId: t.id, documentId: g1.document.item.id }));
    const ms = Date.now() - t0;
    expect(r).toEqual({ ok: true });
    // Fiche, type « note » (document), type « action » refusé sans objet, puis chacune des 1 500 actions.
    expect(decisions.n).toBe(1503);
    expect(ms).toBeLessThan(5_000);
  }, 300_000);
});
