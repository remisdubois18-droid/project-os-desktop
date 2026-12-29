/** D-779, D-780 — suivi d'un déploiement : réglage de la méthode, état des cases, avancement des vagues, courbe du prévu face au fait. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { finishesParent, parentDoneFlow } from '../../src/core/domain/flows';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import {
  addGridStep, curveGap, filterRows, GRID_PRESETS, equipmentByRow, equipmentToFollow, equipmentValue, gridTypes, groupings, moveGridStep, removeGridStep, renameGridStep, resolveRolloutConfig, rolloutCurve, rolloutGroups, rolloutRow, rolloutRows, rolloutTotals, setGridField, stepTotals,
  validateRolloutBlock, withoutGrid, withoutLostEquipment, withoutRollout, withGridEquipment, withRecommendedRollout, withRolloutGrid, type RolloutConfig,
} from '../../src/core/rollout';
import { resolveProcurementConfig } from '../../src/core/procurement/config';
import { BUILTIN_METHODS, simpleMethod } from '../../src/core/methods/builtin';
import { followingStatus } from '../../src/renderer/features/rollout/rollout-run';
import { agileMethod, item } from '../fixtures/bao19/method';

const base = agileMethod('essai.deploiement');
const def = withRecommendedRollout(base);
/** Avec des actions, que leurs étapes peuvent terminer : le carnet de `base` se termine par décision. */
const plain = simpleMethod;
const config = resolveRolloutConfig(def).config!;
const grid = config.grids[0]!;
const [prep, install, verif, mes] = grid.steps as [(typeof grid.steps)[0], (typeof grid.steps)[0], (typeof grid.steps)[0], (typeof grid.steps)[0]];
const TODAY = '2026-03-10';
const target = (state: string, fields: Record<string, unknown> = {}, title?: string) => item(grid.typeKey, state, fields, title);
const wave = (title: string, state = 'en_cours', debut = '2026-03-01') => item(config.waveType!, state, { debut, fin: '2026-03-31' }, title);
const states = (i: Item) => rolloutRow(def, grid, i, TODAY).cells.map((c) => c.state);
const allDone = Object.fromEntries(grid.steps.map((s, n) => [s.doneField, `2026-03-0${n + 1}`]));

describe('réglage de la méthode', () => {
  it('l’exemple recommandé donne une méthode valide, sans toucher à celle reçue', () => {
    expect(base.modules?.rollout).toBeUndefined();
    expect(validateMethodDefinition(def).issues).toEqual([]);
    expect(resolveRolloutConfig(def).issues).toEqual([]);
    expect(grid.steps.map((s) => s.label)).toEqual(['Préparation', 'Installation', 'Vérification', 'Mise en service']);
    expect(withRecommendedRollout(def)).toEqual(def);
  });
  it('il s’ajoute à toutes les méthodes fournies', () => {
    for (const m of BUILTIN_METHODS) {
      const next = withRecommendedRollout(m);
      expect([m.key, validateMethodDefinition(next).issues, resolveRolloutConfig(next).issues]).toEqual([m.key, [], []]);
    }
  });
  it('les trois grilles proposées tiennent ensemble, avec une seule sorte de vague', () => {
    const three = GRID_PRESETS.reduce<MethodDefinition>((d, p) => withRolloutGrid(d, p), base);
    expect(validateMethodDefinition(three).issues).toEqual([]);
    const c = resolveRolloutConfig(three).config!;
    expect(c.grids).toHaveLength(3);
    expect(three.objectTypes.length).toBe(base.objectTypes.length + 4);
    expect(new Set(three.objectTypes.map((t) => t.refPrefix)).size).toBe(three.objectTypes.length);
  });
  it('un type existant garde ses champs et ses statuts', () => {
    const own = gridTypes(plain).find((t) => t.key === 'action')!;
    const next = withRolloutGrid(plain, { typeKey: 'action', label: '', pluralLabel: '', kinds: [], steps: ['Relevé', 'relevé ', 'Contrôle'] });
    expect(validateMethodDefinition(next).issues).toEqual([]);
    const type = next.objectTypes.find((t) => t.key === 'action')!;
    expect(type.fields.slice(0, own.fields.length)).toEqual(own.fields);
    expect(type.workflow).toBe(own.workflow);
    expect(resolveRolloutConfig(next).config!.grids[0]!.steps.map((s) => s.label)).toEqual(['relevé', 'Contrôle']);
    expect(gridTypes(next).some((t) => t.key === 'action')).toBe(false);
  });
  it('retirée puis remise sur le même type, une grille retrouve ses champs', () => {
    const spec = { typeKey: 'action', label: '', pluralLabel: '', kinds: [], steps: ['Relevé', 'Contrôle'] };
    const once = withRolloutGrid(plain, spec);
    const off = withoutGrid(once, 'action');
    expect(off.modules?.rollout).toBeUndefined();
    expect(withRolloutGrid(off, spec)).toEqual(once);
  });
  it('étapes : ajouter, renommer, déplacer, retirer ; la méthode reste valide', () => {
    let d = addGridStep(def, grid.typeKey, 'Formation');
    d = renameGridStep(d, grid.typeKey, prep.key, 'Visite');
    d = moveGridStep(d, grid.typeKey, 4, -4);
    d = removeGridStep(d, grid.typeKey, verif.key);
    const g = resolveRolloutConfig(d).config!.grids[0]!;
    const type = d.objectTypes.find((t) => t.key === grid.typeKey)!;
    expect(g.steps.map((s) => s.label)).toEqual(['Formation', 'Visite', 'Installation', 'Mise en service']);
    expect(type.roles).toMatchObject({ start: g.steps[0]!.plannedField, due: mes.plannedField });
    expect(type.fields.find((f) => f.key === prep.plannedField)!.label).toBe('Visite : prévu le');
    // Les dates d'une étape retirée restent des champs, et son choix reste lisible.
    expect(type.fields.some((f) => f.key === verif.doneField)).toBe(true);
    expect(type.fields.find((f) => f.key === g.skippedField)!.options!.map((o) => o.key)).toContain(verif.key);
    expect(validateMethodDefinition(d).issues).toEqual([]);
    // La même étape remise retrouve ses dates.
    expect(resolveRolloutConfig(addGridStep(d, grid.typeKey, 'Vérification')).config!.grids[0]!.steps[4]!.doneField).toBe(verif.doneField);
  });
  it('un bloc faux est rendu avec ses raisons, jamais par une exception', () => {
    const bad = (change: (c: RolloutConfig) => void) => {
      const c = structuredClone(config);
      change(c);
      return validateRolloutBlock(c, def).map((i) => i.path);
    };
    expect(validateRolloutBlock('x').length).toBeGreaterThan(0);
    expect(bad((c) => void (c.grids[0]!.typeKey = 'inconnu'))).toEqual(['modules.rollout.grids.0.typeKey']);
    expect(bad((c) => void (c.grids[0]!.steps[1]!.doneField = prep.doneField))).toEqual(['modules.rollout.grids.0.steps.1.doneField']);
    expect(bad((c) => void (c.grids[0]!.steps[0]!.plannedField = 'nature'))).toEqual(['modules.rollout.grids.0.steps.0.plannedField']);
    expect(bad((c) => void (c.waveType = 'histoire'))).toEqual(['modules.rollout.grids.0.waveField']);
    expect(bad((c) => void c.grids.push(structuredClone(grid)))).toEqual(['modules.rollout.grids.1.typeKey']);
    expect(bad((c) => void c.grids[0]!.steps.push({ key: 'autre', label: 'Autre', plannedField: 'x', doneField: 'y' }))).toContain('modules.rollout.grids.0.skippedField');
    expect(setGridField(def, grid.typeKey, 'placeField', 'vague')).toBeNull();
    expect(resolveRolloutConfig(setGridField(def, grid.typeKey, 'placeField', '')!).config!.grids[0]!.placeField).toBeUndefined();
    expect(withoutRollout(def).modules?.rollout).toBeUndefined();
  });
});

describe('état d’une ligne', () => {
  it('faite, sans objet, en retard, prévue, vide', () => {
    expect(states(target('en_cours', { [prep.doneField]: '2026-03-01', [install.plannedField]: '2026-03-09', [verif.plannedField]: TODAY, etapes_sans_objet: [mes.key] }))).toEqual(['done', 'late', 'planned', 'skipped']);
    expect(states(target('a_faire'))).toEqual(['empty', 'empty', 'empty', 'empty']);
  });
  it('bloquée : l’étape où elle est arrêtée, avec sa raison ; le retard compte toujours', () => {
    const r = rolloutRow(def, grid, target('bloque', { [prep.doneField]: '2026-03-01', [install.plannedField]: '2026-03-02', raison_blocage: ' Prise réseau absente ' }), TODAY);
    expect(r.cells.map((c) => c.state)).toEqual(['done', 'blocked', 'empty', 'empty']);
    expect(r).toMatchObject({ blocked: true, late: true, reason: 'Prise réseau absente', finished: false });
  });
  it('finie par son statut ou par ses étapes ; annulée, elle ne compte pas', () => {
    expect(rolloutRow(def, grid, target('termine', { [install.plannedField]: '2026-01-01' }), TODAY)).toMatchObject({ finished: true, stepsDone: false, late: false });
    expect(rolloutRow(def, grid, target('en_cours', allDone), TODAY)).toMatchObject({ finished: true, stepsDone: true });
    const rows = rolloutRows(def, grid, [target('termine'), target('abandonne', allDone), target('bloque'), target('a_faire')], TODAY);
    expect(rolloutTotals(rows)).toEqual({ total: 3, finished: 1, late: 0, blocked: 1, cancelled: 1 });
  });
  it('toutes les étapes sans objet : rien n’est fini pour autant', () => {
    expect(rolloutRow(def, grid, target('a_faire', { etapes_sans_objet: grid.steps.map((s) => s.key) }), TODAY)).toMatchObject({ stepsDone: false, finished: false });
  });
});

describe('vagues et groupes', () => {
  const w1 = wave('Vague 1');
  const w2 = wave('Vague 2', 'a_venir', '2026-04-01');
  const items = [w2, w1, target('termine', { vague: w1.id, lieu: 'Site nord' }, 'A'), target('en_cours', { ...allDone, vague: w1.id, lieu: 'site Nord', nature: 'poste' }, 'B'), target('a_faire', { lieu: 'Site sud' }, 'C'), target('a_faire', { vague: 'effacee' }, 'D')];
  const rows = rolloutRows(def, grid, items, TODAY);
  it('par vague, dans l’ordre des dates ; une vague dont tout est fini est à terminer ; le reste est dit sans vague', () => {
    const groups = rolloutGroups(def, config, grid, 'wave', rows, items);
    expect(groups.map((g) => [g.label, g.totals.finished, g.totals.total, g.ready])).toEqual([['Vague 1', 2, 2, true], ['Vague 2', 0, 0, false], [null, 0, 2, false]]);
    expect(rolloutGroups(def, config, grid, 'wave', rows.slice(0, 1), items, false).map((g) => g.label)).toEqual(['Vague 1']);
  });
  it('par lieu, sans tenir compte des majuscules ; par nature', () => {
    expect(rolloutGroups(def, config, grid, 'place', rows, items).map((g) => [g.label, g.rows.length])).toEqual([['Site nord', 2], ['Site sud', 1], [null, 1]]);
    expect(rolloutGroups(def, config, grid, 'kind', rows, items).map((g) => [g.label, g.rows.length])).toEqual([['Poste', 1], [null, 3]]);
    expect(groupings(config, grid)).toEqual(['wave', 'place', 'kind', 'none']);
  });
  it('filtre par situation et par mots', () => {
    expect(filterRows(def, rows, 'finished', '', grid).map((r) => r.item.title)).toEqual(['A', 'B']);
    expect(filterRows(def, rows, 'open', 'SUD', grid).map((r) => r.item.title)).toEqual(['C']);
    expect(stepTotals(rows, prep.key)).toEqual({ done: 1, total: 4 });
  });
});

describe('courbe du prévu face au fait', () => {
  const rows = rolloutRows(
    def,
    grid,
    [
      target('en_cours', { ...allDone, [mes.plannedField]: '2026-03-03' }),
      target('en_cours', { [mes.plannedField]: '2026-03-05' }),
      target('a_faire', { [mes.plannedField]: '2026-03-20', [prep.doneField]: '2026-03-08' }),
      target('termine'),
      target('abandonne', { [mes.plannedField]: '2026-03-04' }),
    ],
    TODAY,
  );
  it('cumule par jour, s’arrête à aujourd’hui pour le fait, et dit ce qui manque', () => {
    const c = rolloutCurve(rows, null, TODAY)!;
    expect(c).toMatchObject({ unit: 'day', total: 4, unplanned: 1, undated: 1 });
    expect(c.points[0]).toEqual({ label: '03/03', planned: 1, done: 0 });
    expect(c.points[1]).toMatchObject({ planned: 1, done: 1 });
    expect(c.points[7]).toEqual({ label: '10/03', planned: 2, done: 1 });
    expect(c.points[8]!.done).toBeNull();
    expect(c.points.at(-1)).toMatchObject({ planned: 3, done: null });
    expect(curveGap(rows, null, TODAY)).toEqual({ planned: 2, done: 1 });
  });
  it('pour une étape, et sans date : rien à dessiner', () => {
    expect(rolloutCurve(rows, prep.key, TODAY)!.points.at(-1)).toMatchObject({ done: 2 });
    expect(rolloutCurve(rows, verif.key, TODAY)).toMatchObject({ undated: 0 });
    expect(rolloutCurve(rolloutRows(def, grid, [target('a_faire')], TODAY), null, TODAY)).toBeNull();
  });
  it('par semaine puis par mois quand la durée s’allonge', () => {
    const spread = (end: string) => rolloutCurve(rolloutRows(def, grid, [target('a_faire', { [mes.plannedField]: '2026-01-01' }), target('a_faire', { [mes.plannedField]: end })], TODAY), null, TODAY)!;
    expect(spread('2026-06-30')).toMatchObject({ unit: 'week' });
    expect(spread('2026-06-30').points[0]!.label).toBe('29/12');
    expect(spread('2027-12-31')).toMatchObject({ unit: 'month' });
    expect(spread('2027-12-31').points).toHaveLength(24);
  });
  it('une date à plus de dix ans n’est pas dessinée, et la courbe reste courte', () => {
    for (const odd of ['9999-12-31', '0202-01-01', '2206-01-01', '1026-03-10']) {
      const c = rolloutCurve(rolloutRows(def, grid, [target('a_faire', { [mes.plannedField]: '2026-03-20' }), target('a_faire', { [mes.plannedField]: odd })], TODAY), null, TODAY)!;
      expect([odd, c.far, c.points.length, c.points[0]!.label]).toEqual([odd, 1, 1, '20/03']);
    }
  });
});

describe('corrections de la relecture', () => {
  it('une vague attend les lignes de toutes les grilles', () => {
    const two = withRolloutGrid(def, GRID_PRESETS[1]!);
    const c = resolveRolloutConfig(two).config!;
    const [g1, g2] = c.grids as [(typeof c.grids)[0], (typeof c.grids)[0]];
    const v = wave('V');
    const items = (state: string) => [v, item(g1.typeKey, 'termine', { [g1.waveField!]: v.id }), item(g2.typeKey, state, { [g2.waveField!]: v.id })];
    const first = (state: string) => rolloutGroups(two, c, g1, 'wave', rolloutRows(two, g1, items(state), TODAY), items(state))[0]!;
    expect([first('a_faire').ready, first('a_faire').elsewhere]).toEqual([false, 1]);
    expect([first('termine').ready, first('abandonne').ready]).toEqual([true, true]);
  });
  it('un lieu choisi dans une liste se cherche par son nom', () => {
    const next: MethodDefinition = structuredClone(def);
    const field = next.objectTypes.find((t) => t.key === grid.typeKey)!.fields.find((f) => f.key === grid.placeField)!;
    Object.assign(field, { type: 'enum', options: [{ key: 'bat_a', label: 'Bâtiment Nord' }] });
    const list = rolloutRows(next, grid, [target('a_faire', { [grid.placeField!]: 'bat_a' })], TODAY);
    expect(filterRows(next, list, 'all', 'batiment nord', grid)).toHaveLength(1);
  });
  it('un type fini par une décision ne devient pas une grille', () => {
    expect(gridTypes(BUILTIN_METHODS[0]!).some((t) => t.traits.some((x) => ['deliverable', 'milestone', 'decision', 'meeting', 'document'].includes(x)))).toBe(false);
  });
  it('une ligne bloquée « à faire » ne se débloque pas en avançant ; une fin décidée par une personne non plus', () => {
    const next: MethodDefinition = structuredClone(def);
    const type = next.objectTypes.find((t) => t.key === grid.typeKey)!;
    next.workflows.find((w) => w.key === type.workflow)!.states.find((s) => s.blocked)!.category = 'todo';
    const options = [{ to: 'en_cours', allowed: true }, { to: 'termine', allowed: true }] as never;
    expect(followingStatus(next, grid, TODAY)(target('bloque', { [prep.doneField]: '2026-03-01' }), options)).toBeNull();
    expect(followingStatus(next, grid, TODAY)(target('en_cours', allDone), options)).toBe('termine');
    type.traits = ['deliverable'];
    expect(followingStatus(next, grid, TODAY)(target('en_cours', allDone), options)).toEqual({ why: 'sa fin se décide depuis la fiche' });
  });
  it('« Toujours le faire » ne reconnaît que l’automatisme qui termine le parent', () => {
    const type = plain.objectTypes.find((t) => t.key === 'action')!;
    const spec = parentDoneFlow(plain, type)!;
    expect(finishesParent(plain, type, spec)).toEqual({ yes: true, only: true });
    const say = { kind: 'comment', text: 'Fini' } as const;
    expect(finishesParent(plain, type, { ...spec, then: [say] })).toEqual({ yes: false, only: false });
    expect(finishesParent(plain, type, { ...spec, then: [...spec.then, say] })).toEqual({ yes: true, only: false });
  });
});

describe('matériel reçu (D-782)', () => {
  const phases = BUILTIN_METHODS.find((m) => m.key === 'builtin.phases' && m.version === '1.16.0')!;
  const full = withRecommendedRollout(phases);
  const g = resolveRolloutConfig(full).config!.grids[0]!;
  const gear = (state: string, title: string, fields: Record<string, unknown> = {}) => item('materiel', state, fields, title);
  const cfg = resolveProcurementConfig(phases).config!.equipment![0]!;
  const flow = phases.workflows.find((w) => w.key === phases.objectTypes.find((t) => t.key === 'materiel')!.workflow)!;
  const stateOf = (category: string) => flow.states.find((s) => s.category === category)!.key;

  it('une méthode qui suit son matériel relie ses lignes ; une autre non', () => {
    expect(validateMethodDefinition(full).issues).toEqual([]);
    expect(full.objectTypes.find((t) => t.key === g.typeKey)!.fields.find((f) => f.key === g.equipmentField)).toMatchObject({ type: 'references', refType: 'materiel' });
    expect(resolveRolloutConfig(withRecommendedRollout(simpleMethod)).config!.grids[0]).not.toHaveProperty('equipmentField');
  });
  it('le lien s’ajoute à une grille déjà là, et se refuse vers autre chose qu’un matériel', () => {
    const own = withRolloutGrid(phases, { typeKey: 'action', label: '', pluralLabel: '', kinds: [], steps: ['Pose'] });
    expect(resolveRolloutConfig(own).config!.grids[0]!.equipmentField).toBeUndefined();
    const linked = withGridEquipment(own, 'action');
    expect(validateMethodDefinition(linked).issues).toEqual([]);
    const key = resolveRolloutConfig(linked).config!.grids[0]!.equipmentField!;
    // Retiré puis remis : le même champ, avec ce qui y est saisi.
    expect(withGridEquipment(setGridField(linked, 'action', 'equipmentField', '')!, 'action')).toEqual(linked);
    expect(setGridField(linked, 'action', 'equipmentField', 'vague')).toBeNull();
    expect(withGridEquipment(withRolloutGrid(simpleMethod, { typeKey: 'action', label: '', pluralLabel: '', kinds: [], steps: ['Pose'] }), 'action').modules!.rollout).not.toHaveProperty('grids.0.equipmentField');
    // Sans matériel suivi dans les achats, le réglage dit ce qui ne va plus.
    const { equipment: _gone, ...rest } = linked.modules!.procurement as Record<string, unknown>;
    expect(resolveRolloutConfig({ ...linked, modules: { ...linked.modules, procurement: rest } }).issues.map((i) => i.path)).toEqual(['modules.rollout.grids.0.equipmentField']);
    expect(key).toBe('materiel_deploye');
    const kept = resolveRolloutConfig(withoutLostEquipment({ ...linked, modules: { ...linked.modules, procurement: rest } }));
    expect([kept.issues, kept.config!.grids[0]!.steps.length, kept.config!.grids[0]!.equipmentField]).toEqual([[], 1, undefined]);
    expect(withoutLostEquipment(linked)).toEqual(linked);
  });
  it('chaque ligne dit où en est son matériel ; seul ce qui est en stock et pas encore suivi se propose', () => {
    const screen = gear(stateOf('done'), 'Écran', { [cfg.serialField!]: 'SN-1', [cfg.handoverField!]: '2026-03-04' });
    const arm = gear(flow.initial, 'Bras');
    const spare = gear(flow.initial, 'Clavier', { [cfg.serialField!]: 'SN-9' });
    const old = gear(stateOf('cancelled'), 'Vieux');
    const row = item(g.typeKey, 'a_faire', { [g.equipmentField!]: [screen.id, arm.id, 'disparu'] }, 'Bureau 12');
    const items = [screen, arm, spare, old, row];
    expect(equipmentByRow(full, g, items).get(row.id)!.map((e) => `${e.name} : ${e.words}`)).toEqual(['Écran, SN-1 : remis le 04/03/2026', 'Bras : reçu, pas encore remis']);
    expect(equipmentToFollow(full, g, items).map((e) => e.name)).toEqual(['Clavier, SN-9']);
    expect(equipmentValue(full, g, spare.id)).toEqual({ [g.equipmentField!]: [spare.id] });
    expect(equipmentToFollow(full, g, items.map((i) => (i === row ? { ...row, deletedAt: '2026-03-05T00:00:00.000Z' } : i))).map((e) => e.name)).toEqual(['Bras', 'Clavier, SN-9']);
  });
});

it('filtre « Bloquées » : seulement les lignes bloquées (VIT-10)', () => {
  const rows = rolloutRows(def, grid, [target('a_faire', {}, 'Libre'), target('a_faire', {}, 'Bloquée')], TODAY).map((r) => ({ ...r, blocked: r.item.title === 'Bloquée' }));
  expect(filterRows(def, rows, 'blocked', '', grid).map((r) => r.item.title)).toEqual(['Bloquée']);
  expect(filterRows(def, rows, 'all', '', grid)).toHaveLength(2);
});
