/**
 * F1B étape 1 — D-88 : AUCUN code de vérification à recopier. Ce fichier prouve l'absence de la forme « code » dans le noyau
 * (la fiche d'origine prévoyait `verificationCode`) et que la comparaison à l'œil se fait sur l'identifiant court.
 */
import { describe, expect, it } from 'vitest';
import * as domain from '../../src/core/domain/project-signature';
import * as contract from '../../src/core/contracts/project-signature';
import { PROJECT_FILE_REASONS } from '../../src/core/contracts/project-file';

describe('F1B — aucune saisie de code (D-88)', () => {
  it('le noyau n’expose aucune fonction ni aucune raison de code de vérification', () => {
    const names = [...Object.keys(domain), ...Object.keys(contract), ...PROJECT_FILE_REASONS].join(' ').toLowerCase();
    expect(names).not.toMatch(/verificationcode|parseverification|codematches|code_mismatch/);
  });
  it('deux ordinateurs différents ont des identifiants courts différents dans les cas usuels', () => {
    const a = domain.shortFingerprint('0123456789abcdef'.repeat(4));
    const b = domain.shortFingerprint('fedcba9876543210'.repeat(4));
    expect(a).not.toBe(b);
  });
});
