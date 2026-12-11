/**
 * Mandat D-288, tranche s24a (situation 24 : avis SSI, visa métier) — nature d'un avis : le rôle du projet que tient le relecteur.
 * Une seule règle (CH-12) : `isRolePerson` du noyau, celle de la preuve au jalon, exportée sans changement. L'écran ne fait que
 * la redire : rôles de la méthode (`inMethod`) qui ont une personne ; aucun rôle : rien ; jamais « (s) ».
 */
import { describe, expect, it } from 'vitest';
import type { ProjectRoleView } from '../../src/core/contracts/entities';
import { isRolePerson } from '../../src/core/domain/obligations';

// Module d'écran chargé par un chemin non littéral : la vérification de types de `tests/unit` (sans DOM) ne suit pas ses imports React.
type RoleText = (r: { accountId: string | null; name: string }, roles: readonly ProjectRoleView[] | null | undefined) => string | null;
const SCREEN = '../../src/renderer/features/docreviews/visa-model';
const { reviewerRoleText } = (await import(/* @vite-ignore */ SCREEN)) as { reviewerRoleText: RoleText };

const role = (o: Partial<ProjectRoleView> & { key: string; label: string }): ProjectRoleView => ({ description: null, person: null, accountId: null, inMethod: true, phases: [], ...o });
const RSSI = role({ key: 'rssi', label: 'RSSI', person: 'Paul Durand' });
const METIER = role({ key: 'metier', label: 'Référent métier', person: 'Sophie Bernard' });
const sansCompte = (name: string) => ({ accountId: null, name });

describe('règle du noyau exportée telle quelle', () => {
  it('isRolePerson : même règle que la preuve (nom sans compte, compte en équipe)', () => {
    expect(isRolePerson({ key: 'rssi', label: 'RSSI', person: 'Paul Durand', accountId: null }, sansCompte(' Paul   Durand '))).toBe(true);
    expect(isRolePerson({ key: 'rssi', label: 'RSSI', person: 'Paul Durand', accountId: 'acc-paul' }, sansCompte('Paul Durand'))).toBe(false);
  });
});

describe('reviewerRoleText : le rôle du relecteur dans le projet', () => {
  it('un rôle', () => {
    expect(reviewerRoleText(sansCompte('Paul Durand'), [RSSI, METIER])).toBe('rôle « RSSI »');
    expect(reviewerRoleText(sansCompte('Sophie Bernard'), [RSSI, METIER])).toBe('rôle « Référent métier »');
  });

  it('deux rôles, accordés sans « (s) »', () => {
    const t = reviewerRoleText(sansCompte('Paul Durand'), [RSSI, { ...METIER, person: 'Paul Durand' }]);
    expect(t).toBe('rôles « RSSI », « Référent métier »');
    expect(t).not.toContain('(s)');
  });

  it('aucun rôle, personne non attribuée, rôles non lus : rien', () => {
    expect(reviewerRoleText(sansCompte('Claire'), [RSSI, METIER])).toBeNull();
    expect(reviewerRoleText(sansCompte('Paul Durand'), [{ ...RSSI, person: null }])).toBeNull();
    expect(reviewerRoleText(sansCompte('Paul Durand'), [])).toBeNull();
    expect(reviewerRoleText(sansCompte('Paul Durand'), null)).toBeNull();
  });

  it('espaces en trop dans le nom : même règle que la preuve', () => {
    expect(reviewerRoleText(sansCompte('  Paul    Durand '), [RSSI])).toBe('rôle « RSSI »');
    expect(reviewerRoleText(sansCompte('Paul Durant'), [RSSI])).toBeNull();
  });

  it('espace d’équipe : rôle avec compte, relecteur du même compte (dit) ; homonyme sans compte (rien) ; autre compte (rien)', () => {
    const rssi = { ...RSSI, accountId: 'acc-paul' };
    expect(reviewerRoleText({ accountId: 'acc-paul', name: 'P. Durand' }, [rssi])).toBe('rôle « RSSI »');
    expect(reviewerRoleText(sansCompte('Paul Durand'), [rssi])).toBeNull();
    expect(reviewerRoleText({ accountId: 'acc-autre', name: 'Paul Durand' }, [rssi])).toBeNull();
    // Rôle sans compte : un relecteur qui a un compte n'est pas la personne attribuée par son nom.
    expect(reviewerRoleText({ accountId: 'acc-paul', name: 'Paul Durand' }, [RSSI])).toBeNull();
  });

  it('rôle retiré de la méthode (inMethod: false) : rien', () => {
    expect(reviewerRoleText(sansCompte('Paul Durand'), [{ ...RSSI, inMethod: false }])).toBeNull();
    expect(reviewerRoleText(sansCompte('Paul Durand'), [{ ...RSSI, inMethod: false }, METIER])).toBeNull();
    expect(reviewerRoleText(sansCompte('Paul Durand'), [{ ...RSSI, inMethod: false }, { ...METIER, person: 'Paul Durand' }])).toBe('rôle « Référent métier »');
  });
});
