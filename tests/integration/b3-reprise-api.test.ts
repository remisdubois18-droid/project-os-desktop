/**
 * B3 : reprise des valeurs d'un document à un autre, via l'API réelle (SQLite temporaire).
 * Étape 2 : `documents.reusePlan` (lecture, droits, aucune écriture). Étape 3 : `documents.generate` avec `carryOver`.
 * UC-25 (génération), UC-27 (aucune version remplacée), UC-28 (écarts et provenance).
 */
import { chmodSync, existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { DocumentService } from '../../src/backend/modules/documents/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { montage, type Montage } from '../fixtures/reprise/montage';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let m: Montage;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  m = await montage(app, env.root);
});
afterEach(() => {
  vi.restoreAllMocks();
  env.cleanup();
});

/** Nouveau document généré depuis le modèle principal, avec ses champs. */
async function generated(title: string, fields: Record<string, string | number> = { auteur: 'Alice' }, templateId = m.templateId) {
  return app.call('documents.generate', { projectId: m.projectId, templateId, title, fields });
}

/** Modifie la copie de travail (valeur saisie dans le document) puis l'enregistre comme version suivante. */
async function typedIn(documentId: string, edits: Record<string, string>, sync = true) {
  const open = await app.call('documents.pathToOpen', { documentId });
  editDocx(open.path, (x, name) => (name === 'word/document.xml' ? Object.entries(edits).reduce((acc, [tag, text]) => setControlText(acc, `pos:${tag}`, text), x) : x));
  if (sync) await app.call('documents.syncExternal', { documentId });
}

const plan = (documentId: string, extra: Record<string, unknown> = {}) =>
  app.call('documents.reusePlan', { projectId: m.projectId, templateId: m.templateId, documentId, fromDocumentId: documentId, ...extra } as never);
const planNew = (fromDocumentId: string, extra: Record<string, unknown> = {}) =>
  app.call('documents.reusePlan', { projectId: m.projectId, templateId: m.secondTemplateId, fromDocumentId, ...extra } as never);
const line = <T extends { key: string }>(lines: T[], key: string) => lines.find((l) => l.key === key)!;

type Outcome = { ok: true } | { ok: false; code: string; message: string; details: unknown };
const outcome = (p: Promise<unknown>): Promise<Outcome> =>
  p.then(
    () => ({ ok: true as const }),
    (e: { code: string; message: string; details?: unknown }) => ({ ok: false as const, code: e.code, message: e.message, details: e.details ?? null }),
  );

/** Tout ce qu'un plan ne doit pas écrire : lignes, fichiers, événements, opérations journalisées. */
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
    projectRev: s.db.get<{ rev: number }>('SELECT rev FROM projects')!.rev,
    files: files('files'),
  });
}

describe('plan de reprise — cas 1 : version précédente du même document', () => {
  it('lit les valeurs saisies dans le fichier de la dernière version, par un seul passage de `divergenceReport`', async () => {
    const doc = await generated('Note 1');
    await typedIn(doc.document.item.id, { objectif: 'Objectif saisi dans Word' });
    const spy = vi.spyOn(DocumentService.prototype as unknown as { divergenceReport: () => unknown }, 'divergenceReport');
    const r = await plan(doc.document.item.id);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ mode: 'previous', fromRef: 'N-1', fromVersion: 2, fields: [] });
    const objectif = line(r.slots, 'objectif');
    expect(objectif).toMatchObject({ kind: 'slot', state: 'will', value: 'Objectif saisi dans Word', dataValue: 'Moderniser l’intranet', carriable: true, defaultChecked: true });
    // Valeur du fichier identique à la donnée : déjà identique ; emplacement lié à un champ du document, jamais repris.
    expect(line(r.slots, 'responsable')).toMatchObject({ state: 'same', carriable: false });
    expect(r.slots.find((l) => l.reason.includes('Reporter dans la donnée'))).toBeUndefined();
    expect(r.notes).toEqual([]);
  });

  it('un emplacement lié à un champ du document, modifié dans Word : ligne « ne peut pas être repris »', async () => {
    const doc = await generated('Note 1');
    await typedIn(doc.document.item.id, { redacteur: 'Saisi dans Word' });
    const r = await plan(doc.document.item.id);
    const l = r.slots.find((x) => x.reason.includes('champ de ce document'))!;
    expect(l).toMatchObject({ state: 'cannot', carriable: false });
    expect(l.reason).toContain('Reporter dans la donnée');
  });

  it('donnée modifiée depuis : « diffère » (décochée) ; liste modifiée : une ligne « ne peut pas être reprise »', async () => {
    const doc = await generated('Note 1');
    await typedIn(doc.document.item.id, { objectif: 'Saisi' });
    await app.call('projects.update', { id: m.projectId, rev: (await app.call('projects.get', { id: m.projectId })).project.rev, fields: { objectif: 'Donnée changée' } });
    await app.call('items.create', { projectId: m.projectId, typeKey: 'action', title: 'Nouvelle action' });
    const r = await plan(doc.document.item.id);
    expect(line(r.slots, 'objectif')).toMatchObject({ state: 'differs', defaultChecked: false, carriable: true, value: 'Saisi', dataValue: 'Donnée changée' });
    const lists = r.slots.filter((l) => l.kind === 'list');
    expect(lists).toHaveLength(1);
    expect(lists[0]).toMatchObject({ state: 'cannot', label: 'Actions' });
  });
});

describe('plan de reprise — cas 2 : autre document du même projet', () => {
  it('apparie par donnée et par clé de champ, modèle cible différent du modèle source', async () => {
    const src = await generated('Source', { auteur: 'Alice', redacteur: 'Rémi', resume: 'Résumé source', echeance: '2026-12-01', niveau: 'haut', taille: 4 });
    await typedIn(src.document.item.id, { objectif: 'But saisi dans la source' });
    const r = await planNew(src.document.item.id);
    expect(r).toMatchObject({ mode: 'project', fromRef: 'N-1', fromVersion: 2 });
    // Champs : même clé, même type.
    expect(line(r.fields, 'auteur')).toMatchObject({ state: 'will', value: 'Alice', carriable: true, defaultChecked: true });
    expect(line(r.fields, 'resume')).toMatchObject({ state: 'will', value: 'Résumé source' });
    expect(line(r.fields, 'echeance')).toMatchObject({ state: 'will', value: '2026-12-01' });
    // Valeur par défaut différente : « diffère », décochée.
    expect(line(r.fields, 'niveau')).toMatchObject({ state: 'differs', value: 'haut', shown: 'Haut', defaultChecked: false });
    // Champ calculé : jamais repris ; champ « référence » : jamais repris (voie ii).
    expect(line(r.fields, 'double')).toMatchObject({ state: 'cannot', carriable: false });
    expect(line(r.fields, 'lie')).toMatchObject({ state: 'missing' });
    // Emplacements : appariement par source de donnée (`but2` du modèle cible ↔ `objectif` de la source).
    expect(line(r.slots, 'but2')).toMatchObject({ state: 'will', value: 'But saisi dans la source', dataValue: 'Moderniser l’intranet' });
    expect(line(r.slots, 'chef2')).toMatchObject({ state: 'same' });
  });

  it('un champ absent du document d’origine n’est jamais inventé', async () => {
    const src = await generated('Source', { auteur: 'Alice' });
    const r = await planNew(src.document.item.id);
    expect(line(r.fields, 'resume')).toMatchObject({ state: 'missing', value: null, carriable: false });
    expect(line(r.fields, 'resume').reason).toContain('vide');
  });
});

describe('plan de reprise — version source sans valeurs relisibles', () => {
  it('fichier importé comme premier et seul document : emplacements non disponibles dits, champs repris quand même', async () => {
    const src = join(env.root, 'existant.docx');
    writeDocx(src, '<w:p><w:r><w:t>Compte rendu existant</w:t></w:r></w:p>', 'x');
    const d = await app.call('documents.importFile', { projectId: m.projectId, typeKey: 'note', sourcePath: src, title: 'Existant', fields: { auteur: 'Bob', resume: 'R' } });
    const r = await planNew(d.item.id);
    expect(r.slots.filter((l) => l.kind === 'slot')).toHaveLength(0);
    expect(r.notes.join(' ')).toContain('importé');
    expect(line(r.fields, 'auteur')).toMatchObject({ state: 'will', value: 'Bob' });
  });

  it('généré (v1) puis version importée sans balises (v2) : non disponibles, pas « manque » pour chaque emplacement', async () => {
    const doc = await generated('Note 1');
    const id = doc.document.item.id;
    const bare = join(env.root, 'sans-balises.docx');
    writeDocx(bare, '<w:p><w:r><w:t>Texte libre</w:t></w:r></w:p>', 'x');
    await app.call('documents.importVersion', { documentId: id, sourcePath: bare });
    // Les écarts lus tels quels diraient « retiré du document » partout (piège de la version importée) :
    const raw = await app.call('documents.divergences', { documentId: id });
    expect(raw.divergences.some((d) => d.kind === 'removed_from_document')).toBe(true);
    const r = await plan(id);
    expect(r.fromVersion).toBe(2);
    expect(r.slots.filter((l) => l.state === 'missing')).toHaveLength(0);
    expect(r.slots.filter((l) => l.kind === 'slot')).toHaveLength(0);
    expect(r.notes.join(' ')).toContain('importé');
    // Même chose pour une version `external` relevée d'une copie issue de la version importée.
    const open = await app.call('documents.pathToOpen', { documentId: id });
    editDocx(open.path, (x, name) => (name === 'word/document.xml' ? x.replace('Texte libre', 'Texte libre modifié') : x));
    await app.call('documents.syncExternal', { documentId: id });
    const r3 = await plan(id);
    expect(r3.fromVersion).toBe(3);
    expect(r3.slots.filter((l) => l.kind === 'slot')).toHaveLength(0);
    expect(r3.notes.join(' ')).toContain('importé');
  });

  it('fichier de version altéré, puis absent : aucune valeur du fichier, phrase dite, champs repris', async () => {
    const doc = await generated('Note 1', { auteur: 'Alice', resume: 'R' });
    const id = doc.document.item.id;
    await typedIn(id, { objectif: 'Saisi' });
    const v2 = (await app.call('documents.get', { documentId: id })).versions[1]!;
    chmodSync(v2.absolutePath, 0o644);
    writeFileSync(v2.absolutePath, 'altéré');
    const altered = await planNew(id);
    expect(altered.slots.filter((l) => l.kind === 'slot')).toHaveLength(0);
    expect(altered.notes.join(' ')).toContain('altéré');
    expect(line(altered.fields, 'auteur')).toMatchObject({ state: 'will', value: 'Alice' });
    unlinkSync(v2.absolutePath);
    const absent = await planNew(id);
    expect(absent.slots.filter((l) => l.kind === 'slot')).toHaveLength(0);
    expect(absent.notes.join(' ')).toContain('introuvable');
    expect(line(absent.fields, 'resume')).toMatchObject({ state: 'will' });
  });
});

describe('plan de reprise — copie de travail non enregistrée', () => {
  it('cas 1 : plan refusé avec la phrase du bouton « Enregistrer comme version N »', async () => {
    const doc = await generated('Note 1');
    await typedIn(doc.document.item.id, { objectif: 'Pas encore enregistré' }, false);
    await expect(plan(doc.document.item.id)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Enregistrer comme version 2') });
  });

  it('cas 2 : ligne d’ensemble, plan calculé sur la dernière version enregistrée', async () => {
    const src = await generated('Source', { auteur: 'Alice' });
    await typedIn(src.document.item.id, { objectif: 'Non enregistré' }, false);
    const r = await planNew(src.document.item.id);
    expect(r.notes.join(' ')).toContain('Modification non enregistrée du document d’origine');
    expect(line(r.fields, 'auteur')).toMatchObject({ state: 'will' });
    expect(line(r.slots, 'but2')).toMatchObject({ state: 'same' });
  });
});

describe('plan de reprise — document d’origine archivé ou supprimé', () => {
  it('archivé : source valide ; supprimé (corbeille) : refusé avec une phrase claire, rien n’est lu', async () => {
    const src = await generated('Source', { auteur: 'Alice' });
    await app.call('documents.setArchived', { documentId: src.document.item.id, archived: true });
    expect((await planNew(src.document.item.id)).fromRef).toBe('N-1');
    await app.call('documents.setArchived', { documentId: src.document.item.id, archived: false });
    const item = await app.call('items.get', { id: src.document.item.id });
    await app.call('items.delete', { id: item.id, rev: item.rev });
    await expect(planNew(src.document.item.id)).rejects.toMatchObject({ message: expect.stringContaining('supprimé') });
  });
});

describe('plan de reprise — le plan n’écrit rien', () => {
  it('aucune ligne, aucun fichier, aucun événement, aucune opération journalisée, données du projet intactes', async () => {
    const doc = await generated('Note 1');
    await typedIn(doc.document.item.id, { objectif: 'Saisi' });
    const before = footprint();
    await plan(doc.document.item.id);
    await planNew(doc.document.item.id);
    expect(footprint()).toBe(before);
    expect((await app.call('projects.get', { id: m.projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
  });
});

describe('plan de reprise — champ « référence » (voie ii) : aucun oracle', () => {
  it('élément vivant, supprimé ou inconnu : la même ligne, sans titre ni référence', async () => {
    const d1 = await app.call('items.create', { projectId: m.projectId, typeKey: 'decision', title: 'Décision SECRET-VIVANTE' });
    const d2 = await app.call('items.create', { projectId: m.projectId, typeKey: 'decision', title: 'Décision SECRET-SUPPRIMEE' });
    const a = await generated('A', { auteur: 'Alice', lie: d1.id });
    const b = await generated('B', { auteur: 'Alice', lie: d2.id });
    const c = await generated('C', { auteur: 'Alice' });
    await app.call('items.delete', { id: d2.id, rev: d2.rev });
    app.requireSession().db.run("UPDATE items SET fields = json_set(fields, '$.lie', 'identifiant-inconnu-0000') WHERE id = ?", c.document.item.id);
    const lines = await Promise.all([a, b, c].map(async (x) => line((await planNew(x.document.item.id)).fields, 'lie')));
    expect(lines[1]).toEqual(lines[0]);
    expect(lines[2]).toEqual(lines[0]);
    expect(lines[0]).toMatchObject({ state: 'cannot', carriable: false });
    expect(JSON.stringify(lines)).not.toMatch(/SECRET|identifiant-inconnu|D-\d/);
  });
});

describe('plan de reprise — droits (mode équipe)', () => {
  const WS = { kind: 'workspace' } as const;
  const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
  const readType = (typeKey: string, rule?: AccessPermission['rule']): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey }, ...(rule ? { rule } : {}) });
  const mine = { op: 'eq', field: 'responsable', value: '@moi' } as unknown as NonNullable<AccessPermission['rule']>;

  async function asAccount(name: string, perms: AccessPermission[]) {
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: perms });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
  }

  it('compte sans lecture du document d’origine : refus identique à celui d’un document inexistant', async () => {
    const src = await generated('Source', { auteur: 'Alice' });
    await app.call('access.enableTeam', { confirm: true });
    await asAccount('Sans lecture', [cap('documents.reusePlan'), cap('projects.get'), readType('action')]);
    const hidden = await outcome(planNew(src.document.item.id));
    const missing = await outcome(planNew('identifiant-inexistant-0001'));
    expect(hidden.ok).toBe(false);
    expect(hidden).toEqual(missing);
    expect(JSON.stringify(hidden)).not.toMatch(/Source|N-1/);
  });

  it('compte qui ne lit pas tout ce que lit le modèle cible : même refus que `documents.generate`, aucune valeur montrée', async () => {
    const src = await generated('Source', { auteur: 'Alice' });
    await app.call('items.create', { projectId: m.projectId, typeKey: 'action', title: 'Action de Rul', fields: { responsable: 'Rul' } });
    await app.call('items.create', { projectId: m.projectId, typeKey: 'action', title: 'Action SECRET', fields: { responsable: 'Autre' } });
    await app.call('access.enableTeam', { confirm: true });
    // Le second modèle ne lit pas d'actions : il faut un modèle qui en lit une liste → modèle principal.
    await asAccount('Lecteur partiel', [cap('documents.reusePlan'), cap('projects.get'), readType('note'), readType('action', mine)]);
    const r = await outcome(app.call('documents.reusePlan', { projectId: m.projectId, templateId: m.templateId, fromDocumentId: src.document.item.id } as never));
    expect(r).toMatchObject({ ok: false, code: 'FORBIDDEN', details: { reason: 'generation_unread' } });
    expect(JSON.stringify(r)).not.toContain('SECRET');
  });

  it('cible d’accès : décidée sur le projet où l’on génère, jamais sur celui du document d’origine', async () => {
    const src = await generated('Source', { auteur: 'Alice' });
    const other = await app.call('projects.create', { name: 'Autre', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'O' } });
    await app.call('access.enableTeam', { confirm: true });
    const acc = await app.call('access.createAccount', { name: 'Lecteur de l’autre projet' });
    const role = await app.call('access.createRole', { name: 'Rôle autre', permissions: [cap('documents.reusePlan'), cap('projects.get'), readType('note')] });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: other.id } });
    await app.call('access.selectAccount', { accountId: acc.id });
    // Droits seulement sur « Autre » : générer dans le projet d'origine est décidé sur ce projet, donc refusé…
    const refused = await outcome(app.call('documents.reusePlan', { projectId: m.projectId, templateId: m.secondTemplateId, fromDocumentId: src.document.item.id } as never));
    expect(refused).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });
});
