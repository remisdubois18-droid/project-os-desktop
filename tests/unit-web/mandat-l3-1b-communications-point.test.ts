/**
 * MANDAT-AUTONOMIE, tranche l3-1b (D-288 ; L3.8-a, Demande BAO-7-D6) — onglet « Communications » ouvert sur un point choisi.
 * Rendu statique (`react-dom/server`, sans DOM) : la liste (`useQuery`), le droit d'écrire (`useCanWrite`) et le point lu
 * (`useChosenPoint`) sont remplacés par des valeurs données ; `loadChosenPoint` (lecture du point) et le passage
 * le paramètre d'ouverture de l'onglet (`showTab('communications', { reportId })`) est gardé par lecture des sources.
 * - ouvert sur un point : la copie du projet du standard « rapport_comite » non archivée est sélectionnée, et le bandeau dit
 *   « Rapport du point du JJ/MM/AAAA » ; sans copie, « Modèle standard » est déjà réglé sur ce standard (« Ajouter ce standard ») ;
 * - point disparu ou illisible (panne, accès limité) : le bandeau le dit, aucune date, et `report.latest` n'est jamais appelé ;
 * - compte sans droit d'écrire : ni « Ajouter ce standard » ni proposition, une phrase le dit ;
 * - ouvert directement : comportement d'avant (aucun bandeau, aucune sélection, premier standard).
 * Le parcours réel (bouton « Préparer le rapport », point supprimé pendant la préparation) : `tests/e2e/mandat-l3-1b-communications.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pointCommunicationContext } from '../../src/core/reports';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const state: { records: unknown[]; canWrite: boolean | null; chosen: unknown; contextCalls: unknown[] } = { records: [], canWrite: true, chosen: null, contextCalls: [] };
const callIfAllowed = vi.fn();

vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: state.records, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/components/permissions', async (original) => ({
  ...(await original<typeof import('../../src/renderer/components/permissions')>()),
  callIfAllowed: (...args: unknown[]) => callIfAllowed(...args),
}));
vi.mock('../../src/renderer/components/send-by-mail/SendByMail', () => ({ SendByMail: () => null }));
vi.mock('../../src/renderer/components/send-by-mail/PhraseSettings', () => ({ MinutesPhraseSettings: () => null }));
vi.mock('../../src/renderer/features/communications/data', async (original) => ({
  ...(await original<typeof import('../../src/renderer/features/communications/data')>()),
  useCanWrite: () => state.canWrite,
  useChosenPoint: () => state.chosen,
  useCommunicationContext: (...args: unknown[]) => {
    state.contextCalls.push(args[3]);
    return {
      context: pointCommunicationContext({
        base: { projectName: 'Projet COPIL', projectCode: null, author: null, assignee: null, minutes: null, calendarOf: null },
        reportDate: '2026-11-19',
        frozen: null,
        snapshot: [],
        report: null,
      }),
      cockpit: { overdue: [] },
      published: [],
      meetingId: null,
      minutesLoading: false,
    };
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CommunicationsTab } = await import('../../src/renderer/features/communications/CommunicationsTab');
const { loadChosenPoint, reportStandardCopy } = await import('../../src/renderer/features/communications/data');

// Lecture des sources (le projet web n'a pas les types de Node : import par nom variable, comme `w5-1-gardes-navigation`).
const nodeFs = 'node:fs';
const { readFileSync } = (await import(nodeFs)) as { readFileSync(f: string, e: 'utf8'): string };
const nodeUrl = 'node:url';
const { fileURLToPath } = (await import(nodeUrl)) as { fileURLToPath(u: URL): string };

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const ctxOf = (opening?: { reportId: string }) => ({ project: { id: 'p', name: 'Projet COPIL', code: null }, method: { definition: { objectTypes: [], workflows: [], views: [] } }, showTab: () => undefined, ...(opening ? { opening } : {}) }) as never;
const tab = (opening?: { reportId: string }) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(CommunicationsTab, { ctx: ctxOf(opening) })));
const record = (over: Record<string, unknown>) => ({
  id: 'c',
  projectId: 'p',
  title: 'Texte',
  subject: '',
  body: 'Bonjour',
  standardKey: null,
  archived: false,
  createdAt: '2026-11-19T10:00:00.000Z',
  createdBy: 'Camille',
  updatedAt: '2026-11-19T10:00:00.000Z',
  updatedBy: 'Camille',
  rev: 1,
  ...over,
});
const found = (reportDate: string) => ({ reportId: 'r1', loading: false, found: true, point: { reportDate, context: null, frozen: null, snapshot: [] } });
const missing = { reportId: 'r1', loading: false, found: false, point: { reportDate: null, context: null, frozen: null, snapshot: [] } };
/** Titre du bouton de la liste marqué comme sélectionné, ou `null`. */
const current = (html: string) => /aria-current="true"[^>]*>([^<]*)/.exec(html)?.[1]?.trim() ?? null;
/** Valeur affichée du champ « Modèle standard » (option sélectionnée). */
const standardShown = (html: string) => /<option[^>]*selected=""[^>]*>([^<]*)<\/option>/.exec(html)?.[1] ?? null;

beforeEach(() => {
  state.records = [
    record({ id: 'a', title: 'Rapport d’avancement ou de comité', standardKey: 'rapport_comite', archived: true, updatedAt: '2026-12-01T10:00:00.000Z' }),
    record({ id: 'b', title: 'Relance des retards', standardKey: 'relance_retards' }),
    record({ id: 'c', title: 'Rapport du comité de novembre', standardKey: 'rapport_comite', body: 'Bonjour {{meteo}}' }),
  ];
  state.canWrite = true;
  state.chosen = null;
  state.contextCalls = [];
  callIfAllowed.mockReset();
});

describe('mandat-l3-1b — « Communications » ouvert sur le point choisi (L3.8-a)', () => {
  it('sélectionne la copie non archivée du standard « rapport_comite » et dit « Rapport du point du 19/11/2026 »', () => {
    state.chosen = found('2026-11-19');
    const html = tab({ reportId: 'r1' });
    expect(current(html)).toBe('Rapport du comité de novembre');
    expect(html).toContain('value="Rapport du comité de novembre"');
    expect(html).toContain('data-comm="point-choisi"');
    expect(plain(html)).toContain('Rapport du point du 19/11/2026');
    expect(html).not.toContain('data-comm="point-sans-texte"');
    // Le texte reçoit le point lu par l'onglet (une seule lecture, partagée avec le bandeau).
    expect(state.contextCalls.at(-1)).toBe(state.chosen);
  });

  it('aucune copie du standard : « Modèle standard » déjà réglé sur lui, « Ajouter ce standard » proposé, rien de sélectionné', () => {
    state.records = state.records.filter((r) => (r as { id: string }).id === 'b');
    state.chosen = found('2026-11-19');
    const html = tab({ reportId: 'r1' });
    expect(current(html)).toBeNull();
    expect(standardShown(html)).toBe('Rapport d’avancement ou de comité');
    expect(plain(html)).toContain('Ajouter ce standard');
    expect(plain(html)).toContain('Ajoutez le standard « Rapport d’avancement ou de comité »');
    expect(plain(html)).toContain('Rapport du point du 19/11/2026');
  });

  it('seule copie archivée : elle n’est pas reprise ; le standard est proposé', () => {
    state.records = state.records.filter((r) => (r as { id: string }).id !== 'c');
    state.chosen = found('2026-11-19');
    const html = tab({ reportId: 'r1' });
    expect(current(html)).toBeNull();
    expect(standardShown(html)).toBe('Rapport d’avancement ou de comité');
  });

  it('point en cours de lecture : bandeau d’attente, aucune date', () => {
    state.chosen = { ...missing, loading: true };
    const html = tab({ reportId: 'r1' });
    expect(plain(html)).toContain('lecture du point');
    expect(plain(html)).not.toMatch(/Rapport du point du \d/);
  });
});

describe('mandat-l3-1b — panne et accès limité', () => {
  it('point disparu ou illisible : le bandeau le dit, sans date ni dernier point', () => {
    state.chosen = missing;
    const html = tab({ reportId: 'r1' });
    expect(html).toContain('data-point="introuvable"');
    expect(plain(html)).toContain('point introuvable ou illisible');
    expect(plain(html)).toContain('le dernier point n’est pas repris à sa place');
    expect(plain(html)).not.toMatch(/Rapport du point du \d/);
  });

  it('compte sans droit d’écrire et sans copie : ni « Ajouter ce standard » ni proposition, une phrase le dit', () => {
    state.records = [];
    state.canWrite = false;
    state.chosen = found('2026-11-19');
    const html = tab({ reportId: 'r1' });
    expect(plain(html)).not.toContain('Ajouter ce standard');
    expect(plain(html)).toContain('l’ajouter demande le droit de modification du projet');
  });

  it('lecture du point : refusée sans trace, en échec, d’un autre projet → introuvable ; jamais `report.latest`', async () => {
    callIfAllowed.mockResolvedValueOnce(null);
    expect(await loadChosenPoint('p', 'r1')).toMatchObject({ reportId: 'r1', found: false, point: { reportDate: null, context: null, frozen: null } });
    callIfAllowed.mockRejectedValueOnce(new Error('Point introuvable.'));
    expect((await loadChosenPoint('p', 'r1')).found).toBe(false);
    callIfAllowed.mockResolvedValueOnce({ id: 'r1', projectId: 'autre', reportDate: '2026-11-19', snapshot: [] });
    expect((await loadChosenPoint('p', 'r1')).found).toBe(false);
    callIfAllowed.mockResolvedValueOnce({ id: 'r1', projectId: 'p', reportDate: '2026-11-19', snapshot: [], context: { weather: 'watch' } });
    expect(await loadChosenPoint('p', 'r1')).toMatchObject({ found: true, point: { reportDate: '2026-11-19', context: { weather: 'watch' }, frozen: null } });
    expect(callIfAllowed.mock.calls.map((c) => c[0])).toEqual(['report.get', 'report.get', 'report.get', 'report.get']);
    expect(callIfAllowed.mock.calls.every((c) => c[2] === 'p')).toBe(true);
  });
});

describe('mandat-l3-1b — ouvert directement : comportement d’avant', () => {
  it('aucun bandeau, aucune sélection, premier standard proposé, aucun point transmis au texte', () => {
    const html = tab();
    expect(html).not.toContain('data-comm="point-choisi"');
    expect(current(html)).toBeNull();
    expect(standardShown(html)).not.toBe('Rapport d’avancement ou de comité');
    expect(plain(html)).toContain('Choisissez une communication');
  });
});

describe('mandat-l3-1b — paramètre d’ouverture de l’onglet (passage de la coordination à l’intégration)', () => {
  it('« Préparer le rapport » passe le point à `showTab`, sans aucun état de module (aucun délai où une ouverture directe le reprendrait)', () => {
    const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../src/renderer/features/${rel}`, import.meta.url)), 'utf8');
    expect(read('reports/ReportsTab.tsx')).toContain("ctx.showTab('communications', { reportId: r.id })");
    const types = read('types.ts');
    expect(types).not.toMatch(/export function (prepareReportOf|takePreparedOpening)\b/);
    expect(types).not.toMatch(/^let /m);
    expect(read('projects/ProjectPage.tsx')).not.toContain('takePreparedOpening');
  });

  it('copie du standard : la plus récente non archivée (ordre de la liste), sinon aucune', () => {
    expect(reportStandardCopy(state.records as never[])).toMatchObject({ id: 'c' });
    expect(reportStandardCopy([])).toBeNull();
  });
});
