/** D-572 à D-574 (UC-17, UC-19, UC-09) : suites d'une décision, suivi des demandes de changement, suivi des livrables, réglages du Studio. */
import { describe, expect, it } from 'vitest';
import { resolveChangesConfig } from '../../src/core/changes/config';
import { changeEffect, changeFollowUps, envelopeOutlook, sortChanges } from '../../src/core/changes/follow-up';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import type { Item, Link } from '../../src/core/contracts/entities';
import { decisionActionDraft, decisionAlert, decisionCounts, decisionReviewDeadlines, filterDecisions, itemDecisionEntries, replacementDraft, sortDecisions } from '../../src/core/decisions';
import { resolveDeliverablesConfig } from '../../src/core/deliverables/config';
import { deliverableCounts, deliverableMove, deliverableRows, reserveDrafts, reserveTypeKey } from '../../src/core/deliverables/follow-up';
import { changesTables } from '../../src/core/documents/register-print';
import { phasesMethod as def, simpleMethod } from '../../src/core/methods/builtin';
import { computeRaidOverview, raidBlockOf, resolveRaidConfig, setDecisionReason, validateRaidConfig } from '../../src/core/raid';
import { reserveLines } from '../../src/core/quality/reserve-follow';
import { setDecisionField } from '../../src/core/raid/edit';
import { deliverablesToAccept } from '../../src/core/deliverables/for-acceptor';
import { resolveFinanceConfig } from '../../src/core/finance/config';
import { compareBaseline, snapshotItems } from '../../src/core/domain/baselines';
import { actualEndRows } from '../../src/core/changes/actual-ends';
import { computeReminders } from '../../src/core/reminders/compute';
import { referenceSpans } from '../../src/core/domain/reference-spans';
import { isMilestoneType } from '../../src/core/domain/link-timing';
import { planningSpan } from '../../src/core/domain/workday-spans';
import { planSpan } from '../../src/renderer/features/projects/gantt/gantt-model';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { searchFacts } from '../../src/core/domain/search-filters';

const TODAY = '2026-06-15';
let n = 0;
const item = (typeKey: string, state: string, fields: Item['fields'] = {}, over: Partial<Item> = {}): Item => {
  n++;
  return {
    id: `i${n}`, projectId: 'p', typeKey, ref: `X-${n}`, seq: n, title: `Élément ${n}`, state, fields, phase: null, origin: { kind: 'manual' },
    createdAt: '2026-06-05T10:00:00.000Z', createdBy: 'A', updatedAt: '2026-06-05T10:00:00.000Z', updatedBy: 'A', deletedAt: null, rev: 1, ...over,
  } as Item;
};
const link = (from: Item, to: Item, kind: string): Link => ({ id: `${from.id}-${to.id}`, projectId: 'p', fromId: from.id, toId: to.id, kind }) as Link;
const entries = (items: Item[], links: Link[] = []) => itemDecisionEntries(def, 'p', items, links);

describe('décisions', () => {
  it('en retard, bientôt, à relire ; rien pour une décision abandonnée ou remplacée', () => {
    const late = item('decision', 'a_instruire', { date_limite: '2026-06-12' });
    const soon = item('decision', 'a_instruire', { date_limite: TODAY });
    const far = item('decision', 'a_instruire', { date_limite: '2026-09-01' });
    const review = item('decision', 'prise', { date_revue: '2026-06-10' });
    const dropped = item('decision', 'abandonnee', { date_limite: '2026-06-01' });
    const old = item('decision', 'prise', { date_revue: '2026-06-01' });
    const next = item('decision', 'prise');
    const all = entries([far, late, soon, review, dropped, old, next], [link(next, old, 'supersedes')]);
    const alert = (i: Item) => decisionAlert(all.find((e) => e.ref === i.ref)!, TODAY);
    expect(alert(late)).toEqual({ kind: 'late', days: 3 });
    expect(alert(soon)).toEqual({ kind: 'soon', days: 0 });
    expect(alert(review)).toEqual({ kind: 'review', days: 5 });
    for (const i of [far, dropped, old, next]) expect(alert(i)).toBeNull();
    expect(decisionCounts(all, TODAY)).toEqual({ pending: 3, late: 1, review: 1 });
    expect(sortDecisions(all).slice(0, 3).map((e) => e.ref)).toEqual([late.ref, soon.ref, far.ref]);
    expect(filterDecisions(all, { alert: 'late', today: TODAY }).map((e) => e.ref)).toEqual([late.ref]);
  });

  it('la date limite se lit partout pareil : registre, tableau de bord, rappels, RAID, recherche', () => {
    const late = item('decision', 'a_instruire', { date_limite: '2026-06-12', date_decision: '2026-06-30' });
    const next = item('decision', 'a_instruire', { date_limite: '2026-07-30' });
    const taken = item('decision', 'prise', { date_limite: '2026-06-01', date_decision: '2026-06-04' });
    const items = [late, next, taken];
    const board = computeCockpit(def, items, TODAY);
    expect(board.overdue.map((e) => [e.id, e.date])).toEqual([[late.id, '2026-06-12']]);
    expect(board.pendingDecisions.map((e) => [e.id, e.date])).toEqual([[late.id, '2026-06-12'], [next.id, '2026-07-30']]);
    const { groups } = computeReminders([{ id: 'p', name: 'P', definition: def, items }], TODAY);
    expect(groups.flatMap((g) => g.lines.map((l) => [g.key, l.itemId, l.date]))).toEqual([['overdue', late.id, '2026-06-12'], ['decisions', next.id, '2026-07-30']]);
    expect(searchFacts(def, late, TODAY)).toMatchObject({ late: true, due: '2026-06-12' });
    // Prise : le jour de la décision, et aucun retard.
    const raid = computeRaidOverview(def, resolveRaidConfig(def), items, { scope: 'all', sort: 'ref' }).sections.find((s) => s.key === 'decisions')!;
    expect(raid.rows.map((r) => r.date)).toEqual(['2026-06-12', '2026-07-30', '2026-06-04']);
    expect(entries(items).map((e) => decisionAlert(e, TODAY)?.kind ?? null)).toEqual(['late', null, null]);
  });

  it('au planning, une décision reste un seul jour : le sien, sinon sa date limite', () => {
    const both = item('decision', 'a_instruire', { date_limite: '2026-06-30', date_decision: '2026-06-12' });
    const limit = item('decision', 'a_instruire', { date_limite: '2026-06-30' });
    expect(planningSpan(def, both)).toEqual({ start: '2026-06-12', end: '2026-06-12' });
    expect(planningSpan(def, limit)).toEqual({ start: '2026-06-30', end: '2026-06-30' });
    expect(isMilestoneType(def, 'decision')).toBe(true);
    // Référence prise, rien n'a changé : la même période, aucun faux écart.
    expect(referenceSpans(compareBaseline(def, snapshotItems(def, [both]), [both]), [both]).get(both.id)).toEqual(planningSpan(def, both));
    // Déplacer écrit la date montrée, jamais l'autre.
    expect(planSpan(def, both, { start: '2026-06-15', end: '2026-06-15' })).toMatchObject({ ok: true, fields: { date_decision: '2026-06-15' } });
    expect(planSpan(def, limit, { start: '2026-07-01', end: '2026-07-01' })).toMatchObject({ ok: true, fields: { date_limite: '2026-07-01' } });
  });

  it('projet clôturé : la décision reste écrite, sans retard ni compte', () => {
    const closed = entries([item('decision', 'a_instruire', { date_limite: '2026-06-12' }), item('decision', 'prise', { date_revue: '2026-06-01' })]).map((e) => ({ ...e, closed: true as const }));
    expect(closed.map((e) => decisionAlert(e, TODAY))).toEqual([null, null]);
    expect(decisionCounts(closed, TODAY)).toEqual({ pending: 0, late: 0, review: 0 });
    const [open] = entries([item('decision', 'a_instruire')]);
    expect(sortDecisions([...closed, open!])[0]).toBe(open);
  });

  it('un remplacement abandonné ne compte pas ; une décision sans suite garde la forme d’avant', () => {
    const old = item('decision', 'prise');
    const next = item('decision', 'abandonnee');
    const [a] = entries([old, next], [link(next, old, 'supersedes')]);
    expect(a).not.toHaveProperty('followUp');
  });

  it('actions reliées, brouillons d’action et de remplacement', () => {
    const d = item('decision', 'prise', { consequences: 'Former l’équipe' });
    const done = item('action', 'terminee');
    const gone = item('action', 'annulee');
    const [e] = entries([d, done, gone], [link(done, d, 'relates'), link(gone, d, 'relates')]);
    expect(e!.followUp!.actions).toEqual([{ id: done.id, ref: done.ref, title: done.title, done: true }]);
    expect(decisionActionDraft(def, e!)!.fields.description).toContain('Former l’équipe');
    expect(replacementDraft(def, e!, 'decision')!.title).toBe(d.title);
  });

  it('rappel des décisions prises à relire, jamais des autres', () => {
    const near = item('decision', 'prise', { date_revue: '2026-06-16' });
    const items = [near, item('decision', 'prise', { date_revue: '2026-12-01' }), item('decision', 'a_instruire', { date_revue: '2026-06-16' })];
    expect(decisionReviewDeadlines(def, items, TODAY, null).map((d) => d.item.id)).toEqual([near.id]);
    // Remplacée : elle ne se relit plus. Remplacement encore à l'étude : le rappel reste.
    const taken = item('decision', 'prise');
    const open = item('decision', 'a_instruire');
    expect(decisionReviewDeadlines(def, [near, taken], TODAY, null, [link(taken, near, 'supersedes')])).toEqual([]);
    expect(decisionReviewDeadlines(def, [near, open], TODAY, null, [link(open, near, 'supersedes')])).toHaveLength(1);
  });

  it('« pourquoi » vide : la description reste la raison montrée', () => {
    expect(entries([item('decision', 'prise', { description: 'Moins cher' })])[0]!.reason).toBe('Moins cher');
    expect(entries([item('decision', 'prise', { description: 'Moins cher', motif: 'Prêt à temps' })])[0]!.reason).toBe('Prêt à temps');
  });

  it('un type qui exige une information inconnue ne propose pas le geste ; une description courte est bornée', () => {
    const m = structuredClone(def);
    const action = m.objectTypes.find((t) => t.key === 'action')!;
    action.fields.find((f) => f.key === 'description')!.type = 'text';
    const e = { ref: 'D-1', title: 'T', followUp: { consequences: 'x'.repeat(900) } } as never;
    expect(decisionActionDraft(m, e)!.fields.description).toHaveLength(500);
    for (const t of m.objectTypes) if (t.traits.includes('action')) t.fields.push({ key: 'exige', label: 'Exigé', type: 'text', required: true });
    expect(decisionActionDraft(m, e)).toBeNull();
  });

  it('changer le champ du « pourquoi » garde les autres réglages (défaut corrigé)', () => {
    const cfg = (m: typeof def) => raidBlockOf(m).decisions?.[0];
    expect(cfg(setDecisionReason(def, 'decision', 'description'))).toMatchObject({ reasonField: 'description', reviewField: 'date_revue' });
    // La date limite est l'échéance du type : une seule date pour le registre, le tableau de bord et les rappels.
    const due = (d: typeof def) => d.objectTypes.find((t) => t.key === 'decision')!.roles;
    expect(due(def)).toMatchObject({ due: 'date_limite' });
    const none = setDecisionField(def, 'decision', 'dueField', '');
    expect(due(none)).toEqual({ date: 'date_decision', assignee: 'decideur', description: 'description' });
    expect(cfg(none)).toEqual(cfg(def));
    const again = setDecisionField(none, 'decision', 'dueField', 'date_revue');
    expect(due(again)).toMatchObject({ due: 'date_revue' });
    expect(cfg(again)).not.toHaveProperty('dueField');
    expect(cfg(setDecisionReason(def, 'decision', ''))).toMatchObject({ consequencesField: 'consequences' });
    expect(validateRaidConfig(raidBlockOf(setDecisionReason(def, 'decision', '')), def).issues).toEqual([]);
  });
});

describe('changements', () => {
  const config = resolveChangesConfig(def).config;
  it('à décider d’abord, la réponse en retard puis la plus urgente ; effet accepté et en attente, économies comprises', () => {
    const ok = item('changement', 'approuvee', { impact_cout: 1000, impact_delai: 5 });
    const calm = item('changement', 'demandee', { impact_cout: 200, urgence: 'normale' });
    const urgent = item('changement', 'en_instruction', { impact_cout: -300, impact_delai: 2, urgence: 'immediate' });
    const late = item('changement', 'demandee', { reponse_avant: '2026-06-11', decideur: 'Camille' });
    const act = item('action', 'a_faire');
    const items = [ok, calm, urgent, late, act];
    const impacts = computeChangeImpacts(def, config, items);
    const follow = changeFollowUps(def, config, impacts.rows, items, [link(act, ok, 'relates')], TODAY);
    expect(sortChanges(impacts.rows, follow).map((r) => r.ref)).toEqual([late, urgent, calm, ok].map((i) => i.ref));
    expect(follow.get(late.id)).toMatchObject({ late: 4, soon: null, decider: 'Camille', age: 10, urgency: null });
    expect(follow.get(urgent.id)!.urgency).toMatchObject({ label: 'Immédiate', top: true });
    expect(follow.get(ok.id)!.actions).toHaveLength(1);
    const effect = changeEffect(impacts, follow);
    expect(effect).toEqual({ pending: 3, late: 1, delay: { approved: 5, pending: 2, unrated: 2 }, cost: { approved: 1000, pending: -100, unrated: 1 } });
    // Hausse approuvée pas encore reportée et hausse en attente ; une économie ne baisse pas l'enveloppe toute seule.
    const ligne = item('ligne_budgetaire', 'prevue');
    const outlook = (links: Link[]) => envelopeOutlook(impacts, 5000, links, [...items, ligne], new Set(['ligne_budgetaire']));
    expect(outlook([])).toEqual({ current: 5000, toReport: 1000, pending: 200, after: 6200 });
    expect(outlook([link(ok, ligne, 'changes.reported')])).toMatchObject({ toReport: 0, after: 5200 });
    // Demande reportée puis rouverte : l'enveloppe la contient déjà.
    expect(outlook([link(calm, ligne, 'changes.reported')])).toMatchObject({ pending: 0, after: 6000 });
    // Un impact que la méthode ne règle pas n'est pas un zéro.
    const partial = computeChangeImpacts(def, { types: [{ typeKey: 'changement', urgencyField: 'urgence' }] }, items);
    expect(changeEffect(partial, follow)).toMatchObject({ cost: null, delay: null });
    // Un report au planning n'est pas un report au budget.
    expect(outlook([link(ok, act, 'changes.reported')])).toMatchObject({ toReport: 1000 });
    const tables = changesTables({ today: TODAY, def, rows: impacts.rows, follow, effect, envelope: outlook([]), currency: '€' }).tables;
    expect(tables[1]!.rows.at(-1)![1]!.replace(/\s/g, ' ')).toBe('6 200,00 €');
  });

  it('le classement suit le nom du statut, sauf s’il le répète', () => {
    const states = ['approuvee', 'demandee', 'rejetee'].map((s) => item('changement', s));
    const impacts = computeChangeImpacts(def, config, states);
    const follow = changeFollowUps(def, config, impacts.rows, states, [], TODAY);
    const status = (m: typeof def) => changesTables({ today: TODAY, def: m, rows: impacts.rows, follow, effect: changeEffect(impacts, follow), envelope: null, currency: '€' }).tables.at(-1)!.rows.map((r) => r[2]);
    expect(status(def)).toEqual(['Approuvée', 'Demandée (en attente)', 'Rejetée (non comptée)']);
    const m = structuredClone(def);
    const names = m.workflows.find((w) => w.key === m.objectTypes.find((t) => t.key === 'changement')!.workflow)!.states;
    const rename = (from: string, to: string) => (names.find((s) => s.key === from)!.label = to);
    rename('approuvee', 'Acceptée');
    rename('demandee', 'EN ATTENTE');
    expect(status(m).slice(0, 2)).toEqual(['Acceptée (approuvée)', 'EN ATTENTE']);
  });
});

describe('livrables', () => {
  const config = resolveDeliverablesConfig(def).config;
  it('remis d’abord, retard des livrables ouverts seulement, réserves à lever comptées une fois', () => {
    const open = item('livrable', 'a_produire', { echeance: '2026-06-10', responsable: 'Alex' });
    const sent = item('livrable', 'a_valider', { valideur: 'Camille', criteres_validation: 'Lisible' });
    const ok = item('livrable', 'valide', { echeance: '2026-06-01' });
    const dropped = item('livrable', 'abandonne', { echeance: '2026-06-01' });
    const reserve = item('reserve', 'ouverte');
    const rows = deliverableRows(def, config, [dropped, ok, open, sent, reserve], [link(reserve, ok, 'reserve_on')], TODAY);
    expect(rows.map((r) => [r.ref, r.status, r.late])).toEqual([[sent.ref, 'submitted', 0], [open.ref, 'open', 5], [ok.ref, 'accepted', 0], [dropped.ref, 'dropped', 0]]);
    expect(rows[0]).toMatchObject({ acceptor: 'Camille', criteria: 'Lisible' });
    expect(deliverableCounts(rows)).toEqual({ total: 3, submitted: 1, late: 1, accepted: 1, reserves: 1 });
  });

  it('une réserve par ligne ; sans type de réserve, une action', () => {
    const l = { id: 'l', ref: 'L-1', title: 'Maquette' };
    expect(reserveDrafts(def, l, ' Logo \n\nTexte').map((d) => [d.typeKey, d.title])).toEqual([['reserve', 'Logo'], ['reserve', 'Texte']]);
    expect(reserveDrafts(simpleMethod, l, 'Logo')[0]!.typeKey).toBe('action');
    // Une réserve qui exige sa campagne ne peut pas naître ici : une action la remplace.
    const m = structuredClone(def);
    m.objectTypes.find((t) => t.key === 'reserve')!.fields.find((f) => f.key === 'campagne')!.required = true;
    expect(reserveDrafts(m, l, 'Logo')[0]!.typeKey).toBe('action');
    expect(reserveTypeKey(m)).not.toBeNull();
  });

  it('réserves collées depuis une liste : même nettoyage que celles d’un jalon, sans limite cachée, texte entier gardé', () => {
    const l = { id: 'l', ref: 'L-1', title: 'Cahier de paramétrage' };
    const titles = (text: string) => reserveDrafts(def, l, text).map((d) => d.title);
    const pasted = '- Page de garde\n- Sommaire à corriger\n- Page de garde\n• Annexe B ; Annexe C';
    expect(titles(pasted)).toEqual(['Page de garde', 'Sommaire à corriger', 'Annexe B ; Annexe C']);
    expect(titles(pasted)).toEqual(reserveLines(pasted).lines);
    expect(titles('Logo flou ; Menu trop long')).toEqual(['Logo flou', 'Menu trop long']);
    // Le livrable validé n'offre plus ce geste : aucune ligne n'est laissée de côté.
    expect(titles(Array.from({ length: 25 }, (_, i) => `${i + 1}. Point ${i + 1}`).join('\n'))).toHaveLength(25);
    const long = `Reprendre ${'x'.repeat(600)}`;
    const [draft] = reserveDrafts(def, l, `- ${long}`);
    expect(draft!.title).toHaveLength(500);
    expect(draft!.fields.description).toContain(long);
  });

  it('un geste suit les passages que la méthode prévoit', () => {
    const l = item('livrable', 'a_produire');
    expect(deliverableMove(def, l, 'a_valider')).toBe('direct');
    const m = structuredClone(def);
    m.workflows.find((w) => w.key === 'livrable')!.transitions = [{ from: ['en_redaction'], to: 'a_valider', commentRequired: true }];
    expect(deliverableMove(m, l, 'a_valider')).toBe('none');
    expect(deliverableMove(m, { ...l, state: 'en_redaction' }, 'a_valider')).toBe('comment');
  });

  it('livrable remis : annoncé à la personne qui valide, et dans les rappels ; plus rien une fois validé', () => {
    const mine = item('livrable', 'a_valider', { valideur: 'Camille', echeance: '2026-07-01' });
    const other = item('livrable', 'a_valider', { valideur: 'Dominique' });
    const done = item('livrable', 'valide', { valideur: 'Camille' });
    const items = [mine, other, done];
    expect(deliverablesToAccept(def, items, ['Camille']).map((e) => [e.id, e.date])).toEqual([[mine.id, '2026-07-01']]);
    const late = item('livrable', 'a_valider', { valideur: 'Camille', echeance: '2026-06-01' });
    const pressed = computeReminders([{ id: 'p', name: 'P', definition: def, items: [late] }], TODAY).groups;
    expect(pressed.flatMap((g) => g.lines.map((l) => [g.key, l.title]))).toEqual([['overdue', `Livrable à valider par Camille : ${late.title}`]]);
    const { groups } = computeReminders([{ id: 'p', name: 'P', definition: def, items }], TODAY);
    expect(groups.find((g) => g.key === 'modules')!.lines.map((l) => l.title)).toEqual([`Livrable à valider par Camille : ${mine.title}`, `Livrable à valider par Dominique : ${other.title}`]);
  });

  it('un virement de budget n’est ni un ajout au périmètre, ni un travail terminé', () => {
    const t = resolveFinanceConfig(def).config!.budget!.transfers!;
    const wf = def.workflows.find((w) => w.key === def.objectTypes.find((x) => x.key === t.typeKey)!.workflow)!;
    const move = item(t.typeKey, wf.states.find((x) => x.category === 'done')!.key);
    const work = item('action', 'terminee');
    expect(compareBaseline(def, [], [move, work]).added.map((x) => x.id)).toEqual([work.id]);
    expect(actualEndRows(def, [move, work], null, null, null).map((x) => x.id)).toEqual([work.id]);
  });
});
