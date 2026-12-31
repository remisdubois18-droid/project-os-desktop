/** D-930, D-931 (UC-16, UC-25, UC-30) : fichiers et courriels glissés, sur l'API réelle (`invoke`, comme l'écran) et une base temporaire. */
import { readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ApiParams, ApiResult } from '../../src/core/contracts/api';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { DROPPED_EMPTY, DROPPED_TEXT_MAX, readDropped } from '../../src/core/documents/dropped';
import { hidesText } from '../../src/core/documents/mail';
import { PROGRAM_IMPORT_REFUSAL } from '../../src/core/documents/program-files';
import { courrielGlisse, CSV_JOINT, PDF_JOINT } from '../fixtures/courriel-glisse';
import { msgPiege } from '../fixtures/msg-piege';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

const bytes = (b: Buffer | string) => new Uint8Array(Buffer.from(b));
type Method = 'drop.read' | 'drop.place' | 'drop.inside';
/** Par la porte de l'écran : contrôle des paramètres et des chemins compris. */
async function screen<M extends Method>(app: BackendApp, method: M, params: ApiParams<M>): Promise<ApiResult<M>> {
  const r = await app.invoke(method, params);
  if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
  return r.data as ApiResult<M>;
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Dépôts' });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const task = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Valider le devis' });
  const def = (await app.call('projects.get', { id: project.id })).method.definition;
  const type = (trait: string) => def.objectTypes.find((t) => t.traits.includes(trait as never))!.key;
  const meeting = await app.call('meetings.schedule', { projectId: project.id, title: 'Point hebdomadaire', date: '2026-12-02' });
  return { app, project, task, meetingId: meeting.meeting.id, docType: type('document') };
}
const leftovers = () => readdirSync(tmpdir()).filter((n) => n.startsWith(`pos-depot-p${process.pid}-`));

describe('lecture d’un courriel glissé', () => {
  it('D-1398 : un courriel joint s’ouvre à son tour, sans espace ouvert et sans rien écrire ; une autre pièce ou un programme sont refusés comme avant', async () => {
    env = testEnv();
    const app = env.makeApp();
    const eml = bytes(courrielGlisse());
    const got = await screen(app, 'drop.inside', { name: 'Devis.eml', bytes: eml, piece: 4 });
    expect(got.fileName).toBe('message-5.eml');
    expect(readDropped(got.fileName, got.bytes).mail).not.toBeNull();
    await expect(screen(app, 'drop.inside', { name: 'Devis.eml', bytes: eml, piece: 3 })).rejects.toThrow(PROGRAM_IMPORT_REFUSAL);
    await expect(screen(app, 'drop.inside', { name: 'Devis.eml', bytes: eml, piece: 19 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(screen(app, 'drop.inside', { name: 'note.txt', bytes: bytes('x'), piece: 0 })).rejects.toThrow(/n’est pas un courriel/);
    expect(leftovers()).toEqual([]);
  });

  it('objet, expéditeur, date, texte et pièces ; noms nettoyés, programme refusé, image du texte dite', () => {
    const read = readDropped('Devis.eml', bytes(courrielGlisse()));
    expect(read).toMatchObject({ fileName: 'Devis.eml', refusal: null, mailProblem: null, mail: { subject: 'Devis à valider', from: 'Camille Martin <camille@exemple.invalid>', sentAt: '2026-12-01T08:30:00.000Z', text: 'Bonjour,\n\nVoici le devis à valider.', cut: false, more: 0 } });
    expect(read.mail!.pieces.map((p) => [p.fileName, p.inline, p.refusal])).toEqual([
      ['logo.png', true, null],
      ['devis.pdf', false, null],
      ['lots.csv', false, null],
      ['facture.pdf.exe', false, PROGRAM_IMPORT_REFUSAL],
      ['message-5.eml', false, null],
    ]);
  });

  it('message Outlook dont les pièces montrent toutes le même contenu : refusé sans remplir la mémoire ; le même, honnête, se lit', () => {
    expect(readDropped('a.msg', msgPiege(1, 4_000_000)).mail!.pieces.map((p) => p.size)).toEqual([4_000_000]);
    const trap = readDropped('a.msg', msgPiege(3000, 4_000_000));
    expect([trap.mail, trap.refusal, trap.mailProblem]).toEqual([null, null, expect.stringContaining('contenu plus grand que le fichier')]);
    // Pièces minuscules sur une longue chaîne : seuls les secteurs utiles sont suivis.
    const at = performance.now();
    expect(readDropped('a.msg', msgPiege(3000, 4_000_000, 100)).mail!.more).toBeGreaterThan(0);
    expect(performance.now() - at).toBeLessThan(5_000);
  });

  it('en-têtes : guillemet jamais refermé lu en une traversée ; nom de pièce en plusieurs morceaux recollé avant le contrôle des programmes', () => {
    const at = performance.now();
    readDropped('a.eml', bytes(`From: a@exemple.invalid\r\nContent-Type: text/plain; x="${'\\"'.repeat(1_000_000)}\r\n\r\nTexte`));
    expect(performance.now() - at).toBeLessThan(5_000);
    const named = (disposition: string) => readDropped('a.eml', bytes(['From: a@exemple.invalid', 'Content-Type: multipart/mixed; boundary=b', '', '--b', 'Content-Type: text/plain', '', 'Début', '--b', 'Content-Type: application/pdf', `Content-Disposition: attachment; ${disposition}`, '', 'x', '--b', 'Content-Type: text/plain', '', 'Suite', '--b--'].join('\r\n'))).mail!.pieces.map((p) => [p.fileName, p.refusal]);
    expect(named(`filename*0*=utf-8''Compte%20rendu%20d%C3; filename*1*=%A9taill%C3%A9; filename*2=" ; final.pdf"`)).toEqual([['Compte rendu détaillé ; final.pdf', null], ['texte-2.txt', null]]);
    expect(named('filename*0="facture.pdf"; filename*1=".exe"')[0]).toEqual(['facture.pdf.exe', PROGRAM_IMPORT_REFUSAL]);
  });

  it('texte caché d’un message HTML annoncé, texte trop long coupé', () => {
    const hidden = readDropped('a.eml', bytes(courrielGlisse({ plain: null, html: '<p>Visible</p><div style="display:none">Caché</div>' })));
    expect(hidden.mail!.text).toBe('[Ce message contient du texte caché, montré ici.]\nVisible\nCaché');
    expect(hidesText('<p>'.repeat(50_000) + '<'.repeat(200_000))).toBe(false);
    const long = readDropped('a.eml', bytes(courrielGlisse({ plain: 'x'.repeat(DROPPED_TEXT_MAX + 5) })));
    expect([long.mail!.text.length, long.mail!.cut]).toEqual([DROPPED_TEXT_MAX, true]);
  });

  it('message Outlook lu de même ; courriel illisible gardé comme fichier ; fichier vide ou programme refusé', () => {
    const msg = readDropped('message.msg', bytes(readFileSync(join(CORPUS_DIR, 'pieces', 'message.msg'))));
    expect(msg.mail).toMatchObject({ subject: 'Compte rendu du comité', sentAt: '2026-09-30T08:00:00.000Z', pieces: [{ index: 0, fileName: 'compte-rendu.pdf', size: 15, refusal: null }] });
    expect(readDropped('faux.msg', bytes('rien'))).toMatchObject({ refusal: null, mail: null, mailProblem: expect.stringContaining('pas un message Outlook') });
    expect(readDropped('vide.pdf', bytes('')).refusal).toBe(DROPPED_EMPTY);
    expect(readDropped('rapport.exe. ', bytes('MZ')).refusal).toBe(PROGRAM_IMPORT_REFUSAL);
    // Marque qui renverse la lecture : le vrai type se voit.
    expect(readDropped('rendu\u202efdp.docx', bytes('x')).fileName).toBe('rendufdp.docx');
  });
});

describe('entrée d’un fichier glissé', () => {
  it('pièces d’un courriel jointes à une tâche, octet pour octet ; aucun fichier provisoire ne reste', async () => {
    const { app, task } = await setup();
    const mail = { name: 'Devis.eml', bytes: bytes(courrielGlisse()) };
    await screen(app, 'drop.place', { ...mail, piece: 1, into: { kind: 'item', itemId: task.id } });
    await screen(app, 'drop.place', { ...mail, piece: 2, into: { kind: 'item', itemId: task.id } });
    expect(await screen(app, 'drop.place', { ...mail, into: { kind: 'item', itemId: task.id } })).toEqual({ fileName: 'Devis.eml', document: null });
    const { files } = await app.call('cardfile.list', { itemId: task.id });
    const content = (name: string) => readFileSync(files.find((f) => f.fileName === name)!.absolutePath!);
    expect(files.map((f) => f.fileName).sort()).toEqual(['Devis.eml', 'devis.pdf', 'lots.csv']);
    expect(content('devis.pdf')).toEqual(PDF_JOINT);
    expect(content('lots.csv').toString()).toBe(CSV_JOINT);
    expect(content('Devis.eml')).toEqual(courrielGlisse());
    expect(leftovers()).toEqual([]);
  });

  it('nouveau document, et pièce d’une réunion', async () => {
    const { app, project, meetingId, docType } = await setup();
    const placed = await screen(app, 'drop.place', { name: 'note.txt', bytes: bytes('Contenu'), into: { kind: 'document', projectId: project.id, typeKey: docType, title: 'Note reçue' } });
    const doc = await app.call('documents.get', { documentId: placed.document!.id });
    expect(doc.item.title).toBe('Note reçue');
    await screen(app, 'drop.place', { name: 'plan.txt', bytes: bytes('Plan'), into: { kind: 'meeting', meetingId } });
    const detail = await app.call('meetings.get', { meetingId });
    expect(detail.attachments.map((a) => a.fileName)).toEqual(['plan.txt']);
  });

  it('programme refusé partout, pièce refusée ou absente, projet clôturé : rien n’entre', async () => {
    const { app, project, task, meetingId, docType } = await setup();
    const exe = { name: 'outil.exe', bytes: bytes('MZ') };
    for (const into of [{ kind: 'item', itemId: task.id }, { kind: 'meeting', meetingId }, { kind: 'document', projectId: project.id, typeKey: docType, title: 'Outil' }] as const) {
      await expect(screen(app, 'drop.place', { ...exe, into })).rejects.toThrow(PROGRAM_IMPORT_REFUSAL);
    }
    const mail = { name: 'Devis.eml', bytes: bytes(courrielGlisse()), into: { kind: 'item', itemId: task.id } as const };
    await expect(screen(app, 'drop.place', { ...mail, piece: 3 })).rejects.toThrow(PROGRAM_IMPORT_REFUSAL);
    await expect(screen(app, 'drop.place', { ...mail, piece: 9 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Type refusé sur une fiche (ATQ-03) : la règle de la fiche vaut pour un fichier glissé.
    await expect(screen(app, 'drop.place', { name: 'disque.iso', bytes: bytes('x'), into: mail.into })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Le chemin d'un fichier du poste ne se donne pas ici.
    await expect(screen(app, 'drop.place', { ...mail, sourcePath: '/etc/hosts' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    const { project: now } = await app.call('projects.get', { id: project.id });
    await app.call('projects.close', { id: project.id, rev: now.rev, kind: 'approved', comment: 'Fin' });
    for (const into of [mail.into, { kind: 'meeting', meetingId }, { kind: 'document', projectId: project.id, typeKey: docType, title: 'Note' }] as const) {
      await expect(screen(app, 'drop.place', { name: 'note.txt', bytes: bytes('x'), into })).rejects.toThrow();
    }
    expect((await app.call('cardfile.list', { itemId: task.id })).files).toEqual([]);
    expect(leftovers()).toEqual([]);
  });
});
