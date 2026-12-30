/**
 * D-1249 : un fichier Word, Excel, PowerPoint, OpenDocument ou PDF produit par l'application porte une marque quand son texte reprend un
 * passage écrit par une IA (proposition acceptée, champ rempli par l'assistant, résumé d'un compte rendu) ; sinon il n'en porte aucune.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { olderMinutesFiles } from '../../src/backend/modules/meetings/minutes-export';
import { ZipReader } from '../../src/backend/util/zip';
import { AI_SOURCE_TYPE } from '../../src/core/documents/ai-mark';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { plainPdf } from '../helpers/plain-pdf';

const VIEW = 'actions_detail';
const TITLE = 'Préparer la salle et le matériel de la réunion de lancement';
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let out: string;

const part = (path: string, name: string) => {
  const zip = ZipReader.open(path);
  try {
    const entry = zip.find(name);
    return entry ? zip.read(entry).toString('utf8') : null;
  } finally {
    zip.close();
  }
};
const markOf = (path: string) => (/\.od.$/.test(path) ? (part(path, 'meta.xml')?.includes(AI_SOURCE_TYPE) ?? false) : path.endsWith('.pdf') ? readFileSync(path).includes(AI_SOURCE_TYPE) : (part(path, 'docProps/custom.xml')?.includes(AI_SOURCE_TYPE) ?? false));
const view = async (format: 'xlsx' | 'ods' | 'pdf', name = `liste.${format}`) => {
  await app.call('documents.exportView', { projectId, viewKey: VIEW, format, targetPath: join(out, name) });
  return markOf(join(out, name));
};
const accepted = async (payload: { title: string; fields?: Record<string, unknown> }, sourceKind = 'ai') => {
  const p = await app.call('proposals.create', { projectId, sourceKind, targetTypeKey: 'action', payload } as never);
  return (await app.call('proposals.accept', { id: (p as { id: string }).id })).item!;
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ printer: { htmlToPdf: async () => plainPdf() } });
  out = join(env.root, 'sortie');
  mkdirSync(out);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = noteMethod();
  def.views.push({ key: VIEW, label: 'Actions détaillées', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'description'] });
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Essai', code: 'ESS', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => env.cleanup());

describe('résumé d’une IA dans un compte rendu', () => {
  it('Word : marqué, égal à l’octet d’une fois à l’autre ; sans ce résumé, aucune marque', async () => {
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
    const publish = async (name: string) => {
      const v = await app.call('meetings.publishMinutes', { meetingId, ...(name === 'v2' ? { reason: 'Résumé ajouté' } : {}) });
      const target = (n: string) => join(out, `${n}.docx`);
      for (const n of [name, `${name}-bis`]) await app.call('meetings.exportMinutes', { meetingId, version: v.version, format: 'docx', targetPath: target(n) } as never);
      expect(readFileSync(target(name))).toEqual(readFileSync(target(`${name}-bis`)));
      return markOf(target(name));
    };
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Le budget est tenu, la livraison reste à confirmer.' });
    await app.call('meetings.generateMinutes', { meetingId });
    expect(await publish('v1')).toBe(false);
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'ia' });
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: '_resume_ia', body: 'Le comité retient deux livraisons, la seconde après la recette.' }] });
    expect(await publish('v2')).toBe(true);
  });
});

describe('compte rendu déjà rangé avec la réunion', () => {
  it('avant la mise à jour, sans la marque : reconnu, aucune seconde pièce', async () => {
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'ia' });
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: '_resume_ia', body: 'Le comité retient deux livraisons, la seconde après la recette.' }] });
    await app.call('meetings.publishMinutes', { meetingId });
    const version = (await app.call('meetings.get', { meetingId })).minutesVersions[0]!;
    const before = join(out, 'CR.docx');
    writeFileSync(before, olderMinutesFiles(app.currentSession!, version)[0]!);
    expect(markOf(before)).toBe(false);
    const piece = await app.call('meetings.addAttachment', { meetingId, sourcePath: before });
    const again = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx' });
    expect(again.attachment?.id).toBe(piece.id);
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(1);
  });
});

describe('proposition d’une IA acceptée', () => {
  it('Excel, OpenDocument et PDF d’une liste : marqués ; la même liste écrite à la main ne l’est pas', async () => {
    const byHand = await app.call('items.create', { projectId, typeKey: 'action', title: 'Commander les badges pour les invités du lancement' });
    for (const format of ['xlsx', 'ods', 'pdf'] as const) expect(await view(format, `main.${format}`), format).toBe(false);
    expect(part(join(out, 'main.xlsx'), 'docProps/custom.xml')).toBeNull();
    const item = await accepted({ title: TITLE });
    for (const format of ['xlsx', 'ods', 'pdf'] as const) expect(await view(format), format).toBe(true);
    // Titre récrit par la personne : le fichier ne reprend plus rien de l'IA.
    await app.call('items.update', { id: item.id, rev: item.rev, title: 'Salle du lancement' });
    expect(await view('xlsx', 'recrit.xlsx')).toBe(false);
    expect(byHand.title).toContain('badges');
  });

  it('une proposition d’une autre source, en attente ou refusée ne marque rien ; le titre rappelé par une modification non plus', async () => {
    await accepted({ title: TITLE }, 'extension');
    const waiting = (await app.call('proposals.create', { projectId, sourceKind: 'ai', targetTypeKey: 'action', payload: { title: TITLE } } as never)) as { id: string };
    expect(await view('xlsx', 'attente.xlsx')).toBe(false);
    await app.call('proposals.reject', { id: waiting.id });
    const mine = await app.call('items.create', { projectId, typeKey: 'action', title: 'Commander les badges pour les invités du lancement' });
    const change = (await app.call('proposals.create', { projectId, sourceKind: 'ai', kind: 'update', itemId: mine.id, baseRev: mine.rev, payload: { fields: { description: 'Voir avec l’accueil.' } } } as never)) as { id: string };
    await app.call('proposals.accept', { id: change.id });
    expect(await view('xlsx', 'refus.xlsx')).toBe(false);
  });

  it('page Word : marquée à la création, à l’enregistrement, à l’export OpenDocument et PDF', async () => {
    await accepted({ title: TITLE });
    const typeKey = 'note';
    const plain = await app.call('documents.createPage', { projectId, typeKey, title: 'Notes', blocks: [{ kind: 'text', text: 'Rien d’une IA ici, seulement ma phrase.' }] } as never);
    const page = await app.call('documents.createPage', { projectId, typeKey, title: 'Lancement', blocks: [{ kind: 'text', text: `À faire : ${TITLE}.` }] } as never);
    const id = (d: unknown) => (d as { item: { id: string } }).item.id;
    const copy = async (documentId: string, format: string, name: string) => {
      await app.call('documents.exportNative', { documentId, format, targetPath: join(out, name) } as never);
      return markOf(join(out, name));
    };
    expect(await copy(id(plain), 'docx', 'sans.docx')).toBe(false);
    for (const format of ['docx', 'odt', 'pdf']) expect(await copy(id(page), format, `avec.${format}`), format).toBe(true);
    // Phrase ajoutée dans une page déjà là.
    await app.call('documents.saveNativeVersion', { documentId: id(plain), baseVersion: 1, blocks: [{ kind: 'text', text: `${TITLE} (à revoir)` }] } as never);
    expect(await copy(id(plain), 'docx', 'ajout.docx')).toBe(true);
    // Déjà marquée, puis récrite : la marque reste, la personne la retire dans les propriétés du fichier.
    await app.call('documents.saveNativeVersion', { documentId: id(plain), baseVersion: 2, blocks: [{ kind: 'text', text: 'Tout est récrit.' }] } as never);
    expect(await copy(id(plain), 'docx', 'recrite.docx')).toBe(true);
  });

  it('rapport d’un point (Word) et diaporama (PowerPoint)', async () => {
    const simple = (await app.call('projects.create', { name: 'Point', methodKey: 'builtin.simple' })).id;
    const report = await app.call('report.create', { projectId: simple, reportDate: '2026-11-01', weather: 'good', weatherNote: '' });
    const make = async (name: string) => {
      const p = { projectId: simple, reportId: report.id, targetPath: join(out, name) };
      await (name.endsWith('.pptx') ? app.call('report.exportDeck', p) : app.call('report.exportWord', p));
      return markOf(join(out, name));
    };
    for (const name of ['avant.docx', 'avant.pptx']) expect(await make(name), name).toBe(false);
    const p = (await app.call('proposals.create', { projectId: simple, sourceKind: 'ai', targetTypeKey: 'action', payload: { title: TITLE, fields: { echeance: '2020-01-06' } } } as never)) as { id: string };
    await app.call('proposals.accept', { id: p.id });
    const late = await app.call('report.create', { projectId: simple, reportDate: '2026-11-19', weather: 'bad', weatherNote: '' });
    report.id = late.id;
    for (const name of ['apres.docx', 'apres.pptx']) expect(await make(name), name).toBe(true);
  });
});
