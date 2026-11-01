/**
 * TL3B-EXPORT-CHOIX, étape 1 — lecture partielle : un compte qui lit une partie des éléments d'une vue n'exporte jamais ce
 * qu'il ne lit pas, même si les identifiants sont dans `itemIds` ; ni titre, ni colonne calculée, ni refus au Journal, et le
 * nombre de lignes rendu est celui des lignes lues. Deux formes : par TYPE et par ÉLÉMENT (aides de `access-exports-l18.test.ts`).
 * Essais écrits dans la même passe que le code de l'étape 1.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { exportView } from '../../src/backend/modules/documents/export-view';
import type { ModuleContext } from '../../src/backend/modules/types';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let ownerId: string;
const ids: Record<string, string> = {};

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
/** Droit d'appeler l'export (lecture du projet) : l'étendue des lignes lues vient des droits sur les éléments, ajoutés à côté. */
const canExport: AccessPermission = { grant: { kind: 'capability', method: 'documents.exportView' }, scope: WS };
const readRule = (): AccessPermission => ({ grant: READ, scope: WS, rule: { op: 'eq', field: 'priorite', value: 'haute' } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });

function method(): MethodDefinition {
  const def = noteMethod();
  def.views.push({ key: 'tout', label: 'Tout', kind: 'list', typeKeys: ['action', 'note'], columns: ['ref', 'title', 'state'] });
  return def;
}

async function member(name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: method() });
  projectId = (await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  for (const [key, typeKey, title, fields] of [['a1', 'action', 'Action lisible', { priorite: 'haute' }], ['a2', 'action', 'Action secrète', { priorite: 'basse' }], ['n1', 'note', 'Note confidentielle', {}]] as const) {
    ids[key] = (await app.call('items.create', { projectId, typeKey, title, fields })).id;
  }
  ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => env.cleanup());

const all = () => [ids.a1!, ids.a2!, ids.n1!];
const exportAs = (name: string, itemIds?: string[]) => app.call('documents.exportView', { projectId, viewKey: 'tout', format: 'csv', targetPath: join(env.root, name), ...(itemIds ? { itemIds } : {}) } as never);
const history = async () => {
  const me = (await app.call('access.status')).currentAccount!.id;
  await app.call('access.selectAccount', { accountId: ownerId });
  const n = (await app.call('history.list', { projectId } as never)).length;
  await app.call('access.selectAccount', { accountId: me });
  return n;
};

describe('comptes à lecture limitée : l’export est refusé en entier, rien ne sort', () => {
  it('par TYPE, par ÉLÉMENT et par RÈGLE : `items.list` leur est refusé, donc l’export aussi (FORBIDDEN), rien d’écrit, aucun titre dans le refus, rien au Journal', async () => {
    const forms: [string, AccessPermission][] = [['Type', readType('action')], ['Élément', readObject(ids.a1!)], ['Règle', readRule()]];
    for (const [name, perm] of forms) {
      await member(`Limité ${name}`, [group('projects'), canExport, perm]);
      // Un refus d'accès s'inscrit au Journal comme tout refus : `itemIds` n'en ajoute pas (même variation que sans `itemIds`).
      const h0 = await history();
      await exportAs(`sans-${name}.csv`).catch(() => undefined);
      const withoutIds = (await history()) - h0;
      const before = await history();
      const file = `refus-${name}.csv`;
      const err = await exportAs(file, all()).catch((e: unknown) => e as { code: string; message: string });
      expect(err, name).toMatchObject({ code: 'FORBIDDEN' });
      expect(existsSync(join(env.root, file)), name).toBe(false);
      for (const s of ['Action secrète', 'Note confidentielle', 'Action lisible']) expect(JSON.stringify(err), `${name} : ${s}`).not.toContain(s);
      expect((await history()) - before, name).toBeLessThanOrEqual(withoutIds);
    }
  });

  it('un compte sans aucune lecture : refus, rien d’écrit', async () => {
    await member('Sans droit', []);
    await expect(exportAs('x.csv', all())).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'x.csv'))).toBe(false);
  });
});

describe('lecture partielle servie par `items.list` (copie partielle) : le croisement ne rend jamais plus que ce qui est lu', () => {
  /** Contexte de module dont `items.list` ne rend qu'une partie : ce que rend la lecture d'une copie partielle. */
  async function partialCtx(readable: string[]) {
    await app.call('access.selectAccount', { accountId: ownerId });
    const detail = await app.call('projects.get', { id: projectId });
    const full = await app.call('items.list', { projectId, typeKeys: ['action', 'note'] });
    const calls: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: {
        call: async (method: string, p: unknown) => {
          calls.push(method);
          if (method === 'projects.get') return detail;
          if (method === 'items.list') return full.filter((i) => readable.includes(i.id));
          if (method === 'projects.columnValues') return {};
          throw new Error(`appel inattendu ${method}`);
        },
      },
      print: { htmlToPdf: async () => new Uint8Array() },
    } as unknown as ModuleContext;
    return { ctx, calls };
  }
  const run = (ctx: ModuleContext, name: string, itemIds?: string[]) => exportView(ctx, { projectId, viewKey: 'tout', format: 'csv', targetPath: join(env.root, name), ...(itemIds ? { itemIds } : {}) } as never);

  it('les identifiants de lignes non lues sont dans `itemIds` : leurs lignes, titres et nombre n’en sortent pas', async () => {
    const { ctx } = await partialCtx([ids.a1!]);
    const r = await run(ctx, 'partiel.csv', all());
    const text = readFileSync(join(env.root, 'partiel.csv'), 'utf8');
    expect(r.rows).toBe(1);
    expect(text).toContain('Action lisible');
    for (const secret of ['Action secrète', 'Note confidentielle']) expect(text).not.toContain(secret);
    // Le fichier est celui d'un export sans `itemIds` du même compte : le choix n'ajoute rien à ce qu'il lit déjà.
    await run(ctx, 'partiel-sans.csv');
    expect(readFileSync(join(env.root, 'partiel.csv')).equals(readFileSync(join(env.root, 'partiel-sans.csv')))).toBe(true);
  });

  it('`items.list` est appelé sans `itemIds` : la liste n’est jamais transmise au contrôle d’accès', async () => {
    const calls: unknown[] = [];
    const { ctx } = await partialCtx([ids.a1!, ids.a2!]);
    const inner = ctx.app.call.bind(ctx.app);
    (ctx.app as unknown as { call: unknown }).call = async (m: string, p: unknown) => (calls.push([m, p]), (inner as (m: string, p: unknown) => Promise<unknown>)(m, p));
    await run(ctx, 'sans-ids.csv', all());
    const list = (calls as [string, Record<string, unknown>][]).find(([m]) => m === 'items.list')!;
    expect(Object.keys(list[1]).sort()).toEqual(['projectId', 'typeKeys']);
  });

  it('aucune des lignes demandées n’est lue : « Aucune ligne à exporter. », rien d’écrit', async () => {
    const { ctx } = await partialCtx([ids.a1!]);
    await expect(run(ctx, 'rien.csv', [ids.a2!, ids.n1!])).rejects.toMatchObject({ code: 'VALIDATION', message: 'Aucune ligne à exporter.' });
    expect(existsSync(join(env.root, 'rien.csv'))).toBe(false);
  });
});
