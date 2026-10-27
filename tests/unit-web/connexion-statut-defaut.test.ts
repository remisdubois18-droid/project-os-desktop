/**
 * « Statut » à la création d'une connexion à un outil (fiche CORR-UX-NOTIFS-STATUT, D-50, B) : décoché au départ (sans
 * correspondance de valeurs choisie, la première synchronisation mettait toutes les lignes en erreur) ; coché sans
 * correspondance, l'écran l'explique avant la synchronisation. Les autres champs proposés d'office ne changent pas.
 */
import { describe, expect, it } from 'vitest';
import type { ConnectorInspection } from '../../src/core/contracts/api/connectors';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { rowsFrom, stateMappingNotice } from '../../src/renderer/features/connectors/ConnectionForm';

const inspection = (): ConnectorInspection => ({
  type: { key: 'action', label: 'Action' },
  targets: [
    { key: 'title', label: 'Titre' },
    { key: 'state', label: 'Statut' },
    { key: 'field:description', label: 'Description' },
  ] as ConnectorInspection['targets'],
  file: null,
  suggestion: {
    idColumn: 'Référence',
    typeKey: 'action',
    fields: [
      { target: 'title', column: 'Titre', master: 'project' },
      { target: 'state', column: 'Statut', master: 'project' },
      { target: 'field:description', column: 'Description', master: 'project' },
    ],
  } as unknown as SpreadsheetConfig,
  problems: [],
});
const READABLE = ['#', 'Titre', 'Statut', 'Description'];
const enabled = (rows: ReturnType<typeof rowsFrom>) => Object.fromEntries(rows.map((r) => [r.target, r.enabled]));

describe('proposition d’office à la création d’une connexion à un outil', () => {
  it('« Statut » n’est pas coché au départ ; les autres champs lus par l’outil le restent', () => {
    expect(enabled(rowsFrom(inspection(), null, READABLE))).toEqual({ title: true, state: false, 'field:description': true });
  });
  it('la colonne de « Statut » reste proposée, prête si on le coche', () => {
    expect(rowsFrom(inspection(), null, READABLE).find((r) => r.target === 'state')?.column).toBe('Statut');
  });
  it('une connexion existante garde son choix (« Statut » coché reste coché)', () => {
    const cfg = inspection().suggestion;
    expect(enabled(rowsFrom(inspection(), cfg, READABLE)).state).toBe(true);
  });
  it('un tableur d’échange (sans outil) est inchangé', () => {
    expect(enabled(rowsFrom(inspection(), null)).state).toBe(true);
  });
});

describe('message si « Statut » est coché sans correspondance de valeurs', () => {
  const MESSAGE = 'Pour synchroniser le statut, indiquez d’abord comment les valeurs de l’outil correspondent aux états du projet.';
  const rows = (state: boolean) => [{ target: 'state', enabled: state }];
  it('explique avant la première synchronisation', () => {
    expect(stateMappingNotice(rows(true), undefined, true)).toBe(MESSAGE);
    expect(stateMappingNotice(rows(true), {}, true)).toBe(MESSAGE);
  });
  it('se tait si « Statut » est décoché, si une correspondance existe, ou hors outil', () => {
    expect(stateMappingNotice(rows(false), undefined, true)).toBeNull();
    expect(stateMappingNotice(rows(true), { state: { Nouveau: 'todo' } }, true)).toBeNull();
    expect(stateMappingNotice(rows(true), undefined, false)).toBeNull();
  });
});
