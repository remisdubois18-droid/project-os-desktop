/** D-531 : contrat des lots échangés par une équipe, horloge et profils. */
import { describe, expect, it } from 'vitest';
import { teamActSchema, teamEnvelopeSchema, teamOpSchema, teamRowSchema, teamScopeKey } from '../../src/core/contracts/team';
import { formatHlc, initialHlc, parseHlc, receive, tick } from '../../src/core/team/hlc';
import { TEAM_BASE_PROFILES, TEAM_EXAMPLE_PROFILES, TEAM_RUBRICS, teamProfileRight, teamRightAtLeast } from '../../src/core/team/profiles';

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const bytes = (n: number) => Buffer.alloc(n, 7).toString('base64');
const stamp = (device: string) => formatHlc(tick(initialHlc(device), 1_800_000_000_000));
const envelope = (header: Record<string, unknown> = {}) => ({
  header: {
    format: 'project-os/team-op', version: 1, teamId: id(1), scope: { kind: 'project', id: id(2) }, deviceId: id(3), seq: 1, previous: null,
    stamp: stamp(id(3)), seen: { [id(4)]: 12 }, teamSeen: { [id(3)]: 1 }, keyId: id(5), ...header,
  },
  iv: bytes(12), tag: bytes(16), data: bytes(30), signature: bytes(64),
});
const op = (rows: unknown[] = []) => ({
  id: id(6), gestureId: id(7), memberId: id(8), method: 'items.update', at: '2026-12-24T08:00:00.000Z', schema: 'a'.repeat(64), part: { n: 1, of: 1 }, rows, files: [], acts: [],
});

describe('enveloppe', () => {
  it('accepte un lot bien formé', () => {
    expect(teamEnvelopeSchema.safeParse(envelope()).success).toBe(true);
    expect(teamScopeKey({ kind: 'team' })).toBe('team');
    expect(teamScopeKey({ kind: 'project', id: id(2) })).toBe(id(2));
  });
  it.each([
    ['un champ en plus', { nom: 'Projet Alpha' }],
    ['un numéro nul', { seq: 0 }],
    ['une suite sans précédent', { seq: 2 }],
    ['un premier lot avec un précédent', { previous: 'b'.repeat(64) }],
    ['ses propres lots dans « seen »', { seen: { [id(3)]: 1 } }],
    ['la date logique d’un autre ordinateur', { stamp: stamp(id(4)) }],
    ['une version plus récente', { version: 2 }],
    ['un identifiant en majuscules', { teamId: 'ABCDEFAB-0000-7000-8000-000000000001' }],
  ])('refuse %s', (_what, header) => {
    expect(teamEnvelopeSchema.safeParse(envelope(header)).success).toBe(false);
  });
  it.each([['iv', bytes(11)], ['tag', bytes(17)], ['signature', `${bytes(64).slice(0, -3)}x==`], ['data', '']])('refuse %s mal formé', (field, value) => {
    expect(teamEnvelopeSchema.safeParse({ ...envelope(), [field]: value }).success).toBe(false);
  });
});

describe('lignes', () => {
  const row = (extra: object) => ({ table: 'items', key: [id(9)], kind: 'update', cells: [{ column: 'title', value: 'Recette' }], ...extra });
  it('accepte création, champ JSON découpé, retrait et suppression définitive', () => {
    for (const r of [row({}), row({ cells: [{ column: 'fields', key: 'priorite', value: '"haute"' }, { column: 'fields', key: 'charge', value: null }] }), row({ kind: 'delete', cells: [] }), row({ kind: 'purge', cells: [] })]) {
      expect(teamOpSchema.safeParse(op([r])).success).toBe(true);
    }
  });
  it.each([
    ['un nom de table hostile', { table: 'items; DROP TABLE items' }],
    ['un nom de colonne hostile', { cells: [{ column: 'title" = 1 --', value: 1 }] }],
    ['une modification vide', { cells: [] }],
    ['un retrait qui écrit', { kind: 'delete' }],
    ['deux fois la même case', { cells: [{ column: 'title', value: 'a' }, { column: 'title', value: 'b' }] }],
    ['un objet comme valeur', { cells: [{ column: 'title', value: {} }] }],
    ['une ligne sans clé', { key: [] }],
  ])('refuse %s', (_what, extra) => {
    expect(teamRowSchema.safeParse(row(extra)).success).toBe(false);
  });
});

describe('actes', () => {
  it('un accès retiré porte sa coupure ; sans elle, l’acte est refusé', () => {
    const act = { kind: 'access-set', projectId: id(2), memberId: id(8), access: { kind: 'none' }, cut: { [id(2)]: { [id(3)]: 41 } } };
    expect(teamActSchema.safeParse(act).success).toBe(true);
    const { cut: _cut, ...without } = act;
    expect(teamActSchema.safeParse(without).success).toBe(false);
  });
  it('un profil ne porte que des rubriques et des droits connus', () => {
    const act = (cells: object) => ({ kind: 'profile-set', profile: { id: id(1), name: 'Contributeur', cells }, cut: {} });
    expect(teamActSchema.safeParse(act({ taches: 'edit' })).success).toBe(true);
    expect(teamActSchema.safeParse(act({ taches: 'read' })).success).toBe(false);
    expect(teamActSchema.safeParse(act({ tout: 'edit' })).success).toBe(false);
  });
});

describe('profils (D-275 à D-277)', () => {
  it('une rubrique absente vaut Lecture, et chaque droit comprend le précédent', () => {
    const contributor = TEAM_EXAMPLE_PROFILES[0]!.cells;
    expect(TEAM_RUBRICS.map((r) => teamProfileRight(contributor, r))).toEqual(['read', 'edit', 'edit', 'read', 'read', 'read', 'read', 'read', 'read']);
    expect(teamRightAtLeast('delete', 'edit')).toBe(true);
    expect(teamRightAtLeast('edit', 'delete')).toBe(false);
  });
  it('trois profils de base : rien, tout modifier, tout supprimer', () => {
    expect(TEAM_BASE_PROFILES.map((p) => [p.name, new Set(TEAM_RUBRICS.map((r) => teamProfileRight(p.cells, r)))])).toEqual([
      ['Lecture', new Set(['read'])], ['Modification', new Set(['edit'])], ['Suppression', new Set(['delete'])],
    ]);
  });
});

describe('horloge', () => {
  it('avance même si l’heure du poste recule, et dépasse toute date reçue', () => {
    const a = tick(initialHlc('a'), 1000);
    const later = tick(a, 10);
    expect(formatHlc(later) > formatHlc(a)).toBe(true);
    const got = receive(initialHlc('b'), later, 900);
    expect(formatHlc(got) > formatHlc(later)).toBe(true);
    expect(parseHlc(formatHlc(got))).toEqual(got);
  });
  it('refuse une date trop en avance et un texte illisible', () => {
    expect(() => receive(initialHlc('b'), { wall: 10_000_000, counter: 0, node: 'a' }, 0)).toThrow(/en avance/);
    expect(() => parseHlc('hier')).toThrow(/illisible/);
  });
});
