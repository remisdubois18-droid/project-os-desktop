/**
 * D-650 — un contenu venu d'ailleurs (message, fichier reçu, réponse d'un serveur ou d'une IA) se lit en un seul passage :
 * la durée suit la taille, quel que soit le texte. Chaque lecture reçoit les mêmes suites répétées, puis son résultat est
 * vérifié sur des formes ordinaires. Une lecture nouvelle s'ajoute à `LECTURES`.
 */
import { describe, expect, it } from 'vitest';
import { NAME_BEFORE_ADDRESS, namedAddress, addressShaped, multiWord } from '../../src/backend/modules/backup/anonymize-text';
import { davEntries } from '../../src/backend/modules/connectors/agenda/caldav-port';
import { parseMultistatus } from '../../src/backend/modules/connectors/caldav';
import { parseChallenges } from '../../src/backend/util/proxy-challenge';
import { snippetOf } from '../../src/backend/modules/connectors/mail-wire';
import { fileZones } from '../../src/core/connectors/agenda/file-zones';
import { receivedFileName } from '../../src/core/connectors/mail/received';
import { depositFileName } from '../../src/core/connectors/microsoft/files';
import { readListing } from '../../src/core/connectors/storage/webdav';
import { normalizedExtension } from '../../src/core/documents/program-files';
import { withoutDesignRelation } from '../../src/core/documents/template-design';
import { diagramFromVisio, peopleFromTable } from '../../src/core/diagrams';
import { parseXml, rootElement } from '../../src/core/documents/xml';
import { elementContent, elementContents, passagesBetween, trimEndOf, withoutCdata } from '../../src/core/domain/linear-text';
import { isDateFormat, readSheet, sharedStrings, workbookSheets } from '../../src/core/imports/xlsx';
import { extractJsonObject } from '../../src/core/providers/assistants';
import { readDiagramReply, readMethodReply, readPlanReply } from '../../src/core/providers/propose';
import { hybride_1_0_0 as simple } from '../../src/core/methods/library/hybride-1.0.0';
import { parseTranscriptFile } from '../../src/core/recordings/transcript-import';
import { numberFormatStyles } from '../../src/core/spreadsheets/sheet-cells';
import { parseResponseFile } from '../../src/core/surveys';
import { withCodexBlock } from '../../src/core/providers/reading/codex-config';

const visioPage = (s: string) => {
  const texte = s.replace(/[<&"]/g, '[');
  const content = rootElement(parseXml(`<PageContents><Shapes><Shape ID="1" NameU="${texte}"><Cell N="PinX" V="${texte}"/><Text>${texte}</Text></Shape></Shapes></PageContents>`));
  return diagramFromVisio({ content, sheet: undefined, masters: new Map() });
};
const TAILLE = 400_000;
const PLAFOND_MS = 1_000;
const SUITES = ['<', '>', '[', ' ', '.', '. ', '1', '@', 'a@', '`', '```', '<v ', '<v a', '<!--', '<a ', '<![CDATA[', '<d:response>', '<d:href>', '<response ', '<Relationship ', '<d:multistatus ', '<d:status ', '<d:getetag ', '<d:resourcetype ', '<d:propstat ', '<v.a', 'A.', 'BEGIN:VEVENT\n', '"', '{', '\n'];

const octets = (s: string) => new TextEncoder().encode(s);
const base = 'https://nuage.exemple/dav/';
const LECTURES: Record<string, (s: string) => unknown> = {
  'demandes d’un proxy': (s) => parseChallenges([`Digest realm="${s}`, `Basic ${s}, a=${s}`]),
  'nom d’une pièce reçue': (s) => receivedFileName(`a${s}b`, 'piece-1'),
  'extension d’un fichier': (s) => normalizedExtension(`a${s}b`),
  'nom d’un dépôt': (s) => depositFileName(`a${s}b`, 'v1.docx'),
  'transcription WebVTT': (s) => parseTranscriptFile('a.vtt', octets(`WEBVTT\n\n00:00.000 --> 00:01.000\n${s}`)),
  'dossier WebDAV': (s) => readListing(s, base, base),
  'dossier WebDAV, propriétés': (s) => readListing(`<d:response><d:href>/dav/a</d:href><d:propstat>${s}</d:propstat></d:response>`, base, base),
  'dossier WebDAV, adresse': (s) => readListing(`<d:response><d:href>${s}</d:href></d:response>`, base, base),
  'agenda CalDAV': (s) => parseMultistatus(s),
  'agenda CalDAV, éléments': (s) => parseMultistatus(`<d:response><d:href>/a.ics</d:href>${s}</d:response>`),
  'agenda dans les deux sens': (s) => [davEntries(s), davEntries(`<d:response><d:href>/a.ics</d:href>${s}</d:response></d:multistatus>`)],
  'événements d’un agenda': (s) => passagesBetween(s, 'BEGIN:VEVENT', 'END:VEVENT'),
  'format de nombre': (s) => isDateFormat(s),
  'styles d’un classeur': (s) => numberFormatStyles(`<styleSheet><numFmts><numFmt numFmtId="200" formatCode="${s.replace(/[<&"]/g, '[')}"/></numFmts><cellXfs><xf numFmtId="200"/></cellXfs></styleSheet>`),
  'réponse d’une IA': (s) => extractJsonObject(`\`\`\`${s}`),
  'proposition d’une IA': (s) => {
    const texte = JSON.stringify(s);
    readPlanReply(`{"elements":[{"titre":${texte},"apres":[${texte}],"description":${texte},"duree":${texte}}]}`, simple);
    readDiagramReply(`{"elements":[{"texte":${texte},"dans":${texte}}]}`, 'mindmap');
    readMethodReply(`{"etapes":[{"nom":${texte},"documents":[${texte}]}]}`);
  },
  'réglages de ChatGPT': (s) => [withCodexBlock(s, 23_456, 'c'.repeat(43)), withCodexBlock(`\n${s}=`, 23_456, 'c'.repeat(43))],
  'relations d’un modèle': (s) => withoutDesignRelation(s),
  'extrait d’un message HTML, bloc ouvert': (s) => ['<style>', '<!--', '</style'].map((o) => snippetOf(new Map([['content-type', 'text/html']]), Buffer.from(`${o}${s}`))),
  'fuseaux d’un agenda': (s) => [fileZones(`BEGIN:VTIMEZONE\nTZID:a\n${s}`), fileZones(`BEGIN:VTIMEZONE\nTZID:a\nBEGIN:STANDARD\n${'RDATE:20200101T000000\n'.repeat(s.length / 20)}END:STANDARD\nEND:VTIMEZONE`)],
  'extrait d’un message HTML': (s) => snippetOf(new Map([['content-type', 'text/html']]), Buffer.from(s)),
  'expéditeur d’un message': (s) => [namedAddress(`a${s}b`), namedAddress(`${s}>`), addressShaped(`${s} b`)],
  'expéditeurs dans un texte': (s) => [`${s}`, `"Al" <${s}`].map((t) => [...t.matchAll(NAME_BEFORE_ADDRESS)].length),
  'page d’un fichier Visio': (s) => visioPage(s),
  'tableau de personnes collé': (s) => [peopleFromTable(s), peopleFromTable(`Nom;Fonction\n${s};${s}`)],
  'libellé fait de chiffres': (s) => multiWord(`1 ${s}x`),
  'réponse à un formulaire': (s) => [parseResponseFile(s), readSheet(`<worksheet><sheetData><row r="1">${s}</row></sheetData></worksheet>`, [], new Set(), false, { maxRows: 2000, maxCells: 50_000 }), sharedStrings(`<sst>${s}</sst>`), workbookSheets(s, s)],
};

function duree(f: () => unknown): number {
  const t0 = performance.now();
  try {
    f();
  } catch {
    /* un refus est une réponse : seule la durée compte ici */
  }
  return performance.now() - t0;
}

describe('D-650 — durée proportionnelle à la taille', () => {
  for (const [nom, lire] of Object.entries(LECTURES)) {
    it(`${nom} : ${TAILLE} signes en moins d'une seconde, quelle que soit la suite`, () => {
      const lentes = SUITES.filter((suite) => {
        const texte = suite.repeat(Math.ceil(TAILLE / suite.length));
        // Deux mesures au besoin : une machine chargée ne fait pas échouer l'essai.
        return duree(() => lire(texte)) >= PLAFOND_MS && duree(() => lire(texte)) >= PLAFOND_MS;
      });
      expect(lentes).toEqual([]);
    });
  }
});

describe('D-650 — résultats inchangés', () => {
  it('fin de texte, passages et sections', () => {
    expect(trimEndOf('rapport.. . ', '. ')).toBe('rapport');
    expect(trimEndOf('...', '.')).toBe('');
    expect(passagesBetween('xA1ByA2B A3', 'A', 'B')).toEqual(['A1B', 'A2B']);
    expect(withoutCdata('a<![CDATA[b<c]]>d<![CDATA[e]]><![CDATA[f')).toBe('ab<cde<![CDATA[f');
  });

  it('éléments d’une réponse XML : préfixes, casse, attributs, éléments vides', () => {
    const xml = '<D:a x="1">1</D:a ><a/><A>2</A><b:a >3</b:a><ab>non</ab><a>jamais fermé';
    expect(elementContents(xml, 'a')).toEqual(['1', '2', '3']);
    expect(elementContent('<d:x/><d:x></d:x>', 'x')).toBe('');
    expect(elementContent('<d:x/>', 'x')).toBeNull();
    expect(elementContent('<d:href><![CDATA[/a b/]]></d:href>', 'href')).toBe('<![CDATA[/a b/]]>');
  });

  it('noms de fichiers', () => {
    expect(receivedFileName('C:\\dossier\\..note?.pdf. .', 'x')).toBe('note_.pdf');
    expect(receivedFileName(' . ', 'piece-1')).toBe('piece-1');
    expect(normalizedExtension('facture.pdf.EXE. .')).toBe('.exe');
    expect(depositFileName('Note de cadrage...', 'v1.docx')).toBe('Note de cadrage.docx');
  });

  it('formats de nombre', () => {
    expect(isDateFormat('[$-40C]d mmmm yyyy')).toBe(true);
    expect(isDateFormat('[Red]0.00')).toBe(false);
    expect(isDateFormat('"jour d"0')).toBe(false);
    expect(isDateFormat('[d')).toBe(true);
  });

  it('expéditeurs et adresses', () => {
    expect(namedAddress('Alice Martin <alice@exemple.fr>')).toEqual({ name: 'Alice Martin', address: 'alice@exemple.fr' });
    expect(namedAddress('<alice@exemple.fr>')).toEqual({ name: '', address: 'alice@exemple.fr' });
    for (const refus of ['alice@exemple.fr', 'Alice <alice>', 'Alice < alice@exemple.fr>', 'Alice <a@b> suite', 'Alice <@b>', 'Alice <a@>']) expect(namedAddress(refus)).toBeNull();
    expect([' a@b ', '@@b', 'a@', '@b', 'a b@c'].map(addressShaped)).toEqual([true, true, false, false, false]);
    expect(['12 34', 'Alice Martin', '- -'].map(multiWord)).toEqual([false, true, true]);
  });

  it('réponse d’une IA, relations et transcription', () => {
    expect(extractJsonObject('Voici :\n```json\n{"a":1}\n```\nfin {')).toEqual({ a: 1 });
    expect(extractJsonObject('```{"a":')).toBeNull();
    const autre = '<Relationship Id="rId1" Target="a.xml"/>';
    expect(withoutDesignRelation(`<Relationships>${autre}<Relationship Id="x" Target="../customXml/projectos-design.xml"/></Relationships>`)).toBe(`<Relationships>${autre}</Relationships>`);
    const lu = parseTranscriptFile('a.vtt', octets('WEBVTT\n\n00:00.000 --> 00:01.000\n<v.fort Alice Martin>Budget < 5 <i>validé</i></v>\n'));
    expect(lu).toMatchObject({ segments: [{ speaker: 'Alice Martin', text: 'Budget validé' }] });
    // Un « < » isolé juste avant une balise ne change pas qui parle.
    const locuteur = (texte: string) => {
      const r = parseTranscriptFile('a.vtt', octets(`WEBVTT\n\n00:00.000 --> 00:01.000\n${texte}\n`));
      return r.ok ? r.segments[0]!.speaker : r.message;
    };
    expect(locuteur('<v Alice>Budget < 5 et <v Bob>non')).toBeNull();
    expect(locuteur('a < b <v Alice>c')).toBe('Alice');
    expect(locuteur('<v.fort>seul')).toBeNull();
  });
});
