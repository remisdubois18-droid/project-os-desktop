/**
 * Doc-B3 (mandat D-288, L2.3-a, L2.3-l) — « Créer ce livrable » abouti sur les méthodes fournies, par l'API réelle du produit
 * (base temporaire) : l'enchaînement de l'écran (`createDeliverable`) prépare la copie, relie les emplacements sans donnée de
 * même nom à « À rédiger dans le document » (ou au tableau à remplir), publie ; la génération produit le document ; l'éditeur
 * natif (Doc-A) le complète en version 2 ; les exports (Doc-A, Doc-C) et les commentaires (Doc-C) sont ceux de tout document.
 *
 * - Note de cadrage, Services et changements 2.2.0 : sections « à rédiger » rédigées en V2, risques repris ; aucun écart
 *   (`documents.divergences` sans ligne) ; DOCX à l'identique, PDF par le port d'impression ; commentaire sur la page.
 * - PV de mise en production, Agile 1.0.0 (aucun type « mise en production ») : deux tableaux à remplir, sans ligne, complétés
 *   en V2 ; décision « go/no-go » saisie par la personne, jamais préremplie.
 * - Panne : copie déjà associée par la personne → arrêt nommé, liens intacts, jamais complétée par le repli.
 * - Accès limité (équipe) : compte qui ne lit pas les risques → `generation_unread`, sans le titre caché ; « à rédiger »
 *   n'exige aucune lecture de plus ; compte sans écriture des modèles → phrase de `deliverableRights`, aucune copie.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { NativeBlock, NativeDocument, NativeEditBlock } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { agile_1_0_0 } from '../../src/core/methods/library/agile-1.0.0';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { isRedactionMissing } from '../../src/core/documents/sources';
import { createDeliverable, deliverableRights, remainingMessage } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall, StepPermission } from '../../src/renderer/features/documents/example-model-steps';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;

const stepCall = ((m: string, p: unknown) => app.call(m as never, p as never)) as StepCall;
const run = (libraryKey: string, def: MethodDefinition = services_2_2_0, writeRefusal: string | null = null) => createDeliverable(stepCall, { libraryKey, def, docTypeKey: 'document', writeRefusal });
const count = (table: string) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n;
const text = async (documentId: string) => (await app.call('documents.previewFile', { documentId })).paragraphs.join('\n');
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
/** Marqueur d'une section « à rédiger » : il nomme la section (relecture R2). */
const MARK = (slot: string) => `[Valeur absente : À rédiger — ${slot}]`;

/** Rang du bloc qui suit l'intitulé `heading`. */
const after = (doc: NativeDocument, heading: string) => doc.blocks.findIndex((b) => b.kind === 'heading' && b.text === heading) + 1;
const keepAll = (doc: NativeDocument): NativeEditBlock[] => doc.blocks.map((_, i) => ({ kind: 'keep', from: i }));

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  await app.call('methods.importDefinition', { definition: services_2_2_0 });
  projectId = (await app.call('projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_2_0.key, fields: { chef_projet: 'Camille Exemple' } })).id;
  await app.call('items.create', { projectId, typeKey: 'risque', title: 'Panne du relais de messagerie' });
});
afterEach(() => env.cleanup());

describe('Doc-B3 — note de cadrage (Services 2.2.0) : créée, rédigée en V2, sans écart, exportée, commentée', () => {
  it('sections « à rédiger » vides à la génération, rédigées dans Project OS ; aucun écart ; DOCX identique et PDF ; commentaire', async () => {
    const r = await run('generique.note_cadrage');
    expect(r).toMatchObject({ ok: true, reused: false });
    if (!r.ok) return;
    const t = await app.call('documents.getTemplate', { templateId: r.templateId });
    expect(t).toMatchObject({ originRef: 'generique.note_cadrage v1', methodKey: services_2_2_0.key, typeKey: 'document', publishedVersion: 1 });
    const src = Object.fromEntries(t.versions[0]!.bindings.map((b) => [b.slot, b.kind === 'scalar' ? b.source : b.typeKey]));
    expect(src).toMatchObject({ nom: 'project.name', chef_projet: 'project.fields.chef_projet', contexte: 'redaction.texte', criteres_reussite: 'redaction.texte', risques: 'risque' });

    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Note de cadrage' });
    const documentId = g.document.item.id;
    const v1 = await text(documentId);
    expect(v1).toContain('Note de cadrage — Messagerie fictive');
    expect(v1).toContain('Responsable : Camille Exemple');
    expect(v1).toContain('Panne du relais de messagerie');
    expect(v1).toContain(`Contexte\n${MARK('contexte')}`);
    expect(g.report.missing.map((m) => m.slot)).toEqual(expect.arrayContaining(['contexte', 'besoin', 'criteres_reussite']));
    // Relecture R2 : chaque section « à rédiger » est nommée (libellé propre), et se distingue d'une donnée manquante.
    const toWrite = g.report.missing.filter(isRedactionMissing);
    expect(toWrite.map((m) => m.label)).toEqual(toWrite.map((m) => `À rédiger — ${m.slot}`));
    expect(new Set(toWrite.map((m) => m.label)).size).toBe(13);
    expect(g.report.missing.filter((m) => !isRedactionMissing(m)).map((m) => m.slot)).not.toContain('contexte');
    // Aucune valeur de référence pour « à rédiger » : rien à comparer, aucun écart à la génération.
    expect((await app.call('documents.divergences', { documentId })).divergences).toEqual([]);

    // Éditeur natif : la personne rédige le contexte et ajoute une ligne au tableau des risques.
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc.editable).toBe(true);
    const ctxBlock = after(doc, 'Contexte');
    expect(doc.blocks[ctxBlock]).toMatchObject({ kind: 'text', text: MARK('contexte') });
    const ti = doc.blocks.findIndex((b) => b.kind === 'table');
    const table = doc.blocks[ti] as Extract<NativeBlock, { kind: 'table' }>;
    const edits = keepAll(doc);
    edits[ctxBlock] = { kind: 'text', text: 'Remplacer le relais de messagerie fictif avant la fin du contrat.', from: ctxBlock };
    edits[ti] = { kind: 'table', from: ti, columns: table.columns, rows: [...table.rows.map((x, n) => ({ cells: x.cells, from: n })), { cells: ['R-À', 'Retard de livraison du serveur', 'Ouvert'] }] };
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    expect(saved.currentVersion).toBe(2);
    const v2 = await text(documentId);
    expect(v2).toContain('Contexte\nRemplacer le relais de messagerie fictif avant la fin du contrat.');
    expect(v2).toContain('Retard de livraison du serveur');
    expect(v2).toContain(`Besoin et objectifs\n${MARK('besoin')}`);

    // V2 : aucun écart (ni section rédigée, ni ligne ajoutée par la personne), aucune donnée du projet touchée.
    const report = await app.call('documents.divergences', { documentId });
    expect(report).toMatchObject({ version: 2, unavailable: null, divergences: [] });
    expect((await app.call('projects.get', { id: projectId })).project.description ?? '').toBe('');

    // Exports : DOCX à l'identique, PDF par l'impression interne (aucun convertisseur).
    const v2Row = saved.versions[1]!;
    const out = join(env.root, 'exports');
    mkdirSync(out, { recursive: true });
    const docx = await app.call('documents.exportNative', { documentId, versionId: v2Row.id, format: 'docx', targetPath: join(out, 'note.docx') });
    expect(docx).toMatchObject({ format: 'docx', version: 2, sha256: v2Row.sha256 });
    expect(sha(docx.path)).toBe(v2Row.sha256);
    const pdf = await app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(out, 'note') });
    expect(pdf).toMatchObject({ format: 'pdf', version: 2, engine: 'Project OS' });
    expect(readFileSync(pdf.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(printer.calls.at(-1)!.html).toContain('Remplacer le relais de messagerie fictif avant la fin du contrat.');

    // Commentaire sur la page du document (même fil que la fiche).
    await app.call('comment.add', { itemId: documentId, text: 'À propos de la version 2 : contexte à relire' });
    expect((await app.call('comment.list', { itemId: documentId })).comments.map((c) => c.text)).toEqual(['À propos de la version 2 : contexte à relire']);
  });
});

describe('Doc-B3 — PV de mise en production (Agile 1.0.0) : tableaux à remplir complétés en V2', () => {
  it('deux tableaux sans ligne à la génération ; la personne les remplit et saisit la décision ; aucun écart', async () => {
    await app.call('methods.importDefinition', { definition: agile_1_0_0 });
    const pid = (await app.call('projects.create', { name: 'Portail fictif', code: 'AGI', methodKey: agile_1_0_0.key })).id;
    await app.call('items.create', { projectId: pid, typeKey: 'decision', title: 'Décision qui ne doit pas apparaître' });
    const r = await run('generique.pv_mep', agile_1_0_0);
    expect(r).toMatchObject({ ok: true, reused: false });
    if (!r.ok) return;
    const t = await app.call('documents.getTemplate', { templateId: r.templateId });
    const src = Object.fromEntries(t.versions[0]!.bindings.map((b) => [b.slot, b.kind === 'scalar' ? b.source : b.typeKey]));
    expect(src).toMatchObject({ mises_en_production: '@a_remplir', reserves_suivies: '@a_remplir', decision: 'redaction.texte', date_decision: 'redaction.texte', signataires: 'redaction.texte', reserves: 'redaction.texte', fenetre: 'redaction.texte' });

    const g = await app.call('documents.generate', { projectId: pid, templateId: r.templateId, title: 'PV de mise en production' });
    const documentId = g.document.item.id;
    const v1 = await text(documentId);
    expect(v1).toContain('Procès-verbal de mise en production — Portail fictif');
    expect(v1).toContain(`Décision (go / no-go) : ${MARK('decision')}`);
    expect(v1).not.toContain('Décision qui ne doit pas apparaître');
    const doc = await app.call('documents.readNative', { documentId });
    const tables = doc.blocks.map((b, i) => [b, i] as const).filter(([b]) => b.kind === 'table') as [Extract<NativeBlock, { kind: 'table' }>, number][];
    expect(tables.map(([b]) => b.columns)).toEqual([
      ['Réf.', 'Intitulé', 'Changement', 'Début', 'Fin', 'Statut'],
      ['Réf.', 'Intitulé', 'Statut'],
    ]);
    // Aucune ligne de données : seulement la ligne « Aucun élément ».
    for (const [b] of tables) expect(b.rows.map((x) => x.cells[0])).toEqual(['Aucun élément']);

    const edits = keepAll(doc);
    const [mep, mi] = tables[0]!;
    const [res, ri] = tables[1]!;
    edits[mi] = { kind: 'table', from: mi, columns: mep.columns, rows: [{ cells: ['MEP-1', 'Bascule du portail', 'Nouveau serveur', '12/12/2026', '13/12/2026', 'Planifiée'] }] };
    edits[ri] = { kind: 'table', from: ri, columns: res.columns, rows: [{ cells: ['R-1', 'Comptes invités à recréer', 'Ouverte'] }, { cells: ['R-2', 'Notice à diffuser', 'Ouverte'] }] };
    const di = doc.blocks.findIndex((b) => b.kind === 'field' && b.label === 'Décision (go / no-go)');
    expect(doc.blocks[di]).toMatchObject({ kind: 'field', text: MARK('decision') });
    edits[di] = { kind: 'field', label: 'Décision (go / no-go)', text: 'go avec réserves', from: di };
    expect((await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits })).currentVersion).toBe(2);
    const v2 = await text(documentId);
    expect(v2).toContain('Bascule du portail');
    expect(v2).toContain('Notice à diffuser');
    expect(v2).toContain('Décision (go / no-go) : go avec réserves');
    expect(v2).toContain(`Signataires : ${MARK('signataires')}`);
    expect((await app.call('documents.divergences', { documentId })).divergences).toEqual([]);
    const pdf = await app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(env.root, 'pv-mep') });
    expect(pdf).toMatchObject({ format: 'pdf', version: 2 });
    expect(printer.calls.at(-1)!.html).toContain('Comptes invités à recréer');
  });
});

describe('Doc-B3 — panne : copie déjà associée par la personne', () => {
  it('arrêt nommé, liens de la personne intacts, jamais complétée par « à rédiger », rien publié ni généré', async () => {
    const added = await app.call('documents.addFromLibrary', { libraryKey: 'generique.note_cadrage' });
    const mine = await app.call('documents.associateTemplate', { templateId: added.id, methodKey: services_2_2_0.key, typeKey: 'document' });
    const draft = mine.versions.find((v) => v.status === 'draft')!;
    const myLinks = [{ slot: 'contexte', kind: 'scalar' as const, source: 'project.description', label: 'Projet — Description' }];
    await app.call('documents.setBindings', { versionId: draft.id, bindings: myLinks });
    const docs = count('document_versions');
    const r = await run('generique.note_cadrage');
    expect(r).toMatchObject({ ok: false, templateId: added.id });
    if (r.ok) return;
    expect(r.remaining).toEqual(['besoin', 'objectifs', 'perimetre', 'exclusions', 'parties_prenantes', 'contraintes', 'hypotheses', 'jalons', 'moyens', 'organisation', 'decisions_attendues', 'criteres_reussite']);
    expect(r.message).toBe(remainingMessage(mine.name, r.remaining, true));
    expect(r.message).toContain('Rien n’a été écrit ni généré, et aucune valeur n’a été inventée.');
    expect(r.message).toContain('Reliez-les sur « Note de cadrage (modèle générique) » dans « Modèles de documents »');
    const after2 = await app.call('documents.getTemplate', { templateId: added.id });
    expect(after2.publishedVersion).toBeNull();
    expect(after2.versions[0]!.bindings).toEqual(myLinks);
    expect(count('document_versions')).toBe(docs);
    expect(await app.call('documents.listTemplates', {})).toHaveLength(1);
  });
});

describe('Doc-B3 — panne : coupure entre l’association de la copie et ses liens (relecture R1)', () => {
  it('relance : la copie associée sans aucun lien est celle du geste ; reliée et publiée, sans seconde copie', async () => {
    // Premier essai coupé après `documents.associateTemplate` : `documents.setBindings` est refusé une fois.
    let cut = true;
    const flaky = ((m: string, p: unknown) => {
      if (m === 'documents.setBindings' && cut) {
        cut = false;
        return Promise.reject(new Error('coupure simulée'));
      }
      return app.call(m as never, p as never);
    }) as StepCall;
    const first = await createDeliverable(flaky, { libraryKey: 'generique.note_cadrage', def: services_2_2_0, docTypeKey: 'document', writeRefusal: null });
    expect(first).toMatchObject({ ok: false, message: 'coupure simulée', remaining: [] });
    const [left] = await app.call('documents.listTemplates', {});
    expect(left).toMatchObject({ methodKey: services_2_2_0.key, typeKey: 'document', publishedVersion: null });
    expect((await app.call('documents.getTemplate', { templateId: left!.id })).versions[0]!.bindings).toEqual([]);

    // Relance : la même copie est reprise, reliée (par le nom, sinon « à rédiger ») et publiée ; la note se génère.
    const again = await run('generique.note_cadrage');
    expect(again).toEqual({ ok: true, templateId: left!.id, reused: false });
    expect(await app.call('documents.listTemplates', {})).toHaveLength(1);
    const t = await app.call('documents.getTemplate', { templateId: left!.id });
    expect(t.publishedVersion).toBe(1);
    const src = Object.fromEntries(t.versions[0]!.bindings.map((b) => [b.slot, b.kind === 'scalar' ? b.source : b.typeKey]));
    expect(src).toMatchObject({ nom: 'project.name', contexte: 'redaction.texte', criteres_reussite: 'redaction.texte', risques: 'risque' });
    const g = await app.call('documents.generate', { projectId, templateId: left!.id, title: 'Note de cadrage' });
    expect(await text(g.document.item.id)).toContain('Note de cadrage — Messagerie fictive');
  });
});

describe('Doc-B3 — accès limité (espace d’équipe)', () => {
  it('lecteur sans les risques : génération refusée sans le titre caché ; « à rédiger » n’exige rien de plus ; sans écriture : aucune copie', async () => {
    const ready = await run('generique.note_cadrage');
    expect(ready.ok).toBe(true);
    if (!ready.ok) return;
    await app.call('items.create', { projectId, typeKey: 'risque', title: 'Risque CACHE-B3' });
    await app.call('access.enableTeam', { confirm: true });
    const WS = { kind: 'workspace' } as const;
    const readProject: AccessPermission = { grant: { kind: 'capability', method: 'projects.get' }, scope: WS };
    const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
    const writeAll: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
    const readAll: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
    const compte = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const lou = await compte('Lou', [readProject, readType('document'), writeAll]);
    const noe = await compte('Noé', [readProject, readType('document'), readType('risque'), writeAll]);
    const sam = await compte('Sam', [readAll]);

    // Lou ne lit pas les risques : la copie prête est réutilisée, la génération refusée sans rien écrire ni dire.
    await app.call('access.selectAccount', { accountId: lou });
    const versions = count('document_versions');
    const r = await run('generique.note_cadrage');
    expect(r).toEqual({ ok: true, templateId: ready.templateId, reused: true });
    const refus = await app.call('documents.generate', { projectId, templateId: ready.templateId, title: 'Note de Lou' }).then(
      () => null,
      (e: { code: string; message: string; details?: unknown }) => e,
    );
    expect(refus).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'documents.generate', reason: 'generation_unread' } });
    expect(refus!.message).not.toContain('CACHE');
    expect(count('document_versions')).toBe(versions);

    // Noé lit le projet, les documents et les risques, pas les décisions ni les étapes : « à rédiger » ne demande aucune
    // lecture de plus, la note est générée.
    await app.call('access.selectAccount', { accountId: noe });
    const g = await app.call('documents.generate', { projectId, templateId: ready.templateId, title: 'Note de Noé' });
    expect(await text(g.document.item.id)).toContain(`Contexte\n${MARK('contexte')}`);

    // Sam lit tout sans écrire : droits lus sans trace, phrase de `deliverableRights`, aucune copie, aucun appel d'écriture.
    await app.call('access.selectAccount', { accountId: sam });
    const caps = (await app.call('access.myPermissions', { projectId })).capabilities;
    const permission = async (m: string): Promise<StepPermission> => {
      const d = caps.find((c) => c.method === m)?.decision;
      return d === 'always' || d === 'granted' ? 'yes' : d === 'partial' ? 'partial' : 'no';
    };
    const refusal = await deliverableRights(permission);
    expect(refusal).toBe('Vous n’avez pas le droit d’ajouter, relier et publier un modèle : demandez-le à un administrateur.');
    const templates = count('document_templates');
    const denials = async () => (await app.call('history.list', { limit: 1000 })).filter((e) => e.entityKind === 'access_denial').length;
    const before = await denials();
    const n = await run('generique.pv_mep', services_2_2_0, refusal);
    expect(n).toEqual({ ok: false, templateId: null, message: refusal, remaining: [] });
    expect(count('document_templates')).toBe(templates);
    expect(await denials()).toBe(before);
  });
});
