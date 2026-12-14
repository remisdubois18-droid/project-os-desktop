/**
 * Désignation d'un compte sur une action (UC-08, Q-DES (b), tranche ACC-1a de `uc08-visibilite` v14) : tout champ
 * `person` d'un type porteur du trait `action`, selon la méthode du projet, comparé à l'égalité stricte (sans
 * normalisation). Fonctions pures de `src/core/people/designation.ts`, importées directement (pas par `index.ts`).
 */
import { describe, expect, it } from 'vitest';
import { designatedOn, designationFieldsOf } from '../../src/core/people/designation';
import type { FieldValues } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';

const simple = simpleMethod_1_3_0;

/** Méthode d'essai : la méthode simple, dont le type action gagne un second champ `person` (« intervenant ») et deux
 * champs ni `person` ni absents de la méthode simple par hasard, un `text` (« lieu ») et un `url` (« lien »), plus un
 * type « note » sans trait `action` qui porte un champ `person`. */
const withSecondPerson: MethodDefinition = {
  ...simple,
  key: 'user.essai_designation',
  objectTypes: [
    ...simple.objectTypes.map((t) =>
      t.key === 'action'
        ? {
            ...t,
            fields: [
              ...t.fields,
              { key: 'intervenant', label: 'Intervenant', type: 'person' as const },
              { key: 'lieu', label: 'Lieu', type: 'text' as const },
              { key: 'lien', label: 'Lien', type: 'url' as const },
            ],
          }
        : t,
    ),
    { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: [], fields: [{ key: 'auteur', label: 'Auteur', type: 'person' }] },
  ],
};

/** Méthode d'essai : la méthode simple, dont le projet gagne un champ `person` (« chef_projet ») qu'aucun type ne
 * déclare. Dans la méthode simple, la clé `responsable` du projet est aussi celle du type action : seule une clé propre
 * au projet distingue l'exclusion des `projectFields`. */
const withProjectPerson: MethodDefinition = {
  ...simple,
  key: 'user.essai_designation_projet',
  projectFields: [...simple.projectFields, { key: 'chef_projet', label: 'Chef de projet', type: 'person' }],
};

/** Forme que rend `TargetLookup.item` (`targets.ts`). */
const item = (typeKey: string, fields: FieldValues) => ({ projectId: 'p1', typeKey, subject: { title: 'Élément', state: null, fields } });

describe('designationFieldsOf : champs qui désignent, selon la méthode du projet', () => {
  it('méthode simple 1.3.0 : ReadonlyMap exactement action → [responsable] (ni décideur, ni responsable du projet)', () => {
    expect(designationFieldsOf(simple)).toEqual(new Map([['action', ['responsable']]]));
  });

  it('méthode d’essai : ReadonlyMap action → [responsable, intervenant] ; ni champ text ni url ; type sans trait action absent', () => {
    expect(designationFieldsOf(withSecondPerson)).toEqual(new Map([['action', ['responsable', 'intervenant']]]));
  });

  it('type action sans champ person : ReadonlyMap action → [] (présent, liste vide)', () => {
    const noPerson: MethodDefinition = {
      ...simple,
      objectTypes: simple.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: t.fields.filter((f) => f.type !== 'person') } : t)),
    };
    expect(designationFieldsOf(noPerson)).toEqual(new Map([['action', []]]));
  });

  it('champ person du projet (clé que le type action ne déclare pas) : ReadonlyMap action → [responsable], sans chef_projet', () => {
    expect(designationFieldsOf(withProjectPerson)).toEqual(new Map([['action', ['responsable']]]));
  });
});

describe('designatedOn : égalité stricte, sans normalisation', () => {
  it('nom égal (« Tia » / « Tia ») : désigné', () => {
    expect(designatedOn(item('action', { responsable: 'Tia' }), 'Tia', simple)).toBe(true);
  });

  it('casse (« tia » dans le champ, compte « Tia ») : non désigné', () => {
    expect(designatedOn(item('action', { responsable: 'tia' }), 'Tia', simple)).toBe(false);
    expect(designatedOn(item('action', { responsable: 'Tia' }), 'tia', simple)).toBe(false);
  });

  it('espace finale (« Tia ») : non désigné', () => {
    expect(designatedOn(item('action', { responsable: 'Tia ' }), 'Tia', simple)).toBe(false);
    expect(designatedOn(item('action', { responsable: ' Tia' }), 'Tia', simple)).toBe(false);
  });

  it('nom différent : non désigné', () => {
    expect(designatedOn(item('action', { responsable: 'Zoé' }), 'Tia', simple)).toBe(false);
  });

  it('champ vide, nul ou absent : non désigné ; nom de compte vide : jamais désigné', () => {
    expect(designatedOn(item('action', { responsable: '' }), 'Tia', simple)).toBe(false);
    expect(designatedOn(item('action', { responsable: null }), 'Tia', simple)).toBe(false);
    expect(designatedOn(item('action', {}), 'Tia', simple)).toBe(false);
    expect(designatedOn(item('action', { responsable: '' }), '', simple)).toBe(false);
  });

  it('valeur tableau : inclusion stricte (comme eq)', () => {
    expect(designatedOn(item('action', { responsable: ['Zoé', 'Tia'] }), 'Tia', simple)).toBe(true);
    expect(designatedOn(item('action', { responsable: ['tia'] }), 'Tia', simple)).toBe(false);
  });

  it('second champ person d’un type action (« intervenant », méthode d’essai) : désigné', () => {
    expect(designatedOn(item('action', { responsable: 'Zoé', intervenant: 'Tia' }), 'Tia', withSecondPerson)).toBe(true);
  });

  it('champ decideur d’une décision (simple 1.3.0) : non désigné', () => {
    expect(designatedOn(item('decision', { decideur: 'Tia' }), 'Tia', simple)).toBe(false);
  });

  it('champ person du projet porté par un élément de type action (« chef_projet », hors type) : non désigné', () => {
    // Le type est porteur du trait action : seul le fait que la clé vienne des `projectFields` exclut la désignation.
    expect(designatedOn(item('action', { chef_projet: 'Tia' }), 'Tia', withProjectPerson)).toBe(false);
    expect(designatedOn(item('action', { responsable: 'Tia' }), 'Tia', withProjectPerson)).toBe(true);
  });

  it('type sans trait action (reunion) portant la clé responsable : non désigné', () => {
    expect(designatedOn(item('reunion', { responsable: 'Tia' }), 'Tia', simple)).toBe(false);
  });

  it('type sans trait action dont un champ person porte le nom : non désigné', () => {
    expect(designatedOn(item('note', { auteur: 'Tia' }), 'Tia', withSecondPerson)).toBe(false);
  });

  it('type absent de la méthode : non désigné', () => {
    expect(designatedOn(item('inconnu', { responsable: 'Tia' }), 'Tia', simple)).toBe(false);
  });

  it('champ non person du type action (« description », longtext) : non désigné', () => {
    expect(designatedOn(item('action', { description: 'Tia' }), 'Tia', simple)).toBe(false);
  });

  it('champs text et url du type action (« lieu », « lien », méthode d’essai) : non désigné', () => {
    expect(designatedOn(item('action', { lieu: 'Tia' }), 'Tia', withSecondPerson)).toBe(false);
    expect(designatedOn(item('action', { lien: 'Tia' }), 'Tia', withSecondPerson)).toBe(false);
  });

  it('clé que le type action ne déclare pas (« co_pilote ») : non désigné', () => {
    expect(designatedOn(item('action', { co_pilote: 'Tia' }), 'Tia', simple)).toBe(false);
  });

  it('dépendance à la méthode : même élément, deux méthodes, deux résultats', () => {
    const it2 = item('action', { responsable: 'Zoé', intervenant: 'Tia' });
    expect(designatedOn(it2, 'Tia', withSecondPerson)).toBe(true);
    expect(designatedOn(it2, 'Tia', simple)).toBe(false);
  });
});
