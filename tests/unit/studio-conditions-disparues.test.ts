/** Conditions qui citent ce que la méthode n'a plus (studiv-2, studiv-3) : une seule alerte, en mots, et jamais de contrôle muet. */
import { describe, expect, it } from 'vitest';
import type { Condition, MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import type { ProjectBoard } from '../../src/core/contracts/entities';
import { BOARD_TYPES_MIXED, boardsStoppedBy } from '../../src/core/domain/project-boards';
import { convertCell } from '../../src/core/imports/convert';
import { brokenTemplates } from '../../src/core/studio/method-projects';
import { simulateMethod } from '../../src/core/studio/simulation';
import { settlePersonValues } from '../../src/core/people/fields';
import { chantier } from '../fixtures/chantier-type';

const avec = (more: (t: ObjectTypeDef) => Partial<ObjectTypeDef>, bloquee = false): MethodDefinition => {
  const def = chantier('1.0.0', { bloquee });
  return { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, ...more(t) } : t)) };
};
const gone = (def: MethodDefinition) => simulateMethod(def).findings.filter((f) => f.rule === 'gone_value');
const regle = (condition: Condition) => () => ({ rules: [{ key: 'controle', condition, message: 'Échéance attendue', severity: 'error' as const }] });

describe('studiv-3 — un contrôle qui cite un statut ou un choix retiré', () => {
  const differente: Condition = { op: 'any', conditions: [{ op: 'neq', field: 'state', value: 'bloquee' }, { op: 'filled', field: 'prevu' }] };

  it('devenu toujours vrai : signalé « à vérifier »', () => {
    const [f, ...rest] = gone(avec(regle(differente)));
    expect(rest).toEqual([]);
    expect(f).toMatchObject({ severity: 'warning', path: 'objectTypes[1].rules[0]' });
    expect(f!.message).toContain('cite le statut « bloquee » : cette valeur n’existe plus');
  });
  it('« fait partie de » avec une seule valeur disparue : signalé aussi', () => {
    expect(gone(avec(regle({ op: 'in', field: 'cause', values: ['panne', 'orage'] })))[0]!.message).toContain('le choix « orage » de « Cause »');
  });
  it('une valeur pas encore choisie n’est pas une valeur retirée', () => expect(gone(avec(regle({ op: 'neq', field: 'cause', value: '' })))).toEqual([]));
  it('le statut existe : rien', () => expect(gone(avec(regle(differente), true))).toEqual([]));
  it('déjà dite impossible : une seule alerte pour ce contrôle', () => {
    const at = simulateMethod(avec(regle({ op: 'eq', field: 'state', value: 'bloquee' }))).findings.filter((f) => f.path === 'objectTypes[1].rules[0]');
    expect(at.map((f) => f.rule)).toEqual(['impossible_rule']);
  });
});

describe('studiv-2 — condition d’un champ', () => {
  const champ = (requiredWhen: Condition) => avec((t) => ({ fields: t.fields.map((f) => (f.key === 'note' ? { ...f, requiredWhen } : f)) }), true);
  it('champ disparu : la validation bloque déjà, pas de seconde alerte', () => {
    expect(simulateMethod(champ({ op: 'eq', field: 'domaine', value: 'x' })).findings.filter((f) => f.rule === 'field_condition')).toEqual([]);
  });
  it('le type n’est nommé qu’une fois', () => {
    const [f] = simulateMethod(champ({ op: 'eq', field: 'cause', value: 'orage' })).findings.filter((x) => x.rule === 'field_condition');
    expect(f!.message).not.toContain('type « type');
  });
});

it('studio-15 — un modèle dont tout tient n’est pas à revoir', () => {
  expect(brokenTemplates([{ name: 'Relevé', issues: [] }, { name: 'Bilan', issues: ['Lien'] }]).map((t) => t.name)).toEqual(['Bilan']);
});

describe('studio-16 — nom voisin repris au changement de version seulement', () => {
  const defs = [{ key: 'equipe', label: 'Équipe', type: 'people' as const }];
  const fiche = (name: string) => ({ id: name, name, aliases: [] });
  const regler = (people: string[], raw: string[], distinct: [string, string][] = [], near = true) =>
    settlePersonValues(defs, {}, { equipe: raw }, { people: people.map(fiche), distinct }, { lenient: true, ...(near ? { near: 'take' as const } : {}) });
  it('une seule fiche voisine : elle est prise', () => expect(regler(['Nadia Benali'], ['Nadia BENALI'])).toMatchObject({ values: { equipe: ['Nadia Benali'] }, register: [] }));
  it('deux fiches voisines, ou dites distinctes : une fiche nouvelle', () => {
    expect(regler(['Nadia Benali', 'Nadia Bénali'], ['Nadia BENALI'])).toMatchObject({ register: ['Nadia BENALI'] });
    expect(regler(['Nadia Benali'], ['Nadia BENALI'], [['Nadia BENALI', 'Nadia Benali']])).toMatchObject({ register: ['Nadia BENALI'] });
  });
  it('lecture d’un fichier de projet : les noms du fichier restent', () => expect(regler(['Nadia Benali'], ['Nadia BENALI'], [], false)).toMatchObject({ register: ['Nadia BENALI'] }));
});

it('condition commune à deux types : un champ que l’autre type n’a pas est signalé', () => {
  const def = chantier('1.0.0');
  const views = def.views.map((v, i) => (i === 0 ? { ...v, typeKeys: ['action', 'lot'], showWhen: { op: 'neq' as const, field: 'cause', value: 'orage' } } : v));
  expect(gone({ ...def, views })[0]!.message).toContain('« orage »');
});

it('un tableau ajouté dont les types n’ont plus les mêmes statuts ne s’ouvrira plus', () => {
  const [from, to] = [chantier('1.0.0'), chantier('1.1.0')];
  const board = { id: 'b1', projectId: 'p', viewKey: 'proj_b1', name: 'Tout', typeKeys: ['action', 'lot'], labelId: null, retiredAt: null } as unknown as ProjectBoard;
  const commun = { ...from, objectTypes: from.objectTypes.map((t) => ({ ...t, workflow: from.objectTypes.find((x) => x.key === 'action')!.workflow })) } as MethodDefinition;
  const separe = { ...to, objectTypes: commun.objectTypes.map((t) => { if (t.key !== 'lot') return t; const { workflow: _, ...rest } = t; return rest; }) } as MethodDefinition;
  expect(boardsStoppedBy(commun, separe, [board]).map((b) => b.why)).toEqual([BOARD_TYPES_MIXED]);
  expect(boardsStoppedBy(commun, commun, [board])).toEqual([]);
});

it('import : « / » isolé sépare deux personnes, comme les autres signes', () => {
  expect(convertCell({ key: 'equipe', label: 'Équipe', type: 'people' }, 'Alice / Bob; Karim', {})).toMatchObject({ error: null, value: ['Alice', 'Bob', 'Karim'] });
});
