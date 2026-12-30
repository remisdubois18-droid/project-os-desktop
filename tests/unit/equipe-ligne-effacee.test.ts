/** D-532, D-535 : ce qu'une ligne effacée garde au registre. */
import { expect, it } from 'vitest';
import type { TeamCell } from '../../src/core/contracts/team';
import { eraseLines } from '../../src/core/team/rights/erased';
import { ERASED } from '../../src/core/team/rights/marks';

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

it('marque forgée garde le texte', () => {
  const v = effacer('flows', [
    [
      { column: 'spec', value: `{"erased":"\\u0000effacé 5","t":"Confidentiel"}` },
      { column: 'since', value: `${ERASED} Confidentiel effacé 3` },
    ],
  ]);
  const w = effacer('card_comments', [[{ column: 'created_by', value: `${ERASED} Confidentiel` }]]);
  expect(JSON.stringify(v)).not.toContain('Confidentiel');
  expect(JSON.stringify(w)).not.toContain('Confidentiel');
});
it('JSON inattendus : aucune erreur, stable', () => {
  const vals = [
    'null',
    '0',
    '[]',
    '"x"',
    '[null]',
    '{}',
    '{"then":null}',
    '{"then":[null]}',
    '{"then":[1]}',
    '{"then":[{"kind":null}]}',
    '{"then":[{"kind":"archive","typeKey":5}]}',
    '{"then":[],"target":null}',
    '{"then":[],"target":[]}',
    '{"steps":[{"kind":"remind"}],"target":{"template":3}}',
    '{"__proto__":{"kind":"person","name":"x"},"then":[]}',
    '',
    '[[',
    'x'.repeat(10),
  ];
  for (const [t, col] of [
    ['flows', 'spec'],
    ['automation_rules', 'spec'],
    ['automation_buttons', 'steps'],
    ['board_extra', 'type_keys'],
    ['automation_card_repeats', 'template_id'],
    ['doc_review_circuits', 'state'],
  ] as const) {
    const l = [...vals, null, 0, 1.5, -1].map((value): TeamCell[] => [{ column: col, value }]);
    const v = effacer(t, l);
    expect(effacer(t, v), t).toEqual(v);
  }
});
it('marque au bout des chiffres', () => {
  const v = effacer('flows', [
    [{ column: 'since', value: `${ERASED} 999999999` }],
    [
      { column: 'since', value: 'a' },
      { column: 'device', value: 'b' },
    ],
    [
      { column: 'device', value: 'c' },
      { column: 'since', value: 'a' },
    ],
  ]);
  expect(effacer('flows', v)).toEqual(v);
});

it('une ligne du Journal garde l’action qui la fait juger, et rien d’autre ; une heure de déroulé refusée le reste (D-1208, D-1212)', () => {
  const [close, libre] = effacer('events', [[{ column: 'action', value: 'closed' }, { column: 'data', value: 'Texte-Confidentiel' }], [{ column: 'action', value: 'Texte-Confidentiel' }]]);
  expect([valeur(close!, 'action'), valeur(close!, 'data'), valeur(libre!, 'action')]).toEqual(['closed', null, ERASED]);
  const [fausse, juste] = effacer('runsheets', [[{ column: 'start_at', value: 'Texte-Confidentiel' }], [{ column: 'start_at', value: '2027-01-10T20:00:00.000Z' }]]);
  expect([valeur(fausse!, 'start_at'), valeur(juste!, 'start_at')]).toEqual([ERASED, null]);
});
