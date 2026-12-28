/** D-779, D-780 — suivi d'un déploiement : réglage de la méthode, état des cases, avancement des vagues, courbe du prévu face au fait. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import {
  addGridStep, curveGap, filterRows, GRID_PRESETS, gridTypes, groupings, moveGridStep, removeGridStep, renameGridStep, resolveRolloutConfig, rolloutCurve, rolloutGroups, rolloutRow, rolloutRows, rolloutTotals, setGridField, stepTotals,
  validateRolloutBlock, withoutGrid, withoutRollout, withRecommendedRollout, withRolloutGrid, type RolloutConfig,
} from '../../src/core/rollout';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { agileMethod, item } from '../fixtures/bao19/method';

const base = agileMethod('essai.deploiement');
const def = withRecommendedRollout(base);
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
    const own = gridTypes(base).find((t) => t.key === 'histoire')!;
    const next = withRolloutGrid(base, { typeKey: 'histoire', label: '', pluralLabel: '', kinds: [], steps: ['Relevé', 'relevé ', 'Contrôle'] });
    expect(validateMethodDefinition(next).issues).toEqual([]);
    const type = next.objectTypes.find((t) => t.key === 'histoire')!;
    expect(type.fields.slice(0, own.fields.length)).toEqual(own.fields);
    expect(type.workflow).toBe(own.workflow);
    expect(resolveRolloutConfig(next).config!.grids[0]!.steps.map((s) => s.label)).toEqual(['relevé', 'Contrôle']);
    expect(gridTypes(next).some((t) => t.key === 'histoire')).toBe(false);
  });
  it('retirée puis remise sur le même type, une grille retrouve ses champs', () => {
    const spec = { typeKey: 'histoire', label: '', pluralLabel: '', kinds: [], steps: ['Relevé', 'Contrôle'] };
    const once = withRolloutGrid(base, spec);
    const off = withoutGrid(once, 'histoire');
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
    expect(filterRows(rows, 'finished', '', grid).map((r) => r.item.title)).toEqual(['A', 'B']);
    expect(filterRows(rows, 'open', 'SUD', grid).map((r) => r.item.title)).toEqual(['C']);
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
});
