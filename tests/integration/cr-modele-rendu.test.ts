/**
 * CR-MODELE étape 1 (UC-32, UC-23, UC-25 ; contrat v3, D-282, CH-312) — moteur du compte rendu avec le modèle de l'organisation,
 * sur l'API réelle (SQLite temporaire) et le service interne de rendu (`MINUTES_RENDER_SERVICE`, point 7) :
 * - publication sans rattachement d'un modèle de compte rendu (marque déduite, C-d) ; sources réservées refusées ailleurs ;
 * - fichier rempli depuis la version 2 publiée (ni le brouillon ni la version 1), participants de la version publiée,
 *   texte sur plusieurs lignes ; DOCX et ODT relus ; deux rendus égaux à l'octet ;
 * - PDF sans LibreOffice refusé (`UNSUPPORTED`) ; compte qui ne lit pas la réunion refusé ; modèle DOCM refusé ;
 * - catalogue `documents.sources` `{ usage: 'minutes' }` et aperçu `documents.previewTemplate` sur une réunion ;
 * - modèle neutre de la bibliothèque, ajouté par sa clé avec ses correspondances.
 * La garde `UNSUPPORTED` de `meetings.exportMinutes` (étape 0) reste en place : rien n'est rangé ni rendu visible ici.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, locateConverter, resetConverterCache } from '../../src/backend/modules/documents/converter';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import type { Binding, TemplateDetail } from '../../src/core/contracts/api/documents';
import { MINUTES_LIBRARY_KEY } from '../../src/core/documents/library-minutes';
import { MINUTES_RENDER_SERVICE, type MinutesMeetingReader, type MinutesRenderService } from '../../src/core/documents/minutes-sources';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { contentXml, readZipPart, tp, writeOdt } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

let env: TestEnv;
let app: BackendApp;
const savedConverter = process.env[CONVERTER_ENV];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
});
afterEach(() => {
  if (savedConverter === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = savedConverter;
  resetConverterCache();
  env.cleanup();
});

const session = () => (app as unknown as { session: WorkspaceSession }).session;
const renderer = () =>
  session().service<MinutesRenderService>(MINUTES_RENDER_SERVICE, () => {
    throw new Error('service de rendu du compte rendu non inscrit');
  });
const reader: MinutesMeetingReader = (meetingId) => app.call('meetings.get', { meetingId });

/** Réunion avec trois états : version 1 publiée, version 2 publiée (correction), brouillon non publié ; participants changés ensuite. */
async function meetingWithVersions() {
  const projectId = (await app.call('projects.create', { name: 'Projet Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const m = await app.call('meetings.schedule', { projectId, title: 'Revue mensuelle', date: '2026-11-02' });
  const meetingId = m.meeting.id;
  await app.call('meetings.addParticipant', { meetingId, name: 'Alice Présente', attendance: 'present' });
  await app.call('meetings.updateNotes', { meetingId, generalNotes: 'PREMIEREZQ' });
  await app.call('meetings.generateMinutes', { meetingId });
  await app.call('meetings.publishMinutes', { meetingId });
  await app.call('meetings.updateNotes', { meetingId, generalNotes: 'SECONDEZQ première ligne\nSECONDEZQ deuxième ligne' });
  await app.call('meetings.generateMinutes', { meetingId });
  await app.call('meetings.publishMinutes', { meetingId, reason: 'Correction des échanges' });
  await app.call('meetings.updateNotes', { meetingId, generalNotes: 'BROUILLONZQ' });
  await app.call('meetings.addParticipant', { meetingId, name: 'VIVANTZQ Ajoutée' });
  await app.call('meetings.generateMinutes', { meetingId });
  return { projectId, meetingId, ref: m.meeting.ref };
}

/** Correspondances d'un modèle de compte rendu sur la liste fermée, pour les emplacements du fichier de test. */
const MINUTES_BINDINGS: Binding[] = [
  { slot: 'ref', kind: 'scalar', source: 'reunion.ref', label: 'Réunion — Référence' },
  { slot: 'objet', kind: 'scalar', source: 'reunion.title', label: 'Réunion — Objet' },
  { slot: 'participants', kind: 'scalar', source: 'cr.participants', label: 'Compte rendu — Participants' },
  { slot: 'faits', kind: 'scalar', source: 'cr.section.faits', label: 'Compte rendu — Faits' },
  { slot: 'version', kind: 'scalar', source: 'cr.version', label: 'Compte rendu — Version' },
  { slot: 'projet', kind: 'scalar', source: 'project.code', label: 'Projet — Code' },
];
const docxBody = () =>
  [p('Réunion {{ref}} — {{objet}}'), p('Participants : {{participants}}'), p('Faits : {{faits}}'), p('Version {{version}} du projet {{projet}}'), '<w:sectPr/>'].join('');
const odtBody = () => [tp('Réunion {{ref}} — {{objet}}'), tp('Participants : {{participants}}'), tp('Faits : {{faits}}'), tp('Version {{version}} du projet {{projet}}')].join('');

async function minutesTemplate(format: 'docx' | 'odt', name = `CR Structure ${format}`): Promise<TemplateDetail> {
  const dir = mkdtempSync(join(env.root, 'modele-'));
  const sourcePath = format === 'docx' ? writeDocx(join(dir, 'cr.docx'), docxBody(), 'Compte rendu') : writeOdt(join(dir, 'cr.odt'), { content: contentXml(odtBody()) });
  const t = await app.call('documents.importTemplate', { sourcePath, name });
  const v = t.versions[0]!;
  const slots = new Set(v.slots.map((s) => s.slot));
  const extra: Binding[] = [...slots].filter((s) => !MINUTES_BINDINGS.some((b) => b.slot === s)).map((s) => ({ slot: s, kind: 'scalar', source: 'reunion.ref', label: 'Réunion — Référence' }));
  await app.call('documents.setBindings', { versionId: v.id, bindings: [...MINUTES_BINDINGS, ...extra] });
  return app.call('documents.publishTemplateVersion', { versionId: v.id });
}

const asText = (bytes: Uint8Array, format: 'docx' | 'odt') => {
  const file = join(mkdtempSync(join(env.root, 'relu-')), `relu.${format}`);
  writeFileSync(file, bytes);
  return format === 'docx' ? readPart(file) : readZipPart(file, 'content.xml');
};

describe('publication sans rattachement et sources réservées', () => {
  it('modèle de compte rendu publié sans méthode ; non rattachable ensuite ; modèle ordinaire inchangé', async () => {
    const t = await minutesTemplate('docx');
    expect(t).toMatchObject({ methodKey: null, publishedVersion: 1, draftVersion: null });
    expect(t.versions[0]!.validatedMethodVersion).toBeNull();
    // Brouillon marqué (aucune version publiée) : le rattachement est refusé par la marque elle-même (C-d).
    const draft = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(mkdtempSync(join(env.root, 'b-')), 'cr.docx'), [p('{{objet}}'), '<w:sectPr/>'].join(''), 'X'), name: 'CR brouillon' });
    await app.call('documents.setBindings', { versionId: draft.versions[0]!.id, bindings: [MINUTES_BINDINGS[1]!] });
    await expect(app.call('documents.associateTemplate', { templateId: draft.id, methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('compte rendu') });
    expect((await app.call('documents.getTemplate', { templateId: draft.id })).methodKey).toBeNull();
    // Modèle sans source de compte rendu et sans rattachement : publication toujours refusée (règle d'avant).
    const plain = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'note.docx')), name: 'Note' });
    await expect(app.call('documents.publishTemplateVersion', { versionId: plain.versions[0]!.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('associé à aucune méthode') });
  });

  it('modèle ordinaire (rattaché, publié) : jamais rendu comme compte rendu, réunion non lue', async () => {
    const { meetingId } = await meetingWithVersions();
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    let reads = 0;
    const counting: MinutesMeetingReader = (id) => {
      reads++;
      return reader(id);
    };
    await expect(renderer().render(counting, { templateId: t.id, meetingId, version: 2, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est pas un modèle de compte rendu') });
    expect(reads).toBe(0);
  });

  it('source d’élément refusée dans un modèle de compte rendu : publication refusée, rien publié', async () => {
    const dir = mkdtempSync(join(env.root, 'm-'));
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(dir, 'cr.docx'), [p('{{objet}} {{fuite}}'), '<w:sectPr/>'].join(''), 'X'), name: 'CR fuite' });
    const v = t.versions[0]!;
    await app.call('documents.setBindings', { versionId: v.id, bindings: [MINUTES_BINDINGS[1]!, { slot: 'fuite', kind: 'scalar', source: 'project.description', label: 'Projet — Description' }] });
    const val = await app.call('documents.validateBindings', { versionId: v.id });
    expect(val.valid).toBe(false);
    expect(val.issues.find((i) => i.slot === 'fuite')?.message).toMatch(/liste fermée/);
    await expect(app.call('documents.publishTemplateVersion', { versionId: v.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('liste de sources fermée') });
    expect((await app.call('documents.getTemplate', { templateId: t.id })).publishedVersion).toBeNull();
  });

  it('cr.* refusée dans un modèle ordinaire (rattaché à une méthode) : publication refusée avec un motif explicite', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const v = t.versions[0]!;
    const bindings = (NOTE_BINDINGS as unknown as Binding[]).map((b) => (b.slot === 'objectif' ? { ...b, source: 'cr.participants' } : b));
    await app.call('documents.setBindings', { versionId: v.id, bindings });
    const val = await app.call('documents.validateBindings', { versionId: v.id });
    expect(val.issues.filter((i) => i.slot === 'objectif').map((i) => i.message)).toEqual([expect.stringContaining('réservée aux modèles de compte rendu')]);
    await expect(app.call('documents.publishTemplateVersion', { versionId: v.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('rendu depuis la version publiée', () => {
  it('DOCX : rempli depuis la version 2 (ni brouillon ni version 1), participants publiés, lignes gardées ; égal à l’octet', async () => {
    const { meetingId, ref } = await meetingWithVersions();
    const t = await minutesTemplate('docx');
    const r = await renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'docx' });
    expect(r).toMatchObject({ extension: 'docx', templateName: 'CR Structure docx', templateVersion: 1 });
    expect(r.digest).toMatch(/^[0-9a-f]{8}$/);
    const xml = asText(r.bytes, 'docx');
    expect(xml).toContain(ref);
    expect(xml).toContain('SECONDEZQ première ligne');
    expect(xml).toMatch(/SECONDEZQ première ligne<\/w:t>(<\/w:r><w:r>)?(<w:rPr>.*?<\/w:rPr>)?<w:br\/>/);
    expect(xml).toContain('Alice Présente');
    expect(xml).toContain('ALP');
    for (const absent of ['PREMIEREZQ', 'BROUILLONZQ', 'VIVANTZQ']) expect(xml).not.toContain(absent);
    expect(r.report.missing).toEqual([]);
    // Reproductible à l'octet (l'empreinte du nom de la pièce en dépend).
    const again = await renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'docx' });
    expect(Buffer.from(again.bytes).equals(Buffer.from(r.bytes))).toBe(true);
    expect(again.digest).toBe(r.digest);
    // Version 1 : son propre contenu.
    const v1 = await renderer().render(reader, { templateId: t.id, meetingId, version: 1, format: 'docx' });
    expect(asText(v1.bytes, 'docx')).toContain('PREMIEREZQ');
    expect(v1.digest).not.toBe(r.digest);
    // Version non publiée : refus, jamais le brouillon.
    await expect(renderer().render(reader, { templateId: t.id, meetingId, version: 3, format: 'docx' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Rien n'est rangé dans la réunion.
    expect((await app.call('meetings.get', { meetingId })).attachments).toEqual([]);
  });

  it('ODT : rempli et relu ; format croisé refusé (pas de conversion DOCX ↔ ODT)', async () => {
    const { meetingId } = await meetingWithVersions();
    const t = await minutesTemplate('odt');
    const r = await renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'odt' });
    expect(r.extension).toBe('odt');
    const xml = asText(r.bytes, 'odt');
    expect(xml).toMatch(/SECONDEZQ première ligne<text:line-break\/>(<text:s[^>]*\/>)?SECONDEZQ deuxième ligne/);
    expect(xml).toContain('Alice Présente');
    expect(xml).not.toContain('BROUILLONZQ');
    await expect(renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('PDF sans LibreOffice : refusé (UNSUPPORTED), rien d’autre rendu à la place', async () => {
    const { meetingId } = await meetingWithVersions();
    const t = await minutesTemplate('docx');
    process.env[CONVERTER_ENV] = 'none';
    resetConverterCache();
    await expect(renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'pdf' })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
  });

  it.skipIf(!exigerLibreOffice(!!locateConverter().path, 'LibreOffice non trouvé par le convertisseur'))('PDF avec LibreOffice installé : conversion du rendu natif, empreinte du rendu natif', async () => {
    const { meetingId } = await meetingWithVersions();
    const t = await minutesTemplate('docx');
    const native = await renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'docx' });
    const pdf = await renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'pdf' });
    expect(pdf.extension).toBe('pdf');
    expect(Buffer.from(pdf.bytes).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdf.digest).toBe(native.digest);
  }, 180_000);

  it('compte qui ne lit pas la réunion : refusé par l’API, aucun fichier rendu', async () => {
    const { meetingId } = await meetingWithVersions();
    const t = await minutesTemplate('docx');
    const beta = (await app.call('projects.create', { name: 'Bêta', code: 'B', methodKey: NOTE_METHOD_KEY })).id;
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecteur', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: beta } });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'docx' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, meetingId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.sources', { usage: 'minutes', meetingId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('modèle DOCM : publication refusée et rendu refusé avant toute lecture de la réunion', async () => {
    const { meetingId } = await meetingWithVersions();
    const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.docm'), name: 'CR macros', metadata: 'keep', acceptActiveContent: true });
    expect(t.format).toBe('docm');
    const v = t.versions[0]!;
    const bindings: Binding[] = v.slots.map((s) =>
      s.kind === 'scalar'
        ? { slot: s.slot, kind: 'scalar', source: 'reunion.title', label: 'Réunion — Objet' }
        : { slot: s.slot, kind: 'list', typeKey: '@cr.sections', label: 'Sections', filter: 'all', columns: s.columns.map((c) => ({ column: c, source: 'title', label: 'Titre' })) },
    );
    await app.call('documents.setBindings', { versionId: v.id, bindings });
    await expect(app.call('documents.publishTemplateVersion', { versionId: v.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('documents.validateBindings', { versionId: v.id })).issues.map((i) => i.message).join(' ')).toMatch(/\.docx.*\.odt/);
    let reads = 0;
    const counting: MinutesMeetingReader = (id) => {
      reads++;
      return reader(id);
    };
    await expect(renderer().render(counting, { templateId: t.id, meetingId, version: 2, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('sans macros') });
    expect(reads).toBe(0);
  });
});

describe('catalogue, aperçu sur une réunion, modèle neutre', () => {
  it('documents.sources { usage: minutes } : liste fermée, sections et champs de la réunion (forme d’avant inchangée)', async () => {
    const { meetingId } = await meetingWithVersions();
    const bare = await app.call('documents.sources', { usage: 'minutes' });
    expect(bare).toMatchObject({ methodKey: '', typeKey: '' });
    expect(bare.lists.map((l) => l.typeKey)).toEqual(['@cr.sections']);
    const cat = await app.call('documents.sources', { usage: 'minutes', meetingId });
    const sources = cat.scalars.map((s) => s.source);
    expect(sources).toEqual(expect.arrayContaining(['cr.section.faits', 'reunion.fields.lieu', 'cr.participants']));
    expect(sources.some((s) => s.startsWith('doc.') || s.startsWith('stats.'))).toBe(false);
    expect((await app.call('documents.sources', { methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).typeKey).toBe('note');
  });

  it('aperçu sur une réunion : dernière version publiée par défaut, version choisie ; refusé pour un modèle ordinaire', async () => {
    const { meetingId, projectId } = await meetingWithVersions();
    const t = await minutesTemplate('docx');
    const pv = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, meetingId });
    expect(pv.mode).toBe('meeting');
    expect(pv.paragraphs.join('\n')).toContain('SECONDEZQ');
    expect(pv.paragraphs.join('\n')).not.toContain('BROUILLONZQ');
    const pv1 = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, meetingId, minutesVersion: 1 });
    expect(pv1.paragraphs.join('\n')).toContain('PREMIEREZQ');
    await expect(app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, meetingId, projectId })).rejects.toMatchObject({ code: 'VALIDATION' });
    const ordinary = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await expect(app.call('documents.previewTemplate', { versionId: ordinary.versions[0]!.id, meetingId })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('modèle neutre : ajouté par sa clé avec ses correspondances, publié sans méthode, rendu ; catalogue d’avant inchangé', async () => {
    const { meetingId, ref } = await meetingWithVersions();
    expect((await app.call('documents.library')).map((l) => l.key)).not.toContain(MINUTES_LIBRARY_KEY);
    const t = await app.call('documents.addFromLibrary', { libraryKey: MINUTES_LIBRARY_KEY });
    expect(t.versions[0]!.bindings.length).toBeGreaterThan(0);
    const published = await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    expect(published.publishedVersion).toBe(1);
    const r = await renderer().render(reader, { templateId: t.id, meetingId, version: 2, format: 'docx' });
    const xml = asText(r.bytes, 'docx');
    expect(xml).toContain(ref);
    expect(xml).toContain('Faits et échanges');
    expect(xml).toContain('SECONDEZQ deuxième ligne');
    expect(xml).not.toContain('BROUILLONZQ');
  });
});
