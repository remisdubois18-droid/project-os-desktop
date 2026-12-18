/**
 * Mandat D-288, tranche s21-options (S21 ; UC-15, UC-16) — section « Comparer deux options » rendue réelle (lectures simulées, comme
 * `changements-report.test.ts`) : vue côte à côte (une colonne par option, une rangée par question), chiffres du vrai code (`compareOf`),
 * accessible au clavier (listes étiquetées, boutons natifs, tableau à en-têtes), aucune couleur seule (chaque état dit en mots), lecture seule
 * (aucun appel d'écriture dans la section). Jours de l'équipe du lundi au vendredi (octobre 2031 : 13 lu, 17 ve, 20 lu, 27 lu, 31 ve).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { formatAmount } from '../../src/core/finance/format';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { phasesMethod } from '../../src/core/methods/builtin';
import { withRecommendedStakeholders } from '../../src/core/stakeholders';
import sectionSource from '../../src/renderer/features/changes/ReportSection.tsx?raw';
import { withoutTags } from '../helpers/texte-html';

let deps: unknown = [];
let team: unknown = null;
let approvers: unknown = [];
let reportedLinks: unknown = [];
let failing: string | null = null;
let budgetRights: unknown = { report: true, unlink: true, remove: true, envelope: true };
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (m: string) => {
    calls.push(m);
    return {};
  },
  callFor: async (m: string) => {
    calls.push(m);
    return {};
  },
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) =>
      failing !== null && src.includes(failing)
        ? { data: undefined, error: { message: 'Lecture impossible : le fichier du projet est verrouillé.' }, loading: false, reload: () => undefined }
        : { data, error: null, loading: false, reload: () => undefined };
    if (src.includes('loadDependencyLinks')) return q(deps);
    if (src.includes('loadApproverLinks')) return q(approvers);
    if (src.includes('loadReportedLinks')) return q(reportedLinks);
    if (src.includes('loadBudgetReportRights')) return q(budgetRights);
    if (src.includes('loadTeamCalendar')) return q(team);
    if (src.includes('readScreenScope')) return q({ of: () => ({ ok: false }) });
    return q(undefined);
  },
}));

const S = await import('../../src/renderer/features/changes/ReportSection');
const R = await import('../../src/renderer/features/changes/report');

/**
 * Méthode par phases avec budget et parties prenantes recommandés, impacts réglés. Relance 1 (R1) : l'exemple recommandé met lui-même les
 * demandes de changement dans la matrice RACI, aucune réécriture ici.
 */
function methode(): MethodDefinition {
  const def = withRecommendedStakeholders(withRecommendedFinance(phasesMethod));
  return { ...def, modules: { ...def.modules, changes: { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] } } };
}
const DEF = methode();
const CONFIG = { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] };
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown> = {}, title = `T ${id}`) =>
  ({ id, ref: id.toUpperCase(), title, typeKey, state, fields, rev: 1 }) as unknown as Item;
const ITEMS = [
  item('c1', 'changement', 'en_instruction', { impact_delai: 10, impact_cout: 0 }, 'Décaler la recette de deux semaines'),
  item('c2', 'changement', 'en_instruction', { impact_delai: 0, impact_cout: 8000 }, 'Renfort externe'),
  item('c3', 'changement', 'demandee', {}, 'Option à chiffrer'),
  item('a1', 'action', 'a_faire', { debut: '2031-10-13', echeance: '2031-10-17' }, 'Recette'),
  item('d1', 'decision', 'a_instruire', { date_decision: '2031-10-20' }, 'Mise en service'),
  item('pp1', 'partie_prenante', 'identifiee', { personne: 'Marie Martin' }, 'Marie Martin'),
];
const link = (id: string, fromId: string, toId: string, kind: string) => ({ id, projectId: 'p1', fromId, toId, kind, createdAt: '', createdBy: '' }) as unknown as Link;
const AFFECTS = [link('l1', 'c1', 'a1', 'changes.affects')];
const DEPS = [link('d1', 'd1', 'a1', 'depends_on')];
const RACI = [link('r1', 'pp1', 'c1', 'stakeholders.raci_a'), link('r2', 'pp1', 'c2', 'stakeholders.raci_a')];
const TEAM = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] }), origin: 'team' as const, person: null };
const rows = computeChangeImpacts(DEF, CONFIG, ITEMS).rows;
const ctx = (items = ITEMS) => ({ project: { id: 'p1', status: 'active', fields: { enveloppe_budgetaire: 50000 }, rev: 3 }, method: { definition: DEF }, items, openItem: () => undefined }) as never;
const render = (pick?: [string, string], r = rows, affects: Link[] | null = AFFECTS) =>
  renderToStaticMarkup(createElement(S.OptionsCompareSection, { ctx: ctx(), rows: r, affects, ...(pick ? { initial: pick } : {}) }));
const cell = (html: string, row: string, ref: string) => new RegExp(`data-option-row="${row}"[^]*?data-option-cell="${ref}">([^]*?)</td>`).exec(html)?.[1] ?? '';
const eur = (n: number) => `${formatAmount(n)} €`;
const text = (s: string) => withoutTags(s).replace(/&#x27;/g, '’').replace(/&quot;/g, '"');

function ready() {
  deps = DEPS;
  team = TEAM;
  approvers = RACI;
  budgetRights = { report: true, unlink: true, remove: true, envelope: true };
  reportedLinks = [];
  failing = null;
}

describe('vue côte à côte', () => {
  it('deux colonnes (options A et B), une rangée par question ; chiffres du planning et du budget', () => {
    ready();
    const html = render(['c1', 'c2']);
    expect(html).toContain('data-changes="options-comparaison"');
    expect(text(html)).toContain('Option A : C1 Décaler la recette de deux semaines');
    expect(text(html)).toContain('Option B : C2 Renfort externe');
    for (const label of ['Décision', 'Effet sur le planning', 'Jalons repoussés', 'Fin du projet', 'Effet sur le budget', 'Prévu et enveloppe', 'Qui approuve', 'Ce qui manque pour décider'])
      expect(html).toContain(`<th scope="row">${label}</th>`);
    // Option A : la recette (+10 j) et le jalon « Mise en service » (+9 j, le jour même de la fin de la recette).
    expect(text(cell(html, 'planning', 'C1'))).toBe('2 éléments repoussés : A1 (+ 10 j), D1 (+ 9 j).');
    expect(text(cell(html, 'jalons', 'C1'))).toBe('D1 au 31/10/2031 (+9 jours de travail).');
    expect(text(cell(html, 'fin', 'C1'))).toBe('20/10/2031 → 31/10/2031 (+9 jours de travail).');
    expect(text(cell(html, 'budget', 'C1'))).toBe('Aucun effet sur le budget.');
    // Option B : 8 000 €, ligne nouvelle, enveloppe relevée ; planning inchangé.
    expect(text(cell(html, 'planning', 'C2'))).toBe(S.REPORT_REFUSAL.zero);
    expect(text(cell(html, 'fin', 'C2'))).toBe('Inchangée : 20/10/2031.');
    expect(text(cell(html, 'budget', 'C2'))).toBe(`+${eur(8000)} : ligne nouvelle « Changement C2 : Renfort externe ».`);
    expect(text(cell(html, 'ecart', 'C2'))).toBe(`Prévu du projet : +${eur(8000)}. Enveloppe : ${eur(50000)} → ${eur(58000)}`);
    expect(text(cell(html, 'approuve', 'C1'))).toBe('Marie Martin (« A » de la matrice RACI)');
    expect(text(cell(html, 'manque', 'C2'))).toBe(S.NOTHING_MISSING);
    expect(text(html)).toContain(S.COMPARE_OPEN);
  });

  it('données manquantes dites : impacts non chiffrés, personne qui approuve non désignée', () => {
    ready();
    const html = render(['c1', 'c3']);
    const missing = text(cell(html, 'manque', 'C3'));
    expect(missing).toContain(S.MISSING_TEXT.delay_unrated);
    expect(missing).toContain(S.MISSING_TEXT.cost_unrated);
    expect(missing).toContain(S.MISSING_TEXT.approver);
    expect(text(cell(html, 'approuve', 'C3'))).toBe('Aucun « A » à la matrice RACI pour cette demande.');
    expect(text(cell(html, 'fin', 'C3'))).toBe('20/10/2031 aujourd’hui ; après l’option : non calculée.');
  });

  it('matrice RACI non lue : dit, sans nom ; éléments concernés non lus : aucune comparaison', () => {
    ready();
    approvers = null;
    const unread = render(['c1', 'c2']);
    expect(text(cell(unread, 'approuve', 'C1'))).toBe('Matrice RACI non lue pour votre compte.');
    expect(text(cell(unread, 'manque', 'C1'))).toBe(S.MISSING_TEXT.approver_unread);
    ready();
    const html = render(['c1', 'c2'], rows, null);
    expect(html).toContain(S.COMPARE_LINKS_UNREAD);
    expect(html).not.toContain('data-changes="options-comparaison"');
  });

  it('choix incomplet, même demande deux fois, moins de deux demandes : une phrase, aucun tableau', () => {
    ready();
    for (const html of [render(), render(['c1', 'c1'])]) expect(html).not.toContain('<table');
    expect(render()).toContain(S.COMPARE_PICK);
    expect(render(['c1', 'c1'])).toContain(S.COMPARE_SAME);
    // La zone d'état est toujours présente (première annonce non perdue), sans le tableau.
    expect(render()).toMatch(/role="status" aria-live="polite" data-changes="options-etat">[^<]*Choisissez les deux options/);
    const one = render(undefined, rows.slice(0, 1));
    expect(one).toContain(S.COMPARE_TOO_FEW);
    expect(one).not.toContain('<select');
  });
});

describe('report déjà posé, dépendances non lues', () => {
  it('option déjà reportée (traces) : planning et budget ne sont pas recalculés, c’est dit', () => {
    ready();
    reportedLinks = [link('t1', 'c1', 'a1', 'changes.reported')];
    const html = render(['c1', 'c2']);
    expect(text(cell(html, 'planning', 'C1'))).toBe(S.COMPARE_REPORTED(['A1']));
    expect(text(cell(html, 'fin', 'C1'))).toBe('—');
    expect(text(cell(html, 'budget', 'C2'))).toContain('ligne nouvelle');
  });
  it('dépendances non lues : la phrase de l’aperçu seul est dite', () => {
    ready();
    deps = null;
    expect(render(['c1', 'c2'])).toContain(S.REPORT_DEPS_UNREAD);
  });
});

describe('décision lue de la transition existante', () => {
  it('A approuvée, B rejetée : A retenue, B non retenue tracée ; B encore en instruction : dit qu’il faut la rejeter sur sa fiche', () => {
    ready();
    const decided = ITEMS.map((i) => (i.id === 'c1' ? { ...i, state: 'approuvee' } : i.id === 'c2' ? { ...i, state: 'rejetee' } : i));
    const r2 = computeChangeImpacts(DEF, CONFIG, decided).rows;
    const html = renderToStaticMarkup(createElement(S.OptionsCompareSection, { ctx: ctx(decided), rows: r2, affects: AFFECTS, initial: ['c1', 'c2'] }));
    expect(text(html)).toContain('C1 retenue ; C2 non retenue (trace : son statut « Rejetée »).');
    expect(text(cell(html, 'decision', 'C1'))).toContain('Retenue (« Approuvée »)');
    expect(text(cell(html, 'decision', 'C2'))).toBe('Non retenue (« Rejetée »).');
    const half = ITEMS.map((i) => (i.id === 'c1' ? { ...i, state: 'approuvee' } : i));
    const r3 = computeChangeImpacts(DEF, CONFIG, half).rows;
    const h3 = renderToStaticMarkup(createElement(S.OptionsCompareSection, { ctx: ctx(half), rows: r3, affects: AFFECTS, initial: ['c1', 'c2'] }));
    // Relance 1 (R2) : au conditionnel, jamais « non retenue » par déduction.
    expect(text(h3)).toContain('C1 est approuvée ; C2 reste « En instruction ». Si C2 était une autre option de la même demande, rejetez-la sur sa fiche pour garder la trace « non retenue ».');
    expect(text(cell(h3, 'decision', 'C2'))).toContain('« En instruction » : si c’est une autre option de la même demande que C1, rejetez-la sur sa fiche');
    expect(text(h3)).not.toContain('C2 non retenue');
    const twice = ITEMS.map((i) => (i.id === 'c1' || i.id === 'c2' ? { ...i, state: 'approuvee' } : i));
    const h4 = renderToStaticMarkup(createElement(S.OptionsCompareSection, { ctx: ctx(twice), rows: computeChangeImpacts(DEF, CONFIG, twice).rows, affects: AFFECTS, initial: ['c1', 'c2'] }));
    expect(text(h4)).toContain(S.COMPARE_BOTH);
    // Le geste reste offert pour rejeter C2 sur sa fiche ; plus aucun pour C1, retenue.
    expect(h3).toContain('aria-label="Ouvrir C2 pour décider"');
    expect(h3).not.toContain('aria-label="Ouvrir C1 pour décider"');
  });
});

describe('relance 1 : projet non modifiable, lecture en échec, lectures en cours, enveloppe sans droit', () => {
  it('projet non modifiable : aucune invitation à décider, la phrase le dit', () => {
    ready();
    const html = renderToStaticMarkup(
      createElement(S.OptionsCompareSection, { ctx: { ...(ctx() as object), project: { id: 'p1', status: 'closed', fields: {}, rev: 3 } } as never, rows, affects: AFFECTS, initial: ['c1', 'c2'] }),
    );
    expect(html).not.toContain('Ouvrir C1 pour décider');
    expect(html).not.toContain('Ouvrir C2 pour décider');
    // Relance 2 (R1) : aucune invitation à décider ni à rejeter dans la vue ; une seule phrase dit pourquoi.
    // La vue visible (la zone d'état, réservée aux lecteurs d'écran, annonce la même phrase une fois).
    const view = text(/data-changes="options-comparaison"[^]*?data-changes="options-etat"/.exec(html)![0]);
    expect(view).not.toMatch(/Décidez|transition « Approuver »|rejetez|À décider/);
    expect(view.split(S.COMPARE_READONLY).length - 1).toBe(1);
    expect(text(cell(html, 'decision', 'C1'))).toBe('« En instruction ».');
    // Relance 3 (R1) : jamais « l’option peut être décidée » à côté de « aucune décision n’est offerte ».
    expect(view).not.toContain('peut être décidée');
    expect(text(cell(html, 'manque', 'C2'))).toBe(S.NOTHING_MISSING_READONLY);
    // Une option approuvée, l'autre en attente : ni « rejetez-la », ni « Si C2 était… ».
    const half = ITEMS.map((i) => (i.id === 'c1' ? { ...i, state: 'approuvee' } : i));
    const h2 = renderToStaticMarkup(
      createElement(S.OptionsCompareSection, {
        ctx: { ...(ctx(half) as object), project: { id: 'p1', status: 'closed', fields: {}, rev: 3 } } as never,
        rows: computeChangeImpacts(DEF, CONFIG, half).rows,
        affects: AFFECTS,
        initial: ['c1', 'c2'],
      }),
    );
    const v2 = text(/data-changes="options-comparaison"[^]*?data-changes="options-etat"/.exec(h2)![0]);
    expect(v2).not.toMatch(/rejetez|Si C2 était|Décidez/);
    expect(v2).toContain('C1 est approuvée ; C2 reste « En instruction ».');
    expect(v2.split(S.COMPARE_READONLY).length - 1).toBe(1);
  });
  it('lecture en échec : le bandeau d’erreur commun, jamais une roue sans fin', () => {
    ready();
    failing = 'loadApproverLinks';
    const html = render(['c1', 'c2']);
    expect(text(html)).toContain('Lecture impossible : le fichier du projet est verrouillé.');
    // Annoncé une seule fois (le bandeau), pas une seconde par la zone d'état.
    expect(text(html).split('Lecture impossible').length - 1).toBe(1);
    expect(html).not.toContain('data-changes="options-comparaison"');
  });
  it('traces du report ou jours des personnes pas encore lus : aucune comparaison partielle', () => {
    ready();
    reportedLinks = undefined;
    expect(render(['c1', 'c2'])).not.toContain('data-changes="options-comparaison"');
  });
  it('enveloppe sans droit : dite « pour votre compte »', () => {
    ready();
    budgetRights = { report: true, unlink: true, remove: true, envelope: false };
    expect(text(cell(render(['c1', 'c2']), 'ecart', 'C2'))).toContain(S.ENVELOPE_NO_RIGHT_OPTION);
  });
});

describe('exemple recommandé (relance 1, R1)', () => {
  it('la matrice RACI de l’exemple couvre les demandes de changement : « A » désigne qui approuve', () => {
    expect((DEF.modules as { stakeholders: { raci: { activityTypes: string[] } } }).stakeholders.raci.activityTypes).toContain('changement');
  });
});

describe('accessible au clavier, aucune couleur seule', () => {
  it('listes étiquetées, boutons natifs nommés, tableau avec légende et en-têtes ; chaque état dit en mots', () => {
    ready();
    const html = render(['c1', 'c2']);
    expect(html).toContain('<label for="changes-option-A">Option A</label>');
    expect(html).toContain('<select id="changes-option-A"');
    expect(html).toContain('<label for="changes-option-B">Option B</label>');
    expect(html).toContain('aria-label="Ouvrir C1 pour décider"');
    expect(html).toContain('<button');
    expect(html).not.toMatch(/tabindex="-1"/);
    expect(html).toContain('<caption class="sr-only">Comparaison des options C1 et C2</caption>');
    expect(html).toContain('<th scope="col" data-option="C1">');
    expect(html).toContain('role="status"');
    // Aucune couleur seule : chaque option a sa décision en toutes lettres ; aucune classe de couleur dans la vue.
    expect(text(cell(html, 'decision', 'C1'))).toContain('À décider (« En instruction »)');
    const view = /data-changes="options-comparaison"[^]*$/.exec(html)![0];
    expect(view).not.toMatch(/text-(success|danger|warning)|badge-/);
    expect(text(html)).not.toContain('(s)');
    expect(text(html)).not.toMatch(/ProjectOS/);
  });
});

describe('lecture seule tant qu’aucune option n’est choisie', () => {
  it('le rendu n’appelle rien ; la section n’a aucun appel d’écriture (seul geste : ouvrir la fiche)', () => {
    ready();
    calls.length = 0;
    render(['c1', 'c2']);
    expect(calls).toEqual([]);
    const start = sectionSource.indexOf('Comparer deux options d\'une demande urgente');
    expect(start).toBeGreaterThan(0);
    const section = sectionSource.slice(start);
    expect(section).not.toMatch(/\bcall\(|rcall|applyReport|undoReport|items\.(update|create|transition|delete)|links\.(create|delete)|projects\.update/);
    // V1 locale sans droits (D-428) : la lecture des liens d'approbation est une simple lecture.
    expect(String(R.loadApproverLinks)).toContain('links.list');
  });
});
