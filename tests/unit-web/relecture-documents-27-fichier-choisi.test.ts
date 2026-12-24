/** Relecture de la version 2, documents-27 : la fenêtre « Écrire une page » ne dit « repris avec sa mise en forme » que si du texte est repris. */
import { describe, expect, it } from 'vitest';
import { fileNote } from '../../src/renderer/features/documents/NewPageDialog';

const text = { kind: 'text' as const, text: 'x' };
const file = (more: Partial<Parameters<typeof fileNote>[0]>) => ({ fileName: 'a.md', title: null, blocks: [text], losses: [], ...more });

describe('documents-27 — ce que la fenêtre dit du fichier choisi', () => {
  it('texte repris, avec ou sans perte', () => {
    expect(fileNote(file({}), 'Guide')).toBe('Le texte est repris avec sa mise en forme.');
    expect(fileNote(file({ losses: ['les couleurs ne sont pas reprises', 'le sommaire n’est pas repris'] }), 'Guide')).toBe('À savoir : les couleurs ne sont pas reprises ; le sommaire n’est pas repris.');
  });
  it('un titre seul : dit, avec les pertes s’il y en a', () => {
    expect(fileNote(file({ title: 'Guide', blocks: [] }), 'Guide')).toBe('Ce fichier n’a qu’un titre : la page est vide.');
    expect(fileNote(file({ title: 'Guide', blocks: [], losses: ['les commentaires cachés du fichier ne sont pas repris'] }), 'Guide')).toBe('Ce fichier n’a qu’un titre : la page est vide. À savoir : les commentaires cachés du fichier ne sont pas repris.');
  });
  it('fichier texte : rien n’y est mis en forme', () => {
    expect(fileNote(file({ fileName: 'Notes.TXT' }), 'Notes')).toBe('Le texte est repris tel quel.');
  });
  it('le titre écrit par la personne remplace celui du fichier', () => {
    expect(fileNote(file({ title: 'Guide' }), 'Mon titre ')).toBe('Le texte est repris avec sa mise en forme. Votre titre remplace celui du fichier, « Guide ».');
  });
});
