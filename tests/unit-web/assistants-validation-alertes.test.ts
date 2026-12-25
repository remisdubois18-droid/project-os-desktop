/**
 * UC-34 (passe complète du 2026-10-27) : une proposition d'assistant s'affiche avec les alertes de doublon et de
 * contradiction que le noyau calcule déjà, et se valide par « J'ai vérifié : accepter » quand une alerte existe ; sans
 * alerte, « Accepter » reste un seul clic (mêmes mots partout pour décider : « Accepter », « Rejeter »).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, Proposal } from '../../src/core/contracts/entities';
import type { ProjectContext } from '../../src/renderer/features/types';
import { ProposalCard, ValidationControls, assistantProposalAlerts } from '../../src/renderer/features/providers/AssistantsTab';

const type = { key: 'action', label: 'Action', titleLabel: 'Intitulé', traits: ['action'], fields: [] };
const ctxOf = (items: Partial<Item>[]) =>
  ({
    project: { id: 'prj', status: 'active' },
    method: { definition: { objectTypes: [type], workflows: [] } },
    items: items as Item[],
    openItem: () => undefined,
  }) as unknown as ProjectContext;
const proposal = (id: string, title: string): Proposal =>
  ({ id, kind: 'create', status: 'pending', targetTypeKey: 'action', payload: { title, fields: {} }, sourceKind: 'ai', sourceExcerpt: null }) as unknown as Proposal;
const existing = { id: 'i1', ref: 'A-1', typeKey: 'action', title: 'Envoyer le compte rendu aux participants', state: null, deletedAt: null };

describe('assistants : alertes avant validation (UC-34)', () => {
  it('doublon d’un objet ouvert : alerte calculée et affichée sur la carte', () => {
    const p = proposal('p1', 'Envoyer le compte rendu aux participants');
    const ctx = ctxOf([existing]);
    expect(assistantProposalAlerts(p, ctx, [p]).map((a) => a.kind)).toEqual(['duplicate_item']);
    const html = renderToStaticMarkup(createElement(ProposalCard, { p, ctx, pending: [p], onDone: () => undefined }));
    expect(html).toContain('À vérifier avant de valider');
    expect(html).toContain('Doublon possible de A-1');
    expect(html).toContain('>Accepter<');
  });

  it('doublon d’une autre proposition en attente : alerte aussi', () => {
    const a = proposal('p1', 'Relancer le fournisseur de serveurs');
    const b = proposal('p2', 'Relancer le fournisseur de serveurs');
    expect(assistantProposalAlerts(a, ctxOf([]), [a, b]).map((x) => x.kind)).toEqual(['duplicate_proposal']);
  });

  it('sans doublon : aucune alerte, un seul clic', () => {
    const p = proposal('p1', 'Réserver la salle du comité');
    const ctx = ctxOf([existing]);
    expect(assistantProposalAlerts(p, ctx, [p])).toEqual([]);
    const html = renderToStaticMarkup(createElement(ProposalCard, { p, ctx, pending: [p], onDone: () => undefined }));
    expect(html).not.toContain('À vérifier avant de valider');
    expect(html).not.toContain('J’ai vérifié');
  });

  it('avec alerte, le clic sur « Accepter » demande « J’ai vérifié : accepter » ; sans, il valide', () => {
    const view = (alerts: number, confirming: boolean) =>
      renderToStaticMarkup(createElement(ValidationControls, { alerts, confirming, busy: false, onValidate: () => undefined, onConfirm: () => undefined, onCancel: () => undefined, onReject: () => undefined }));
    expect(view(1, false)).toContain('>Accepter<');
    expect(view(1, false)).not.toContain('J’ai vérifié');
    const confirm = view(2, true);
    expect(confirm).toContain('J’ai vérifié : accepter');
    expect(confirm).toContain('2 alertes signalées');
    expect(confirm).not.toContain('>Accepter<');
  });
});
