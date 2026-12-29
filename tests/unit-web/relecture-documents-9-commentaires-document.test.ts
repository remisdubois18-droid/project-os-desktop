/**
 * Relecture de la version 2, documents-9 : le bloc « Commentaires » d'un document parle du document, jamais d'une carte, sur la page du
 * document comme dans sa fiche ; celui d'une carte ne change pas.
 */
import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

/** Projet lu : sa méthode dit quel type est un document. Rien n'est lu tant que `read` est faux. */
const state = vi.hoisted(() => ({ read: true }));
vi.mock('../../src/renderer/api/hooks', async (original) => ({
  ...(await original<object>()),
  // Premier appel du bloc : le fil (élément et projet) ; puis le projet seul ; puis les commentaires gardés (D-1030), aucun ici.
  useQuery: (_fn: unknown, deps: unknown[]) => ({
    data: !state.read ? undefined : deps[0] === 'comment' ? [] : deps.length === 2 ? { itemId: 'd1', count: 0, comments: [] } : { project: { status: 'active' }, method: { definition: { objectTypes: [{ key: 'livrable', traits: ['document'] }, { key: 'tache', traits: ['action'] }] } } },
    error: null,
    loading: false,
    reload: () => undefined,
  }),
}));

vi.mock('../../src/renderer/components/toast', async (original) => ({ ...(await original<object>()), useToast: () => ({}) }));

const { CardComments, CommentsPanel } = await import('../../src/renderer/features/projects/CardComments');
type Model = Parameters<typeof CommentsPanel>[0]['model'];

const noop = () => undefined;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ');
const block = (o: Partial<Parameters<typeof CardComments>[0]>) => plain(renderToStaticMarkup(createElement(CardComments, { itemId: 'd1', projectId: 'p1', deleted: false, ...o })));
const confirming = (o: Partial<Model>) =>
  plain(renderToStaticMarkup(createElement(CommentsPanel, {
    model: {
      itemId: 'd1', canWrite: true, readOnlyNote: null, draft: '', editing: null, confirming: 'c1', busy: false, error: null, status: '', fieldRef: createRef<HTMLTextAreaElement>(),
      thread: { itemId: 'd1', count: 1, comments: [{ id: 'c1', itemId: 'd1', authorName: 'Inès', mine: true, text: 'Vu', createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, deletedAt: null, deletedBy: null }] },
      actions: { setDraft: noop, publish: noop, startEdit: noop, setEditText: noop, saveEdit: noop, cancelEdit: noop, askDelete: noop, cancelDelete: noop, confirmDelete: noop },
      ...o,
    },
  })));

describe('documents-9 — bloc « Commentaires » d’un document', () => {
  it('page du document et fiche du document : aucun commentaire', () => {
    const sentence = 'Aucun commentaire. Écrivez ici ce qu’il faut savoir sur ce document : une décision, une question, un point d’attention.';
    for (const o of [{ idScope: 'document', typeKey: 'livrable' }, { typeKey: 'livrable' }]) {
      expect(block(o)).toContain(sentence);
      expect(block(o)).not.toMatch(/carte/i);
    }
  });

  it('document supprimé : lecture seule, dite sans attendre la lecture du projet', () => {
    state.read = false;
    try {
      expect(block({ idScope: 'document', typeKey: 'livrable', deleted: true })).toContain('Document supprimé : ses commentaires sont en lecture seule.');
    } finally {
      state.read = true;
    }
    expect(block({ typeKey: 'livrable', deleted: true })).toContain('Document supprimé : ses commentaires sont en lecture seule.');
  });

  it('supprimer un commentaire : la question parle du document', () => {
    const html = confirming({ about: 'document' });
    expect(html).toContain('Supprimer ce commentaire ? Il disparaîtra de ce document, mais son texte reste lisible dans le Journal, dans les sauvegardes déjà faites et dans l’historique d’échange entre les postes.');
    expect(html).not.toMatch(/carte/i);
  });

  it('une carte garde ses phrases', () => {
    expect(block({ typeKey: 'tache' })).toContain('ce qu’il faut savoir sur cet élément :');
    expect(block({ typeKey: 'tache', deleted: true })).toContain('Élément supprimé : ses commentaires sont en lecture seule.');
    expect(confirming({})).toContain('Il disparaîtra de l’élément, mais');
  });
});
