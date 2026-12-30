/**
 * D-1231 (FO-11) : dans les dernières versions des méthodes fournies, aucune fin ni échéance ne se place avant le début.
 * À part : les lignes de déploiement, dont les deux dates sont celles d'étapes différentes (la première et la dernière), pas un début et une fin.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { evaluateRules } from '../../src/core/domain/rules';
import { compareSemver } from '../../src/core/domain/semver';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const latest = [...new Map([...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)].sort((a, b) => compareSemver(a.version, b.version)).map((d) => [d.key, d])).values()] as MethodDefinition[];

const BY_STEPS = ['site_a_deployer', 'groupe_a_accompagner'];

describe('D-1231 — la fin ne précède jamais le début', () => {
  it.each(latest.map((d) => [d.key, d] as const))('%s', (_key, def) => {
    const open = def.objectTypes.flatMap((type) => {
      const start = type.roles?.start;
      const end = type.roles?.due ?? type.roles?.date;
      if (!start || !end || start === end || BY_STEPS.includes(type.key)) return [];
      const errors = (from: string, to: string) => evaluateRules(type, { title: 'X', state: null, fields: { [start]: from, [end]: to } }).errors.length;
      expect(errors('2027-03-01', '2027-03-01'), `${type.key} : même jour`).toBe(0);
      return errors('2027-03-10', '2027-03-01') === 0 ? [type.key] : [];
    });
    expect(open).toEqual([]);
  });
});
