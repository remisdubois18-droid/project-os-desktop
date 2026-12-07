/**
 * MANDAT-AUTONOMIE, lot 1, tranche L1-A — le Gantt et le portefeuille appliquent **la même** règle de dépendance.
 *
 * Cas du mandat : deux tâches ordinaires A et B, calendrier du lundi au vendredi, dates comprises, lien fin → début sans décalage ;
 * A du lundi 7 au mardi 8 décembre 2026, B du mardi 8 au mercredi 9. Avant la tranche : le Gantt signalait un jour de retard et le
 * portefeuille aucun conflit. Règle partagée (`dependencyGap`, `link-timing.ts`) : B doit commencer le premier jour de travail après
 * la fin de A ; B au mardi 8 = 1 jour de retard dans les deux vues, B au mercredi 9 = aucun conflit.
 *
 * Le Gantt est calculé comme l'écran le calcule (`buildGanttModel`, puis `criticalPath` avec le calendrier de chaque ligne) ; le
 * portefeuille comme le service le calcule (`buildEdges`, calendrier de chaque extrémité donné par le contexte).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DependencyOverview } from '../../src/core/contracts/api/portfolio';
import type { Item, Link, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { MASKED_ITEM_LABEL, MASKED_PROJECT_LABEL, maskDependencyOverview } from '../../src/core/access/masking';
import { criticalPath } from '../../src/core/domain/critical-path';
import { dependencyGap, isMilestoneType } from '../../src/core/domain/link-timing';
import { createWorkCalendar, type WorkCalendar } from '../../src/core/domain/workdays';
import { buildEdges, DEPENDENCY_RULES, dependencyConflicts, type EdgeContext } from '../../src/core/portfolio/dependencies';
import { buildGanttModel, isMilestoneType as ganttMilestoneType } from '../../src/renderer/features/projects/gantt/gantt-model';

const TODAY = '2026-12-07';
const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
/** Paule travaille du lundi au samedi. */
const paule = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6] });
const people = new Map<string, WorkCalendar>([['Paule', paule]]);

const def = {
  objectTypes: [
    { key: 'tache', label: 'Tâche', traits: [], fields: [], roles: { start: 'debut', due: 'echeance', assignee: 'qui' }, workflow: 'wf' },
    { key: 'jalon', label: 'Jalon', traits: ['milestone'], fields: [], roles: { date: 'le' }, workflow: 'wf' },
    { key: 'decision', label: 'Décision', traits: [], fields: [], roles: { date: 'le' }, workflow: 'wf' },
  ],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', label: 'À faire', category: 'todo' }, { key: 'fini', label: 'Terminé', category: 'done' }] }],
  phases: [],
} as unknown as MethodDefinition;
const projectP = { id: 'p', name: 'Alpha', status: 'active' } as Project;
const projectQ = { id: 'q', name: 'Bêta', status: 'active' } as Project;

const tache = (id: string, debut: string | null, echeance: string | null, extra: { qui?: string; projectId?: string } = {}): Item =>
  ({
    id,
    projectId: extra.projectId ?? 'p',
    typeKey: 'tache',
    ref: `R-${id}`,
    title: `Tâche ${id}`,
    state: 'afaire',
    fields: { ...(debut ? { debut } : {}), ...(echeance ? { echeance } : {}), ...(extra.qui ? { qui: extra.qui } : {}) },
    phase: null,
    rev: 1,
    deletedAt: null,
  }) as unknown as Item;
const dated = (id: string, typeKey: 'jalon' | 'decision', le: string): Item =>
  ({ id, projectId: 'p', typeKey, ref: `J-${id}`, title: `Jalon ${id}`, state: 'afaire', fields: { le }, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
/** « `succ` dépend de `pred` » (lien `depends_on` : `fromId` = aval, `toId` = amont). */
const dep = (succ: string, pred: string, extra: Partial<Link> = {}): Link =>
  ({ id: `l-${succ}-${pred}`, projectId: 'p', fromId: succ, toId: pred, kind: 'depends_on', createdAt: '2026-12-01T08:00:00Z', createdBy: 'Camille', ...extra }) as Link;

/** Le Gantt, comme l'écran : modèle, calendrier de chaque ligne (personne en charge, sinon l'équipe), chemin critique. */
function gantt(items: Item[], links: Link[], team: WorkCalendar | null = week) {
  const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links, phases: null });
  return criticalPath({ tasks: model.cpmTasks.map((t) => ({ ...t, calendar: (t.assignee ? people.get(t.assignee) : undefined) ?? null })), links: model.cpmLinks, calendar: team });
}
const ganttLate = (items: Item[], links: Link[]) => gantt(items, links).lateLinks.map((l) => [l.succ, l.pred, l.days]);

/** Le portefeuille, comme le service : calendrier de chaque extrémité (personne en charge, sinon l'équipe ; `null` : jours illisibles). */
function ctxOf(items: Item[], calendarOf: EdgeContext['calendarOf'] = (f) => (f.item.fields.qui ? (people.get(String(f.item.fields.qui)) ?? week) : week)): EdgeContext {
  const byId = new Map(items.map((i) => [i.id, i]));
  return { item: (id) => (byId.has(id) ? { item: byId.get(id)!, def, project: byId.get(id)!.projectId === 'q' ? projectQ : projectP } : null), calendarOf };
}
const portfolio = (items: Item[], links: Link[], ctx = ctxOf(items), today = TODAY) => buildEdges(links, ctx, today);
const kinds = (items: Item[], links: Link[], ctx = ctxOf(items), today = TODAY) => portfolio(items, links, ctx, today).map((e) => e.conflicts.map((c) => c.kind));

describe('cas du mandat : A du 7 au 8 décembre 2026, B du 8 au 9, fin → début sans décalage', () => {
  const a = tache('a', '2026-12-07', '2026-12-08');
  const b = tache('b', '2026-12-08', '2026-12-09');

  it('le Gantt signale 1 jour de retard sur la dépendance', () => {
    expect(ganttLate([a, b], [dep('b', 'a')])).toEqual([['b', 'a', 1]]);
  });

  it('le portefeuille signale le même conflit, avec le même nombre de jours', () => {
    const [edge] = portfolio([a, b], [dep('b', 'a')]);
    expect(edge!.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
    expect(edge!.conflicts[0]!.message).toBe(
      'L’aval R-b « Tâche b » commence le 08/12/2026, jour où finit l’amont R-a « Tâche a » (08/12/2026) : les dates étant comprises, il ne peut commencer que le premier jour de travail suivant (1 jour de travail de retard).',
    );
  });

  it('B au mercredi 9 : début valide, aucun conflit dans les deux vues', () => {
    const b9 = tache('b', '2026-12-09', '2026-12-09');
    expect(ganttLate([a, b9], [dep('b', 'a')])).toEqual([]);
    expect(kinds([a, b9], [dep('b', 'a')])).toEqual([[]]);
  });

  it('la règle partagée elle-même : écart −1 pour B au 8, 0 pour B au 9', () => {
    const A = { start: '2026-12-07', end: '2026-12-08', milestone: false };
    expect(dependencyGap({}, A, week, { start: '2026-12-08', end: '2026-12-09', milestone: false }, week)).toBe(-1);
    expect(dependencyGap({}, A, week, { start: '2026-12-09', end: '2026-12-09', milestone: false }, week)).toBe(0);
  });
});

describe('jours chômés', () => {
  const a = tache('a', '2026-12-10', '2026-12-11'); // jeudi → vendredi
  it('A finit un vendredi : B au lundi est valide, B au vendredi est en retard d’un jour (les deux vues)', () => {
    const lundi = tache('b', '2026-12-14', '2026-12-15');
    const vendredi = tache('b', '2026-12-11', '2026-12-15');
    expect(ganttLate([a, lundi], [dep('b', 'a')])).toEqual([]);
    expect(kinds([a, lundi], [dep('b', 'a')])).toEqual([[]]);
    expect(ganttLate([a, vendredi], [dep('b', 'a')])).toEqual([['b', 'a', 1]]);
    expect(kinds([a, vendredi], [dep('b', 'a')])).toEqual([['upstream_after_start']]);
  });

  it('B au samedi après un A du vendredi : aucun jour de travail perdu, aucun conflit', () => {
    const samedi = tache('b', '2026-12-12', '2026-12-15');
    expect(ganttLate([a, samedi], [dep('b', 'a')])).toEqual([]);
    expect(kinds([a, samedi], [dep('b', 'a')])).toEqual([[]]);
  });

  it('A noté jusqu’au dimanche, B au samedi : les jours en cause sont chômés, aucun conflit (avant : conflit au portefeuille seul)', () => {
    const aDimanche = tache('a', '2026-12-10', '2026-12-13');
    const samedi = tache('b', '2026-12-12', '2026-12-15');
    expect(ganttLate([aDimanche, samedi], [dep('b', 'a')])).toEqual([]);
    expect(kinds([aDimanche, samedi], [dep('b', 'a')])).toEqual([[]]);
  });

  it('échéance de l’amont après le début de l’aval : conflit dans les deux vues, texte d’avant inchangé', () => {
    const tot = tache('b', '2026-12-09', '2026-12-15'); // mercredi 9, A finit vendredi 11 : 3 jours (9, 10, 11)
    expect(ganttLate([a, tot], [dep('b', 'a')])).toEqual([['b', 'a', 3]]);
    const [edge] = portfolio([a, tot], [dep('b', 'a')]);
    expect(edge!.conflicts.map((c) => c.message)).toEqual(['L’échéance de l’amont R-a « Tâche a » (11/12/2026) dépasse le début de l’aval R-b « Tâche b » (09/12/2026).']);
  });

  it('amont noté sans échéance qui finit après le début de l’aval : texte qui ne parle pas d’échéance', () => {
    const debutSeul = tache('a', '2026-12-11', null);
    const b = tache('b', '2026-12-09', '2026-12-15');
    expect(ganttLate([debutSeul, b], [dep('b', 'a')])).toEqual([['b', 'a', 3]]);
    expect(portfolio([debutSeul, b], [dep('b', 'a')])[0]!.conflicts.map((c) => c.message)).toEqual([
      'L’amont R-a « Tâche a » finit le 11/12/2026, après le début de l’aval R-b « Tâche b » (09/12/2026) : 3 jours de travail de retard.',
    ]);
  });
});

describe('calendrier individuel (calendrier du lien : celui du prédécesseur pour « fin → début, 0 jour »)', () => {
  // A finit le samedi 12 ; B commence le samedi 12.
  it('A confiée à Paule (qui travaille le samedi) : 1 jour de retard dans les deux vues', () => {
    const a = tache('a', '2026-12-10', '2026-12-12', { qui: 'Paule' });
    const b = tache('b', '2026-12-12', '2026-12-15');
    expect(ganttLate([a, b], [dep('b', 'a')])).toEqual([['b', 'a', 1]]);
    expect(kinds([a, b], [dep('b', 'a')])).toEqual([['upstream_after_start']]);
  });

  it('A sans responsable (jours de l’équipe), B confiée à Paule : le samedi est chômé pour le lien, aucun conflit', () => {
    const a = tache('a', '2026-12-10', '2026-12-12');
    const b = tache('b', '2026-12-12', '2026-12-15', { qui: 'Paule' });
    expect(ganttLate([a, b], [dep('b', 'a')])).toEqual([]);
    expect(kinds([a, b], [dep('b', 'a')])).toEqual([[]]);
  });

  it('dépendance entre deux projets : le calendrier de l’amont (son responsable, sinon son projet) décide', () => {
    const a = tache('a', '2026-12-10', '2026-12-12', { qui: 'Paule', projectId: 'q' });
    const b = tache('b', '2026-12-12', '2026-12-15');
    const edge = portfolio([a, b], [dep('b', 'a')])[0]!;
    expect(edge.crossProject).toBe(true);
    expect(edge.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
    // Le calendrier vient du contexte : une équipe de l'amont qui travaille le samedi suffit aussi.
    const seen: string[] = [];
    portfolio([a, b], [dep('b', 'a')], ctxOf([a, b], (f) => (seen.push(f.item.id), week)));
    expect(seen).toContain('a');
  });
});

describe('jalons (règle de link-timing : un jalon est au soir de sa date, predSide/succSide)', () => {
  it('jalon amont le 8 : B au 8 est en retard d’un jour, B au 9 est valide (les deux vues)', () => {
    const j = dated('j', 'jalon', '2026-12-08');
    const b8 = tache('b', '2026-12-08', '2026-12-09');
    const b9 = tache('b', '2026-12-09', '2026-12-10');
    expect(ganttLate([j, b8], [dep('b', 'j')])).toEqual([['b', 'j', 1]]);
    expect(kinds([j, b8], [dep('b', 'j')])).toEqual([['upstream_after_start']]);
    expect(ganttLate([j, b9], [dep('b', 'j')])).toEqual([]);
    expect(kinds([j, b9], [dep('b', 'j')])).toEqual([[]]);
  });

  it('jalon aval le jour où finit l’amont : même instant, aucun conflit ; la veille : 1 jour de retard', () => {
    const a = tache('a', '2026-12-07', '2026-12-08');
    const j8 = dated('j', 'jalon', '2026-12-08');
    const j7 = dated('j', 'jalon', '2026-12-07');
    expect(ganttLate([a, j8], [dep('j', 'a')])).toEqual([]);
    expect(kinds([a, j8], [dep('j', 'a')])).toEqual([[]]);
    expect(ganttLate([a, j7], [dep('j', 'a')])).toEqual([['j', 'a', 1]]);
    expect(kinds([a, j7], [dep('j', 'a')])).toEqual([['upstream_after_due']]);
  });

  it('type à seule date (décision) : jalon pour les deux vues', () => {
    expect(isMilestoneType(def, 'decision')).toBe(true);
    const d = dated('d', 'decision', '2026-12-08');
    const b8 = tache('b', '2026-12-08', '2026-12-09');
    expect(ganttLate([d, b8], [dep('b', 'd')])).toEqual([['b', 'd', 1]]);
    expect(kinds([d, b8], [dep('b', 'd')])).toEqual([['upstream_after_start']]);
  });

  it('reconnaissance d’un jalon : la même que celle du Gantt', () => {
    const more = {
      ...def,
      objectTypes: [
        ...def.objectTypes,
        { key: 'mixte', label: 'Mixte', traits: [], fields: [], roles: { date: 'le', due: 'echeance' }, workflow: 'wf' },
        { key: 'marque', label: 'Marque', traits: ['milestone'], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' },
        { key: 'note', label: 'Note', traits: [], fields: [], roles: {}, workflow: 'wf' },
      ],
    } as unknown as MethodDefinition;
    for (const key of ['tache', 'jalon', 'decision', 'mixte', 'marque', 'note', 'inconnu']) expect([key, isMilestoneType(more, key)]).toEqual([key, ganttMilestoneType(more, key)]);
  });
});

describe('informations manquantes : jamais de faux conflit', () => {
  const a = tache('a', '2026-12-07', '2026-12-08');
  const b = tache('b', '2026-12-08', '2026-12-09');

  it('amont ou aval sans aucune date : aucun retard, aucun conflit de dates (les deux vues)', () => {
    const sansDates = tache('a', null, null);
    expect(ganttLate([sansDates, b], [dep('b', 'a')])).toEqual([]);
    expect(gantt([sansDates, b], [dep('b', 'a')]).excludedTasks).toEqual([{ id: 'a', reason: 'no_dates' }]);
    expect(kinds([sansDates, b], [dep('b', 'a')])).toEqual([[]]);
    expect(kinds([a, tache('b', null, null)], [dep('b', 'a')])).toEqual([[]]);
  });

  it('une seule date : la période du Gantt (un jour), la même dans les deux vues', () => {
    const debutSeul = tache('b', '2026-12-08', null);
    expect(ganttLate([a, debutSeul], [dep('b', 'a')])).toEqual([['b', 'a', 1]]);
    expect(kinds([a, debutSeul], [dep('b', 'a')])).toEqual([['upstream_after_start']]);
    const echeanceSeule = tache('b', null, '2026-12-08');
    expect(ganttLate([a, echeanceSeule], [dep('b', 'a')])).toEqual([['b', 'a', 1]]);
    expect(kinds([a, echeanceSeule], [dep('b', 'a')])).toEqual([['upstream_after_due']]);
  });

  it('jours de travail illisibles (calendrier inconnu) : dates non comparées ; l’amont en retard reste signalé', () => {
    const ctx = ctxOf([a, b], () => null);
    expect(kinds([a, b], [dep('b', 'a')], ctx)).toEqual([[]]);
    expect(kinds([a, b], [dep('b', 'a')], ctx, '2026-12-09')).toEqual([['upstream_overdue']]);
    // Le Gantt, sans jours de l'équipe, ne calcule rien non plus.
    expect(gantt([a, b], [dep('b', 'a')], null)).toMatchObject({ status: 'no_calendar', lateLinks: [] });
  });

  it('sans contexte de calendrier (lecture directe) : jours de départ (lundi à vendredi), même règle', () => {
    const plain = ctxOf([a, b], undefined);
    delete (plain as { calendarOf?: unknown }).calendarOf;
    expect(kinds([a, b], [dep('b', 'a')], plain)).toEqual([['upstream_after_start']]);
    const ends = portfolio([a, b], [dep('b', 'a')], plain)[0]!;
    expect(dependencyConflicts(ends.downstream, ends.upstream, TODAY).map((c) => c.kind)).toEqual(['upstream_after_start']);
  });
});

describe('informations partiellement accessibles', () => {
  const a = tache('a', '2026-12-07', '2026-12-08');
  const b = tache('b', '2026-12-08', '2026-12-09');
  const overview = (edges = portfolio([a, b], [dep('b', 'a')])): DependencyOverview => ({ today: TODAY, projectId: 'p', edges, conflictCount: 1, rules: [] });

  it('amont masqué (même projet) : conflit signalé, sans titre, référence, date ni projet de l’amont', () => {
    const masked = maskDependencyOverview(overview(), (e) => e.itemId !== 'a');
    const edge = masked.edges[0]!;
    expect(edge.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
    expect(edge.conflicts[0]!.message).toBe(`Conflit de dépendance avec un ${MASKED_ITEM_LABEL}.`);
    expect(edge.upstream).toMatchObject({ title: MASKED_ITEM_LABEL, projectName: MASKED_PROJECT_LABEL, start: null, due: null });
    const text = JSON.stringify(edge);
    expect(text).not.toContain('Tâche a');
    expect(text).not.toContain('R-a');
    expect(text).not.toContain('2026-12-07');
    expect(text).not.toContain('08/12/2026');
    expect(masked.conflictCount).toBe(1);
  });

  it('amont d’un autre projet non lu (extrémité réduite) : ni date ni nom de projet ; aucune date comparée sur des dates non lues', () => {
    const aq = tache('a', '2026-12-07', '2026-12-08', { projectId: 'q' });
    const reduced = maskDependencyOverview(overview(portfolio([aq, b], [dep('b', 'a')])), (e) => e.itemId !== 'a');
    const edge = reduced.edges[0]!;
    expect(edge.upstream).toMatchObject({ projectName: MASKED_PROJECT_LABEL, start: null, due: null, nature: 'replacement' });
    expect(JSON.stringify(edge.upstream)).not.toMatch(/2026-12-0[78]|Bêta/);
    expect(JSON.stringify(edge.conflicts)).not.toMatch(/2026|Bêta/);
    expect(edge.conflicts).toEqual([]);
  });
});

describe('liens typés : règle propre conservée (dates contrôlées dans le Gantt du projet)', () => {
  const a = tache('a', '2026-12-07', '2026-12-08');
  const b = tache('b', '2026-12-08', '2026-12-09');
  it('début → début, fin → fin, décalage : aucun conflit de dates au portefeuille ; le Gantt applique sa règle de type', () => {
    expect(kinds([a, b], [dep('b', 'a', { dependencyType: 'ss' })])).toEqual([[]]);
    expect(kinds([a, b], [dep('b', 'a', { lagDays: 2 })])).toEqual([[]]);
    expect(ganttLate([a, b], [dep('b', 'a', { dependencyType: 'ss' })])).toEqual([]);
    expect(ganttLate([a, b], [dep('b', 'a', { lagDays: 2 })])).toEqual([['b', 'a', 3]]);
  });
});

describe('texte affiché : quels jours comptent pour un lecteur aux droits partiels', () => {
  // Le serveur (`edgeContext`, portfolio/service.ts) ne compte sur les jours d'une personne que pour qui les lit (`workcal.people`) ou pour elle-même ;
  // un projet tenu par un prêt compte sur les jours portés. La règle affichée et le guide le disent.
  it('règle sous la vue des dépendances et guide « Portefeuille »', () => {
    const rule = DEPENDENCY_RULES.find((r) => r.startsWith('Conflit signalé'))!;
    expect(rule).toContain('sur les jours de travail du responsable de l’amont si votre compte peut lire ses jours, sinon ceux de son équipe ; pour un projet tenu par un prêt, ceux que porte le prêt ;');
    const guide = readFileSync(join(__dirname, '../../docs/guide/07-portefeuille.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain('en jours de travail du responsable de l’amont si votre compte peut lire ses jours (sinon en jours de l’équipe ; pour un projet tenu par un prêt, en jours portés par le prêt)');
  });
});
