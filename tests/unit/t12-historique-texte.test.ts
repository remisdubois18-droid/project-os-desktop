/**
 * T12 — « par la règle … » / « par une règle » dans l'historique : la ligne de la règle (lue par qui lit le projet entier) dit son nom ; sans nom, rien n'est ajouté ;
 * les lignes de carte gardent leur résumé de la liste fermée, sans nom. Chaque action `rules.*` a un libellé du Journal.
 */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, MethodVersionRecord } from '../../src/core/contracts/entities';
import { ACTION_LABELS } from '../../src/core/journal/action-labels';
import { actionLabel, describeItemEvent, moduleSummary } from '../../src/renderer/features/projects/history-text';

const ev = (action: string, data: unknown): HistoryEvent => ({ id: 'e', seq: 1, at: '2026-03-10T12:00:00.000Z', actorId: 'a', actorName: 'Moi', projectId: 'p', entityKind: 'board', entityId: 'x', action, changes: [], data } as unknown as HistoryEvent);
import { methodeIncident } from '../fixtures/champs-sous-condition';

describe('T12 : « par la règle … » dans l’historique', () => {
  it('la ligne de la règle cite son nom ; sans nom : rien n’est ajouté', () => {
    expect(moduleSummary(ev('rules.applied', { summary: 'Une règle automatique a été appliquée', Règle: 'Clore' }))).toBe('Une règle automatique a été appliquée : par la règle « Clore »');
    expect(moduleSummary(ev('rules.applied', { summary: 'Une règle automatique a été appliquée', Règle: '' }))).toBe('Une règle automatique a été appliquée');
    expect(moduleSummary(ev('rules.applied', { summary: 'Une règle automatique a été appliquée' }))).toBe('Une règle automatique a été appliquée');
  });
  it('règle qui n’a pas pu agir : l’action et le résumé disent la même chose, anciennes lignes « appliquée » comprises (mots-5)', () => {
    for (const action of ['rules.skipped', 'rules.applied']) {
      const e = ev(action, { summary: 'Une règle automatique n’a pas pu être appliquée', Règle: 'Clore' });
      expect(actionLabel(e)).toBe('une règle automatique n’a pas pu agir');
      expect(moduleSummary(e)).toBe('Une règle automatique n’a pas pu être appliquée : « Clore »');
      expect(moduleSummary(ev(action, { summary: 'Une règle automatique n’a pas pu être appliquée' }))).toBe('Une règle automatique n’a pas pu être appliquée');
    }
    expect(actionLabel(ev('rules.applied', { summary: 'Une règle automatique a été appliquée' }))).toBe('règle automatique appliquée');
  });
  it('les autres lignes gardent leur résumé tel quel (jamais de nom ajouté sur la carte)', () => {
    expect(moduleSummary(ev('rules.fired', { summary: 'Une règle automatique a agi sur cette carte', Règle: 'Clore' }))).toBe('Une règle automatique a agi sur cette carte');
    expect(moduleSummary(ev('automation.run_started', { summary: 'Bouton utilisé' }))).toBe('Bouton utilisé');
    expect(moduleSummary(ev('rules.created', {}))).toBeNull();
  });
  it('chaque action de T12 a son libellé', () => {
    for (const a of ['rules.created', 'rules.changed', 'rules.enabled', 'rules.disabled', 'rules.archived', 'rules.restored', 'rules.fired', 'rules.skipped', 'rules.applied', 'rules.cap', 'rules.cap_set']) expect(ACTION_LABELS[a], a).toBeTruthy();
  });
});

describe('champs remplis par un changement de statut (D-596)', () => {
  it('dits après le statut', () => {
    const def = methodeIncident();
    const e = { ...ev('transitioned', null), entityKind: 'item', changes: [{ field: 'state', before: 'ouvert', after: 'resolu' }, { field: 'fields.solution', before: null, after: 'Câble changé' }] } as HistoryEvent;
    expect(describeItemEvent(e, def.objectTypes[0], { definition: def } as MethodVersionRecord, 'incident')).toBe('Statut : Ouvert → Résolu ; Solution : (vide) → Câble changé');
  });
});
