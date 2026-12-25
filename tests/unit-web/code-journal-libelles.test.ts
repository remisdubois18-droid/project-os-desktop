/**
 * UC-36 / UC-37, tranche C5b : libellés du Journal pour l'invitation (genre `access_invitation`, quatre actions) et
 * distinction du retrait et de la remise de l'exigence de code (`access.station_policy_set`). Aucun identifiant brut
 * à l'écran. Rendu de texte seulement, sans importer le serveur.
 */
import { describe, expect, it } from 'vitest';
import { journalActionText } from '../../src/renderer/features/projects/action-labels';
import { actionLabel, describeProjectEvent } from '../../src/renderer/features/projects/history-text';
import { KIND_LABELS } from '../../src/core/journal/kind-labels';
import { elementTypeLabel } from '../../src/renderer/features/history/JournalPage';
import type { HistoryEvent } from '../../src/core/contracts/entities';

const event = (action: string, changes: { field: string; before: unknown; after: unknown }[] = []): HistoryEvent => ({ action, entityKind: 'access_invitation', changes, data: null }) as unknown as HistoryEvent;

describe('Journal : invitation', () => {
  it('le genre et les quatre actions ont un libellé en français', () => {
    expect(KIND_LABELS['access_invitation']).toBe('Invitation');
    expect(journalActionText('access.invitation_issued', 'access_invitation')).toBe('Invitation émise');
    expect(journalActionText('access.invitation_revoked', 'access_invitation')).toBe('Invitation annulée');
    expect(journalActionText('access.invitation_locked', 'access_invitation')).toBe('Invitation caduque');
    expect(journalActionText('access.account_claimed', 'access_invitation')).toBe('Compte pris avec une invitation');
  });

  it('l’historique d’un projet reprend ces libellés (minuscule initiale) et nomme le genre', () => {
    expect(actionLabel(event('access.invitation_issued'))).toBe('invitation émise');
    expect(actionLabel(event('access.account_claimed'))).toBe('compte pris avec une invitation');
    const method = { definition: { objectTypes: [], workflows: [] } } as never;
    expect(describeProjectEvent(event('access.invitation_revoked'), method, new Map()).subject).toBe('Invitation');
  });
});

describe('Journal : filtre « Type d’élément »', () => {
  it('un genre que le serveur rend sous son identifiant brut est affiché par son libellé ; un libellé déjà lisible reste', () => {
    expect(elementTypeLabel({ value: 'access_invitation', label: 'access_invitation' })).toBe('Invitation');
    expect(elementTypeLabel({ value: 'access_account', label: 'access_account' })).toBe('Compte');
    expect(elementTypeLabel({ value: 'item:action', label: 'Action' })).toBe('Action');
    expect(elementTypeLabel({ value: 'inconnu', label: 'inconnu' })).toBe('inconnu');
  });
});

describe('Journal : exigence de code', () => {
  const retrait = [{ field: 'codeRequirement', before: 'exigé', after: 'retiré' }];
  const remise = [{ field: 'codeRequirement', before: 'retiré', after: 'exigé' }];

  it('le retrait et la remise se distinguent dans la liste', () => {
    expect(journalActionText('access.station_policy_set', 'workspace', retrait)).toBe('Exigence de code retirée sur ce poste');
    expect(journalActionText('access.station_policy_set', 'workspace', remise)).toBe('Exigence de code remise sur ce poste');
    expect(actionLabel({ ...event('access.station_policy_set', retrait), entityKind: 'workspace' } as HistoryEvent)).toBe('exigence de code retirée sur ce poste');
    expect(actionLabel({ ...event('access.station_policy_set', remise), entityKind: 'workspace' } as HistoryEvent)).toBe('exigence de code remise sur ce poste');
  });

  it('sans changement lisible, le libellé général reste (ancien événement)', () => {
    expect(journalActionText('access.station_policy_set', 'workspace')).toBe('Exigence de code à la sélection réglée');
    expect(journalActionText('access.station_policy_set', 'workspace', [{ field: 'autre', after: 'x' }])).toBe('Exigence de code à la sélection réglée');
  });
});
