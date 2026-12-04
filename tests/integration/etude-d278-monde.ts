/**
 * Montage de l'étude ETUDE-D278-HEURES (décision D-278 ; UC-18, UC-08, UC-42 ; passage CH-305) : un espace d'équipe, un point
 * réel en boucle locale et deux postes simulés. Marc (administrateur, poste A) gère les projets Alpha et Beta ; Paul
 * (collaborateur, poste P joint avec son jeton) y travaille ; Sophie est le compte de la personne qui reprendra ses fonctions.
 * Les deux attributions de Paul sont retirables une à une : le retrait de celle d'Alpha déclenche le réalignement de P.
 *
 * Aides importées **en lecture** du montage commun `doc-versions-montage.ts` (comme `bao4-deux-postes.test.ts`). La méthode
 * d'exemple `pilotageSimpleMethod()` configure la charge (champ « charge », unité « j ») : sans elle aucun temps ne se saisit.
 * Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv } from '../helpers/backend';
import { app, banc, BOOT, rows } from './doc-versions-montage';

/** Lundi et mardi d'une semaine finie (dates écrites en dur, modèle `bao4-temps.test.ts`). */
export const LUNDI = '2026-11-16';
export const MARDI = '2026-11-17';
export const NOTE_PAUL = 'Note Zircon de Paul';

export interface Monde {
  /** Poste de Marc (administrateur). */
  a: BackendApp;
  /** Application du point. */
  p: BackendApp;
  url: string;
  alpha: string;
  beta: string;
  marc: { id: string };
  paul: { id: string };
  sophie: { id: string };
  role: { id: string };
  /** Attribution de Paul sur Alpha (celle que Marc retire). */
  assignAlpha: { id: string };
  jeton: (accountId: string) => Promise<string>;
  /** Poste neuf joint au point avec le jeton donné ; le compte donné y est choisi. */
  joindre: (nom: string, tokenAccountId: string, selectAccountId?: string) => Promise<BackendApp>;
}

export async function monde(): Promise<Monde> {
  banc.env = testEnv();
  banc.contexts.clear();
  const env = banc.env;
  const a = app('Marc');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  const marc = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const paul = await a.call('access.createAccount', { name: 'Paul' });
  const sophie = await a.call('access.createAccount', { name: 'Sophie' });
  const role = await a.call('access.createRole', {
    name: 'Collaboration',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  const assignAlpha = await a.call('access.assign', { accountId: paul.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
  await a.call('access.assign', { accountId: paul.id, roleId: role.id, scope: { kind: 'project', projectId: beta } });
  await a.call('access.assign', { accountId: sophie.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  banc.authority = new PointAuthority(p, pointDir);
  banc.server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: banc.authority });
  await new Promise<void>((r) => banc.server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(banc.server!.address() as AddressInfo).port}`;
  const jeton = async (accountId: string): Promise<string> => (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: await jeton(marc.id) });
  await a.call('sync.register');
  return {
    a,
    p,
    url,
    alpha,
    beta,
    marc,
    paul,
    sophie,
    role,
    assignAlpha,
    jeton,
    joindre: async (nom, tokenAccountId, selectAccountId = tokenAccountId) => {
      const b = app(nom);
      await b.call('sync.join', { url, profile: 'poste', token: await jeton(tokenAccountId), directory: join(env.root, 'espaces', nom) });
      await b.call('access.selectAccount', { accountId: selectAccountId });
      return b;
    },
  };
}

/** Personne de la liste **de ce poste** (la liste des personnes est propre au poste) : ajoutée, identifiant rendu. */
export async function personne(x: BackendApp, name: string): Promise<string> {
  return (await x.call('people.add', { name })).people.find((q) => q.name === name)!.id;
}

/** Appel de l'API qui rend le résultat ou le refus, sans lever. */
export async function appel(b: BackendApp, method: string, params?: unknown): Promise<{ servi: true; resultat: unknown } | { servi: false; code: string; message: string }> {
  try {
    return { servi: true, resultat: await (b.call as (m: string, q?: unknown) => Promise<unknown>)(method, params) };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { servi: false, code: err.code ?? '', message: err.message ?? String(e) };
  }
}

export const compte = (x: BackendApp, table: string, where = '1 = 1', ...args: unknown[]): number => rows<{ n: number }>(x, `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...args)[0]!.n;
