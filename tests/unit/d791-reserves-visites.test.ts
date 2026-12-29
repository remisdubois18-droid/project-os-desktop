/** D-791, D-792 : réserves, visites, endroit sur le plan et compte rendu. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { visitReportBody } from '../../src/core/documents/visit-report';
import { visitsList } from '../../src/core/documents/project-lists-print';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { blankMethod } from '../../src/core/methods/builtin';
import { phasesMethod_1_15_0 } from '../../src/core/methods/builtin/phases-1.15.0';
import { phasesMethod_1_16_0 } from '../../src/core/methods/builtin/phases-1.16.0';
import { withRecommendedPayments, withRecommendedReceipts } from '../../src/core/procurement';
import { groupReserves, planSpotText, readPlanSpot, resolveVisitsConfig, validateVisitsConfig, visitReport, visitsOverview, withRecommendedVisits, type VisitsConfig } from '../../src/core/visits';

const TODAY = '2026-12-28';
const def = withRecommendedVisits({ ...structuredClone(phasesMethod_1_15_0), key: 'test.v', version: '1.0.0' });
const config = resolveVisitsConfig(def).config!;
let seq = 0;
function item(typeKey: string, title: string, fields: FieldValues = {}, state: string | null = null): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `${typeKey.slice(0, 2).toUpperCase()}-${seq}`, title, state, fields, phase: null, origin: { kind: 'manual' }, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null } as Item;
}
const reserve = (title: string, fields: FieldValues = {}, state = 'ouverte') => item('reserve', title, fields, state);
const relates = (a: Item, b: Item) => ({ id: `l-${a.id}-${b.id}`, projectId: 'p', fromId: a.id, toId: b.id, kind: 'relates' }) as unknown as Link;

describe('exemple et réglage', () => {
  it('valide sur une méthode vierge et sur la méthode par phases, sans rien remplacer ; posé deux fois, il ne change plus', () => {
    for (const base of [{ ...blankMethod, key: 'test.b', version: '1.0.0' }, phasesMethod_1_15_0]) {
      const d = withRecommendedVisits(base as MethodDefinition);
      expect(validateMethodDefinition(d).issues).toEqual([]);
      expect(resolveVisitsConfig(d).issues).toEqual([]);
      expect(withRecommendedVisits(d)).toEqual(d);
    }
    // Le type de réserve de la recette est repris : une seule sorte de réserve dans le projet.
    expect(def.objectTypes.filter((t) => /^reserve/.test(t.key))).toHaveLength(1);
  });

  it('la méthode par phases 1.16.0 porte exactement l’exemple', () => {
    const added = withRecommendedVisits(withRecommendedReceipts(withRecommendedPayments(phasesMethod_1_15_0)));
    const type = (d: MethodDefinition, key: string) => d.objectTypes.find((t) => t.key === key)!;
    expect(type(phasesMethod_1_16_0, 'visite')).toEqual(type(added, 'visite'));
    expect({ ...type(phasesMethod_1_16_0, 'reserve'), description: '' }).toEqual({ ...type(added, 'reserve'), description: '' });
    expect(phasesMethod_1_16_0.workflows.find((w) => w.key === 'cycle_visite')).toEqual(added.workflows.find((w) => w.key === 'cycle_visite'));
    expect(phasesMethod_1_16_0.modules!.visits).toEqual(added.modules!.visits);
    expect(validateMethodDefinition(phasesMethod_1_16_0).issues).toEqual([]);
  });

  it('refuse un réglage qui ne tient pas, avec sa raison', () => {
    const wrong = (change: (c: VisitsConfig) => VisitsConfig) => validateVisitsConfig(change(structuredClone(config)), def).issues.map((i) => i.path);
    expect(wrong((c) => ({ ...c, reserves: { ...c.reserves, spotField: undefined } }) as never)).toContain('modules.visits.reserves.spotField');
    expect(wrong((c) => ({ ...c, reserves: { ...c.reserves, liftedField: 'echeance' } }))).toContain('modules.visits.reserves.liftedField');
    expect(wrong((c) => ({ ...c, reserves: { ...c.reserves, spotField: 'lieu' } }))).toContain('modules.visits.reserves.spotField');
    expect(wrong((c) => ({ reserves: c.reserves }))).toContain('modules.visits.reserves.visitField');
    expect(wrong((c) => ({ ...c, visits: { ...c.visits!, typeKey: 'reserve' } }))).toContain('modules.visits.visits.typeKey');
    expect(wrong((c) => ({ ...c, reserves: { ...c.reserves, planField: 'entreprise' } }))).toContain('modules.visits.reserves.planField');
  });

});

describe('endroit sur le plan', () => {
  it('s’écrit en toutes lettres et se relit', () => {
    const spot = { plan: 'DOC-4', page: 2, x: 4520, y: 3010, version: 3 };
    expect(planSpotText(spot)).toBe('Page 2, 45,2 % depuis la gauche, 30,1 % depuis le haut (DOC-4, version 3)');
    for (const s of [spot, { plan: 'D-1', page: 1, x: 0, y: 10000, version: 1 }]) expect(readPlanSpot(planSpotText(s))).toEqual(s);
  });
  it('une phrase écrite autrement, ou hors de la page, ne donne pas de repère', () => {
    for (const v of ['près de la porte', '', null, 'Page 0, 1 % depuis la gauche, 1 % depuis le haut (D-1, version 1)', 'Page 1, 101 % depuis la gauche, 1 % depuis le haut (D-1, version 1)']) expect(readPlanSpot(v)).toBeNull();
  });
});

describe('suivi', () => {
  const firm = item('fournisseur', 'Société Exemple');
  const old = item('visite', 'Visite de chantier', { date_visite: '2026-12-01', lieu: 'Bâtiment A' }, 'faite');
  const last = item('visite', 'Visite de réception', { date_visite: '2026-12-15' }, 'prevue');
  const own = reserve('Joint à refaire', { entreprise: firm.id, lieu: 'Salle 12', suivi_par: 'Alix Martin', echeance: '2026-12-20', visite: old.id });
  const helped = reserve('Prise manquante', { visite: last.id, photos: ['11111111-1111-4111-8111-111111111111/mur.jpg'] }, 'ouverte');
  const lifted = reserve('Peinture', { levee_le: '2026-12-10', visite: old.id }, 'levee');
  const reopened = reserve('Porte', { levee_le: '2026-12-10', echeance: '2027-02-01' }, 'ouverte');
  const action = item('action', 'Lever la réserve', { responsable: 'Dominique Petit', echeance: '2027-01-10' }, 'a_faire');
  const finished = item('action', 'Ancienne action', { responsable: 'Camille Roux', echeance: '2026-01-10' }, 'terminee');
  const all = [firm, old, last, own, helped, lifted, reopened, action, finished];
  const o = visitsOverview(def, config, all, TODAY, [relates(action, helped), relates(finished, helped), relates(action, own)]);
  const line = (i: Item) => o.reserves.find((r) => r.id === i.id)!;

  it('la réserve dit elle-même qui, où et pour quand', () => {
    expect(line(own)).toMatchObject({ company: 'Société Exemple', place: 'Salle 12', owner: 'Alix Martin', due: '2026-12-20', late: true, action: null });
  });
  it('sans personne ni échéance, elle prend celles de l’action ouverte qui la lève, jamais d’une action finie', () => {
    expect(line(helped)).toMatchObject({ owner: 'Dominique Petit', due: '2027-01-10', late: false, action: { id: action.id } });
  });
  it('un repère posé sur un plan ne se montre pas sur un autre', () => {
    const [a, b] = [item('document', 'Plan A'), item('document', 'Plan B')];
    const spot = { plan: a.ref, page: 1, x: 100, y: 200, version: 1 };
    const on = (plan: Item) => visitsOverview(def, config, [a, b, reserve('Joint', { plan: plan.id, endroit_plan: planSpotText(spot) })], TODAY).reserves[0]!.spot;
    expect(on(a)).toEqual(spot);
    expect(on(b)).toBeNull();
  });
  it('une réserve levée n’est jamais en retard ; rouverte, elle n’est plus levée', () => {
    expect(line(lifted)).toMatchObject({ status: 'lifted', lifted: '2026-12-10', late: false });
    expect(line(reopened)).toMatchObject({ status: 'open', lifted: null });
    expect(o.counts).toMatchObject({ open: 3, late: 1, lifted: 1 });
  });
  it('se range par entreprise, non renseignées à la fin', () => {
    expect(groupReserves(o.reserves, 'company').map((g) => [g.name, g.rows.length])).toEqual([['Société Exemple', 1], [null, 3]]);
    expect(groupReserves([{ ...line(own), company: 'SOCIÉTÉ  exemple' }, line(own)], 'company')).toHaveLength(1);
  });
  it('le compte rendu montre les réserves de la visite, puis celles d’avant qui restent ; jamais celles d’après', () => {
    const first = visitReport(o, old.id)!;
    expect(first.seen.map((r) => r.id)).toEqual([own.id, lifted.id]);
    expect(first.earlier.map((r) => r.id)).toEqual([reopened.id]);
    expect(visitReport(o, last.id)!.earlier.map((r) => r.id)).toEqual([own.id, reopened.id]);
    expect(visitReport(o, 'absent')).toBeNull();
  });
  it('une photo absente du fichier est nommée', () => {
    const { body, pictures, missing } = visitReportBody(visitReport(o, last.id)!, new Map());
    expect(missing).toEqual(['mur.jpg']);
    expect(pictures).toEqual({});
    expect(JSON.stringify(body)).toContain('Pièces jointes non montrées');
  });
  it('la liste exportée garde toutes les réserves et toutes les visites', () => {
    expect(visitsList(o).tables.map((t) => t.rows.length)).toEqual([4, 2]);
  });
  it('un élément supprimé ne compte plus', () => {
    expect(visitsOverview(def, config, all.map((i) => ({ ...i, deletedAt: '2026-01-01' })), TODAY).reserves).toEqual([]);
  });
});

it('une réserve ne prend à son action que ce qui lui manque : la personne, ou l’échéance (VIT-10)', () => {
  const action = item('action', 'Lever', { responsable: 'Dominique Petit', echeance: '2027-01-10' }, 'a_faire');
  const [due, owner] = [reserve('Avec échéance', { echeance: '2027-02-01' }), reserve('Avec personne', { suivi_par: 'Alix Martin' })];
  const { reserves } = visitsOverview(def, config, [action, due, owner], TODAY, [relates(action, due), relates(action, owner)]);
  expect(reserves.find((r) => r.id === due.id)).toMatchObject({ owner: 'Dominique Petit', due: '2027-02-01', action: { id: action.id } });
  expect(reserves.find((r) => r.id === owner.id)).toMatchObject({ owner: 'Alix Martin', due: '2027-01-10', action: { id: action.id } });
});
