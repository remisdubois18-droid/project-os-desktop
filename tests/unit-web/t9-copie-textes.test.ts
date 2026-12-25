/**
 * T9b — phrases de la copie d'un tableau, des modèles et de la galerie : chacune **exacte**, aucun mot interdit, troncatures idempotentes.
 * (Les promesses sont comparées au comportement par `t9-copie-api`, `t9-modeles-fichier` et les e2e : leçon 8.)
 */
import { describe, expect, it } from 'vitest';
import { cutName } from '../../src/core/domain/board-copy';
import * as copy from '../../src/renderer/features/projects/views/kanban-board-copy-messages';
import * as models from '../../src/renderer/features/projects/views/board-models-messages';
import * as from from '../../src/renderer/features/projects/new-from-model-messages';

const FORBIDDEN = /workflow|objet|trait|Studio|dérogation|identifiant/i;
const allText = (m: Record<string, unknown>): string[] => Object.values(m).flatMap((v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : v && typeof v === 'object' ? Object.values(v as Record<string, string>) : []));

describe('phrases exactes', () => {
  it('copier le tableau', () => {
    expect(copy.BOARD_COPY_ENTRY).toBe('Copier le tableau…');
    expect(copy.BOARD_COPY_STRUCTURE).toBe('Seulement la structure');
    expect(copy.BOARD_COPY_WITH_CARDS).toBe('Le tableau avec ses cartes (jusqu’à 200)');
    expect(copy.BOARD_COPY_PROMISES).toEqual([
      'Les cartes archivées ne sont pas copiées.',
      'Les commentaires, les pièces jointes et la marque « Terminé » ne sont pas copiés.',
      'Les dates sont reprises : changez-les si besoin. Les contraintes de date et les dates limites aussi.',
      'Les cases à cocher sont décochées, sans responsable ni échéance.',
      'Les couvertures, les affichages gardés, les couleurs, les consignes et les minimums des colonnes ne sont pas copiés.',
      'Les boutons et les répétitions ne sont pas copiés.',
      'Le tableau d’origine n’est pas modifié.',
    ]);
    expect(copy.boardCopyProgress(37, 120)).toBe('Copie en cours : 37 cartes sur 120');
    expect(copy.BOARD_COPY_STOP).toBe('Arrêter');
  });
  it('modèles', () => {
    expect(models.MODEL_ENTRY).toBe('Garder comme modèle de tableau…');
    expect(models.MODEL_WITH_CARDS).toBe('Avec jusqu’à 50 cartes d’exemple');
    expect(models.MODEL_STAYS_HERE).toBe('Ce modèle reste sur cet ordinateur : il ne part pas avec le fichier du projet. Il est dans la sauvegarde de l’Espace de travail.');
    expect(from.FROM_MODEL_ENTRY).toBe('Créer à partir d’un modèle ou d’un tableau…');
    expect(from.FROM_MODEL_MINE).toBe('Mes modèles');
    expect(from.FROM_MODEL_ARCHIVED).toBe('Archivés');
  });
  it('phrase finale : ce qui est fait et ce qui ne l’est pas', () => {
    const r = (over: object) => ({ project: { id: 'n', name: 'Copie de X' }, stopped: false, failure: null, columnsDone: 3, columnsTotal: 3, limitsDone: 1, limitsTotal: 1, labelsDone: 2, labelsTotal: 2, templatesDone: 1, templatesTotal: 1, cardsDone: 5, cardsTotal: 5, intakeDone: true, complete: true, ...over }) as never;
    expect(copy.boardCopyOutcome(r({}), 'Copie de X')).toBe('Le tableau « Copie de X » est créé : 3 colonnes, 2 étiquettes, 1 modèle de carte, 5 cartes.');
    expect(copy.boardCopyOutcome(r({ cardsTotal: 0, cardsDone: 0 }), 'Copie de X')).toBe('Le tableau « Copie de X » est créé : 3 colonnes, 2 étiquettes, 1 modèle de carte.');
    expect(copy.boardCopyOutcome(r({ complete: false, stopped: true, cardsDone: 2, cardsTotal: 5 }), 'Copie de X')).toBe('La copie n’est pas finie : 2 cartes sur 5 sont faites. Le tableau « Copie de X » existe : ouvrez-le pour le compléter ou le supprimer.');
    expect(copy.boardCopyOutcome(r({ project: null, complete: false, failure: { stage: 'project', message: 'Refusé.', code: null, reason: null } }), 'X')).toBe('Le tableau n’a pas été créé : Refusé. Rien n’a été écrit.');
  });
  it('aucun mot interdit dans les phrases', () => {
    for (const m of [copy, models, from]) for (const t of allText(m as unknown as Record<string, unknown>)) expect(t, t).not.toMatch(FORBIDDEN);
  });
});

describe('troncatures idempotentes', () => {
  it('un nom cité dans une phrase est coupé une fois, jamais deux', () => {
    const long = `${'é'.repeat(59)}😀suite`;
    const once = cutName(long, 60);
    expect(cutName(once, 60)).toBe(once);
    const sentence = copy.boardCopyOutcome({ project: { id: 'n', name: long }, stopped: false, failure: null, columnsDone: 1, columnsTotal: 1, limitsDone: 0, limitsTotal: 0, labelsDone: 0, labelsTotal: 0, templatesDone: 0, templatesTotal: 0, cardsDone: 0, cardsTotal: 0, intakeDone: true, complete: true } as never, long);
    expect(sentence).toContain(`« ${once} »`);
  });
});
