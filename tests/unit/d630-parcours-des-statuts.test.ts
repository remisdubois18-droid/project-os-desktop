/** D-630 à D-634 : dessin et tableau des statuts, passages réservés, consigne et durée, dates calculées, automatismes proposés. */
import { describe, expect, it } from 'vitest';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import { MethodDefinitionSchema, type MethodDefinition, type TransitionDef, type WorkflowDef } from '../../src/core/contracts/method';
import { decideTransition } from '../../src/core/domain/item-decisions';
import { diffMethods } from '../../src/core/domain/method-diff';
import { methodFlows, offeredFlows, validateFlowsBlock, withMethodFlows } from '../../src/core/domain/method-flows';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { passageWho, reservationWords, type PassageFacts } from '../../src/core/domain/passage-who';
import { staysTooLong, stayText } from '../../src/core/domain/state-stay';
import { asksWithAnswers, checkTransition, openPassage, reserveGaps, transitionOptions } from '../../src/core/domain/workflow';
import { simpleMethod } from '../../src/core/methods/builtin';
import { compareWorkflow, completeWorkflow, insertWorkflow } from '../../src/core/packs/insert';
import { workflowElement } from '../../src/core/packs/elements';
import { walkStates } from '../../src/core/connectors/state-walk';
import { stateAdvice } from '../../src/core/studio/method-words';
import { WORKFLOW_MODELS } from '../../src/core/studio';
import { addPassage, ANY_STATE, duplicatePassage, duplicateWorkflow, passagesBetween, passagesFrom, passageText, workflowEdges } from '../../src/core/studio/workflow-graph';
import { layoutStates } from '../../src/renderer/components/diagram/state-layout';
import { FLUX_INCIDENT, methodeIncident, TYPE_INCIDENT } from '../fixtures/champs-sous-condition';

const FLUX: WorkflowDef = {
  key: 'visa',
  label: 'Visa',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active', maxDays: 5 },
    { key: 'vise', label: 'Visé', category: 'done' },
  ],
  transitions: [
    { from: ['a_faire'], to: 'en_cours', label: 'Démarrer' },
    { from: ['en_cours'], to: 'vise', label: 'Viser', roles: ['chef'], commentRequired: true },
    { from: ['en_cours'], to: 'vise', otherPerson: true },
    { from: '*', to: 'a_faire', label: 'Reprendre' },
  ],
};
const ROLES = [{ key: 'chef', label: 'Chef de projet' }];
const facts = (over: Partial<PassageFacts> = {}): PassageFacts => ({
  shared: true,
  roleLabel: (k) => ROLES.find((r) => r.key === k)?.label ?? k,
  holderOf: () => 'Camille Durand',
  isMe: (n) => n === 'Alex Martin',
  lastAuthor: () => ({ name: 'Camille Durand', created: false }),
  ...over,
});
const withTransitions = (transitions: TransitionDef[]): WorkflowDef => ({ ...FLUX, transitions });

describe('dessin et tableau (D-630)', () => {
  it('réunit les passages d’une même paire, et garde « Tout statut » à part', () => {
    const edges = workflowEdges(FLUX);
    expect(edges.map((e) => [e.from, e.to, e.passages])).toEqual([['a_faire', 'en_cours', [0]], ['en_cours', 'vise', [1, 2]], [ANY_STATE, 'a_faire', [3]]]);
    expect(edges[1]).toMatchObject({ label: 'Viser', marks: ['réservé', 'commentaire'] });
  });
  it('ignore un statut inconnu et des statuts libres, sans exception', () => {
    expect(workflowEdges(withTransitions([{ from: ['parti'], to: 'vise' }, { from: ['a_faire'], to: 'parti' }]))).toEqual([]);
    const { transitions: _t, ...free } = FLUX;
    expect(workflowEdges(free)).toEqual([]);
    expect(addPassage(free, 'a_faire', 'vise')).toBe(free);
  });
  it('dit ce qui part d’un statut, « Tout statut » compris', () => {
    expect(passagesBetween(FLUX, 'en_cours', 'vise')).toEqual([1, 2]);
    expect(passagesBetween(FLUX, 'en_cours', 'a_faire')).toEqual([]);
    expect(passagesFrom(FLUX, 'en_cours')).toEqual([1, 2, 3]);
    expect(passagesFrom(FLUX, 'a_faire')).toEqual([0]);
    expect(passageText(FLUX, FLUX.transitions![1]!, ROLES)).toBe('En cours → Visé, « Viser » (commentaire, réservé au rôle « Chef de projet »)');
  });
  it('ajoute et duplique un passage ; duplique un parcours sous un nom et une clé libres', () => {
    expect(addPassage(FLUX, ANY_STATE, 'vise').transitions!.at(-1)).toEqual({ from: '*', to: 'vise' });
    expect(duplicatePassage(FLUX, 0).transitions!.slice(0, 2)).toEqual([FLUX.transitions![0], FLUX.transitions![0]]);
    const once = duplicateWorkflow({ ...simpleMethod, workflows: [FLUX] }, 0);
    const twice = duplicateWorkflow(once, 0);
    expect(twice.workflows.map((w) => w.label)).toEqual(['Visa', 'Visa (copie)', 'Visa (copie 2)']);
    expect(new Set(twice.workflows.map((w) => w.key)).size).toBe(3);
    expect(twice.workflows[2]!.transitions).toEqual(FLUX.transitions);
  });
  it('place toutes les cases dans le cadre, sans chevauchement, et change de sens quand la largeur manque', () => {
    for (const w of [...WORKFLOW_MODELS.map((m) => m.workflow), FLUX]) {
      const edges = workflowEdges(w as WorkflowDef);
      const boxes = [...w.states.map((s) => s.key), ANY_STATE].map((id) => ({ id, w: 120, h: 50 }));
      const at = layoutStates(boxes, edges.map((e) => ({ from: e.from, to: e.to, w: 80, h: 28 })), 860);
      expect(at.arrows).toHaveLength(edges.length);
      at.boxes.forEach((a, i) => {
        expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= at.width && a.y + a.h <= at.height).toBe(true);
        for (const b of at.boxes.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      });
    }
    const chain = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, w: 120, h: 50 }));
    const links = chain.slice(1).map((b, i) => ({ from: `s${i}`, to: b.id, w: 0, h: 0, hidden: true }));
    const tall = layoutStates(chain, links, 860);
    expect(tall.arrows).toEqual([]);
    expect(tall.width).toBeLessThan(860);
    expect(tall.height).toBeGreaterThan(400);
  });
});

describe('passages réservés (D-631)', () => {
  const item = { title: 'x', state: 'en_cours', fields: {} };
  const only = (t: Partial<TransitionDef>) => withTransitions([{ from: ['en_cours'], to: 'vise', ...t }]);
  const decide = (t: Partial<TransitionDef>, f: PassageFacts, more = {}) => decideTransition({ workflow: only(t), type: { ...TYPE_INCIDENT, fields: [] }, item, to: 'vise', who: passageWho(f), ...more });

  it('refusé à un autre membre de l’équipe, avec le rôle et son nom', () => {
    expect(decide({ roles: ['chef'] }, facts())).toMatchObject({ allowed: false, message: 'Ce passage est réservé au rôle « Chef de projet » (Camille Durand).' });
    expect(decide({ roles: ['chef'] }, facts({ holderOf: () => 'Alex Martin' }))).toEqual({ allowed: true, comment: null, derogation: null });
  });
  it('rôle sans personne : refusé en équipe, avec le geste à faire', () => {
    const d = decide({ roles: ['chef'] }, facts({ holderOf: () => null }));
    expect(d.allowed === false && d.message).toContain('Personne ne le tient dans ce projet');
  });
  it('sur un ordinateur seul : permis, et la réserve est rendue pour le Journal', () => {
    expect(decide({ roles: ['chef'] }, facts({ shared: false }))).toMatchObject({ allowed: true, reserved: 'Ce passage est réservé au rôle « Chef de projet » (Camille Durand).' });
  });
  it('« une autre personne » : refusé à qui a fait le changement précédent, ou créé l’élément', () => {
    expect(decide({ otherPerson: true }, facts())).toMatchObject({ allowed: true });
    const mine = decide({ otherPerson: true }, facts({ lastAuthor: () => ({ name: 'Alex Martin', created: true }) }));
    expect(mine).toMatchObject({ allowed: false, message: 'Ce passage revient à une autre personne : vous avez créé cet élément.' });
  });
  it('une exception justifiée l’ouvre seulement si le passage la permet', () => {
    const more = { derogation: { reason: 'Absence' } };
    expect(decide({ roles: ['chef'] }, facts(), more)).toMatchObject({ allowed: false });
    expect(decide({ roles: ['chef'], derogable: true }, facts(), more)).toMatchObject({ allowed: true, derogation: { reason: 'Absence' } });
  });
  it('les choix proposés disent la même chose que la décision', () => {
    const options = (f: PassageFacts) => transitionOptions(only({ roles: ['chef'] }), item, [], undefined, undefined, passageWho(f));
    expect(options(facts())[0]).toMatchObject({ allowed: false });
    expect(options(facts({ shared: false }))[0]).toMatchObject({ allowed: true, reserved: expect.stringContaining('réservé') as string });
    expect(options(facts({ holderOf: () => 'Alex Martin' }))[0]).not.toHaveProperty('reserved');
  });
  it('une réserve sans effet est signalée : un passage ouvert couvre déjà la même paire', () => {
    const w = withTransitions([{ from: ['en_cours'], to: 'vise' }, { from: ['en_cours'], to: 'vise', roles: ['chef'] }]);
    expect(openPassage(w, w.transitions![1]!)).toBe(w.transitions![0]);
    expect(openPassage(w, w.transitions![0]!)).toBeNull();
  });
  it('un rôle inconnu ou en double est refusé à la publication', () => {
    const def: MethodDefinition = { ...methodeIncident(), projectRoles: ROLES };
    const put = (roles: string[]) => ({ ...def, workflows: def.workflows.map((w) => (w.key === FLUX_INCIDENT.key ? { ...w, transitions: w.transitions!.map((t, i) => (i ? t : { ...t, roles })) } : w)) });
    const issues = (roles: string[]) => validateMethodDefinition(put(roles)).issues.filter((i) => i.path?.includes('.roles')).length;
    expect([issues(['chef']), issues(['parti']), issues(['chef', 'chef'])]).toEqual([0, 1, 1]);
    expect(reservationWords({ otherPerson: true }, ROLES)).toEqual(['par une autre personne que la précédente']);
  });
});

describe('passages réservés : relecture du 26/12', () => {
  const item = { title: 'x', state: 'en_cours', fields: {} };
  it('un passage ouvert à tous qui lève une partie de la réserve est signalé', () => {
    const w = withTransitions([{ from: '*', to: 'vise', roles: ['chef'] }, { from: ['a_faire'], to: 'vise' }]);
    expect(reserveGaps(w, w.transitions![0]!)).toEqual(['a_faire']);
    expect(reserveGaps(w, w.transitions![1]!)).toEqual([]);
  });
  it('ordinateur seul : un passage dont la réserve est remplie passe avant un passage réservé à un autre', () => {
    const w = withTransitions([{ from: ['en_cours'], to: 'vise', roles: ['chef'] }, { from: ['en_cours'], to: 'vise', otherPerson: true }]);
    const who = passageWho(facts({ shared: false }));
    expect(checkTransition(w, item, 'vise', [], undefined, undefined, who).transition).toBe(w.transitions![1]);
    expect(transitionOptions(w, item, [], undefined, undefined, who)[0]).not.toHaveProperty('reserved');
  });
  it('l’écran ne demande que les champs du passage que la personne peut faire', () => {
    const w = withTransitions([{ from: ['en_cours'], to: 'vise', roles: ['chef'], ask: [{ field: 'x', required: true }] }, { from: ['en_cours'], to: 'vise', ask: [{ field: 'y', required: true }] }]);
    const fields = ['x', 'y'].map((key) => ({ key, label: key, type: 'text' as const }));
    const [option] = transitionOptions(w, item, fields, undefined, undefined, passageWho(facts()));
    expect(option).toMatchObject({ allowed: true, unmet: { passages: [0], blocks: true } });
    expect(asksWithAnswers(w, { key: 'a', fields }, item, option!, { y: 'ok' }).map((a) => a.field)).toEqual(['y']);
  });
  it('classeur relié : au deuxième changement, la personne précédente est celle qui écrit', () => {
    const w = withTransitions([{ from: ['a_faire'], to: 'en_cours' }, { from: ['en_cours'], to: 'vise', otherPerson: true }]);
    const walk = (path: string[]) => walkStates({ workflow: w, type: { ...TYPE_INCIDENT, fields: [] }, title: 'x', from: 'a_faire', path, fields: {}, linked: () => ({ objects: [], typeLabel: '', pluralLabel: '', stateLabels: {}, fields: [] }), today: undefined, who: passageWho(facts()) });
    expect(walk(['en_cours']).errors).toEqual([]);
    expect(walk(['en_cours', 'vise']).errors[0]).toContain('une autre personne');
  });
  it('un ensemble réutilisable emporte le rôle : repris par son nom, sinon ajouté', () => {
    const source = { ...simpleMethod, projectRoles: ROLES, workflows: [FLUX, ...simpleMethod.workflows] };
    const element = workflowElement(source, 'visa');
    expect(element.roles).toEqual(ROLES);
    const bare: MethodDefinition = { ...simpleMethod, projectRoles: [{ key: 'chef', label: 'Chef de service' }] };
    const added = insertWorkflow(bare, element, { label: 'Visa' });
    expect(added.issues).toEqual([]);
    const roles = added.definition!.projectRoles!;
    expect(roles.map((r) => r.label)).toEqual(['Chef de service', 'Chef de projet']);
    expect(added.definition!.workflows.at(-1)!.transitions![1]!.roles).toEqual([roles[1]!.key]);
    const named = insertWorkflow({ ...simpleMethod, projectRoles: [{ key: 'cp', label: 'Chef de projet' }] }, element, { label: 'Visa' });
    expect(named.definition!.projectRoles).toHaveLength(1);
    expect(named.definition!.workflows.at(-1)!.transitions![1]!.roles).toEqual(['cp']);

    const partial = { ...simpleMethod, workflows: [{ ...FLUX, transitions: [FLUX.transitions![0]!] }, ...simpleMethod.workflows] };
    const cmp = compareWorkflow(partial.workflows[0]!, element);
    expect(cmp.missingTransitions[0]!.description).toContain('réservé au rôle « Chef de projet »');
    const done = completeWorkflow(partial, 'visa', element, { states: [], transitions: [cmp.missingTransitions[0]!.id] });
    expect(done.issues).toEqual([]);
    expect(done.definition!.projectRoles).toEqual(ROLES);
  });
  it('un statut qui clôt l’élément ne dit plus de durée', () => {
    expect(stateAdvice({ category: 'done', maxDays: 5 })).toEqual([]);
    expect(stateAdvice({ category: 'active', maxDays: 5 })).toEqual(['Durée conseillée : 5 jours.']);
  });
});

describe('consigne, durée conseillée et dates calculées (D-632, D-633)', () => {
  it('signale un dépassement sur un élément ouvert seulement', () => {
    expect(staysTooLong(FLUX.states[1], 5)).toBe(false);
    expect(staysTooLong(FLUX.states[1], 6)).toBe(true);
    expect(staysTooLong({ category: 'done', maxDays: 1 }, 90)).toBe(false);
    expect(staysTooLong(FLUX.states[1], undefined)).toBe(false);
    expect(stayText(9, 5)).toBe('Dans ce statut depuis 9 jours, 5 jours conseillés');
    expect(stayText(0, 1)).toBe('Dans ce statut depuis aujourd’hui, 1 jour conseillé');
  });
  it('« aujourd’hui plus N jours » passe la fin du mois ; « N jours » sans date du jour est refusé', () => {
    const workflow = { ...FLUX_INCIDENT, transitions: FLUX_INCIDENT.transitions!.map((t) => ({ ...t, set: [{ field: 'cloture', to: 'today' as const, days: 10 }] })) };
    const d = decideTransition({ workflow, type: TYPE_INCIDENT, item: { title: 'x', state: 'ouvert', fields: { solution: 'ok' } }, to: 'resolu', today: '2026-12-24', me: 'Alex Martin' });
    expect(d).toMatchObject({ allowed: true, values: { cloture: '2027-01-03' } });
    const def = methodeIncident();
    const wrong = { ...def, workflows: def.workflows.map((w) => (w.key === FLUX_INCIDENT.key ? { ...w, transitions: w.transitions!.map((t, i) => (i ? t : { ...t, set: [{ field: 'cloture', to: 'clear' as const, days: 3 }] })) } : w)) };
    expect(validateMethodDefinition(wrong as MethodDefinition).issues.length).toBeGreaterThan(0);
  });
  it('la comparaison de deux versions dit la consigne et la durée', () => {
    const def = { ...simpleMethod, workflows: [FLUX, ...simpleMethod.workflows] };
    const after = { ...def, workflows: def.workflows.map((w) => (w.key === 'visa' ? { ...w, states: w.states.map((s) => (s.key === 'en_cours' ? { ...s, maxDays: 8, description: 'Vérifier les pièces.' } : s)) } : w)) };
    const said = JSON.stringify(diffMethods(def, after));
    expect(said).toContain('consigne');
    expect(said).toContain('durée conseillée');
  });
});

describe('automatismes proposés par la méthode (D-634)', () => {
  const def = methodeIncident();
  const spec: FlowSpec = { typeKey: TYPE_INCIDENT.key, when: { kind: 'state', to: 'resolu' }, only: [], then: [{ kind: 'comment', text: 'Merci' }] };
  it('un automatisme valide est accepté et proposé ; nommer une personne ne l’est pas', () => {
    const good = withMethodFlows(def, [{ key: 'a', name: 'A', spec }]);
    expect(validateFlowsBlock(good.modules!.flows, good)).toEqual([]);
    expect(offeredFlows(good)).toHaveLength(1);
    const named = withMethodFlows(def, [{ key: 'a', name: 'A', spec: { ...spec, then: [{ kind: 'person', field: 'clos_par', name: 'Camille Durand' }] } }]);
    expect(offeredFlows(named)).toEqual([]);
    expect(validateFlowsBlock(named.modules!.flows, named)[0]!.message).toContain('nomme une personne');
  });
  it('le bloc vide est retiré, et un automatisme abîmé ne cache pas les autres', () => {
    expect(withMethodFlows(def, []).modules?.flows).toBeUndefined();
    const some = { ...def, modules: { ...def.modules, flows: { items: [{ key: 'x' }] } } } as MethodDefinition;
    expect(methodFlows(some)).toEqual([]);
    expect(validateFlowsBlock(some.modules!.flows, some).length).toBeGreaterThan(0);
  });
  it('un type inconnu est refusé à la publication et jamais proposé', () => {
    const bad = withMethodFlows(def, [{ key: 'a', name: 'A', spec: JSON.parse(JSON.stringify(spec).replace(TYPE_INCIDENT.key, 'parti')) as FlowSpec }]);
    expect(offeredFlows(bad)).toEqual([]);
    expect(validateFlowsBlock(bad.modules!.flows, bad).length).toBeGreaterThan(0);
  });
});

it('le contrat accepte les ajouts et refuse une durée nulle', () => {
  const def = { ...simpleMethod, projectRoles: ROLES, workflows: [FLUX, ...simpleMethod.workflows] };
  expect(MethodDefinitionSchema.safeParse(def).success).toBe(true);
  const bad = { ...def, workflows: [{ ...FLUX, states: FLUX.states.map((s) => ({ ...s, maxDays: 0 })) }, ...simpleMethod.workflows] };
  expect(MethodDefinitionSchema.safeParse(bad).success).toBe(false);
});
