/**
 * EQUIPE-DROITS, S3a-2a, point 0 (R-A du moment C de S3a-1b) — dans `access.shareProject`, le niveau demandé (`custom`,
 * `profile`, inconnu) est contrôlé **après** l'appelant : un compte qui ne gère pas la liste des accès reçoit `FORBIDDEN`,
 * avec un refus inscrit au Journal, quel que soit le niveau demandé. Un poste, mode équipe.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { accessService } from '../../src/backend/modules/access';
import { DELETE_SHARING_ROLE_ID } from '../../src/core/access';
import type { AccessGrid, AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { alphaOf, refused, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

const GRID: AccessGrid = { format: 'project-os/access-grid', version: 1, cells: { projet: 'view', actions: 'edit' } };
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: { kind: 'workspace' } });
const assignmentsOf = (team: Team): string => JSON.stringify(team.db().all('SELECT * FROM access_assignments ORDER BY id'));
/** Refus inscrits au Journal pour `access.shareProject` : compte refusé et message, dans l'ordre. */
const denials = (team: Team): { accountId: string | null; message: string }[] =>
  team
    .db()
    .all<{ data: string }>(`SELECT data FROM events WHERE action = 'access.denied' AND entity_id = 'access.shareProject' ORDER BY seq`)
    .map((r) => JSON.parse(r.data) as { accountId: string | null; message: string });

function thrown(fn: () => unknown): PosError {
  try {
    fn();
  } catch (e) {
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

describe('S3a-2a, point 0 : le niveau est contrôlé après l’appelant', () => {
  it('Paul, en Modification, non propriétaire : `custom`, `profile` ou un niveau inconnu → FORBIDDEN et refus inscrit, rien d’écrit', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await t.as(t.paul.id);
    const before = assignmentsOf(t);
    const access = accessService(t.app.requireSession());
    const asked: Record<string, unknown>[] = [{ level: 'custom', grid: GRID }, { level: 'profile', profileId: DELETE_SHARING_ROLE_ID }, { level: 'profile' }, { level: 'delete' }, { level: undefined }];
    for (const extra of asked) {
      const e = thrown(() => access.shareProject({ projectId: alpha.id, accountId: t!.tom.id, ...extra } as never));
      expect(e.code, JSON.stringify(extra)).toBe('FORBIDDEN');
      expect((e.details as { reason?: string }).reason).toBe('owner-or-admin');
    }
    const written = denials(t);
    expect(written.length).toBeGreaterThanOrEqual(1);
    expect(written.every((d) => d.accountId === t!.paul.id)).toBe(true);
    expect(written[0]!.message).toContain('seul le propriétaire du projet ou un administrateur');
    expect(assignmentsOf(t)).toBe(before);
  }, 120_000);

  it('par l’API, Zoé tient « Partager un projet » par un rôle d’avant sans gérer la liste : `custom` et `profile` → FORBIDDEN et refus inscrit', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.as(t.admin.id);
    const role = await t.app.call('access.createRole', { name: 'Partage sans gestion', permissions: [cap('access.shareProject'), cap('access.projectShares')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await t.as(t.zoe.id);
    const before = assignmentsOf(t);
    let e = await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'custom', grid: GRID }));
    expect((e.details as { reason?: string }).reason).toBe('owner-or-admin');
    e = await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'profile', profileId: DELETE_SHARING_ROLE_ID }));
    expect((e.details as { reason?: string }).reason).toBe('owner-or-admin');
    expect(denials(t).some((d) => d.accountId === t!.zoe.id)).toBe(true);
    expect(assignmentsOf(t)).toBe(before);
  }, 120_000);

  it('Marc, propriétaire : `custom` reste indisponible (UNSUPPORTED), un niveau inconnu est refusé (VALIDATION) ; aucun refus d’accès inscrit, rien d’écrit', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    const before = assignmentsOf(t);
    const e = await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'custom', grid: GRID }), 'UNSUPPORTED');
    expect(e.message).toBe('L’accès personnalisé (grille des droits) n’est pas encore disponible dans cette version.');
    const access = accessService(t.app.requireSession());
    for (const level of ['delete', 'owner', '', undefined]) {
      const refusal = thrown(() => access.shareProject({ projectId: alpha.id, accountId: t!.tom.id, level: level as never }));
      expect(refusal.code, String(level)).toBe('VALIDATION');
      expect(refusal.message).toMatch(/Niveau de partage inconnu/);
    }
    expect(denials(t)).toEqual([]);
    expect(assignmentsOf(t)).toBe(before);
  }, 120_000);
});
