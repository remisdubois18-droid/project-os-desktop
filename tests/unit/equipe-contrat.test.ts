/** D-531 : contrat des lots échangés par une équipe, horloge et profils. */
import { describe, expect, it } from 'vitest';
import { TEAM_LIMITS, TEAM_SCOPE_KEY_PATTERN, teamActSchema, teamEnvelopeSchema, teamHeaderSchema, teamOpProblem, teamOpSchema, teamRowSchema, teamScopeKey, teamSealText, teamSignedText } from '../../src/core/contracts/team';
import { formatHlc, initialHlc, isAhead, MAX_COUNTER, parseHlc, receive, tick } from '../../src/core/team/hlc';
import { TEAM_BASE_PROFILES, TEAM_EXAMPLE_PROFILES, TEAM_RUBRICS, teamProfileRight, teamRightAtLeast } from '../../src/core/team/profiles';

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const bytes = (n: number) => Buffer.alloc(n, 7).toString('base64');
const stamp = (device: string) => formatHlc(tick(initialHlc(device), 1_800_000_000_000));
const head = (seq: number) => ({ seq, sha256: 'c'.repeat(64) });
const envelope = (header: Record<string, unknown> = {}) => ({
  header: {
    format: 'project-os/team-op', version: 1, teamId: id(1), scope: { kind: 'project', id: id(2), by: id(4) }, deviceId: id(3), seq: 1, previous: null,
    stamp: stamp(id(3)), seen: { [id(4)]: head(12) }, teamSeen: { [id(3)]: head(1) }, keyId: id(5), ...header,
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
    const key = teamScopeKey({ kind: 'project', id: id(2), by: id(3) });
    expect(key).toBe(`project.${id(2)}.${id(3)}`);
    expect(TEAM_SCOPE_KEY_PATTERN.test(key)).toBe(true);
    expect(TEAM_SCOPE_KEY_PATTERN.test('project.x/../y')).toBe(false);
  });
  it.each([
    ['un champ en plus', { nom: 'Projet Alpha' }],
    ['un numéro nul', { seq: 0 }],
    ['une suite sans précédent', { seq: 2 }],
    ['un premier lot avec un précédent', { previous: 'b'.repeat(64) }],
    ['ses propres lots dans « seen »', { seen: { [id(3)]: head(1) } }],
    ['la date logique d’un autre ordinateur', { stamp: stamp(id(4)) }],
    ['une version plus récente', { version: 2 }],
    ['un identifiant en majuscules', { teamId: 'ABCDEFAB-0000-7000-8000-000000000001' }],
  ])('refuse %s', (_what, header) => {
    expect(teamEnvelopeSchema.safeParse(envelope(header)).success).toBe(false);
  });
  it.each([['iv', bytes(11)], ['tag', bytes(17)], ['signature', `${bytes(64).slice(0, -3)}x==`], ['data', ''], ['data', 'AAAAA'], ['data', 'AAB=']])('refuse %s mal formé', (field, value) => {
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
    ['une colonne entière et par clé', { cells: [{ column: 'fields', value: '{}' }, { column: 'fields', key: 'a', value: '1' }] }],
    ['un texte trop long pour la case', { cells: [{ column: 'title', value: 'x'.repeat(TEAM_LIMITS.cellChars + 1) }] }],
    ['une case à la fois courte et longue', { cells: [{ column: 'title', value: 'a', large: 'a'.repeat(64) }] }],
  ])('refuse %s', (_what, extra) => {
    expect(teamRowSchema.safeParse(row(extra)).success).toBe(false);
  });
});

describe('corps d’un lot', () => {
  const row = { table: 'items', key: [id(9)], kind: 'update', cells: [{ column: 'definition', large: 'd'.repeat(64) }] };
  const header = teamHeaderSchema.parse(envelope().header);
  it('une ligne ne s’écrit qu’une fois', () => {
    expect(teamOpSchema.safeParse(op([row, { ...row, kind: 'delete', cells: [] }])).success).toBe(false);
  });
  it('un texte long est dans la liste des contenus', () => {
    const body = teamOpSchema.parse(op([row]));
    expect(teamOpProblem(header, body)).toMatch(/texte long/);
    expect(teamOpProblem(header, { ...body, files: [{ sha256: 'd'.repeat(64), size: 10 }] })).toBeNull();
  });
  it('un acte ne voyage que dans la portée « équipe »', () => {
    const body = { ...teamOpSchema.parse(op()), acts: [teamActSchema.parse({ kind: 'member-remove', memberId: id(8), cut: {} })] };
    expect(teamOpProblem(header, body)).toMatch(/hors de la portée/);
    expect(teamOpProblem({ ...header, scope: { kind: 'team' }, teamSeen: {} }, body)).toBeNull();
  });
  it('le texte signé ne dépend pas de l’ordre des champs', () => {
    const { data: _data, ...rest } = teamEnvelopeSchema.parse(envelope());
    const seal = { ...rest, data: 'e'.repeat(64) };
    const turned = { ...seal, header: Object.fromEntries(Object.entries(seal.header).reverse()) as typeof seal.header };
    expect(teamSealText(turned)).toBe(teamSealText(seal));
    expect(teamSignedText(seal)).not.toContain(seal.signature);
  });
});

describe('actes', () => {
  it('un accès retiré porte sa coupure ; sans elle, l’acte est refusé', () => {
    const act = { kind: 'access-set', project: { kind: 'project', id: id(2), by: id(3) }, memberId: id(8), access: { kind: 'none' }, cut: { [`project.${id(2)}.${id(3)}`]: { [id(3)]: head(41) } } };
    expect(teamActSchema.safeParse(act).success).toBe(true);
    const { cut: _cut, ...without } = act;
    expect(teamActSchema.safeParse(without).success).toBe(false);
    expect(teamActSchema.safeParse({ ...act, cut: { team: { [id(3)]: head(1) } } }).success).toBe(false);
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
  it('un compteur plein passe à la milliseconde d’après, sans jamais bloquer', () => {
    const full = { wall: 2_000_000_000_000, counter: MAX_COUNTER, node: 'a' };
    expect(tick(full, 5)).toEqual({ wall: full.wall + 1, counter: 0, node: 'a' });
    expect(receive(initialHlc('b'), full, 5)).toEqual({ wall: full.wall + 1, counter: 0, node: 'b' });
  });
  it('dit qu’une date est trop en avance sur ce poste, et refuse un texte illisible', () => {
    expect(isAhead({ wall: 10_000_000, counter: 0, node: 'a' }, 0)).toBe(true);
    expect(isAhead({ wall: 60_000, counter: 0, node: 'a' }, 0)).toBe(false);
    expect(() => parseHlc('hier')).toThrow(/illisible/);
  });
});
