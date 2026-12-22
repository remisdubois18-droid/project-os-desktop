/**
 * BAO-21, étape 3 (UC-27, UC-36) : règles pures du circuit de visa d'un document (`src/core/doc-reviews`). État du circuit et mots,
 * motif exigé, visa reçu inscrit par l'ouvreur seulement, changement (circuit ouvert seulement, cause exigée), version.
 */
import { describe, expect, it } from 'vitest';
import {
  REVIEWERS_MAX,
  VISA_CAUSE_MAX,
  VISA_LABELS,
  VISA_REASON_MAX,
  VISA_SOURCE_MAX,
  VISA_VERDICTS,
  checkCause,
  checkReviewers,
  checkSource,
  checkVisaText,
  circuitSummary,
  guardChange,
  guardEnd,
  guardInscribe,
  reviewEventSummary,
  versionNotice,
  visaLine,
  type ReviewerFacts,
} from '../../src/core/doc-reviews';

const OPEN = { state: 'open', createdByActorId: 'paul' } as const;
const CLOSED = { state: 'closed', createdByActorId: 'paul' } as const;
const WITHDRAWN = { state: 'withdrawn', createdByActorId: 'paul' } as const;
const reviewer = (over: Partial<ReviewerFacts> = {}): ReviewerFacts => ({ name: 'Lucie', verdict: null, givenByActorId: null, ...over });

describe('mots du visa et motif', () => {
  it('trois mots, sans dérogation, libellés en français', () => {
    expect([...VISA_VERDICTS]).toEqual(['favorable', 'favorable_with_reserves', 'unfavorable']);
    expect(VISA_LABELS).toEqual({ favorable: 'Favorable', favorable_with_reserves: 'Favorable avec réserves', unfavorable: 'Défavorable' });
  });

  it('motif obligatoire pour une réserve et pour un refus, facultatif pour « Favorable »', () => {
    expect(checkVisaText('favorable', undefined)).toEqual({ ok: true, value: null });
    expect(checkVisaText('favorable', '   ')).toEqual({ ok: true, value: null });
    expect(checkVisaText('favorable', ' Très bien \r\n')).toEqual({ ok: true, value: 'Très bien' });
    for (const verdict of ['favorable_with_reserves', 'unfavorable'] as const) {
      expect(checkVisaText(verdict, undefined)).toMatchObject({ ok: false, code: 'VALIDATION', path: 'reason' });
      expect(checkVisaText(verdict, ' \n ')).toMatchObject({ ok: false, code: 'VALIDATION' });
      expect(checkVisaText(verdict, 'Le chapitre 3 est à revoir')).toEqual({ ok: true, value: 'Le chapitre 3 est à revoir' });
    }
  });

  it('bornes : motif et cause de 2 000 signes, source de 200', () => {
    expect(VISA_REASON_MAX).toBe(2000);
    expect(VISA_CAUSE_MAX).toBe(2000);
    expect(VISA_SOURCE_MAX).toBe(200);
    expect(checkVisaText('unfavorable', 'a'.repeat(2000)).ok).toBe(true);
    expect(checkVisaText('unfavorable', 'a'.repeat(2001))).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(checkVisaText('favorable', 'a'.repeat(2001))).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(checkCause('a'.repeat(2000)).ok).toBe(true);
    expect(checkCause('a'.repeat(2001))).toMatchObject({ ok: false, code: 'VALIDATION', path: 'cause' });
    expect(checkSource('a'.repeat(200)).ok).toBe(true);
    expect(checkSource('a'.repeat(201))).toMatchObject({ ok: false, code: 'VALIDATION', path: 'source' });
  });

  it('cause du changement et source d’un visa reçu : obligatoires', () => {
    expect(checkCause(undefined)).toMatchObject({ ok: false, code: 'VALIDATION', path: 'cause' });
    expect(checkCause('  ')).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(checkCause(' Relecture de l’annexe ')).toEqual({ ok: true, value: 'Relecture de l’annexe' });
    expect(checkSource(undefined)).toMatchObject({ ok: false, code: 'VALIDATION', path: 'source' });
    expect(checkSource('')).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(checkSource(' courriel du 3 mars ')).toEqual({ ok: true, value: 'courriel du 3 mars' });
  });
});

describe('inscrire un visa reçu', () => {
  const external = reviewer({ name: 'Maître Durand' });
  it('seulement par la personne qui a ouvert le circuit ; le nom n’est qu’un libellé', () => {
    expect(guardInscribe(OPEN, external, 'paul')).toEqual({ ok: true, value: null });
    expect(guardInscribe(OPEN, external, 'lucie')).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(guardInscribe(OPEN, reviewer({ name: 'Paul' }), 'Paul')).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(guardInscribe({ ...OPEN, createdByActorId: '' }, external, '')).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('circuit clos ou retiré, ou visa déjà inscrit : refusé', () => {
    expect(guardInscribe(CLOSED, external, 'paul')).toMatchObject({ ok: false, code: 'IMMUTABLE' });
    expect(guardInscribe(WITHDRAWN, external, 'paul')).toMatchObject({ ok: false, code: 'IMMUTABLE' });
    expect(guardInscribe(OPEN, { ...external, verdict: 'favorable', givenByActorId: 'paul' }, 'paul')).toMatchObject({ ok: false, code: 'IMMUTABLE' });
  });
});

describe('changer un visa (réponse du propriétaire : tant que le circuit est ouvert, avec la cause)', () => {
  const inscribed = reviewer({ name: 'Maître Durand', verdict: 'unfavorable', givenByActorId: 'paul' });
  it('par l’ouvreur qui l’avait inscrit seulement', () => {
    expect(guardChange(OPEN, inscribed, 'paul')).toEqual({ ok: true, value: null });
    expect(guardChange(OPEN, inscribed, 'lucie')).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    // Inscrit par un autre que l'ouvreur (état impossible par les gardes, forgé) : personne ne le change.
    expect(guardChange(OPEN, { ...inscribed, givenByActorId: 'lucie' }, 'paul')).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(guardChange(OPEN, { ...inscribed, givenByActorId: 'lucie' }, 'lucie')).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('circuit clos ou retiré : refusé ; aucun visa en place : refusé', () => {
    expect(guardChange(WITHDRAWN, inscribed, 'paul')).toMatchObject({ ok: false, code: 'IMMUTABLE' });
    expect(guardChange(CLOSED, inscribed, 'paul')).toMatchObject({ ok: false, code: 'IMMUTABLE' });
    expect(guardChange(OPEN, reviewer({ givenByActorId: 'paul' }), 'paul')).toMatchObject({ ok: false, code: 'VALIDATION' });
  });
});

describe('clore ou retirer', () => {
  it('seulement un circuit ouvert', () => {
    expect(guardEnd(OPEN)).toEqual({ ok: true, value: null });
    expect(guardEnd(CLOSED)).toMatchObject({ ok: false, code: 'IMMUTABLE' });
    expect(guardEnd(WITHDRAWN)).toMatchObject({ ok: false, code: 'IMMUTABLE' });
  });
});

describe('relecteurs nommés à l’ouverture', () => {
  it('nommés par leur nom, blancs de bord retirés ; `accountId` reste nul (forme des événements écrits)', () => {
    expect(checkReviewers([{ name: 'Lucie' }, { name: ' Maître Durand ' }])).toEqual({
      ok: true,
      value: [{ accountId: null, name: 'Lucie' }, { accountId: null, name: 'Maître Durand' }],
    });
  });

  it('au moins un relecteur, vingt au plus, nom non vide', () => {
    expect(checkReviewers([])).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(checkReviewers([{ name: '  ' }])).toMatchObject({ ok: false, code: 'VALIDATION' });
    const many = Array.from({ length: REVIEWERS_MAX + 1 }, (_, i) => ({ name: `Personne ${i}` }));
    expect(checkReviewers(many)).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(checkReviewers(many.slice(0, REVIEWERS_MAX)).ok).toBe(true);
  });

  it('doublons refusés : même nom, aux blancs près ; une casse différente n’est pas le même nom', () => {
    expect(checkReviewers([{ name: 'Durand' }, { name: 'durand' }]).ok).toBe(true);
    expect(checkReviewers([{ name: 'Durand' }, { name: ' Durand' }])).toMatchObject({ ok: false, code: 'VALIDATION' });
  });
});

describe('état du circuit', () => {
  const r = (verdict: ReviewerFacts['verdict']) => ({ verdict });
  it('« 2 visas sur 3, 1 réserve »', () => {
    expect(circuitSummary('open', [r('favorable'), r('favorable_with_reserves'), r(null)]).text).toBe('2 visas sur 3, 1 réserve');
  });

  it('accords et mots écrits : aucun visa, un seul, défavorable, plusieurs réserves', () => {
    expect(circuitSummary('open', [r(null), r(null)]).text).toBe('Aucun visa sur 2');
    expect(circuitSummary('open', [r('favorable'), r(null)]).text).toBe('1 visa sur 2');
    expect(circuitSummary('open', [r('unfavorable')]).text).toBe('1 visa sur 1, 1 défavorable');
    expect(circuitSummary('open', [r('favorable_with_reserves'), r('favorable_with_reserves'), r('unfavorable'), r('unfavorable')]).text).toBe('4 visas sur 4, 2 réserves, 2 défavorables');
    expect(circuitSummary('open', [r('favorable'), r('unfavorable')])).toMatchObject({ total: 2, given: 2, favorable: 1, reserves: 0, unfavorable: 1 });
  });

  it('l’état clos ou retiré est écrit, jamais seulement une couleur', () => {
    expect(circuitSummary('closed', [r('favorable')]).text).toBe('Circuit clos : 1 visa sur 1');
    expect(circuitSummary('withdrawn', [r(null)]).text).toBe('Circuit retiré : aucun visa sur 1');
  });
});

describe('version', () => {
  it('un visa porte sur sa version : une version nouvelle n’est pas visée, et l’encart le dit', () => {
    expect(versionNotice(2, 2)).toBeNull();
    expect(versionNotice(2, 3)).toBe('Ces visas portent sur la version 2 ; la version 3 n’est pas visée.');
    expect(versionNotice(2, null)).toBeNull();
  });
});

describe('résumé d’un événement de visa (ligne lisible de l’historique de l’élément, sans clé technique)', () => {
  it('ouverture, visa reçu inscrit, fin de circuit', () => {
    expect(reviewEventSummary({ kind: 'opened', version: 2, reviewers: 3, dueOn: '2027-03-12' })).toBe('Circuit de visa ouvert sur la version 2 : 3 relecteurs, visas souhaités pour le 12/03/2027');
    expect(reviewEventSummary({ kind: 'opened', version: 1, reviewers: 1, dueOn: null })).toBe('Circuit de visa ouvert sur la version 1 : 1 relecteur');
    expect(reviewEventSummary({ kind: 'visaInscribed', version: 2, name: 'Maître Durand', verdict: 'favorable', reason: null, source: 'courriel du 3 mars' })).toBe('Visa reçu de Maître Durand inscrit (version 2) : Favorable — source : courriel du 3 mars');
    expect(reviewEventSummary({ kind: 'closed', version: 2 })).toBe('Circuit de visa clos (version 2)');
    expect(reviewEventSummary({ kind: 'withdrawn', version: 2 })).toBe('Circuit de visa retiré (version 2)');
  });

  it('changement : l’ancien visa, le nouveau et la cause sont dans la ligne', () => {
    expect(reviewEventSummary({ kind: 'visaChanged', version: 2, name: 'Maître Durand', before: 'favorable', verdict: 'favorable_with_reserves', reason: 'Clause 4', cause: 'Second courriel', source: 'courriel du 9 mars' })).toBe(
      'Visa reçu de Maître Durand changé (version 2) : Favorable → Favorable avec réserves — motif : Clause 4 — cause : Second courriel — source : courriel du 9 mars',
    );
  });
});

describe('phrase d’un visa : jamais « posé par X » pour un visa inscrit par un autre', () => {
  const at = '12/03/2027';
  it('ligne ancienne (`inscribed` faux) : reste lisible', () => {
    expect(visaLine({ name: 'Lucie', verdict: 'favorable', inscribed: false, source: null, byName: 'Lucie', date: at })).toBe('Visa de Lucie : Favorable, posé par Lucie le 12/03/2027');
  });

  it('visa reçu : « inscrit sur ce poste par Y (nom du profil) »', () => {
    const line = visaLine({ name: 'Lucie', verdict: 'favorable_with_reserves', inscribed: true, source: 'papier signé', byName: 'Rémi', date: at });
    expect(line).toBe('Visa de Lucie : Favorable avec réserves, inscrit sur ce poste par Rémi (nom du profil) le 12/03/2027, source : papier signé');
    expect(line).not.toContain('posé par');
  });
});
