/**
 * Fiche détaillée d'une connexion à un outil (CORR-V11C-RESTES, défauts 1 et 7) : vocabulaire d'un outil (genre, colonne,
 * maître, légende de l'identité), jamais celui d'un fichier. Fonctions pures de `labels.ts`.
 */
import { describe, expect, it } from 'vitest';
import { connectionFacts } from '../../src/renderer/features/connectors/labels';

const base = { kind: 'spreadsheet' as const, calendar: null, spreadsheet: { idColumn: 'Identifiant' } };

describe('vocabulaire de la fiche d’une connexion', () => {
  it('outil REST ou standard : genre, colonne, maître et légende d’un outil', () => {
    for (const kind of ['rest', 'git']) {
      const f = connectionFacts({ ...base, transport: 'webdav', remote: { kind } } as never);
      expect(f.genre).toBe('Connexion à un outil (lecture seule)');
      expect(f.columnHeader).toBe('Donnée de l’outil');
      expect(f.master('file')).toBe('Source');
      expect(f.master('project')).toBe('Project OS');
      expect(f.idLegend).toMatch(/identifiant de chaque enregistrement de l’outil/);
      expect(f.idLegend).not.toMatch(/colonne des références/);
    }
  });
  it('tableur : le vocabulaire d’un fichier est conservé', () => {
    const f = connectionFacts({ ...base, transport: 'file', remote: null, spreadsheet: { idColumn: 'Référence' } } as never);
    expect(f.genre).toBe('Tableur d’échange (CSV ou Excel)');
    expect(f.columnHeader).toBe('Colonne du fichier');
    expect(f.master('file')).toBe('Fichier');
    expect(f.idLegend).toBe('colonne des références : « Référence »');
  });
  it('agenda entrant : inchangé', () => {
    const f = connectionFacts({ ...base, kind: 'calendar', transport: 'file', remote: null, calendar: { direction: 'incoming' } } as never);
    expect(f.genre).toBe('Agenda entrant (ICS)');
    expect(f.idLegend).toBe('UID exact, fichier en lecture seule');
  });
});
