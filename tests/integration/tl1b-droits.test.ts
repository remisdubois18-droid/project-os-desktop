/**
 * TL1B, étape 1 (leçon 1 de l'audit croisé D-60 (14), P5) — un compte à lecture partielle ne reçoit ni ligne, ni nombre, ni
 * titre d'une carte qu'il ne lit pas. Ce que lit le chargeur du centre est `readProjectRights` (seules les décisions `always`
 * et `granted` comptent : `partial` vaut refus) : le projet d'un compte à lecture partielle est sauté avant tout appel de
 * `board.getDone`. L'essai lit les mêmes décisions par l'API (le chargeur lui-même est éprouvé par `tl1b-chargement`, appels
 * simulés, et par l'e2e). Modèle : corr-audit-47-portefeuille.
 */
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { boardCardItems, computeBoardCardReminders } from '../../src/core/reminders/board-cards';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };

it('carte non lue : ni ligne, ni nombre, ni titre pour le compte limité ; le compte complet voit les deux', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const t = await app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
  const lue = await app.call('items.create', { projectId: t.id, typeKey: 'carte', title: 'Carte lue', fields: { echeance: '2026-10-01' } });
  const secrete = await app.call('items.create', { projectId: t.id, typeKey: 'carte', title: 'Carte SECRET-CARTE', fields: { echeance: '2026-10-02' } });
  await app.call('access.enableTeam', { confirm: true });
  const tia = await app.call('access.createAccount', { name: 'Tia' });
  const role = await app.call('access.createRole', {
    name: 'Rôle Tia',
    permissions: [
      { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'project', projectId: t.id } },
      { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS },
      { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: t.id } },
      { grant: READ, scope: { kind: 'object', objectId: lue.id } },
    ],
  });
  await app.call('access.assign', { accountId: tia.id, roleId: role.id, scope: WS });

  // Compte complet : les deux cartes, la marque lisible, le chargeur lit tout.
  const readable = (caps: { method: string; decision: string }[], m: string) => ['always', 'granted'].includes(caps.find((c) => c.method === m)?.decision ?? '');
  const ownerCaps = (await app.call('access.myPermissions', { projectId: t.id })).capabilities;
  expect(readable(ownerCaps, 'items.list') && readable(ownerCaps, 'board.getDone')).toBe(true);
  const { project } = await app.call('projects.get', { id: t.id });
  const def = (await app.call('methods.get', { key: project.methodKey, version: project.methodVersion })).definition;
  const all = await app.call('items.list', { projectId: t.id });
  const full = computeBoardCardReminders([{ id: t.id, name: 'Tableau', definition: def, items: all, doneIds: new Set() }], '2026-10-30', 3);
  expect(full.groups[0]!.lines.map((l) => l.title).sort()).toEqual(['Carte SECRET-CARTE', 'Carte lue']);

  const lastActivity = async () => (await app.call('portfolio.overview', { today: '2026-10-30' })).rows.find((r) => r.projectId === t.id)?.lastActivity?.summary ?? '';
  await app.call('access.selectAccount', { accountId: tia.id });

  // 1. Le titre de la carte non lue n'est cité nulle part (historique, dernière activité du portefeuille).
  const lues = all.filter((i) => i.id === lue.id); // ce que le compte lit : la seule carte accordée par objet
  expect(JSON.stringify(await app.call('history.list', { projectId: t.id }))).not.toContain('SECRET-CARTE');
  expect(await lastActivity()).not.toContain('SECRET-CARTE');

  // 2. Ce que lit le chargeur : `partial` vaut refus, `items.list` n'est pas permis → le projet est sauté (message existant),
  //    donc `board.getDone` n'est jamais appelé (aucun refus inscrit) ; la marque est de toute façon refusée au compte.
  const mine = await app.call('access.myPermissions', { projectId: t.id });
  expect(readable(mine.capabilities, 'items.list')).toBe(false);
  expect(readable(mine.capabilities, 'board.getDone')).toBe(false);

  // 3. Fourni au calcul, ce que lit le compte limité ne produit ni ligne ni nombre pour la carte non lue.
  const partiel = computeBoardCardReminders([{ id: t.id, name: 'Tableau', definition: def, items: lues, doneIds: null }], '2026-10-30', 3);
  expect(partiel.total).toBe(0);
  expect(JSON.stringify(partiel)).not.toContain('SECRET-CARTE');
  const avecMarque = computeBoardCardReminders([{ id: t.id, name: 'Tableau', definition: def, items: lues, doneIds: new Set() }], '2026-10-30', 3);
  expect(JSON.stringify(avecMarque)).not.toContain('SECRET-CARTE');
  expect(boardCardItems(def, lues).map((i) => i.title)).toEqual(['Carte lue']);
  void secrete;

  // Contrôles après les lectures : un refus est inscrit au Journal et deviendrait la dernière activité. `items.list` n'est
  // accordée « que sur l'objet » : le noyau la refuse au lieu de rendre une liste partielle, comme la marque `board.getDone`.
  await expect(app.call('items.list', { projectId: t.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(app.call('board.getDone', { projectId: t.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
}, 60_000);
