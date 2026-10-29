/**
 * B4 : générer un document en reprenant les valeurs d'un document d'un AUTRE projet de la même méthode, via l'API réelle
 * (SQLite temporaire). Étape 2 : `documents.reuseSources` et `documents.reusePlan` (lecture, droits, aucune écriture, aucune
 * lecture du fichier de l'autre document). UC-25 (cas 3), UC-27 et UC-28 (non-régressions).
 */
import { existsSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { REUSE_SOURCE_LIMITS } from '../../src/backend/modules/documents/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { OTHER_PROJECT_NOTE } from '../../src/core/documents/reuse';
import { editDocx, setControlText } from '../fixtures/documents/docx-builder';
import { b4Montage, closeProject, SENTINELS, type B4Montage } from '../fixtures/b4-reprise/montage';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let m: B4Montage;
/** Documents d'origine. */
let closedDoc: string;
let archivedDoc: string;
let foreignDoc: string;

type Outcome = { ok: true; value: unknown } | { ok: false; code: string; message: string; details: unknown };
const outcome = (p: Promise<unknown>): Promise<Outcome> =>
  p.then(
    (value) => ({ ok: true as const, value }),
    (e: { code: string; message: string; details?: unknown }) => ({ ok: false as const, code: e.code, message: e.message, details: e.details ?? null }),
  );

const sources = (projectId = m.targetId) => app.call('documents.reuseSources', { projectId });
const plan = (fromDocumentId: string, extra: Record<string, unknown> = {}) =>
  app.call('documents.reusePlan', { projectId: m.targetId, templateId: m.templateId, fromDocumentId, ...extra } as never);
const line = <T extends { key: string }>(lines: T[], key: string) => lines.find((l) => l.key === key)!;

/** Tout ce qu'un plan ne doit pas écrire : lignes, fichiers, événements, opérations journalisées, révisions des projets. */
function footprint(): string {
  const s = app.requireSession();
  const n = (sql: string) => s.db.get<{ n: number }>(sql)!.n;
  const files = (rel: string): string[] => {
    const abs = join(s.info.directory, rel);
    if (!existsSync(abs)) return [];
    return readdirSync(abs, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${rel}/${e.name}`) : [`${rel}/${e.name}`])).sort();
  };
  return JSON.stringify({
    versions: n('SELECT COUNT(*) AS n FROM document_versions'),
    items: n('SELECT COUNT(*) AS n FROM items'),
    events: n('SELECT COUNT(*) AS n FROM events'),
    ops: n('SELECT COUNT(*) AS n FROM sync_ops'),
    projects: s.db.all<{ id: string; rev: number }>('SELECT id, rev FROM projects ORDER BY id'),
    itemRevs: s.db.all<{ id: string; rev: number }>('SELECT id, rev FROM items ORDER BY id'),
    files: files('files'),
  });
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  m = await b4Montage(app, env.root);
  const gen = (projectId: string, title: string, fields: Record<string, string>) => app.call('documents.generate', { projectId, templateId: m.templateId, title, fields });
  closedDoc = (await gen(m.closedId, SENTINELS.docTitle, { auteur: 'Alice', resume: SENTINELS.resume, niveau: 'haut', echeance: '2026-01-31' })).document.item.id;
  archivedDoc = (await gen(m.archivedId, 'Archive doc', { auteur: 'Bob' })).document.item.id;
  foreignDoc = (await app.call('items.create', { projectId: m.foreignId, typeKey: 'note', title: 'Doc étranger SENTINELLE-DOC-ETRANGER', fields: { redacteur: 'Zoé' } })).id;
  await closeProject(app, m.closedId);
  await closeProject(app, m.archivedId);
  const a = await app.call('projects.get', { id: m.archivedId });
  await app.call('projects.archive', { id: m.archivedId, rev: a.project.rev });
});
afterEach(() => env.cleanup());

describe('B4 mode individuel — liste des sources', () => {
  it('liste les projets clôturé et archivé de même méthode, pas la cible, pas l’autre méthode', async () => {
    const r = await sources();
    expect(r.projects.map((p) => p.name).sort()).toEqual([SENTINELS.archivedName, SENTINELS.closedName].sort());
    const closed = r.projects.find((p) => p.id === m.closedId)!;
    expect(closed.documents).toEqual([expect.objectContaining({ id: closedDoc, title: SENTINELS.docTitle, ref: expect.any(String) })]);
    expect(r.more).toBe(0);
    expect(r.partial).toBe(false);
  });

  it('un document supprimé n’est pas listé, un projet sans document lisible non plus', async () => {
    const other = await app.call('projects.create', { name: 'Autre actif', methodKey: 'test.documents', fields: { objectif: 'O', responsable: 'R' } });
    const item = await app.call('items.create', { projectId: other.id, typeKey: 'note', title: 'À supprimer', fields: { auteur: 'A' } });
    expect((await sources()).projects.map((p) => p.id)).toContain(other.id);
    await app.call('items.delete', { id: item.id, rev: item.rev });
    const r = await sources();
    expect(r.projects.map((p) => p.id)).not.toContain(other.id);
    expect(r.projects.map((p) => p.id).sort()).toEqual([m.archivedId, m.closedId].sort());
  });

  it('la cible d’accès est le projet où l’on génère : le paramètre est strict', async () => {
    await expect(app.call('documents.reuseSources', { projectId: m.targetId, extra: 1 } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('documents.reuseSources', { projectId: '../x' } as never)).rejects.toBeTruthy();
  });
});

describe('B4 mode individuel — plan d’un autre projet', () => {
  it('mode other_project : champs seulement, aucun emplacement, une note d’ensemble, rien d’écrit', async () => {
    const before = footprint();
    const p = await plan(closedDoc);
    expect(p.mode).toBe('other_project');
    expect(p.fromDocumentId).toBe(closedDoc);
    expect(p.fromVersion).toBe(1);
    expect(p.slots).toEqual([]);
    expect(p.notes).toEqual([OTHER_PROJECT_NOTE]);
    expect(line(p.fields, 'auteur')).toMatchObject({ state: 'will', value: 'Alice', carriable: true });
    // Le nouveau document démarre à « bas » (valeur par défaut) : la valeur reprise diffère, elle est décochée par défaut.
    expect(line(p.fields, 'niveau')).toMatchObject({ state: 'differs', value: 'haut', defaultChecked: false });
    // Champ propre à la version récente : absent du document d'origine (ancienne version de la méthode).
    expect(line(p.fields, 'service')).toMatchObject({ state: 'missing', carriable: false });
    expect(line(p.fields, 'double')).toBeUndefined();
    expect(footprint()).toBe(before);
  });

  it('ne lit rien du fichier de l’autre document : plan identique si le fichier est altéré, absent, ou modifié', async () => {
    const reference = await plan(closedDoc);
    const open = await app.call('documents.pathToOpen', { documentId: closedDoc });
    editDocx(open.path, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Modifié hors application') : x));
    expect(await plan(closedDoc)).toEqual(reference);
    const s = app.requireSession();
    const row = s.db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', closedDoc)!;
    const versionFile = join(s.info.directory, row.relative_path);
    writeFileSync(versionFile, 'altéré');
    expect(await plan(closedDoc)).toEqual(reference);
    unlinkSync(versionFile);
    expect(await plan(closedDoc)).toEqual(reference);
    expect(JSON.stringify(reference.notes)).not.toMatch(/non enregistrée|aucune version/);
  });

  it('source sans version : même plan de champs, pas d’erreur', async () => {
    // Un projet clôturé n'est plus modifiable : la source sans version vient d'un projet actif de même méthode.
    const other = await app.call('projects.create', { name: 'Autre actif', methodKey: 'test.documents', fields: { objectif: 'O', responsable: 'R' } });
    const item = await app.call('items.create', { projectId: other.id, typeKey: 'note', title: 'Sans version', fields: { auteur: 'Eve' } });
    const p = await plan(item.id);
    expect(p).toMatchObject({ mode: 'other_project', fromVersion: null, fromVersionId: null, slots: [] });
    expect(line(p.fields, 'auteur')).toMatchObject({ state: 'will', value: 'Eve' });
  });

  it('refus clairs pour qui lit : document supprimé, autre méthode, régénération avec une source d’un autre projet', async () => {
    // Le document d'un projet archivé n'est pas supprimable : on supprime celui d'un projet actif.
    const other = await app.call('projects.create', { name: 'Autre actif', methodKey: 'test.documents', fields: { objectif: 'O', responsable: 'R' } });
    const item = await app.call('items.create', { projectId: other.id, typeKey: 'note', title: 'À supprimer', fields: { auteur: 'A' } });
    await app.call('items.delete', { id: item.id, rev: item.rev });
    expect(await outcome(plan(item.id))).toMatchObject({ ok: false, code: 'IMMUTABLE', message: 'Le document d’origine a été supprimé : restaurez-le pour reprendre ses valeurs.' });
    expect(await outcome(plan(foreignDoc))).toMatchObject({ ok: false, code: 'VALIDATION', message: 'Ce document appartient à un projet d’une autre méthode : la reprise entre méthodes différentes n’existe pas.' });
    expect(await outcome(plan(closedDoc, { documentId: closedDoc }))).toMatchObject({ ok: false, code: 'VALIDATION' });
    const gen = await app.call('documents.generate', { projectId: m.targetId, templateId: m.templateId, title: 'Nouveau', fields: { auteur: 'X' } });
    expect(await outcome(plan(closedDoc, { documentId: gen.document.item.id }))).toMatchObject({ ok: false, code: 'VALIDATION', message: 'Pour régénérer un document, la version à reprendre est celle de ce même document.' });
  });

  it('élément qui n’est pas un document : VALIDATION pour qui le lit', async () => {
    const task = await app.call('items.create', { projectId: m.targetId, typeKey: 'action', title: 'Une action', fields: {} });
    expect(await outcome(plan(task.id))).toMatchObject({ ok: false, code: 'VALIDATION', message: 'Cet élément n’est pas un document géré.' });
  });
});

describe('B4 mode équipe — comptes limités, aucune fuite', () => {
  const WS = { kind: 'workspace' } as const;
  const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
  const readType = (typeKey: string, projectId?: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey, ...(projectId ? { projectId } : {}) } });
  const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
  const base = (): AccessPermission[] => [cap('documents.reusePlan'), cap('documents.reuseSources'), cap('projects.get', { kind: 'project', projectId: m.targetId }), readType('note', m.targetId)];

  async function asAccount(name: string, perms: AccessPermission[], assignedTo: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) {
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: perms });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: assignedTo });
    await app.call('access.selectAccount', { accountId: acc.id });
  }
  const SENTINEL_RE = /SENTINELLE|Plan 2025|Archive 2024|DOC-\d|N-\d/;
  const leaks = (v: unknown) => SENTINEL_RE.test(JSON.stringify(v));

  it('compte qui ne lit rien de l’autre projet : liste vide, même refus qu’un identifiant inexistant ou d’une autre méthode', async () => {
    await app.call('access.enableTeam', { confirm: true });
    await asAccount('Sans lecture', base());
    const list = await sources();
    expect(list).toEqual({ projects: [], more: 0, partial: false });
    const hidden = await outcome(plan(closedDoc));
    const missing = await outcome(plan('identifiant-inexistant-0001'));
    const foreign = await outcome(plan(foreignDoc));
    const project = await outcome(plan(m.closedId));
    expect(hidden.ok).toBe(false);
    expect(hidden).toEqual(missing);
    expect(foreign).toEqual(missing);
    expect(project).toEqual(missing);
    expect((hidden as { message: string }).message).toBe('Document d’origine introuvable.');
    for (const x of [list, hidden, missing, foreign, project]) expect(leaks(x)).toBe(false);
  });

  it('compte qui lit un seul document d’un autre projet sans lire ce projet : liste vide, mais plan accordé par identifiant', async () => {
    await app.call('access.enableTeam', { confirm: true });
    await asAccount('Un document', [...base(), readObject(closedDoc)]);
    const list = await sources();
    expect(list.projects).toEqual([]);
    expect(leaks(list)).toBe(false);
    const p = await outcome(plan(closedDoc));
    expect(p).toMatchObject({ ok: true });
  });

  it('compte qui lit le projet d’origine mais un seul de ses documents : seul celui-là est rendu', async () => {
    await app.call('access.enableTeam', { confirm: true });
    await asAccount('Un projet', [...base(), cap('projects.get', { kind: 'project', projectId: m.closedId }), readObject(closedDoc)]);
    const list = await sources();
    expect(list.projects.map((p) => p.id)).toEqual([m.closedId]);
    expect(list.projects[0]!.documents.map((d) => d.id)).toEqual([closedDoc]);
    expect(await outcome(plan(archivedDoc))).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('`more` ne compte jamais un document illisible ; bornes basses : « et N autres » et liste partielle', async () => {
    const mk = async (name: string) => app.call('projects.create', { name, methodKey: 'test.documents', fields: { objectif: 'O', responsable: 'R' } });
    const p1 = await mk('Lu un');
    const p2 = await mk('Lu deux');
    const doc = (projectId: string, title: string) => app.call('items.create', { projectId, typeKey: 'note', title, fields: { auteur: 'A' } });
    const a1 = await doc(p1.id, 'A1');
    const a2 = await doc(p2.id, 'A2');
    const a3 = await doc(p2.id, 'A3');
    const hidden: string[] = [];
    for (let i = 0; i < 30; i++) hidden.push((await doc(p2.id, `Caché ${i} SENTINELLE-CACHE`)).id);
    await app.call('access.enableTeam', { confirm: true });
    const projectReads = [p1.id, p2.id].map((id) => cap('projects.get', { kind: 'project', projectId: id }));
    await asAccount('Lecteur partiel', [...base(), ...projectReads, readObject(a1.id), readObject(a2.id), readObject(a3.id)]);
    const normal = await sources();
    const entry = (r: Awaited<ReturnType<typeof sources>>, id: string) => r.projects.find((p) => p.id === id)!;
    expect(entry(normal, p2.id).documents.map((d) => d.title).sort()).toEqual(['A2', 'A3']);
    expect(entry(normal, p2.id).more).toBe(0);
    expect(normal.more).toBe(0);
    expect(JSON.stringify(normal)).not.toContain('SENTINELLE-CACHE');
    // Borne de documents par projet à 1 : « et 1 autre », jamais 31.
    const restore = { ...REUSE_SOURCE_LIMITS };
    try {
      Object.assign(REUSE_SOURCE_LIMITS, { documentsPerProject: 1 });
      const low = await sources();
      expect(entry(low, p2.id).documents).toHaveLength(1);
      expect(entry(low, p2.id).more).toBe(1);
      // Borne de projets à 1 : un projet de moins montré, compté une fois.
      Object.assign(REUSE_SOURCE_LIMITS, { documentsPerProject: 200, projects: 1 });
      const fewer = await sources();
      expect(fewer.projects).toHaveLength(1);
      expect(fewer.more).toBe(1);
      // Plafond de décisions : liste partielle, dite sans compte.
      Object.assign(REUSE_SOURCE_LIMITS, { projects: 50, decisions: 3 });
      const partial = await sources();
      expect(partial.partial).toBe(true);
      expect(JSON.stringify(partial)).not.toContain('SENTINELLE-CACHE');
    } finally {
      Object.assign(REUSE_SOURCE_LIMITS, restore);
    }
    // Sans document illisible dans le projet (0 caché) ou avec 30 : même `more` (voir plus haut, `normal`).
    expect(hidden).toHaveLength(30);
  }, 60_000);

  it('aucune fuite : liste, plan refusé et détails d’erreur sérialisés ne contiennent aucune sentinelle', async () => {
    await app.call('access.enableTeam', { confirm: true });
    await asAccount('Sans lecture', base());
    const results = [
      await outcome(sources()),
      await outcome(plan(closedDoc)),
      await outcome(plan(archivedDoc)),
      await outcome(plan(foreignDoc)),
      await outcome(plan(m.closedId)),
      await outcome(plan('../x')),
    ];
    for (const r of results) expect(leaks(r)).toBe(false);
  });

  it('un compte qui ne lit pas le projet où l’on génère n’a ni liste ni plan (cible d’accès)', async () => {
    await app.call('access.enableTeam', { confirm: true });
    const onClosed = { kind: 'project', projectId: m.closedId } as const;
    await asAccount('Lecteur de l’autre projet', [cap('documents.reusePlan', onClosed), cap('documents.reuseSources', onClosed), cap('projects.get', onClosed), readType('note', m.closedId)], onClosed);
    expect(await outcome(sources())).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(await outcome(plan(closedDoc))).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });
});
