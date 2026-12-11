/**
 * Mandat D-288, tranche r1-sources (RD-4f, partie collecte) — règle pure des propos non recueillis : intervalles mesurés
 * par Project OS (pause, panne du micro, capture interrompue) et leur phrase. Jamais une heure inventée : sans heure de
 * début, la phrase dit la durée déjà enregistrée. Une seule règle, reprise plus tard pour le compte rendu (CH-12).
 */
import { describe, expect, it } from 'vitest';
import { closeGap, gapSentence, gapSentences, interruptGaps, openGap, parseGaps } from '../../src/core/recordings/collection-gaps';

/** Heure locale fixe, quel que soit le fuseau du poste d'essai. */
const at = (h: number, m: number) => new Date(2026, 11, 8, h, m, 0).toISOString();

describe('r1-sources — intervalles non recueillis', () => {
  it('pause fermée : « de 10:12 à 10:19 (pause) »', () => {
    let g = openGap([], 'pause', at(10, 12), 732_000);
    expect(g).toEqual([{ kind: 'pause', from: at(10, 12), to: null, atMs: 732_000 }]);
    g = closeGap(g, at(10, 19));
    expect(g).toEqual([{ kind: 'pause', from: at(10, 12), to: at(10, 19), atMs: 732_000 }]);
    expect(gapSentences(g)).toEqual(['Propos non recueillis de 10:12 à 10:19 (pause)']);
  });

  it('pause en cours : « à partir de 10:12 (pause) »', () => {
    expect(gapSentences(openGap([], 'pause', at(10, 12), 1000))).toEqual(['Propos non recueillis à partir de 10:12 (pause)']);
  });

  it('panne du micro, fermée', () => {
    const g = closeGap(openGap([], 'panne', at(9, 5), 60_000), at(9, 8));
    expect(gapSentences(g)).toEqual(['Propos non recueillis de 09:05 à 09:08 (panne du micro)']);
  });

  it('pause ouverte puis interruption : l’intervalle ouvert garde `to: null`, une seule phrase', () => {
    const g = interruptGaps(openGap([], 'pause', at(10, 12), 732_000), 732_000);
    expect(g).toEqual([
      { kind: 'pause', from: at(10, 12), to: null, atMs: 732_000 },
      { kind: 'interruption', from: at(10, 12), to: null, atMs: 732_000 },
    ]);
    expect(gapSentences(g)).toEqual(['Propos non recueillis à partir de 10:12 (capture interrompue)']);
  });

  it('interruption sans heure : la durée déjà enregistrée, jamais une heure inventée', () => {
    const g = interruptGaps([], 2_530_000);
    expect(g).toEqual([{ kind: 'interruption', from: null, to: null, atMs: 2_530_000 }]);
    expect(gapSentences(g)).toEqual(['Propos non recueillis après 00:42:10 d’enregistrement (capture interrompue)']);
  });

  it('plusieurs intervalles, dans l’ordre ; fermer sans intervalle ouvert ne change rien', () => {
    let g = closeGap(openGap([], 'pause', at(10, 0), 10_000), at(10, 2));
    expect(closeGap(g, at(10, 3))).toEqual(g);
    g = interruptGaps(g, 300_000);
    expect(gapSentences(g)).toEqual(['Propos non recueillis de 10:00 à 10:02 (pause)', 'Propos non recueillis après 00:05:00 d’enregistrement (capture interrompue)']);
  });

  it('phrase d’un intervalle seul ; horloge fournie par l’appelant', () => {
    expect(gapSentence({ kind: 'pause', from: 'A', to: 'B', atMs: 0 }, (iso) => (iso === 'A' ? '08:00' : '08:30'))).toBe('Propos non recueillis de 08:00 à 08:30 (pause)');
  });

  it('lecture : `NULL` (aucun relevé, capture ancienne) reste `null` ; éléments mal formés écartés', () => {
    expect(parseGaps(null)).toBeNull();
    expect(parseGaps('[]')).toEqual([]);
    expect(parseGaps('pas du json')).toEqual([]);
    expect(parseGaps(JSON.stringify([{ kind: 'pause', from: at(10, 1), to: null, atMs: 5 }, { kind: 'autre', from: null, to: null, atMs: 1 }, { kind: 'pause', atMs: -1 }]))).toEqual([
      { kind: 'pause', from: at(10, 1), to: null, atMs: 5 },
    ]);
  });
});
