/**
 * RES-PERS2 (UC-18, UC-16) — noyau pur : le refus mémorisé (« ce sont deux personnes différentes ») tait la proposition de fusion pour ces
 * deux noms écrits ainsi, partout où `mergeProposals` sert (charge du projet, liste) et dans les signalements « écritures voisines » de la
 * charge partagée ; une seule fabrique de la liste lue par les calculs (`directoryOf`) ; règles d'un refus (`planDistinct`).
 * Attendus écrits en dur, jamais recalculés par la fonction essayée.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { computeSharedWorkload } from '../../src/core/portfolio';
import * as people from '../../src/core/people';
import { EMPTY_PEOPLE, mergeProposals, type PeopleDirectory } from '../../src/core/people';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

type Plan = { ok: true; names: [string, string] } | { ok: false; message: string };
const core = people as unknown as {
  directoryOf?: (state: { people: { id: string; name: string; aliases: { name: string }[] }[]; distinct?: { names: [string, string] }[] }) => PeopleDirectory;
  planDistinct?: (dir: PeopleDirectory, a: string, b: string) => Plan;
  isDistinctPair?: (dir: PeopleDirectory | null | undefined, a: string, b: string) => boolean;
  PEOPLE_DISTINCT_MAX?: number;
};
const withDistinct = (pairs: [string, string][], base: PeopleDirectory = EMPTY_PEOPLE): PeopleDirectory => ({ ...base, distinct: pairs }) as PeopleDirectory;

describe('mergeProposals : une paire refusée ne se propose plus', () => {
  const NAMES = ['Jean Martin', 'J. Martin', 'Jacques Martin', 'Paul Roux', 'paul roux'];
  it('sans refus : trois paires (deux initiales, une casse)', () => {
    expect(mergeProposals(NAMES, EMPTY_PEOPLE).map((p) => p.names)).toEqual([
      ['J. Martin', 'Jacques Martin'],
      ['J. Martin', 'Jean Martin'],
      ['paul roux', 'Paul Roux'],
    ]);
  });
  it('la paire refusée seule disparaît, dans un sens comme dans l’autre ; les autres paires du même nom restent', () => {
    expect(mergeProposals(NAMES, withDistinct([['J. Martin', 'Jean Martin']])).map((p) => p.names)).toEqual([
      ['J. Martin', 'Jacques Martin'],
      ['paul roux', 'Paul Roux'],
    ]);
    expect(mergeProposals(NAMES, withDistinct([['Jean Martin', 'J. Martin']])).map((p) => p.names)).toEqual([
      ['J. Martin', 'Jacques Martin'],
      ['paul roux', 'Paul Roux'],
    ]);
  });
  it('le refus vaut pour l’écriture exacte (espaces de bord seuls ignorés) : une autre casse est une autre paire', () => {
    expect(mergeProposals(['Jean Martin', 'J. Martin'], withDistinct([[' J. Martin ', 'Jean Martin  ']]))).toEqual([]);
    expect(mergeProposals(['Jean Martin', 'J. Martin'], withDistinct([['j. martin', 'Jean Martin']])).map((p) => p.names)).toEqual([['J. Martin', 'Jean Martin']]);
  });
  it('limite dite : après une fusion sous un autre nom, la proposition nouvelle (autre paire de noms) apparaît', () => {
    const dir: PeopleDirectory = withDistinct([['J. Martin', 'Jean Martin']], { people: [{ id: 'p1', name: 'Jeanne Martin', aliases: ['Jean Martin'] }] });
    // « Jean Martin » est désormais comptée avec « Jeanne Martin » : la paire proposée n'est plus celle refusée.
    expect(mergeProposals(['Jean Martin', 'J. Martin'], dir).map((p) => p.names)).toEqual([['J. Martin', 'Jeanne Martin']]);
  });
});

describe('directoryOf : la seule fabrique de la liste lue par les calculs', () => {
  it('rend les personnes, leurs alias dans l’ordre, et les paires refusées', () => {
    expect(core.directoryOf).toBeTypeOf('function');
    const dir = core.directoryOf!({
      people: [{ id: 'p1', name: 'Jean Martin', aliases: [{ name: 'J. Martin' }, { name: 'Martin J.' }] }],
      distinct: [{ names: ['Paul Roux', 'P. Roux'] }],
    });
    expect(dir).toEqual({ people: [{ id: 'p1', name: 'Jean Martin', aliases: ['J. Martin', 'Martin J.'] }], distinct: [['Paul Roux', 'P. Roux']] });
  });
  it('sans refus dans l’état : aucune paire', () => {
    expect(core.directoryOf!({ people: [] })).toEqual({ people: [], distinct: [] });
  });
});

describe('planDistinct : règles d’un refus, sans rien écrire', () => {
  const dir: PeopleDirectory = { people: [{ id: 'p1', name: 'Jean Martin', aliases: ['J. Martin'] }] };
  it('deux écritures voisines : paire rendue dans l’ordre des propositions, espaces de bord retirés', () => {
    expect(core.planDistinct).toBeTypeOf('function');
    expect(core.planDistinct!(EMPTY_PEOPLE, ' Jean Martin ', 'J. Martin')).toEqual({ ok: true, names: ['J. Martin', 'Jean Martin'] });
    expect(core.planDistinct!(EMPTY_PEOPLE, 'Paul Roux', 'paul roux')).toEqual({ ok: true, names: ['paul roux', 'Paul Roux'] });
  });
  it('refus : même écriture ; écritures qui ne sont pas voisines ; écriture vide', () => {
    expect(core.planDistinct!(EMPTY_PEOPLE, 'Jean Martin', ' Jean Martin ')).toEqual({ ok: false, message: '« Jean Martin » : c’est la même écriture, il n’y a rien à distinguer.' });
    expect(core.planDistinct!(EMPTY_PEOPLE, 'Jean Martin', 'Paul Roux')).toEqual({
      ok: false,
      message: '« Jean Martin » et « Paul Roux » ne sont pas des écritures voisines : aucune fusion n’est proposée pour elles, il n’y a rien à refuser.',
    });
    expect(core.planDistinct!(EMPTY_PEOPLE, '  ', 'Paul Roux')).toEqual({ ok: false, message: 'Indiquez les deux écritures à distinguer.' });
  });
  it('refus : deux écritures déjà fusionnées (même personne) ; une autre écriture d’une personne (la proposition porte sur le nom de la personne)', () => {
    expect(core.planDistinct!(dir, 'Jean Martin', 'J. Martin')).toEqual({
      ok: false,
      message: '« J. Martin » est déjà une autre écriture de « Jean Martin » : pour les distinguer, défaites d’abord cette fusion dans la liste des personnes.',
    });
    expect(core.planDistinct!(dir, 'J. Martin', 'Jacques Martin')).toEqual({
      ok: false,
      message: '« J. Martin » est une autre écriture de « Jean Martin » : la proposition de fusion porte sur le nom « Jean Martin ».',
    });
  });
  it('isDistinctPair : écriture exacte, sans ordre', () => {
    const d = withDistinct([['J. Martin', 'Jean Martin']]);
    expect(core.isDistinctPair!(d, 'Jean Martin', ' J. Martin')).toBe(true);
    expect(core.isDistinctPair!(d, 'Jean Martin', 'Jacques Martin')).toBe(false);
    expect(core.isDistinctPair!(null, 'Jean Martin', 'J. Martin')).toBe(false);
  });
  it('borne écrite du nombre de refus gardés', () => {
    expect(core.PEOPLE_DISTINCT_MAX).toBe(2000);
  });
});

/* ------------------------------------------------------------------------------------------------ charge partagée : signalements */
const METHOD = pilotageSimpleMethod();
const project = (id: string, name: string): Project => ({ id, name, methodKey: METHOD.key, methodVersion: METHOD.version, status: 'active', fields: {}, createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z', rev: 1 }) as unknown as Project;
let n = 0;
const action = (projectId: string, responsable: string, charge: number): Item =>
  ({ id: `i${(n += 1)}`, projectId, typeKey: 'action', title: `Action ${n}`, state: 'a_faire', fields: { responsable, charge, echeance: '2026-10-07' }, createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z', rev: 1 }) as unknown as Item;
const shared = (resources: string[], dir: PeopleDirectory | null) =>
  computeSharedWorkload([{ project: project('pa', 'Alpha'), def: METHOD, items: resources.map((r) => action('pa', r, 1)) }], 'week', [], false, null, dir);
const variants = (resources: string[], dir: PeopleDirectory | null) =>
  shared(resources, dir)
    .nameWarnings.filter((w) => w.kind === 'variants')
    .map((w) => w.names);

describe('charge partagée : les signalements « écritures voisines » d’une paire refusée se taisent', () => {
  it('initiale : signalée sans refus, tue avec le refus ; les ressources restent distinctes (un refus n’est jamais une fusion)', () => {
    expect(variants(['Jean Martin', 'J. Martin'], EMPTY_PEOPLE)).toEqual([['J. Martin', 'Jean Martin']]);
    const dir = withDistinct([['J. Martin', 'Jean Martin']]);
    expect(variants(['Jean Martin', 'J. Martin'], dir)).toEqual([]);
    expect(shared(['Jean Martin', 'J. Martin'], dir).groups[0]!.resources.map((r) => [r.resource, r.total])).toEqual([
      ['J. Martin', 1],
      ['Jean Martin', 1],
    ]);
  });
  it('casse (premier signalement, même forme sans accents ni casse) : tue aussi', () => {
    expect(variants(['Paul Roux', 'paul roux'], EMPTY_PEOPLE)).toHaveLength(1);
    expect(variants(['Paul Roux', 'paul roux'], withDistinct([['paul roux', 'Paul Roux']]))).toEqual([]);
  });
  it('trois écritures de même forme, une seule paire refusée : le signalement reste (les deux autres paires ne sont pas refusées) ; toutes refusées : il se tait', () => {
    const three = ['Paul Roux', 'paul roux', 'PAUL ROUX'];
    expect(variants(three, withDistinct([['paul roux', 'Paul Roux']]))).toHaveLength(1);
    expect(
      variants(
        three,
        withDistinct([
          ['paul roux', 'Paul Roux'],
          ['paul roux', 'PAUL ROUX'],
          ['Paul Roux', 'PAUL ROUX'],
        ]),
      ),
    ).toEqual([]);
  });
  it('le signalement « plusieurs projets » (homonymie) ne dépend pas des refus', () => {
    const dir = withDistinct([['J. Martin', 'Jean Martin']]);
    const w = computeSharedWorkload(
      [
        { project: project('pa', 'Alpha'), def: METHOD, items: [action('pa', 'Jean Martin', 1), action('pa', 'J. Martin', 1)] },
        { project: project('pb', 'Beta'), def: METHOD, items: [action('pb', 'Jean Martin', 1)] },
      ],
      'week',
      [],
      false,
      null,
      dir,
    );
    expect(w.nameWarnings.map((x) => [x.kind, x.names])).toEqual([['several_projects', ['Jean Martin']]]);
  });
  it('D-1508 : une personne de la liste, sous son nom ou une autre écriture, n’est jamais signalée pour deux projets', () => {
    const inputs = [
      { project: project('pa', 'Alpha'), def: METHOD, items: [action('pa', 'Jean Martin', 1), action('pa', 'Paul Roux', 1)] },
      { project: project('pb', 'Beta'), def: METHOD, items: [action('pb', 'Martin Jean', 1), action('pb', 'Paul Roux', 1)] },
    ];
    const names = (dir: PeopleDirectory | null) => computeSharedWorkload(inputs, 'week', [], false, null, dir).nameWarnings.map((w) => [w.kind, w.names]);
    expect(names(EMPTY_PEOPLE)).toEqual([['several_projects', ['Paul Roux']]]);
    expect(names({ people: [{ id: 'p1', name: 'Jean Martin', aliases: ['Martin Jean'] }] } as PeopleDirectory)).toEqual([['several_projects', ['Paul Roux']]]);
    expect(names({ people: [{ id: 'p1', name: 'Jean Martin', aliases: ['Martin Jean'] }, { id: 'p2', name: 'Roux P.', aliases: ['Paul Roux'] }] } as PeopleDirectory)).toEqual([]);
  });
});
