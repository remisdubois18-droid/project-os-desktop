/**
 * SM-17 (1) — édition des documents attendus : fonctions pures de `studio/deliverable-editing.ts` (UC-09 ; D-133, ARB-I-08, ARB-I-12).
 * Aucun écran, aucun accès réseau.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { minimalForm } from '../../src/core/domain/method-reader';
import { validateMethodDraft } from '../../src/core/domain/method-validation';
import { phasesMethod } from '../../src/core/methods/builtin';
import {
  addCategory,
  addDeliverable,
  deliverablesAt,
  documentTypes,
  pointChoices,
  removeCategory,
  removeDeliverable,
  renameCategory,
  updateDeliverable,
} from '../../src/core/studio/deliverable-editing';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Méthode « Atelier » (format 2) : trois étapes, un point obligatoire en « cadrage », un point d'information, une règle qui cite un document. */
function atelier(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm17_edition';
  d.formatVersion = 2;
  d.phases[0].exit = { ...d.phases[0].exit, id: 'sortie_cadrage' };
  d.phases[0].points = [
    { id: 'pt_etude', label: 'Validation de l’étude', level: 'required', checks: [] },
    { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] },
  ];
  return d as MethodDefinition;
}
const ok = <T extends object>(r: T | { refused: string }): T => {
  expect(r, JSON.stringify(r)).not.toHaveProperty('refused');
  return r as T;
};
const refused = (r: object): string => {
  expect(r).toHaveProperty('refused');
  return (r as { refused: string }).refused;
};

describe('SM-17 (1) — saisir les six documents de l’Atelier', () => {
  it('six documents : étapes, obligation, catégorie, point ; ordre gardé ; identifiants neufs et distincts ; la méthode reste valide', () => {
    let def = atelier();
    const cat = ok(addCategory(def, 'Pilotage'));
    def = cat.def;
    const plan: { phase: string | null; label: string; obligation: 'required' | 'optional'; point?: string }[] = [
      { phase: 'cadrage', label: 'Fiche de demande', obligation: 'required' },
      { phase: 'cadrage', label: 'Dossier d’étude', obligation: 'required', point: 'pt_etude' },
      { phase: 'cadrage', label: 'Planning', obligation: 'optional' },
      { phase: 'cadrage', label: 'Analyse des données personnelles', obligation: 'optional' },
      { phase: 'realisation', label: 'Procès-verbal de recette', obligation: 'required' },
      { phase: null, label: 'Bilan du projet', obligation: 'required' },
    ];
    const ids: string[] = [];
    for (const d of plan) {
      const r = ok(addDeliverable(def, d.phase));
      def = r.def;
      ids.push(r.deliverableId);
      def = ok(updateDeliverable(def, r.deliverableId, { label: d.label, obligation: d.obligation, category: cat.categoryId, ...(d.point ? { point: d.point } : {}) })).def;
    }
    expect(new Set(ids).size).toBe(6);
    expect(ids.every((id) => /^doc_[a-z0-9]+$/.test(id))).toBe(true);
    expect(deliverablesAt(def, 'cadrage').map((d) => d.label)).toEqual(['Fiche de demande', 'Dossier d’étude', 'Planning', 'Analyse des données personnelles']);
    expect(deliverablesAt(def, 'realisation').map((d) => d.label)).toEqual(['Procès-verbal de recette']);
    expect(deliverablesAt(def, null).map((d) => [d.label, d.phase])).toEqual([['Bilan du projet', null]]);
    expect(def.deliverables).toHaveLength(6);
    expect(def.deliverables!.find((d) => d.label === 'Dossier d’étude')).toMatchObject({ point: 'pt_etude', category: cat.categoryId, obligation: 'required' });
    expect(validateMethodDraft(def).issues.map((i) => i.message)).toEqual([]);
  });

  it('un document neuf est facultatif, de la première sorte de document ; sa sorte se change parmi celles de la méthode', () => {
    const r = ok(addDeliverable(atelier(), 'cadrage'));
    const d = r.def.deliverables![0]!;
    expect(d).toMatchObject({ phase: 'cadrage', obligation: 'optional', typeKey: documentTypes(atelier())[0]!.key });
    expect(d.label).toBe('Document 1');
    expect(refused(updateDeliverable(r.def, r.deliverableId, { typeKey: 'sorte_inconnue' }))).toMatch(/sorte/i);
  });

  it('étape inconnue : refusée ; au-delà de la borne du plan (1 000) : refusée avec le nombre', () => {
    expect(refused(addDeliverable(atelier(), 'etape_inconnue'))).toMatch(/étape/);
    const d: Souple = atelier();
    d.deliverables = Array.from({ length: 1000 }, (_, i) => ({ id: `doc_${i}`, label: `D${i}`, phase: 'cadrage', typeKey: 'livrable', obligation: 'optional' }));
    expect(refused(addDeliverable(d, 'cadrage'))).toContain('1 000');
  });
});

describe('SM-17 — point demandé et obligation (ARB-I-08)', () => {
  const withDoc = (): { def: MethodDefinition; id: string } => {
    const r = ok(addDeliverable(atelier(), 'cadrage'));
    return { def: r.def, id: r.deliverableId };
  };

  it('points offerts : ceux de l’étape (niveau compris) et sa sortie quand elle a un identifiant', () => {
    expect(pointChoices(atelier(), 'cadrage').map((p) => [p.id, p.level])).toEqual([['pt_etude', 'required'], ['pt_info', 'info'], ['sortie_cadrage', 'required']]);
    expect(pointChoices(atelier(), 'realisation')).toEqual([]);
  });

  it('un point d’une autre étape, ou inconnu, est refusé', () => {
    const { def, id } = withDoc();
    expect(refused(updateDeliverable(def, id, { point: 'pt_inconnu' }))).toMatch(/point/);
  });

  it('obligatoire refusé sur un point « pour information » ; point « pour information » refusé pour un document obligatoire', () => {
    const { def, id } = withDoc();
    const sur = ok(updateDeliverable(def, id, { point: 'pt_info' })).def;
    expect(refused(updateDeliverable(sur, id, { obligation: 'required' }))).toMatch(/pour information/);
    const oblig = ok(updateDeliverable(def, id, { obligation: 'required' })).def;
    expect(refused(updateDeliverable(oblig, id, { point: 'pt_info' }))).toMatch(/pour information/);
    expect(ok(updateDeliverable(oblig, id, { point: 'pt_etude' })).def.deliverables![0]!.point).toBe('pt_etude');
  });

  it('retirer le point demandé le rend à la sortie de l’étape (`null`)', () => {
    const { def, id } = withDoc();
    const avec = ok(updateDeliverable(def, id, { point: 'pt_etude' })).def;
    expect('point' in ok(updateDeliverable(avec, id, { point: null })).def.deliverables![0]!).toBe(false);
  });
});

describe('SM-17 — retirer, catégories', () => {
  it('retirer un document le retire ; un document cité par une règle de la méthode n’est pas retiré, la règle est nommée', () => {
    const r = ok(addDeliverable(atelier(), 'cadrage'));
    expect(ok(removeDeliverable(r.def, r.deliverableId)).def.deliverables ?? []).toEqual([]);
    const d: Souple = structuredClone(r.def);
    d.conditionalRules = [{ id: 'regle_x', label: 'Données personnelles', when: { op: 'filled', field: 'objectif' }, then: [{ do: 'require', target: { kind: 'deliverable', id: r.deliverableId } }] }];
    const phrase = refused(removeDeliverable(d, r.deliverableId));
    expect(phrase).toContain('Données personnelles');
    expect(phrase).not.toContain(r.deliverableId);
  });

  it('ajouter un document puis le retirer rend la méthode à son format d’origine (la plus ancienne forme qui suffit)', () => {
    const v1: Souple = structuredClone(phasesMethod);
    const r = ok(addDeliverable(v1, 'cadrage'));
    expect(minimalForm(r.def).formatVersion).toBe(2);
    const sans = ok(removeDeliverable(r.def, r.deliverableId)).def;
    expect(minimalForm(sans).formatVersion).toBe(1);
  });

  it('catégories : ajout (identifiant neuf), renommage, retrait qui détache les documents et les nomme', () => {
    let def = atelier();
    const c = ok(addCategory(def, '  Pilotage  '));
    def = c.def;
    expect(def.deliverableCategories).toEqual([{ id: c.categoryId, label: 'Pilotage' }]);
    expect(refused(addCategory(def, 'pilotage'))).toMatch(/existe déjà/);
    expect(refused(addCategory(def, '   '))).toMatch(/nom/);
    const r = ok(addDeliverable(def, 'cadrage'));
    def = ok(updateDeliverable(r.def, r.deliverableId, { category: c.categoryId, label: 'Charte' })).def;
    def = renameCategory(def, c.categoryId, 'Gouvernance');
    expect(def.deliverableCategories![0]!.label).toBe('Gouvernance');
    const sans = removeCategory(def, c.categoryId);
    expect(sans.released).toEqual(['Charte']);
    expect('category' in sans.def.deliverables![0]!).toBe(false);
    expect(sans.def.deliverableCategories ?? []).toEqual([]);
  });

  it('une catégorie inconnue est refusée', () => {
    const r = ok(addDeliverable(atelier(), 'cadrage'));
    expect(refused(updateDeliverable(r.def, r.deliverableId, { category: 'cat_inconnue' }))).toMatch(/catégorie/);
  });
});
