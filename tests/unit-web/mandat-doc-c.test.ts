/**
 * D-288, tranche Doc-C (L2.3-h, L2.3-j) — règles pures de l'écran : mention « À propos de la version N » d'un commentaire écrit sur
 * la page du document (`commentWithTopic`, choix rendu par `CommentsPanel` seulement quand des mentions sont proposées : la fiche
 * d'une carte est inchangée) ; extension d'une copie à l'identique (`identicalCopyExtension`, partagée avec le module).
 */
import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { identicalCopyExtension } from '../../src/core/documents/office-exports';
import { commentWithTopic, CommentsPanel, versionTopic, type CommentsModel } from '../../src/renderer/features/projects/CardComments';

const noop = () => undefined;
const model = (o: Partial<CommentsModel> = {}): CommentsModel => ({
  itemId: 'd1', thread: { itemId: 'd1', count: 0, comments: [] }, canWrite: true, readOnlyNote: null, draft: '', editing: null, confirming: null, busy: false, error: null, status: '',
  fieldRef: createRef(),
  actions: { setDraft: noop, publish: noop, startEdit: noop, setEditText: noop, saveEdit: noop, cancelEdit: noop, askDelete: noop, cancelDelete: noop, confirmDelete: noop },
  ...o,
});
const render = (m: CommentsModel) => renderToStaticMarkup(createElement(CommentsPanel, { model: m }));

describe('commentaire rattaché à une version', () => {
  it('mention en tête du texte ; sans mention, le texte seul', () => {
    expect(versionTopic(3)).toBe('À propos de la version 3');
    expect(commentWithTopic(versionTopic(3), 'Montant à confirmer')).toBe('À propos de la version 3 : Montant à confirmer');
    expect(commentWithTopic(null, 'Montant à confirmer')).toBe('Montant à confirmer');
  });
  it('choix « Rattacher le commentaire » seulement sur la page du document (mentions proposées)', () => {
    const page = render(model({ topics: [versionTopic(2), versionTopic(1)], topic: versionTopic(2), actions: { ...model().actions, setTopic: noop } }));
    expect(page).toContain('Rattacher le commentaire');
    expect(page).toMatch(/<option value="À propos de la version 2" selected="">/);
    expect(page).toContain('Au document en général');
    const card = render(model());
    expect(card).not.toContain('Rattacher le commentaire');
  });
  it('page du document et fiche ouverte par-dessus : identifiants distincts ; la fiche garde les siens', () => {
    const page = render(model({ idScope: 'document' }));
    const card = render(model());
    expect(page).toMatch(/<label for="comment-new-document-d1">Votre commentaire<\/label>/);
    expect(page).toContain('data-comments-scope="document"');
    expect(card).toMatch(/<label for="comment-new-d1">Votre commentaire<\/label>/);
    expect(card).toContain('data-comments-scope="fiche"');
  });
});

describe('extension d’une copie à l’identique', () => {
  it('celle du fichier de la version, en minuscules ; aucune sans extension', () => {
    expect(identicalCopyExtension('Budget 2031.XLSX')).toBe('.xlsx');
    expect(identicalCopyExtension('C:\\envoi\\comite.v2.pptx')).toBe('.pptx');
    expect(identicalCopyExtension('/tmp/rapport.pdf')).toBe('.pdf');
    expect(identicalCopyExtension('LISEZMOI')).toBe('');
    expect(identicalCopyExtension('.cache')).toBe('');
    expect(identicalCopyExtension('fin.')).toBe('');
  });
});
