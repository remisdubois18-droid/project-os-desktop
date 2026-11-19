/**
 * Chantier CONN-M365-2 — message `multipart/mixed` d'un courriel avec une pièce jointe (`buildMessageWithAttachment`,
 * à côté de `buildMessage` dont il reprend les règles) et vue lisible de ce message pour l'écran (`mimeForDisplay`).
 */
import { describe, expect, it } from 'vitest';
import { buildMessage, buildMessageWithAttachment } from '../../src/backend/modules/connectors/mail-wire';
import { MIME_ATTACHMENT_PLACEHOLDER, mimeForDisplay, mimeText } from '../../src/core/connectors/microsoft/mime';

const mail = { from: 'camille@exemple.test', to: ['alice@exemple.test', 'bruno@exemple.test'], subject: 'Compte rendu — comité', body: 'Bonjour,\nvoici le compte rendu.\n', date: '2026-11-18T10:15:00.000Z', messageId: '<abc@exemple.test>' };
const BOUNDARY = '=_ProjectOS_0123456789abcdef';
const piece = (over: Partial<{ fileName: string; contentType: string; content: Uint8Array }> = {}) => ({ fileName: 'CR-R-1-v1.docx', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', content: Buffer.from(Array.from({ length: 300 }, (_, i) => i % 256)), ...over });

describe('message avec une pièce jointe', () => {
  it('mêmes en-têtes que le message en texte seul, puis multipart/mixed : texte, pièce, fin', () => {
    const plain = buildMessage(mail).split('\r\n');
    const m = buildMessageWithAttachment(mail, piece(), BOUNDARY);
    const lines = m.split('\r\n');
    // En-têtes d'adresse, d'objet (encodé : il porte un tiret long), de date et d'identifiant : ceux de `buildMessage`.
    expect(lines.slice(0, 6)).toEqual(plain.slice(0, 6));
    expect(lines[2]).toMatch(/^Subject: =\?UTF-8\?B\?/);
    expect(lines[6]).toBe(`Content-Type: multipart/mixed; boundary="${BOUNDARY}"`);
    const [head, text, file, end] = m.split(`--${BOUNDARY}`);
    expect(head!.endsWith('\r\n\r\n')).toBe(true);
    expect(text).toContain('Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n');
    expect(file).toContain('Content-Disposition: attachment; filename="CR-R-1-v1.docx"\r\nContent-Transfer-Encoding: base64\r\n\r\n');
    expect(end).toBe('--\r\n');
    // Texte : retours à la ligne en CRLF, UTF-8 ; pièce : octets à l'identique.
    const decode = (p: string) => Buffer.from(p.slice(p.indexOf('\r\n\r\n') + 4).replace(/\s+/g, ''), 'base64');
    expect(decode(text!).toString('utf8')).toBe('Bonjour,\r\nvoici le compte rendu.\r\n');
    expect(decode(file!).equals(Buffer.from(piece().content))).toBe(true);
    // Lignes de 76 caractères au plus dans les deux parties encodées, chaque partie finie par un retour à la ligne.
    const encoded = (p: string) => p.slice(p.indexOf('\r\n\r\n') + 4).split('\r\n');
    expect([...encoded(text!), ...encoded(file!)].every((l) => l.length <= 76)).toBe(true);
    // Aucune ligne au-delà de la borne dure des messages (RFC 5322 : 998 caractères).
    expect(lines.every((l) => l.length <= 998)).toBe(true);
    expect(file!.slice(file!.indexOf('\r\n\r\n') + 4).split('\r\n')[0]).toHaveLength(76);
  });

  it('nom hors ASCII : repli ASCII et forme RFC 2231 ; même entrée, même message', () => {
    const m = buildMessageWithAttachment(mail, piece({ fileName: 'CR-Réunion été-v2.html', contentType: 'text/html; charset=utf-8' }), BOUNDARY);
    expect(m).toContain('Content-Disposition: attachment; filename="CR-R_union _t_-v2.html";\r\n filename*=UTF-8\'\'CR-R%C3%A9union%20%C3%A9t%C3%A9-v2.html');
    expect(m).toContain('Content-Type: text/html; charset=utf-8\r\n');
    expect(buildMessageWithAttachment(mail, piece(), BOUNDARY)).toBe(buildMessageWithAttachment(mail, piece(), BOUNDARY));
  });

  it('refuse une frontière, un nom ou un type qui casseraient les en-têtes', () => {
    const refused = { code: 'VALIDATION', message: expect.stringMatching(/rien n’a été envoyé/) };
    expect(() => buildMessageWithAttachment(mail, piece(), 'court')).toThrowError(expect.objectContaining(refused));
    expect(() => buildMessageWithAttachment(mail, piece(), 'frontière avec espace')).toThrowError(expect.objectContaining(refused));
    for (const fileName of ['a"b.docx', 'a\r\nBcc: x@exemple.test', 'dossier/a.docx', 'a\\b.docx', '  ']) expect(() => buildMessageWithAttachment(mail, piece({ fileName }), BOUNDARY)).toThrowError(expect.objectContaining(refused));
    expect(() => buildMessageWithAttachment(mail, piece({ contentType: 'text/html\r\nX-Autre: 1' }), BOUNDARY)).toThrowError(expect.objectContaining(refused));
  });
});

describe('vue lisible du message à l’écran', () => {
  it('le contenu encodé de la pièce est remplacé par une ligne qui le dit ; le reste est intact', () => {
    const m = buildMessageWithAttachment(mail, piece({ content: Buffer.alloc(5000, 7) }), BOUNDARY);
    const shown = mimeForDisplay(m);
    expect(shown.length).toBeLessThan(1200);
    expect(shown).toContain(MIME_ATTACHMENT_PLACEHOLDER);
    expect(shown).toContain('Content-Disposition: attachment; filename="CR-R-1-v1.docx"');
    // Avant la pièce : identique au message exact (en-têtes et texte).
    const until = m.indexOf('Content-Disposition: attachment');
    expect(shown.slice(0, until)).toBe(m.slice(0, until));
    expect(shown.endsWith(`--${BOUNDARY}--\r\n`)).toBe(true);
    expect(mimeText(m)).toBe('Bonjour,\r\nvoici le compte rendu.\r\n');
  });

  it('un message sans pièce est rendu tel quel', () => {
    const plain = buildMessage(mail);
    expect(mimeForDisplay(plain)).toBe(plain);
    expect(mimeText(plain)).toBe('Bonjour,\r\nvoici le compte rendu.\r\n');
    expect(mimeForDisplay('texte quelconque')).toBe('texte quelconque');
    expect(mimeText('texte quelconque')).toBeNull();
  });
});
