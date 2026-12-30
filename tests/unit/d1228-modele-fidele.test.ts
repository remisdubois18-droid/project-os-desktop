/** D-1228 (FO-04, FO-08, FO-09) : un modèle garde la TVA, commence à la première date du projet, et rend l'ordre des lignes du planning. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ProjectCopyInput, SourceItem } from '../../src/core/domain/project-copy';
import { happenedFields, happenedTypes } from '../../src/core/domain/happened-fields';
import { comparePlanOrder, rankAhead, rankBetween } from '../../src/core/domain/rank';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { phasesMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { awaitedKeys, fitTemplate, lossCount, moveItem, planFromTemplate, templateFromProject, type ProjectTemplateContent } from '../../src/core/project-templates';
import { planTask } from '../../src/core/work-templates';
import { ITEM_VAT, PROJECT_VAT, projectSheetFields } from '../../src/core/vat';
import { typesForCopy } from '../../src/core/domain/tool-fields';

const def = phasesMethod as MethodDefinition;
const sites = METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key === 'pret.deploiement').at(-1)! as MethodDefinition;
const cal = calendarFor(null, { team: null, people: [], project: null }).calendar;
let seq = 0;
const item = (id: string, typeKey: string, fields: SourceItem['fields'], over: Partial<SourceItem> = {}): SourceItem => ({ id, typeKey, title: id, fields, phase: null, ref: `X-${(seq += 1)}`, deletedAt: null, rank: `${String(seq).padStart(8, '0')}V`, ...over });
const keep = (items: SourceItem[], over: Partial<ProjectCopyInput> = {}, d = def, meetings: { date: string }[] = []) => {
  const source = { description: '', projectFields: projectSheetFields(d), projectValues: {}, types: typesForCopy(d), phases: [], items, labels: [], assignments: [], archivedItemIds: new Set<string>(), listsOf: new Map(), links: [], factsOf: (k: string) => happenedFields(d, k), factTypes: happenedTypes(d), ...over };
  const r = templateFromProject({
    source, method: { key: d.key, version: d.version, name: d.name }, methodRoles: [], calendar: cal, typeKeys: [...new Set(items.map((i) => i.typeKey))], withSheet: true, awaited: (k, state) => awaitedKeys(d, k, state),
    meetings: meetings.map((m) => ({ item: { typeKey: 'reunion', title: 'Lancement', fields: {}, phase: null }, meetingType: 'comite', date: m.date, hours: null, modality: null, repeat: null, participants: [], agenda: [] })),
  });
  if (!r.ok) throw new Error(r.message);
  return r.content;
};
const create = (content: ProjectTemplateContent, startsOn: string, d = def) => {
  const r = planFromTemplate({ content, def: d, startsOn, calendar: cal, people: new Map() });
  if (!r.ok) throw new Error(r.message);
  return r;
};

describe('D-1228 — TVA', () => {
  it('le réglage du projet et le taux d’une facture traversent le modèle, sans accuser la méthode', () => {
    const vat = { [PROJECT_VAT.tracked]: 'ht', [PROJECT_VAT.entered]: 'ttc', [PROJECT_VAT.rate]: 20 };
    const content = keep([item('F', 'facture', { montant: 120, [ITEM_VAT.rate]: 5.5, [ITEM_VAT.entered]: 'ht' })], { projectValues: vat });
    const fitted = fitTemplate(content, def);
    expect(lossCount(fitted.lost)).toBe(0);
    const made = create(fitted.content, '2027-01-04');
    expect(made.plan.projectFields).toMatchObject(vat);
    expect(made.plan.items[0]!.fields).toMatchObject({ montant: 120, [ITEM_VAT.rate]: 5.5, [ITEM_VAT.entered]: 'ht' });
    expect(made.obstacles).toEqual([]);
  });
  it('un champ que ni la méthode ni l’application ne connaît est toujours perdu, et dit', () => {
    const content = keep([item('F', 'facture', { montant: 120 })]);
    content.projectFields['inconnu'] = 'x';
    expect(fitTemplate(content, def).lost.values).toBe(1);
  });
});

describe('D-1228 — première date', () => {
  const task = item('T', 'action', { debut: '2026-12-30', echeance: '2027-01-08' });
  it('une décision, une réunion ou une fin d’étape avant la première tâche devient « Jour 1 » : rien ne naît en retard', () => {
    const decision = item('D', 'decision', { date_limite: '2026-12-17' });
    for (const content of [keep([task, decision]), keep([task], {}, def, [{ date: '2026-12-17' }]), keep([task], { phases: [{ key: 'cadrage', plannedEnd: '2026-12-17' }] })]) {
      expect(content.items[0]!.days).toEqual({ debut: 8, echeance: 14 });
      const made = create(content, '2027-01-04');
      expect(made.before).toBeNull();
      expect([...made.plan.items.flatMap((i) => Object.values(i.fields)), ...made.plan.phases.map((p) => p.plannedEnd)].filter((v) => typeof v === 'string' && v < '2027-01-04')).toEqual([]);
    }
  });
  it('l’étape prévue d’un site compte aussi ; le début d’un marché, non', () => {
    expect(awaitedKeys(sites, 'site_a_deployer')).toContain('preparation_prevu');
    const content = keep([item('S', 'site_a_deployer', { preparation_prevu: '2026-12-17', mise_en_service_prevu: '2027-01-08' }), task], {}, sites);
    expect(content.items.find((i) => i.typeKey === 'site_a_deployer')!.days).toEqual({ preparation_prevu: 0, mise_en_service_prevu: 14 });
    const market = keep([task, item('M', 'marche', { date_debut: '2025-01-06', date_fin: '2027-12-31' })]);
    expect(market.items[0]!.days).toMatchObject({ debut: 0 });
  });
  it('la date d’une pièce ou d’une décision déjà prise ne recule pas « Jour 1 »', () => {
    for (const k of ['devis', 'commande', 'avenant', 'virement', 'ligne_budgetaire']) expect(awaitedKeys(def, k), k).toEqual([]);
    expect(awaitedKeys(def, 'facture')).toEqual(['date_echeance']);
    expect(awaitedKeys(def, 'ligne_commande')).toEqual(['date_attendue']);
    expect(keep([task, item('Q', 'devis', { date_piece: '2026-10-01' })]).items[0]!.days).toMatchObject({ debut: 0 });
    // Sans « date limite » dans la méthode, la date d'une décision s'attend tant qu'elle n'est pas prise.
    const flux = METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key === 'pret.flux').at(-1)! as MethodDefinition;
    const [open, taken] = ['todo', 'done'].map((c) => flux.workflows.find((w) => w.key === flux.objectTypes.find((t) => t.key === 'decision')!.workflow)!.states.find((s) => s.category === c)!.key);
    const card = item('C', 'carte', { debut: '2026-12-30', echeance: '2027-01-08' });
    const days = (state: string) => keep([card, item('D', 'decision', { date_decision: '2026-12-17' }, { state })], {}, flux).items.map((i) => i.days);
    expect(days(open!)).toEqual([{ debut: 8, echeance: 14 }, { date_decision: 0 }]);
    expect(days(taken!)).toEqual([{ debut: 0, echeance: 6 }, { date_decision: -8 }]);
  });
  it('un modèle qui prévoit quelque chose avant le début le garde, et la fenêtre peut le dire', () => {
    const content = keep([task]);
    content.items.push({ ...content.items[0]!, key: 'e9', days: { debut: -3, echeance: -2 } });
    expect(create(content, '2027-01-04').before).toEqual({ count: 1, first: '2026-12-30' });
  });
});

describe('D-1228 — ordre du planning', () => {
  const names = (list: { title: string }[]) => list.map((i) => i.title);
  /** Titres dans l'ordre où le projet neuf les montrera : références comptées par type, dans l'ordre de création. */
  const shown = (made: ReturnType<typeof create>, d = def) => {
    const n = new Map<string, number>();
    return names(made.plan.items.map((i) => {
      const prefix = d.objectTypes.find((t) => t.key === i.typeKey)!.refPrefix;
      n.set(prefix, (n.get(prefix) ?? 0) + 1);
      return { ...i, id: i.sourceId, ref: `${prefix}-${n.get(prefix)}` };
    }).sort(comparePlanOrder));
  };
  it('les lignes rangées à la main donnent l’ordre du modèle, puis celui du projet neuf', () => {
    const content = keep([item('A', 'action', { debut: '2027-01-04' }, { planRank: 'c' }), item('B', 'action', { debut: '2027-01-04' }, { planRank: 'a' }), item('L', 'livrable', { echeance: '2027-01-08' }, { planRank: 'b' })]);
    expect(names(content.items)).toEqual(['B', 'L', 'A']);
    expect(shown(create(content, '2027-01-04'))).toEqual(['B', 'L', 'A']);
    // Un modèle réordonné à la main aussi.
    expect(shown(create(moveItem(content, content.items[2]!.key, -1), '2027-01-04'))).toEqual(['B', 'A', 'L']);
  });
  it('sans rangement, rien n’est écrit ; une tâche ajoutée à un projet non plus', () => {
    const content = keep([item('A', 'action', { debut: '2027-01-04' }), item('B', 'action', { debut: '2027-01-05' })]);
    expect(create(content, '2027-01-04').plan.items.some((i) => i.planRank !== undefined)).toBe(false);
    const ranged = keep([item('A', 'action', { debut: '2027-01-04' }, { planRank: 'c' }), item('L', 'livrable', { echeance: '2027-01-08' }, { planRank: 'a' }), item('B', 'action', {}, { planRank: 'b' })]);
    const task = planTask({ content: ranged, def, startsOn: '2027-01-04', calendar: cal, people: new Map() });
    expect(task.ok && task.plan.items.some((i) => i.planRank !== undefined)).toBe(false);
  });
  it('un élément créé ensuite se met en bas, et une ligne peut encore passer tout en haut', () => {
    expect(comparePlanOrder({ id: 'x', ref: 'A-900', planRank: rankAhead(499) }, { id: 'y', ref: 'Z-1' })).toBeLessThan(0);
    expect(rankBetween(null, rankAhead(0)) < rankAhead(0)).toBe(true);
    expect(rankAhead(3) < rankAhead(62)).toBe(true);
  });
});
