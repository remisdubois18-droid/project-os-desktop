/**
 * T7a — les phrases des listes à cocher : exactes (chaque promesse faite à la personne est vraie), pluriels par `plural`, aucun mot
 * de jargon interne. Fonctions pures, essayées sans écran.
 */
import { describe, expect, it } from 'vitest';
import * as text from '../../src/renderer/features/projects/checklist-text';

const INTERNAL = /(?<![\p{L}\p{N}])(?:checklists?|items?|identifiants?|réplication|workflows?|traits?)(?![\p{L}\p{N}])|\(s\)/iu;

describe('T7a : textes des listes à cocher', () => {
  it('compteur d’une liste et repère de la carte', () => {
    expect(text.checklistCounter({ done: 2, total: 5 })).toBe('2/5');
    expect(text.checklistCounter({ done: 0, total: 0 })).toBe('Aucune case');
    expect(text.cardCasesBadge({ done: 2, total: 5 })).toBe('Cases 2/5');
    expect(text.cardCasesBadge({ done: 0, total: 3 })).toBe('Cases 0/3');
    expect(text.cardCasesBadge({ done: 0, total: 0 })).toBeNull();
  });
  it('confirmation de retrait : dit le nombre de cases, accord au singulier et au pluriel', () => {
    expect(text.listRemoveAsk('Avant', 0)).toBe('Retirer la liste « Avant » ? Elle est vide.');
    expect(text.listRemoveAsk('Avant', 1)).toContain('1 case sera retirée');
    expect(text.listRemoveAsk('Avant', 3)).toContain('3 cases seront retirées');
    expect(text.listRemoveAsk('Avant', 3)).toContain('Journal');
  });
  it('noms accessibles : les boutons répétés nomment la liste ou la case', () => {
    expect(text.listMoveUp('Après')).toBe('Monter la liste « Après »');
    expect(text.listMoveDown('Après')).toBe('Descendre la liste « Après »');
    expect(text.listRemoveButton('Après')).toBe('Retirer la liste « Après »');
    expect(text.listRenameButton('Après')).toBe('Renommer la liste « Après »');
    expect(text.caseMoveUp('Écrire')).toBe('Monter la case « Écrire »');
    expect(text.caseRemoveButton('Écrire')).toBe('Retirer la case « Écrire »');
    expect(text.newCaseLabel(null)).toBe('Nouvelle case');
    expect(text.newCaseLabel('Après')).toBe('Nouvelle case dans la liste « Après »');
  });
  it('bornes citées : 20 listes, 100 signes — venues du noyau', () => {
    expect(text.LISTS_LIMIT).toContain('20');
    expect(text.CHECKLIST_LIST_TITLE_MAX_LENGTH).toBe(100);
  });
  it('aucun mot de jargon interne dans les phrases', () => {
    const strings: string[] = [];
    for (const v of Object.values(text)) {
      if (typeof v === 'string') strings.push(v);
      else if (typeof v === 'function') for (const args of [['Titre', 3], [{ done: 1, total: 2 }], ['x']] as unknown[][]) {
        try {
          const r = (v as (...a: unknown[]) => unknown)(...args);
          if (typeof r === 'string') strings.push(r);
        } catch {
          /* arguments sans rapport */
        }
      }
    }
    expect(strings.length).toBeGreaterThan(20);
    for (const s of strings) expect(s, s).not.toMatch(INTERNAL);
  });
});
