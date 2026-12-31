/** D-1390 : fils de commentaires à l'écran, rendu statique ; les gestes se prouvent à l'e2e (`d1390-repondre-regler-lien.spec.ts`). */
import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CommentRecord } from '../../src/core/contracts/api/comments';
import { itemLink } from '../../src/core/ui/launch-request';
import { CommentsPanel, type CommentsModel } from '../../src/renderer/features/projects/CardComments';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window ??= {};
const { pinLabel, placedOn } = await import('../../src/renderer/features/documents/PlacedComments');

const noop = () => undefined;
const c = (id: string, text: string, more: Partial<CommentRecord> = {}): CommentRecord => ({ id, itemId: 'i', authorName: 'Camille', mine: true, text, createdAt: '2026-12-30T10:00:00.000Z', editedAt: null, deletedAt: null, deletedBy: null, ...more });
const parti = { text: '', deletedAt: '2026-12-30T11:00:00.000Z', deletedBy: 'Camille' };
const regle = { settled: { at: '2026-12-30T12:00:00.000Z', by: 'Nadia Benali' } };
const rendu = (comments: CommentRecord[], o: Partial<CommentsModel> = {}) => {
  const model: CommentsModel = {
    itemId: 'i', thread: { itemId: 'i', count: comments.filter((x) => !x.deletedAt).length, comments }, canWrite: true, readOnlyNote: null, draft: '', editing: null, confirming: null, busy: false, error: null, status: '', fieldRef: createRef(),
    actions: { setDraft: noop, publish: noop, startEdit: noop, setEditText: noop, saveEdit: noop, cancelEdit: noop, askDelete: noop, cancelDelete: noop, confirmDelete: noop },
    ...o,
  };
  return renderToStaticMarkup(createElement(CommentsPanel, { model }));
};
const commandes = (html: string) => [...html.matchAll(/data-thread-action="(\w+)"/g)].map((m) => m[1]);

describe('fil', () => {
  it('les réponses suivent leur commentaire ; un seul « Répondre » par fil, après la dernière', () => {
    const html = rendu([c('a', 'Quel modèle ?', { mine: false, authorName: 'Nadia' }), c('b', 'Autre sujet'), c('d', 'Le petit', { replyTo: 'a' })]);
    expect([...html.matchAll(/data-comment-id="(\w)"/g)].map((m) => m[1])).toEqual(['a', 'd', 'b']);
    expect(html.indexOf('data-thread-action="reply"')).toBeGreaterThan(html.indexOf('Le petit'));
    expect(commandes(html)).toEqual(['reply', 'settle', 'reply', 'settle']);
    expect(html).toContain('aria-label="Répondre au commentaire écrit par Nadia"');
    expect(html).toContain('>3 commentaires<');
  });
  it('réglé : une ligne qui dit par qui et quand, avec le début et le nombre de réponses ; déplié, tout et « Rouvrir »', () => {
    const fil = [c('a', 'Quel modèle ?', regle), c('b', 'Le petit', { replyTo: 'a' }), c('d', 'Le grand', { replyTo: 'a' })];
    const plie = rendu(fil);
    expect(plie).toMatch(/aria-expanded="false" title="Réglé par Nadia Benali le [^"]+"[^>]*><span>Réglé<\/span>.*Quel modèle \?.*2 réponses/);
    expect(plie).not.toContain('Le petit');
    expect(commandes(plie)).toEqual(['fold']);
    const deplie = rendu(fil, { unfolded: new Set(['a']) });
    expect(deplie).toMatch(/<span>Réglé par Nadia Benali le .*Le petit/);
    expect(commandes(deplie)).toEqual(['fold', 'reopen']);
  });
  it('réglé par un autre pendant qu’on y répond ou qu’on s’y corrige : la saisie reste', () => {
    const fil = [c('a', 'Quel modèle ?', regle), c('b', 'Le petit', { replyTo: 'a' })];
    expect(rendu(fil, { replying: { to: 'a', text: 'Attends' } })).toContain('>Attends</textarea>');
    expect(rendu(fil, { editing: { id: 'b', text: 'Le grand' } })).toContain('>Le grand</textarea>');
  });
  it('un nouveau commentaire, une correction et une réponse gardent leur copie : le filet commun n’en garde pas une seconde', () => {
    const own = { ownCopy: { 'data-own-copy': 'running' as const } };
    const marques = (o: Partial<CommentsModel>) => rendu([c('a', 'Quel modèle ?')], { ...own, ...o }).match(/data-own-copy="running"/g)?.length;
    expect([marques({}), marques({ editing: { id: 'a', text: 'x' } }), marques({ replying: { to: 'a', text: 'x' } })]).toEqual([1, 2, 2]);
  });
  it('supprimé avec des réponses : sa ligne, puis elles ; on y répond encore. Supprimé seul : rien à faire', () => {
    const html = rendu([c('a', '', parti), c('b', 'Le petit', { replyTo: 'a' })]);
    expect(html).toMatch(/Commentaire supprimé par Camille.*Le petit/);
    expect(commandes(html)).toEqual(['reply', 'settle']);
    expect(commandes(rendu([c('a', '', parti)]))).toEqual([]);
  });
  it('sans droit d’écrire : un fil réglé se déplie, rien d’autre ; une réponse commencée se copie', () => {
    const html = rendu([c('a', 'Un', regle), c('b', 'Deux')], { canWrite: false, replying: { to: 'b', text: 'Commencée' } });
    expect(commandes(html)).toEqual(['fold']);
    expect(html).toMatch(/data-testid="comment-kept".*Commencée/);
  });
  it('lien d’une fiche : un bouton, sans adresse du navigateur', () => {
    const lien = itemLink('01990000-0000-7000-8000-000000000001', '01990000-0000-7000-8000-000000000002');
    const html = rendu([c('a', `Voir ${lien}`)]);
    expect(html).toContain(`title="Ouvrir la fiche : ${lien}"`);
    expect(html).not.toContain('href=');
  });
});

describe('repères', () => {
  const place = { versionId: 'v', page: 1, x: 0, y: 0, version: 1, kind: 'pdf' as const };
  it('une réponse n’a pas de repère ; un commentaire supprimé garde le sien tant qu’une réponse reste', () => {
    const poses = placedOn('v', [c('a', 'Un', { place }), c('b', '', { ...parti, place }), c('d', '', { ...parti, place }), c('e', 'Réponse', { replyTo: 'b' }), c('f', 'Six', { place, ...regle })]);
    expect(poses.map((p) => [p.id, p.number])).toEqual([['a', 1], ['b', 2], ['f', 4]]);
    expect(poses.map(pinLabel)).toEqual(['Commentaire 1, de Camille : Un', 'Commentaire 2, supprimé, 1 réponse', 'Commentaire 4, de Camille : Six, réglé']);
  });
});
