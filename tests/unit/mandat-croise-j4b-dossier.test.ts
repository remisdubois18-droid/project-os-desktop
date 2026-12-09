/**
 * Mandat D-288, vague 7 bis — essai croisé de la coordination (passage de j4b dans le dossier du projet de s36a2 ; D-298, D-301).
 *
 * La ligne d'un visa dans l'index du dossier exporté dit, comme l'encart des visas, le rôle tenu **au moment du visa** (délégation
 * comprise) et, pour un visa reçu, sa date déclarée à côté du jour d'inscription. Un visa sans relevé garde la ligne d'avant.
 * Texte attendu calculé par la règle unique `visaStandingText` (jamais recopié ici).
 */
import { describe, expect, it } from 'vitest';
import { reviewerLine, type DossierReviewer } from '../../src/core/backup/dossier';
import { visaStandingText, type VisaStanding } from '../../src/core/doc-reviews';
import { dayOfInstant } from '../../src/core/domain/obligations';

const base: DossierReviewer = { name: 'Luc Petit', verdict: 'favorable', inscribed: true, source: 'courriel du 19/12', byName: 'Claire Durand', givenAt: '2026-12-21T09:30:00.000Z' };
const standing: VisaStanding = {
  roles: [{ key: 'suppleant', label: 'Suppléant' }],
  delegations: [{ roleKey: 'budget', label: 'Responsable du budget', holder: 'Marie Martin', from: '2026-12-10', to: '2026-12-20', asKey: 'suppleant', asLabel: 'Suppléant' }],
};

describe('ligne d’un visa dans le dossier du projet (j4b × s36a2)', () => {
  it('visa reçu par délégation : rôle au moment du visa, délégation et date déclarée, après la ligne d’avant', () => {
    const before = reviewerLine(base, false);
    const line = reviewerLine({ ...base, givenAs: standing, receivedOn: '2026-12-19' }, false);
    const more = visaStandingText({ givenAs: standing, todayLabels: [], receivedOn: '2026-12-19', inscribedOn: dayOfInstant(base.givenAt) });
    expect(more).not.toBeNull();
    expect(line).toBe(`${before} — ${more}`);
    expect(line).toContain('« Suppléant » au moment du visa');
    expect(line).toContain('par délégation de Marie Martin (« Responsable du budget »)');
  });

  it('visa sans relevé ni date déclarée (avant j4b) : ligne inchangée ; visa attendu : inchangé', () => {
    expect(reviewerLine({ ...base, givenAs: null, receivedOn: null }, false)).toBe(reviewerLine(base, false));
    expect(reviewerLine({ ...base, verdict: null }, false)).toBe('Luc Petit : visa attendu');
  });
});
