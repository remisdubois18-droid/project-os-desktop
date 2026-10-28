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
import { KanbanLimitConfirm, KanbanLimitDialog } from '../../src/renderer/features/projects/views/KanbanLimitDialog';
import { KanbanReason } from '../../src/renderer/features/projects/views/KanbanReason';
import { limitSentenceFor } from '../../src/renderer/features/projects/views/use-limit-guard';
import { limitAccess } from '../../src/renderer/features/projects/views/use-board-state';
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

/* ------------------------------------------------------------------------------------------------ Étape 7a : limite de cartes */
const header = (o: Partial<{ label: string; count: number; total: number; limit: number | null; onLimit: () => void; provisional: boolean }> = {}) =>
  renderToStaticMarkup(createElement(KanbanColumnHeader, { label: o.label ?? 'En cours', count: o.count ?? 3, ...(o.total !== undefined ? { total: o.total } : {}), ...(o.limit !== undefined ? { limit: o.limit } : {}), ...(o.onLimit ? { onLimit: o.onLimit } : {}), ...(o.provisional ? { provisional: true } : {}) }));

describe('droit de régler la limite (fonction pure)', () => {
  it('compte qui lit et peut régler, projet actif : oui', () => {
    expect(limitAccess({ readOnly: false, read: 'yes', limit: 'yes' })).toBe(true);
  });
  it('copie partielle, projet non actif, lecture limitée, droit partiel ou refusé : non', () => {
    expect(limitAccess({ readOnly: true, read: 'yes', limit: 'yes' })).toBe(false);
    expect(limitAccess({ readOnly: false, read: 'partial', limit: 'yes' })).toBe(false);
    expect(limitAccess({ readOnly: false, read: 'no', limit: 'yes' })).toBe(false);
    expect(limitAccess({ readOnly: false, read: 'yes', limit: 'partial' })).toBe(false);
    expect(limitAccess({ readOnly: false, read: 'yes', limit: 'no' })).toBe(false);
  });
});

describe('en-tête de colonne et limite', () => {
  it('sans limite : le nombre, inchangé ; aucun état de limite ; aucun bouton sans le droit', () => {
    const html = header({ count: 5 });
    expect(text(html)).toContain('5');
    expect(html).not.toContain('data-limit-state');
    expect(html).not.toContain('kanban-limit-open');
  });
  it('« 3 cartes sur 5 », « 5 cartes sur 5 : limite atteinte », « 6 cartes sur 5 : limite dépassée » : le texte dit l’état', () => {
    expect(text(header({ count: 3, limit: 5 }))).toContain('3 cartes sur 5');
    expect(header({ count: 3, limit: 5 })).toContain('data-limit-state="below"');
    expect(text(header({ count: 5, limit: 5 }))).toContain('5 cartes sur 5 : limite atteinte');
    expect(header({ count: 5, limit: 5 })).toContain('data-limit-state="reached"');
    expect(text(header({ count: 6, limit: 5 }))).toContain('6 cartes sur 5 : limite dépassée');
    expect(header({ count: 6, limit: 5 })).toContain('data-limit-state="exceeded"');
    noInternal(header({ count: 6, limit: 5 }));
  });
  it('un filtre actif ne change pas ce que la limite compte : « 2 affichées · 5 cartes sur 5 »', () => {
    expect(text(header({ count: 2, total: 5, limit: 5 }))).toContain('2 affichées · 5 cartes sur 5 : limite atteinte');
    expect(text(header({ count: 1, total: 4, limit: 5 }))).toContain('1 affichée · 4 cartes sur 5');
    // le filtre ne masque rien dans cette colonne : l'en-tête ne parle pas de cartes affichées
    expect(text(header({ count: 4, total: 4, limit: 5 }))).not.toContain('affichée');
  });
  it('le bouton « Limite de cartes… » n’existe que si l’écran le propose ; son nom cite la colonne', () => {
    const html = header({ onLimit: () => undefined });
    expect(html).toContain('data-testid="kanban-limit-open"');
    expect(text(html)).toContain('Limite de cartes…');
    expect(html).toContain('aria-label="Limite de cartes de la colonne « En cours »"');
  });
  it('colonne provisoire « Cartes » : pas de bouton, la phrase « Créez d’abord une colonne »', () => {
    const html = header({ label: 'Cartes', provisional: true, onLimit: () => undefined });
    expect(html).not.toContain('kanban-limit-open');
    expect(text(html)).toContain('Créez d’abord une colonne');
  });
});

const limitDialog = (o: Partial<{ current: number | null; cards: number }> = {}) =>
  renderToStaticMarkup(createElement(ToastProvider, null, createElement(KanbanLimitDialog, { projectId: 'p', viewKey: 'kanban', columnKey: 'en_cours', label: 'En cours', current: o.current ?? null, cards: o.cards ?? 3, onClose: () => undefined, onState: () => undefined })));

describe('fenêtre de limite', () => {
  it('titre, champ, phrase de garantie, boutons', () => {
    const html = limitDialog();
    const t = text(html);
    for (const phrase of ['Limite de cartes de la colonne « En cours »', 'Nombre maximum de cartes (laissez vide pour ne pas limiter)', 'Une limite n’empêche rien : elle vous prévient quand elle est atteinte ou dépassée.', 'Enregistrer', 'Annuler']) expect(t, phrase).toContain(phrase);
    expect(t).not.toContain('Retirer la limite');
    noInternal(html);
  });
  it('« Retirer la limite » seulement quand une limite existe ; le champ reprend la valeur', () => {
    const html = limitDialog({ current: 4 });
    expect(text(html)).toContain('Retirer la limite');
    expect(html).toContain('value="4"');
  });
  it('« Cette colonne contient déjà 7 cartes : elle sera signalée comme dépassée. » quand la valeur est sous le nombre de cartes', () => {
    expect(text(limitDialog({ current: 3, cards: 7 }))).toContain('Cette colonne contient déjà 7 cartes : elle sera signalée comme dépassée.');
    expect(text(limitDialog({ current: 7, cards: 7 }))).toContain('Cette colonne contient déjà 7 cartes : la limite sera signalée comme atteinte.');
    expect(text(limitDialog({ current: 9, cards: 7 }))).not.toContain('contient déjà');
  });
});

/* ------------------------------------------------------------------------------------------------ Étape 7b : confirmation avant d'ajouter */
describe('fenêtre de confirmation de la limite', () => {
  const confirmHtml = (sentence: string) => renderToStaticMarkup(createElement(KanbanLimitConfirm, { sentence, onConfirm: () => undefined, onCancel: () => undefined }));
  it('dit la limite atteinte, propose « Placer quand même » et « Annuler », rien d’autre', () => {
    const html = confirmHtml('La colonne « En cours » a déjà atteint sa limite (5 cartes sur 5). Placer quand même A-7 ici ?');
    const t = text(html);
    expect(t).toContain('La colonne « En cours » a déjà atteint sa limite (5 cartes sur 5). Placer quand même A-7 ici ?');
    expect(t).toContain('Placer quand même');
    expect(t).toContain('Annuler');
    expect(html.match(/<button[^>]*class="btn /g)).toHaveLength(2);
    noInternal(html);
  });
  it('variante « dépasse déjà sa limite »', () => {
    expect(text(confirmHtml('La colonne « En cours » dépasse déjà sa limite (6 cartes sur 5). Placer quand même A-7 ici ?'))).toContain('dépasse déjà sa limite (6 cartes sur 5)');
  });
});

describe('une seule fenêtre par geste : la phrase de limite s’ajoute à la fenêtre de commentaire ou de justification', () => {
  const reason = (kind: 'comment' | 'derogation', limitNote?: string) =>
    renderToStaticMarkup(createElement(KanbanReason, { kind, cardRef: 'A-7', stepLabel: 'Terminer', target: 'Terminée', onCancel: () => undefined, onConfirm: () => undefined, ...(limitNote ? { limitNote } : {}) }));
  const sentence = 'La colonne « Terminée » a déjà atteint sa limite (1 carte sur 1). Placer quand même A-7 ici ?';
  it('commentaire obligatoire : les deux phrases dans la même fenêtre', () => {
    const html = reason('comment', sentence);
    expect(html.match(/role="dialog"/g)).toHaveLength(1);
    expect(text(html)).toContain('Commentaire obligatoire');
    expect(text(html)).toContain(sentence);
    noInternal(html);
  });
  it('justification d’une dérogation : de même', () => {
    const html = reason('derogation', sentence);
    expect(html.match(/role="dialog"/g)).toHaveLength(1);
    expect(text(html)).toContain(sentence);
  });
  it('sans limite à signaler : la fenêtre est celle de D1A, inchangée', () => {
    expect(text(reason('comment'))).not.toContain('Placer quand même');
    expect(reason('comment')).not.toContain('kanban-reason-limit');
  });
});

describe('limitSentenceFor : la phrase de confirmation d’une colonne', () => {
  const column = (cards: string[], limit?: number) => ({ label: 'En cours', cards: cards.map((id) => ({ id })), ...(limit !== undefined ? { limit } : {}) });
  it('colonne à sa limite : « a déjà atteint sa limite » ; au-delà : « dépasse déjà sa limite »', () => {
    expect(limitSentenceFor(column(['a', 'b'], 2), { id: 'x', ref: 'A-7' })).toBe('La colonne « En cours » a déjà atteint sa limite (2 cartes sur 2). Placer quand même A-7 ici ?');
    expect(limitSentenceFor(column(['a', 'b', 'c'], 2), { id: 'x', ref: 'A-7' })).toBe('La colonne « En cours » dépasse déjà sa limite (3 cartes sur 2). Placer quand même A-7 ici ?');
  });
  it('en dessous de la limite, sans limite, colonne inconnue, carte déjà dans la colonne : aucune phrase', () => {
    expect(limitSentenceFor(column(['a'], 2), { id: 'x', ref: 'A-7' })).toBeNull();
    expect(limitSentenceFor(column(['a', 'b']), { id: 'x', ref: 'A-7' })).toBeNull();
    expect(limitSentenceFor(undefined, { id: 'x', ref: 'A-7' })).toBeNull();
    expect(limitSentenceFor(column(['a', 'x'], 2), { id: 'x', ref: 'A-7' })).toBeNull();
  });
  it('carte pas encore créée (ajout rapide) : désignée par son titre', () => {
    expect(limitSentenceFor(column(['a', 'b'], 2), { ref: 'la carte « Idée »' })).toBe('La colonne « En cours » a déjà atteint sa limite (2 cartes sur 2). Placer quand même la carte « Idée » ici ?');
  });
});
