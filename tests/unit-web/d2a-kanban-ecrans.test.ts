/**
 * D2a, étapes 4, 5, 7a et 7b : écrans du tableau, rendu statique (modèle : `d1b-kanban-ecrans.test.ts`). Étape 4 : pastilles
 * d'étiquette, bouton de la carte, fenêtre « Étiquettes », droits et repli de la lecture limitée.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { LabelState } from '../../src/core/contracts/api/labels';
import { LABEL_COLORS } from '../../src/core/domain/labels';
import { ToastProvider } from '../../src/renderer/components/toast';
import { KanbanLabelChips, KanbanLabelsButton } from '../../src/renderer/features/projects/views/KanbanLabelChips';
import { KanbanColumnHeader } from '../../src/renderer/features/projects/views/KanbanColumnHeader';
import { KanbanFilterBar } from '../../src/renderer/features/projects/views/KanbanFilterBar';
import { KanbanLabelsDialog } from '../../src/renderer/features/projects/views/KanbanLabelsDialog';
import { KanbanModeNote } from '../../src/renderer/features/projects/views/KanbanModeNote';
import { EMPTY_FILTER, type KanbanFilter } from '../../src/renderer/features/projects/views/kanban-filter';
import { labelAccess } from '../../src/renderer/features/projects/views/use-labels-state';

const INTERNAL = /(?<![\p{L}\p{N}])(?:workflows?|transitions?|rangs?|revs?|clés?|identifiants?|builtin|wip|tags?|badges?|labels?)(?![\p{L}\p{N}])|\(s\)/iu;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ');
const noInternal = (html: string) => expect(text(html)).not.toMatch(INTERNAL);

const state: LabelState = {
  projectId: 'p',
  labels: [
    { id: 'l-client', name: 'Client', color: 'bleu' },
    { id: 'l-urgent', name: 'Urgent', color: 'rouge' },
  ],
  assignments: [
    { itemId: 'i1', labelId: 'l-urgent' },
    { itemId: 'i2', labelId: 'l-urgent' },
    { itemId: 'i2', labelId: 'l-client' },
  ],
};
const full = { canCreate: true, canAttach: true, canManage: true };
const dialog = (o: Partial<{ state: LabelState; access: typeof full; initialEdit: string; initialRemove: string; item: { id: string; ref: string } }> = {}) =>
  renderToStaticMarkup(
    createElement(
      ToastProvider,
      null,
      createElement(KanbanLabelsDialog, { item: o.item ?? { id: 'i1', ref: 'A-3' }, projectId: 'p', state: o.state ?? state, access: o.access ?? full, onClose: () => undefined, onState: () => undefined, ...(o.initialEdit ? { initialEdit: o.initialEdit } : {}), ...(o.initialRemove ? { initialRemove: o.initialRemove } : {}) }),
    ),
  );

describe('droits des étiquettes (fonction pure)', () => {
  const yes = { read: 'yes', create: 'yes', attach: 'yes', manage: 'yes' } as const;
  it('compte qui lit et peut tout faire : créer, poser, gérer', () => {
    expect(labelAccess({ readOnly: false, ...yes })).toEqual({ limited: false, canCreate: true, canAttach: true, canManage: true });
  });
  it('copie partielle ou projet non actif (lecture seule) : jamais de commande', () => {
    expect(labelAccess({ readOnly: true, ...yes })).toEqual({ limited: false, canCreate: false, canAttach: false, canManage: false });
  });
  it('Contributeur : crée et pose, ne gère pas', () => {
    expect(labelAccess({ readOnly: false, ...yes, manage: 'no' })).toEqual({ limited: false, canCreate: true, canAttach: true, canManage: false });
  });
  it('droit partiel ou refusé : aucune commande', () => {
    expect(labelAccess({ readOnly: false, ...yes, create: 'partial', attach: 'no' })).toEqual({ limited: false, canCreate: false, canAttach: false, canManage: true });
  });
  it('lecture partielle ou refusée : repli, aucune commande', () => {
    for (const read of ['no', 'partial'] as const) expect(labelAccess({ readOnly: false, ...yes, read })).toEqual({ limited: true, canCreate: false, canAttach: false, canManage: false });
  });
});

describe('pastilles et bouton de la carte', () => {
  it('chaque pastille porte son nom écrit et sa couleur par la clé ; le groupe est annoncé', () => {
    const html = renderToStaticMarkup(createElement(KanbanLabelChips, { labels: [state.labels[1]!, state.labels[0]!] }));
    expect(html).toContain('aria-label="Étiquettes : Urgent, Client"');
    expect(html).toContain('data-label-color="rouge"');
    expect(html).toContain('data-label-color="bleu"');
    expect(text(html)).toContain('Urgent');
    expect(text(html)).toContain('Client');
    noInternal(html);
  });
  it('une clé de couleur inconnue s’affiche en gris, avec son nom', () => {
    const html = renderToStaticMarkup(createElement(KanbanLabelChips, { labels: [{ id: 'x', name: 'Nouvelle', color: 'turquoise' }] }));
    expect(html).toContain('data-label-color="gris"');
    expect(text(html)).toContain('Nouvelle');
  });
  it('une carte sans étiquette n’en montre aucune', () => {
    expect(renderToStaticMarkup(createElement(KanbanLabelChips, { labels: [] }))).toBe('');
  });
  it('le bouton : « Étiquettes » sans pose, « Modifier les étiquettes » avec ; nom accessible qui cite la carte', () => {
    const without = renderToStaticMarkup(createElement(KanbanLabelsButton, { itemRef: 'A-3', hasLabels: false, onClick: () => undefined }));
    expect(text(without)).toContain('Étiquettes');
    expect(without).toContain('aria-label="Étiquettes de A-3"');
    const withLabels = renderToStaticMarkup(createElement(KanbanLabelsButton, { itemRef: 'A-3', hasLabels: true, onClick: () => undefined }));
    expect(text(withLabels)).toContain('Modifier les étiquettes');
    expect(withLabels).toContain('aria-label="Modifier les étiquettes de A-3"');
  });
});

describe('fenêtre « A-3 — Étiquettes »', () => {
  it('liste en cases à cocher (pastille et nom), cochées selon la carte', () => {
    const html = dialog();
    expect(text(html)).toContain('A-3 — Étiquettes');
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
    // A-3 est la carte i1 : « Urgent » est posée, « Client » ne l'est pas
    expect(html).toMatch(/type="checkbox"[^>]*checked[^>]*data-label-id="l-urgent"|data-label-id="l-urgent"[^>]*checked/);
    noInternal(html);
  });
  it('« Nouvelle étiquette » : champ nommé, groupe « Couleur » de huit boutons radio nommés par écrit, « Créer et poser sur A-3 »', () => {
    const html = dialog();
    expect(text(html)).toContain('Nouvelle étiquette');
    expect(html).toContain('Nom de l’étiquette');
    expect(html).toMatch(/<fieldset[^>]*>\s*<legend[^>]*>Couleur<\/legend>/);
    expect(html.match(/type="radio"/g)).toHaveLength(8);
    for (const c of LABEL_COLORS) expect(text(html)).toContain(c.name);
    expect(text(html)).toContain('Créer et poser sur A-3');
  });
  it('« Modifier » et « Retirer l’étiquette… » par ligne pour qui gère', () => {
    const html = dialog();
    expect(html.match(/data-testid="label-edit"/g)).toHaveLength(2);
    expect(html.match(/data-testid="label-remove"/g)).toHaveLength(2);
    expect(text(html)).toContain('Modifier');
    expect(text(html)).toContain('Retirer l’étiquette…');
  });
  it('commandes absentes sans le droit : Contributeur sans gestion, sans création, sans pose', () => {
    const contributor = dialog({ access: { canCreate: true, canAttach: true, canManage: false } });
    expect(contributor).not.toContain('data-testid="label-edit"');
    expect(contributor).not.toContain('data-testid="label-remove"');
    expect(text(contributor)).toContain('Créer et poser sur A-3');
    const noCreate = dialog({ access: { canCreate: false, canAttach: true, canManage: false } });
    expect(noCreate).not.toContain('Nouvelle étiquette');
    expect(noCreate).not.toContain('type="radio"');
    const noAttach = dialog({ access: { canCreate: true, canAttach: false, canManage: false } });
    expect(noAttach).toContain('disabled');
    expect(text(noAttach)).toContain('Créer l’étiquette');
    expect(text(noAttach)).not.toContain('Créer et poser');
  });
  it('projet sans étiquette : l’invite à en créer une', () => {
    const html = dialog({ state: { projectId: 'p', labels: [], assignments: [] } });
    expect(text(html)).toContain('Ce projet n’a pas encore d’étiquette');
    expect(html).not.toContain('type="checkbox"');
  });
  it('retrait : la fenêtre dit sur combien de cartes l’étiquette est posée', () => {
    const html = dialog({ initialRemove: 'l-urgent' });
    expect(text(html)).toContain('Elle est posée sur 2 cartes');
    expect(text(html)).toContain('Retirer l’étiquette');
    noInternal(html);
    expect(text(dialog({ initialRemove: 'l-client' }))).toContain('Elle est posée sur 1 carte ');
  });
  it('modification : nom, couleur, Enregistrer', () => {
    const html = dialog({ initialEdit: 'l-urgent' });
    expect(text(html)).toContain('Enregistrer');
    expect(html).toContain('value="Urgent"');
    noInternal(html);
  });
});

/* ------------------------------------------------------------------------------------------------ Étape 5 : filtres */
const f = (o: Partial<KanbanFilter>): KanbanFilter => ({ ...EMPTY_FILTER, ...o });
const bar = (o: Partial<{ filter: KanbanFilter; labels: typeof state.labels | null; people: string[]; hidden: number; defaultOpen: boolean }> = {}) =>
  renderToStaticMarkup(createElement(KanbanFilterBar, { filter: o.filter ?? EMPTY_FILTER, onChange: () => undefined, labels: o.labels === undefined ? state.labels : o.labels, people: o.people ?? ['Marie', 'Paul'], hidden: o.hidden ?? 0, ...(o.defaultOpen ? { defaultOpen: true } : {}) }));

describe('barre et fenêtre du filtre', () => {
  it('sans critère : le bouton « Filtrer » seulement, aucun bandeau', () => {
    const html = bar();
    expect(text(html)).toContain('Filtrer');
    expect(html).toContain('data-testid="kanban-filter-open"');
    expect(html).not.toContain('data-testid="kanban-filter-banner"');
    noInternal(html);
  });
  it('fenêtre « Filtrer les cartes » : texte, étiquettes et « Sans étiquette », personne et « Sans responsable », échéance, effacer, phrase de garantie', () => {
    const html = bar({ defaultOpen: true });
    const t = text(html);
    for (const phrase of ['Filtrer les cartes', 'Texte (titre ou référence)', 'Étiquettes', 'Sans étiquette', 'Personne', 'Sans responsable', 'Échéance', 'En retard', 'Cette semaine', 'Effacer le filtre', 'Le filtre ne change aucune donnée : il cache seulement des cartes sur cet écran.']) {
      expect(t, phrase).toContain(phrase);
    }
    expect(t).toContain('Urgent');
    expect(t).toContain('Marie');
    noInternal(html);
  });
  it('critère « étiquette » absent sans le droit de lire les étiquettes (ou sans aucune étiquette)', () => {
    const html = bar({ defaultOpen: true, labels: null });
    expect(text(html)).not.toContain('Sans étiquette');
    expect(text(html)).not.toContain('Étiquettes');
    expect(text(bar({ defaultOpen: true, labels: [] }))).not.toContain('Sans étiquette');
  });
  it('bandeau : « 4 cartes masquées par le filtre · Effacer », pluriel, « 1 carte masquée », cas « aucune carte masquée », résumé des critères', () => {
    const four = bar({ filter: f({ text: 'rapport', labelIds: ['l-urgent'], people: ['Marie'], overdue: true }), hidden: 4 });
    expect(text(four)).toContain('4 cartes masquées par le filtre');
    expect(text(four)).toContain('Effacer');
    expect(four).toContain('data-testid="kanban-filter-banner"');
    expect(text(four)).toContain('rapport');
    expect(text(four)).toContain('Urgent');
    expect(text(four)).toContain('Marie');
    expect(text(four)).toMatch(/en retard/i);
    expect(text(bar({ filter: f({ text: 'x' }), hidden: 1 }))).toContain('1 carte masquée par le filtre');
    expect(text(bar({ filter: f({ text: 'x' }), hidden: 0 }))).toContain('Le filtre est actif : aucune carte n’est masquée');
    noInternal(four);
  });
  it('le sens ne tient pas à la couleur : le bandeau écrit son texte, avec un contour', () => {
    const html = bar({ filter: f({ text: 'x' }), hidden: 2 });
    expect(html).toMatch(/class="kanban-filter-banner/);
    expect(text(html)).toContain('2 cartes masquées par le filtre');
  });
  it('deux lignes distinctes : « colonnes masquées · Afficher » (réglage du projet) et « cartes masquées par le filtre · Effacer »', () => {
    const modeNote = renderToStaticMarkup(createElement(KanbanModeNote, { mode: 'fixed', methodName: 'Simple', limited: false, hidden: { columns: 2, cards: 3 }, canArrange: true, onOpenColumns: () => undefined }));
    const filterBanner = bar({ filter: f({ text: 'x' }), hidden: 4 });
    expect(text(modeNote)).toContain('2 colonnes masquées (3 cartes)');
    expect(text(modeNote)).toContain('Afficher');
    expect(text(modeNote)).not.toContain('par le filtre');
    expect(text(filterBanner)).toContain('4 cartes masquées par le filtre');
    expect(text(filterBanner)).not.toContain('colonnes masquées');
    expect(text(filterBanner)).not.toContain('Afficher');
    expect(modeNote).toContain('data-testid="kanban-hidden-line"');
    expect(filterBanner).toContain('data-testid="kanban-filter-banner"');
  });
  it('en-tête de colonne : « 2 sur 5 » quand le filtre masque des cartes, le nombre seul sinon', () => {
    const filtered = renderToStaticMarkup(createElement(KanbanColumnHeader, { label: 'En cours', count: 2, total: 5 }));
    expect(text(filtered)).toContain('2 sur 5');
    expect(filtered).toContain('class="count"');
    const plain = renderToStaticMarkup(createElement(KanbanColumnHeader, { label: 'En cours', count: 5, total: 5 }));
    expect(text(plain)).not.toContain('sur');
    expect(renderToStaticMarkup(createElement(KanbanColumnHeader, { label: 'En cours', count: 5 }))).toBe(plain);
  });
});
