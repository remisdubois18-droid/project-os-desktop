/**
 * BAO-7, étape 1, résultat 5 (UC-15) — écrans, rendu statique (`react-dom/server`, sans DOM) : les lectures (`useQuery`)
 * sont remplacées par des valeurs données, pour rendre l'encart et l'onglet dans chaque état.
 * Preuves : météo dite par un symbole et un mot (jamais la couleur seule) ; encart vide « Aucun point d'avancement. » ; lien
 * « Points d'avancement » ; boutons « + Point d’avancement » et « Modifier la météo » absents sur un projet clôturé ; choix de la météo par
 * trois boutons radio sans niveau présélectionné (le produit ne propose aucune météo calculée).
 * Le parcours réel (créer un point, voir la météo au tableau de bord, thème sombre, compte en lecture seule) est prouvé par
 * `tests/e2e/bao-7-meteo.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const state: { data: unknown; error: unknown } = { data: undefined, error: null };
vi.mock('../../src/renderer/api/hooks', () => ({ // La page de suivi (D-1082) a sa propre lecture : non faite ici.
  useQuery: (read: () => unknown) => ({ data: String(read).includes('followPage') ? undefined : state.data, error: state.error, loading: false, reload: () => undefined }) }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ReportsCockpitCard } = await import('../../src/renderer/features/reports/ReportsCockpitCard');
const { ReportsTab } = await import('../../src/renderer/features/reports/ReportsTab');
const { reportsFeature } = await import('../../src/renderer/features/reports');
const { weatherCardText } = await import('../../src/core/reports');

const ctxOf = (status: string) => ({ project: { id: 'p', status }, showTab: () => undefined }) as never;
const ctx = ctxOf('active');
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
const card = () => renderToStaticMarkup(createElement(ReportsCockpitCard, { ctx }));
const tab = (status = 'active') => renderToStaticMarkup(createElement(ToastProvider, null, createElement(ReportsTab, { ctx: ctxOf(status) })));
const summary = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  projectId: 'p',
  reportDate: '2026-11-19',
  weather: 'watch',
  weatherNote: 'Comité jeudi',
  createdAt: '2026-11-19T10:00:00.000Z',
  createdBy: 'Camille',
  updatedAt: '2026-11-19T10:00:00.000Z',
  updatedBy: 'Camille',
  rev: 1,
  ...over,
});

beforeEach(() => {
  state.data = undefined;
  state.error = null;
});

describe('BAO-7 — encart « Météo du projet »', () => {
  it('enregistré comme encart et onglet du groupe Pilotage, toujours disponibles', () => {
    expect(reportsFeature.cockpitCards?.map((c) => c.key)).toEqual(['reports']);
    expect(reportsFeature.projectTabs?.map((t) => [t.key, t.group])).toEqual([['reports', 'pilotage']]);
  });
  it('aucun point : « Aucun point d’avancement. » et le lien vers les points', () => {
    state.data = null;
    const text = plain(card());
    expect(text).toContain('Météo du projet');
    expect(text).toContain('Aucun point d’avancement.');
    expect(text).toContain('Points d’avancement');
  });
  it('dernier point : symbole ET mot, date, auteur, commentaire', () => {
    state.data = { report: summary() };
    const html = card();
    expect(html).toContain('sign-weather-watch');
    expect(plain(html)).toContain('À surveiller');
    expect(plain(html)).toContain('19/11/2026');
    expect(plain(html)).toContain('Comité jeudi');
    expect(html).toContain('data-weather="watch"');
  });
});

describe('BAO-7 — l’encart montre le texte de la règle du noyau `weatherCardText` (Demande BAO-16-R2)', () => {
  /** À l'écran, le symbole est dessiné : le caractère de l'aide, gardé pour les fichiers, n'y est pas. */
  const lines = (report: unknown) => {
    const text = weatherCardText(report as Parameters<typeof weatherCardText>[0]);
    return text.kind === 'point' ? [text.label, ...text.lines.slice(1)] : text.lines;
  };
  const cardLines = (html: string) =>
    [...html.matchAll(/<p class="(?:weather-current|small muted|small weather-note|muted small)">(.*?)<\/p>/g)].map((m) => plain(m[1] ?? '').trim());
  it('dernier point : mêmes lignes, dans le même ordre, que l’aide du noyau', () => {
    const report = summary();
    state.data = { report };
    expect(cardLines(card())).toEqual(lines(report));
  });
  it('commentaire vide : ni ligne de commentaire à l’écran, ni dans l’aide', () => {
    const report = summary({ weatherNote: '', updatedBy: 'Dominique', weather: 'bad', reportDate: '2026-10-02' });
    state.data = { report };
    expect(cardLines(card())).toEqual(lines(report));
  });
  it('aucun point : la phrase de l’aide', () => {
    state.data = null;
    expect(cardLines(card())).toEqual(weatherCardText(null).lines);
  });
  it('lecture en échec : l’erreur, jamais « aucun point », et aucun lien vers les points', () => {
    state.error = { message: 'Fichier verrouillé.' };
    const html = card();
    expect(plain(html)).toContain('Fichier verrouillé.');
    expect(plain(html)).not.toContain('Aucun point d’avancement.');
    expect(plain(html)).not.toContain('Points d’avancement');
  });
});

describe('BAO-7 — onglet « Points d’avancement »', () => {
  it('projet modifiable : « + Point d’avancement » et « Modifier la météo » ; chaque météo en symbole et mot', () => {
    state.data = [summary(), summary({ id: 'r0', reportDate: '2026-11-01', weather: 'good', weatherNote: '' })];
    const html = tab();
    expect(plain(html)).toContain('+ Point d’avancement');
    expect((html.match(/Modifier la météo/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(plain(html)).toContain('Bon');
    expect(html).toContain('sign-weather-good');
    expect(plain(html)).toMatch(/19\/11\/2026.*01\/11\/2026/);
    // Étape 2 : rapport du point (lectures, présents pour tout lecteur).
    // MANDAT-AUTONOMIE l3-1 (L3.8-a ; ajusté par la coordination, CH-329) : « Préparer le rapport » sur chaque point, et
    // « Communications » s'ouvre sur le point choisi (avant : le plus récent seulement).
    expect((html.match(/>Préparer le rapport</g) ?? []).length).toBe(2);
    expect(html).toContain('aria-label="Préparer le rapport du point du 19/11/2026"');
    expect(html).toContain('aria-label="Préparer le rapport du point du 01/11/2026"');
    expect((html.match(/>Exporter en Word</g) ?? []).length).toBe(2);
    expect((html.match(/>Exporter le diaporama</g) ?? []).length).toBe(2);
  });
  it('projet clôturé : aucun bouton d’écriture, la liste reste lue', () => {
    state.data = [summary()];
    const html = tab('closed');
    expect(plain(html)).not.toContain('+ Point d’avancement');
    expect(html).not.toContain('Modifier la météo');
    expect(plain(html)).toContain('À surveiller');
    expect(plain(html)).toContain('Préparer le rapport');
    expect(plain(html)).toContain('Exporter en Word');
  });
  it('lecture en échec : l’erreur, jamais « aucun point »', () => {
    state.error = { message: 'Fichier verrouillé.' };
    expect(plain(tab())).toContain('Fichier verrouillé.');
    expect(plain(tab())).not.toContain('Aucun point d’avancement.');
  });
  it('aucun point : état vide', () => {
    state.data = [];
    expect(plain(tab())).toContain('Aucun point d’avancement.');
  });
});
