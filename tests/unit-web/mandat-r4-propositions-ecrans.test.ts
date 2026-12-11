/**
 * Mandat D-288, tranche r4-propositions, relance 1 de la coordination — écrans : une proposition d'assistant « à confirmer » demande
 * le second geste « Je confirme : accepter » dans l'onglet « Assistants » comme dans la revue de la réunion ; la date retenue d'une
 * date remplacée est montrée ; la revue de la réunion montre les alertes de doublon (même règle du noyau que l'onglet « Assistants »).
 * Rendu statique ; les clics sont joués par l'e2e `mandat-r4-propositions`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, Proposal } from '../../src/core/contracts/entities';
import { ToastProvider } from '../../src/renderer/components/toast';
import { AssistantCard } from '../../src/renderer/features/meetings/ReviewPanel';
import { ProposalCard, ValidationControls } from '../../src/renderer/features/providers/AssistantsTab';
import type { ProjectContext } from '../../src/renderer/features/types';

const type = { key: 'decision', label: 'Décision', titleLabel: 'Intitulé', traits: ['decision'], fields: [] };
const ctxOf = (items: Partial<Item>[]) =>
  ({
    project: { id: 'prj', status: 'active' },
    method: { definition: { objectTypes: [type], workflows: [] } },
    items: items as Item[],
    openItem: () => undefined,
  }) as unknown as ProjectContext;
const proposal = (id: string, title: string, header: string | null): Proposal =>
  ({
    id,
    kind: 'create',
    status: 'pending',
    targetTypeKey: 'decision',
    payload: { title, fields: {} },
    sourceKind: 'ai',
    sourceExcerpt: `${header ? `${header}\n` : ''}Assistant « Réunion — actions »`,
    createdAt: '2026-10-05T10:00:00Z',
    createdBy: 'Claire',
  }) as unknown as Proposal;
const existing = { id: 'i1', ref: 'D-1', typeKey: 'decision', title: 'Fournisseur retenu : Tabléo', state: null, deletedAt: null };
const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ToastProvider, null, el));

describe('second geste et date retenue', () => {
  const later = proposal('p1', 'Livrer jeudi', 'Point « Livraison » · Décision · à confirmer (date remplacée) · date retenue « jeudi »');

  it('onglet « Assistants » : badge « à confirmer » avec la date retenue ; le second geste dit « Je confirme : accepter »', () => {
    const card = html(createElement(ProposalCard, { p: later, ctx: ctxOf([]), pending: [later], onDone: () => undefined }));
    expect(card).toContain('À confirmer : date remplacée, date retenue « jeudi »');
    const controls = (toConfirm: string | null, confirming: boolean, alerts = 0) =>
      html(createElement(ValidationControls, { alerts, toConfirm, confirming, busy: false, onValidate: () => undefined, onConfirm: () => undefined, onCancel: () => undefined, onReject: () => undefined }));
    expect(controls('négation', true)).toContain('Je confirme : accepter');
    expect(controls('négation', true)).toContain('n’a pas été arrêté en séance (négation)');
    expect(controls('négation', true, 1)).toContain('1 alerte signalée');
    expect(controls(null, true, 1)).toContain('J’ai vérifié : accepter');
  });

  it('revue de la réunion : badge, date retenue et alerte de doublon', () => {
    const dup = proposal('p2', 'Fournisseur retenu : Tabléo', 'Point « Budget » · Décision');
    const ctx = ctxOf([existing]);
    const a = html(createElement(AssistantCard, { p: later, ctx, pending: [later, dup] }));
    expect(a).toContain('À confirmer : date remplacée, date retenue « jeudi »');
    const b = html(createElement(AssistantCard, { p: dup, ctx, pending: [later, dup] }));
    expect(b).toContain('Doublon possible de D-1');
    const c = html(createElement(AssistantCard, { p: proposal('p3', 'Réserver la salle', 'Point « Budget » · Décision'), ctx, pending: [] }));
    expect(c).not.toContain('Doublon possible');
    expect(c).not.toContain('À confirmer');
  });
});
