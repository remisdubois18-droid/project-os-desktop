/**
 * EQUIPE-DROITS, S1 — contrat des droits simples (D-275 du propriétaire : Lecture, Modification, Suppression ; Lecture sur
 * tout le projet ; Modification et Suppression rubrique par rubrique ; profils ; D-276 : réponses aux trois questions).
 * Contrat seulement (conception `docs/conception/droits-simples-2026-12-01.md`, § 5) : trois droits ordonnés, neuf
 * rubriques, schéma strict d'un profil, règle de lecture d'un profil enregistré (illisible = `null`, n'accorde rien),
 * paramètres de `access.createRole`, `access.updateRole` et `access.shareProject`, champ `profiles` de la liste des accès.
 */
import { describe, expect, it } from 'vitest';
import {
  ACCESS_PROFILE_FORMAT,
  ACCESS_PROFILE_VERSION,
  ACCESS_RIGHTS,
  ACCESS_RUBRICS,
  accessParams,
  accessProfileRight,
  accessProfileSchema,
  accessRightAtLeast,
  parseStoredAccessProfile,
  type AccessProfile,
  type AccessRole,
  type ProjectSharesView,
} from '../../src/core/contracts/api/access';

const P = '01JD0000000000000000000001';
const A = '01JD0000000000000000000002';
const R = '01JD0000000000000000000003';
const profile = (cells: Record<string, unknown>, extra: Record<string, unknown> = {}): unknown => ({ format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells, ...extra });
const ok = (p: unknown) => accessProfileSchema.safeParse(p).success;

/** « Contributeur » (exemple de D-276, lecture de la coordination) : Modification sur Tâches et Risques, rien d'autre. */
const CONTRIBUTEUR: AccessProfile = { format: 'project-os/access-profile', version: 1, cells: { taches: 'edit', risques: 'edit' } };

describe('S1 : trois droits, neuf rubriques', () => {
  it('Lecture, Modification, Suppression, dans l’ordre ; chacun comprend les précédents', () => {
    expect(ACCESS_RIGHTS).toEqual(['read', 'edit', 'delete']);
    for (const [i, a] of ACCESS_RIGHTS.entries()) for (const [j, b] of ACCESS_RIGHTS.entries()) expect(accessRightAtLeast(a, b), `${a} ≥ ${b}`).toBe(i >= j);
  });

  it('neuf rubriques ; une rubrique absente du profil vaut Lecture (la Lecture est sur tout le projet)', () => {
    expect(ACCESS_RUBRICS).toEqual(['pilotage', 'taches', 'risques', 'decisions', 'budget', 'temps', 'reunions', 'documents', 'autres']);
    expect(accessProfileRight(CONTRIBUTEUR, 'taches')).toBe('edit');
    expect(accessProfileRight(CONTRIBUTEUR, 'risques')).toBe('edit');
    for (const r of ACCESS_RUBRICS.filter((x) => x !== 'taches' && x !== 'risques')) expect(accessProfileRight(CONTRIBUTEUR, r), r).toBe('read');
  });
});

describe('S1 : schéma strict d’un profil', () => {
  it('admis : vide (Lecture seule), Modification et Suppression par rubrique', () => {
    expect(ok(profile({}))).toBe(true);
    expect(ok(CONTRIBUTEUR)).toBe(true);
    expect(ok(profile({ budget: 'delete', documents: 'edit' }))).toBe(true);
  });

  it('refusés : autre format, autre version, propriété en trop, rubrique inconnue, « read » écrit dans une case, droit inconnu', () => {
    expect(ok({ ...CONTRIBUTEUR, format: 'project-os/access-grid' })).toBe(false);
    expect(ok(profile({}, { version: 2 }))).toBe(false);
    expect(ok(profile({}, { extra: true }))).toBe(false);
    expect(ok(profile({ actions: 'edit' }))).toBe(false);
    expect(ok(profile({ taches: 'read' }))).toBe(false);
    expect(ok(profile({ taches: 'validate' }))).toBe(false);
    expect(ok(profile({ taches: null }))).toBe(false);
    expect(ok({ format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION })).toBe(false);
  });

  it('rubrique inconnue : refus nommé (chemin `cells.<rubrique>` et phrase), en plus du refus de l’énumération', () => {
    const r = accessProfileSchema.safeParse(profile({ actions: 'edit' }));
    expect(r.success).toBe(false);
    const issue = r.error?.issues.find((i) => i.path.join('.') === 'cells.actions');
    expect(issue?.message).toBe('Rubrique inconnue du profil : « actions ».');
  });
});

describe('S1 : profil enregistré — ce qui n’est pas compris n’accorde rien', () => {
  it('lisible : rendu tel quel ; illisible, autre version, rubrique ou droit d’une version plus récente : `null`', () => {
    expect(parseStoredAccessProfile(JSON.stringify(CONTRIBUTEUR))).toEqual(CONTRIBUTEUR);
    expect(parseStoredAccessProfile('{')).toBeNull();
    expect(parseStoredAccessProfile('')).toBeNull();
    expect(parseStoredAccessProfile('null')).toBeNull();
    expect(parseStoredAccessProfile(JSON.stringify(profile({}, { version: 2 })))).toBeNull();
    expect(parseStoredAccessProfile(JSON.stringify(profile({ rubriqueFuture: 'edit' })))).toBeNull();
    expect(parseStoredAccessProfile(JSON.stringify(profile({ taches: 'approve' })))).toBeNull();
  });

  it('trois états au type d’un rôle : absent (rôle d’avant), `null` (illisible), réglage', () => {
    const before: AccessRole = { id: R, name: 'Contributeur', description: '', permissions: [], fromPreset: null, createdAt: '2026-12-01T00:00:00.000Z', rev: 1 };
    const base = before;
    const unreadable: AccessRole = { ...base, profile: null };
    const set: AccessRole = { ...base, profile: CONTRIBUTEUR };
    expect('profile' in before).toBe(false);
    expect(unreadable.profile).toBeNull();
    expect(set.profile).toEqual(CONTRIBUTEUR);
  });
});

describe('S1 : paramètres des méthodes', () => {
  const create = accessParams['access.createRole'];
  const update = accessParams['access.updateRole'];
  const share = accessParams['access.shareProject'];

  it('`access.createRole` : un profil se crée avec son réglage seul, sans permissions ni copie', () => {
    expect(create.safeParse({ name: 'Contributeur', profile: CONTRIBUTEUR }).success).toBe(true);
    expect(create.safeParse({ name: 'Contributeur', profile: CONTRIBUTEUR, permissions: [] }).success).toBe(false);
    expect(create.safeParse({ name: 'Contributeur', profile: CONTRIBUTEUR, fromPreset: 'contributeur' }).success).toBe(false);
    expect(create.safeParse({ name: 'Contributeur', profile: CONTRIBUTEUR, fromRole: R }).success).toBe(false);
    expect(create.safeParse({ name: 'Contributeur', profile: profile({ actions: 'edit' }) }).success).toBe(false);
    expect(create.safeParse({ name: 'Rôle d’avant', permissions: [] }).success).toBe(true);
    expect(create.safeParse({ name: 'Illisible', profile: null }).success).toBe(false);
  });

  it('`access.updateRole` : jamais un réglage et des permissions ensemble', () => {
    expect(update.safeParse({ id: R, rev: 1, profile: CONTRIBUTEUR }).success).toBe(true);
    expect(update.safeParse({ id: R, rev: 1, profile: CONTRIBUTEUR, permissions: [] }).success).toBe(false);
    expect(update.safeParse({ id: R, rev: 1, permissions: [] }).success).toBe(true);
    expect(update.safeParse({ id: R, rev: 1, profile: null }).success).toBe(false);
  });

  it('`access.shareProject` : `profile` exige `profileId`, aucun autre niveau ne le porte ; Lecture, Modification, retrait inchangés', () => {
    expect(share.safeParse({ projectId: P, accountId: A, level: 'profile', profileId: R }).success).toBe(true);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'profile' }).success).toBe(false);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'profile', profileId: R, grid: { format: 'project-os/access-grid', version: 1, cells: {} } }).success).toBe(false);
    for (const level of ['read', 'write', 'none'] as const) {
      expect(share.safeParse({ projectId: P, accountId: A, level }).success, level).toBe(true);
      expect(share.safeParse({ projectId: P, accountId: A, level, profileId: R }).success, `${level} + profileId`).toBe(false);
    }
  });

  it('`ProjectSharesView.profiles` : lecture seule (sortie), aucun schéma d’entrée ne le porte', () => {
    const view: Pick<ProjectSharesView, 'profiles'> = { profiles: [{ profileId: R, profileName: 'Contributeur', profile: CONTRIBUTEUR }] };
    expect(view.profiles?.[0]?.profile).toEqual(CONTRIBUTEUR);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'read', profiles: view.profiles }).success).toBe(false);
  });
});
