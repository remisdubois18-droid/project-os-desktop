/**
 * « Services d'IA » et formule proposée : états dits pour la personne (aucune mention de développeur), détails techniques sans numéro
 * interne, formule écrite avec les noms des champs, renvoi vers « Modifier l'accord ». Rendu statique ; les lectures sont simulées avec les
 * vrais catalogues.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderCatalogEntry, ProviderConfig } from '../../src/core/contracts/api/providers';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { CONNECTOR_CATALOG, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { PROVIDER_CATALOG } from '../../src/core/providers/catalog';
import { isActivatable, notActivatableReason, PROVIDER_STATUS_LABELS } from '../../src/core/providers/status';
import { decodeEntities, withoutTags } from '../helpers/texte-html';

const screen = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (method: string) => Object.assign(Promise.resolve(screen.data[method]), { method }),
  onAppEvent: () => () => undefined,
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fetcher: () => unknown) => ({ data: screen.data[(fetcher() as { method?: string } | null)?.method ?? ''], error: null, loading: false, failed: false, status: 'ready', reload: () => undefined }),
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ProvidersPage } = await import('../../src/renderer/features/providers/ProvidersPage');
const { FormulaByAssistant, FormulaProposalView } = await import('../../src/renderer/features/providers/FormulaByAssistant');
const { REACTIVATE_HINT } = await import('../../src/renderer/features/meetings/MinutesAiSummary');

const html = (e: ReactElement) => decodeEntities(renderToStaticMarkup(createElement(ToastProvider, null, e)));
const text = (markup: string) => withoutTags(markup).replace(/\s+/g, ' ');
const entries = PROVIDER_CATALOG.map(
  (d) => ({ ...d, verification: null, statusLabel: PROVIDER_STATUS_LABELS[d.status], activatable: isActivatable(d.status), notActivatableReason: notActivatableReason(d.label, d.status) }) as unknown as ProviderCatalogEntry,
);
const config = (over: Partial<ProviderConfig>) =>
  ({
    id: 'c1', rev: 1, label: 'Connexion', providerId: 'openai', providerLabel: 'OpenAI', capability: 'assistant', status: 'simulated', statusLabel: PROVIDER_STATUS_LABELS.simulated, destination: 'service.exemple.org', sendsOutside: true, model: 'm', hasKey: true, enabled: true,
    lastTest: null, activationBlockers: [], options: {}, embedded: false, consent: { by: 'Alix', at: '2026-10-27T10:00:00Z', destination: 'd', dataSent: [], assistants: ['administration'], kinds: [] }, ...over,
  }) as unknown as ProviderConfig;

beforeEach(() => {
  screen.data = {
    'providers.catalog': { providers: entries, assistants: [], askAssistants: [] },
    'providers.list': [],
    'connectors.catalog': CONNECTOR_CATALOG.map((d) => ({ ...d, statusLabel: connectorStatusLabel(d), activatable: false })),
  };
});
const page = () => html(createElement(ProvidersPage));
const badge = (markup: string, id: string) => text(new RegExp(`data-provider="${id}".*?<span class="badge[^>]*>(.*?)</span>`, 's').exec(markup)![1]!);

describe('états des services d’IA', () => {
  it('disent à la personne ce qu’il lui reste à faire, jamais comment le produit a été testé', () => {
    const markup = page();
    expect(badge(markup, 'openai')).toBe('À essayer avec votre compte');
    // Une IA de ce poste n'a pas de compte.
    for (const local of PROVIDER_CATALOG.filter((p) => p.runsLocally)) expect(badge(markup, local.id), local.id).toBe('À essayer sur ce poste');
    expect(markup).not.toMatch(/serveur simulé|tests? automatisé/i);
  });

  it('connexions : le même état, selon que la connexion sort du poste ou non', () => {
    const row = (c: ProviderConfig) => {
      screen.data['providers.list'] = [c];
      return text(/<tr data-provider-config="Connexion">.*?<\/tr>/s.exec(page())![0]);
    };
    expect(row(config({}))).toContain('À essayer avec votre compte');
    expect(row(config({ providerId: 'ollama', providerLabel: 'Ollama', sendsOutside: false }))).toContain('À essayer sur ce poste');
    expect(row(config({ status: 'verified', statusLabel: 'vérifié sur un compte réel le 27/10/2026' }))).toContain('Vérifié sur un compte réel le 27/10/2026');
  });

  it('service pas encore disponible : la raison ne parle pas de tests automatisés', () => {
    const reason = notActivatableReason('Exemple', 'designed')!;
    expect(reason).toContain('ne peut pas être activé');
    expect(reason).not.toMatch(/automatisé/);
  });

  it('détails techniques : ni colonne « Références », ni numéro interne', () => {
    const markup = page();
    const details = [...markup.matchAll(/<details[^>]*data-technical-details.*?<\/details>/gs)].map((m) => m[0]);
    expect(details.length).toBeGreaterThan(0);
    for (const d of details) {
      expect(text(d)).not.toMatch(/Références/);
      expect(text(d)).not.toMatch(/\b[A-Z]{1,3}\d?-\d+\b/);
      expect(text(d)).toMatch(/Compatibilité/);
    }
  });
});

describe('formule proposée', () => {
  const fields = [{ key: 'prevu', label: 'Montant prévu', type: 'number' }, { key: 'engage', label: 'Montant engagé', type: 'number' }, { key: 'reste', label: 'Reste', type: 'number' }] as FieldDef[];
  it('la formule se lit avec les noms des champs', () => {
    const markup = html(createElement(FormulaProposalView, { proposal: { expression: { op: 'sub', args: [{ field: 'prevu' }, { field: 'engage' }] }, next: {} as MethodDefinition, issues: [], samples: [] }, fields, onApply: () => undefined }));
    expect(text(markup)).toContain('Montant prévu − Montant engagé');
    expect(markup).not.toMatch(/"op"|"field"|prevu/);
  });
  it('« Type d’élément », comme partout ailleurs', () => {
    screen.data['providers.list'] = [config({})];
    const draft = { key: 'm', objectTypes: [{ key: 'ligne', label: 'Ligne', fields }] } as unknown as MethodDefinition;
    const markup = text(html(createElement(FormulaByAssistant, { draft, apply: () => undefined } as unknown as Parameters<typeof FormulaByAssistant>[0])));
    expect(markup).toContain('Type d’élément');
    expect(markup).not.toContain('Type d’objet');
  });
});

describe('résumé de réunion : connexion déjà activée', () => {
  it('renvoie à « Modifier l’accord », sans faire désactiver la connexion', () => {
    expect(REACTIVATE_HINT).toContain('« Modifier l’accord »');
    expect(REACTIVATE_HINT).toContain('« Réunion — résumé »');
    expect(REACTIVATE_HINT).not.toMatch(/désactivez/);
  });
});
