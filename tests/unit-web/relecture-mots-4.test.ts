/**
 * Relecture, défaut mots-4 (UC-16) : la fenêtre « Exporter… » du Planning et du Calendrier annonçait « références, titres, statuts… » sans dire que
 * les dates manquaient. Elle nomme désormais les colonnes du fichier, celles que l'export écrit (`viewTable`).
 */
import { describe, expect, it } from 'vitest';
import type { ViewKind } from '../../src/core/contracts/method';
import { DEFAULT_VIEW_TABLE_OPTIONS, viewTable } from '../../src/core/domain/view-table';
import { exportFileText } from '../../src/renderer/features/documents/export-scope';
import { action, def } from '../helpers/vues-planning';

const viewOf = (kind: ViewKind) => def.views.find((v) => v.kind === kind)!;
const PARENT = 'Un élément qui a des sous-éléments y prend leurs dates, comme à l’écran.';

describe('ce que la fenêtre annonce', () => {
  it('Planning et Calendrier : les colonnes du fichier, et les dates d’un élément qui a des sous-éléments', () => {
    for (const kind of ['timeline', 'calendar'] as const) {
      expect(exportFileText(def, viewOf(kind)), kind).toBe(`Le fichier est un tableau rangé par référence, une ligne par élément. Colonnes : Réf., Titre, Statut, Début, Échéance, Responsable. ${PARENT}`);
    }
  });
  it('Kanban : une carte a ses propres dates, la phrase ne promet rien d’autre', () => {
    expect(exportFileText(def, viewOf('kanban'))).toBe('Le fichier est un tableau rangé par référence, une ligne par élément. Colonnes : Réf., Titre, Statut, Début, Échéance, Responsable.');
  });
  it('colonnes réglées par la méthode : elles sont nommées, sans rien dire des dates des sous-éléments', () => {
    const view = { ...viewOf('timeline'), columns: ['title', 'priorite', 'echeance'] };
    expect(exportFileText(def, view)).toBe('Le fichier est un tableau rangé par référence, une ligne par élément. Colonnes : Titre, Priorité, Échéance.');
  });
  it('les noms annoncés sont les titres écrits dans le fichier', () => {
    const view = viewOf('calendar');
    const written = viewTable(def, view, [action('A-1', '2027-01-04', null)], DEFAULT_VIEW_TABLE_OPTIONS, null).columns.map((c) => c.label);
    expect(exportFileText(def, view)).toContain(`Colonnes : ${written.join(', ')}.`);
  });
});
