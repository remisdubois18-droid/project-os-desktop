/**
 * Doc-B2 (mandat D-288, L2.3-a, L2.3-l) — « Créer ce livrable » par l'API réelle du produit : l'enchaînement de l'écran
 * (`createDeliverable`, appels existants) prépare la copie du modèle fourni pour la méthode du projet, la génération produit
 * le document, l'éditeur natif (Doc-A) le complète en version 2. Méthode fournie « Services et changements » 2.2.0.
 *
 * - Relevé de décisions : tout se relie par le nom ; décideur absent signalé « [Valeur absente : …] », complété par une
 *   personne en V2 ; un second « Créer ce livrable » réutilise la copie (aucun doublon, rien d'écrit).
 * - Arrêt nommé calculé d'avance, **rien écrit** (aucune copie, aucun lien), rien publié, aucun document : depuis Doc-B3, pour
 *   une donnée de même nom inutilisable (la note de cadrage aboutit, ses sections libres « à rédiger ») ; une copie déjà
 *   associée par la personne n'est pas modifiée.
 * - Copie sans méthode, archivée, ou associée à un autre type Document : jamais réutilisée ni modifiée. Droits manquants :
 *   arrêt avant toute écriture.
 * - Accès limité (équipe) : un compte qui ne lit pas les décisions réutilise la copie mais la génération est refusée, rien
 *   n'est écrit ; un compte sans droit d'écriture ne crée aucune copie.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { methodeDeuxDocuments, methodeLivrables } from '../fixtures/mandat-doc-b2/methode-livrables';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { createDeliverable, deliverableRights, remainingMessage } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

const stepCall = ((m: string, p: unknown) => app.call(m as never, p as never)) as StepCall;
const run = (libraryKey: string, writeRefusal?: string | null) => createDeliverable(stepCall, { libraryKey, def: services_2_2_0, docTypeKey: 'document', writeRefusal: writeRefusal ?? null });
const count = (table: string) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n;
const text = async (documentId: string) => (await app.call('documents.previewFile', { documentId })).paragraphs.join('\n');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  await app.call('methods.importDefinition', { definition: services_2_2_0 });
  projectId = (await app.call('projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_2_0.key, fields: { chef_projet: 'Camille Exemple' } })).id;
  const d1 = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Lancer le projet', fields: { decideur: 'Alex Exemple', date_decision: '2026-10-01' } });
  await app.call('items.transition', { id: d1.id, rev: d1.rev, to: 'prise' });
  await app.call('items.create', { projectId, typeKey: 'decision', title: 'Arbitrer la formation', fields: {} });
});
afterEach(() => env.cleanup());

describe('Doc-B2 — « Créer ce livrable » : relevé de décisions de bout en bout', () => {
  it('copie préparée et publiée, document généré, valeur absente signalée puis complétée en version 2 ; relancé : copie réutilisée', async () => {
    const r = await run('generique.releve_decisions');
    expect(r).toMatchObject({ ok: true, reused: false });
    if (!r.ok) return;
    const t = await app.call('documents.getTemplate', { templateId: r.templateId });
    expect(t).toMatchObject({ methodKey: services_2_2_0.key, typeKey: 'document', origin: 'library', originRef: 'generique.releve_decisions v1', publishedVersion: 1 });

    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Relevé de décisions' });
    const documentId = g.document.item.id;
    const v1 = await text(documentId);
    expect(v1).toContain('Responsable : Camille Exemple');
    expect(v1).toContain('Alex Exemple');
    expect(v1).toContain('[Valeur absente : D-2 — Décideur]');
    expect(g.report.missing.map((m) => `${m.slot}[${m.rowKey}].${m.column}`)).toEqual(['decisions[D-2].decideur', 'decisions[D-2].date_decision']);

    // Éditeur natif : la personne complète le décideur absent et enregistre la version 2.
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc.editable).toBe(true);
    const ti = doc.blocks.findIndex((b) => b.kind === 'table');
    const table = doc.blocks[ti] as Extract<NativeBlock, { kind: 'table' }>;
    const row = table.rows.findIndex((x) => x.cells[0] === 'D-2');
    const decideur = table.columns.indexOf('Décideur');
    const edits: NativeEditBlock[] = doc.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    edits[ti] = { kind: 'table', from: ti, columns: table.columns, rows: table.rows.map((x, n) => ({ cells: n === row ? x.cells.map((c, m) => (m === decideur ? 'Dominique Exemple' : c)) : x.cells, from: n })) };
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    expect(saved.currentVersion).toBe(2);
    const v2 = await text(documentId);
    expect(v2).toContain('Dominique Exemple');
    expect(v2).not.toContain('[Valeur absente : D-2 — Décideur]');
    expect(v2).toContain('[Valeur absente : D-2 — Date de décision]');

    // Second geste : la copie prête est réutilisée, rien n'est écrit.
    const templates = count('document_templates');
    const versions = count('document_template_versions');
    expect(await run('generique.releve_decisions')).toEqual({ ok: true, templateId: r.templateId, reused: true });
    expect(count('document_templates')).toBe(templates);
    expect(count('document_template_versions')).toBe(versions);
  });
});

describe('Doc-B2 — procès-verbal de mise en production (méthode adaptée dans Studio)', () => {
  it('tout se relie par le nom aux champs du document ; décision jamais préremplie, saisie par la personne en version 2', async () => {
    await app.call('methods.importDefinition', { definition: methodeLivrables });
    const pid = (await app.call('projects.create', { name: 'Bascule fictive', code: 'BSC', methodKey: methodeLivrables.key })).id;
    const ch = await app.call('items.create', { projectId: pid, typeKey: 'changement', title: 'Nouveau serveur de messagerie' });
    await app.call('items.create', { projectId: pid, typeKey: 'mise_en_production', title: 'Bascule de la messagerie', fields: { changement: ch.id, debut: '2026-12-12', fin: '2026-12-13' } });
    await app.call('items.create', { projectId: pid, typeKey: 'reserve_suivie', title: 'Carnets d’adresses incomplets' });
    const r = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: methodeLivrables, docTypeKey: 'document' });
    expect(r).toMatchObject({ ok: true, reused: false });
    if (!r.ok) return;
    const t = await app.call('documents.getTemplate', { templateId: r.templateId });
    const src = Object.fromEntries(t.versions[0]!.bindings.map((b) => [b.slot, b.kind === 'scalar' ? b.source : b.typeKey]));
    expect(src).toMatchObject({ decision: 'doc.fields.decision', date_decision: 'doc.fields.date_decision', signataires: 'doc.fields.signataires', reserves: 'doc.fields.reserves', mises_en_production: 'mise_en_production', reserves_suivies: 'reserve_suivie' });
    const g = await app.call('documents.generate', { projectId: pid, templateId: r.templateId, title: 'PV de mise en production', fields: { objet: 'Bascule de la messagerie' } });
    const v1 = await text(g.document.item.id);
    expect(v1).toContain('Objet : Bascule de la messagerie');
    expect(v1).toMatch(/Décision \(go \/ no-go\) : \[Valeur absente : /);
    expect(v1).toContain('Carnets d’adresses incomplets');
    expect(g.report.missing.map((m) => m.slot)).toEqual(expect.arrayContaining(['decision', 'date_decision', 'signataires']));
    const doc = await app.call('documents.readNative', { documentId: g.document.item.id });
    const i = doc.blocks.findIndex((b) => b.kind === 'field' && b.label === 'Décision (go / no-go)');
    const edits: NativeEditBlock[] = doc.blocks.map((_, n) => (n === i ? { kind: 'field', label: 'Décision (go / no-go)', text: 'go avec réserves', from: n } : { kind: 'keep', from: n }));
    expect((await app.call('documents.saveNativeVersion', { documentId: g.document.item.id, baseVersion: 1, blocks: edits })).currentVersion).toBe(2);
    expect(await text(g.document.item.id)).toContain('Décision (go / no-go) : go avec réserves');
  });
});

describe('Doc-B2 — panne : donnée manquante, copie d’un autre usage, droits', () => {
  it('saisie humaine de même nom hors du document (PV de mise en production) : arrêt nommé calculé d’avance, rien écrit ni publié ; relancé : pareil', async () => {
    // Doc-B3 : la note de cadrage aboutit désormais (sections « à rédiger ») ; l'arrêt d'avance reste pour une donnée de même
    // nom inutilisable, ici un champ de projet « Décision » (la décision du procès-verbal est saisie par une personne).
    const def: MethodDefinition = { ...services_2_2_0, projectFields: [...services_2_2_0.projectFields, { key: 'decision', label: 'Décision', type: 'text' }] };
    const docs = count('document_versions');
    const templates = count('document_templates');
    const r = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def, docTypeKey: 'document', writeRefusal: null });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.templateId).toBeNull();
    expect(r.remaining).toEqual(['decision']);
    expect(r.message).toBe(remainingMessage('Procès-verbal de mise en production (modèle générique)', r.remaining, false));
    expect(r.message).toContain('Rien n’a été écrit ni généré, et aucune valeur n’a été inventée.');
    expect(r.message).toContain('Ajoutez-le depuis « Modèles de documents »');
    // Relecture doc-b2 : aucune copie à moitié reliée laissée dans « Modèles de documents ».
    expect(count('document_templates')).toBe(templates);
    expect(await app.call('documents.listTemplates', {})).toEqual([]);
    expect(count('document_versions')).toBe(docs);

    expect(await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def, docTypeKey: 'document', writeRefusal: null })).toMatchObject({ ok: false, templateId: null, remaining: r.remaining });
    expect(count('document_templates')).toBe(templates);
  });

  it('copie déjà associée par la personne, à moitié reliée : arrêt nommé sur cette copie, rien écrit (ses liens inchangés)', async () => {
    const added = await app.call('documents.addFromLibrary', { libraryKey: 'generique.note_cadrage' });
    const mine = await app.call('documents.associateTemplate', { templateId: added.id, methodKey: services_2_2_0.key, typeKey: 'document' });
    const draft = mine.versions.find((v) => v.status === 'draft')!;
    await app.call('documents.setBindings', { versionId: draft.id, bindings: [{ slot: 'contexte', kind: 'scalar', source: 'project.description', label: 'Projet — Description' }] });
    const r = await run('generique.note_cadrage');
    expect(r).toMatchObject({ ok: false, templateId: added.id });
    if (r.ok) return;
    expect(r.remaining).not.toContain('contexte');
    expect(r.remaining[0]).toBe('besoin');
    expect(r.message).toBe(remainingMessage(mine.name, r.remaining, true));
    const after = await app.call('documents.getTemplate', { templateId: added.id });
    expect(after.publishedVersion).toBeNull();
    expect(after.versions[0]!.bindings).toEqual([{ slot: 'contexte', kind: 'scalar', source: 'project.description', label: 'Projet — Description' }]);
    expect(await app.call('documents.listTemplates', {})).toHaveLength(1);
  });

  it('copie archivée par la personne : jamais réutilisée ni reprise, une nouvelle copie est préparée', async () => {
    const first = await run('generique.releve_decisions');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    await app.call('documents.updateTemplate', { templateId: first.templateId, archived: true });
    const r = await run('generique.releve_decisions');
    expect(r).toMatchObject({ ok: true, reused: false });
    if (!r.ok) return;
    expect(r.templateId).not.toBe(first.templateId);
    expect(await app.call('documents.getTemplate', { templateId: first.templateId })).toMatchObject({ archived: true, publishedVersion: 1 });
  });

  it('méthode à deux types Document : la copie associée à l’autre type n’est jamais réutilisée ni modifiée', async () => {
    await app.call('methods.importDefinition', { definition: methodeDeuxDocuments });
    const deux = (type: string) => createDeliverable(stepCall, { libraryKey: 'generique.releve_decisions', def: methodeDeuxDocuments, docTypeKey: type, writeRefusal: null });
    const a = await deux('document');
    expect(a).toMatchObject({ ok: true, reused: false });
    if (!a.ok) return;
    const b = await deux('document_projet');
    expect(b).toMatchObject({ ok: true, reused: false });
    if (!b.ok) return;
    expect(b.templateId).not.toBe(a.templateId);
    expect(await app.call('documents.getTemplate', { templateId: a.templateId })).toMatchObject({ typeKey: 'document', publishedVersion: 1 });
    expect(await app.call('documents.getTemplate', { templateId: b.templateId })).toMatchObject({ methodKey: methodeDeuxDocuments.key, typeKey: 'document_projet', publishedVersion: 1 });
    expect(await deux('document_projet')).toEqual({ ok: true, templateId: b.templateId, reused: true });
  });

  it('une copie sans méthode (autre usage) n’est jamais modifiée : une nouvelle copie est préparée', async () => {
    const other = await app.call('documents.addFromLibrary', { libraryKey: 'generique.releve_decisions' });
    const r = await run('generique.releve_decisions');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.templateId).not.toBe(other.id);
    expect(await app.call('documents.getTemplate', { templateId: other.id })).toMatchObject({ methodKey: null, typeKey: null, publishedVersion: null });
    expect((await app.call('documents.getTemplate', { templateId: other.id })).versions[0]!.bindings).toEqual([]);
  });

  it('droits manquants (lus sans trace) : arrêt avant toute écriture', async () => {
    const before = count('document_templates');
    const r = await run('generique.releve_decisions', 'Vous n’avez pas le droit d’ajouter, relier et publier un modèle : demandez-le à un administrateur.');
    expect(r).toMatchObject({ ok: false, templateId: null });
    expect(count('document_templates')).toBe(before);
  });
});

describe('Doc-B2 — accès limité (espace d’équipe)', () => {
  it('lecteur sans les décisions : copie réutilisée, génération refusée sans rien écrire ; compte sans écriture : aucune copie', async () => {
    const ready = await run('generique.releve_decisions');
    expect(ready.ok).toBe(true);
    await app.call('items.create', { projectId, typeKey: 'decision', title: 'Décision CACHEE-B2', fields: { decideur: 'Personne Cachée' } });
    await app.call('access.enableTeam', { confirm: true });
    const WS = { kind: 'workspace' } as const;
    const readProject: AccessPermission = { grant: { kind: 'capability', method: 'projects.get' }, scope: WS };
    const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
    const writeAll: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
    const compte = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const lou = await compte('Lou', [readProject, readType('document'), writeAll]);
    const noe = await compte('Noé', [readProject, readType('document'), readType('decision')]);

    await app.call('access.selectAccount', { accountId: lou });
    const versions = count('document_versions');
    const r = await run('generique.releve_decisions');
    expect(r).toMatchObject({ ok: true, reused: true });
    if (!r.ok) return;
    const refus = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Relevé de Lou' }).then(
      () => null,
      (e: { code: string; message: string; details?: unknown }) => e,
    );
    expect(refus).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'documents.generate', reason: 'generation_unread' } });
    expect(refus!.message).not.toContain('CACHEE');
    expect(count('document_versions')).toBe(versions);

    await app.call('access.selectAccount', { accountId: noe });
    const templates = count('document_templates');
    // Doc-B3 : la note de cadrage ne s'arrête plus d'avance ; les droits lus sans trace (comme l'écran) arrêtent le geste.
    const caps = (await app.call('access.myPermissions', { projectId })).capabilities;
    const writeRefusal = await deliverableRights(async (m) => {
      const d = caps.find((c) => c.method === m)?.decision;
      return d === 'always' || d === 'granted' ? 'yes' : d === 'partial' ? 'partial' : 'no';
    });
    const n = await run('generique.note_cadrage', writeRefusal);
    expect(n).toEqual({ ok: false, templateId: null, message: 'Vous n’avez pas le droit d’ajouter, relier et publier un modèle : demandez-le à un administrateur.', remaining: [] });
    expect(count('document_templates')).toBe(templates);
  });
});
