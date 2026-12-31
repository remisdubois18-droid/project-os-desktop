/** D-1398 : un message Outlook joint à un autre se lit directement : recomposé en courriel ordinaire, avec ses pièces et ses propres messages joints. */
import { describe, expect, it } from 'vitest';
import { droppedContent, isMailPiece, readDropped } from '../../src/core/documents/dropped';
import { composeEml } from '../../src/core/documents/eml';
import { parseMail } from '../../src/core/documents/mail';
import { openInside, readDrop, type DropCall } from '../../src/renderer/components/drop/drop-plan';
import { writeCfb } from '../fixtures/formats/cfb-writer';
import { deepest, joined, messageTransfere as outer, text } from '../fixtures/message-outlook-joint';

const reading = ((m: string, p: { name: string; bytes: Uint8Array; piece?: number }) => {
  if (m === 'drop.read') return Promise.resolve(readDropped(p.name, p.bytes));
  const { fileName, content } = droppedContent(p.name, p.bytes, p.piece);
  return Promise.resolve({ fileName, bytes: content });
}) as unknown as DropCall;

describe('message Outlook joint à un autre', () => {
  it('devient une pièce qui se lit : expéditeur, destinataires, date, texte et pièces', () => {
    const read = readDropped('Transfert.msg', outer);
    expect(read.mail!.pieces.map((p) => [p.fileName, p.refusal, isMailPiece(p)])).toEqual([
      ['Devis révisé _ lot n° 2.eml', null, true],
      ['note.txt', null, false],
    ]);
    const got = droppedContent('Transfert.msg', outer, 0);
    const mail = readDropped(got.fileName, got.content);
    expect(mail).toMatchObject({ refusal: null, mailProblem: null });
    expect(mail.mail).toMatchObject({ subject: 'Devis révisé : lot n° 2', from: 'Camille Martin <camille@exemple.invalid>', to: 'Zoé Vasseur <zoe@exemple.invalid>', sentAt: '2026-11-30T09:15:00.000Z' });
    // Le texte ne ferme pas le courriel et n'y ajoute aucun en-tête.
    expect(mail.mail!.text).toBe('Bonjour,\n\nVoici le devis révisé. À bientôt.\n.\n--=_message_1\nBcc: autre@exemple.invalid');
    expect(mail.mail!.pieces.map((p) => p.fileName)).toEqual(['détail (v2).txt', 'Tout premier message.eml']);
    expect(Buffer.from(droppedContent(got.fileName, got.content, 0).content).toString()).toBe('Ligne 1');
  });

  it('« Lire ce courriel » ouvre un courriel après l’autre, jusqu’au premier', async () => {
    let files = await readDrop([{ name: 'Transfert.msg', size: outer.length, folder: false, arrayBuffer: () => Promise.resolve(outer.slice().buffer) }], reading);
    const subjects = [files[0]!.read!.mail!.subject];
    for (;;) {
      const piece = files[0]!.read!.mail!.pieces.find(isMailPiece);
      if (!piece) break;
      files = await openInside(files[0]!, piece.index, reading);
      subjects.push(files[0]!.read!.mail!.subject);
    }
    expect(subjects).toEqual(['TR: Devis révisé', 'Devis révisé : lot n° 2', 'Tout premier message']);
    expect(files[0]!.read!.mail).toMatchObject({ from: 'Dora', text: 'Le début de l’histoire.' });
  });

  it('un message joint sans contenu reste refusé avec la marche à suivre ; trop de messages l’un dans l’autre ne se lisent pas plus loin', () => {
    const empty = readDropped('a.msg', writeCfb([text('0037', 'Objet'), joined(0, [])]));
    expect(empty.mail!.pieces[0]).toMatchObject({ refusal: expect.stringContaining('ouvrez-le dans Outlook') });
    let nest = deepest;
    for (let k = 0; k < 20; k++) nest = [text('0037', `Niveau ${k}`), text('1000', 'x'), joined(0, nest)];
    const read = readDropped('b.msg', writeCfb([text('0037', 'Dehors'), joined(0, nest)]));
    expect(read.mail!.pieces[0]).toMatchObject({ fileName: 'Niveau 19.eml', refusal: null });
  });

  it('une pièce que le message ne porte pas garde son nom, son rang et son refus', () => {
    const linked = { name: '__attach_version1.0_#00000000', children: [text('3707', 'plan partagé.pdf')] };
    const kept = { name: '__attach_version1.0_#00000001', children: [text('3707', 'note.txt'), { name: '__substg1.0_37010102', data: new Uint8Array([65]) }] };
    const outside = writeCfb([text('0037', 'Dehors'), joined(0, [text('0037', 'Dedans'), text('1000', 'x'), linked, kept, joined(2, [], 'Perdu')])]);
    const got = droppedContent('a.msg', outside, 0);
    expect(readDropped(got.fileName, got.content).mail!.pieces.map((p) => [p.fileName, p.refusal])).toEqual([
      ['plan partagé.pdf', expect.stringContaining('ne contient pas cette pièce')],
      ['note.txt', null],
      ['Perdu.eml', expect.stringContaining('ouvrez-le dans Outlook')],
    ]);
    expect([...droppedContent(got.fileName, got.content, 1).content]).toEqual([65]);
    expect(() => droppedContent(got.fileName, got.content, 0)).toThrow('ne contient pas cette pièce');
  });

  it('un objet ou un nom écrit pour ajouter un en-tête n’en ajoute aucun', () => {
    const evil = composeEml({ from: 'Paul\r\nBcc: x@exemple.invalid <p@exemple.invalid>', to: '', cc: '', date: 'hier', subject: 'Objet\r\nX-Autre: 1\r\n\r\n<b>', text: 'Bonjour', html: null }, [{ name: 'a"\r\nX: 1.txt', type: 'text/plain\r\nX: 2', content: new Uint8Array([65]), outlook: false }], 1);
    const raw = Buffer.from(evil).toString();
    expect(raw.split('\r\n').filter((l) => /^(Bcc|X-Autre|X|Date):/i.test(l))).toEqual([]);
    const mail = parseMail(evil);
    expect(mail).toMatchObject({ subject: 'Objet X-Autre: 1 <b>', text: 'Bonjour' });
    expect(mail.attachments).toHaveLength(1);
  });
});
