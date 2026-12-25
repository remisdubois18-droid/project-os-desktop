/**
 * W4-1 (D-222), Demande 2 de W3-1 : le détail d’un événement du Journal libelle champs et valeurs avec la méthode du
 * projet (comme l’onglet Historique), jamais « status », « closed », « a_faire », « currentPhase », « date_decision »…
 */
import { describe, expect, it } from 'vitest';
import type { AuditEvent } from '../../src/core/contracts/api/backup';
import { changeLabel, changeValue, type JournalMethod } from '../../src/renderer/features/history/journal-labels';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';

const ev = (entityKind: string, itemTypeKey: string | null = null): AuditEvent =>
  ({ seq: 1, id: 'e', at: '', actorId: null, actorName: null, projectId: 'p', entityKind, entityId: 'x', action: 'updated', changes: [], data: null, correlationId: null, subject: '', projectName: null, itemTypeKey }) as AuditEvent;

const simple: JournalMethod = { definition: simpleMethod_1_3_0, names: new Map([['builtin.simple', 'Méthode simple']]) };
const hybride: JournalMethod = { definition: hybride_1_0_0 };

describe('W4-1 — détail du Journal : libellés de la méthode du projet', () => {
  it('projet : statut, étape, méthode', () => {
    expect(changeLabel(ev('project'), 'status', simple)).toBe('Statut');
    expect(changeValue(ev('project'), 'status', 'closed', simple)).toBe('Clôturé');
    expect(changeValue(ev('project'), 'status', 'archived', simple)).toBe('Archivé');
    expect(changeLabel(ev('project'), 'currentPhase', hybride)).toBe('Étape');
    expect(changeValue(ev('project'), 'currentPhase', 'cadrage', hybride)).toBe('Cadrage');
    expect(changeValue(ev('project'), 'currentPhase', null, hybride)).toBe('(vide)');
    expect(changeLabel(ev('project'), 'methodKey', simple)).toBe('Méthode');
    expect(changeValue(ev('project'), 'methodKey', 'builtin.simple', simple)).toBe('Méthode simple');
  });

  it('élément : étape de l’élément par la méthode, jamais la clé (revue g48, journal-1)', () => {
    expect(changeLabel(ev('item', 'action'), 'phase', hybride)).toBe('Étape');
    expect(changeValue(ev('item', 'action'), 'phase', 'cadrage', hybride)).toBe('Cadrage');
    expect(changeValue(ev('item', 'action'), 'phase', 'realisation', hybride)).not.toBe('realisation');
    expect(changeValue(ev('item', 'action'), 'phase', 'cadrage', null)).toBe('une étape de la méthode');
  });

  it('action : état par le workflow de la méthode', () => {
    expect(changeLabel(ev('item', 'action'), 'state', simple)).toBe('Statut');
    expect(changeValue(ev('item', 'action'), 'state', 'a_faire', simple)).toBe('À faire');
    expect(changeValue(ev('item', 'action'), 'state', 'terminee', simple)).toBe('Terminée');
  });

  it('décision : champs de la méthode et date lisible', () => {
    expect(changeLabel(ev('item', 'decision'), 'fields.decideur', simple)).toBe('Décideur');
    expect(changeLabel(ev('item', 'decision'), 'fields.date_decision', simple)).toBe('Date de décision');
    expect(changeValue(ev('item', 'decision'), 'fields.date_decision', '2026-11-13', simple)).toBe('13/11/2026');
    expect(changeValue(ev('item', 'decision'), 'fields.decideur', null, simple)).toBe('(vide)');
  });

  it('réunion : points de l’ordre du jour, sans identifiant', () => {
    expect(changeLabel(ev('meeting'), 'agenda.01a1d421-0000-4000-8000-000000000000.notes', simple)).toBe('Notes d’un point de l’ordre du jour');
    expect(changeLabel(ev('meeting'), 'generalNotes', simple)).toBe('Notes générales');
    expect(changeValue(ev('meeting'), 'agenda.x.uncertain', true, simple)).toBe('Oui');
  });

  it('étapes et rôles de projet', () => {
    expect(changeLabel(ev('project'), 'phases.cadrage.plannedEnd', hybride)).toBe('Fin prévue de l’étape « Cadrage »');
    expect(changeLabel(ev('project'), 'roles.chef_projet', hybride)).toBe('Rôle « Chef de projet »');
    expect(changeLabel(ev('project'), 'roles.chef_projet.accountId', hybride)).toBe('Rôle « Chef de projet » : compte associé');
  });

  it('sans méthode connue : libellés génériques, jamais une clé', () => {
    expect(changeLabel(ev('item', 'decision'), 'fields.decideur', null)).toBe('Champ personnalisé');
    expect(changeLabel(ev('project'), 'phases.cadrage.plannedEnd', null)).toBe('Fin prévue d’une étape');
    expect(changeLabel(ev('project'), 'roles.chef_projet', null)).toBe('Rôle du projet');
    expect(changeValue(ev('project'), 'currentPhase', 'cadrage', null)).toBe('une étape de la méthode');
    expect(changeValue(ev('project'), 'status', 'archived', null)).toBe('Archivé');
    expect(changeLabel(ev('item'), 'champ_inconnu_du_module', null)).toBe('Autre information');
  });
});
