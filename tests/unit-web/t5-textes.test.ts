/**
 * T5a — les phrases de « Copier la carte » et du choix de plusieurs cartes : chaque phrase-clé du choix de forme 11 est **exacte**
 * (leçon 8 : chaque promesse faite à la personne est vraie), aucun mot interdit par `m1-mots-ecrans.test.ts`, le mot « copie » absent
 * des textes de la carte nouvelle hors les deux phrases que la fiche impose (P8), les noms de colonne cités entiers ou par
 * `cutColumnName` (idempotent, leçon 7). Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
 */
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import * as copyMessages from '../../src/renderer/features/projects/views/kanban-card-copy-messages';
import * as select from '../../src/renderer/features/projects/views/kanban-select-messages';
import { BOARD_ENTRY, COLUMN_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';

/** Toutes les phrases d'un module de textes : les constantes et le résultat de chaque fonction appelée avec quelques formes d'arguments. */
const ARG_SETS: unknown[][] = [[3, 'À faire', 5], [1, 'C-14', 'x'], ['C-14', 'Un titre'], ['Fini', 3, 'x'], [[{ column: 'À faire', count: 5, limit: 4 }]], [2], [2, 'Urgent', true]];
const allStrings = (mod: Record<string, unknown>): string[] => {
  const out: string[] = [];
  for (const v of Object.values(mod)) {
    if (typeof v === 'string') out.push(v);
    else if (typeof v === 'function') {
      for (const args of ARG_SETS) {
        try {
          const r = (v as (...a: unknown[]) => unknown)(...args);
          if (typeof r === 'string') out.push(r);
        } catch {
          /* forme d'arguments sans rapport avec cette fonction */
        }
      }
    }
  }
  return out;
};

describe('phrases-clés (choix de forme 11)', () => {
  it('Copier la carte : ce qui est copié, ce qui ne l’est pas, les dates, l’étape de départ', () => {
    expect(copyMessages.COPY_HELP).toBe(
      'Copier l’élément reprend le titre, les champs saisis, les étiquettes, la contrainte de date et la date limite. Les listes à cocher suivent avec leur titre, cases décochées, sans responsable ni échéance. Les commentaires, les pièces jointes, la couverture et la marque « Terminé » ne suivent pas. L’élément d’origine ne change pas.',
    );
    expect(copyMessages.COPY_DATES).toBe('Les dates sont reprises : changez-les si besoin.');
    expect(copyMessages.COPY_STEPS).toBe('Le nouvel élément commence au statut de départ.');
    expect(copyMessages.copied('C-14')).toBe('Élément copié : C-14');
    expect(copyMessages.OPEN_COPY).toBe('Ouvrir la copie');
    expect(copyMessages.COPY_BUTTON).toBe('Copier l’élément');
    expect(copyMessages.REUSE_TITLE).toBe('Réutiliser cet élément');
    expect(copyMessages.COPY_SAVE_FIRST).toBe('Une saisie n’est pas encore enregistrée : la copie reprend l’état enregistré.');
  });
  it('Choisir des cartes : une action pour toutes ou aucune, copier une par une', () => {
    expect(select.SELECT_HELP).toBe(
      'Choisissez des cartes, puis une action. Déplacer, Étiqueter et Archiver s’appliquent à toutes les cartes choisies ou à aucune. Copier crée les cartes une par une.',
    );
    expect(select.SELECT_BOARD_ENTRY).toBe('Choisir des cartes');
    expect(select.SELECT_COLUMN_ENTRY).toBe('Choisir toutes les cartes de cette colonne');
    expect(BOARD_ENTRY.select).toBe('Choisir des cartes');
    expect(COLUMN_ENTRY.selectAll).toBe('Choisir toutes les cartes de cette colonne');
    expect([select.BAR_MOVE, select.BAR_LABEL, select.BAR_ARCHIVE, select.BAR_COPY, select.BAR_CLEAR, select.BAR_DONE]).toEqual(['Déplacer vers…', 'Étiqueter…', 'Archiver', 'Copier', 'Tout désélectionner', 'Terminer']);
    expect(select.BAR_NAME).toBe('Cartes choisies');
    expect(select.BAR_NEEDS_ONE).toBe('Choisissez au moins une carte.');
    expect(select.noLongerShown(2)).toBe('2 cartes ne sont plus affichées : elles ne sont plus choisies.');
    expect(select.noLongerShown(1)).toBe('1 carte n’est plus affichée : elle n’est plus choisie.');
    expect(select.COPY_TOO_MANY).toBe('Copiez 25 cartes au plus à la fois : choisissez-en moins, puis recommencez.');
  });
  it('accords : singulier et pluriel, jamais « 3 les cartes »', () => {
    expect(select.selectedCount(0)).toBe('Aucune carte choisie');
    expect(select.selectedCount(1)).toBe('1 carte choisie');
    expect(select.selectedCount(3)).toBe('3 cartes choisies');
    expect(select.moveTitle(1)).toBe('Déplacer la carte choisie');
    expect(select.moveTitle(3)).toBe('Déplacer les cartes choisies');
    expect(select.labelTitle(2)).toBe('Étiqueter les cartes choisies');
    expect(select.moveConfirm(1)).toBe('Déplacer la carte');
    expect(select.cardsMoved(3, 'Fini')).toBe('3 cartes déplacées dans « Fini ».');
    expect(select.cardsMoved(1, 'Fini')).toBe('1 carte déplacée dans « Fini ».');
    expect(select.copyDone(12, 12)).toBe('12 cartes copiées sur 12.');
    expect(select.copyStopped(7, 12, 'A-8', 'refus')).toBe('7 cartes copiées sur 12 : la carte A-8 n’a pas pu être copiée (refus) ; les suivantes ne sont pas faites.');
    expect(select.cardChoiceName('C-12', 'Un titre entier')).toBe('Choisir C-12 : Un titre entier');
  });
});

describe('mots et noms', () => {
  const FORBIDDEN = /\b(workflow|objet|trait|Studio|dérogation)\b/i;
  it('aucun mot interdit par le moteur partagé (m1-mots-ecrans) dans les textes neufs', () => {
    for (const text of [...allStrings(select), ...allStrings(copyMessages)]) expect(text, text).not.toMatch(FORBIDDEN);
  });
  it('« copie » : seulement dans les phrases imposées par la fiche (P8) ; jamais pour la carte nouvelle ailleurs', () => {
    const allowed = new Set([copyMessages.COPY_SAVE_FIRST, copyMessages.OPEN_COPY, copyMessages.COPY_HELP]);
    for (const text of [...allStrings(select), ...allStrings(copyMessages)]) {
      if (allowed.has(text)) continue;
      expect(text.replace(/\bcopie\b/gi, '§'), text).not.toContain('§');
    }
  });
  it('un nom de colonne cité en entier ou coupé par cutColumnName : idempotent (leçon 7)', () => {
    const long = 'Une colonne dont le nom est vraiment très très long pour tester la coupe d’un nom de colonne cité dans une phrase';
    const once = select.cardsMoved(2, long);
    expect(once).toContain(`« ${cutColumnName(long)} »`);
    expect(cutColumnName(cutColumnName(long))).toBe(cutColumnName(long));
    expect(select.columnChosen(2, long)).toContain(cutColumnName(long));
  });
});

describe('la phrase d’une copie qui n’est pas allée au bout dit ce qui manque', () => {
  it('perte de la confirmation du prêt : nommée, jamais « n’ont pas pu être posées » seul', () => {
    const lent = { stage: 'labels', message: 'Ce projet est chez Marie : confirmez la modification dans l’application. Rien n’a été modifié.', code: 'FORBIDDEN', reason: copyMessages.LENT_REASON } as const;
    expect(copyMessages.reasonOf(lent)).toBe('la confirmation du prêt a été retirée ou a expiré');
    const other = { stage: 'labels', message: 'Refus simulé.', code: 'FORBIDDEN', reason: null } as const;
    expect(copyMessages.reasonOf(other)).toBe('Refus simulé');
  });
  it('résultat : carte copiée, étiquettes ou cases manquantes, masquée par le filtre', () => {
    const item = { ref: 'A-9' } as never;
    const ok = copyMessages.copyOutcome({ item, placed: true, labelsTotal: 1, labelsDone: 1, entriesTotal: 2, entriesDone: 2, failures: [] }, { placementWanted: true, hidden: false });
    expect(ok).toEqual({ ok: true, text: 'Élément copié : A-9' });
    const miss = copyMessages.copyOutcome(
      { item, placed: true, labelsTotal: 2, labelsDone: 1, entriesTotal: 3, entriesDone: 1, failures: [{ stage: 'labels', message: 'refus', code: 'FORBIDDEN', reason: null }, { stage: 'entries', message: 'trop de cases', code: 'VALIDATION', reason: null }] },
      { placementWanted: true, hidden: true },
    );
    expect(miss.ok).toBe(false);
    expect(miss.text).toContain('Les étiquettes n’ont pas pu être posées : 1 étiquette posée sur 2 (refus).');
    expect(miss.text).toContain('Les listes à cocher ne sont pas complètes : 1 case reprise sur 3 (trop de cases).');
    expect(miss.text).toContain('A-9 est masquée par le filtre actuel.');
    const none = copyMessages.copyOutcome({ item: null, placed: false, labelsTotal: 0, labelsDone: 0, entriesTotal: 0, entriesDone: 0, failures: [{ stage: 'create', message: 'Droit refusé.', code: 'FORBIDDEN', reason: null }] }, { placementWanted: true, hidden: false });
    expect(none.text).toBe('L’élément n’a pas été copié : Droit refusé. Rien n’a été écrit.');
    const unplaced = copyMessages.copyOutcome({ item, placed: false, labelsTotal: 0, labelsDone: 0, entriesTotal: 0, entriesDone: 0, failures: [{ stage: 'place', message: 'x', code: null, reason: null }] }, { placementWanted: true, hidden: false });
    expect(unplaced.text).toContain('la nouvelle carte n’a pas pu être mise sous la carte d’origine');
  });
});
