/** D-532, D-535 : ce qu'une ligne effacée garde au registre. */
import { expect, it } from 'vitest';
import type { TeamCell } from '../../src/core/contracts/team';
import { eraseLines } from '../../src/core/team/rights/erased';

const ID = '0190f0e0-0000-7000-8000-000000000001';
const effacer = (table: string, lignes: TeamCell[][]): TeamCell[][] =>
  eraseLines(
    table,
    ['id'],
    lignes.map((cells) => ({ key: [ID], cells })),
    (c) => c.column === 'id',
    new Set(['ana']),
  );
const valeur = (cells: TeamCell[], column: string): unknown => {
  const c = cells.find((x) => x.column === column)!;
  return 'value' in c ? c.value : 'à part';
};
const regle = (gestes: unknown[], plus: object = {}): TeamCell => ({ column: 'spec', value: JSON.stringify({ when: { text: 'Texte-Confidentiel' }, then: gestes, ...plus }) });

it('un automatisme garde ce qu’il demande comme droits, et ce qui a changé entre deux écritures', () => {
  const personne = (name: string) => [{ kind: 'assign', typeKey: 'action', to: { kind: 'person', name } }];
  const lignes: TeamCell[][] = [
    [regle(personne('Zoé-Confidentielle')), { column: 'enabled', value: 1 }, { column: 'since', value: '2027-01-01' }],
    [regle(personne('Autre-Confidentiel')), { column: 'since', value: '2027-01-01' }],
    [regle([{ kind: 'archive', typeKey: 'risque' }], { target: { template: ID } }), { column: 'since', value: '2027-02-01' }],
    [
      { column: 'spec', value: 'Texte-Confidentiel illisible' },
      { column: 'since', large: 'a'.repeat(64) },
    ],
    [
      { column: 'since', large: 'a'.repeat(64) },
      { column: 'removed_at', value: null },
    ],
  ];
  const vides = effacer('flows', lignes);
  expect(JSON.stringify(vides)).not.toContain('Confidentiel');
  expect(valeur(vides[0]!, 'spec')).toBe(valeur(vides[1]!, 'spec'));
  expect(valeur(vides[2]!, 'spec')).not.toBe(valeur(vides[0]!, 'spec'));
  expect(JSON.parse(String(valeur(vides[2]!, 'spec')))).toMatchObject({ then: [{ kind: 'archive', typeKey: 'risque' }], target: { template: ID } });
  expect(() => JSON.parse(String(valeur(vides[3]!, 'spec')))).toThrow();
  expect(valeur(vides[0]!, 'enabled')).toBe(1);
  expect(valeur(vides[0]!, 'since')).toBe(valeur(vides[1]!, 'since'));
  expect(new Set(vides.map((l) => valeur(l, 'since'))).size).toBe(4);
  expect(valeur(vides[4]!, 'removed_at')).toBeNull();
  expect(effacer('flows', vides)).toEqual(vides);
});

it('un état, un nom ou un visa ne garde aucun texte saisi, et le refait ne change rien', () => {
  const vides = [
    ...effacer('doc_review_circuits', [[{ column: 'state', value: 'Texte-Confidentiel' }], [{ column: 'state', value: 'open' }]]),
    ...effacer('doc_review_reviewers', [
      [
        { column: 'verdict', large: 'a'.repeat(64) },
        { column: 'reviewer_name', value: 'Zoé-Confidentielle' },
        { column: 'inscribed', value: 'Texte-Confidentiel' },
      ],
      [
        { column: 'verdict', value: null },
        { column: 'reviewer_name', value: ' ANA ' },
        { column: 'inscribed', value: 1 },
      ],
    ]),
  ];
  expect(JSON.stringify(vides)).not.toContain('Confidentiel');
  expect(valeur(vides[1]!, 'state')).toBe('open');
  expect(valeur(vides[2]!, 'verdict')).not.toBeNull();
  expect(vides[3]!.map((c) => ('value' in c ? c.value : 0))).toEqual([null, ' ANA ', 1]);
  expect(effacer('doc_review_reviewers', vides.slice(2))).toEqual(vides.slice(2));
});
