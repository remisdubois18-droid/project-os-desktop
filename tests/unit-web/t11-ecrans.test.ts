/**
 * T11a — écrans des boutons, rendu statique : aperçu « Appliquer / Ne rien faire », éditeur (gestes choisis dans un menu, aucun texte qui s'exécute),
 * message de résultat annoncé (`role="status"`), entrée de menu « Automatisations… » (une entrée de plus, placée après les modèles de carte),
 * concentrateur d'événements (seul un geste de la personne est remis). Le comportement (clics, clavier, focus, annulation) est prouvé par
 * `tests/e2e/t11-boutons.spec.ts`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { boardMenuEntries, type BoardMenuState } from '../../src/core/domain/board-menu';
import type { ButtonSpec, Plan } from '../../src/core/domain/automation-steps';
import { PlanView, PreviewDialog, RunMessage } from '../../src/renderer/features/projects/views/AutomationsDialog';
import { ButtonEditorDialog } from '../../src/renderer/features/projects/views/ButtonEditorDialog';
import { cardEventSubscribers, publishCardEvent, subscribeCardEvents } from '../../src/renderer/features/projects/views/automation-events';
import * as M from '../../src/renderer/features/projects/views/automation-messages';
import { BOARD_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';
import type { PreviewState } from '../../src/renderer/features/projects/views/use-automations';

const P = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const I = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const plan = (over: Partial<Plan> = {}): Plan => ({ willDo: [{ cardId: I, ref: 'C-4', title: 'Rapport', lines: ['passe de « À faire » à « En cours »'], skippedSteps: [] }], notTouched: [{ cardId: P, ref: 'C-5', title: 'Autre', why: 'la carte est archivée' }], overflow: 0, blocked: null, archives: false, creates: 0, ...over });
const button = { id: P, viewKey: 'kanban', scope: 'board' as const, title: 'Clôturer la semaine', spec: null, paused: false, archivedAt: null };
const spec: ButtonSpec = { target: { kind: 'column', column: P, doneOnly: false }, steps: [{ kind: 'archive' }, { kind: 'comment', text: 'Fait' }] };
const preview = (over: Partial<PreviewState> = {}): PreviewState => ({ button, spec, pressedId: null, plan: plan({ archives: true }), ask: true, ...over });

describe('aperçu', () => {
  it('dit ce qui change, ce qui n’est pas touché et pourquoi ; « Appliquer » et « Ne rien faire » ; archivage et commentaire dits', () => {
    const out = renderToStaticMarkup(createElement(PreviewDialog, { state: preview(), busy: false, onApply: () => undefined, onClose: () => undefined }));
    expect(out).toContain('Avant d’appuyer : Clôturer la semaine');
    expect(out).toContain('1 carte sera modifiée');
    expect(out).toContain('passe de « À faire » à « En cours »');
    expect(out).toContain('1 carte ne sera pas touchée');
    expect(out).toContain('la carte est archivée');
    expect(out).toContain('>Appliquer<');
    expect(out).toContain('>Ne rien faire<');
    expect(out).toContain(M.PREVIEW_ARCHIVE_NOTE);
    expect(out).toContain(M.PREVIEW_COMMENT_NOTE);
  });
  it('plafond : les cartes en trop sont dites ; bouton grisé : la phrase remplace l’aperçu et « Appliquer » est désactivé', () => {
    expect(renderToStaticMarkup(createElement(PlanView, { plan: plan({ overflow: 7 }) }))).toContain('20 cartes au plus sont touchées d’un seul appui : 7 cartes restent pour un second appui.');
    const out = renderToStaticMarkup(createElement(PreviewDialog, { state: preview({ plan: plan({ blocked: 'Ce bouton fait aussi : archiver des cartes — que votre compte ne peut pas faire.', willDo: [] }) }), busy: false, onApply: () => undefined, onClose: () => undefined }));
    expect(out).toContain('role="alert"');
    expect(out).toContain('Ce bouton fait aussi : archiver des cartes');
    expect(out).toMatch(/<button[^>]*disabled[^>]*data-testid="automation-preview-apply"|data-testid="automation-preview-apply"[^>]*disabled/);
  });
  it('un titre de carte est rendu comme du texte, jamais interprété', () => {
    const out = renderToStaticMarkup(createElement(PlanView, { plan: plan({ willDo: [{ cardId: I, ref: 'C-4', title: '<img src=x onerror=alert(1)>', lines: ['est cochée « Terminé »'], skippedSteps: [] }] }) }));
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
});

describe('éditeur de bouton', () => {
  const props = { scope: 'board' as const, columns: [{ id: P, label: 'À faire', archived: false }], templates: [], labelNames: ['Urgent'], onSave: async () => null, onClose: () => undefined };
  it('gestes choisis dans un menu : aucun champ de code, d’expression ou de formule', () => {
    const out = renderToStaticMarkup(createElement(ButtonEditorDialog, props));
    expect(out).toContain('Nouveau bouton');
    expect(out).toContain(M.EDITOR_HELP);
    for (const name of Object.values(M.STEP_NAMES)) expect(out).toContain(name);
    expect(out).not.toMatch(/script|formule|expression|code libre/i);
    expect(out).not.toContain('Changer l’étape');
  });
  it('un bouton existant est repris avec ses gestes', () => {
    const out = renderToStaticMarkup(createElement(ButtonEditorDialog, { ...props, initial: { id: P, title: 'Clôturer', spec: { target: { kind: 'column', column: P, doneOnly: true }, steps: [{ kind: 'due', days: 14 }] } } }));
    expect(out).toContain('Modifier le bouton');
    expect(out).toContain('value="Clôturer"');
    expect(out).toContain('value="14"');
  });
});

describe('message de résultat', () => {
  const ref = { current: null };
  it('annoncé (role=status), focalisable, « Annuler » seulement quand l’exécution s’annule', () => {
    const empty = renderToStaticMarkup(createElement(RunMessage, { note: null, onUndo: () => undefined, onClose: () => undefined, messageRef: ref, busy: false }));
    expect(empty).toContain('role="status"');
    expect(empty).toContain('tabindex="-1"');
    expect(empty).not.toContain('>Annuler<');
    const run = { id: P, sourceKind: 'button' as const, sourceId: P, buttonTitle: 'B', cardId: null, occurrenceOn: P, status: 'done' as const, effects: { cards: [] }, startedAt: 'x', startedBy: 'A', startedStation: 's', mine: true, finishedAt: null, undoneAt: null, undoneBy: null };
    const out = renderToStaticMarkup(createElement(RunMessage, { note: { text: 'B : 3 cartes modifiées.', undo: { run, button: 'B' } }, onUndo: () => undefined, onClose: () => undefined, messageRef: ref, busy: false }));
    expect(out).toContain('B : 3 cartes modifiées.');
    expect(out).toContain('>Annuler<');
  });
});

describe('entrée de menu « Automatisations… »', () => {
  const base: BoardMenuState = { status: 'active', canColumns: true, copy: false, canLabels: true, canClose: true, canReopen: false };
  it('une entrée de plus, après les modèles de carte, avant les éléments archivés', () => {
    const keys = boardMenuEntries({ ...base, canTemplates: true, canArchive: true, canAutomations: true });
    expect(keys.indexOf('automations')).toBe(keys.indexOf('templates') + 1);
    expect(keys.indexOf('automations')).toBeLessThan(keys.indexOf('archive'));
    expect(BOARD_ENTRY.automations).toBe('Automatisations…');
  });
  it('absente sans le droit de lire les boutons, ou sur une copie reçue ; présente en lecture seule (projet clos)', () => {
    expect(boardMenuEntries({ ...base }).includes('automations')).toBe(false);
    expect(boardMenuEntries({ ...base, copy: true, canAutomations: true }).includes('automations')).toBe(false);
    expect(boardMenuEntries({ ...base, status: 'closed', canAutomations: true }).includes('automations')).toBe(true);
  });
  it('les menus existants ne changent pas sans le nouveau droit', () => {
    expect(boardMenuEntries({ ...base, canTemplates: true })).toEqual(['columns', 'labels', 'templates', 'history', 'close']);
  });
});

describe('concentrateur d’événements (écran)', () => {
  const unsub: (() => void)[] = [];
  afterEach(() => unsub.splice(0).forEach((u) => u()));
  it('un geste de la personne est remis ; celui d’un bouton ou d’une répétition ne l’est jamais ; une forme hostile est refusée', () => {
    const seen: string[] = [];
    unsub.push(subscribeCardEvents((e) => seen.push(`${e.kind}:${e.origin}`)));
    expect(publishCardEvent({ kind: 'card.done', origin: 'person', projectId: P, itemId: I })).toBe(true);
    for (const origin of ['button', 'due-repeat', 'card-repeat']) expect(publishCardEvent({ kind: 'card.done', origin, projectId: P, itemId: I })).toBe(true);
    expect(publishCardEvent({ kind: 'card.done', origin: 'person', projectId: '../x', itemId: I })).toBe(false);
    expect(publishCardEvent(null)).toBe(false);
    expect(seen).toEqual(['card.done:person']);
  });
  it('un abonné qui lève ne bloque pas les autres ; se désabonner retire l’abonné', () => {
    const before = cardEventSubscribers();
    const seen: string[] = [];
    unsub.push(subscribeCardEvents(() => { throw new Error('défaillant'); }));
    const off = subscribeCardEvents((e) => seen.push(e.kind));
    publishCardEvent({ kind: 'card.done', origin: 'person', projectId: P, itemId: I });
    expect(seen).toEqual(['card.done']);
    off();
    expect(cardEventSubscribers()).toBe(before + 1);
  });
});
