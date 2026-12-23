/**
 * B4 : générer un document en reprenant les valeurs d'un document d'un AUTRE projet de la même méthode, via l'API réelle
 * (SQLite temporaire). Étape 2 : `documents.reuseSources` et `documents.reusePlan` (lecture, aucune écriture, aucune
 * lecture du fichier de l'autre document). UC-25 (cas 3), UC-27 et UC-28 (non-régressions).
 */
import { chmodSync, existsSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { OTHER_PROJECT_NOTE } from '../../src/core/documents/reuse';
import { editDocx, setControlText } from '../fixtures/documents/docx-builder';
import { b4Montage, closeProject, SENTINELS, type B4Montage } from '../fixtures/b4-reprise/montage';
import { testEnv, type TestEnv } from '../helpers/backend';
import { versionSurDisque } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let m: B4Montage;
/** Documents d'origine. */
let closedDoc: string;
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

/** Tout ce qu'un plan ne doit pas écrire : lignes, fichiers, événements, révisions des projets. */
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
  await gen(m.archivedId, 'Archive doc', { auteur: 'Bob' });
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
    const versionFile = versionSurDisque(app, row.relative_path);
    chmodSync(versionFile, 0o644);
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
