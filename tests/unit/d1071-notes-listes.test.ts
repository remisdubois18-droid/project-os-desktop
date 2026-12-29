/** D-1071 : listes et cases dans les notes de réunion, sur un texte et une sélection. */
import { describe, expect, it } from 'vitest';
import { appendToNote, continueNoteList, noteBoxes, readableNote, setNoteBox, toggleNoteMark } from '../../src/core/meetings/note-text';

const at = (text: string, start = text.length, end = start) => ({ text, start, end });

describe('marques', () => {
  it('pose, change et retire la marque des lignes choisies', () => {
    expect(toggleNoteMark(at('Un\nDeux', 0, 7), 'bullet').text).toBe('- Un\n- Deux');
    expect(toggleNoteMark(at('- Un\n- Deux', 0, 11), 'number').text).toBe('1. Un\n2. Deux');
    expect(toggleNoteMark(at('1. Un\n2. Deux', 0, 13), 'box').text).toBe('[ ] Un\n[ ] Deux');
    expect(toggleNoteMark(at('[ ] Un\n[x] Deux', 0, 15), 'box').text).toBe('Un\nDeux');
  });
  it('ne touche que la ligne du curseur, et le garde à sa place dans le mot', () => {
    expect(toggleNoteMark(at('Un\nDeux\nTrois', 5), 'bullet')).toEqual({ text: 'Un\n- Deux\nTrois', start: 7, end: 7 });
    expect(toggleNoteMark(at(''), 'box')).toEqual({ text: '[ ] ', start: 4, end: 4 });
    expect(toggleNoteMark(at('Un\nDeux', 0, 3), 'bullet').text).toBe('- Un\nDeux');
  });
  it('une ligne vide au milieu d’une sélection reste vide', () => {
    expect(toggleNoteMark(at('Un\n\nDeux', 0, 8), 'number').text).toBe('1. Un\n\n2. Deux');
  });
});

describe('Entrée', () => {
  it('continue la liste, avec le numéro suivant et une case vide', () => {
    expect(continueNoteList(at('- Un'))!.text).toBe('- Un\n- ');
    expect(continueNoteList(at('9. Un'))!.text).toBe('9. Un\n10. ');
    expect(continueNoteList(at('  [x] Fait'))!.text).toBe('  [x] Fait\n  [ ] ');
  });
  it('termine la liste sur une marque vide ; ordinaire ailleurs', () => {
    expect(continueNoteList(at('- Un\n- '))).toEqual({ text: '- Un\n', start: 5, end: 5 });
    expect(continueNoteList(at('Phrase'))).toBeNull();
    expect(continueNoteList(at('- Un', 1))).toBeNull();
    expect(continueNoteList(at('- Un', 0, 4))).toBeNull();
  });
});

describe('cases', () => {
  const note = 'Avant\n[ ] Appeler\n- [x] Écrire\nLe [ ] milieu\n[ ] ';
  it('se lisent et se cochent ligne par ligne, sans toucher au reste', () => {
    expect(noteBoxes(note)).toEqual([{ line: 1, done: false, text: 'Appeler' }, { line: 2, done: true, text: 'Écrire' }]);
    expect(setNoteBox(note, 1, true).split('\n')[1]).toBe('[x] Appeler');
    expect(setNoteBox(note, 0, true)).toBe(note);
    expect(setNoteBox(note, 99, true)).toBe(note);
  });
  it('sont dessinées dans le compte rendu ; un texte sans case ne change pas', () => {
    expect(readableNote(note)).toBe('Avant\n☐ Appeler\n☑ Écrire\nLe [ ] milieu\n☐ ');
    expect(readableNote('- Un\n1. Deux\n\n[lien] x')).toBe('- Un\n1. Deux\n\n[lien] x');
  });
  it('un ajout va sur sa propre ligne', () => {
    expect(appendToNote('', 'A')).toBe('A');
    expect(appendToNote('Déjà\n\n', 'A')).toBe('Déjà\nA');
  });
});
