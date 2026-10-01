/**
 * Mission 4 de L, part de L dans FMT-6 : lecteurs en lecture seule des formats importés comme pièce
 * (`backend/modules/documents/readers.ts`, `core/documents/mail.ts`) : texte d'aperçu, refus expliqués, bornes.
 */
import { closeSync, ftruncateSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PLANNING_TEXT_LIMITS, planningParagraphs, READERS, readerFor } from '../../src/backend/modules/documents/readers';
import { MAX_DOCUMENT_BYTES } from '../../src/backend/modules/documents/package';
import { decodeHeader, htmlText, MAX_MAIL_DEPTH, parseMail } from '../../src/core/documents/mail';
import { FORMAT_INVENTORY } from '../../src/core/formats/inventory';
import { PIECES_FORMATS } from '../../src/core/formats/pieces';
import { CORPUS_DIR } from '../fixtures/formats/corpus';

const dir = mkdtempSync(join(tmpdir(), 'formats-pieces-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const c = (name: string) => join(CORPUS_DIR, 'pieces', name);
const read = (file: string) => readerFor(file)!.paragraphs(file);

function errorOf(fn: () => unknown): (Error & { code?: string }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}

describe('lecteurs : chaque déclaration a son lecteur (et ses extensions)', () => {
  it('correspondance lecteurs ↔ déclarations', () => {
    expect(new Set(READERS.flatMap((r) => r.declarations))).toEqual(new Set(PIECES_FORMATS));
    for (const r of READERS) {
      expect(r.declarations.map((d) => d.format)).toEqual([r.format]);
      const inventory = FORMAT_INVENTORY.find((f) => f.key === r.format)!.extensions;
      for (const ext of r.extensions) expect(inventory, r.format).toContain(ext);
    }
  });
});

describe('texte des formats importés comme pièce', () => {
  it('XML Word 2003 : paragraphes, tabulation, saut de ligne, cellule (formats:wordxml:import, formats:wordxml:preview)', () => {
    expect(read(c('compte-rendu.xml'))).toEqual(['Compte rendu — comité', 'Décision :\tvalider la phase\nsuite', 'Cellule A']);
    const other = join(dir, 'autre.xml');
    writeFileSync(other, '<?xml version="1.0"?><racine><w:p xmlns:w="x"/></racine>');
    expect(errorOf(() => read(other))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un document XML Word 2003 (.xml) exploitable.', details: { detail: expect.stringContaining('racine « racine »') } });
  });

  it('message .eml : en-têtes décodés, texte brut préféré au HTML, pièce jointe listée jamais ouverte (formats:msg:import, formats:msg:preview)', () => {
    expect(read(c('message.eml'))).toEqual([
      'De : Camille Martin <camille@exemple.invalid>',
      'À : equipe@exemple.invalid',
      'Date : Tue, 30 Sep 2026 10:00:00 +0200',
      'Objet : Compte rendu du comité',
      '',
      'Bonjour,',
      '',
      'Le comité a validé la phase 2.',
      '',
      'Pièces jointes (jamais ouvertes) : compte-rendu.pdf (application/pdf, 15 octets)',
    ]);
  });

  it('message Outlook .msg : même aperçu qu’un .eml (fichier composé OLE lu en lecture seule) ; refus expliqués (formats:msg:import, formats:msg:preview)', () => {
    expect(read(c('message.msg'))).toEqual([
      'De : Camille Martin <camille@exemple.invalid>',
      'À : Équipe projet',
      'Date : 2026-09-30 08:00:00 UTC',
      'Objet : Compte rendu du comité',
      '',
      'Bonjour,',
      '',
      'Le comité a validé la phase 2.',
      '',
      'Pièces jointes (jamais ouvertes) : compte-rendu.pdf (application/pdf, 15 octets)',
    ]);
    const bad = join(dir, 'faux.msg');
    writeFileSync(bad, 'pas un fichier composé');
    expect(errorOf(() => read(bad))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un message Outlook (.msg) exploitable : signature absente.' });
    // Chaîne de secteurs en boucle : refus, jamais une boucle sans fin.
    const looped = Buffer.from(readFileSync(c('message.msg')));
    const fatSector = looped.readUInt32LE(0x4c);
    const dirStart = looped.readUInt32LE(0x30);
    looped.writeUInt32LE(dirStart, 512 + fatSector * 512 + dirStart * 4);
    const loop = join(dir, 'boucle.msg');
    writeFileSync(loop, looped);
    expect(errorOf(() => read(loop))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('chaîne de secteurs en boucle') });
  });

  it('message .eml : HTML seul réduit à son texte ; mots encodés adjacents ; nom RFC 2231 ; refus et bornes', () => {
    const html = parseMail(Buffer.from('Subject: Essai\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Un &amp; deux</p><script>x()</script><br>trois &#233;'));
    expect(html).toMatchObject({ subject: 'Essai', text: 'Un & deux\n\ntrois é', fromHtml: true });
    expect(decodeHeader('=?utf-8?q?Caf=C3=A9?= =?utf-8?b?IGNyw6htZQ==?=')).toBe('Café crème');
    expect(htmlText('<style>p{}</style>a<br/>b')).toBe('a\nb');
    const named = parseMail(Buffer.from("From: a\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n--b\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename*=utf-8''r%C3%A9sum%C3%A9.txt\r\n\r\nx\r\n--b--\r\n"));
    expect(named.attachments).toEqual([{ name: 'résumé.txt', type: 'application/octet-stream', bytes: 1 }]);
    expect(errorOf(() => parseMail(Buffer.from('pas un message')))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('aucun en-tête de message') });
    let nested = 'x';
    for (let k = MAX_MAIL_DEPTH + 2; k > 0; k--) nested = `Content-Type: multipart/mixed; boundary=b${k}\r\n\r\n--b${k}\r\n${nested}\r\n--b${k}--`;
    expect(errorOf(() => parseMail(Buffer.from(`From: a\r\n${nested}`)))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('parties imbriquées sur plus de 16 niveaux') });
  });

  it('dessin ODF (paquet et à plat) : texte de chaque page (formats:odg:import, formats:odg:preview)', () => {
    expect(read(c('organisation.odg'))).toEqual(['Page « Organisation »', 'Direction', 'Service projet']);
    expect(read(c('plan.fodg'))).toEqual(['Page « Plan »', 'Salle A']);
    const wrong = join(dir, 'faux.odg');
    writeFileSync(wrong, 'pas une archive');
    expect(errorOf(() => read(wrong))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un dessin ODF (.odg, .otg, .fodg) exploitable.' });
  });

  it('formule ODF : annotation StarMath (formats:odf:import, formats:odf:preview)', () => {
    expect(read(c('formule.odf'))).toEqual(['E = m c^2']);
  });

  it('planning MPX et XML de projet (lecture unique de l’import, chantier R) : tâches et ressources (formats:mpp:preview)', () => {
    expect(read(c('planning.mpx'))).toEqual([
      'Projet : Refonte intranet',
      'Tâches (2)',
      'Nom : Étude préalable ; Début : 2026-10-16 ; Fin : 2026-10-22 ; Noms des ressources : Camille Martin',
      'Nom : Recette ; Début : 2026-11-02 ; Fin : 2026-11-06',
      'Ressources (1)',
      'Nom : Camille Martin ; Initiales : CM',
    ]);
    const xml = read(c('planning-projet.xml'));
    expect(xml[0]).toBe('Projet : Refonte intranet');
    expect(xml.join('\n')).toContain('Étude préalable');
    expect(xml.join('\n')).toContain('Camille Martin');
    const bad = join(dir, 'faux.mpx');
    writeFileSync(bad, 'pas un planning');
    expect(errorOf(() => read(bad))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un planning MPX exploitable : il ne commence pas par un en-tête MPX.' });
  });

  it('planning : garde-fous (XML de projet illisible, MPX sans table de tâches, taille) (MC13-L-2)', () => {
    const broken = join(dir, 'casse.xml');
    writeFileSync(broken, '<?xml version="1.0"?><Project xmlns="http://schemas.microsoft.com/project"><Tasks><Task><Name>A</Name></Tasks></Project>');
    expect(errorOf(() => read(broken))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier n’est pas un XML de projet exploitable : /) });
    const headOnly = join(dir, 'entete.mpx');
    writeFileSync(headOnly, 'MPX,Microsoft Project for Windows,4.0,ANSI\r\n30,Refonte\r\n', 'latin1');
    expect(errorOf(() => read(headOnly))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier n’est pas un planning MPX exploitable : (?!il ne commence)/) });
    // Fichier creux (rien d'écrit sur le disque) d'un octet de plus que la borne : refusé avant toute lecture.
    const huge = join(dir, 'enorme.mpx');
    writeFileSync(huge, 'MPX,Microsoft Project for Windows,4.0,ANSI\r\n', 'latin1');
    const fd = openSync(huge, 'r+');
    ftruncateSync(fd, MAX_DOCUMENT_BYTES + 1);
    closeSync(fd);
    expect(errorOf(() => read(huge))).toMatchObject({ code: 'VALIDATION', message: 'Le fichier dépasse la taille maximale de 50 Mo.' });
  });

  it('planning MPX piégé (libellés de colonne longs) : texte borné, coupure signalée (MC13-L-1)', () => {
    // 2 000 caractères de libellé × 4 colonnes × 20 000 tâches : sans borne, plus de 160 millions de caractères.
    const label = (k: number) => `${'L'.repeat(1999)}${k}`;
    const lines = ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,Piège', `60,${[1, 2, 3, 4].map(label).join(',')}`, '61,1,2,3,4'];
    for (let i = 0; i < 20_000; i++) lines.push('70,a,a,a,a');
    const trap = join(dir, 'piege.mpx');
    writeFileSync(trap, lines.join('\r\n'), 'latin1');
    const out = read(trap);
    // Longueur totale bornée, plus la seule ligne de coupure.
    expect(out.slice(0, -1).reduce((n, p) => n + p.length, 0)).toBeLessThanOrEqual(PLANNING_TEXT_LIMITS.totalChars);
    expect(out[2]).toBe([1, 2, 3, 4].map(() => `${'L'.repeat(200)}… : a`).join(' ; '));
    expect(out.at(-1)).toMatch(/^Aperçu tronqué \(Tâches : texte arrêté à 5\s000\s000 caractères\)\.$/);
  });

  it('planning : bornes du nombre de lignes et de la longueur totale, coupure en dernier paragraphe (MC13-L-1)', () => {
    const table = (n: number) => ({
      headers: ['Nom'],
      headerLine: 1,
      rows: Array.from({ length: n }, (_, i) => ({ line: i + 2, cells: [`T${i}`], issue: null })),
      emptyLines: 0,
      issues: [],
    });
    const limits = { labelChars: 5, rowsPerTable: 3, totalChars: 1_000 };
    expect(planningParagraphs('P', table(5), table(2), limits)).toEqual([
      'Projet : P', 'Tâches (5)', 'Nom : T0', 'Nom : T1', 'Nom : T2', 'Ressources (2)', 'Nom : T0', 'Nom : T1',
      'Aperçu tronqué (Tâches : 3 premières lignes sur 5).',
    ]);
    const small = { labelChars: 5, rowsPerTable: 100, totalChars: 40 };
    expect(planningParagraphs('P', table(5), table(2), small)).toEqual([
      'Projet : P', 'Tâches (5)', 'Nom : T0', 'Nom : T1', 'Aperçu tronqué (Tâches : texte arrêté à 40 caractères).',
    ]);
    // Sans dépassement : aucune ligne de coupure.
    expect(planningParagraphs('P', table(1), table(0), limits)).toEqual(['Projet : P', 'Tâches (1)', 'Nom : T0', 'Ressources (0)']);
  });

  it('diagramme Visio : texte des formes, page par page (formats:vsdx:import, formats:vsdx:preview)', () => {
    expect(read(c('processus.vsdx'))).toEqual(['Page 1', 'Demande', 'Analyse & cadrage', 'Page 2', 'Mise en service']);
    expect(readerFor('schema.vsd')).toBeUndefined();
  });
});
