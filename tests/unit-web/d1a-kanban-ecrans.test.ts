/**
 * D1A, écran 2/3 et 3/3 — rendu statique des éléments du tableau Kanban (UC-16, UC-10, UC-11) : ajout rapide au bas de
 * chaque colonne, aucun mot interne, rien pour une copie partielle ni un projet non actif ; textes de refus.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ViewDef } from '../../src/core/contracts/method';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { ToastProvider } from '../../src/renderer/components/toast';
import type { ProjectContext } from '../../src/renderer/features/types';
import { KanbanQuickAdd } from '../../src/renderer/features/projects/views/KanbanQuickAdd';
import { KanbanReason } from '../../src/renderer/features/projects/views/KanbanReason';
import * as messages from '../../src/renderer/features/projects/views/kanban-messages';

const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: simpleMethod_1_3_0 }, items: [], createItem: () => undefined } as unknown as ProjectContext;
const view = (typeKeys: string[]): ViewDef => ({ key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys }) as unknown as ViewDef;
const render = (props: Partial<Parameters<typeof KanbanQuickAdd>[0]> & { typeKeys?: string[] } = {}) =>
  renderToStaticMarkup(
    createElement(
      ToastProvider,
      null,
      createElement(KanbanQuickAdd, { ctx, view: view(props.typeKeys ?? ['action']), state: 'en_cours', stateLabel: 'En cours', initial: 'a_faire', initialLabel: 'À faire', readOnly: false, ...props }),
    ),
  );

/** Mots du fonctionnement interne qui ne doivent jamais s'afficher à l'écran. */
const INTERNAL = /workflow|transition|\brang\b|\brev\b|\(s\)|dérogation justifiée est possible depuis la fiche/i;

describe('ajout rapide : fermé', () => {
  it('un bouton « + Ajouter une carte » de classe kanban-add, rien d’autre', () => {
    const html = render();
    expect(html).toContain('kanban-add');
    expect(html).toContain('+ Ajouter une carte');
    expect(html).not.toContain('<input');
    expect(html).not.toMatch(INTERNAL);
  });
  it('absent pour une copie partielle ou un projet non actif (lecture seule)', () => {
    expect(render({ readOnly: true })).not.toContain('kanban-add');
    expect(render({ readOnly: true })).not.toContain('Ajouter');
  });
});

describe('ajout rapide : ouvert', () => {
  it('champ « Titre de la carte » étiqueté, « Ajouter », « Annuler », « Fiche complète… »', () => {
    const html = render({ defaultOpen: true });
    expect(html).toMatch(/<label[^>]*>Titre de la carte<\/label>/);
    expect(html).toContain('<input');
    for (const b of ['Ajouter', 'Annuler', 'Fiche complète…']) expect(html).toContain(`>${b}</button>`);
    expect(html).not.toContain('Type de carte');
    expect(html).not.toMatch(INTERNAL);
  });
  it('sélecteur de type seulement si la vue montre plusieurs types', () => {
    expect(render({ defaultOpen: true, typeKeys: ['action', 'decision'] })).toContain('Type de carte');
    expect(render({ defaultOpen: true, typeKeys: ['action'] })).not.toContain('Type de carte');
  });
});

describe('textes du tableau', () => {
  it('aucun mot interne ni pluriel écrit à la main dans les textes d’ajout et de refus', () => {
    const texts = [
      messages.QUICK_ADD_OPEN,
      messages.QUICK_ADD_FIELD,
      messages.QUICK_ADD_SUBMIT,
      messages.QUICK_ADD_CANCEL,
      messages.QUICK_ADD_FULL,
      messages.titleTooLong(500),
      messages.addedInFirstColumn('A-4', 'À faire', 'En cours'),
      messages.needsFullSheet('Décision'),
      messages.notAllowedTitle(),
      ...messages.notAllowedLines('A-2', 'En cours', 'Terminée', ['À faire']),
      ...messages.notAllowedLines('A-2', 'En cours', 'Terminée', []),
      messages.derogationHint(),
      messages.DEROGATE_BUTTON,
      messages.derogationTitle('Terminée'),
      messages.DEROGATION_TRACE_NOTE,
      messages.NO_STEPS_MESSAGE,
    ];
    for (const t of texts) {
      expect(t, t).not.toMatch(INTERNAL);
      expect(t.length).toBeGreaterThan(0);
    }
  });
  it('passage non prévu : titre, phrase et étapes proposées', () => {
    expect(messages.notAllowedTitle()).toBe('Cette étape n’est pas permise par votre méthode');
    expect(messages.notAllowedLines('A-2', 'En cours', 'Terminée', ['À faire', 'Bloquée'])).toEqual([
      'A-2 ne peut pas passer de « En cours » à « Terminée » : votre méthode ne prévoit pas ce passage.',
      'Étapes proposées depuis « En cours » : « À faire », « Bloquée ».',
    ]);
    expect(messages.notAllowedLines('A-2', 'En cours', 'Terminée', [])).toEqual([
      'A-2 ne peut pas passer de « En cours » à « Terminée » : votre méthode ne prévoit pas ce passage.',
      'Votre méthode ne propose aucune autre étape depuis « En cours ».',
    ]);
  });
  it('dérogation : mêmes mots que la fiche', () => {
    expect(messages.DEROGATE_BUTTON).toBe('Déroger…');
    expect(messages.derogationHint()).toBe('Vous pouvez passer outre en le justifiant : bouton « Déroger… » sur la carte.');
    expect(messages.derogationTitle('Terminée')).toBe('Justification de la dérogation (« Terminée »)');
    expect(messages.DEROGATION_TRACE_NOTE).toBe('La dérogation et les conditions non remplies seront tracées dans l’historique.');
  });
  it('ajout rapide : phrases d’échec', () => {
    expect(messages.addedInFirstColumn('A-4', 'À faire', 'En cours')).toBe('A-4 a été ajoutée dans « À faire » : votre méthode ne permet pas de la placer directement dans « En cours ».');
    expect(messages.titleTooLong(500)).toBe('Le titre est trop long (500 signes au plus).');
    expect(messages.needsFullSheet('Décision')).toBe('Une carte « Décision » demande d’autres informations : complétez la fiche.');
  });
});

describe('fenêtre de commentaire et de justification', () => {
  const html = (kind: 'comment' | 'derogation') =>
    renderToStaticMarkup(createElement(KanbanReason, { kind, cardRef: 'A-2', stepLabel: 'Abandonner', target: 'Abandonnée', onCancel: () => undefined, onConfirm: () => undefined }));
  it('commentaire obligatoire : champ, « Annuler », « Confirmer » désactivé tant que vide', () => {
    const h = html('comment');
    expect(h).toContain('role="dialog"');
    expect(h).toContain('A-2 — Abandonner');
    expect(h).toContain('Commentaire obligatoire');
    expect(h).toContain('>Annuler</button>');
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Confirmer<\/button>/);
    expect(h).not.toMatch(INTERNAL);
  });
  it('dérogation : mêmes mots que la fiche, note sur la trace, « Confirmer » désactivé tant que vide', () => {
    const h = html('derogation');
    expect(h).toContain('Justification de la dérogation (« Abandonnée »)');
    expect(h).toContain('La dérogation et les conditions non remplies seront tracées dans l’historique.');
    expect(h).toContain('>Annuler</button>');
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Confirmer<\/button>/);
    expect(h).not.toMatch(INTERNAL);
  });
});
