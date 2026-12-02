/**
 * EQUIPE-DROITS, S3a-1a — liste figée des lectures de `.permissions` (obligation 4 de S3a) dans `src/core/access` et
 * `src/backend/modules/access`. Toute lecture nouvelle des permissions d'un rôle doit passer par le calcul des profils
 * (`profileGrants`, lu par `grantsFor`, `heldPermissions`, `derivedReads`) : cet essai rougit dès qu'une ligne qui lit
 * `.permissions` apparaît, disparaît ou change, pour que la session qui la touche dise si elle lit un rôle à profil.
 *
 * Lecture de la liste à la tête de S3a-1a :
 * - `decision.ts`, `delegation.ts` : la ligne d'un rôle n'est lue que derrière la garde `profileOfRole` (champ présent) ;
 *   `g.permissions` et `d.permissions` sont les droits **calculés** (profils, lectures dérivées), pas une ligne ;
 * - `sharing.ts` : `roleCoversManagerRead` et sa mémoire ne reçoivent jamais un rôle à profil quand `grants` est fourni ;
 * - `service.ts` : pas encore branché (S3a-1b) — ces lectures sont celles d'aujourd'hui, à reprendre une par une en S3a-1b.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const DIRS = ['src/backend/modules/access', 'src/core/access'];
/** `x.permissions`, `x?.permissions`, `).permissions` — pas l'étalement `...permissions`. */
const READ = /[^.]\.permissions\b/;

const FROZEN: Record<string, string[]> = {
  'src/backend/modules/access/service.ts': [
    'permissions: JSON.parse(r.permissions) as AccessPermission[],',
    'return !!role?.permissions.some((p) => p.grant.kind === \'all\' && p.scope.kind === \'workspace\' && !p.rule);',
    'const role = this.insertRole({ name: this.freeRoleName(preset.name), description: preset.description, permissions: preset.permissions, fromPreset: preset.key });',
    'JSON.stringify(p.permissions),',
    '{ field: \'permissions\', before: null, after: this.permissionTexts(p.permissions) },',
    'data: { summary: `Rôle « ${p.name} » créé${p.fromPreset ? ` (copie du préréglage « ${findPreset(p.fromPreset)?.name ?? p.fromPreset} »)` : \'\'} : ${plural(p.permissions.length, \'permission\', \'permissions\')}` },',
    'let permissions = p.permissions ?? [];',
    'permissions = p.permissions ?? preset.permissions.map((x) => structuredClone(x));',
    'permissions = p.permissions ?? structuredClone(source.permissions);',
    'if (p.permissions) {',
    'const issues = this.validatePermissions(p.permissions);',
    'const next = { name: p.name ?? current.name, description: p.description ?? current.description, permissions: p.permissions ?? current.permissions };',
    'const beforeTexts = this.permissionTexts(current.permissions);',
    'const afterTexts = this.permissionTexts(next.permissions);',
    'const permsChanged = JSON.stringify(current.permissions) !== JSON.stringify(next.permissions);',
    'const before = new Set(current.permissions.map(key));',
    'const after = new Set(next.permissions.map(key));',
    'const touched = [...next.permissions.filter((x) => !before.has(key(x))), ...current.permissions.filter((x) => !after.has(key(x)))];',
    'JSON.stringify(next.permissions),',
    '{ field: \'permissions\', before: this.permissionTexts(current.permissions), after: null },',
    'const wanted = role.permissions.map((x) => asGranted(x, scope)).filter((x): x is GrantedPermission => x !== null);',
    'const wanted = (role?.permissions ?? []).map((x) => asGranted(x, asg.scope)).filter((x): x is GrantedPermission => x !== null);',
  ],
  'src/core/access/decision.ts': [
    'role.permissions.forEach((perm: AccessPermission, index) => {',
    'g.permissions.forEach((perm, index) => {',
    '(d.permissions ?? MANAGER_READ_PERMISSIONS).forEach((perm, index) => {',
  ],
  'src/core/access/delegation.ts': [
    'for (const p of role.permissions) {',
    'for (const p of g.permissions) {',
    'for (const p of d.permissions ?? MANAGER_READ_PERMISSIONS) {',
  ],
  'src/core/access/sharing.ts': [
    'const held = role.permissions.map((p) => asGranted(p, scope)).filter((g): g is GrantedPermission => g !== null);',
    'const key = role.permissions.every((p) => p.scope.kind === \'workspace\') ? roleId : `${roleId}\\u0000${projectId}`;',
    '.flatMap((g) => g.permissions)',
  ],
};

function reads(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const dir of DIRS) {
    for (const name of readdirSync(join(ROOT, dir)).sort()) {
      if (!name.endsWith('.ts')) continue;
      const lines = readFileSync(join(ROOT, dir, name), 'utf8').split('\n').filter((l) => READ.test(l)).map((l) => l.trim());
      if (lines.length > 0) out[`${dir}/${name}`] = lines;
    }
  }
  return out;
}

describe('S3a-1a : lectures de `.permissions` dans le noyau et le service des droits', () => {
  it('la liste est celle qui a été relue (fichier par fichier, ligne par ligne)', () => {
    expect(reads()).toEqual(FROZEN);
  });

  it('dans le noyau, la ligne d’un rôle n’est lue que sur quatre lignes, aucune n’est atteinte par un rôle à profil quand le champ est présent', () => {
    const core = Object.entries(reads()).filter(([file]) => file.startsWith('src/core/access/'));
    const roleLines = core.flatMap(([file, lines]) => lines.filter((l) => /\brole\??\.permissions\b/.test(l)).map((l) => `${file} : ${l}`));
    expect(roleLines).toEqual([
      'src/core/access/decision.ts : role.permissions.forEach((perm: AccessPermission, index) => {',
      'src/core/access/delegation.ts : for (const p of role.permissions) {',
      'src/core/access/sharing.ts : const held = role.permissions.map((p) => asGranted(p, scope)).filter((g): g is GrantedPermission => g !== null);',
      "src/core/access/sharing.ts : const key = role.permissions.every((p) => p.scope.kind === 'workspace') ? roleId : `${roleId}\\u0000${projectId}`;",
    ]);
  });
});
