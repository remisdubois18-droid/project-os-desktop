/**
 * Relecture de la version 2, documents-16 : « d’Inès », « de Paul ». Une seule aide, reprise par les phrases du noyau qui gardent « de »
 * devant un nom de personne.
 */
import { describe, expect, it } from 'vitest';
import { delegationText, guardChange, guardInscribe, reviewEventSummary, visaLine } from '../../src/core/doc-reviews';
import { carrierEvidence, type DocumentEvidenceFacts, type EvidenceRole } from '../../src/core/domain/obligations';
import { absenceHistoryText, absenceLineText, holderAbsenceText } from '../../src/core/domain/role-absence';
import { ofName } from '../../src/core/domain/text';

const INES = 'Inès Moreau';
const message = (check: { ok: boolean }): string => (check as { message?: string }).message ?? '';

describe('documents-16 — « de » devant un nom', () => {
  it('voyelle : « d’ » ; consonne et h : « de » ; le y dépend de la lettre qui suit', () => {
    expect(['Inès', 'Élodie', 'émile', 'Œdipe', 'Yves', 'une personne'].map(ofName)).toEqual(['d’Inès', 'd’Élodie', 'd’émile', 'd’Œdipe', 'd’Yves', 'd’une personne']);
    expect(['Paul', 'Hugo', 'Hélène', 'Yasmine', 'Youssef', '« RSSI »', ''].map(ofName)).toEqual(['de Paul', 'de Hugo', 'de Hélène', 'de Yasmine', 'de Youssef', 'de « RSSI »', 'de ']);
  });

  it('circuit de visa : refus, ligne du relecteur, historique, délégation', () => {
    const circuit = { state: 'open', createdByActorId: 'moi' } as const;
    const given = { name: INES, verdict: 'favorable', givenByActorId: 'autre' } as const;
    const texts = [
      message(guardInscribe(circuit, given, 'moi')),
      message(guardInscribe(circuit, { ...given, name: 'Sacha', verdict: null }, 'moi', INES)),
      message(guardChange(circuit, given, 'moi')),
      visaLine({ name: INES, verdict: 'favorable', inscribed: true, source: 'courriel', byName: 'Paul', date: 'hier' }),
      reviewEventSummary({ kind: 'visaInscribed', version: 1, name: INES, verdict: 'favorable', reason: null, source: 'courriel' }),
      reviewEventSummary({ kind: 'visaChanged', version: 1, name: INES, before: 'favorable', verdict: 'unfavorable', reason: null, cause: 'Vu', source: null }),
      delegationText({ roleKey: 'a', label: 'Sponsor', holder: INES, from: '2026-12-10', to: '2026-12-20', asKey: 'b', asLabel: 'Suppléant' }),
    ];
    for (const t of texts) expect(t).toContain('d’Inès Moreau');
    for (const t of texts) expect(t).not.toContain('de Inès');
  });

  it('absence d’un titulaire', () => {
    const a = { id: 'a1', from: '2026-12-10', to: '2026-12-20', holder: { person: INES, accountId: null }, delegates: [] };
    expect(absenceLineText(a)).toContain('absence d’Inès Moreau du 10/12 au 20/12');
    expect(absenceHistoryText('Sponsor', a, 'added')).toContain('absence d’Inès Moreau du');
    expect(holderAbsenceText({ id: a.id, holder: INES, from: a.from, to: a.to, delegates: [] })).toContain('Absence d’Inès Moreau du');
  });

  it('preuve au jalon : visa manquant, défavorable, avec réserves, visa d’un délégataire hors absence', () => {
    const role = (key: string): EvidenceRole => ({ key, label: key === 'sponsor' ? 'Sponsor' : 'Suppléant', person: key === 'sponsor' ? INES : 'Alix', accountId: null });
    const text = (verdict: 'unfavorable' | 'favorable_with_reserves' | null, name = INES, delegates: string[] = []): string => {
      const reviewers = [{ accountId: null, name, verdict, givenAt: '2026-12-12T10:00:00.000Z', receivedOn: null }];
      const facts: DocumentEvidenceFacts = { versions: 1, currentVersion: 1, lastValidatedVersion: 1, circuits: [{ version: 1, state: 'open', reviewers }] };
      return carrierEvidence({ evidence: { level: 'visa', visaRoles: ['sponsor'], reserves: 'excluded' } }, true, facts, { role }, () => delegates).gaps.map((g) => g.text).join(' | ');
    };
    expect(text(null)).toContain('visa d’Inès Moreau (« Sponsor ») manquant');
    expect(text('unfavorable')).toContain('visa défavorable d’Inès Moreau');
    expect(text('favorable_with_reserves')).toContain('visa d’Inès Moreau (« Sponsor ») avec réserves');
    expect(text('unfavorable', 'Alix', ['suppleant'])).toContain('visa d’Alix (« Suppléant ») : aucune absence d’Inès Moreau déclarée à cette date');
  });
});
