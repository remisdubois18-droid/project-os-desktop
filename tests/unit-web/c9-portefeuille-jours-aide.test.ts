/**
 * Chantier C9 de l'audit du 18/12/2026 — Portefeuille, jours de travail, Aide. Markup statique (`react-dom/server`) et fonctions
 * pures ; le parcours réel est couvert par `tests/e2e/c9-portefeuille-jours-aide.spec.ts`.
 * - PAR-T12 : « Blocages » en toutes lettres (aligné sous son titre), compteurs des filtres en projets, « jalon » expliqué,
 *   graphique d'avancement au code seul sur l'axe (la description garde « code — nom »).
 * - PAR-T13 : un seul « En savoir plus » sur « Mes jours de travail », chaque partie dit ses changements non enregistrés.
 * - PAR-T18 : six gestes de tous les jours, chacun avec un bouton qui mène à un écran qui existe ; recherche dans l'Aide.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Indicator, PortfolioItemRef, PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import type { WorkcalState } from '../../src/core/contracts/api/workcal';
import type { WorkcalView } from '../../src/renderer/api/workcal';
import { readChartColors } from '../../src/renderer/components/chart/colors';
import { describe as describeChart, tableRows } from '../../src/renderer/components/chart/model';
import { buildOption } from '../../src/renderer/components/chart/option';
import { workspaceSections } from '../../src/renderer/features/registry';
import { EVERYDAY_GESTURES, gestureButton, gestureRoute, helpQueryWords, searchHelp } from '../../src/renderer/features/help/everyday-gestures';
import { HelpPage } from '../../src/renderer/features/help/HelpPage';
import { IndicatorsPanel } from '../../src/renderer/features/portfolio/IndicatorsPanel';
import { progressChartModel } from '../../src/renderer/features/portfolio/ProgressChart';
import { MyWorkDaysView, type MyWorkDaysViewProps } from '../../src/renderer/features/workdays/MyWorkDaysPage';
import { WorkDaysView, type WorkDaysViewProps } from '../../src/renderer/features/workdays/WorkDaysPage';
import { emptyDraft } from '../../src/renderer/features/workdays/people-workdays-messages';
import { targetOptions } from '../../src/renderer/features/workdays/people-targets';
import { TEAM_PHRASE, UNSAVED_NOTE, draftOfTeam } from '../../src/renderer/features/workdays/workdays-messages';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const nav = { route: { kind: 'section' as const, key: 'portfolio' }, navigate: () => undefined };
const inNav = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(NavigationContext.Provider, { value: nav }, el));

/* ------------------------------------------------------------------ PAR-T12 — Portefeuille */

const ok = <T,>(value: T): Indicator<T> => ({ applicable: true, value });
let n = 0;
const ref = (title: string): PortfolioItemRef => ({ id: `it-${++n}`, ref: `A-${n}`, title, date: null });
const TABS: PortfolioProjectRow['tabs'] = { phase: 'phases', nextMilestone: 'phases', progress: 'cockpit', overdue: 'cockpit', blocked: 'cockpit', pendingDecisions: 'cockpit', risks: 'tab:risks', budget: 'tab:finance', dependencies: 'tab:dependencies', lastActivity: 'history' };
const row = (name: string, over: Partial<PortfolioProjectRow> = {}): PortfolioProjectRow => ({
  projectId: `p-${name}`,
  code: null,
  name,
  status: 'active',
  methodKey: 'builtin.simple',
  methodName: 'Méthode simple',
  methodVersion: '1.3.0',
  program: null,
  direction: null,
  phase: ok({ key: 'montage', label: 'Montage', position: 1, count: 3 }),
  nextMilestone: ok({ label: 'Fin du montage', date: '2026-11-01', late: false, item: null, source: 'phase' }),
  progress: ok({ done: 4, counted: 10, ratio: 0.4, byType: [] }),
  overdue: ok([]),
  blocked: ok([]),
  pendingDecisions: ok([]),
  risks: ok({ open: 0, highest: null, unrated: 0, items: [] }),
  budget: ok({ currency: 'EUR', planned: 1000, committed: 200, actual: 100, overrun: false, alerts: [] }),
  dependencyConflicts: 0,
  lastActivity: null,
  tabs: TABS,
  ...over,
});
const overview = (rows: PortfolioProjectRow[]): PortfolioOverview => ({ today: '2026-12-18', includeClosed: false, rows, totals: [], excluded: { count: 0, statuses: [] }, rules: [] });
const panel = (rows: PortfolioProjectRow[]) => inNav(createElement(IndicatorsPanel, { data: overview(rows) }));
const syntheseRow = (html: string, name: string) => {
  const i = html.indexOf(`data-synthese="${name}"`);
  return i < 0 ? '' : html.slice(i, html.indexOf('</tr>', i));
};

describe('PAR-T12 — tableau « Priorités par projet »', () => {
  it('« Blocages » : chaque signal en toutes lettres, dans une cellule alignée à gauche ; « Aucun » sans signal', () => {
    const html = panel([
      row('Alpha', { blocked: ok([ref('Toiture'), ref('Clés')]), pendingDecisions: ok([ref('Prestataire')]), dependencyConflicts: 2 }),
      row('Beta', { pendingDecisions: ok([ref('Budget')]) }),
      row('Calme'),
    ]);
    const alpha = syntheseRow(html, 'Alpha');
    expect(alpha).toContain('<td class="portfolio-blocks">');
    expect(alpha).toContain('>2 éléments bloqués</span>');
    expect(alpha).toContain('1 décision en attente');
    expect(alpha).toContain('2 dépendances en conflit');
    // Une décision en attente sans élément bloqué : pas de « 0 » ni de « Aucun » avant elle.
    const beta = syntheseRow(html, 'Beta');
    expect(beta).toContain('1 décision en attente');
    expect(beta).not.toContain('data-portfolio-link="blocked"');
    expect(syntheseRow(html, 'Calme')).toContain('>Aucun</span>');
  });

  it('blocages sans objet pour la méthode : « Sans objet », jamais 0', () => {
    const html = panel([row('Sans', { blocked: { applicable: false, reason: 'Sans objet : la méthode n’a pas de statut bloqué.' } })]);
    const cell = syntheseRow(html, 'Sans').split('<td class="portfolio-blocks">')[1] ?? '';
    expect(cell).toContain('Sans objet');
    expect(cell).not.toContain('Aucun');
  });

  it('compteurs des filtres en projets, distincts du nombre de dépendances écrit sur la ligne', () => {
    const html = panel([row('Intra', { code: 'INTRA', dependencyConflicts: 2 }), row('Autre')]);
    expect(html).toMatch(/Dépendances en conflit <span class="muted">\(1 projet\)<\/span>/);
    expect(syntheseRow(html, 'Intra')).toContain('2 dépendances en conflit');
  });

  it('« jalon » expliqué en une phrase sous le titre de la synthèse', () => {
    const html = panel([row('Alpha')]);
    expect(html).toContain('data-portfolio="jalon-explique"');
    expect(html).toContain('Un jalon est une date clé du projet');
    expect(html.indexOf('jalon-explique')).toBeLessThan(html.indexOf('data-portfolio="priorites"'));
  });

  it('graphique d’avancement : code seul sur l’axe, nom entier sans code ; description et tableau gardent « code — nom »', () => {
    const rows = [row('Migration de la messagerie du service', { code: 'MSG' }), row('Refonte de l’intranet')];
    const m = progressChartModel(rows);
    expect(m.axisLabels).toEqual(['MSG', 'Refonte de l’intranet']);
    expect(m.categories).toEqual(['MSG — Migration de la messagerie du service', 'Refonte de l’intranet']);
    const option = buildOption(m, readChartColors((name) => `valeur(${name})`)) as { yAxis: { data: string[] } };
    expect(option.yAxis.data).toEqual(['MSG', 'Refonte de l’intranet']);
    expect(describeChart(m)).toContain('MSG — Migration de la messagerie du service');
    expect(tableRows(m)[0]!.label).toBe('MSG — Migration de la messagerie du service');
  });
});

/* ------------------------------------------------------------------ PAR-T13 — Mes jours de travail */

const state = (): WorkcalState => ({ team: { source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null }, people: [], project: null, withdrawn: [{ scope: 'person', person: 'Rémi', kind: 'off', from: '2031-03-10', to: '2031-03-10', part: 'day', key: '', removedAt: '2031-01-01T00:00:00Z', removedBy: 'Rémi', account: null }], holidaysConfirmed: true, self: { name: 'Rémi' } });
const view = (): WorkcalView => ({ state: state(), canEditTeam: true, calendarOf: () => { throw new Error('non lu'); } });
const myProps = (over: Partial<MyWorkDaysViewProps> = {}): MyWorkDaysViewProps => {
  const v = view();
  return { view: v, accounts: [], picked: targetOptions(v.state.self, v.state.people)[0]?.value ?? '', otherName: '', draft: emptyDraft(), busy: false, error: null, problem: null, saved: false, onPick: () => undefined, onOtherName: () => undefined, onDraft: () => undefined, onSave: () => undefined, onRestore: () => undefined, ...over };
};
const teamProps = (over: Partial<WorkDaysViewProps> = {}): WorkDaysViewProps => {
  const v = view();
  return { view: v, draft: draftOfTeam(v.state.team), year: 2031, busy: false, error: null, problem: null, saved: false, onDraft: () => undefined, onYear: () => undefined, onSave: () => undefined, ...over };
};
const page = (my: Partial<MyWorkDaysViewProps> = {}, team: Partial<WorkDaysViewProps> = {}) =>
  renderToStaticMarkup(createElement(MyWorkDaysView, myProps(my))) + renderToStaticMarkup(createElement(WorkDaysView, teamProps(team)));

describe('PAR-T13 — « Mes jours de travail »', () => {
  it('un seul « En savoir plus » sur toute la page (jours retirés compris), qui réunit les explications des deux parties', () => {
    const html = page();
    expect(html).toContain('data-testid="workdays-withdrawn"');
    expect(html.match(/more-help-toggle/g)).toHaveLength(1);
    expect(html).toContain('>En savoir plus</button>');
    expect(html).not.toContain('Ce que ces jours changent');
    const help = html.slice(html.indexOf('data-testid="workdays-more-help"'), html.indexOf('data-testid="workdays-pick"'));
    expect(help).toContain(TEAM_PHRASE);
  });

  it('la partie de l’équipe n’a plus la classe de page en double (même marge que la première partie)', () => {
    const team = renderToStaticMarkup(createElement(WorkDaysView, teamProps()));
    const mine = renderToStaticMarkup(createElement(MyWorkDaysView, myProps()));
    expect(mine).toMatch(/^<div class="workdays-page workdays-mine"/);
    expect(team).toMatch(/^<section class="workdays-page workdays-team"/);
    expect(`${mine}${team}`).not.toMatch(/class="page /);
  });

  it('chaque partie dit ses changements non enregistrés, près de son propre bouton', () => {
    expect(page()).not.toContain(UNSAVED_NOTE);
    const mineDirty = page({ dirty: true });
    expect(mineDirty).toContain('data-testid="workdays-unsaved"');
    expect(mineDirty).not.toContain('data-testid="workdays-team-unsaved"');
    const teamDirty = page({}, { dirty: true });
    expect(teamDirty).toContain('data-testid="workdays-team-unsaved"');
    expect(teamDirty).not.toContain('data-testid="workdays-unsaved"');
    // Juste enregistré : le message d'enregistrement, pas l'avertissement.
    expect(page({ dirty: true, saved: true })).not.toContain('data-testid="workdays-unsaved"');
  });
});

/* ------------------------------------------------------------------ PAR-T18 — Aide */

describe('PAR-T18 — Aide : gestes de tous les jours et recherche', () => {
  it('six gestes, chacun mène au choix du projet ou à une entrée du menu qui existe', () => {
    expect(EVERYDAY_GESTURES).toHaveLength(6);
    expect(new Set(EVERYDAY_GESTURES.map((g) => g.id)).size).toBe(6);
    const known = new Set([...SHELL_ENTRIES.map((e) => e.key), ...workspaceSections().map((s) => s.key)]);
    for (const g of EVERYDAY_GESTURES) {
      if (g.target === 'project') {
        expect(gestureRoute(g)).toEqual({ kind: 'project-choice' });
        expect(gestureButton(g)).toBe('Choisir le projet');
      } else {
        expect(known.has(g.target), g.id).toBe(true);
        expect(gestureButton(g)).toBe('Y aller');
      }
    }
    expect(EVERYDAY_GESTURES.map((g) => g.title)).toEqual(['Ajouter une tâche', 'Noter un risque', 'Préparer une réunion', 'Enregistrer une décision', 'Voir ce qui est en retard', 'Créer un projet']);
  });

  it('« Pour commencer » montre d’abord les six gestes, puis les repères ; plus d’« état de vérification » dans le sous-titre', () => {
    const html = inNav(createElement(HelpPage, {}));
    expect(html.match(/data-gesture="/g)).toHaveLength(6);
    expect(html.indexOf('Les gestes de tous les jours')).toBeLessThan(html.indexOf('dans un projet, il montre huit espaces'));
    expect(html).toContain('aria-label="Choisir le projet : Noter un risque"');
    expect(html).toContain('Chercher dans l’aide');
    expect(html).not.toContain('état de vérification des fonctions');
  });

  it('recherche sans IA : mots de question ignorés, casse et accents pliés, gestes et fonctions trouvés', () => {
    expect(helpQueryWords('Comment je note un risque ?')).toEqual(['note', 'risque']);
    expect(searchHelp('Comment je note un risque ?')?.gestures).toEqual(['risque']);
    expect(searchHelp('c’est quoi')).toBeNull();
    expect(searchHelp('   ')).toBeNull();
    const reunion = searchHelp('REUNIONS')!;
    expect(reunion.gestures).toContain('reunion');
    expect(reunion.topics).toContain('compte-rendu');
    expect(searchHelp('où sont les tâches en retard')?.gestures).toContain('retards');
    expect(searchHelp('zzz introuvable')).toEqual({ gestures: [], topics: [] });
  });
});
