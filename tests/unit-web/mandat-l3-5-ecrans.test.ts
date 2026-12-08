/**
 * MANDAT-AUTONOMIE, tranche l3-5 (D-291 Q26) — écrans : le tableau de bord (`CockpitView.tsx`, encart « Avancement ») et l'onglet
 * « Communications » (`useCommunicationContext`) ne comptent pas une édition diffusée hors de la méthode.
 *
 * - Lecture réussie de `report.list` : « Documents » inchangé, phrase « 1 édition diffusée d'un point n'est pas comptée… ».
 * - Lecture en échec : rien n'est retiré, et l'encart le dit (choix de la session, à confirmer).
 * - Encart « Avancement » masqué par la personne : ni `report.list` ni `timesheets.summary` ne sont lus.
 * - « Communications » : la variable « avancement » ne compte pas l'édition.
 *
 * Rendu statique (`react-dom/server`), `useQuery` remplacé par un double fidèle (premier rendu : lectures recueillies ; issue réelle
 * attendue ; second rendu), comme `mandat-l3-3-temps-panne`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const Q = vi.hoisted(() => ({
  fetchers: [] as (() => Promise<unknown>)[],
  settled: null as null | { data: unknown; error: unknown }[],
  next: 0,
  called: [] as string[],
  hidden: [] as string[],
  answers: {} as Record<string, () => Promise<unknown>>,
}));

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => Promise<unknown>) => {
    const i = Q.next++;
    const reload = () => undefined;
    if (Q.settled) return { data: Q.settled[i]?.data, error: Q.settled[i]?.error ?? null, loading: false, reload };
    Q.fetchers.push(fetcher);
    return { data: undefined, error: null, loading: true, reload };
  },
}));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({
  usePrefs: () => ({
    canSave: true,
    cannotSaveReason: null,
    dashboard: () => (Q.hidden.length > 0 ? { order: [], hidden: Q.hidden, known: [], seenMethodVersion: '1.0.0' } : null),
    save: async () => undefined,
    reset: async () => undefined,
  }),
}));
vi.mock('../../src/renderer/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  call: (m: string) => {
    Q.called.push(m);
    return Promise.resolve(m === 'profile.get' ? { name: 'Claire' } : null);
  },
}));
vi.mock('../../src/renderer/components/permissions', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  permissionFor: async () => 'no',
  decisionFor: async () => ({ permission: 'no', account: null }),
  callIfAllowed: (m: string) => {
    Q.called.push(m);
    return (Q.answers[m] ?? (() => Promise.resolve(null)))();
  },
  isAllowed: async () => false,
}));
vi.mock('../../src/renderer/features/registry', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/features/registry')>();
  return { ...real, cockpitCards: () => [], projectTabs: () => [] };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { useCommunicationContext } = await import('../../src/renderer/features/communications/data');
const { withRecommendedDocuments } = await import('../../src/core/documents/recommended');
const { withRecommendedFinance } = await import('../../src/core/finance');
const { simpleMethod_1_3_0 } = await import('../../src/core/methods/builtin');
const { EDITIONS_UNREAD_TEXT } = await import('../../src/core/reports/edition-progress');
const { ApiError } = await import('../../src/renderer/api/client');

/** Méthode qui suit la charge (le tableau « Temps » serait lu) et range des documents. */
const def: MethodDefinition = { ...withRecommendedFinance(withRecommendedDocuments(simpleMethod_1_3_0)), key: 'test.l3-5-ecran', version: '1.0.0' };

const item = (id: string, typeKey: string, state: string): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title: id, state, fields: {}, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;
/** Plan validé, cahier en rédaction, édition diffusée du point de janvier (nouveau document, en rédaction). */
const items = [item('plan', 'document', 'valide'), item('cahier', 'document', 'en_redaction'), item('ed', 'document', 'en_redaction')];

const ctx: { items: Item[] } = {
  project: { id: 'p', name: 'Projet', code: null, status: 'active', methodKey: def.key, methodVersion: def.version, currentPhase: null },
  method: { key: def.key, version: def.version, name: def.name, definition: def },
  items,
  moduleData: {},
  openItem: () => undefined,
  showView: () => undefined,
  showTab: () => undefined,
  createItem: () => undefined,
} as never;
/** Indicateurs du jour sous l'encart : « Éléments terminés (en nombre) » (`[data-measure="termines"]`). */
const termines = (page: string) => /data-measure="termines"[^>]*>([\s\S]*?)<\/dd>/.exec(page)?.[1]?.replace(/<[^>]+>/g, '') ?? '';

function Probe() {
  const { context } = useCommunicationContext(ctx as never, { risks: false, minutes: false }, { assignee: null, meetingId: null });
  return createElement('output', null, JSON.stringify(context.avancement));
}

function html(what: 'cockpit' | 'communications'): string {
  Q.next = 0;
  return renderToStaticMarkup(createElement(ToastProvider, null, what === 'cockpit' ? createElement(CockpitView, { ctx: ctx as never }) : createElement(Probe)));
}

async function settledHtml(what: 'cockpit' | 'communications'): Promise<string> {
  Q.fetchers = [];
  Q.settled = null;
  html(what);
  Q.settled = await Promise.all(Q.fetchers.map((f) => f().then((data) => ({ data, error: null }), (error: unknown) => ({ data: undefined, error }))));
  return html(what).replace(/&#x27;|&#39;/g, "'");
}

const documentsLine = (page: string) => /<strong>Documents<\/strong><span class="small muted">([^<]*)<\/span>/.exec(page)?.[1] ?? '';
const unescape = (s: string) => s.replace(/&quot;/g, '"');

beforeEach(() => {
  Q.called = [];
  Q.hidden = [];
  ctx.items = items;
  Q.answers = { 'report.list': () => Promise.resolve([{ id: 'r1', editionDocumentIds: ['ed'] }]) };
});

describe('mandat-l3-5 — tableau de bord : édition diffusée hors de l’avancement', () => {
  it('lecture réussie : « Documents » 1 terminé sur 2 (et non sur 3) ; la phrase est dite', async () => {
    const page = await settledHtml('cockpit');
    expect(Q.called).toContain('report.list');
    expect(Q.called).toContain('timesheets.summary');
    expect(documentsLine(page)).toBe('1 terminé sur 2');
    // Relance 1 : indicateurs du jour à l'écran (`computeProgressMeasures` avec la même exclusion).
    expect(termines(page)).toContain('Documents : 1 sur 2 (50 %)');
    expect(page).toContain('data-testid="avancement-editions"');
    expect(page).toContain('1 édition diffusée d’un point n’est pas comptée : ce n’est pas un document prévu par la méthode.');
    expect(page).not.toContain(EDITIONS_UNREAD_TEXT);
  });

  it('relance 1 (B1) : édition dont le document a été supprimé — aucune phrase, comptes inchangés', async () => {
    ctx.items = [items[0]!, items[1]!, { ...items[2]!, deletedAt: '2027-01-20T10:00:00Z' } as Item];
    const page = await settledHtml('cockpit');
    expect(Q.called).toContain('report.list');
    expect(page).not.toContain('avancement-editions');
    expect(documentsLine(page)).toBe('1 terminé sur 2');
    expect(termines(page)).toContain('Documents : 1 sur 2 (50 %)');
  });

  it('aucun point diffusé : aucune phrase, comptes d’avant', async () => {
    Q.answers['report.list'] = () => Promise.resolve([{ id: 'r1' }]);
    const page = await settledHtml('cockpit');
    expect(documentsLine(page)).toBe('1 terminé sur 3');
    expect(termines(page)).toContain('Documents : 1 sur 3 (33 %)');
    expect(page).not.toContain('avancement-editions');
  });

  it('panne : `report.list` en échec — rien n’est retiré, et l’encart le dit', async () => {
    Q.answers['report.list'] = () => Promise.reject(new ApiError('INTERNAL', 'Panne simulée.'));
    const page = await settledHtml('cockpit');
    expect(documentsLine(page)).toBe('1 terminé sur 3');
    expect(page).toContain(EDITIONS_UNREAD_TEXT);
  });

  it('encart « Avancement » masqué par la personne : ni `report.list` ni `timesheets.summary` ne sont lus', async () => {
    Q.hidden = ['builtin:avancement'];
    const page = await settledHtml('cockpit');
    expect(page).not.toContain('data-testid="avancement"');
    expect(Q.called).not.toContain('report.list');
    expect(Q.called).not.toContain('timesheets.summary');
  });
});

describe('mandat-l3-5 — « Communications » : l’avancement du jour ne compte pas l’édition', () => {
  it('variable « avancement » : 1 terminé sur 2 ; lecture en échec : sur 3', async () => {
    expect(unescape(await settledHtml('communications'))).toContain('50 % (1 élément terminé sur 2)');
    expect(Q.called).toContain('report.list');
    Q.answers['report.list'] = () => Promise.reject(new ApiError('INTERNAL', 'Panne simulée.'));
    expect(unescape(await settledHtml('communications'))).toContain('33 % (1 élément terminé sur 3)');
  });
});
