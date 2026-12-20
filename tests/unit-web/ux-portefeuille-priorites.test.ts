/**
 * UI-14 (constat C09) — portefeuille orienté priorités : la synthèse « Priorités par projet » d'abord (projet,
 * avancement, retards, blocages, prochain jalon), les indicateurs détaillés dans le repli « Détails par projet » ;
 * recherche par nom ou code et filtres sur les indicateurs déjà retournés par `portfolio.overview` (aucune API ni
 * calcul nouveau) ; « N projets affichés sur M » et périmètre des synthèses affichés ; recherche réinitialisable.
 * Rendu statique par `react-dom/server`, comme `ux-mon-travail-liste.test.ts` ; le parcours réel (clic → projet
 * ouvert sur l'onglet) est couvert par `tests/e2e/portfolio.spec.ts`. Extrémités de dépendance non ouvrables :
 * comportement de `shared.tsx` inchangé (couvert par `portfolio-extremite-masquee.test.ts` et
 * `portfolio-extremite-remplacement.test.ts`, aucun test retiré).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Indicator, PortfolioItemRef, PortfolioOverview, PortfolioProjectRow, PortfolioTotal } from '../../src/core/contracts/api/portfolio';
import { IndicatorsPanel, filterProjects, offeredPriorityFilters, PRIORITY_FILTERS, type PriorityFilter } from '../../src/renderer/features/portfolio/IndicatorsPanel';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const ok = <T,>(value: T): Indicator<T> => ({ applicable: true, value });
const na = (reason: string): Indicator<never> => ({ applicable: false, reason });

const TABS: PortfolioProjectRow['tabs'] = {
  phase: 'phases',
  nextMilestone: 'phases',
  progress: 'cockpit',
  overdue: 'cockpit',
  blocked: 'cockpit',
  pendingDecisions: 'cockpit',
  risks: 'tab:risks',
  budget: 'tab:finance',
  dependencies: 'tab:dependencies',
  lastActivity: 'history',
};

let n = 0;
const ref = (title: string, date: string | null = null): PortfolioItemRef => ({ id: `it-${++n}`, ref: `A-${n}`, title, date });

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
  nextMilestone: ok({ label: `Fin de l’étape « Montage » (${name})`, date: '2026-11-01', late: false, item: null, source: 'phase' }),
  progress: ok({ done: 4, counted: 10, ratio: 0.4, byType: [{ typeKey: 'action', label: 'Actions', done: 4, counted: 10 }] }),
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

const total = (key: string, label: string, value: string, ids: string[], rule = 'Règle de calcul.'): PortfolioTotal => ({ key, label, value, rule, projectIds: ids });

const overview = (rows: PortfolioProjectRow[], over: Partial<PortfolioOverview> = {}): PortfolioOverview => ({
  today: '2026-10-11',
  includeClosed: false,
  rows,
  totals: [total('projects', 'Projets', String(rows.length), rows.map((r) => r.projectId), 'Projets retenus par le filtre.')],
  excluded: { count: 0, statuses: [] },
  rules: ['Indicateurs recalculés à partir de chaque projet, selon sa méthode.'],
  ...over,
});

const render = (data: PortfolioOverview, extra: { initialQuery?: string; initialFilters?: readonly PriorityFilter[] } = {}) =>
  renderToStaticMarkup(
    createElement(
      NavigationContext.Provider,
      { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } },
      createElement(IndicatorsPanel, { data, ...extra }),
    ),
  );

/** Contenu de la ligne de synthèse `<tr data-synthese="…">` (jusqu'à `</tr>`). */
const syntheseRow = (html: string, name: string): string => {
  const i = html.indexOf(`data-synthese="${name}"`);
  return i < 0 ? '' : html.slice(i, html.indexOf('</tr>', i));
};

describe('synthèse « Priorités par projet » en premier', () => {
  it('cinq colonnes de synthèse ; détails (méthode, phase, décisions, risques, budget, dépendances, activité) dans un repli', () => {
    const html = render(overview([row('Alpha'), row('Beta')]));
    const table = html.slice(html.indexOf('data-portfolio="priorites"'));
    for (const h of ['Projet', 'Avancement', 'Blocages', 'Prochain jalon']) expect(table).toContain(`<th scope="col">${h}</th>`);
    // Audit du 18/12/2026 (PAR-T12) : colonne chiffrée, titre aligné comme ses nombres.
    expect(table).toContain('<th scope="col" class="portfolio-num">En retard</th>');
    // Le tableau détaillé reste, replié à la demande (« ou » du cahier : second niveau dans un repli ouvert).
    expect(html).toContain('<summary>Détails par projet — méthode, étape, décisions, risques, budget, dépendances, activité</summary>');
    expect(html).toContain('data-portfolio="projets"');
    for (const h of ['Méthode', 'Étape', 'Risques', 'Budget', 'Dernière activité']) expect(html).toContain(`<th scope="col">${h}</th>`);
    expect(html).toContain('<th scope="col" class="portfolio-num">Décisions attendues</th>');
    // La synthèse précède les détails dans le rendu.
    expect(html.indexOf('data-portfolio="priorites"')).toBeLessThan(html.indexOf('data-portfolio="projets"'));
  });

  it('« Blocages » regroupe les signaux déjà retournés : éléments bloqués, décisions en attente, dépendances en conflit', () => {
    const html = render(
      overview([
        row('Alpha', {
          blocked: ok([ref('Réparer la toiture')]),
          pendingDecisions: ok([ref('Choix du prestataire'), ref('Budget 2027')]),
          dependencyConflicts: 2,
        }),
      ]),
    );
    const line = syntheseRow(html, 'Alpha');
    expect(line).toContain('data-portfolio-link="blocked"');
    expect(line).toContain('1 élément bloqué — ouvrir le projet Alpha');
    expect(line).toContain('2 décisions en attente');
    expect(line).toContain('⚠ 2 dépendances en conflit');
    // Zéro signal : aucun sous-compteur, la valeur 0 reste affichée (jamais masquée par « Sans objet »).
    const quiet = render(overview([row('Calme')]));
    const cell = syntheseRow(quiet, 'Calme');
    expect(cell).toContain('>0</span>');
    expect(cell).not.toContain('décision en attente');
    expect(cell).not.toContain('dépendance en conflit');
  });

  it('avancement sans objet de travail : « — » avec le décompte ; indicateur sans objet pour la méthode : « Sans objet »', () => {
    const html = render(
      overview([
        row('Vide', { progress: ok({ done: 0, counted: 0, ratio: null, byType: [] }) }),
        row('SansDates', { progress: na('Sans objet : la méthode ne déclare aucun objet de travail.'), nextMilestone: na('Sans objet : la méthode n’a pas de jalons.') }),
      ]),
    );
    const vide = syntheseRow(html, 'Vide');
    expect(vide).toContain('—');
    expect(vide).toContain('(0/0)');
    expect(vide).not.toContain('0 %');
    const sans = syntheseRow(html, 'SansDates');
    // Avancement et prochain jalon sans objet pour la méthode : les deux cellules disent « Sans objet », jamais 0.
    expect(sans.match(/Sans objet/g)).toHaveLength(2);
    expect(sans).not.toContain('0 %');
  });
});

describe('recherche par nom ou code et filtres sur les indicateurs retournés', () => {
  const rows = [
    row('Chantier nord', { code: 'CN' }),
    row('Suivi sud', { code: 'SS', overdue: ok([ref('Retard sud')]) }),
    row('Atelier est', { code: 'AE', blocked: ok([ref('Blocage est')]) }),
  ];

  it('filterProjects : nom ou code, sans casse ; critères combinés ; non destructif', () => {
    expect(filterProjects(rows, 'suivi', new Set()).map((r) => r.name)).toEqual(['Suivi sud']);
    expect(filterProjects(rows, 'CHANTIER', new Set()).map((r) => r.name)).toEqual(['Chantier nord']);
    expect(filterProjects(rows, 'ae', new Set()).map((r) => r.name)).toEqual(['Atelier est']); // par code
    expect(filterProjects(rows, '', new Set(['overdue'])).map((r) => r.name)).toEqual(['Suivi sud']);
    expect(filterProjects(rows, 'atelier', new Set(['blocked'])).map((r) => r.name)).toEqual(['Atelier est']);
    expect(filterProjects(rows, 'atelier', new Set(['overdue']))).toEqual([]);
    expect(filterProjects(rows, '  ', new Set())).toHaveLength(3);
    expect(rows).toHaveLength(3); // liste passée inchangée
    // Critère absent du registre : ignoré, jamais destructeur.
    expect(filterProjects(rows, '', new Set(['inconnu' as PriorityFilter]))).toHaveLength(3);
  });

  it('chaque filtre proposé porte sur un indicateur retourné et est nommé', () => {
    const html = render(overview(rows));
    expect(PRIORITY_FILTERS.map((f) => f.key)).toEqual(['overdue', 'blocked', 'pendingDecisions', 'lateMilestone', 'budgetOverrun', 'dependencyConflicts']);
    // Audit de simplicité (S4, D-447) : seuls les signaux présents sur au moins un projet sont proposés (ici retard et blocage).
    for (const f of PRIORITY_FILTERS) expect(html.includes(`data-filter="${f.key}"`), f.key).toBe(f.key === 'overdue' || f.key === 'blocked');
    expect(offeredPriorityFilters(rows, new Set()).map((f) => f.key)).toEqual(['overdue', 'blocked']);
    // Un filtre déjà coché reste proposé, même sans projet, pour pouvoir le décocher.
    expect(offeredPriorityFilters(rows, new Set(['lateMilestone'])).map((f) => f.key)).toEqual(['overdue', 'blocked', 'lateMilestone']);
    expect(html).toContain('Filtrer par indicateur');
    // Effectifs par critère, lus sur les lignes retournées (rien de recalculé).
    expect(html).toContain('En retard');
    // Audit du 18/12/2026 (PAR-T12) : le compteur dit des projets, pour ne pas le confondre avec les nombres des lignes.
    expect(html).toContain('(1 projet)');
    expect(html).not.toContain('(1)');
  });

  it('recherche initiale : seules les lignes correspondantes, compteur ramené, état sans résultat distingué', () => {
    const html = render(overview(rows), { initialQuery: 'suivi' });
    expect(html.match(/data-synthese=/g)).toHaveLength(1);
    expect(html).toContain('data-synthese="Suivi sud"');
    expect(html).toContain('1 projet affiché sur 3');
    const none = render(overview(rows), { initialQuery: 'introuvable' });
    expect(none).toContain('Aucun projet ne correspond à la recherche ou aux filtres.');
    expect(none).not.toContain('data-portfolio="priorites"');
    expect(none).toContain('0 projet affiché sur 3');
  });

  it('filtre par indicateur initial : seuls les projets signalés, recherche et filtre se combinent', () => {
    const html = render(overview(rows), { initialFilters: ['blocked'] });
    expect(html.match(/data-synthese=/g)).toHaveLength(1);
    expect(html).toContain('data-synthese="Atelier est"');
    expect(html).toContain('1 projet affiché sur 3');
    // La case du filtre actif est cochée.
    expect(html).toMatch(/data-filter="blocked"[^>]*checked|checked=""[^>]*data-filter="blocked"/);
  });

  it('réinitialisation : absente sans filtre, active dès qu’une recherche ou un filtre est posé', () => {
    const buttonTag = (html: string) => html.slice(html.lastIndexOf('<button', html.indexOf('Réinitialiser')), html.indexOf('Réinitialiser'));
    // Audit de simplicité (S4, D-447) : rien d'inactif affiché.
    expect(render(overview(rows))).not.toContain('Réinitialiser');
    expect(buttonTag(render(overview(rows), { initialQuery: 'suivi' }))).not.toContain('disabled');
    expect(buttonTag(render(overview(rows), { initialFilters: ['lateMilestone'] }))).not.toContain('disabled');
  });

  it('30 projets : tous affichés dans la synthèse et les détails, compteur exact', () => {
    const many = Array.from({ length: 30 }, (_, i) => row(`Projet ${String(i + 1).padStart(2, '0')}`));
    const html = render(overview(many));
    expect(html.match(/data-synthese=/g)).toHaveLength(30);
    expect(html.match(/data-project=/g)).toHaveLength(30);
    expect(html).toContain('>30 projets<');
    expect(html).not.toContain('affichés sur');
  });
});

describe('compteur, périmètre des synthèses et cas limites', () => {
  it('devises mixtes : une synthèse par devise, jamais additionnées ; périmètre explicite', () => {
    const data = overview([row('Alpha'), row('Beta')], {
      totals: [
        total('projects', 'Projets', '2', ['p-Alpha', 'p-Beta'], 'Projets retenus par le filtre.'),
        total('budget:EUR', 'Budget (EUR)', 'prévu 1 000 € · engagé 200 € · réalisé 100 €', ['p-Alpha'], 'Somme des budgets des projets en EUR ; des devises différentes ne sont jamais additionnées.'),
        total('budget:USD', 'Budget (USD)', 'prévu 500 $ · engagé 0 $ · réalisé 0 $', ['p-Beta'], 'Somme des budgets des projets en USD ; des devises différentes ne sont jamais additionnées.'),
      ],
    });
    const html = render(data);
    expect(html).toContain('data-total="budget:EUR"');
    expect(html).toContain('data-total="budget:USD"');
    expect(html).toContain('Budget (EUR)');
    expect(html).toContain('Budget (USD)');
    expect(html).toContain('des devises différentes ne sont jamais additionnées');
    expect(html).toContain('data-portfolio="totaux-perimetre"');
    expect(html).toContain('les 2 projets retenus par le filtre du portefeuille (actifs)');
    expect(html).toContain('la recherche et les filtres d’affichage ne modifient pas ces valeurs');
  });

  it('périmètre élargi aux clôturés et archivés annoncé quand le filtre les inclut', () => {
    const html = render(overview([row('Alpha')], { includeClosed: true }));
    expect(html).toContain('(actifs, clôturés et archivés)');
  });

  it('projet clôturé : visible avec son état, dans la synthèse comme dans les détails (aucun droit nouveau)', () => {
    const html = render(overview([row('Ancien', { status: 'closed' })], { includeClosed: true }));
    const line = syntheseRow(html, 'Ancien');
    expect(line).toContain('Clôturé');
    expect(line).toContain('Ancien');
    // Ses valeurs ouvrent toujours le projet source, comme tout autre (l'écran cible applique les droits).
    expect(line).toContain('ouvrir le projet Ancien');
    expect(html.slice(html.indexOf('data-project="Ancien"'), html.indexOf('data-project="Ancien"') + 600)).toContain('Clôturé');
  });

  it('la bonne source s’ouvre : chaque valeur de la ligne nomme son projet et son onglet', () => {
    const html = render(
      overview([
        row('Alpha', { overdue: ok([ref('En retard alpha')]) }),
        row('Beta', { blocked: ok([ref('Bloqué beta')]), dependencyConflicts: 1 }),
      ]),
    );
    const alpha = syntheseRow(html, 'Alpha');
    expect(alpha).toContain('1 élément en retard — ouvrir le projet Alpha');
    expect(alpha).toContain('ouvrir le tableau de bord du projet Alpha');
    expect(alpha).not.toContain('projet Beta');
    const beta = syntheseRow(html, 'Beta');
    expect(beta).toContain('1 élément bloqué — ouvrir le projet Beta');
    expect(beta).toContain('ouvrir les dépendances du projet Beta');
    expect(beta).not.toContain('projet Alpha');
    // Les projets contributeurs des synthèses gardent leurs boutons vers chaque projet.
    expect(html).toContain('>Alpha</button>');
    expect(html).toContain('>Beta</button>');
  });

  it('exclusions et règles conservées : projets exclus par le filtre et « Comment est-ce calculé ? » affichés', () => {
    const html = render(overview([row('Alpha')], { excluded: { count: 2, statuses: ['closed', 'archived'] } }));
    expect(html).toContain('2 projets clôturés ou archivés exclus par le filtre');
    expect(html).toContain('Comment est-ce calculé ?');
    expect(html).toContain('Règles de calcul');
    expect(html).toContain('Indicateurs recalculés à partir de chaque projet, selon sa méthode.');
  });
});
