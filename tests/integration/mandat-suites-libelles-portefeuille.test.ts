/**
 * Mandat D-288, tranche suites-libelles, relance 1 (R5) — par l'API réelle : `portfolio.overview` dit dans `rules` quand les éditions
 * diffusées des points n'ont pas été lues (rien n'est alors retiré de l'avancement) : droit `report.list` refusé (espace d'équipe simulé,
 * D-291 Q25), vérification du droit en échec, module des points absent. Compte qui lit tout : aucune phrase. Aucun refus inscrit.
 * Les phrases commencent par le préfixe que l'écran reconnaît (`EDITIONS_NOTE_PREFIX` d'`IndicatorsPanel.tsx`, écrit ici en clair :
 * l'essai d'intégration n'importe pas l'écran).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { REPORT_EDITIONS_SERVICE } from '../../src/core/reports/edition-port';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const PREFIX = 'Les éditions diffusées des points ';
const SUITE = 'si un point y a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement de ce projet.';
let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  await app.call('methods.importDefinition', { definition: { ...pilotageSimpleMethod(), key: 'essai.suites', name: 'Méthode du comité' } });
  projectId = (await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.suites' })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Cadrer', fields: {} });
});
afterEach(() => env.cleanup());

const notes = async () => (await app.call('portfolio.overview', { today: '2027-01-20' })).rules.filter((r) => r.startsWith(PREFIX));
const denials = () => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

describe('relance 1, R5 — portefeuille : éditions des points non lues dites par le service', () => {
  it('poste seul, tout est lu : aucune phrase', async () => {
    expect(await notes()).toEqual([]);
  });

  it('équipe : Zoé ne lit pas les points du projet → « ne sont pas lues pour Tablettes » ; Camille : aucune ; aucun refus inscrit', async () => {
    const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId } },
    ];
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const role = await app.call('access.createRole', { name: 'Rôle Zoé', permissions: perms });
    await app.call('access.assign', { accountId: zoe.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: zoe.id });
    const n = denials();
    expect(await notes()).toEqual([`Les éditions diffusées des points ne sont pas lues pour Tablettes : ${SUITE}`]);
    expect(denials()).toBe(n);
    await app.call('access.selectAccount', { accountId: camille.id });
    expect(await notes()).toEqual([]);
  });

  it('vérification du droit en échec : « n’ont pas pu être vérifiées pour Tablettes »', async () => {
    // Panne simulée de la décision à blanc, pour `report.list` seulement (les autres lectures restent servies).
    const proto = Object.getPrototypeOf(app.requireSession()) as { checkServiceWrite: (a: { method: string }) => unknown };
    const original = proto.checkServiceWrite;
    proto.checkServiceWrite = function (this: unknown, a: { method: string }) {
      if (a.method === 'report.list') throw new Error('panne simulée');
      return original.call(this, a);
    };
    try {
      expect(await notes()).toEqual([`Les éditions diffusées des points n’ont pas pu être vérifiées pour Tablettes : ${SUITE}`]);
    } finally {
      proto.checkServiceWrite = original;
    }
  });

  it('module des points absent (case du port vide) : la phrase du poste', async () => {
    app.requireSession().service<{ rule: unknown }>(REPORT_EDITIONS_SERVICE, () => ({ rule: null })).rule = null;
    expect(await notes()).toEqual([
      'Les éditions diffusées des points ne sont pas lues sur ce poste (module des points absent) : si un point a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement du projet.',
    ]);
  });
});
