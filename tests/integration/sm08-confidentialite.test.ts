/**
 * Chantier SM-08-STUDIO-CONFIDENTIALITE (UC-36, UC-09, UC-13 ; D-60 (14), D-114, ARB-I-17) — un compte à lecture
 * partielle n'apprend rien d'un objet qu'il ne lit pas : ni nombre, ni nom, ni existence.
 * (1) « Utilisée par » d'une méthode ne compte que les projets lus ; (2) un contrôle de jalon ou de clôture n'affiche
 * jamais un compte calculé sur des éléments non lus ; (3) la phrase « Vérification incomplète… » apparaît quand des
 * éléments non lus sont couverts, sans nombre ni nom ; (4) un compte qui lit tout reçoit des textes inchangés.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ClosureOverview, PhaseOverview } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PHRASE = 'Vérification incomplète : votre compte ne lit pas tous les éléments concernés.';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[], scope: AccessPermission['scope'] = WS) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

const closureDetails = async (app: BackendApp, id: string) => (await app.call('projects.closureOverview', { id })).checks.map((c) => ({ message: c.message, ok: c.ok, detail: c.detail }));

describe('SM-08 (1) : « Utilisée par » ne compte que les projets lus', () => {
  it('un compte qui lit un projet sur trois voit au plus 1', async () => {
    const app = await workspace();
    const [a, b, c] = [
      await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.phases' }),
      await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.phases' }),
      await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.phases' }),
    ];
    const used = (await app.call('methods.list', {})).find((m) => m.key === 'builtin.phases' && m.projectCount > 0)!;
    const countOf = async () => (await app.call('methods.list', {})).find((m) => m.key === used.key && m.version === used.version)!;
    const full = await countOf();
    expect(full.projectCount).toBe(3);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect((await countOf()).projectCount).toBe(3);
    await member(app, owner.id, 'Lea', [group('projects')], { kind: 'project', projectId: a.id });
    const seen = await countOf();
    expect(seen.projectCount).toBeLessThanOrEqual(1);
    expect(seen.projectCount).toBe(1);
    const rec = await app.call('methods.get', { key: full.key, version: full.version });
    expect(rec.projectCount).toBe(1);
    expect(JSON.stringify([seen, rec])).not.toContain(b.id);
    expect(JSON.stringify([seen, rec])).not.toContain(c.id);
    // Un compte qui ne lit aucun projet : 0, jamais le nombre réel.
    await member(app, owner.id, 'Nul', [group('methods')], WS);
    expect((await countOf()).projectCount).toBe(0);
  }, 60_000);
});

describe('SM-08 (2) et (3) : contrôles de jalon et de clôture', () => {
  it('un compte qui ne lit que les réunions : jamais « n sur m conforme », la phrase seule', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Phasé', methodKey: 'builtin.phases' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action secrète ouverte' });
    await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision secrète' });
    await app.call('items.create', { projectId: p.id, typeKey: 'reunion', title: 'Réunion lisible', fields: { date_reunion: '2027-01-10' } });
    const individual = await closureDetails(app, p.id);
    expect(individual.some((c) => /\d+ sur \d+ conforme/.test(c.detail))).toBe(true);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await closureDetails(app, p.id)).toEqual(individual);
    await member(app, owner.id, 'Reu', [group('projects'), group('milestones'), readType('reunion')]);
    const seen = (await app.call('projects.closureOverview', { id: p.id })) as ClosureOverview;
    for (const c of seen.checks) {
      // action et décision non lues : ni « sur », ni nombre, ni nom ; seule la phrase ; l'état « Non rempli » reste.
      if (c.message === 'Aucune action ne reste ouverte.' || c.message === 'Aucune décision ne reste à instruire.') {
        expect(c.detail).toBe(PHRASE);
        expect(c.ok).toBe(false);
      }
      expect(c.detail).not.toMatch(/\d+ sur \d+/);
    }
    expect(JSON.stringify(seen)).not.toContain('secrète');
    // Aucun élément de ce type du tout (changements) : rien à cacher, texte inchangé.
    const changes = seen.checks.find((c) => c.message.startsWith('Aucune demande de changement'))!;
    expect(changes.detail).toBe(individual.find((c) => c.message.startsWith('Aucune demande de changement'))!.detail);
  }, 60_000);

  it('lecture partielle d’un type : nombres recomptés sur les seuls éléments lus, plus la phrase ; la décision de jalon gardée aussi', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Phasé 2', methodKey: 'builtin.phases' });
    const lisible = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'Livrable lisible A' });
    const secret = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'Livrable secret B' });
    for (const it of [lisible, secret]) {
      for (const state of ['en_redaction', 'a_valider', 'valide']) await app.call('items.transition', { id: it.id, rev: (await app.call('items.get', { id: it.id })).rev, to: state });
    }
    const phase = async () => (await app.call('phases.overview', { projectId: p.id })) as PhaseOverview;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const full = await phase();
    expect(full.checks.map((c) => c.detail)).toEqual(['2 élément(s) pour 1 attendu(s).', '2 sur 2 conforme(s).']);
    const part = await member(app, owner.id, 'Part', [group('projects'), group('milestones'), readObject(lisible.id)]);
    const seen = await phase();
    expect(JSON.stringify(seen)).not.toContain('secret B');
    expect(JSON.stringify(seen)).not.toContain(secret.id);
    expect(seen.checks.map((c) => c.detail)).toEqual([`1 élément(s) pour 1 attendu(s). ${PHRASE}`, `1 sur 1 conforme(s). ${PHRASE}`]);
    expect(seen.checks.map((c) => c.ok)).toEqual(full.checks.map((c) => c.ok));
    expect(seen.canApprove).toBe(full.canApprove); // le drapeau de passage reste calculé sur tout
    // Décision prise par l'administrateur : le texte gardé avec la décision ne porte aucun nombre pour ce compte.
    await app.call('access.selectAccount', { accountId: owner.id });
    const rev = (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('phases.decide', { projectId: p.id, rev, phaseKey: 'cadrage', kind: 'approved', comment: 'Validation de l’essai' });
    const fullAfter = await phase();
    expect(fullAfter.decisions[0]!.checks.map((c) => c.detail)).toEqual(['2 élément(s) pour 1 attendu(s).', '2 sur 2 conforme(s).']);
    await app.call('access.selectAccount', { accountId: part.id });
    const after = await phase();
    expect(after.decisions[0]!.checks.map((c) => c.detail)).toEqual([PHRASE, PHRASE]);
    expect(JSON.stringify(after)).not.toContain(secret.id);
  }, 90_000);
});

describe('SM-08 (4) : un compte qui lit tout reçoit des textes inchangés', () => {
  it('lecteur de tout l’espace et lecteur du projet : aucune phrase, textes identiques', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Complet', methodKey: 'builtin.phases' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action ouverte' });
    const before = [await closureDetails(app, p.id), (await app.call('phases.overview', { projectId: p.id })).checks.map((c) => c.detail)];
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    const after = [await closureDetails(app, p.id), (await app.call('phases.overview', { projectId: p.id })).checks.map((c) => c.detail)];
    expect(after).toEqual(before);
    expect(JSON.stringify(after)).not.toContain('Vérification incomplète');
  }, 60_000);
});
