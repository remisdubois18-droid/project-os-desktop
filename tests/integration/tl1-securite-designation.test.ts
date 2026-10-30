/**
 * TL1, suite de sécurité (1) : le nom du responsable d'une carte du Tableau libre désigne un compte (UC-08, constats 5 et 6
 * de la fiche). Champ `person` d'un type à trait `action` = champ « désignant » ; une règle « @moi » compare à l'égalité
 * stricte (ni casse, ni espaces) ; « Ce qui me concerne » de « Mon travail » lit la même fonction (`designatedOn`).
 *
 * Avant la migration de méthode (1.0.0) la carte n'a pas de responsable : personne n'est désigné. Après (1.2.0), le nom
 * exact ouvre la lecture et l'écriture de CETTE carte, et d'aucune autre. Retour à la 1.0.0 : la désignation tombe.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { designatedOn } from '../../src/core/access/designation';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };

async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown; details: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: x.message, details: x.details };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

async function world() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await a.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board', methodVersion: '1.0.0' });
  const mine = await a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte de Tia', fields: { description: 'SECRET-DESCR-TIA' } });
  const other = await a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte de Zoé SECRET-ZOE', fields: { description: 'SECRET-DESCR-ZOE' } });
  const owner = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const tia = await a.call('access.createAccount', { name: 'Tia' });
  const role = await a.call('access.createRole', {
    name: 'Mes cartes',
    permissions: [
      { grant: READ, scope: WS, rule: MINE },
      { grant: WRITE, scope: { kind: 'type', typeKey: 'carte' } },
      { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: p.id } },
    ],
  });
  await a.call('access.assign', { accountId: tia.id, roleId: role.id, scope: WS });
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const admin = async <T,>(f: () => Promise<T>): Promise<T> => {
    await as(owner.id);
    return f();
  };
  /** Un compte « @moi » ne liste pas (items.list exige une permission sans règle) : il lit carte par carte. */
  const readable = async (): Promise<Item[]> => {
    await as(tia.id);
    const out: Item[] = [];
    for (const c of [mine, other]) {
      try {
        out.push(await a.call('items.get', { id: c.id }));
      } catch (e) {
        expect((e as { code?: string }).code).toBe('FORBIDDEN');
      }
    }
    return out;
  };
  const seenByTia = async () => (await readable()).map((i) => i.id).sort();
  /** « Ce qui me concerne » : même calcul que `my-work/data.ts` (éléments lus, désignés à l'égalité stricte). */
  const concerneTia = async () => {
    const items = await readable();
    const def = (await a.call('projects.get', { id: p.id })).method.definition;
    return items.filter((i) => designatedOn({ typeKey: i.typeKey, subject: { fields: i.fields } }, 'Tia', def)).map((i) => i.id);
  };
  return { a, p, mine, other, owner, tia, as, admin, seenByTia, concerneTia };
}

describe('désignation par le nom exact du responsable (« Ce qui me concerne », règles « @moi »)', () => {
  it('avant la migration (1.0.0) : aucun responsable, personne n’est désigné, Tia ne lit aucune carte', async () => {
    const w = await world();
    expect(await w.seenByTia()).toEqual([]);
    expect(await w.concerneTia()).toEqual([]);
    const f = await failure(w.a.call('items.get', { id: w.mine.id }));
    expect(f.code).toBe('FORBIDDEN');
    expect(JSON.stringify(f)).not.toContain('SECRET-');
    // Le champ n'existe pas en 1.0.0 : le désigner par un nom est refusé (rien n'est écrit en silence).
    await w.as(w.owner.id);
    await failure(w.a.call('items.update', { id: w.mine.id, rev: w.mine.rev, fields: { responsable: 'Tia' } }));
  }, 60_000);

  it('migration vers la 1.2.0 sans nom saisi : toujours personne ; avec le nom exact : Tia lit et écrit cette carte, pas l’autre', async () => {
    const w = await world();
    await w.as(w.owner.id);
    const { project } = await w.a.call('projects.migrate', { id: w.p.id, rev: w.p.rev, toVersion: '1.2.0' });
    expect(project.methodVersion).toBe('1.2.0');
    expect(await w.seenByTia()).toEqual([]);
    expect(await w.concerneTia()).toEqual([]);

    const m = await w.admin(() => w.a.call('items.update', { id: w.mine.id, rev: w.mine.rev, fields: { responsable: 'Tia' } }));
    await w.admin(() => w.a.call('items.update', { id: w.other.id, rev: w.other.rev, fields: { responsable: 'Zoé' } }));
    expect(await w.seenByTia()).toEqual([w.mine.id]);
    expect(await w.concerneTia()).toEqual([w.mine.id]);
    await w.as(w.tia.id);
    // Lecture entière de la carte désignée ; l'autre carte est refusée sans citer son contenu.
    await w.as(w.tia.id);
    expect(await w.a.call('items.get', { id: w.mine.id })).toMatchObject({ title: 'Carte de Tia', fields: { responsable: 'Tia' } });
    const f = await failure(w.a.call('items.get', { id: w.other.id }));
    expect(f.code).toBe('FORBIDDEN');
    expect(JSON.stringify(f)).not.toMatch(/SECRET-|Zoé/);
    // Écriture : sa carte (champs), pas celle de Zoé (lire pour modifier). La création reste celle de son droit d'écriture explicite.
    const written = await w.a.call('items.update', { id: w.mine.id, rev: m.rev, fields: { debut: '2026-11-02', echeance: '2026-11-20' } });
    expect(written.fields).toMatchObject({ responsable: 'Tia', debut: '2026-11-02', echeance: '2026-11-20' });
    const refus = await failure(w.a.call('items.update', { id: w.other.id, rev: w.other.rev + 1, fields: { echeance: '2026-12-01' } }));
    expect(refus.code).toBe('FORBIDDEN');
    expect(JSON.stringify(refus)).not.toMatch(/SECRET-|Zoé/);
    expect((await w.admin(() => w.a.call('items.get', { id: w.other.id }))).fields).not.toHaveProperty('echeance');
  }, 60_000);

  it('égalité stricte : casse, espace interne ou nom plus long ne désignent pas ; l’espace de bord est retiré à l’écriture, jamais deviné', async () => {
    const w = await world();
    await w.as(w.owner.id);
    await w.a.call('projects.migrate', { id: w.p.id, rev: w.p.rev, toVersion: '1.2.0' });
    let cur = await w.a.call('items.get', { id: w.mine.id });
    for (const name of ['tia', 'TIA', 'Tia Martin', 'Ti a', 'Tiа' /* « а » cyrillique */, 'Tia​']) {
      cur = await w.admin(() => w.a.call('items.update', { id: cur.id, rev: cur.rev, fields: { responsable: name } }));
      expect(await w.seenByTia(), `« ${name} » ne doit pas désigner Tia`).toEqual([]);
      expect(await w.concerneTia()).toEqual([]);
    }
    // Espaces de bord : le champ texte les rogne (constat de tl1-api) ; la valeur rangée est donc exactement « Tia ».
    cur = await w.admin(() => w.a.call('items.update', { id: cur.id, rev: cur.rev, fields: { responsable: '  Tia  ' } }));
    expect(cur.fields.responsable).toBe('Tia');
    expect(await w.seenByTia()).toEqual([w.mine.id]);
    // Valeur vide : ne désigne personne.
    cur = await w.admin(() => w.a.call('items.update', { id: cur.id, rev: cur.rev, fields: { responsable: '' } }));
    expect(await w.seenByTia()).toEqual([]);
    expect(designatedOn({ typeKey: 'carte', subject: { fields: { responsable: '' } } }, '', (await w.admin(() => w.a.call('projects.get', { id: w.p.id }))).method.definition)).toBe(false);
  }, 90_000);

  it('retour à la 1.0.0 après saisie : le plan liste le responsable retiré, rien n’est appliqué avant acceptation ; une fois accepté, la désignation tombe', async () => {
    const w = await world();
    await w.as(w.owner.id);
    const migrated = await w.a.call('projects.migrate', { id: w.p.id, rev: w.p.rev, toVersion: '1.2.0' });
    await w.a.call('items.update', { id: w.mine.id, rev: w.mine.rev, fields: { responsable: 'Tia' } });
    expect(await w.seenByTia()).toEqual([w.mine.id]);
    await w.as(w.owner.id);
    const plan = await w.a.call('projects.migrationPlan', { id: w.p.id, toVersion: '1.0.0' });
    expect(JSON.stringify(plan.dataLoss)).toContain('responsable');
    expect(await w.seenByTia()).toEqual([w.mine.id]); // le plan n'applique rien
    await w.as(w.owner.id);
    const back = await w.a.call('projects.migrate', { id: w.p.id, rev: migrated.project.rev, toVersion: '1.0.0', acceptDataLoss: true });
    expect(back.project.methodVersion).toBe('1.0.0');
    expect(await w.seenByTia()).toEqual([]);
    expect(await w.concerneTia()).toEqual([]);
  }, 90_000);
});
