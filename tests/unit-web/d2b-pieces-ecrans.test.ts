/**
 * D2B, étape 7 : écrans des pièces jointes, rendu statique. Bloc « Pièces jointes » de la fiche (`CardFilesPanel`, affichage
 * pur) et compteur de la carte du tableau. Sans « Voir » (étape 5 reportée) : « Ouvrir » et « Retirer » seulement.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CardFile, CardFileList } from '../../src/core/contracts/api/cardfiles';
import { PROGRAM_OPEN_REFUSAL } from '../../src/core/documents/program-files';
import { CardFilesPanel, type CardFilesModel } from '../../src/renderer/features/projects/CardFiles';
import * as text from '../../src/renderer/features/projects/card-notes-text';
import { KanbanCardBadges } from '../../src/renderer/features/projects/views/KanbanCardBadges';

const INTERNAL = /(?<![\p{L}\p{N}])(?:workflows?|transitions?|rangs?|revs?|dérogations?|clés?|identifiants?|empreintes?|magasin|builtin|sha)(?![\p{L}\p{N}])|\(s\)|EBUSY|ENOENT|lien : jamais/iu;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ');
const noop = () => undefined;
const file = (o: Partial<CardFile> & { id: string; fileName: string }): CardFile => ({
  itemId: 'i1', size: 2_621_440, addedAt: '2026-10-28T10:00:00.000Z', addedBy: 'Camille', state: 'available', contentHere: true, program: false, absolutePath: `/espace/files/cards/i1/${o.id}-${o.fileName}`, ...o,
});
const list = (): CardFileList => ({
  itemId: 'i1',
  files: [
    file({ id: 'f1', fileName: 'plan.pdf' }),
    file({ id: 'f2', fileName: 'tableau.xlsx', state: 'modified', size: 1500 }),
    file({ id: 'f3', fileName: 'attendu.docx', state: 'missing', contentHere: false, absolutePath: '/x' }),
    file({ id: 'f4', fileName: 'perdu.txt', state: 'missing', contentHere: true, absolutePath: '/x' }),
    file({ id: 'f5', fileName: 'outil.exe', program: true, absolutePath: null }),
    file({ id: 'f6', fileName: 'lien.txt', state: 'inaccessible', absolutePath: null }),
  ],
});
const model = (o: Partial<CardFilesModel> = {}): CardFilesModel => ({
  itemId: 'i1', list: list(), canWrite: true, readOnlyNote: null, confirming: null, busy: false, error: null, status: '',
  actions: { add: noop, open: noop, askRemove: noop, cancelRemove: noop, confirmRemove: noop },
  ...o,
});
const render = (m: CardFilesModel) => renderToStaticMarkup(createElement(CardFilesPanel, { model: m }));

describe('bloc « Pièces jointes »', () => {
  it('titre, compteur en mots, « Ajouter un fichier… », rappel des bornes lues des constantes', () => {
    const html = render(model());
    expect(plain(html)).toContain('Pièces jointes');
    expect(html).toMatch(/data-testid="files-counter"[^>]*>6 pièces jointes</);
    expect(html).toContain('Ajouter un fichier…');
    expect(plain(html)).toContain('128 Mo au plus par fichier, 20 fichiers au plus par élément.');
  });
  it('état vide : la phrase de la fiche', () => {
    expect(plain(render(model({ list: { itemId: 'i1', files: [] } })))).toContain('Aucune pièce jointe. Ajoutez un fichier (PDF, image, document…) pour le garder avec l’élément.');
  });
  it('par pièce : nom, taille en mots (formatSize), « ajouté par … le … », « Ouvrir » et « Retirer » ; jamais « Voir »', () => {
    const html = render(model());
    const p = plain(html);
    expect(p).toContain('plan.pdf');
    expect(p).toContain('2,5 Mo');
    expect(p).toContain('1,5 Ko');
    expect(p).toMatch(/ajouté par Camille le /);
    expect(html).not.toMatch(/>Voir</);
    expect(html).toContain('Ouvrir plan.pdf');
    expect(html).toContain('Retirer plan.pdf');
  });
  it('états : modifié sur ce poste, sans son contenu, introuvable ; phrases de l’état, jamais du détail technique', () => {
    const p = plain(render(model()));
    expect(p).toContain('Le fichier a été modifié sur ce poste depuis son ajout.');
    expect(p).toContain('Son contenu n’est pas sur ce poste. Demandez-le à la personne qui l’a joint.');
    expect(p).toContain('Il n’est plus à sa place sur ce poste.');
    expect(p).toContain('Fichier introuvable');
    expect(p).toContain('Fichier inaccessible');
    expect(p).not.toMatch(INTERNAL);
  });
  it('reçue de l’équipe : en chemin, jamais arrivée ou refusée ici ; jamais « introuvable », et rien n’est promis à tort', () => {
    const of = (o: Partial<CardFile>) => plain(render(model({ list: { itemId: 'i1', files: [file({ id: 'f7', fileName: 'devis.pdf', state: 'missing', contentHere: false, absolutePath: '/x', ...o })] } })));
    const [enChemin, posee, arrete, refusee] = [of({ awaited: 'coming' }), of({ awaited: 'coming', contentHere: true }), of({ awaited: 'stopped' }), of({ refused: 'type', program: true })];
    for (const p of [enChemin, posee]) expect(p).toMatch(/Fichier en chemin.*Il viendra de l’équipe lors d’un prochain échange\./);
    expect(arrete).toMatch(/Fichier jamais arrivé.*le partage du projet s’est arrêté avant\. Demandez-le à un collègue\./);
    expect(arrete).not.toMatch(/prochain/);
    expect(refusee).toMatch(/Fichier non posé ici.*peut lancer un programme/);
    for (const p of [enChemin, posee, arrete, refusee]) {
      expect(p).not.toMatch(/introuvable|synchronisation/);
      expect(p).not.toMatch(INTERNAL);
    }
  });
  it('un programme : ni « Ouvrir » ni lien, la phrase de la liste unique ; un fichier indisponible n’a pas de « Ouvrir » actif', () => {
    const html = render(model({ list: { itemId: 'i1', files: list().files.filter((f) => f.id === 'f5') } }));
    expect(plain(html)).toContain(PROGRAM_OPEN_REFUSAL);
    expect(html).not.toContain('Ouvrir outil.exe');
    const missing = render(model({ list: { itemId: 'i1', files: list().files.filter((f) => f.id === 'f3') } }));
    expect(missing).not.toContain('Ouvrir attendu.docx');
  });
  it('confirmation sur place avant de retirer, avec le nom du fichier', () => {
    const html = plain(render(model({ confirming: 'f1' })));
    expect(html).toContain('Retirer « plan.pdf » de l’élément ? Vous pourrez la restaurer depuis « Éléments supprimés » du projet, sur cet ordinateur. L’original n’est pas touché.');
  });
  it('sans droit d’écriture, carte supprimée ou projet clos : ni « Ajouter » ni « Retirer », la raison est dite ; « Ouvrir » reste', () => {
    for (const note of [null, text.CARD_FILES_CARD_DELETED, text.CARD_FILES_PROJECT_CLOSED]) {
      const html = render(model({ canWrite: false, readOnlyNote: note }));
      expect(html).not.toContain('Ajouter un fichier');
      expect(html).not.toContain('Retirer plan.pdf');
      expect(html).toContain('Ouvrir plan.pdf');
      if (note) expect(plain(html)).toContain(note);
    }
  });
  it('aucun mot interne, aucun « (s) », aucune icône ; les textes de l’écran', () => {
    for (const m of [model(), model({ confirming: 'f1' }), model({ canWrite: false, readOnlyNote: text.CARD_FILES_CARD_DELETED })]) {
      const html = render(m);
      expect(plain(html)).not.toMatch(INTERNAL);
      expect(html).not.toContain('<svg');
    }
    const all = Object.values(text as Record<string, unknown>).filter((v): v is string => typeof v === 'string');
    all.push(text.cardFilesLimitsNote(), text.cardFilesCount(1), text.cardFilesCount(2), text.removeFileAsk('a.pdf', true), text.removeFileAsk('a.pdf', false));
    for (const t of all) expect(t, t).not.toMatch(INTERNAL);
  });
});

describe('compteurs de la carte (commentaires et pièces jointes)', () => {
  const badge = (c: number, f: number) => renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'A-3', counts: { comments: c, files: f } }));
  it('« 2 pièces jointes », « 1 pièce jointe », rien à zéro, aux côtés des commentaires', () => {
    expect(plain(badge(0, 2))).toContain('2 pièces jointes');
    expect(plain(badge(0, 1))).toContain('1 pièce jointe');
    expect(plain(badge(0, 1))).not.toContain('1 pièces jointes');
    const both = plain(badge(3, 2));
    expect(both).toContain('3 commentaires');
    expect(both).toContain('2 pièces jointes');
    expect(badge(0, 0)).toBe('');
    // Frise (D-514) : une icône et un chiffre pour l'œil, les mots entiers lus.
    expect(badge(0, 2)).toMatch(/data-short="2"><svg[^>]*aria-hidden="true"/);
    expect(badge(0, 2)).not.toContain('<button');
    expect(plain(badge(0, 2))).toContain('sur A-3');
  });
});

describe('ATQ-03 — avis visible d’un fichier montré dans son dossier', () => {
  it('l’avis « montré dans son dossier » est un bandeau d’alerte visible ; les autres annonces restent pour le lecteur d’écran', async () => {
    const { NOT_OPENABLE_SHOWN } = await import('../../src/core/documents/program-files');
    expect(render(model({ status: NOT_OPENABLE_SHOWN }))).toMatch(/<p class="banner banner-warning small" role="status"[^>]*data-testid="files-status">Fichier montré dans son dossier/);
    expect(render(model({ status: 'Fichier ajouté.' }))).toMatch(/<p class="sr-only" role="status"[^>]*data-testid="files-status">Fichier ajouté\./);
  });
});
