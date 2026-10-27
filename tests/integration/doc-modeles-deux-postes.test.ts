/**
 * DOC-2 étape B — les modèles de document voyagent entre les postes (UC-23, UC-24, UC-27, UC-42). Postes simulés : un point
 * réel (`PointAuthority` + serveur HTTP en boucle locale), un poste A inscrit, un poste B joint, un poste de Lou (autre compte).
 *
 * - modèle importé sur A, présent sur B à l'octet ; **document généré sur B** à partir de lui (le cas métier) ;
 * - version de modèle publiée sur A, reçue sur B ; publication tardive refusée proprement ;
 * - poste hors ligne : publier et enregistrer une nouvelle version refusés avec message, créer permis (D-SD-15 B) ;
 * - compte en lecture : ne reçoit aucune écriture, reçoit les modèles ; droit retiré entre le geste et l'envoi ;
 * - rejeu double ; `packs.resolveTemplates` sur B résout le modèle reçu ; espace individuel : rien ne change ;
 * - poste ancien : message dit, sans arrêt ; rien d'un chemin ni d'un octet dans les opérations.
 * Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin';
import { noteBody, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { testEnv } from '../helpers/backend';
import { app, BOOT, banc, bytesOf, dirOf, identical, montage, nettoyer, rows, settle, sha, sync } from './doc-versions-montage';

afterEach(nettoyer);

interface TRow { id: string; template_id: string; version: number; status: string; relative_path: string; sha256: string; size: number; created_by: string; created_at: string; published_by: string | null; published_at: string | null }
const versionsOfTemplate = (x: BackendApp, templateId: string) =>
  rows<TRow>(x, 'SELECT id, template_id, version, status, relative_path, sha256, size, created_by, created_at, published_by, published_at FROM document_template_versions WHERE template_id = ? ORDER BY version', templateId);
const opsOf = (x: BackendApp) => rows<{ id: string; method: string; params: string | null; state: string; reason: string | null }>(x, 'SELECT id, method, params, state, reason FROM sync_ops ORDER BY rowid');
const documentsOps = (x: BackendApp) => opsOf(x).filter((o) => o.method.startsWith('documents.'));

function sourceMethod(): MethodDefinition {
  return {
    ...structuredClone(blankMethod),
    key: 'user.source',
    version: '1.0.0',
    name: 'Méthode source',
    views: [],
    phases: [],
    objectTypes: [{ key: 'tache', label: 'Tâche', pluralLabel: 'Tâches', refPrefix: 'T', traits: ['action'], workflow: 'suivi', fields: [{ key: 'responsable', label: 'Responsable', type: 'person' }], form: { sections: [{ key: 'pilotage', label: 'Pilotage', fields: ['responsable'] }] } }],
    workflows: [{ key: 'suivi', label: 'Suivi', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'fait', label: 'Fait', category: 'done' }], transitions: [{ from: ['a_faire'], to: 'fait' }] }],
  };
}

/** Modèle importé sur `a` (nouveau, après l'inscription), correspondances posées, version 1 publiée. */
async function importAndPublish(a: BackendApp, name = 'Compte rendu') {
  const docx = writeDocx(join(banc.env.root, `${name}.docx`));
  const t = await a.call('documents.importTemplate', { sourcePath: docx, name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return { templateId: t.id, versionId: t.versions[0]!.id, source: docx };
}

/** Autre fichier du même modèle : mêmes emplacements, octets différents (entrée de zip en plus). */
const secondFile = (name: string) => writeDocx(join(banc.env.root, name), noteBody(), 'Référence {{reference}}', [{ name: 'customXml/item9.xml', text: '<x>deuxième version</x>' }]);

describe('DOC-2 B — un modèle importé sur A est sur B, à l’octet près', () => {
  it('importTemplate sur A : le journal porte le résultat (recordTemplate), B reçoit la ligne et le fichier, trois espaces identiques, ni chemin ni octet dans l’opération', async () => {
    const { a, b, p } = await montage();
    const docx = writeDocx(join(banc.env.root, 'Compte rendu.docx'));
    const t = await a.call('documents.importTemplate', { sourcePath: docx, name: 'Compte rendu', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(documentsOps(a).map((o) => ({ method: o.method, state: o.state }))).toEqual([{ method: 'documents.recordTemplate', state: 'pending' }]);
    await settle(a, b);
    const mine = versionsOfTemplate(a, t.id);
    expect(mine).toHaveLength(1);
    expect(versionsOfTemplate(b, t.id)).toEqual(mine);
    expect(versionsOfTemplate(p, t.id)).toEqual(mine);
    // Le fichier de B est celui de A, octet pour octet (et non celui du fichier source : métadonnées retirées par défaut).
    expect(bytesOf(b, mine[0]!.relative_path).equals(bytesOf(a, mine[0]!.relative_path))).toBe(true);
    expect(sha(bytesOf(b, mine[0]!.relative_path))).toBe(mine[0]!.sha256);
    identical(p, a, b);
    // Aucun chemin du poste ni aucun octet dans l'opération envoyée.
    const sent = documentsOps(a)[0]!;
    expect(sent.params).not.toContain(banc.env.root);
    expect(sent.params).not.toContain('sourcePath');
    expect(JSON.parse(sent.params!)).toMatchObject({ templateId: t.id, name: 'Compte rendu', origin: 'imported', scope: 'private', version: { versionId: mine[0]!.id, number: 1 } });
    // Le modèle arrive aussi dans la liste de B (nom, association, état brouillon).
    const seen = (await b.call('documents.listTemplates', {})).find((x) => x.id === t.id)!;
    expect(seen).toMatchObject({ name: 'Compte rendu', methodKey: NOTE_METHOD_KEY, typeKey: 'note', publishedVersion: null, draftVersion: 1 });
  }, 90_000);

  it('addFromLibrary et copyTemplate se journalisent aussi sous recordTemplate ; la copie voyage', async () => {
    const { a, b, p, templateId } = await montage();
    const lib = (await a.call('documents.library'))[0]!;
    const fromLib = await a.call('documents.addFromLibrary', { libraryKey: lib.key });
    const copy = await a.call('documents.copyTemplate', { templateId, name: 'Copie de la note' });
    expect(documentsOps(a).map((o) => o.method)).toEqual(['documents.recordTemplate', 'documents.recordTemplate']);
    await settle(a, b);
    for (const id of [fromLib.id, copy.id]) {
      expect(versionsOfTemplate(b, id)).toEqual(versionsOfTemplate(a, id));
      const row = versionsOfTemplate(b, id)[0]!;
      expect(bytesOf(b, row.relative_path).equals(bytesOf(a, row.relative_path))).toBe(true);
    }
    expect((await b.call('documents.getTemplate', { templateId: fromLib.id })).origin).toBe('library');
    expect((await b.call('documents.getTemplate', { templateId: copy.id })).origin).toBe('copy');
    identical(p, a, b);
  }, 90_000);

  it('le cas métier : modèle importé sur A, document généré sur B à partir de lui', async () => {
    const { a, b, p, projectId } = await montage();
    const { templateId } = await importAndPublish(a);
    await settle(a, b);
    // B a le modèle publié, avec ses correspondances et son fichier.
    const onB = await b.call('documents.getTemplate', { templateId });
    expect(onB.publishedVersion).toBe(1);
    expect(onB.versions[0]!.bindings).toHaveLength(NOTE_BINDINGS.length);
    const generated = await b.call('documents.generate', { projectId, templateId, title: 'Note de B' });
    expect(generated.document.currentVersion).toBe(1);
    expect(generated.document.templateName).toBe('Compte rendu');
    await settle(a, b);
    // Le document généré sur B est chez A et au point, même fichier à l'octet près.
    const docId = generated.document.item.id;
    const vb = rows<{ relative_path: string; sha256: string; template_version_id: string }>(b, 'SELECT relative_path, sha256, template_version_id FROM document_versions WHERE document_id = ?', docId);
    const va = rows<{ relative_path: string; sha256: string }>(a, 'SELECT relative_path, sha256 FROM document_versions WHERE document_id = ?', docId);
    expect(va).toHaveLength(1);
    expect(va[0]!.sha256).toBe(vb[0]!.sha256);
    expect(bytesOf(a, va[0]!.relative_path).equals(bytesOf(b, vb[0]!.relative_path))).toBe(true);
    expect(vb[0]!.template_version_id).toBe(onB.versions[0]!.id);
    identical(p, a, b);
  }, 120_000);
});

describe('DOC-2 B — versions de modèle', () => {
  it('une version publiée sur A est reçue sur B (brouillon puis publiée), fichiers identiques', async () => {
    const { a, b, p } = await montage();
    const { templateId } = await importAndPublish(a);
    await settle(a, b);
    const v2 = await a.call('documents.importTemplateVersion', { templateId, sourcePath: secondFile('Compte rendu v2.docx'), note: 'Deuxième version' });
    expect(documentsOps(a).map((o) => o.method)).toContain('documents.recordTemplateVersion');
    await settle(a, b);
    expect(versionsOfTemplate(b, templateId).map((v) => `${v.version}:${v.status}`)).toEqual(['1:published', '2:draft']);
    const draft = v2.versions.find((v) => v.version === 2)!;
    await a.call('documents.publishTemplateVersion', { versionId: draft.id });
    await settle(a, b);
    expect(versionsOfTemplate(b, templateId)).toEqual(versionsOfTemplate(a, templateId));
    expect(versionsOfTemplate(b, templateId).map((v) => `${v.version}:${v.status}`)).toEqual(['1:published', '2:published']);
    const row = versionsOfTemplate(b, templateId)[1]!;
    expect(bytesOf(b, row.relative_path).equals(bytesOf(a, row.relative_path))).toBe(true);
    // La version 2 se lit sur B, publiée par le même auteur (l'opération, pas le poste).
    expect((await b.call('documents.getTemplate', { templateId })).publishedVersion).toBe(2);
    identical(p, a, b);
  }, 120_000);

  it('les gestes sans octets (associer, dissocier, renommer, correspondances, abandon d’un brouillon) sont repris tels quels', async () => {
    const { a, b, p } = await montage();
    const docx = writeDocx(join(banc.env.root, 'Libre.docx'));
    const t = await a.call('documents.importTemplate', { sourcePath: docx, name: 'Libre' });
    await settle(a, b);
    await a.call('documents.associateTemplate', { templateId: t.id, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await a.call('documents.updateTemplate', { templateId: t.id, name: 'Libre renommé', description: 'Décrit' });
    await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await a.call('documents.dissociateTemplate', { templateId: t.id });
    await settle(a, b);
    const onB = await b.call('documents.getTemplate', { templateId: t.id });
    expect(onB).toMatchObject({ name: 'Libre renommé', description: 'Décrit', methodKey: null, typeKey: null });
    expect(onB.versions[0]!.bindings).toHaveLength(NOTE_BINDINGS.length);
    // Abandon d'un modèle jamais publié : disparu partout, fichier compris.
    const row = versionsOfTemplate(a, t.id)[0]!;
    await a.call('documents.discardTemplateDraft', { versionId: row.id });
    await settle(a, b);
    expect(rows(b, 'SELECT id FROM document_templates WHERE id = ?', t.id)).toEqual([]);
    expect(existsSync(join(dirOf(b), ...row.relative_path.split('/')))).toBe(false);
    identical(p, a, b);
  }, 120_000);

  it('publication tardive refusée proprement : la version déjà publiée au point n’est pas modifiée, le refus est dit', async () => {
    const { a, b, p } = await montage();
    const docx = writeDocx(join(banc.env.root, 'Tardif.docx'));
    const t = await a.call('documents.importTemplate', { sourcePath: docx, name: 'Tardif', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await settle(a, b);
    // A publie et le point l'accepte ; B, qui n'a pas encore reçu cette publication, publie la même version.
    await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    await sync(a);
    const before = versionsOfTemplate(p, t.id)[0]!;
    expect(before.status).toBe('published');
    await b.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const run = (await b.call('sync.syncNow')) as { ok: boolean; refused: number };
    expect(run).toMatchObject({ ok: true, refused: 1 });
    const refused = (await b.call('sync.journal')).entries.find((e) => e.method === 'documents.publishTemplateVersion' && e.state === 'refused') as { error: { code: string; message: string } } | undefined;
    expect(refused, 'publication refusée').toBeTruthy();
    expect(refused!.error.code).toBe('IMMUTABLE');
    expect(refused!.error.message).toContain('déjà publiée');
    // Le point garde la publication de A, intacte.
    expect(versionsOfTemplate(p, t.id)[0]).toEqual(before);
  }, 120_000);
});

describe('DOC-2 B — poste hors ligne : créer permis, publier et nouvelle version refusés (D-SD-15 B)', () => {
  it('point injoignable : l’import d’un modèle reste possible ; publier et importer une nouvelle version sont refusés avec un message clair', async () => {
    const { a, b, p } = await montage();
    const { templateId, versionId } = await importAndPublish(a);
    const draftSource = writeDocx(join(banc.env.root, 'Hors ligne.docx'));
    const draft = await a.call('documents.importTemplate', { sourcePath: draftSource, name: 'Brouillon hors ligne', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await settle(a, b);
    void p;
    // Le point disparaît (poste hors ligne).
    banc.server!.closeAllConnections?.();
    await new Promise<void>((r) => banc.server!.close(() => r()));
    banc.server = null;
    // Créer reste possible hors ligne : l'écriture attend d'être envoyée.
    const created = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(banc.env.root, 'Créé hors ligne.docx')), name: 'Créé hors ligne' });
    expect(created.versions).toHaveLength(1);
    expect(documentsOps(a).filter((o) => o.state === 'pending').map((o) => o.method)).toEqual(['documents.recordTemplate']);
    // Publier, et enregistrer une nouvelle version d'un modèle existant, exigent la connexion au point.
    await expect(a.call('documents.publishTemplateVersion', { versionId: draft.versions[0]!.id })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/connect.*point/i) });
    await expect(a.call('documents.importTemplateVersion', { templateId, sourcePath: secondFile('Hors ligne v2.docx') })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/connect.*point/i) });
    // Rien n'a été écrit par ces deux refus.
    expect(versionsOfTemplate(a, draft.id)[0]!.status).toBe('draft');
    expect(versionsOfTemplate(a, templateId)).toHaveLength(1);
    expect(versionsOfTemplate(a, templateId)[0]!.id).toBe(versionId);
    expect(documentsOps(a).filter((o) => o.state === 'pending')).toHaveLength(1);
  }, 120_000);

  it('espace individuel : rien ne change (aucune captation, publier et nouvelle version sans point, aucun indicateur « partagé »)', async () => {
    banc.env = testEnv();
    const solo = app('Solo');
    await solo.call('workspace.create', { directory: join(banc.env.root, 'espaces', 'Solo'), name: 'Seul' });
    await solo.call('methods.importDefinition', { definition: (await import('../fixtures/documents/method')).noteMethod() });
    const t = await solo.call('documents.importTemplate', { sourcePath: writeDocx(join(banc.env.root, 'Seul.docx')), name: 'Seul', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await solo.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const published = await solo.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    expect(published.publishedVersion).toBe(1);
    const v2 = await solo.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: secondFile('Seul v2.docx') });
    expect(v2.draftVersion).toBe(2);
    expect(rows(solo, `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sync_ops'`).length === 0 || opsOf(solo).length === 0).toBe(true);
    expect((await solo.call('documents.listTemplates', {})).every((x) => x.shared === false)).toBe(true);
  }, 60_000);
});

describe('DOC-2 B — mention « partagé », comptes et droits', () => {
  it('en équipe avec un point, les modèles sont marqués partagés (liste et fiche) ; la mention suit la configuration du point', async () => {
    const { a, templateId } = await montage();
    expect((await a.call('documents.listTemplates', {})).find((x) => x.id === templateId)).toMatchObject({ shared: true });
    expect((await a.call('documents.getTemplate', { templateId })).shared).toBe(true);
  }, 60_000);

  it('un modèle importé en gardant ses métadonnées identifiantes voyage avec elles ; le même import les retire par défaut', async () => {
    const { a, b } = await montage();
    const identifying = writeDocx(join(banc.env.root, 'Identifiant.docx'));
    const inspected = await a.call('documents.inspectFile', { sourcePath: identifying });
    void inspected;
    const kept = await a.call('documents.importTemplate', { sourcePath: identifying, name: 'Garde', metadata: 'keep' });
    const removed = await a.call('documents.importTemplate', { sourcePath: identifying, name: 'Retire', metadata: 'remove' });
    await settle(a, b);
    // Les octets reçus sont ceux de la copie conservée par A (avec ou sans métadonnées) : rien n'est retiré ni ajouté au passage.
    for (const t of [kept, removed]) {
      const row = versionsOfTemplate(b, t.id)[0]!;
      expect(sha(bytesOf(b, row.relative_path))).toBe(versionsOfTemplate(a, t.id)[0]!.sha256);
    }
  }, 90_000);

  const READ_ALL: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }];
  const WRITE_ALL: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }];

  async function avecLou(permissions: AccessPermission[]) {
    const m = await montage();
    const lou = await m.a.call('access.createAccount', { name: 'Lou' });
    const role = await m.a.call('access.createRole', { name: 'Rôle de Lou', permissions });
    const assigned = await m.a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    await sync(m.a);
    const token = (await m.a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
    const l = app('Lou');
    await l.call('sync.join', { url: m.url, profile: 'poste', token, directory: join(banc.env.root, 'espaces', 'Lou') });
    await l.call('access.selectAccount', { accountId: lou.id });
    return { ...m, l, louId: lou.id, assignmentId: assigned.id };
  }

  it('compte en lecture : ne crée ni ne publie rien (aucune écriture envoyée), reçoit les modèles et leur fichier', async () => {
    const { a, l } = await avecLou(READ_ALL);
    const { templateId } = await importAndPublish(a);
    await settle(a, l);
    expect((await l.call('documents.getTemplate', { templateId })).publishedVersion).toBe(1);
    const row = versionsOfTemplate(l, templateId)[0]!;
    expect(bytesOf(l, row.relative_path).equals(bytesOf(a, row.relative_path))).toBe(true);
    await expect(l.call('documents.importTemplate', { sourcePath: writeDocx(join(banc.env.root, 'Lou.docx')), name: 'Lou' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(l.call('documents.updateTemplate', { templateId, name: 'Volé' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(documentsOps(l)).toEqual([]);
    // Appel direct d'une méthode d'enregistrement : refusé, quel que soit le compte.
    await expect(a.call('documents.recordTemplateVersion', { templateId, version: { versionId: 'v-direct', number: 9, fileName: 'x.docx', slots: [], problems: [], bindings: [], withoutContent: { size: 1, sha256: 'a'.repeat(64), reason: 'too-large' } }, fileRefs: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 120_000);

  it('droit retiré entre le geste et l’envoi : le dépôt est refusé au point, l’écriture reste en attente chez Lou (rien n’est perdu), B ne reçoit rien', async () => {
    const { a, b, l, assignmentId } = await avecLou(WRITE_ALL);
    await settle(a, l);
    // Contenu unique : un fichier déjà au point (même empreinte) n'a pas à être déposé, ce qui masquerait le refus de dépôt.
    const mine = writeDocx(join(banc.env.root, 'Lou-modele.docx'), noteBody(), 'Référence {{reference}}', [{ name: 'customXml/lou.xml', text: '<x>modèle de Lou</x>' }]);
    const created = await l.call('documents.importTemplate', { sourcePath: mine, name: 'Modèle de Lou' });
    // Le droit est retiré (et connu du point) avant que le poste de Lou ne soit en ligne.
    await a.call('access.unassign', { id: assignmentId });
    await sync(a);
    const r = (await l.call('sync.syncNow')) as { ok: boolean; message: string };
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect(r.message).toContain('le compte « Lou » ne peut pas déposer de modèle dans l’espace de l’équipe au point');
    expect((await l.call('sync.journal')).entries.filter((e) => e.method === 'documents.recordTemplate').map((e) => e.state)).toEqual(['pending']);
    await settle(a, b);
    expect(rows(a, 'SELECT id FROM document_templates WHERE id = ?', created.id)).toEqual([]);
    expect(rows(b, 'SELECT id FROM document_templates WHERE id = ?', created.id)).toEqual([]);
    // Lou garde son modèle et son fichier.
    const row = versionsOfTemplate(l, created.id)[0]!;
    expect(existsSync(join(dirOf(l), ...row.relative_path.split('/')))).toBe(true);
  }, 120_000);
});

describe('DOC-2 B — rejeu double, packs, poste ancien', () => {
  it('une opération recordTemplate rejouée deux fois (même contenu) : une seule ligne partout', async () => {
    const { a, b, p } = await montage();
    const docx = writeDocx(join(banc.env.root, 'Double.docx'));
    const t = await a.call('documents.importTemplate', { sourcePath: docx, name: 'Double', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await settle(a, b);
    const original = documentsOps(a).find((o) => o.method === 'documents.recordTemplate')!;
    a.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT 'op-rejouee', method, params, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
      original.id,
    );
    await a.call('sync.syncNow');
    await settle(a, b);
    for (const x of [a, b, p]) {
      expect(rows(x, 'SELECT id FROM document_templates WHERE id = ?', t.id)).toHaveLength(1);
      expect(versionsOfTemplate(x, t.id)).toHaveLength(1);
    }
    identical(p, a, b);
  }, 120_000);

  it('identifiant de modèle hostile (hors forme d’identifiant) : l’opération est refusée au point, aucune ligne ni chemin hors de l’espace, le point se rouvre', async () => {
    const { a, b, p } = await montage();
    const docx = writeDocx(join(banc.env.root, 'Hostile.docx'));
    await a.call('documents.importTemplate', { sourcePath: docx, name: 'Hostile', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await settle(a, b);
    const original = documentsOps(a).find((o) => o.method === 'documents.recordTemplate')!;
    const forged = JSON.parse(original.params!) as { templateId: string; version: { versionId: string }; name: string };
    forged.name = 'Forgé';
    forged.templateId = '../../hors-espace';
    forged.version.versionId = '../autre';
    a.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT 'op-forgee', method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
      JSON.stringify(forged),
      JSON.stringify([forged.templateId, forged.version.versionId]),
      original.id,
    );
    const run = (await a.call('sync.syncNow')) as { ok: boolean; refused: number };
    expect(run).toMatchObject({ ok: true, refused: 1 });
    const refused = (await a.call('sync.journal')).entries.find((e) => e.id === 'op-forgee') as { state: string; error?: { code: string } } | undefined;
    expect(refused).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(rows(p, 'SELECT id FROM document_templates WHERE name = ?', 'Forgé')).toEqual([]);
    expect(rows(p, `SELECT relative_path FROM document_template_versions WHERE relative_path LIKE '%..%'`)).toEqual([]);
    const directory = dirOf(p);
    await p.call('workspace.close');
    await p.call('workspace.open', { directory });
    await settle(a, b);
    expect(rows(b, 'SELECT id FROM document_templates WHERE name = ?', 'Forgé')).toEqual([]);
  }, 120_000);

  it('packs.resolveTemplates sur B résout le modèle reçu (correspondance par empreinte)', async () => {
    const { a, b } = await montage();
    await a.call('methods.importDefinition', { definition: sourceMethod() });
    const { templateId } = await importAndPublish(a, 'Compte rendu');
    const created = await a.call('packs.create', { methodKey: 'user.source', methodVersion: '1.0.0', key: 'suivi_taches', version: '1.0.0', name: 'Suivi des tâches', workflows: ['suivi'], forms: ['tache'], templates: [{ templateId }] });
    expect(created.content.templates).toHaveLength(1);
    await settle(a, b);
    const resolved = await b.call('packs.resolveTemplates', { key: 'suivi_taches', version: '1.0.0' });
    expect(resolved).toHaveLength(1);
    expect(resolved[0]!.match).toMatchObject({ templateId, status: 'published' });
  }, 120_000);

  it('poste ancien (sans les méthodes d’enregistrement des modèles) : l’opération est sautée avec une trace, le message dit de mettre à jour, le cycle continue', async () => {
    const old = BACKEND_MODULES.map((m) =>
      m.id === 'documents'
        ? {
            ...m,
            createHandlers: (ctx: Parameters<NonNullable<typeof m.createHandlers>>[0]) => Object.fromEntries(Object.entries(m.createHandlers!(ctx)).filter(([k]) => k !== 'documents.recordTemplate' && k !== 'documents.recordTemplateVersion')),
          }
        : m,
    );
    const { a, b } = await montage({ modulesB: old });
    await a.call('documents.importTemplate', { sourcePath: writeDocx(join(banc.env.root, 'Ancien.docx')), name: 'Ancien', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await sync(a);
    const r = (await b.call('sync.syncNow')) as { ok: boolean; message: string };
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect(r.message).toContain('Ce poste doit être mis à jour');
    expect(rows(b, 'SELECT id FROM document_templates WHERE name = ?', 'Ancien')).toEqual([]);
    // Le cycle suivant continue : le poste n'est pas arrêté.
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
  }, 90_000);
});
