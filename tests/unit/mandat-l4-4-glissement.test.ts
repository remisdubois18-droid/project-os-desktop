/**
 * Mandat D-288, tranche l4-4 (situation 10 ; S10-b en partie, S10-a) — simuler le glissement d'un élément amont et voir son effet sur les éléments
 * et jalons aval des autres projets, en lecture seule. Noyau pur : `simulateDependencySlip` (plan du Gantt appelé une seule fois sur tous les
 * éléments lus, fins par `projectEnd` sur des copies écrites par `writeSpan`), `slipCarriedLoad` (charge portée, lue dans la charge partagée).
 *
 * Situation 10 (données fictives) : le chantier « Réseau » tire la « Fibre » du lundi 14 au vendredi 18 décembre 2026 ; à « École Ferry », les
 * « Baies » (21 au 23), puis la « Recette des baies » (24), puis la réunion « Point d'étape » (jalon, 28) en dépendent ; un « Relevé » terminé dépend
 * aussi de la Fibre ; à « École Jaurès », le « Câblage » (11 au 15 janvier 2027) en dépend, avec de la marge. Jours de l'équipe : ceux de départ du
 * produit (lundi à vendredi, fériés de métropole : le vendredi 25 décembre est chômé).
 */
import { describe, expect, it } from 'vitest';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import type { Item, Project } from '../../src/core/contracts/entities';
import { simpleMethod as def } from '../../src/core/methods/builtin';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { createWorkCalendar, type WorkCalendar } from '../../src/core/domain/workdays';
import { SHIFT_MAX } from '../../src/core/domain/successor-shift';
import { dependencyConflicts, dependencyEnd, REPLACEMENT_END_LABEL, timedTaskOf } from '../../src/core/portfolio/dependencies';
import {
  SLIP_LOAD_AFTER_RULE,
  SLIP_NOTHING_WRITTEN,
  SLIP_RULES,
  SLIP_UNREAD,
  simulateDependencySlip,
  slipCarriedLoad,
  type SlipDays,
  type SlipInput,
  type SlipLinkInput,
  type SlipProjectInput,
  type SlipResult,
} from '../../src/core/portfolio/dependency-slip';

const TODAY = '2026-12-09';
const team = calendarFor(null, { team: null, people: [], project: null }).calendar;

const project = (id: string, name: string) => ({ id, name, status: 'active' }) as Project;
const RESEAU = project('p-reseau', 'Réseau');
const FERRY = project('p-ferry', 'École Ferry');
const JAURES = project('p-jaures', 'École Jaurès');

const item = (id: string, projectId: string, ref: string, title: string, typeKey: 'action' | 'reunion', fields: Record<string, string | number>, state?: string): Item =>
  ({
    id,
    projectId,
    typeKey,
    ref,
    title,
    state: state ?? (typeKey === 'action' ? 'a_faire' : 'planifiee'),
    fields,
    phase: null,
    rev: 1,
    deletedAt: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    createdBy: 'Camille',
    updatedAt: '2026-12-01T08:00:00.000Z',
    updatedBy: 'Camille',
  }) as unknown as Item;
const action = (id: string, projectId: string, ref: string, title: string, debut: string, echeance: string, extra: Record<string, string | number> = {}, state?: string) =>
  item(id, projectId, ref, title, 'action', { debut, echeance, ...extra }, state);

/** « `succ` dépend de `pred` », lien tenu par le projet de l'aval. */
let linkSeq = 0;
const dep = (succ: Item, pred: Item, extra: Partial<SlipLinkInput> = {}): SlipLinkInput => ({
  id: `lien-${++linkSeq}`,
  projectId: succ.projectId,
  pred: pred.id,
  succ: succ.id,
  createdAt: '2026-12-02T09:30:00.000Z',
  createdBy: 'Camille Martin',
  ...extra,
});

const teamDays = (items: readonly Item[], people: Record<string, WorkCalendar> = {}): Map<string, SlipDays> =>
  new Map(items.map((i) => [i.id, { calendar: people[String(i.fields.responsable ?? '')] ?? team, mention: null }]));
const projectInput = (p: Project, items: Item[], days: Map<string, SlipDays> | null = teamDays(items)): SlipProjectInput => ({ project: p, def, items, days });

function situation10() {
  const fibre = action('fibre', RESEAU.id, 'R-1', 'Fibre', '2026-12-14', '2026-12-18', { responsable: 'Marc', charge: 5 });
  const baies = action('baies', FERRY.id, 'F-1', 'Baies', '2026-12-21', '2026-12-23', { responsable: 'Claire', charge: 3 });
  const recette = action('recette', FERRY.id, 'F-2', 'Recette des baies', '2026-12-24', '2026-12-24', { responsable: 'Claire', charge: 1 });
  const point = item('point', FERRY.id, 'F-3', 'Point d’étape', 'reunion', { date_reunion: '2026-12-28' });
  const releve = action('releve', FERRY.id, 'F-4', 'Relevé des locaux', '2026-12-16', '2026-12-16', {}, 'terminee');
  const cablage = action('cablage', JAURES.id, 'J-1', 'Câblage', '2027-01-11', '2027-01-15', { responsable: 'Claire', charge: 3 });
  const links = [dep(baies, fibre), dep(recette, baies), dep(point, recette), dep(releve, fibre), dep(cablage, fibre)];
  const input: SlipInput = {
    startId: fibre.id,
    workdays: 3,
    projects: [projectInput(RESEAU, [fibre]), projectInput(FERRY, [baies, recette, point, releve]), projectInput(JAURES, [cablage])],
    links,
  };
  return { input, fibre, baies, recette, point, releve, cablage };
}

const ok = (r: SlipResult) => {
  if (r.status !== 'ok') throw new Error(`refusé : ${r.text}`);
  return r;
};
const projectOf = (r: SlipResult, name: string) => ok(r).projects.find((p) => p.projectName === name)!;
const moves = (r: SlipResult, name: string) => projectOf(r, name)?.moves.map((m) => [m.ref, m.role, m.days, m.after.start, m.after.end]) ?? [];

describe('mandat-l4-4 — situation 10 : la Fibre du Réseau glisse de 3 jours de travail', () => {
  it('avals des autres projets repoussés (week-end et 25 décembre traversés), jalon d’un bloc, élément terminé gardé, Jaurès non déplacé ; fins avant et après', () => {
    const s = situation10();
    const r = ok(simulateDependencySlip(s.input));
    // Fibre : 14-18 → 17-23 (3 jours de travail, week-end du 19-20 traversé).
    expect(r.start).toMatchObject({ ref: 'R-1', role: 'start', days: 3, before: { start: '2026-12-14', end: '2026-12-18' }, after: { start: '2026-12-17', end: '2026-12-23' } });
    expect(r.start.text).toBe('glissé de 3 jours de travail, du 17/12/2026 au 23/12/2026 (avant : du 14/12/2026 au 18/12/2026)');
    // Baies : doit commencer le jeudi 24 → +3 ; fin 23 → 24, (25 férié, 26-27 week-end), 28, 29.
    expect(moves(r, 'École Ferry')).toEqual([
      ['F-1', 'follower', 3, '2026-12-24', '2026-12-29'],
      ['F-2', 'follower', 3, '2026-12-30', '2026-12-30'],
      ['F-3', 'milestone', 2, '2026-12-30', '2026-12-30'],
    ]);
    expect(projectOf(r, 'École Ferry').moves[2]!.text).toBe('jalon repoussé de 2 jours de travail, le 30/12/2026 (avant : le 28/12/2026)');
    expect(projectOf(r, 'École Ferry').kept).toEqual([{ itemId: 'releve', ref: 'F-4', title: 'Relevé des locaux', text: 'terminé : non déplacé (ses dates réelles comptent), à vérifier' }]);
    // Jaurès : le Câblage a assez de marge ; le projet n'a ni élément repoussé ni élément gardé.
    expect(projectOf(r, 'École Jaurès')).toBeUndefined();
    const cablage = r.links.find((l) => l.succ?.ref === 'J-1')!;
    expect(cablage).toMatchObject({ outcome: 'margin', crossProject: true });
    expect(cablage.text).toMatch(/^non repoussé : la marge suffit \(\d+ jours de travail de marge après le glissement\)$/);
    // Fins de chaque projet, avant et après.
    expect([projectOf(r, 'Réseau').endBefore, projectOf(r, 'Réseau').endAfter]).toEqual(['2026-12-18', '2026-12-23']);
    expect([projectOf(r, 'École Ferry').endBefore, projectOf(r, 'École Ferry').endAfter]).toEqual(['2026-12-28', '2026-12-30']);
    expect(projectOf(r, 'École Ferry').endText).toBe('fin du projet : 28/12/2026 → 30/12/2026');
    expect(r.projects.map((p) => p.projectName)).toEqual(['Réseau', 'École Ferry']);
    expect(r.summary).toBe('R-1 Fibre glissé de 3 jours de travail : 3 éléments qui en dépendent sont repoussés (3 dans un autre projet).');
  });

  it('S10-a : source de chaque lien suivi (projet qui le tient, date, auteur, type) et son effet', () => {
    const r = ok(simulateDependencySlip(situation10().input));
    expect(r.links.map((l) => [l.pred.ref, l.succ?.ref ?? null, l.outcome, l.crossProject])).toEqual([
      ['R-1', 'F-1', 'moved', true],
      ['F-1', 'F-2', 'moved', false],
      ['F-2', 'F-3', 'moved', false],
      ['R-1', 'F-4', 'kept', true],
      ['R-1', 'J-1', 'margin', true],
    ]);
    expect(r.links[0]!.source).toBe('lien posé dans le projet École Ferry le 02/12/2026 par Camille Martin (fin → début, 0 j)');
    expect(r.links[4]!.source).toBe('lien posé dans le projet École Jaurès le 02/12/2026 par Camille Martin (fin → début, 0 j)');
    expect(r.links[0]!.text).toBe('repoussé de 3 jours de travail');
    expect(r.rules).toEqual([...SLIP_RULES]);
    expect(SLIP_RULES[0]).toBe(SLIP_NOTHING_WRITTEN);
    // Tranche l4-4b : la charge après le glissement est simulée ; sa règle est dite à la place de « non simulée ici ».
    expect(SLIP_RULES.at(-1)).toContain(SLIP_LOAD_AFTER_RULE);
  });

  it('chaîne transitive entre projets : Fibre → Baies (Ferry) → Mise en service (Jaurès) → Bascule (Jaurès)', () => {
    const s = situation10();
    const mes = action('mes', JAURES.id, 'J-2', 'Mise en service', '2026-12-30', '2026-12-31', { responsable: 'Paul' });
    const bascule = action('bascule', JAURES.id, 'J-3', 'Bascule', '2027-01-04', '2027-01-04');
    const input: SlipInput = {
      ...s.input,
      projects: [s.input.projects[0]!, s.input.projects[1]!, projectInput(JAURES, [s.cablage, mes, bascule])],
      links: [...s.input.links, dep(mes, s.baies), dep(bascule, mes)],
    };
    const r = ok(simulateDependencySlip(input));
    // 3 jours : les Baies finissent le mardi 29 ; la Mise en service commence le mercredi 30, premier jour de travail suivant : rien à repousser.
    // 5 jours : la chaîne va jusqu'à Jaurès.
    expect(moves(r, 'École Jaurès')).toEqual([]);
    const r5 = ok(simulateDependencySlip({ ...input, workdays: 5 }));
    // Fibre 21-28 (25 férié, week-end) ; Baies 29-31 ; Mise en service (1er janvier férié, week-end) 04-05/01 ; Bascule 06/01.
    expect(moves(r5, 'Réseau')).toEqual([['R-1', 'start', 5, '2026-12-21', '2026-12-28']]);
    expect(moves(r5, 'École Ferry')[0]).toEqual(['F-1', 'follower', 5, '2026-12-29', '2026-12-31']);
    expect(moves(r5, 'École Jaurès')).toEqual([
      ['J-2', 'follower', 2, '2027-01-04', '2027-01-05'],
      ['J-3', 'follower', 2, '2027-01-06', '2027-01-06'],
    ]);
    expect(r5.summary).toBe('R-1 Fibre glissé de 5 jours de travail : 5 éléments qui en dépendent sont repoussés (5 dans 2 autres projets).');
    expect([projectOf(r5, 'École Jaurès').endBefore, projectOf(r5, 'École Jaurès').endAfter]).toEqual(['2027-01-15', '2027-01-15']);
    expect(projectOf(r5, 'École Jaurès').endText).toBe('fin du projet inchangée (15/01/2027)');
  });

  it('jours d’une personne : Claire ne travaille ni le jeudi ni le vendredi ; les Baies glissent sur ses jours (comme une ligne du Gantt), la mention du repli est rendue', () => {
    const s = situation10();
    const claire = createWorkCalendar({ weekdays: [1, 2, 3] });
    const ferryItems = [s.baies, s.recette, s.point, s.releve];
    const days = teamDays(ferryItems, { Claire: claire });
    days.set(s.recette.id, { calendar: team, mention: 'jours de l’équipe : ceux de Claire ne sont pas lus' });
    const r = ok(simulateDependencySlip({ ...s.input, projects: [s.input.projects[0]!, projectInput(FERRY, ferryItems, days), s.input.projects[2]!] }));
    // Fibre finit le mercredi 23 ; Claire ne travaille ni le jeudi 24 ni le vendredi 25 : Baies commence le lundi 28.
    const baies = projectOf(r, 'École Ferry').moves[0]!;
    expect([baies.ref, baies.after.start]).toEqual(['F-1', '2026-12-28']);
    expect(projectOf(r, 'École Ferry').moves[1]!.mention).toBe('jours de l’équipe : ceux de Claire ne sont pas lus');
    expect(r.notes).toContain('jours de l’équipe : ceux de Claire ne sont pas lus');
  });

  it('élément non lu : le lien est dit « non consultable ici, à vérifier », sans titre, date, identifiant ni projet', () => {
    const s = situation10();
    // Le compte ne lit pas les Baies (élément absent des éléments lus de Ferry) : la chaîne s'arrête, rien n'est nommé.
    const input: SlipInput = { ...s.input, projects: [s.input.projects[0]!, projectInput(FERRY, [s.recette, s.point, s.releve]), s.input.projects[2]!] };
    const r = ok(simulateDependencySlip(input));
    const unread = r.links.find((l) => l.outcome === 'unread')!;
    expect(unread).toMatchObject({ succ: null, text: SLIP_UNREAD, source: 'lien posé par le projet de l’élément qui attend (fin → début, 0 j)' });
    expect(SLIP_UNREAD).toBe(`${REPLACEMENT_END_LABEL}, à vérifier`);
    expect(r.notes).toContain(`Un lien mène à un élément ${REPLACEMENT_END_LABEL} : il n’est ni nommé ni simulé, à vérifier.`);
    expect(moves(r, 'École Ferry')).toEqual([]);
    const text = JSON.stringify(r);
    for (const hidden of ['Baies', 'baies', 'F-1', '2026-12-21']) expect(text, hidden).not.toContain(hidden);
  });

  it('projet aux jours d’équipe non lus : ses éléments ne sont pas déplacés (aucun repli sur un autre calendrier), c’est dit', () => {
    const s = situation10();
    const input: SlipInput = { ...s.input, projects: [s.input.projects[0]!, projectInput(FERRY, [s.baies, s.recette, s.point, s.releve], null), s.input.projects[2]!] };
    const r = ok(simulateDependencySlip(input));
    expect(projectOf(r, 'École Ferry').moves).toEqual([]);
    expect(projectOf(r, 'École Ferry').kept.map((k) => [k.ref, k.text])).toEqual([
      ['F-1', 'jours de travail de l’équipe de son projet non lus : non déplacé (aucun repli sur un autre calendrier), à vérifier'],
      ['F-4', 'jours de travail de l’équipe de son projet non lus : non déplacé (aucun repli sur un autre calendrier), à vérifier'],
    ]);
    expect(projectOf(r, 'École Ferry').endText).toBe('fin du projet inchangée (28/12/2026)');
    // Départ dans un projet aux jours non lus : refus dit.
    const own = simulateDependencySlip({ ...s.input, projects: [projectInput(RESEAU, [s.fibre], null)] });
    expect(own).toMatchObject({ status: 'refused', text: 'Glissement non simulé : les jours de travail de l’équipe de son projet ne sont pas lus (aucun repli sur un autre calendrier).' });
  });

  it('aval supprimé : non déplacé, dit « supprimé » ; projets liés illisibles comptés, jamais nommés ; plafond dit', () => {
    const s = situation10();
    const gone = { ...s.baies, deletedAt: '2026-12-08T10:00:00.000Z' } as Item;
    const r = ok(simulateDependencySlip({ ...s.input, projects: [s.input.projects[0]!, projectInput(FERRY, [gone, s.recette, s.point, s.releve]), s.input.projects[2]!], failedProjects: 2, capped: 'projects' }));
    expect(projectOf(r, 'École Ferry').kept[0]).toMatchObject({ ref: 'F-1', text: 'supprimé : le lien vise un élément qui n’existe plus, à vérifier' });
    expect(r.notes).toContain('2 projets liés n’ont pas pu être lus : leurs éléments ne sont pas simulés, à vérifier.');
    expect(r.notes).toContain(`Plus de 30 projets liés : les projets au-delà ne sont pas lus ici ; leurs liens sont dits « ${SLIP_UNREAD} ».`);
  });
});

describe('mandat-l4-4 — refus dits, rien de simulé', () => {
  const refusal = (r: SlipResult) => (r.status === 'refused' ? r.text : null);

  it('départ terminé, annulé, sans dates, parent, inconnu ou non lu ; jours hors de 1 à 130', () => {
    const s = situation10();
    const withStart = (start: Item, extra: Item[] = []) => simulateDependencySlip({ ...s.input, startId: start.id, projects: [projectInput(RESEAU, [start, ...extra]), ...s.input.projects.slice(1)] });
    expect(refusal(withStart({ ...s.fibre, state: 'terminee' } as Item))).toBe('Glissement non simulé : l’élément de départ est terminé.');
    expect(refusal(withStart({ ...s.fibre, state: 'annulee' } as Item))).toBe('Glissement non simulé : l’élément de départ est annulé.');
    expect(refusal(withStart({ ...s.fibre, fields: { responsable: 'Marc' } } as Item))).toBe('Glissement non simulé : l’élément de départ n’a pas de dates.');
    const child = { ...action('sous', RESEAU.id, 'R-2', 'Soudure', '2026-12-15', '2026-12-16'), parentId: s.fibre.id } as Item;
    expect(refusal(withStart(s.fibre, [child]))).toBe('Glissement non simulé : l’élément de départ a des sous-éléments : sa période vient d’eux.');
    expect(refusal(simulateDependencySlip({ ...s.input, startId: 'inconnu' }))).toBe('Glissement non simulé : élément introuvable ou non lu par votre compte.');
    for (const n of [0, 131, 2.5, -3]) expect(refusal(simulateDependencySlip({ ...s.input, workdays: n })), String(n)).toBe('Glissement non simulé : le nombre de jours de travail va de 1 à 130.');
    expect(ok(simulateDependencySlip({ ...s.input, workdays: 130 })).start.days).toBe(130);
  });

  it('dépendances en boucle atteintes depuis le départ : refus, rien de simulé', () => {
    const s = situation10();
    const r = simulateDependencySlip({ ...s.input, links: [...s.input.links, dep(s.baies, s.recette)] });
    expect(refusal(r)).toBe('Glissement non simulé : l’élément de départ est pris dans une boucle de dépendances.');
  });

  it(`plus de ${SHIFT_MAX} éléments à repousser : refus, rien de simulé`, () => {
    const s = situation10();
    const chain: Item[] = [];
    for (let i = 0; i < SHIFT_MAX + 1; i += 1) chain.push(action(`c${i}`, FERRY.id, `F-${100 + i}`, `Étape ${i}`, '2026-12-21', '2026-12-21'));
    const links = [dep(chain[0]!, s.fibre), ...chain.slice(1).map((c, i) => dep(c, chain[i]!))];
    const r = simulateDependencySlip({ ...s.input, projects: [s.input.projects[0]!, projectInput(FERRY, chain)], links });
    expect(refusal(r)).toBe(`Glissement non simulé : plus de ${SHIFT_MAX} éléments seraient repoussés.`);
  });
});

describe('mandat-l4-4 — lecture pure et cohérence avec les conflits du portefeuille (L1-A)', () => {
  it('pureté : les éléments, les jours et les liens donnés sont identiques, octet pour octet, après la simulation ; deux appels, même résultat', () => {
    const s = situation10();
    const before = JSON.stringify(s.input, (_k, v) => (v instanceof Map ? [...v.keys()] : v));
    const a = simulateDependencySlip(s.input);
    const b = simulateDependencySlip(s.input);
    expect(JSON.stringify(s.input, (_k, v) => (v instanceof Map ? [...v.keys()] : v))).toBe(before);
    expect(a).toEqual(b);
    expect(s.baies.fields).toEqual({ debut: '2026-12-21', echeance: '2026-12-23', responsable: 'Claire', charge: 3 });
  });

  it('même règle que `dependencyConflicts` : chaque aval repoussé était en conflit avec la Fibre glissée, et ne l’est plus après ; le Câblage ne l’est jamais', () => {
    const s = situation10();
    const r = ok(simulateDependencySlip(s.input));
    const after = new Map([r.start, ...r.projects.flatMap((p) => p.moves)].map((m) => [m.itemId, m.after]));
    const all = new Map([s.fibre, s.baies, s.recette, s.point, s.releve, s.cablage].map((i) => [i.id, i]));
    const projectOfItem = (i: Item) => [RESEAU, FERRY, JAURES].find((p) => p.id === i.projectId)!;
    const timed = (i: Item) => {
      const t = timedTaskOf(i, def)!;
      const a = after.get(i.id);
      return a ? { ...t, start: t.milestone ? a.end! : a.start!, end: a.end! } : t;
    };
    for (const l of s.input.links.filter((x) => x.pred === s.fibre.id)) {
      const down = all.get(l.succ)!;
      const end = (i: Item) => dependencyEnd(i, def, projectOfItem(i));
      const fibreAfter = timed(s.fibre);
      const conflictsBefore = dependencyConflicts(end(down), end(s.fibre), TODAY, { up: fibreAfter, down: timedTaskOf(down, def), calendar: team });
      const conflictsAfter = dependencyConflicts(end(down), end(s.fibre), TODAY, { up: fibreAfter, down: timed(down), calendar: team });
      const outcome = r.links.find((x) => x.succ?.itemId === down.id)!.outcome;
      expect(conflictsAfter, down.title).toEqual([]);
      // Repoussé ⇔ en conflit de dates avec la Fibre glissée (règle du Gantt, L1-A) ; terminé : aucun conflit à arbitrer.
      expect(conflictsBefore.length > 0, down.title).toBe(outcome === 'moved');
    }
  });
});

describe('mandat-l4-4 — charge portée par les éléments déplacés (lue, jamais recalculée)', () => {
  it('somme des parts de chaque personne sur les éléments déplacés, puis la charge non planifiée ; rien pour les autres éléments', () => {
    const contribution = (itemId: string, load: number) => ({ projectId: FERRY.id, projectName: FERRY.name, itemId, ref: itemId, title: itemId, load });
    const shared = {
      period: 'week',
      includeClosed: false,
      groups: [
        {
          unit: 'j',
          periods: [],
          resources: [
            {
              resource: 'Claire',
              label: 'Claire',
              capacity: 4,
              cells: [
                { period: '2026-12-21', load: 3, overload: false, contributions: [contribution('baies', 2), contribution('autre', 1)] },
                { period: '2026-12-28', load: 2, overload: false, contributions: [contribution('baies', 1), contribution('recette', 1)] },
              ],
              total: 5,
              unscheduled: 0,
              overloadedPeriods: 0,
              byProject: [],
            },
            { resource: 'Paul', label: 'Paul', capacity: null, cells: [{ period: '2026-12-21', load: 2, overload: false, contributions: [contribution('autre', 2)] }], total: 2, unscheduled: 0, overloadedPeriods: 0, byProject: [] },
          ],
          unscheduled: [contribution('recette', 0.5)],
        },
      ],
      projects: [],
      alerts: [],
      nameWarnings: [],
      explanations: [],
    } as unknown as SharedWorkload;
    expect(slipCarriedLoad(shared, new Set(['baies', 'recette']))).toEqual([
      { unit: 'j', resource: 'Claire', load: 4, text: 'Claire : 4 j portés par les éléments déplacés' },
      { unit: 'j', resource: '', load: 0.5, text: 'Charge non planifiée : 0,5 j portés par les éléments déplacés' },
    ]);
    expect(slipCarriedLoad(shared, new Set(['inconnu']))).toEqual([]);
  });
});
