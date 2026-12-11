/**
 * CR-MODELE étape 2 (UC-32, UC-23, UC-25 ; D-282, D-284, CH-312) — export du compte rendu avec le modèle de l'organisation,
 * sur l'API réelle (SQLite temporaire) :
 * - parcours de Léa : importer le modèle, le publier, créer le Word avec le modèle, l'exporter (pièce rangée, fichier choisi, ODT,
 *   PDF seulement si LibreOffice est présent) ;
 * - R1 : compte qui lit les modèles de tout l'espace mais pas la réunion → `FORBIDDEN` (aperçu, export) ;
 * - R2 : version 1 du modèle publiée, version 2 en brouillon → le rendu prend la version 1 ;
 * - R3 : l'export lit la réunion par `ctx.app.call('meetings.get', …)` (refus propagé, rien rangé) ;
 * - R5 : libellé de `cr.meetingType` quand le type a changé après la publication ;
 * - les anciens exports (HTML, Word simple) restent inchangés.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, locateConverter, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { exportMinutes } from '../../src/backend/modules/meetings/minutes-export';
import type { ModuleContext } from '../../src/backend/modules/types';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { contentXml, readZipPart, tp, writeOdt } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const savedConverter = process.env[CONVERTER_ENV];
const WS = { kind: 'workspace' } as const;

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

/** Réunion avec une version publiée (et ses participants) ; `meetingType` facultatif à la création. */
async function meetingPublished(notes = 'PREMIEREZQ ligne un\nPREMIEREZQ ligne deux') {
  const projectId = (await app.call('projects.create', { name: 'Projet Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const m = await app.call('meetings.schedule', { projectId, title: 'Revue mensuelle', date: '2026-11-02' });
  const meetingId = m.meeting.id;
  await app.call('meetings.addParticipant', { meetingId, name: 'Alice Présente', attendance: 'present' });
  await app.call('meetings.updateNotes', { meetingId, generalNotes: notes });
  await app.call('meetings.generateMinutes', { meetingId });
  await app.call('meetings.publishMinutes', { meetingId });
  return { projectId, meetingId, ref: m.meeting.ref };
}

const BINDINGS: Binding[] = [
  { slot: 'ref', kind: 'scalar', source: 'reunion.ref', label: 'Réunion — Référence' },
  { slot: 'objet', kind: 'scalar', source: 'reunion.title', label: 'Réunion — Objet' },
  { slot: 'participants', kind: 'scalar', source: 'cr.participants', label: 'Compte rendu — Participants' },
  { slot: 'faits', kind: 'scalar', source: 'cr.section.faits', label: 'Compte rendu — Faits' },
  { slot: 'version', kind: 'scalar', source: 'cr.version', label: 'Compte rendu — Version' },
  { slot: 'type', kind: 'scalar', source: 'cr.meetingType', label: 'Compte rendu — Type de réunion' },
];
const body = (marker: string) => [p(`${marker} {{ref}} — {{objet}}`), p('Participants : {{participants}}'), p('Faits : {{faits}}'), p('Version {{version}} — {{type}}'), '<w:sectPr/>'].join('');
const odtBody = (marker: string) => [tp(`${marker} {{ref}} — {{objet}}`), tp('Participants : {{participants}}'), tp('Faits : {{faits}}'), tp('Version {{version}} — {{type}}')].join('');

async function importMinutesTemplate(format: 'docx' | 'odt', name: string, marker = 'MODELE') {
  const dir = mkdtempSync(join(env.root, 'modele-'));
  const sourcePath = format === 'docx' ? writeDocx(join(dir, 'cr.docx'), body(marker), 'Compte rendu') : writeOdt(join(dir, 'cr.odt'), { content: contentXml(odtBody(marker)) });
  const t = await app.call('documents.importTemplate', { sourcePath, name });
  // Emplacements ajoutés par le fichier d'essai (ex. `reference` des fichiers ODT d'essai) : liés à la référence de la réunion.
  const extra: Binding[] = t.versions[0]!.slots.filter((x) => !BINDINGS.some((b) => b.slot === x.slot)).map((x) => ({ slot: x.slot, kind: 'scalar', source: 'reunion.ref', label: 'Réunion — Référence' }));
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: [...BINDINGS, ...extra] });
  return t;
}
async function publishedTemplate(format: 'docx' | 'odt', name: string, marker = 'MODELE') {
  const t = await importMinutesTemplate(format, name, marker);
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}
const read = (file: string, format: 'docx' | 'odt') => (format === 'docx' ? readPart(file) : readZipPart(file, 'content.xml'));

describe('parcours de Léa : importer le modèle, le publier, créer le Word, l’exporter', () => {
  it('Word avec le modèle : pièce rangée (nom avec code), une seule par version, modèle et contenu ; fichier choisi hors de l’espace', async () => {
    const { meetingId, ref } = await meetingPublished();
    const t = await publishedTemplate('docx', 'CR Structure');
    const r = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' });
    expect(r.written).toBeNull();
    expect(r.fileName).toMatch(new RegExp(`^CR-${ref}-v1-CR Structure-m1-[0-9a-f]{8}\\.docx$`));
    expect(r.attachment!.fileName).toBe(r.fileName);
    expect(r.attachment!.file.state).toBe('available');
    const xml = read(r.attachment!.absolutePath, 'docx');
    for (const wanted of ['MODELE', ref, 'Revue mensuelle', 'Alice Présente', 'PREMIEREZQ ligne un']) expect(xml).toContain(wanted);
    // Une seule pièce : le second export rend la première.
    const again = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' });
    expect(again.attachment!.id).toBe(r.attachment!.id);
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(1);
    // Fichier choisi : écrit hors de l'espace, sans pièce jointe de plus.
    const out = join(env.root, 'sortie');
    mkdirSync(out);
    const targetPath = join(out, 'cr.docx');
    const w = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx', targetPath });
    expect(w.attachment).toBeNull();
    expect(w.written).toMatchObject({ path: targetPath, replaced: false });
    expect(read(targetPath, 'docx')).toContain('PREMIEREZQ ligne un');
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(1);
    // Un chemin dans l'espace reste refusé (R-41), avec le modèle comme sans.
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx', targetPath: join(env.workspacesDir, 'ws', 'cr.docx') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('ODT avec un modèle ODT ; format croisé, HTML et version non publiée refusés', async () => {
    const { meetingId, ref } = await meetingPublished();
    const t = await publishedTemplate('odt', 'CR ODT');
    const r = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'odt' });
    expect(r.fileName).toMatch(new RegExp(`^CR-${ref}-v1-CR ODT-m1-[0-9a-f]{8}\\.odt$`));
    const xml = read(r.attachment!.absolutePath, 'odt');
    expect(xml).toContain('Alice Présente');
    expect(xml).toMatch(/PREMIEREZQ ligne un<text:line-break\/>(<text:s[^>]*\/>)?PREMIEREZQ ligne deux/);
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'html' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 2, templateId: t.id, format: 'odt' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(1);
  });

  it('modèle ordinaire (rattaché à une méthode) : export refusé, rien rangé', async () => {
    const { meetingId } = await meetingPublished();
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('meetings.get', { meetingId })).attachments).toEqual([]);
  });

  it('PDF : avec LibreOffice, un vrai PDF rangé ; sans, UNSUPPORTED et rien rangé', async () => {
    const { meetingId } = await meetingPublished();
    const t = await publishedTemplate('docx', 'CR Structure');
    if (locateConverter().path) {
      const r = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'pdf' });
      expect(r.fileName).toMatch(/\.pdf$/);
      expect(readFileSync(r.attachment!.absolutePath).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    }
    process.env[CONVERTER_ENV] = 'none';
    resetConverterCache();
    const before = (await app.call('meetings.get', { meetingId })).attachments.length;
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'pdf' })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(before);
  }, 180_000);

  it('exports sans modèle inchangés : HTML et Word simples, mêmes noms', async () => {
    const { meetingId, ref } = await meetingPublished();
    const html = await app.call('meetings.exportMinutes', { meetingId, version: 1 });
    const docx = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx' });
    expect([html.fileName, docx.fileName]).toEqual([`CR-${ref}-v1.html`, `CR-${ref}-v1.docx`]);
  });
});

describe('R2 : la version publiée du modèle sert, jamais le brouillon', () => {
  it('version 1 publiée, version 2 en brouillon : rendu et nom de la version 1 ; une fois publiée, nouvelle pièce, l’ancienne intacte', async () => {
    const { meetingId } = await meetingPublished();
    const t = await publishedTemplate('docx', 'CR Structure', 'UNZQ');
    const dir = mkdtempSync(join(env.root, 'v2-'));
    const draft = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: writeDocx(join(dir, 'cr2.docx'), body('DEUXZQ'), 'Compte rendu') });
    const draftVersion = draft.versions.find((v) => v.version === 2)!;
    await app.call('documents.setBindings', { versionId: draftVersion.id, bindings: BINDINGS });
    const first = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' });
    expect(first.fileName).toContain('-m1-');
    const xml = read(first.attachment!.absolutePath, 'docx');
    expect(xml).toContain('UNZQ');
    expect(xml).not.toContain('DEUXZQ');
    await app.call('documents.publishTemplateVersion', { versionId: draftVersion.id });
    const second = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' });
    expect(second.fileName).toContain('-m2-');
    expect(second.attachment!.id).not.toBe(first.attachment!.id);
    expect(read(second.attachment!.absolutePath, 'docx')).toContain('DEUXZQ');
    expect(read(first.attachment!.absolutePath, 'docx')).toContain('UNZQ');
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(2);
  });

  it('deux modèles de même nom : deux pièces, jamais confondues', async () => {
    const { meetingId } = await meetingPublished();
    const a = await publishedTemplate('docx', 'CR Structure', 'AZQ');
    const b = await publishedTemplate('docx', 'CR Structure', 'BZQ');
    const ra = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: a.id, format: 'docx' });
    const rb = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: b.id, format: 'docx' });
    expect(ra.fileName).not.toBe(rb.fileName);
    expect(read(rb.attachment!.absolutePath, 'docx')).toContain('BZQ');
  });
});

describe('R1 : droits de lecture de la réunion', () => {
  it('compte qui lit les modèles de tout l’espace mais pas la réunion : aperçu et export refusés (FORBIDDEN), rien rangé', async () => {
    const { meetingId } = await meetingPublished();
    const t = await publishedTemplate('docx', 'CR Structure');
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const permissions: AccessPermission[] = [{ grant: { kind: 'group', group: 'templates', nature: 'read' }, scope: WS }];
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecteur des modèles', permissions });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: lou.id });
    // Il lit bien les modèles de tout l'espace…
    expect((await app.call('documents.listTemplates', {})).map((x) => x.id)).toContain(t.id);
    // … mais ni l'aperçu sur la réunion ni l'export ne lui donnent la réunion.
    await expect(app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, meetingId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: owner });
    expect((await app.call('meetings.get', { meetingId })).attachments).toEqual([]);
  });
});

describe('R3 : la lecture de la réunion passe par ctx.app.call', () => {
  it('refus de `meetings.get` propagé tel quel, rien rangé ni écrit', async () => {
    const { meetingId } = await meetingPublished();
    const t = await publishedTemplate('docx', 'CR Structure');
    const session = (app as unknown as { session: WorkspaceSession }).session;
    const calls: string[] = [];
    const ctx = {
      requireSession: () => session,
      app: {
        call: async (method: string) => {
          calls.push(method);
          if (method === 'meetings.get') throw Object.assign(new Error('refus'), { code: 'FORBIDDEN' });
          throw new Error(`appel inattendu : ${method}`);
        },
      },
    } as unknown as ModuleContext;
    await expect(exportMinutes(ctx, { meetingId, version: 1, templateId: t.id, format: 'docx' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(calls).toEqual(['meetings.get']);
    expect((await app.call('meetings.get', { meetingId })).attachments).toEqual([]);
    // Même refus avec un fichier choisi : rien n'est écrit à l'emplacement demandé (relecture C de l'étape 2, R3).
    const targetPath = join(mkdtempSync(join(env.root, 'r3-')), 'cr.docx');
    await expect(exportMinutes(ctx, { meetingId, version: 1, templateId: t.id, format: 'docx', targetPath })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(targetPath)).toBe(false);
  });
});

describe('R5 : libellé du type de réunion quand le type a changé après la publication', () => {
  it('cr.meetingType : libellé du type inchangé ; type changé après la publication → clé du type de la version, jamais le libellé du nouveau type', async () => {
    const def = noteMethod() as ReturnType<typeof noteMethod> & { modules?: Record<string, unknown> };
    def.key = 'test.crtypes';
    def.name = 'Méthode à deux types de réunion';
    const sections = [{ key: 'participants', kind: 'participants', title: 'Participants' }, { key: 'faits', kind: 'facts', title: 'Faits' }];
    def.modules = { ...(def.modules ?? {}), meetings: { meetingTypes: [{ key: 'copil', label: 'Comité de pilotage', sections }, { key: 'point', label: 'Point rapide', sections }] } };
    await app.call('methods.importDefinition', { definition: def });
    const projectId = (await app.call('projects.create', { name: 'Projet Bêta', code: 'BET', methodKey: def.key })).id;
    const m = await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2026-11-03', meetingType: 'copil' });
    const meetingId = m.meeting.id;
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'TYPEZQ' });
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    const t = await publishedTemplate('docx', 'CR Structure');
    const same = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' });
    expect(read(same.attachment!.absolutePath, 'docx')).toContain('Comité de pilotage');
    await app.call('meetings.setMeetingType', { meetingId, meetingType: 'point' });
    const changed = await app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'docx' });
    const xml = read(changed.attachment!.absolutePath, 'docx');
    // Jamais le libellé du nouveau type de la réunion pour une version publiée avec l'ancien.
    expect(xml).not.toContain('Point rapide');
    // Limite connue (R5, à confirmer) : la version publiée ne garde que la CLÉ de son type ; le libellé d'un type qui n'est plus
    // celui de la réunion n'est pas disponible dans `meetings.get` : le rendu donne la clé, jamais le libellé d'un autre type.
    expect(xml).toContain('>copil<');
  });
});
