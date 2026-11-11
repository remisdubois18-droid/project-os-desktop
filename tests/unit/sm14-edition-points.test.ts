/**
 * SM-14 — édition des points de validation, partie pure (`src/core/studio/milestone-editing.ts`) et contrôle à la vérification
 * (`src/core/domain/method-validation.ts`). Critères (4) et (5) du plan ; L2 de SM-13 (`changeCheckKind` garde l'`id`).
 * Mots : « pour information », « obligatoire », « exception justifiée » ; jamais « bloquant » comme niveau d'un point.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, PhaseCheck } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { METHOD_WRITE_LIMITS } from '../../src/core/domain/method-validation';
import {
  STEP_COLORS,
  addPoint,
  changeCheckKind,
  colorLabel,
  documentsDemanding,
  milestoneIsEmpty,
  movePoint,
  removePoint,
  setPointLevel,
  withStepColor,
} from '../../src/core/studio/milestone-editing';
import { methodElementIds } from '../../src/core/studio/ids';
import { definitionV2Essai } from '../helpers/journal-technique';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const base = (): Souple => definitionV2Essai('user.sm14_edition');
const points = (def: Souple, step = 'cadrage'): Souple[] => def.phases.find((p: Souple) => p.key === step).points ?? [];
const ids = (def: Souple) => points(def).map((p) => p.id);

describe('SM-14 — ajouter, retirer, déplacer un point', () => {
  it('un point neuf est « obligatoire », porte un identifiant neuf (jamais tiré du libellé) et ne casse aucun identifiant', () => {
    const def = base();
    const r = addPoint(def, 'cadrage');
    if ('refused' in r) throw new Error(r.refused);
    expect(points(r.def)).toHaveLength(3);
    const ajoute = points(r.def).find((p) => p.id === r.pointId);
    expect(ajoute).toMatchObject({ level: 'required', checks: [] });
    expect(typeof ajoute.label).toBe('string');
    expect(ajoute.label.length).toBeGreaterThan(0);
    expect(ajoute.id).toMatch(/^pt_[a-z0-9]+$/);
    expect(ajoute.id).not.toContain(String(ajoute.label).toLowerCase());
    const tous = methodElementIds(r.def);
    expect(new Set(tous).size).toBe(tous.length);
    // L'entrée n'est jamais modifiée.
    expect(points(def)).toHaveLength(2);
    expect(validateMethodDefinition(r.def).issues).toEqual([]);
  });

  it('ajouter à une étape qui n’avait aucun point : la liste est créée', () => {
    const r = addPoint(base(), 'realisation');
    if ('refused' in r) throw new Error(r.refused);
    expect(points(r.def, 'realisation')).toHaveLength(1);
  });

  it('au-delà de 20 points par étape : refusé par une phrase (borne du contrat)', () => {
    let def = base();
    for (let k = points(def).length; k < METHOD_WRITE_LIMITS.pointsPerPhase; k++) {
      const r = addPoint(def, 'cadrage');
      if ('refused' in r) throw new Error(r.refused);
      def = r.def;
    }
    expect(points(def)).toHaveLength(METHOD_WRITE_LIMITS.pointsPerPhase);
    const r = addPoint(def, 'cadrage');
    expect('refused' in r && r.refused).toMatch(/20 points/);
  });

  it('retirer un point : il disparaît, les documents qui le demandaient ne le demandent plus et sont nommés', () => {
    const r = removePoint(base(), 'cadrage', 'pt_revue');
    if ('refused' in r) throw new Error(r.refused); // SM-24 (D7) : le retrait peut être refusé ; ici aucune règle ne cite le point
    expect(ids(r.def)).toEqual(['pt_info']);
    expect(r.released).toEqual(['Note de cadrage']);
    const docs = (r.def as Souple).deliverables;
    expect(docs[0]).not.toHaveProperty('point');
    expect(docs[0].label).toBe('Note de cadrage');
    expect(validateMethodDefinition(r.def).issues).toEqual([]);
  });

  it('déplacer : un rang de plus ou de moins, sans effet aux extrémités, entrée intacte', () => {
    const def = base();
    expect(ids(movePoint(def, 'cadrage', 'pt_revue', 1))).toEqual(['pt_info', 'pt_revue']);
    expect(ids(movePoint(def, 'cadrage', 'pt_info', -1))).toEqual(['pt_info', 'pt_revue']);
    expect(ids(movePoint(def, 'cadrage', 'pt_revue', -1))).toEqual(['pt_revue', 'pt_info']);
    expect(ids(movePoint(def, 'cadrage', 'pt_info', 1))).toEqual(['pt_revue', 'pt_info']);
    expect(ids(def)).toEqual(['pt_revue', 'pt_info']);
  });
});

describe('SM-14 (4) — un document obligatoire ne se demande pas à un point « pour information »', () => {
  it('à l’écran : passer un point à « pour information » est refusé, par une phrase qui nomme le document et le point', () => {
    const def = base();
    expect(documentsDemanding(def, 'pt_revue')).toEqual(['Note de cadrage']);
    const r = setPointLevel(def, 'cadrage', 'pt_revue', 'info');
    expect('refused' in r).toBe(true);
    const phrase = 'refused' in r ? r.refused : '';
    expect(phrase).toContain('Note de cadrage');
    expect(phrase).toMatch(/pour information/);
    expect(phrase).not.toMatch(/pt_|doc_/);
    expect(points(def)[0].level).toBe('required');
  });

  it('un document facultatif ne s’oppose pas ; le niveau « obligatoire » se rétablit toujours', () => {
    const def = base();
    def.deliverables[0].obligation = 'optional';
    expect(documentsDemanding(def, 'pt_revue')).toEqual([]);
    const r = setPointLevel(def, 'cadrage', 'pt_revue', 'info');
    if ('refused' in r) throw new Error(r.refused);
    expect(points(r.def)[0].level).toBe('info');
    const back = setPointLevel(r.def, 'cadrage', 'pt_revue', 'required');
    if ('refused' in back) throw new Error(back.refused);
    expect(points(back.def)[0].level).toBe('required');
  });

  it('à la vérification : bloquant, message par libellés, aucun identifiant', () => {
    const def = base();
    expect(validateMethodDefinition(def).issues).toEqual([]);
    def.deliverables[0].point = 'pt_info';
    const issues = validateMethodDefinition(def).issues;
    const hit = issues.filter((i) => /Note de cadrage/.test(i.message) && /Point d’information/.test(i.message));
    expect(hit).toHaveLength(1);
    expect(hit[0]!.message).not.toMatch(/pt_|doc_/);
    expect(hit[0]!.path).toBe('deliverables[0].point');
    // Document facultatif sur un point « pour information » : permis tant qu'aucune règle de la méthode ne peut le rendre obligatoire
    // (SM-24, TARGET §6 : la règle de l'essai qui le rend obligatoire est retirée pour ce témoin).
    def.deliverables[0].obligation = 'optional';
    def.conditionalRules = [];
    expect(validateMethodDefinition(def).issues).toEqual([]);
  });
});

describe('SM-14 (5) — la couleur d’une étape est toujours nommée', () => {
  it('huit couleurs de départ, chacune avec un nom écrit et une valeur ; aucun nom propre à une organisation', () => {
    expect(STEP_COLORS).toHaveLength(8);
    expect(new Set(STEP_COLORS.map((c) => c.name)).size).toBe(8);
    expect(new Set(STEP_COLORS.map((c) => c.value)).size).toBe(8);
    for (const c of STEP_COLORS) {
      expect(c.name).toMatch(/^[A-ZÉ][a-zéèêû]+$/);
      expect(c.value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('le nom écrit : « Aucune », le nom de la liste, ou « Couleur personnalisée ‹valeur› » ; jamais la valeur seule', () => {
    expect(colorLabel(undefined)).toBe('Aucune');
    expect(colorLabel(STEP_COLORS[0]!.value)).toBe(STEP_COLORS[0]!.name);
    expect(colorLabel('blue')).toBe('Couleur personnalisée blue');
    expect(colorLabel('#123456')).toBe('Couleur personnalisée #123456');
  });

  it('poser une couleur, la retirer ; l’entrée n’est jamais modifiée', () => {
    const def = base();
    delete def.phases[0].color;
    const posee = withStepColor(def, 'cadrage', STEP_COLORS[2]!.value);
    expect(posee.phases[0]!.color).toBe(STEP_COLORS[2]!.value);
    expect(def.phases[0].color).toBeUndefined();
    const retiree = withStepColor(posee, 'cadrage', null);
    expect(retiree.phases[0]).not.toHaveProperty('color');
  });
});

describe('SM-14 (L2 de SM-13) — ne rien perdre en éditant', () => {
  it('un jalon n’est « vide » que s’il ne porte aucun membre : un identifiant, une description ou un niveau suffisent à le garder', () => {
    expect(milestoneIsEmpty({ checks: [] })).toBe(true);
    expect(milestoneIsEmpty({ checks: [], label: '', derogable: false } as Souple)).toBe(true);
    for (const m of [{ label: 'Fin' }, { derogable: true }, { deciderRole: 'sponsor' }, { id: 'pt_sortie' }, { description: 'Texte' }, { level: 'required' }, { appliesByDefault: false }]) {
      expect(milestoneIsEmpty({ checks: [], ...m } as Souple), JSON.stringify(m)).toBe(false);
    }
    expect(milestoneIsEmpty({ checks: [{ kind: 'project', condition: { op: 'filled', field: 'title' }, message: 'x' }] } as Souple)).toBe(false);
  });

  it('`changeCheckKind` vers une autre nature garde l’`id` du prérequis', () => {
    const def = base() as MethodDefinition;
    const check = { id: 'pre_a', kind: 'all_items', typeKeys: ['livrable'], scope: 'phase', condition: { op: 'filled', field: 'title' }, message: 'Tous.' } as unknown as PhaseCheck;
    const next = changeCheckKind(check, 'min_items', def, def.phases[0]!);
    expect(next).toMatchObject({ kind: 'min_items', id: 'pre_a' });
    const projet = changeCheckKind(check, 'project', def, def.phases[0]!);
    expect(projet).toMatchObject({ kind: 'project', id: 'pre_a' });
  });
});
