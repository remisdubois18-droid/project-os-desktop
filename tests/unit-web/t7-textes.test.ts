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
  it('T7b : repère « 1 case en retard », pluriel par `plural`, rien à zéro', () => {
    expect(text.cardLateBadge(0)).toBeNull();
    expect(text.cardLateBadge(1)).toBe('1 case en retard');
    expect(text.cardLateBadge(2)).toBe('2 cases en retard');
  });
  it('T7b : « Élément créé : C-12 », texte neutre sans référence, noms accessibles qui nomment la case', () => {
    expect(text.convertedWith('C-12')).toBe('Élément créé : C-12');
    expect(text.CONVERTED_NEUTRAL).toBe('Élément créé');
    expect(text.convertButtonName('Écrire')).toBe('Créer un élément depuis la case « Écrire »');
    expect(text.caseWhoField('Écrire')).toBe('Responsable de la case « Écrire »');
    expect(text.caseDueField('Écrire')).toBe('Échéance de la case « Écrire »');
    expect(text.CASE_WHO_LABEL).toBe('Responsable');
    expect(text.CASE_DUE_LABEL).toBe('Pour le');
  });
  it('T7b : la fenêtre dit que l’élément et sa référence vont ensemble et que rien d’autre n’est copié (promesse vraie)', () => {
    expect(text.CONVERT_NOT_ATOMIC).toContain('si l’un échoue, rien n’est créé');
    expect(text.CONVERT_NOT_ATOMIC).toContain('Annuler');
    expect(text.CONVERT_KEEPS).toContain('non cochée');
    expect(text.convertTitleLine('Écrire')).toBe('Titre de l’élément : « Écrire »');
    expect(text.convertColumnLine('En cours')).toBe('Sur le tableau, sa carte sera rangée sous celle de l’élément d’origine, dans la colonne « En cours ».');
    expect(text.convertLimit('En cours', 5, 4)).toBe('La colonne « En cours » aura 5 cartes pour une limite de 4 : la carte y sera rangée quand même.');
  });
  it('T7b : phrases de résultat', () => {
    const ok = text.convertOutcome({ itemRef: 'A-3', placed: true, marked: true, failures: [] });
    expect(ok).toBe('Élément créé : A-3, noté sur la case.');
    expect(text.convertOutcome({ itemRef: null, placed: false, marked: false, failures: [{ stage: 'create', message: 'Refus.' }] })).toBe('L’élément n’a pas été créé : Refus.');
    expect(text.convertOutcome({ itemRef: 'A-3', placed: false, marked: true, failures: [{ stage: 'place', message: 'Refus.' }] })).toContain('Sa carte n’a pas été rangée');
    expect(text.convertOutcome({ itemRef: 'A-3', placed: true, marked: false, failures: [{ stage: 'mark', message: 'Refus.' }] })).toContain('rien n’est perdu');
  });
});
