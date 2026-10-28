/**
 * D1B, étape 4 : les textes du tableau, pour les deux modes, en français clair. Aucun mot interne (balayage par mots entiers,
 * insensible à la casse, limites de mots Unicode), pluriels par `plural`, nom affiché suivi de « (étape « X » de la méthode) »
 * seulement si la colonne est renommée.
 */
import { describe, expect, it } from 'vitest';
import * as T from '../../src/renderer/features/projects/views/kanban-columns-messages';

/** Mots du jargon interne, pluriels compris ; `\b` ne connaît pas « clé » : limites de mots Unicode. */
const INTERNAL = ['workflows?', 'transitions?', 'rangs?', 'revs?', 'dérogations?', 'clés?', 'identifiants?', 'builtin'];
const whole = new RegExp(`(?<![\\p{L}\\p{N}])(?:${INTERNAL.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
/** Mot interne entier, ou pluriel écrit à la main « (s) » (collé au mot, hors des limites de mots). */
const internalWord = { test: (text: string): boolean => whole.test(text) || /\(s\)/.test(text) };
const UUID_SHAPE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Toutes les phrases du module, fonctions évaluées avec des valeurs d'essai (une valeur, puis le pluriel et le zéro). */
function allTexts(): string[] {
  const out: string[] = [];
  const renamed = { label: 'Je m’en occupe', methodLabel: 'En cours', renamed: true };
  const plain = { label: 'En cours', methodLabel: 'En cours', renamed: false };
  for (const [name, value] of Object.entries(T)) {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) out.push(...value.map(String));
    else if (typeof value === 'function') {
      const fn = value as (...args: never[]) => unknown;
      const tries: unknown[][] =
        name === 'shownName' ? [[renamed], [plain]]
        : name === 'hideAsk' ? [['Annulée', 0], ['Annulée', 1], ['Annulée', 4]]
        : name === 'hiddenLine' ? [[0, 0], [1, 1], [2, 5]]
        : name === 'removeAsk' ? [['Idées', 0], ['Idées', 1], ['Idées', 3]]
        : name === 'columnMoved' ? [['Idées', 2, 5]]
        : name === 'columnEdge' ? [['Idées', 'first'], ['Idées', 'last']]
        : name === 'cardPlacedAnnounce' ? [['A-3', 'Idées']]
        : name === 'mergeAsk' ? [['Annulée', 'Terminée']]
        : name === 'hostsNote' ? [[['Annulée', 'Bloquée']]]
        : name === 'addedNotPlaced' ? [['A-3', 'Idées']]
        : name === 'resetAsk' || name === 'modeFreeWhy' || name === 'modeFixedLine' ? [['Méthode simple']]
        : [['Idées']];
      for (const args of tries) {
        const result = fn(...(args as never[]));
        out.push(String(result));
      }
    }
  }
  return out;
}

describe('D1B : textes du tableau', () => {
  it('le balayage trouve bien les mots internes entiers et laisse passer « Revenir aux colonnes de la méthode » et « Ranger »', () => {
    for (const bad of ['le rang', 'Rev', 'des workflows', 'une transition', 'la clé', 'un identifiant', 'builtin.simple', 'carte(s)', 'dérogation', 'les rangs']) {
      expect(internalWord.test(bad), bad).toBe(true);
    }
    for (const good of ['Revenir aux colonnes de la méthode', 'Ranger', 'rangée', 'arranger', 'identité', 'Clés'.slice(0, 0) + 'colonne']) {
      expect(internalWord.test(good), good).toBe(false);
    }
  });

  it('aucune phrase du module ne contient un mot interne, un « (s) » ou une forme d’identifiant', () => {
    const texts = allTexts();
    expect(texts.length).toBeGreaterThan(60);
    for (const text of texts) {
      expect(internalWord.test(text), text).toBe(false);
      expect(UUID_SHAPE.test(text), text).toBe(false);
    }
  });

  it('aucune phrase vide', () => {
    for (const text of allTexts()) expect(text.trim().length, text).toBeGreaterThan(0);
  });

  describe('mode fixe', () => {
    it('ligne du mode et « Pourquoi ? »', () => {
      expect(T.modeFixedLine('Méthode simple')).toBe('Ces colonnes sont les étapes de votre méthode (« Méthode simple »).');
      expect(T.WHY_BUTTON).toBe('Pourquoi ?');
      expect(T.MODE_FIXED_WHY).toContain('Pour ce projet seulement');
      expect(T.MODE_FIXED_WHY).toContain('cela ne change ni la méthode ni ses règles');
      expect(T.MODE_FIXED_WHY).toContain('il faut une nouvelle version de la méthode (menu Méthodes)');
    });
    it('nom affiché suivi de « (étape « X » de la méthode) » seulement si la colonne est renommée', () => {
      expect(T.shownName({ label: 'Je m’en occupe', methodLabel: 'En cours', renamed: true })).toBe('« Je m’en occupe » (étape « En cours » de la méthode)');
      expect(T.shownName({ label: 'En cours', methodLabel: 'En cours', renamed: false })).toBe('« En cours »');
    });
    it('masquage, colonne de départ, regroupement et retour', () => {
      expect(T.hideAsk('Annulée', 4)).toBe('Masquer la colonne « Annulée » ? Ses 4 cartes restent dans le projet (liste, calendrier…) ; elles ne s’affichent plus sur ce tableau tant que la colonne est masquée.');
      expect(T.hideAsk('Annulée', 1)).toContain('Sa carte reste dans le projet');
      expect(T.hiddenLine(2, 5)).toBe('2 colonnes masquées (5 cartes)');
      expect(T.hiddenLine(1, 1)).toBe('1 colonne masquée (1 carte)');
      expect(T.HIDDEN_SHOW).toBe('Afficher');
      expect(T.startColumnCannotHide('À faire')).toBe('La colonne « À faire » reçoit les cartes nouvelles : elle ne peut pas être masquée.');
      expect(T.mergeAsk('Annulée', 'Terminée')).toBe(
        'Regrouper « Annulée » avec « Terminée » : les cartes des deux étapes s’affichent dans une seule colonne. Une carte déposée là prend l’étape « Terminée » si la méthode le permet ; chaque carte garde son étape visible.',
      );
      expect(T.resetAsk()).toBe('Revenir aux colonnes de la méthode : les noms, l’ordre, les colonnes masquées et regroupées de ce tableau reprendront ceux de la méthode. Aucune carte n’est modifiée.');
      expect(T.COLUMNS_RESET).toBe('Revenir aux colonnes de la méthode');
    });
    it('mélangé et lecture limitée', () => {
      expect(T.MODE_MIXED).toBe('Ce tableau mélange des cartes avec et sans étapes : il ne peut pas s’afficher. Corrigez la méthode (menu Méthodes).');
      expect(T.LIMITED_FIXED).toBe('Vous voyez ici les colonnes de la méthode ; les réglages de ce tableau ne vous sont pas montrés.');
    });
  });

  describe('mode libre', () => {
    it('ligne du mode et « Pourquoi ? »', () => {
      expect(T.MODE_FREE_LINE).toBe('Tableau libre : vos colonnes, à votre idée.');
      expect(T.modeFreeWhy('Tableau libre')).toBe(
        'Votre méthode (« Tableau libre ») ne fixe pas d’étapes pour ces cartes : vous créez, nommez, déplacez et retirez les colonnes comme vous voulez. Placer une carte dans une colonne ne change aucune étape de la méthode, et ne la marque ni « terminée » ni « en retard » dans le tableau de bord et les rappels.',
      );
    });
    it('tableau vide, départ rapide, ajout', () => {
      expect(T.FREE_EMPTY).toBe('Ce tableau n’a pas encore de colonnes.');
      expect(T.FREE_START).toBe('Commencer avec À faire, En cours, Fait');
      expect([...T.FREE_START_COLUMNS]).toEqual(['À faire', 'En cours', 'Fait']);
      expect(T.ADD_COLUMN).toBe('Ajouter une colonne');
      expect(T.PROVISIONAL_COLUMN_LABEL).toBe('Cartes');
    });
    it('retrait', () => {
      expect(T.removeAsk('Idées', 3)).toBe('La colonne « Idées » contient 3 cartes. Où les mettre ?');
      expect(T.removeAsk('Idées', 1)).toBe('La colonne « Idées » contient 1 carte. Où les mettre ?');
      expect(T.removeAsk('Idées', 0)).toBe('La colonne « Idées » est vide : la retirer ?');
      expect(T.FIRST_COLUMN_CANNOT_REMOVE).toBe('La première colonne reçoit les cartes nouvelles : placez d’abord une autre colonne en première position.');
      expect(T.removeStale('Idées')).toBe('La colonne « Idées » a changé depuis que vous l’avez affichée : rouvrez la fenêtre et recommencez.');
      expect(T.removeTooMany('Idées')).toBe('La colonne « Idées » contient plus de 500 cartes : déplacez-en d’abord une partie.');
    });
    it('ordre impossible et lecture limitée', () => {
      expect(T.ORDER_IMPOSSIBLE).toBe('Cette colonne a été déplacée trop de fois à cet endroit : placez-la ailleurs.');
      expect(T.LIMITED_FREE).toBe('Les colonnes de ce tableau ne vous sont pas montrées : toutes les cartes que vous pouvez lire sont rangées ici.');
    });
  });
});
