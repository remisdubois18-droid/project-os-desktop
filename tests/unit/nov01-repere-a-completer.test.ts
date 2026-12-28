/**
 * NOV-01, point 5 (audit du 21/12/2026) : le repère d'une valeur absente se lit « À compléter : contexte ».
 * - Reconnu à la relecture par sa signature invisible, jamais par ses mots : le même texte tapé par une personne est sa saisie.
 * - Complété ou corrigé sur place, il devient la saisie de la personne, débarrassée de la signature.
 * - L'ancien repère « [Valeur absente : Projet — Contexte] » reste reconnu partout, et n'est pas compté comme une modification
 *   quand une version d'avant est comparée à une version d'après.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import { containsRedactionMarker, isMissingMarker, isRedactionMarker, missingMarker, missingWords, modernMarker, readValue, REDACTION_LABEL, sheetMissingMarker } from '../../src/core/documents/missing-marker';
import { compareNativeVersions, mergeNativeVersions } from '../../src/core/documents/native-merge';
import { alignSegments, nativeApiBlocks, readControls, readNativeBody, Renderer } from '../../src/core/documents/wordml';
import { parseXml, serializeXml } from '../../src/core/documents/xml';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const ANCIEN = '[Valeur absente : Projet — Contexte]';

describe('NOV-01 — ce que la personne lit', () => {
  it.each([
    ['Projet — Contexte', 'À compléter : contexte'],
    ['Projet — Responsable du projet', 'À compléter : responsable du projet'],
    ['Projet — DSI référente', 'À compléter : DSI référente'],
    ['D-4 — Décideur', 'À compléter : décideur'],
    ['RS-1 — Lié : Action — Échéance', 'À compléter : échéance'],
    ['remise.date_limite', 'À compléter : date limite'],
    ['À rédiger — critères de réussite', 'À rédiger : critères de réussite'],
    [REDACTION_LABEL, 'À rédiger : cette partie'],
  ])('%s → %s', (label, words) => {
    expect(missingWords(label)).toBe(words);
    expect(missingMarker(label).endsWith(words)).toBe(true);
    expect(isMissingMarker(missingMarker(label))).toBe(true);
    expect(readValue(missingMarker(label))).toBeNull();
  });
});

describe('NOV-01 — un texte de la personne n’est jamais pris pour le repère', () => {
  it('le même texte, tapé : sa saisie', () => {
    for (const t of ['À compléter : contexte', 'À rédiger : contexte', '  À compléter : contexte  ']) {
      expect(isMissingMarker(t)).toBe(false);
      expect(readValue(t)).toBe(t);
    }
  });

  it('repère complété, corrigé ou remplacé : sa saisie, sans aucun signe invisible restant', () => {
    const m = missingMarker('Projet — Contexte');
    expect(readValue(`${m}, vu avec Paul`)).toBe('À compléter : contexte, vu avec Paul');
    expect(readValue(m.replace('contexte', 'budget'))).toBe('À compléter : budget');
    expect(readValue(`${m.slice(0, 24)}Outil vieillissant`)).toBe('Outil vieillissant');
    expect(readValue(`Outil ${m.slice(0, 24)}vieillissant`)).toBe('Outil vieillissant');
  });

  it('les signes sans largeur d’un texte ordinaire (émoji composé, persan) ne sont pas touchés', () => {
    for (const t of ['Équipe 👩\u200d💻', 'می\u200cخواهم']) expect(readValue(t)).toBe(t);
  });

  it('un éditeur qui change le genre des espaces ne fait pas perdre le repère', () => {
    const m = missingMarker('Projet — Contexte');
    expect(isMissingMarker(m.replace(' :', '\u00a0:'))).toBe(true);
    expect(isRedactionMarker(missingMarker('À rédiger — contexte').replace(' :', '\u202f:'))).toBe(true);
    expect(isMissingMarker(`\n ${m} `)).toBe(true);
  });
});

describe('repère d’un classeur, avec les signes qu’Excel supporte', () => {
  it('ni U+200C ni U+200D ; relu comme le repère, et l’ancienne écriture aussi', () => {
    const marker = sheetMissingMarker('Projet — Contexte');
    expect(marker).toMatch(/^[\u200b\u2060]{24}À compléter : contexte$/);
    expect(readValue(marker)).toBeNull();
    expect(readValue(missingMarker('Projet — Contexte'))).toBeNull();
  });

  it('complété ou remplacé dans Excel : la saisie, sans signe restant', () => {
    const marker = sheetMissingMarker('Projet — Contexte');
    expect(readValue(`${marker}, vu avec Paul`)).toBe('À compléter : contexte, vu avec Paul');
    expect(readValue(marker.slice(0, 24) + '12')).toBe('12');
    // Un texte collé d'une page web peut commencer par un de ces signes : il ne devient pas un écart.
    expect(readValue('\u200bTexte collé')).toBe('\u200bTexte collé');
  });
});

describe('NOV-01 — ancien repère', () => {
  it('toujours reconnu, y compris pour une section à rédiger ; réécrit seulement pour comparer', () => {
    expect(readValue(ANCIEN)).toBeNull();
    expect(isRedactionMarker('[Valeur absente : À rédiger — contexte]')).toBe(true);
    expect(isRedactionMarker(missingMarker('À rédiger — contexte'))).toBe(true);
    expect(isRedactionMarker(ANCIEN)).toBe(false);
    expect(isRedactionMarker('À rédiger : contexte')).toBe(false);
    expect(containsRedactionMarker(`Contexte ${missingMarker('À rédiger — contexte')}`)).toBe(true);
    expect(containsRedactionMarker('Reste : À rédiger : contexte')).toBe(false);
    expect(modernMarker(ANCIEN)).toBe(missingMarker('Projet — Contexte'));
    expect(modernMarker('Contexte réel')).toBe('Contexte réel');
  });

  const champ = (text: string, missing: boolean): NativeBlock => ({ kind: 'field', label: 'Contexte', text, links: [{ key: 'contexte', text, missing }] });
  const para = (text: string): NativeBlock => ({ kind: 'text', text, links: [], spans: [{ kind: 'text', text }] });

  it('version d’avant comparée à une version d’après : la rubrique toujours vide n’est pas une modification', () => {
    const avant = [champ(ANCIEN, true), para('Suite')];
    expect(compareNativeVersions(avant, [champ(missingMarker('Projet — Contexte'), true), para('Suite')]).pieces.every((p) => p.status === 'same')).toBe(true);
    // Une vraie saisie reste montrée.
    expect(compareNativeVersions(avant, [champ('Outil vieillissant', false), para('Suite')]).pieces.some((p) => p.status !== 'same')).toBe(true);
  });

  it('fusion : mon brouillon d’avant et la version arrivée d’après, rubrique vide des deux côtés, sans conflit', () => {
    const base = [champ(ANCIEN, true), para('Suite')];
    const mine = [{ from: 0, block: champ('Outil vieillissant', false) }, { from: 1, block: base[1]! }];
    const m = mergeNativeVersions(base, mine, [champ(missingMarker('Projet — Contexte'), true), para('Suite')]);
    expect(m.conflicts).toEqual([]);
    expect(m.pieces.map((p) => p.kind)).toEqual(['mine', 'theirs']);
  });
});

describe('NOV-01 — relecture d’un document Word', () => {
  const rendu = () => {
    const doc = parseXml(`<?xml version="1.0"?><w:document ${W}><w:body><w:p><w:r><w:t>{{contexte}}</w:t></w:r></w:p></w:body></w:document>`);
    new Renderer({ scalars: { contexte: { text: null, label: 'Projet — Contexte' } }, lists: {} }).renderPart(doc);
    return serializeXml(doc);
  };

  it('surligné et relu vide ; coupé en plusieurs passages par l’éditeur, toujours vide et modifiable', () => {
    const xml = rendu();
    expect(xml).toContain('<w:highlight w:val="yellow"/>');
    expect(readControls(parseXml(xml))[0]!.text).toBeNull();
    const m = missingMarker('Projet — Contexte');
    const run = (t: string) => `<w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`;
    const coupe = xml.replace(/<w:sdtContent>.*?<\/w:sdtContent>/s, `<w:sdtContent>${run(m.slice(0, 10))}${run(m.slice(10, 40))}${run(m.slice(40))}</w:sdtContent>`);
    expect(readControls(parseXml(coupe))[0]!.text).toBeNull();
    expect(nativeApiBlocks(readNativeBody(parseXml(coupe)))[0]).toMatchObject({ kind: 'text', links: [{ missing: true }] });
  });

  it('le même texte tapé dans le contrôle : la saisie de la personne', () => {
    const xml = rendu().replace(missingMarker('Projet — Contexte'), 'À compléter : contexte');
    expect(readControls(parseXml(xml))[0]!.text).toBe('À compléter : contexte');
  });

  it('dans l’éditeur de Project OS, écrire à la place ou à la suite du repère ne garde aucun signe invisible', () => {
    const m = missingMarker('Projet — Contexte');
    const seg = [{ text: m, tag: 'pos:contexte', alias: null, marker: true }];
    expect(alignSegments(seg, `${m} vu avec Paul`)).toMatchObject([{ text: 'À compléter : contexte vu avec Paul', marker: false }]);
    // Texte fixe voisin réécrit : le lien est retiré, le repère devient un texte ordinaire, sans signature.
    const fixe = { text: 'Fait le ', tag: null, alias: null, marker: false };
    expect(alignSegments([fixe, ...seg], `Signé le ${m}`)).toEqual([{ text: 'Signé le À compléter : contexte', tag: null, alias: null, marker: false }]);
    expect(alignSegments([], m)).toMatchObject([{ text: 'À compléter : contexte', tag: null }]);
    expect(alignSegments(seg, m)).toMatchObject([{ text: m, marker: true }]);
  });
});
