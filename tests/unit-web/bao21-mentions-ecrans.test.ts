/**
 * BAO-21, étape 1 (UC-16, UC-37) : zone de saisie avec « @ » et texte avec mentions, rendu statique et fonctions pures de la saisie
 * (le clavier réel est éprouvé par l'e2e `tests/e2e/bao21-mentions.spec.ts`). La mention est un simple balisage du texte : aucun HTML
 * interprété, aucun lien ; marquée en gras et soulignée (pas seulement une couleur). Sans personnes à l'écran : rien ne change.
 */
import { createElement, createRef, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CommentThread } from '../../src/core/contracts/api/comments';
import { MentionText, MentionTextarea } from '../../src/renderer/components/mentions';
import {
  insertMention,
  mentionAnnounce,
  mentionProposals,
  mentionQuery,
  MENTION_PROPOSALS_MAX,
} from '../../src/renderer/components/mentions/mentions-model';
import { PeopleContext, type PersonChoice } from '../../src/renderer/components/people-context';
import { CommentsPanel, type CommentsModel } from '../../src/renderer/features/projects/CardComments';

const PEOPLE: PersonChoice[] = [
  { name: 'Élodie Petit', accountId: 'a3' },
  { name: 'Jean', accountId: null },
  { name: 'Jean Martin', accountId: 'a2' },
  { name: 'Lucie', accountId: 'a1', aliases: ['L. Morel'] },
];
const withPeople = (node: ReactNode, people: readonly PersonChoice[] | null = PEOPLE) => renderToStaticMarkup(createElement(PeopleContext.Provider, { value: people }, node));

describe('requête au curseur', () => {
  it('« @ » en début ou après une espace ouvre la requête', () => {
    expect(mentionQuery('@', 1)).toEqual({ start: 0, query: '' });
    expect(mentionQuery('Bonjour @Lu', 11)).toEqual({ start: 8, query: 'Lu' });
    expect(mentionQuery('Bonjour @Jean Ma', 16)).toEqual({ start: 8, query: 'Jean Ma' });
  });
  it('adresse de courriel, retour à la ligne, espace juste après « @ », rien avant le curseur : aucune requête', () => {
    expect(mentionQuery('lucie@exe', 9)).toBeNull();
    expect(mentionQuery('@Lu\ncie', 7)).toBeNull();
    expect(mentionQuery('@ Lu', 4)).toBeNull();
    expect(mentionQuery('Bonjour', 7)).toBeNull();
    // Le curseur avant « @ » : la requête ne voit pas ce qui suit.
    expect(mentionQuery('ab @Lucie', 2)).toBeNull();
  });
});

describe('personnes proposées', () => {
  it('noms qui commencent par la requête, sans casse ni accent ; jamais un alias', () => {
    expect(mentionProposals(PEOPLE, 'je').map((p) => p.name)).toEqual(['Jean', 'Jean Martin']);
    expect(mentionProposals(PEOPLE, 'elo').map((p) => p.name)).toEqual(['Élodie Petit']);
    expect(mentionProposals(PEOPLE, 'L.')).toEqual([]);
    expect(mentionProposals(PEOPLE, '').map((p) => p.name)).toEqual(PEOPLE.map((p) => p.name));
  });
  it('au plus huit, sans doublon de nom', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `Nom ${i}`, accountId: null }));
    expect(mentionProposals([...many, { name: 'Nom 0', accountId: 'x' }], 'nom')).toHaveLength(MENTION_PROPOSALS_MAX);
    expect(mentionProposals([{ name: 'Lucie', accountId: 'a' }, { name: ' Lucie', accountId: 'b' }], '')).toHaveLength(1);
  });
  it('insertion : « @Nom » et une espace remplacent la requête, le curseur après', () => {
    expect(insertMention('Merci @Lu et bravo', 6, 9, 'Lucie')).toEqual({ value: 'Merci @Lucie et bravo', caret: 13 });
    expect(insertMention('@', 0, 1, ' Jean Martin ')).toEqual({ value: '@Jean Martin ', caret: 13 });
  });
  it('annonces au lecteur d’écran', () => {
    expect(mentionAnnounce(0)).toBe('Aucune personne ne correspond.');
    expect(mentionAnnounce(1)).toMatch(/^1 personne proposée : flèches.*Entrée.*Échap/);
    expect(mentionAnnounce(3)).toMatch(/^3 personnes proposées/);
  });
});

describe('texte avec mentions', () => {
  it('mention reconnue balisée <mark class="mention">, même balise et même classe que le texte', () => {
    const html = withPeople(createElement(MentionText, { className: 'card-comment-text', text: 'Merci @Lucie et @Jean Martin' }));
    expect(html).toBe('<p class="card-comment-text">Merci <mark class="mention" data-mention="Lucie">@Lucie</mark> et <mark class="mention" data-mention="Jean Martin">@Jean Martin</mark></p>');
  });
  it('alias confirmé reconnu ; nom inconnu, courriel ou casse différente laissés en texte', () => {
    const html = withPeople(createElement(MentionText, { text: 'Vu @L. Morel, @Nina, lucie@exemple.fr, @lucie' }));
    expect(html).toContain('<mark class="mention" data-mention="Lucie">@L. Morel</mark>');
    expect(html.match(/<mark/g)).toHaveLength(1);
  });
  it('aucun HTML interprété', () => {
    const html = withPeople(createElement(MentionText, { text: '<b>@Lucie</b> <a href="x">lien</a>' }));
    expect(html).toContain('&lt;b&gt;<mark class="mention" data-mention="Lucie">@Lucie</mark>&lt;/b&gt;');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('<b>');
  });
  it('hors contexte des personnes : le texte seul, comme avant', () => {
    expect(withPeople(createElement(MentionText, { className: 'x', text: '@Lucie' }), null)).toBe('<p class="x">@Lucie</p>');
  });
});

describe('zone de saisie avec « @ »', () => {
  it('rend le même <textarea> (identifiant, lignes, description, valeur), sans liste au repos', () => {
    const html = withPeople(createElement(MentionTextarea, { id: 'f', rows: 3, value: 'Bonjour @Lu', 'aria-describedby': 'f-hint', onChange: () => undefined }));
    expect(html).toMatch(/<textarea id="f" rows="3" aria-describedby="f-hint" aria-autocomplete="list">Bonjour @Lu<\/textarea>/);
    expect(html).not.toContain('role="listbox"');
    expect(html).toContain('data-testid="mention-status"');
  });
  it('hors contexte : aucune liste annoncée (saisie libre)', () => {
    const html = withPeople(createElement(MentionTextarea, { id: 'f', value: '', onChange: () => undefined }), null);
    expect(html).not.toContain('aria-autocomplete');
  });
});

describe('bloc « Commentaires » avec mentions', () => {
  const noop = () => undefined;
  const thread: CommentThread = {
    itemId: 'i1',
    count: 1,
    comments: [{ id: 'c1', itemId: 'i1', authorName: 'Jean', mine: false, text: 'Pour @Lucie <i>vite</i>', createdAt: '2026-11-19T10:00:00.000Z', editedAt: null, deletedAt: null, deletedBy: null }],
  };
  const model: CommentsModel = {
    itemId: 'i1', thread, canWrite: true, readOnlyNote: null, draft: '@Lu', editing: null, confirming: null, busy: false, error: null, status: '',
    fieldRef: createRef(),
    actions: { setDraft: noop, publish: noop, startEdit: noop, setEditText: noop, saveEdit: noop, cancelEdit: noop, askDelete: noop, cancelDelete: noop, confirmDelete: noop },
  };
  it('le texte publié est montré tel quel, la mention mise en évidence ; le champ garde son nom et sa description', () => {
    const html = withPeople(createElement(CommentsPanel, { model }));
    expect(html).toContain('<p class="card-comment-text">Pour <mark class="mention" data-mention="Lucie">@Lucie</mark> &lt;i&gt;vite&lt;/i&gt;</p>');
    expect(html).toMatch(/<label for="comment-new-i1">Votre commentaire<\/label>/);
    expect(html).toMatch(/<textarea id="comment-new-i1" rows="3" aria-describedby="comment-new-i1-hint" aria-autocomplete="list">@Lu<\/textarea>/);
  });
});
