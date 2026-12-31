/**
 * D2B, étape 3 : écrans des commentaires, rendu statique (modèle : `d1b-kanban-ecrans.test.ts`). Bloc « Commentaires » de la
 * fiche (`CommentsPanel`, affichage pur) et compteur de la carte du tableau (`KanbanCardBadges`). Les droits et les gestes
 * passent par le modèle : sans droit d'écriture, aucun formulaire ni bouton.
 */
import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CommentThread } from '../../src/core/contracts/api/comments';
import { CommentsPanel, type CommentsModel } from '../../src/renderer/features/projects/CardComments';
import * as text from '../../src/renderer/features/projects/card-notes-text';
import { KanbanCardBadges } from '../../src/renderer/features/projects/views/KanbanCardBadges';

const INTERNAL = /(?<![\p{L}\p{N}])(?:workflows?|transitions?|rangs?|revs?|dérogations?|clés?|identifiants?|empreintes?|magasin|builtin)(?![\p{L}\p{N}])|\(s\)/iu;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ');
const noop = () => undefined;
const thread = (): CommentThread => ({
  itemId: 'i1',
  count: 3,
  comments: [
    { id: 'c1', itemId: 'i1', authorName: 'Camille', mine: true, text: 'Premier\nsur deux lignes https://exemple.fr <b>x</b>', createdAt: '2026-10-28T10:00:00.000Z', editedAt: null, deletedAt: null, deletedBy: null },
    { id: 'c2', itemId: 'i1', authorName: 'Nina', mine: false, text: 'Celui de Nina', createdAt: '2026-10-28T11:00:00.000Z', editedAt: '2026-10-28T12:00:00.000Z', deletedAt: null, deletedBy: null },
    { id: 'c3', itemId: 'i1', authorName: 'Camille', mine: true, text: '', createdAt: '2026-10-28T13:00:00.000Z', editedAt: null, deletedAt: '2026-10-28T14:00:00.000Z', deletedBy: 'Camille' },
    { id: 'c4', itemId: 'i1', authorName: 'Camille', mine: true, text: 'Dernier', createdAt: '2026-10-28T15:00:00.000Z', editedAt: null, deletedAt: null, deletedBy: null },
  ],
});
const model = (o: Partial<CommentsModel> = {}): CommentsModel => ({
  itemId: 'i1', thread: thread(), canWrite: true, readOnlyNote: null, draft: '', editing: null, confirming: null, busy: false, error: null, status: '',
  fieldRef: createRef(),
  actions: { setDraft: noop, publish: noop, startEdit: noop, setEditText: noop, saveEdit: noop, cancelEdit: noop, askDelete: noop, cancelDelete: noop, confirmDelete: noop },
  ...o,
});
const render = (m: CommentsModel) => renderToStaticMarkup(createElement(CommentsPanel, { model: m }));

describe('bloc « Commentaires »', () => {
  it('titre, compteur en mots, champ « Votre commentaire », bouton « Publier »', () => {
    const html = render(model());
    expect(html).toContain('Commentaires');
    expect(html).toMatch(/data-testid="comments-counter"[^>]*>3 commentaires</);
    expect(html).toMatch(/<label[^>]*>Votre commentaire<\/label>/);
    expect(html).toContain('Publier');
    expect(html).toContain('role="status"');
  });
  it('« Modifier » et « Supprimer » seulement sur ses propres commentaires non supprimés', () => {
    const html = render(model());
    expect(html.match(/data-action="edit"/g)).toHaveLength(2); // c1 et c4 ; pas c2 (Nina) ni c3 (supprimé)
    expect(html.match(/data-action="delete"/g)).toHaveLength(2);
    expect(html).toContain('Modifier le commentaire écrit par Camille');
  });
  it('« modifié le … » et ligne « Commentaire supprimé par … le … » sans texte', () => {
    const html = plain(render(model()));
    expect(html).toMatch(/modifié le /);
    expect(html).toMatch(/Commentaire supprimé par Camille le /);
  });
  it('le texte reste du texte : balises échappées, retour à la ligne gardé ; une adresse est un bouton qui dit où il mène, jamais un lien du navigateur (D-1390)', () => {
    const html = render(model());
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toMatch(/<a[\s>]|href=/);
    expect(html).toMatch(/<button type="button" class="rich-link"[^>]*title="Ouvrir le lien : https:\/\/exemple\.fr\/"[^>]*>https:\/\/exemple\.fr<\/button>/);
    expect(html).toContain('Premier\nsur deux lignes');
  });
  it('état vide : la phrase de la fiche', () => {
    const html = plain(render(model({ thread: { itemId: 'i1', count: 0, comments: [] } })));
    expect(html).toContain('Aucun commentaire. Écrivez ici ce qu’il faut savoir sur cet élément : une décision, une question, un point d’attention.');
  });
  it('élément supprimé par un collègue : le commentaire commencé reste lisible, avec un bouton pour le copier', () => {
    const html = render(model({ canWrite: false, readOnlyNote: text.commentsDeleted('card'), draft: 'Vu avec Nadia' }));
    expect(html).toContain('Vu avec Nadia');
    expect(html).toContain(text.COMMENT_COPY);
    expect(html).toContain(text.COMMENT_KEPT);
    expect(render(model({ canWrite: false, readOnlyNote: text.commentsDeleted('card') }))).not.toContain(text.COMMENT_COPY);
  });

  it('aucun formulaire ni bouton sans droit d’écriture, ni sur une carte supprimée ni dans un projet clos ; la raison est dite', () => {
    for (const note of [null, text.commentsDeleted('card'), text.COMMENTS_PROJECT_CLOSED]) {
      const html = render(model({ canWrite: false, readOnlyNote: note }));
      expect(html).not.toContain('<form');
      expect(html).not.toContain('<textarea');
      expect(html).not.toContain('data-action=');
      expect(html).not.toContain('Publier');
      if (note) expect(plain(html)).toContain(note);
    }
  });
  it('confirmation sur place avant de supprimer, avec la phrase sur le Journal ; modification sur place', () => {
    const del = render(model({ confirming: 'c1' }));
    expect(plain(del)).toContain('Supprimer ce commentaire ? Il disparaîtra de l’élément, mais son texte reste lisible dans le Journal, dans les sauvegardes déjà faites et dans l’historique d’échange entre les postes.');
    expect(del).toContain('data-testid="comment-delete-confirm"');
    const edit = render(model({ editing: { id: 'c1', text: 'Nouveau' } }));
    expect(edit).toMatch(/<label[^>]*>Modifier votre commentaire<\/label>/);
    expect(edit).toContain('Enregistrer');
  });
  it('aucun mot interne, aucun « (s) », aucune icône dans le bloc ni dans les textes', () => {
    for (const html of [render(model()), render(model({ confirming: 'c1' })), render(model({ editing: { id: 'c1', text: 'x' } })), render(model({ canWrite: false, readOnlyNote: text.commentsDeleted('card') }))]) {
      expect(plain(html).replace(/Premier|Celui de Nina/g, '')).not.toMatch(INTERNAL);
      expect(html).not.toContain('<svg');
    }
    const all = Object.values(text as Record<string, unknown>).filter((v): v is string => typeof v === 'string');
    for (const about of ['card', 'document'] as const) all.push(text.commentsEmpty(about), text.commentDeleteAsk(about), text.commentsDeleted(about));
    all.push(text.commentHint(), text.commentsCount(1), text.commentsCount(3), text.cardFilesBadge(1), text.cardFilesBadge(2));
    for (const t of all) expect(t, t).not.toMatch(INTERNAL);
  });
});

describe('compteur de la carte du tableau', () => {
  const badge = (n: number | undefined) => renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'A-3', counts: n === undefined ? undefined : { comments: n, files: 0 } }));
  it('« 1 commentaire », « 3 commentaires », rien à zéro, nom complet pour les technologies d’assistance, une icône et un chiffre pour l’œil', () => {
    expect(plain(badge(1))).toContain('1 commentaire');
    expect(plain(badge(1))).not.toContain('1 commentaires');
    expect(plain(badge(3))).toContain('3 commentaires');
    expect(plain(badge(3))).toContain('sur A-3');
    expect(badge(3)).toMatch(/data-short="3"><svg[^>]*aria-hidden="true"/); // Frise (D-514) : une icône et un chiffre pour l’œil
    expect(badge(3)).not.toContain('<button');
    expect(badge(0)).toBe('');
    expect(badge(undefined)).toBe('');
  });
  // La livraison « commentaires seuls » (étape 3) n'appelait aucune méthode `cardfile.*` ; depuis l'étape 7 le tableau lit aussi
  // `cardfile.counts` : ce constat de l'étape 3 est retiré, pas affaibli (voir le Journal de la fiche).
});
