/** Courriels reçus (D-1269) : jeux de caractères d'un message Outlook, adresse interne d'Exchange, en-têtes accentués sans codage. */
import { describe, expect, it } from 'vitest';
import { snippetOf } from '../../src/backend/modules/connectors/mail-wire';
import { parseMail } from '../../src/core/documents/mail';
import { parseMsg } from '../../src/core/documents/msg';
import { utf16le, writeCfb } from '../fixtures/formats/cfb-writer';

const unicode = (id: string, value: string) => ({ name: `__substg1.0_${id}001F`, data: utf16le(value) });
const bytes = (id: string, type: '001E' | '0102', data: Uint8Array) => ({ name: `__substg1.0_${id}${type}`, data });
/** Propriétés fixes : étiquette → nombre. */
function fixed(values: Record<number, number>) {
  const data = new Uint8Array(32 + 16 * Object.keys(values).length);
  const v = new DataView(data.buffer);
  Object.entries(values).forEach(([tag, n], k) => {
    v.setUint32(32 + 16 * k, Number(tag), true);
    v.setUint32(40 + 16 * k, n, true);
  });
  return { name: '__properties_version1.0', data };
}
const MESSAGE_PAGE = 0x3ffd0003;
const INTERNET_PAGE = 0x3fde0003;
const LANGUAGE = 0x3ff10003;
/** « Привет » en Windows-1251 et « 會議 » en Big5, écrits octet par octet : aucun codeur de ces pages n'est livré avec Node. */
const PRIVET = Uint8Array.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]);
const HUIYI = Uint8Array.from([0xb7, 0x7c, 0xc4, 0xb3]);

describe('message Outlook', () => {
  const html = (page: number, body: Uint8Array) => parseMsg(writeCfb([fixed({ [INTERNET_PAGE]: page }), unicode('0037', 'Objet'), bytes('1013', '0102', body)])).text;

  it('corps HTML seul : lu dans le jeu annoncé par la page, sinon par le message', () => {
    expect(html(65001, Buffer.from('<p>Réunion reportée</p>', 'utf8'))).toBe('Réunion reportée');
    expect(html(28591, Buffer.from('<p>Réunion reportée</p>', 'latin1'))).toBe('Réunion reportée');
    expect(html(1252, Buffer.concat([Buffer.from('<meta http-equiv="Content-Type" content="text/html; charset=windows-1251"><p>'), PRIVET, Buffer.from('</p>')]))).toBe('Привет');
    expect(html(1251, Buffer.concat([Buffer.from('<meta charset="inconnu"><p>'), PRIVET, Buffer.from('</p>')]))).toBe('Привет');
  });

  it('partie texte faite d’espaces : le HTML porte le message', () => {
    const lu = parseMsg(writeCfb([fixed({ [INTERNET_PAGE]: 65001 }), unicode('0037', 'Objet'), unicode('1000', ' \r\n '), bytes('1013', '0102', Buffer.from('<p>Réunion reportée</p>', 'utf8'))]));
    expect([lu.text, lu.fromHtml]).toEqual(['Réunion reportée', true]);
  });
  it('textes sur huit bits : page de codes du message, sinon celle de sa langue, sinon celle annoncée à Internet, sinon celle de Windows en Europe', () => {
    const subject = (pages: Record<number, number>, data: Uint8Array) => parseMsg(writeCfb([fixed(pages), bytes('0037', '001E', data)])).subject;
    expect(subject({ [MESSAGE_PAGE]: 1251, [INTERNET_PAGE]: 28591 }, PRIVET)).toBe('Привет');
    // Message écrit en français, en réponse à un message en russe.
    expect(subject({ [LANGUAGE]: 1036, [INTERNET_PAGE]: 1251 }, Buffer.from('Réunion', 'latin1'))).toBe('Réunion');
    expect(subject({ [INTERNET_PAGE]: 950 }, HUIYI)).toBe('會議');
    expect(subject({ [INTERNET_PAGE]: 20127 }, Buffer.from('Réunion', 'latin1'))).toBe('Réunion');
    expect(subject({ [INTERNET_PAGE]: 65001 }, Buffer.from('Réunion', 'utf8'))).toBe('Réunion');
    // Page inconnue ou qui n'existe pas : repli, jamais un refus.
    expect(subject({ [MESSAGE_PAGE]: 28602 }, Buffer.from('Réunion', 'latin1'))).toBe('Réunion');
    expect(parseMsg(writeCfb([bytes('0037', '001E', Buffer.from('Réunion', 'latin1'))])).subject).toBe('Réunion');
  });

  it('expéditeur interne d’Exchange : son nom seul, ou sa vraie adresse quand le message la porte', () => {
    const inner = '/O=ORGANISATION/OU=GROUPE/CN=RECIPIENTS/CN=MARTIN.C';
    const from = (...more: Parameters<typeof unicode>[]) => parseMsg(writeCfb([unicode('0C1A', 'Camille Martin'), ...more.map((m) => unicode(...m))])).from;
    expect(from(['0C1F', inner])).toBe('Camille Martin');
    expect(from(['0C1F', inner], ['5D01', 'camille@exemple.invalid'])).toBe('Camille Martin <camille@exemple.invalid>');
    expect(from(['0C1F', 'camille@exemple.invalid'], ['5D01', inner.toLowerCase()])).toBe('Camille Martin <camille@exemple.invalid>');
  });
});

it('courriel glissé : objet et expéditeur accentués sans codage, en UTF-8 ou en ISO-8859-1', () => {
  const eml = 'From: Zoé <z@exemple.invalid>\r\nSubject: Devis révisé\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nBonjour';
  for (const encoding of ['utf8', 'latin1'] as const) expect(parseMail(Buffer.from(eml, encoding))).toMatchObject({ from: 'Zoé <z@exemple.invalid>', subject: 'Devis révisé', text: 'Bonjour' });
});

it('partie texte laissée vide par l’expéditeur : le HTML porte le message, déposé ou lu dans la boîte', () => {
  const corps = ['--b', 'Content-Type: text/plain', '', '  ', '--b', 'Content-Type: text/html; charset=utf-8', '', '<p>Réunion reportée</p>', '--b--', ''].join('\r\n');
  expect(parseMail(Buffer.from(`Subject: x\r\nContent-Type: multipart/alternative; boundary=b\r\n\r\n${corps}`))).toMatchObject({ text: 'Réunion reportée', fromHtml: true });
  expect(snippetOf(new Map([['content-type', 'multipart/alternative; boundary=b']]), Buffer.from(corps))).toBe('Réunion reportée');
});
