/** D-532 : une fiche que l'application ne sait pas lire se dit en tête du projet ; sans fiche abîmée, rien ne s'affiche. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { UnreadableItem } from '../../src/core/contracts/entities';
import { UnreadableItemsList, UnreadableItemsNotice, unreadableSentence } from '../../src/renderer/features/projects/UnreadableItems';

const fiche = (ref: string, autre: Partial<UnreadableItem> = {}): UnreadableItem => ({ id: ref, ref, title: `Titre ${ref}`, reason: 'values', shown: true, ...autre });
const avis = (items: UnreadableItem[]): string => renderToStaticMarkup(createElement(UnreadableItemsNotice, { items, onOpen: () => undefined }));

it('rien sans fiche abîmée, une phrase et un bouton sinon', () => {
  expect(avis([])).toBe('');
  expect(avis([fiche('A-1')])).toContain('1 fiche de ce projet ne peut pas être lue en entier.');
  expect(avis([fiche('A-1')])).toContain('Voir laquelle');
  expect(unreadableSentence(2)).toBe('2 fiches de ce projet ne peuvent pas être lues en entier.');
});

it('la liste dit la référence, la raison et quoi faire', () => {
  const html = renderToStaticMarkup(createElement(UnreadableItemsList, { items: [fiche('A-1'), fiche('R-2', { reason: 'type', shown: false })] }));
  for (const mot of ['A-1', 'R-2', 'sans cette valeur', 'n’a pas ce type de fiche', 'Que faire', 'Sauvegarde et restauration']) expect(html).toContain(mot);
});
