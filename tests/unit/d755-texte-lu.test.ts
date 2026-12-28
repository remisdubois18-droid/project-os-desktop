/** D-755 — une donnée placée se lit par son nom et s'efface d'un coup : la personne ne voit jamais son repère. */
import { describe, expect, it } from 'vitest';
import type { Binding } from '../../src/core/contracts/api/documents';
import { editedText, readableText } from '../../src/core/documents/template-slots';

const placed: Binding[] = [
  { kind: 'scalar', slot: 'nom', source: 'project.name', label: 'Projet — Nom' },
  { kind: 'list', slot: 'risques', typeKey: 'risk', label: 'Risques', filter: 'all', columns: [{ column: 'titre', source: 'title', label: 'Titre' }] },
];
const raw = 'De {{nom}} à {{risques.titre}}.';
const lu = 'De ‹Projet — Nom› à ‹Titre›.';
const apres = (next: string) => {
  const r = editedText(raw, placed, next);
  return { ...r, lu: readableText(r.text, placed) };
};

describe('texte lu et modifié avec le nom des données', () => {
  it('se lit par les noms et ne change pas sans modification', () => {
    expect(readableText(raw, placed)).toBe(lu);
    expect(apres(lu).text).toBe(raw);
  });
  it('écrit autour d’un nom sans y toucher', () => {
    expect(apres('Du ‹Projet — Nom› à ‹Titre›.').text).toBe('Du {{nom}} à {{risques.titre}}.');
    expect(apres('De ‹Projet — Nom› à ‹Titre› !').text).toBe('De {{nom}} à {{risques.titre}} !');
  });
  it('retire un nom entamé en entier, curseur à sa place', () => {
    expect(apres('De ‹Projet — Nom à ‹Titre›.')).toMatchObject({ text: 'De  à {{risques.titre}}.', caret: 3 });
    expect(apres('De Projet — Nom› à ‹Titre›.').text).toBe('De  à {{risques.titre}}.');
    expect(apres('De ‹Pro›.').text).not.toContain('Pro');
  });
  it('pose après le nom ce qui est tapé au milieu', () => {
    expect(apres('De ‹Projet x— Nom› à ‹Titre›.').text).toBe('De {{nom}}x à {{risques.titre}}.');
  });
  it('garde un repère inséré, un repère inconnu et un nom recopié', () => {
    expect(apres('De ‹Projet — Nom› à ‹Titre›{{autre}}.').lu).toBe('De ‹Projet — Nom› à ‹Titre›{{autre}}.');
    expect(apres('De ‹Projet — Nom› à ‹Titre›. ‹Projet — Nom›').text).toBe('De {{nom}} à {{risques.titre}}. {{nom}}');
    expect(editedText('', placed, 'abc')).toEqual({ text: 'abc', caret: 3 });
  });
});
