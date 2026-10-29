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

/* ------------------------------------------------------------------ Étape 3 : générer avec reprise */

const carry = (fromDocumentId: string, fields: string[], extra: Record<string, unknown> = {}) => ({ fromDocumentId, fields, ...extra });
const generateFrom = (carryOver: unknown, fields: Record<string, unknown>, title = 'Plan de projet 2026') =>
  app.call('documents.generate', { projectId: m.targetId, templateId: m.templateId, title, fields, carryOver } as never);
const SOURCE_FIELDS = { auteur: 'Alice', resume: SENTINELS.resume, echeance: '2026-01-31' };
const eventsOf = async (entityId: string) => (await app.call('history.list', { entityId })).map((e) => ({ summary: String((e.data as { summary?: string }).summary ?? '') }));

/** Ce que le service ne doit pas toucher de l'autre projet : révisions, historique, versions, fichiers. */
function sourceSide(): string {
  const s = app.requireSession();
  return JSON.stringify({
    item: s.db.all('SELECT id, rev, updated_at FROM items WHERE project_id IN (?, ?)', m.closedId, m.archivedId),
    project: s.db.all('SELECT id, rev FROM projects WHERE id IN (?, ?)', m.closedId, m.archivedId),
    events: s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id IN (?, ?)', m.closedId, m.archivedId),
    versions: s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions WHERE project_id IN (?, ?)', m.closedId, m.archivedId),
  });
}

describe('B4 génération avec reprise (mode individuel)', () => {
  it('crée le nouveau document avec les champs repris ; l’autre projet n’est jamais écrit', async () => {
    const before = sourceSide();
    const g = await generateFrom(carry(closedDoc, ['auteur', 'resume', 'echeance']), SOURCE_FIELDS);
    const item = await app.call('items.get', { id: g.document.item.id });
    expect(item.projectId).toBe(m.targetId);
    expect(item.fields).toMatchObject({ auteur: 'Alice', resume: SENTINELS.resume, echeance: '2026-01-31' });
    expect(sourceSide()).toBe(before);
  });

  it('trace : genre, version, libellés cibles, identifiants lus par le serveur ; aucune référence, titre, nom ni valeur', async () => {
    const g = await generateFrom(carry(closedDoc, ['auteur', 'resume']), SOURCE_FIELDS);
    const sourceItem = await app.call('items.get', { id: closedDoc });
    expect(g.report.carryOver).toEqual({
      kind: 'other_project',
      fromVersion: 1,
      values: [{ key: 'auteur', label: 'Auteur', kind: 'field' }, { key: 'resume', label: 'Résumé', kind: 'field' }],
      source: { projectId: m.closedId, documentId: closedDoc },
    });
    expect(g.report.notices).toContain('2 valeurs reprises d’un document d’un autre projet de la même méthode (version 1) : Auteur, Résumé.');
    const summary = (await eventsOf(g.document.item.id)).map((e) => e.summary).join('\n');
    expect(summary).toContain(' — 2 valeurs reprises d’un document d’un autre projet de la même méthode (version 1)');
    const everything = JSON.stringify([g.report, summary]);
    for (const leak of [sourceItem.ref + ' ', `"${sourceItem.ref}"`, SENTINELS.docTitle, SENTINELS.closedName, SENTINELS.resume]) expect(everything, leak).not.toContain(leak);
  });

  it('contrat vérifié par le serveur : clé non carriable, valeur forgée ou obligatoire manquant → refus, rien d’écrit', async () => {
    const before = footprint();
    for (const keys of [['service'], ['inconnue'], ['auteur', 'auteur']]) {
      expect(await outcome(generateFrom(carry(closedDoc, keys), { auteur: 'Alice' })), keys.join()).toMatchObject({ ok: false, code: 'VALIDATION' });
    }
    // Valeur déclarée reprise qui diffère de celle de la source.
    expect(await outcome(generateFrom(carry(closedDoc, ['auteur']), { auteur: 'Texte forgé' }))).toMatchObject({ ok: false, code: 'VALIDATION' });
    // Emplacements : jamais pour un autre projet.
    expect(await outcome(generateFrom(carry(closedDoc, ['auteur'], { slots: ['objectif'], fromVersionId: (await plan(closedDoc)).fromVersionId }), { auteur: 'Alice' }))).toMatchObject({ ok: false, code: 'VALIDATION' });
    // Champ obligatoire absent et non repris : refus par la création de l'élément.
    expect(await outcome(generateFrom(carry(closedDoc, ['resume']), { resume: SENTINELS.resume }))).toMatchObject({ ok: false });
    expect(footprint()).toBe(before);
  });

  it('une valeur modifiée par la personne et non déclarée passe comme une saisie et n’entre pas dans la trace', async () => {
    const g = await generateFrom(carry(closedDoc, ['auteur']), { auteur: 'Alice', resume: 'Saisie libre' });
    const item = await app.call('items.get', { id: g.document.item.id });
    expect(item.fields.resume).toBe('Saisie libre');
    expect(g.report.carryOver?.values).toEqual([{ key: 'auteur', label: 'Auteur', kind: 'field' }]);
  });

  it('source forgée à l’origine : inconnue, forme hostile, autre méthode, projet → refus, aucune écriture', async () => {
    const before = footprint();
    const refusals = [];
    for (const id of ['identifiant-inexistant-0001', '../../etc/passwd', m.closedId, 'x'.repeat(65)]) {
      refusals.push(await outcome(generateFrom(carry(id, ['auteur']), { auteur: 'Alice' })));
    }
    for (const r of refusals) expect(r.ok).toBe(false);
    expect(refusals[0]).toMatchObject({ code: 'NOT_FOUND', message: 'Document d’origine introuvable.' });
    expect(refusals[2]).toEqual(refusals[0]);
    expect(await outcome(generateFrom(carry(foreignDoc, ['redacteur']), { auteur: 'A' }))).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(footprint()).toBe(before);
  });

  it('sans reprise : aucun `carryOver` dans le compte rendu, aucune phrase de reprise (caractérisation)', async () => {
    const g = await app.call('documents.generate', { projectId: m.targetId, templateId: m.templateId, title: 'Sans reprise', fields: { auteur: 'Z' } });
    expect(g.report.carryOver).toBeUndefined();
    expect((await eventsOf(g.document.item.id)).map((e) => e.summary).join()).not.toContain('reprise');
  });
});

describe('B4 génération avec reprise (mode équipe)', () => {
  const WS = { kind: 'workspace' } as const;
  const onTarget = () => ({ kind: 'project', projectId: m.targetId }) as const;
  const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
  const nature = (n: 'read' | 'write', scope: AccessPermission['scope']): AccessPermission => ({ grant: { kind: 'nature', nature: n }, scope });
  /** Compte qui lit et écrit le projet cible (génère) et ne lit rien des autres projets. */
  const generator = (): AccessPermission[] => [
    cap('documents.generate', onTarget()),
    cap('documents.reusePlan', onTarget()),
    cap('projects.get', onTarget()),
    nature('read', onTarget()),
    nature('write', onTarget()),
  ];
  async function asAccount(name: string, perms: AccessPermission[]) {
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: perms });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc.id;
  }
  const SENTINEL_RE = /SENTINELLE|Plan 2025|Archive 2024/;

  it('opération forgée à l’origine : un compte qui ne lit pas l’autre projet ne peut pas s’en déclarer le repreneur ; refus uniforme, état identique', async () => {
    await app.call('access.enableTeam', { confirm: true });
    await asAccount('Générateur', generator());
    const before = footprint();
    const attempts = [closedDoc, archivedDoc, 'identifiant-inexistant-0001', '../../x', foreignDoc, m.closedId];
    const results: Outcome[] = [];
    for (const id of attempts) results.push(await outcome(generateFrom(carry(id, ['auteur']), { auteur: 'Alice' })));
    for (const r of results) expect(r).toEqual(results[2]);
    expect(results[2]).toMatchObject({ ok: false, code: 'NOT_FOUND', message: 'Document d’origine introuvable.' });
    expect(SENTINEL_RE.test(JSON.stringify(results))).toBe(false);
    expect(footprint()).toBe(before);
  });

  it('un compte qui lit le document d’origine peut reprendre ses valeurs (par identifiant), sans lire le projet', async () => {
    await app.call('access.enableTeam', { confirm: true });
    await asAccount('Lecteur du document', [...generator(), nature('read', { kind: 'object', objectId: closedDoc })]);
    const g = await generateFrom(carry(closedDoc, ['auteur']), { auteur: 'Alice' });
    expect(g.report.carryOver).toMatchObject({ kind: 'other_project', source: { documentId: closedDoc } });
  });

  it('phrase de reprise : invisible à qui ne lit pas le nouveau document, sans nom ni référence pour qui le lit', async () => {
    const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    await asAccount('Lecteur du document', [...generator(), nature('read', { kind: 'object', objectId: closedDoc })]);
    const g = await generateFrom(carry(closedDoc, ['auteur']), { auteur: 'Alice' });
    const newId = g.document.item.id;
    const summaries = (await eventsOf(newId)).map((e) => e.summary).join('\n');
    expect(summaries).toContain('un document d’un autre projet de la même méthode');
    expect(SENTINEL_RE.test(JSON.stringify([g.report, summaries, await app.call('documents.get', { documentId: newId })]))).toBe(false);
    // Un compte qui ne lit pas le nouveau document ne voit pas la phrase.
    await app.call('access.selectAccount', { accountId: ownerId });
    await asAccount('Sans lecture du document', [cap('projects.get', onTarget()), cap('documents.reusePlan', onTarget()), nature('read', { kind: 'type', typeKey: 'action', projectId: m.targetId })]);
    const hist = JSON.stringify(await app.call('history.list', { projectId: m.targetId, limit: 1000 }).catch((e: { code: string }) => e.code));
    expect(hist).not.toContain('autre projet de la même méthode');
    expect(hist).not.toContain(newId);
    const portfolio = JSON.stringify(await app.call('portfolio.overview', { today: '2026-10-29' }).catch((e: { code: string }) => e.code));
    expect(portfolio).not.toContain('autre projet de la même méthode');
    const detail = await outcome(app.call('documents.get', { documentId: newId }));
    expect(detail.ok).toBe(false);
    expect(SENTINEL_RE.test(JSON.stringify(detail))).toBe(false);
  });
});
