/**
 * Chantier `sec-fuites-modules`, correctif A (UC-38, UC-36 ; décision SEC-2 du propriétaire) : le journal d'activité
 * d'une extension (`extensions.activity`) rendu à un compte qui lit le module mais pas tous les objets.
 *
 * SEC-2 : le compte voit toutes les exécutions (date, extension, statut) ; pour une exécution qui a touché un objet ou un
 * projet qu'il ne lit pas, cibles, écritures et message libre sont remplacés par une mention neutre. Granularité : par
 * exécution, sur TOUTES les lignes de son journal (au-delà de la page affichée). Mode individuel, propriétaire et lecteur
 * de tout l'espace : journal inchangé (égalité stricte).
 *
 * Témoin unitaire de `call-targets.ts` : textes des cibles identiques à ceux d'avant le correctif, relus à l'identique.
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { callTarget, callDesignation } from '../../src/backend/modules/extensions/call-targets';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import type { AccessPermission, AccessScope } from '../../src/core/contracts/api/access';
import type { ExtensionCallRecord, ExtensionRunRecord } from '../../src/core/contracts/api/extensions';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ID = 'exemple.lecture';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readScope = (scope: AccessScope): AccessPermission => ({ grant: READ, scope });
type Reply = { ok: boolean; data?: unknown; error?: { code: string; message: string } };
type Activity = { runs: ExtensionRunRecord[]; calls: ExtensionCallRecord[] };

const NEUTRAL_RUN = 'Détail non présenté : cette exécution a touché un élément ou un projet que ce compte ne lit pas.';
const NEUTRAL_TARGET = 'élément non présenté';
const NEUTRAL_CALL = 'Détail non présenté (élément ou projet que ce compte ne lit pas).';

const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  const host = new FakeHost();
  registerExtensionHost(app, host);
  const permissions = ['data.read', 'data.write', 'data.apply'];
  const path = buildCodeExtension(join(env.root, 'activite.posext'), 'return 1;', { permissions });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: permissions.map((permission) => ({ permission, scope: WS })) });
  return { app, host };
}

/** Compte créé par le propriétaire, rôle à ces permissions assigné sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

/** Vue d'un compte, exécution par exécution : `visible` (égale à celle du propriétaire) ou `masked` (mention neutre). */
function verdicts(seen: Activity, full: Activity): Record<string, 'visible' | 'masked'> {
  const out: Record<string, 'visible' | 'masked'> = {};
  for (const run of full.runs) {
    const mine = seen.runs.find((r) => r.id === run.id)!;
    const calls = seen.calls.filter((c) => c.runId === run.id);
    const fullCalls = full.calls.filter((c) => c.runId === run.id);
    // Ce qui reste visible dans tous les cas : statut, dates, compte, nombres, et pour chaque appel sa capacité et son code.
    const kept = (r: ExtensionRunRecord) => ({ ...r, message: '', appliedWrites: r.appliedWrites && { ...r.appliedWrites, items: [] } });
    expect(kept(mine)).toEqual(kept(run));
    expect(calls.map((c) => ({ ...c, target: '', message: '' }))).toEqual(fullCalls.map((c) => ({ ...c, target: '', message: '' })));
    if (JSON.stringify({ mine, calls }) === JSON.stringify({ mine: run, calls: fullCalls })) out[run.id] = 'visible';
    else {
      expect(mine.message).toBe(NEUTRAL_RUN);
      expect(mine.appliedWrites?.items ?? []).toEqual([]);
      for (const c of calls) expect([c.target, c.message]).toEqual([NEUTRAL_TARGET, NEUTRAL_CALL]);
      out[run.id] = 'masked';
    }
  }
  return out;
}

describe('A extensions.activity (SEC-2) : masquer ce que le compte ne lit pas', () => {
  it('exécutions masquées ou entières selon ce que chaque compte lit ; propriétaire, mode individuel et lecteur de tout : inchangés', async () => {
    const { app, host } = await setup();
    const secret = await app.call('projects.create', { name: 'Projet SECRET-PNAME', methodKey: 'builtin.simple' });
    const hidden = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'Action SECRET-TITLE' });
    const lu = await app.call('projects.create', { name: 'Projet Lu', methodKey: 'builtin.simple' });
    const action = await app.call('items.create', { projectId: lu.id, typeKey: 'action', title: 'Action lue' });
    await app.call('items.create', { projectId: lu.id, typeKey: 'decision', title: 'Décision du projet lu' });
    const runs: Record<string, string> = {};
    const launch = async (name: string, program: FakeHost['program']) => {
      host.program = program;
      runs[name] = (await app.call('extensions.run', { id: ID })).run.id;
    };
    // R1 : projet et objet secrets, modification appliquée par politique.
    await launch('secretApplied', async (ctx) => {
      await ctx.call('projects.get', { projectId: secret.id });
      await ctx.call('items.list', { projectId: secret.id });
      const item = (await ctx.call('items.get', { id: hidden.id })) as Reply;
      const rev = (item.data as { rev: number }).rev;
      return ctx.call('proposals.create', { kind: 'update', itemId: hidden.id, baseRev: rev, title: 'Action SECRET-TITLE (appliquée)' });
    });
    // R2 : échec dont le message (texte de l'extension) cite le titre secret.
    await launch('secretMessage', async (ctx) => {
      const item = (await ctx.call('items.get', { id: hidden.id })) as Reply;
      throw new Error(`Traitement impossible de « ${(item.data as { title: string }).title} »`);
    });
    // R3 : projet lu, en entier (fiche, tous les objets, un objet).
    await launch('wholeProject', async (ctx) => {
      await ctx.call('projects.get', { projectId: lu.id });
      await ctx.call('items.list', { projectId: lu.id });
      await ctx.call('items.get', { id: action.id });
      return null;
    });
    // R4 : seulement les actions du projet lu.
    await launch('actionsOnly', async (ctx) => {
      await ctx.call('items.list', { projectId: lu.id, typeKeys: ['action'] });
      await ctx.call('items.get', { id: action.id });
      return null;
    });
    // R5 : cible que la relecture ne reconnaît pas (identifiant à espaces) : inconnue.
    await launch('unknownTarget', async (ctx) => {
      await ctx.call('items.get', { id: 'a b' });
      return null;
    });
    // R6 : aucune désignation (rendu de panneau refusé hors panneau).
    await launch('noDesignation', async (ctx) => {
      await ctx.call('ui.render', { blocks: [] });
      return null;
    });

    const individual: Activity = await app.call('extensions.activity', { id: ID });
    const SECRETS = [secret.id, hidden.id, 'SECRET-TITLE'];
    // Relevé de départ (mode individuel) : l'activité porte bien ces données, et l'écriture appliquée.
    expect(leaks(individual, SECRETS)).toEqual(SECRETS);
    expect(individual.runs.find((r) => r.id === runs.secretApplied)!.appliedWrites!.items.map((x) => x.itemId)).toEqual([hidden.id]);

    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await app.call('extensions.activity', { id: ID })).toEqual(individual);

    const expectVerdicts = async (name: string, permissions: AccessPermission[], visible: string[]) => {
      await member(app, owner.id, name, permissions);
      const seen: Activity = await app.call('extensions.activity', { id: ID });
      const v = verdicts(seen, individual);
      expect(Object.fromEntries(Object.entries(runs).map(([k, id]) => [k, v[id]])), name).toEqual(
        Object.fromEntries(Object.keys(runs).map((k) => [k, visible.includes(k) ? 'visible' : 'masked'])),
      );
      expect(seen.runs.length).toBe(individual.runs.length);
      return seen;
    };
    // Eve : le seul groupe « extensions » (ni projet, ni objet).
    const eve = await expectVerdicts('Eve', [group('extensions')], ['noDesignation']);
    await expect(app.call('items.get', { id: hidden.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(leaks(eve, SECRETS), JSON.stringify(eve, null, 1)).toEqual([]);
    // Ana : lit tout le projet lu.
    const ana = await expectVerdicts('Ana', [group('extensions'), readScope({ kind: 'project', projectId: lu.id })], ['wholeProject', 'actionsOnly', 'noDesignation']);
    expect(leaks(ana, SECRETS)).toEqual([]);
    // Tia : lit les seules actions du projet lu ; « objets du projet » sans lecture de tout le projet → masquée.
    const tia = await expectVerdicts('Tia', [group('extensions'), readScope({ kind: 'type', typeKey: 'action', projectId: lu.id })], ['actionsOnly', 'noDesignation']);
    expect(leaks(tia, SECRETS)).toEqual([]);
    // Wil : lit tout l'espace → journal entier, cible inconnue comprise.
    await member(app, owner.id, 'Wil', [group('extensions'), readScope(WS)]);
    expect(await app.call('extensions.activity', { id: ID })).toEqual(individual);
    // Retour au propriétaire : inchangé.
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await app.call('extensions.activity', { id: ID })).toEqual(individual);
  }, 60_000);

  it('désignation hors de la page affichée (plus de 1 000 appels) : l’exécution reste masquée', async () => {
    const { app, host } = await setup();
    const secret = await app.call('projects.create', { name: 'Projet SECRET-PNAME', methodKey: 'builtin.simple' });
    const hidden = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'Action SECRET-TITLE' });
    host.program = async (ctx) => {
      const item = (await ctx.call('items.get', { id: hidden.id })) as Reply;
      throw new Error(`Traitement impossible de « ${(item.data as { title: string }).title} »`);
    };
    const first = (await app.call('extensions.run', { id: ID })).run.id;
    // Trois exécutions de 400 appels sans désignation : la page des 1 000 derniers appels ne porte plus celui de la première.
    host.program = async (ctx) => {
      for (let i = 0; i < 400; i++) await ctx.call('ui.render', { blocks: [] });
      return null;
    };
    for (let i = 0; i < 3; i++) await app.call('extensions.run', { id: ID });
    const individual: Activity = await app.call('extensions.activity', { id: ID });
    expect(individual.calls).toHaveLength(1000);
    expect(individual.calls.some((c) => c.runId === first)).toBe(false);
    expect(individual.runs.find((r) => r.id === first)!.message).toContain('SECRET-TITLE');

    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Eve', [group('extensions')]);
    const seen: Activity = await app.call('extensions.activity', { id: ID });
    expect(leaks(seen, ['SECRET-TITLE', hidden.id])).toEqual([]);
    expect(seen.runs.find((r) => r.id === first)!.message).toBe(NEUTRAL_RUN);
    // Les exécutions sans désignation restent entières.
    expect(seen.runs.filter((r) => r.id !== first)).toEqual(individual.runs.filter((r) => r.id !== first));
    expect(seen.calls).toEqual(individual.calls);
  }, 120_000);
});

describe('A call-targets : une seule source pour écrire et relire les cibles du journal', () => {
  it('textes identiques à ceux d’avant le correctif, relus à l’identique', () => {
    const p = '01a158a7-5dcf-72a6-b972-9678d165a955';
    const o = '01a158a7-5dd4-75ef-b234-b8c08967dc50';
    const cases: [string, string, ReturnType<typeof callDesignation>][] = [
      [callTarget.project(p), `projet ${p}`, { kind: 'project', projectId: p }],
      [callTarget.items(p), `objets du projet ${p}`, { kind: 'items', projectId: p, typeKeys: null }],
      [callTarget.items(p, ['action', 'decision']), `objets du projet ${p} (types action, decision)`, { kind: 'items', projectId: p, typeKeys: ['action', 'decision'] }],
      [callTarget.item(o), `objet ${o}`, { kind: 'item', itemId: o }],
      [callTarget.creation('action', p), `proposition de création (action) dans le projet ${p}`, { kind: 'project', projectId: p }],
      [callTarget.change('update', o), `proposition de modification de l’objet ${o}`, { kind: 'item', itemId: o }],
      [callTarget.change('transition', o), `proposition de changement d’état de l’objet ${o}`, { kind: 'item', itemId: o }],
      [callTarget.panel({ placement: 'project', projectId: p }), `panneau (projet ${p})`, { kind: 'project', projectId: p }],
      [callTarget.panel({ placement: 'workspace', projectId: null }), 'panneau (accueil de l’espace)', { kind: 'none' }],
      [callTarget.panel(null), 'panneau (aucun)', { kind: 'none' }],
    ];
    for (const [made, text, designation] of cases) {
      expect(made).toBe(text);
      expect(callDesignation(made), made).toEqual(designation);
    }
    // Cibles sans désignation.
    for (const t of ['', 'fichier « note.txt »', 'fichier : aucun choisi', 'fichier : exécution planifiée', 'requêtes du processus isolé', 'GET https://exemple.org/chemin', 'POST http://127.0.0.1:8080/a']) {
      expect(callDesignation(t), t).toEqual({ kind: 'none' });
    }
    // Inconnues : identifiant à espaces, texte tronqué, forme inattendue.
    for (const t of ['objet a b', `objets du projet ${p} (types action, `, 'projet ', 'quelque chose', `objet ${o}) ou autre`]) {
      expect(callDesignation(t), t).toEqual({ kind: 'unknown' });
    }
  });
});
