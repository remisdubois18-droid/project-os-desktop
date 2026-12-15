/**
 * Mandat D-288, tranche r1-sources (RD-1e) — lecteur pur d'une transcription fournie par un tiers (`.vtt`, `.srt`, `.txt`).
 * Le locuteur n'est retenu que lorsque le format le marque sans doute possible (`<v Nom>` du WebVTT) ; ailleurs il reste
 * inconnu (`speaker: null`) et le texte est gardé tel quel. Un refus nomme la ligne fautive. Fichiers fictifs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  TRANSCRIPT_IMPORT_MAX_BYTES,
  TRANSCRIPT_IMPORT_MAX_CHARS,
  TRANSCRIPT_IMPORT_MAX_SEGMENTS,
  TRANSCRIPT_IMPORT_TYPES,
  parseTranscriptFile,
} from '../../src/core/recordings/transcript-import';

const FIX = join(__dirname, '..', 'fixtures', 'mandat-r1-sources');
const file = (name: string) => new Uint8Array(readFileSync(join(FIX, name)));
const bytes = (s: string) => new TextEncoder().encode(s);
const ok = (name: string, data: Uint8Array) => {
  const r = parseTranscriptFile(name, data);
  if (!r.ok) throw new Error(`refus inattendu : ${r.message}`);
  return r;
};
const refused = (name: string, data: Uint8Array) => {
  const r = parseTranscriptFile(name, data);
  if (r.ok) throw new Error('accepté à tort');
  return r;
};

describe('r1-sources — WebVTT', () => {
  it('façon Teams : `<v Nom>` donne le locuteur ; blocs NOTE ignorés ; passages rangés', () => {
    const r = ok('copil-partenaire.vtt', file('copil-partenaire.vtt'));
    expect(r.format).toBe('vtt');
    expect(r.mimeType).toBe('text/vtt');
    expect(r.segments).toEqual([
      { startMs: 0, endMs: 4500, text: 'Bonjour à tous, nous ouvrons le COPIL du partenaire.', speaker: 'Marie Martin' },
      { startMs: 5000, endMs: 9000, text: 'Le budget révisé est prêt.', speaker: 'Paul Durand' },
      { startMs: 9500, endMs: 13000, text: 'Je l’enverrai avant vendredi.', speaker: 'Paul Durand' },
    ]);
    expect(r.text).toBe('Bonjour à tous, nous ouvrons le COPIL du partenaire. Le budget révisé est prêt. Je l’enverrai avant vendredi.');
  });

  it('façon Zoom : « Nom: » dans le texte ne donne aucun locuteur, le texte reste intact', () => {
    const r = ok('reunion-zoom.vtt', file('reunion-zoom.vtt'));
    expect(r.segments.map((s) => [s.speaker, s.text])).toEqual([
      [null, 'Paul Durand: Bonjour, je partage mon écran.'],
      [null, 'Claire: Merci Paul.'],
    ]);
  });

  it('BOM, fins de ligne CRLF, blocs STYLE et REGION, identifiant absent, réglages après l’horodatage, `mm:ss.mmm`, au-delà d’une heure', () => {
    const src = [
      'WEBVTT - essai',
      '',
      'STYLE',
      '::cue { color: white }',
      '',
      'REGION',
      'id:gauche width:40%',
      '',
      '01:59:58.250 --> 02:00:01.000 align:start position:10%',
      '<v.loud Claire>Dernier point <b>important</b> &amp; clôture.</v>',
      '',
      '00:59.000 --> 01:00.500',
      'Avant la fin de la première minute.',
      '',
    ].join('\r\n');
    const r = ok('long.vtt', new Uint8Array([0xef, 0xbb, 0xbf, ...bytes(src)]));
    expect(r.segments).toEqual([
      { startMs: 59_000, endMs: 60_500, text: 'Avant la fin de la première minute.', speaker: null },
      { startMs: 7_198_250, endMs: 7_201_000, text: 'Dernier point important & clôture.', speaker: 'Claire' },
    ]);
  });

  it('deux voix différentes dans un même passage : aucun locuteur retenu', () => {
    const r = ok('deux.vtt', bytes('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n<v Paul Durand>Oui.</v> <v Claire>Non.</v>\n'));
    expect(r.segments).toEqual([{ startMs: 0, endMs: 2000, text: 'Oui. Non.', speaker: null }]);
  });

  it('passage au texte vide : ignoré', () => {
    const r = ok('vide.vtt', bytes('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n<v Paul>  </v>\n\n00:00:01.000 --> 00:00:02.000\nSuite.\n'));
    expect(r.segments).toEqual([{ startMs: 1000, endMs: 2000, text: 'Suite.', speaker: null }]);
  });

  it('passage collé à l’en-tête (sans ligne vide) : lu, jamais perdu (relance 1)', () => {
    const r = ok('colle.vtt', bytes('WEBVTT\n00:00:00.000 --> 00:00:02.000\nBonjour\n\n00:00:03.000 --> 00:00:04.000\nSuite.\n'));
    expect(r.segments).toEqual([
      { startMs: 0, endMs: 2000, text: 'Bonjour', speaker: null },
      { startMs: 3000, endMs: 4000, text: 'Suite.', speaker: null },
    ]);
  });

  it('en-tête absent : refus à la ligne 1', () => {
    expect(refused('x.vtt', bytes('00:00:00.000 --> 00:00:01.000\nBonjour.\n'))).toMatchObject({ line: 1, message: expect.stringMatching(/^Ligne 1 : .*WEBVTT/) });
  });

  it('horodatage illisible : la ligne fautive est nommée', () => {
    const r = refused('mal-forme.vtt', file('mal-forme.vtt'));
    expect(r.line).toBe(8);
    expect(r.message).toMatch(/^Ligne 8 : horodatage illisible/);
  });

  it('fin avant début : refus qui nomme la ligne', () => {
    const r = refused('x.vtt', bytes('WEBVTT\n\n00:00:05.000 --> 00:00:04.000\nÀ l’envers.\n'));
    expect(r).toMatchObject({ line: 3, message: expect.stringMatching(/^Ligne 3 : .*fin avant le début/) });
  });

  it('minutes ou secondes hors bornes : illisible', () => {
    expect(refused('x.vtt', bytes('WEBVTT\n\n00:61:00.000 --> 01:02:00.000\nBonjour.\n')).line).toBe(3);
  });
});

describe('r1-sources — SRT et texte', () => {
  it('SRT : virgule des millièmes, numéro, texte sur plusieurs lignes', () => {
    const r = ok('copil.srt', file('copil.srt'));
    expect(r.format).toBe('srt');
    expect(r.mimeType).toBe('application/x-subrip');
    expect(r.segments).toEqual([
      { startMs: 0, endMs: 4000, text: 'Bonjour à tous.', speaker: null },
      { startMs: 4500, endMs: 8250, text: 'Le planning glisse de deux semaines.\nIl faut prévenir le comité.', speaker: null },
    ]);
  });

  it('SRT : horodatage illisible nommé', () => {
    expect(refused('x.srt', bytes('1\n00:00:00,000 --> 00:00:0a,000\nBonjour.\n'))).toMatchObject({ line: 2 });
  });

  it('TXT horodaté : `hh:mm:ss` ou `[hh:mm:ss]` ouvre un passage ; la ligne suivante le continue ; fin = début du suivant', () => {
    const r = ok('copil-horodate.txt', file('copil-horodate.txt'));
    expect(r.format).toBe('txt');
    expect(r.mimeType).toBe('text/plain');
    expect(r.segments).toEqual([
      { startMs: 0, endMs: 6000, text: 'Bonjour à tous.', speaker: null },
      { startMs: 6000, endMs: 62_000, text: 'Le planning glisse de deux semaines.\nsuite de la phrase sur une autre ligne.', speaker: null },
      { startMs: 62_000, endMs: 62_000, text: 'Fin de la réunion.', speaker: null },
    ]);
  });

  it('TXT sans horodatage : un seul passage, `startMs = endMs = 0`, texte tel quel (aucun locuteur deviné)', () => {
    const r = ok('notes-sans-horodatage.txt', file('notes-sans-horodatage.txt'));
    expect(r.segments).toEqual([{ startMs: 0, endMs: 0, text: 'Compte rendu oral rapide.\nPaul Durand: le budget est validé.', speaker: null }]);
  });

  it('TXT : horodatage hors bornes nommé', () => {
    expect(refused('x.txt', bytes('00:00:00 Bonjour.\n00:75:00 Suite.\n'))).toMatchObject({ line: 2, message: expect.stringMatching(/^Ligne 2 : horodatage illisible/) });
  });
});

describe('r1-sources — refus généraux et bornes', () => {
  it('fichier vide, ou sans aucun passage : refus', () => {
    expect(refused('x.vtt', new Uint8Array()).message).toMatch(/vide/);
    expect(refused('x.txt', bytes('  \n\n')).message).toMatch(/vide/);
    expect(refused('x.vtt', bytes('WEBVTT\n\nNOTE rien\n')).message).toMatch(/Aucun passage/);
  });

  it('UTF-16 sans marque : caractère nul refusé, la ligne est nommée (relance 1)', () => {
    const utf16 = new Uint8Array([...'WEBVTT\n\nx'].flatMap((c) => [c.charCodeAt(0), 0]));
    expect(refused('x.vtt', utf16)).toMatchObject({ line: 1, message: expect.stringMatching(/^Ligne 1 : caractère nul/) });
    expect(refused('x.txt', bytes('Bonjour\nsuite\u0000x'))).toMatchObject({ line: 2 });
  });

  it('codage autre que UTF-8 : refus (Latin-1, UTF-16)', () => {
    expect(refused('x.txt', new Uint8Array([0x63, 0x6f, 0x6d, 0x69, 0x74, 0xe9])).message).toMatch(/UTF-8/);
    expect(refused('x.vtt', new Uint8Array([0xff, 0xfe, 0x57, 0x00])).message).toMatch(/UTF-8/);
  });

  it('extension non acceptée : refus qui liste les formats', () => {
    expect(Object.keys(TRANSCRIPT_IMPORT_TYPES)).toEqual(['.vtt', '.srt', '.txt', '.docx']);
    expect(refused('compte-rendu.odt', bytes('x')).message).toMatch(/\.vtt, \.srt, \.txt/);
  });

  it('bornes : 10 Mio, 20 000 passages, 500 000 caractères', () => {
    expect(TRANSCRIPT_IMPORT_MAX_BYTES).toBe(10 * 1024 * 1024);
    expect(TRANSCRIPT_IMPORT_MAX_SEGMENTS).toBe(20_000);
    expect(TRANSCRIPT_IMPORT_MAX_CHARS).toBe(500_000);
    expect(refused('x.txt', new Uint8Array(TRANSCRIPT_IMPORT_MAX_BYTES + 1).fill(0x61)).message).toMatch(/10 Mio/);
    const many = Array.from({ length: 20_001 }, (_, i) => `${String(Math.floor(i / 3600)).padStart(2, '0')}:${String(Math.floor(i / 60) % 60).padStart(2, '0')}:${String(i % 60).padStart(2, '0')} a`).join('\n');
    expect(refused('x.txt', bytes(many)).message).toMatch(/20 000 passages/);
    expect(refused('x.txt', bytes(`00:00:00 ${'a'.repeat(500_001)}`)).message).toMatch(/500 000 caractères/);
    // Passage plus long que la borne de la correction (20 000 caractères) : découpé aux blancs, mêmes instants, texte gardé.
    const long = Array.from({ length: 9000 }, (_, i) => `mot${i}`).join(' ');
    const r = ok('x.txt', bytes(`00:00:05 ${long}`));
    expect(r.segments.length).toBeGreaterThan(1);
    expect(r.segments.every((s) => s.text.length <= 20_000 && s.startMs === 5000 && s.endMs === 5000)).toBe(true);
    expect(r.segments.map((s) => s.text).join(' ')).toBe(long);
  });
});
