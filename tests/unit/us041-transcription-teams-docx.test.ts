/**
 * US-041, D-355 — transcription Teams téléchargée en Word (`.docx`) : lue en passages avec le locuteur que Teams marque
 * (« Nom   0:03 », ou nom sous l'horodatage dans l'ancienne présentation) ; en-tête gardé sans repère de temps ; avis
 * « a démarré la transcription » écartés ; refus clairs pour une archive illisible. Fichiers fictifs.
 */
import { describe, expect, it } from 'vitest';
import { parseTranscriptFile, TRANSCRIPT_IMPORT_TYPES } from '../../src/core/recordings/transcript-import';
import { parseTeamsDocxParagraphs } from '../../src/core/recordings/transcript-docx';
import { readDocxBody } from '../../src/backend/modules/recordings/transcript-docx-reader';
import { ZipWriter } from '../../src/backend/util/zip';
import { TEAMS_OLD, TEAMS_RECENT, documentXml, teamsDocx } from '../helpers/teams-docx';

const parse = (name: string, bytes: Uint8Array) => parseTranscriptFile(name, bytes, readDocxBody);
const ok = (bytes: Uint8Array) => {
  const r = parse('copil.docx', bytes);
  if (!r.ok) throw new Error(`refus inattendu : ${r.message}`);
  return r;
};

describe('US-041 — transcription Teams en Word', () => {
  it('le .docx est accepté et proposé au choix du fichier', () => {
    expect(TRANSCRIPT_IMPORT_TYPES['.docx']).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });

  it('présentation récente : locuteur et instant de chaque prise de parole ; en-tête gardé ; avis écarté', () => {
    const r = ok(teamsDocx(TEAMS_RECENT));
    expect(r.format).toBe('docx');
    expect(r.segments).toEqual([
      { startMs: 0, endMs: 0, text: 'COPIL du partenaire-20261208_090000-Enregistrement de la réunion\n8 décembre 2026, 9:00\n12 min 30 s', speaker: null },
      { startMs: 3000, endMs: 41000, text: 'Bonjour à tous, nous ouvrons le COPIL du partenaire.', speaker: 'Marie Martin' },
      { startMs: 41000, endMs: 3735000, text: 'Le budget révisé est prêt.\nJe l’enverrai avant vendredi.', speaker: 'Paul Durand' },
      { startMs: 3735000, endMs: 3735000, text: 'Merci, on se revoit demain à 10:30', speaker: 'Marie Martin' },
    ]);
    expect(r.text).not.toMatch(/démarré la transcription/);
  });

  it('une phrase dite qui finit par une heure n’ouvre pas une prise de parole si l’instant recule', () => {
    const segs = parseTeamsDocxParagraphs(['Paul Durand   5:00', 'Point suivant', 'On se retrouve à 2:30', 'Suite du propos.']);
    expect(segs).toEqual([{ startMs: 300000, endMs: 300000, text: 'Point suivant\nOn se retrouve à 2:30\nSuite du propos.', speaker: 'Paul Durand' }]);
  });

  it('une date d’en-tête « 15/12/2026 10:30 » n’avale pas les vrais repères qui suivent', () => {
    const segs = parseTeamsDocxParagraphs(['Réunion', '15/12/2026 10:30', 'Alice Martin   0:03', 'Bonjour.', 'Bob   0:10', 'Salut.']);
    expect(segs.map((x) => [x.speaker, x.startMs, x.text])).toEqual([
      [null, 0, 'Réunion\n15/12/2026 10:30'],
      ['Alice Martin', 3000, 'Bonjour.'],
      ['Bob', 10000, 'Salut.'],
    ]);
  });

  it('une phrase dite « rendez-vous à 9:30 » au début de la séance reste du texte', () => {
    const segs = parseTeamsDocxParagraphs(['Alice   0:03', 'rendez-vous à 9:30', 'Bob   1:10', 'Oui.', 'Alice   2:00', 'Parfait.']);
    expect(segs.map((x) => [x.speaker, x.startMs, x.text])).toEqual([
      ['Alice', 3000, 'rendez-vous à 9:30'],
      ['Bob', 70000, 'Oui.'],
      ['Alice', 120000, 'Parfait.'],
    ]);
  });

  it('une phrase dite qui ressemble à un avis Teams est gardée ; l’avis qui nomme un intervenant est écarté', () => {
    const segs = parseTeamsDocxParagraphs(['Alice   0:03', 'Paul a démarré la transcription', 'Bob   0:10', 'Oui.', 'Bob started transcription']);
    expect(segs).toEqual([
      { startMs: 3000, endMs: 10000, text: 'Paul a démarré la transcription', speaker: 'Alice' },
      { startMs: 10000, endMs: 10000, text: 'Oui.', speaker: 'Bob' },
    ]);
  });

  it('un nom qui finit par une initiale (« Martin J. ») est reconnu ; particules admises', () => {
    const segs = parseTeamsDocxParagraphs(['Martin J.   0:10', 'Bonjour.', 'Jean de la Fontaine   0:20', 'Merci.']);
    expect(segs.map((x) => x.speaker)).toEqual(['Martin J.', 'Jean de la Fontaine']);
  });

  it('présentation ancienne : horodatage début --> fin, puis nom, puis texte (même dans un seul paragraphe)', () => {
    const r = ok(teamsDocx(TEAMS_OLD));
    expect(r.segments).toEqual([
      { startMs: 0, endMs: 4500, text: 'Bonjour à tous.', speaker: 'Marie Martin' },
      { startMs: 5000, endMs: 9250, text: 'Le budget révisé est prêt.', speaker: 'Paul Durand' },
    ]);
  });

  it('ancienne présentation sans nom (une seule ligne) : texte gardé, locuteur inconnu', () => {
    expect(parseTeamsDocxParagraphs(['0:0:1.0 --> 0:0:2.0', 'Bonjour.'])).toEqual([{ startMs: 1000, endMs: 2000, text: 'Bonjour.', speaker: null }]);
  });

  it('document Word sans repère : un seul passage sans locuteur', () => {
    const r = ok(teamsDocx(['Notes de la séance', 'Le budget est validé.']));
    expect(r.segments).toEqual([{ startMs: 0, endMs: 0, text: 'Notes de la séance\nLe budget est validé.', speaker: null }]);
  });

  it('refus : archive illisible, corps absent, document vide, XML endommagé, lecteur Word absent', () => {
    const bad = (bytes: Uint8Array, reader = readDocxBody) => {
      const r = parseTranscriptFile('x.docx', bytes, reader);
      if (r.ok) throw new Error('accepté à tort');
      return r.message;
    };
    expect(bad(new TextEncoder().encode('pas une archive'))).toMatch(/pas un document Word lisible/);
    expect(bad(teamsDocx([], { 'word/document.xml': '' }))).toMatch(/corps du document absent/);
    expect(bad(teamsDocx([]))).toMatch(/Aucun passage de texte/);
    expect(bad(teamsDocx([], { 'word/document.xml': '<w:document><w:body>' }))).toMatch(/endommagé/);
    // Octets UTF-8 invalides dans le corps : refus, jamais de caractères de remplacement.
    const zip = ZipWriter.inMemory();
    zip.add('word/document.xml', Buffer.concat([Buffer.from(documentXml(['Alice   0:03']).replace('</w:body>', '')), Buffer.from([0xff, 0xfe, 0x41]), Buffer.from('</w:body></w:document>')]));
    zip.finish();
    expect(bad(zip.bytes())).toMatch(/pas un document Word lisible/);
    const r = parseTranscriptFile('x.docx', teamsDocx(TEAMS_RECENT));
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/lecture des fichiers Word n’est pas disponible/) });
  });

  it('XML d’essai bien formé', () => {
    expect(documentXml(['a\tb\nc'])).toContain('<w:t xml:space="preserve">a</w:t><w:tab/><w:t xml:space="preserve">b</w:t><w:br/>');
  });
});
