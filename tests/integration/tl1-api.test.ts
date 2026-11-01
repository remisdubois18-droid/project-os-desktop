/**
 * TL1, étape 1 (UC-04, UC-14, UC-05 en partie) : « Tableau libre » 1.2.0 sur l'API réelle et une base temporaire. Création
 * sans version (dernière publiée), refus des versions inconnues ou hostiles, saisie du responsable et des dates (constatée
 * comme pour tout champ), migration de méthode 1.0.0 vers 1.2.0 et retour (aucune valeur retirée ; colonnes, placements,
 * étiquettes, commentaires et marque « Terminé » identiques octet pour octet), corbeille d'une carte, opérations forgées.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { join } from 'node:path';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function rejected(p: Promise<unknown>, code?: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    if (code) expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

const VIEW = 'kanban';
const TABLES = ['board_columns', 'board_placements', 'board_display', 'board_limits', 'board_done', 'labels', 'label_assignments', 'card_comments', 'card_files'];
/** Relevé de toutes les tables propres au tableau, trié, pour comparer avant et après une migration de méthode. */
const dump = (app: BackendApp) => {
  const db = app.requireSession().db;
  return Object.fromEntries(TABLES.map((t) => [t, JSON.stringify(db.all(`SELECT * FROM ${t} ORDER BY 1, 2`))]));
};

describe('méthodes et création (a, b)', () => {
  it('(a) methods.list contient 1.0.0 et 1.2.0 publiées ; (b) création sans version = 1.2.0, versions inconnues refusées', async () => {
    const app = await setup();
    const list = await app.call('methods.list');
    expect(list.filter((m) => m.key === 'builtin.board').map((m) => `${m.version}:${m.status}`).sort()).toEqual(['1.0.0:published', '1.2.0:published']);
    const neuf = await app.call('projects.create', { name: 'Neuf', methodKey: 'builtin.board' });
    expect(neuf.methodVersion).toBe('1.2.0');
    const ancien = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.board', methodVersion: '1.0.0' });
    expect(ancien.methodVersion).toBe('1.0.0');
    const avant = (await app.call('projects.list')).length;
    for (const v of ['1.1.0', '../x', '', 'v'.repeat(64)]) {
      await rejected(app.call('projects.create', { name: 'Refusé', methodKey: 'builtin.board', methodVersion: v }));
    }
    expect((await app.call('projects.list')).length).toBe(avant);
  });
});

describe('saisie du responsable et des dates (c)', () => {
  it('valeurs valides enregistrées et tracées ; valeurs hostiles constatées comme pour tout champ, rien n’est corrigé', async () => {
    const app = await setup();
    const p = await app.call('projects.create', { name: 'T', methodKey: 'builtin.board' });
    const c = await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte', fields: { responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' } });
    expect(c.fields).toMatchObject({ responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' });
    const u = await app.call('items.update', { id: c.id, rev: c.rev, fields: { echeance: '2026-12-01' } });
    expect(u.fields).toMatchObject({ echeance: '2026-12-01', responsable: 'Camille' });
    const journal = await app.call('history.list', { projectId: p.id, limit: 50 });
    const upd = journal.find((e) => e.entityKind === 'item' && e.action === 'updated');
    expect(JSON.stringify(upd?.changes)).toMatch(/echeance/);
    // Dates et textes hostiles : constat. Aucune correction silencieuse.
    let cur = u;
    for (const bad of ['2026-02-31', 'demain', 'x'.repeat(10000), 42]) {
      try {
        cur = await app.call('items.update', { id: cur.id, rev: cur.rev, fields: { echeance: bad as never } });
        // Si accepté, la valeur est rangée telle quelle (pas de correction).
        expect(cur.fields.echeance).toBe(bad);
      } catch (e) {
        expect(e).toBeInstanceOf(PosError);
        expect((cur.fields as Record<string, unknown>).echeance).not.toBe(bad);
      }
    }
    for (const bad of ['x'.repeat(100000), 'a\u0000b', '  camille  ']) {
      try {
        cur = await app.call('items.update', { id: cur.id, rev: cur.rev, fields: { responsable: bad } });
        // Constat : le champ texte rogne les espaces de bord comme tout champ ; rien d'autre n'est modifié.
        expect(cur.fields.responsable).toBe(bad.trim());
      } catch (e) {
        expect(e).toBeInstanceOf(PosError);
      }
    }
  });
});

describe('migration de méthode UC-14 (d)', () => {
  it('1.0.0 vers 1.2.0 : aucune valeur retirée, tables du tableau identiques, retour arrière sans perte ; le retour après saisie liste les valeurs retirées', async () => {
    const app = await setup();
    const p0 = await app.call('projects.create', { name: 'Mon tableau', methodKey: 'builtin.board', methodVersion: '1.0.0' });
    const c1 = await app.call('items.create', { projectId: p0.id, typeKey: 'carte', title: 'Une', fields: { description: 'Texte' } });
    const c2 = await app.call('items.create', { projectId: p0.id, typeKey: 'carte', title: 'Deux' });
    const col = await app.call('board.createColumn', { projectId: p0.id, viewKey: VIEW, label: 'À faire', rank: 'M' });
    const colId = col.columns[0]!.id;
    await app.call('board.placeCard', { itemId: c1.id, viewKey: VIEW, columnId: colId });
    const lab = await app.call('label.create', { projectId: p0.id, name: 'Urgent', color: 'rouge' });
    await app.call('label.attach', { itemId: c1.id, labelId: (lab as { id?: string }).id ?? (lab as { labels: { id: string }[] }).labels[0]!.id });
    await app.call('comment.add', { itemId: c1.id, text: 'Un commentaire' });
    await app.call('board.setDone', { itemId: c2.id, done: true });

    const before = dump(app);
    const itemsBefore = await app.call('items.list', { projectId: p0.id });
    const plan = await app.call('projects.migrationPlan', { id: p0.id, toVersion: '1.2.0' });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss).toEqual([]);
    expect(plan.stateMappings).toEqual([]);
    expect((await app.call('projects.get', { id: p0.id })).project.methodVersion).toBe('1.0.0');
    expect(dump(app)).toEqual(before);

    const { project, migration } = await app.call('projects.migrate', { id: p0.id, rev: p0.rev, toVersion: '1.2.0' });
    expect(project.methodVersion).toBe('1.2.0');
    expect(dump(app)).toEqual(before);
    const itemsAfter = await app.call('items.list', { projectId: p0.id });
    expect(itemsAfter.map((i) => [i.id, i.title, i.fields])).toEqual(itemsBefore.map((i) => [i.id, i.title, i.fields]));

    const back = await app.call('projects.revertMigration', { id: p0.id, rev: project.rev, migrationId: migration.id });
    expect(back.methodVersion).toBe('1.0.0');
    expect(dump(app)).toEqual(before);

    // Nouvelle migration, saisie des trois champs, puis plan inverse : il liste les valeurs retirées et n'applique rien.
    const again = await app.call('projects.migrate', { id: p0.id, rev: back.rev, toVersion: '1.2.0' });
    const c1b = (await app.call('items.get', { id: c1.id }))!;
    await app.call('items.update', { id: c1b.id, rev: c1b.rev, fields: { responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' } });
    const inverse = await app.call('projects.migrationPlan', { id: p0.id, toVersion: '1.0.0' });
    expect(inverse.blocking).toEqual([]);
    expect(JSON.stringify(inverse.dataLoss)).toMatch(/responsable|Responsable/);
    expect((await app.call('projects.get', { id: p0.id })).project.methodVersion).toBe('1.2.0');
    expect((await app.call('items.get', { id: c1.id }))!.fields).toMatchObject({ responsable: 'Camille', echeance: '2026-11-20' });
    expect(again.project.methodVersion).toBe('1.2.0');
  });
});

describe('corbeille d’une carte (e2)', () => {
  it('une carte supprimée puis restaurée garde ses trois champs', async () => {
    const app = await setup();
    const p = await app.call('projects.create', { name: 'T', methodKey: 'builtin.board' });
    const c = await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte', fields: { responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' } });
    const del = await app.call('items.delete', { id: c.id, rev: c.rev });
    const res = await app.call('items.restore', { id: del.id, rev: del.rev });
    expect(res.fields).toMatchObject({ responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' });
  });
});

describe('opérations forgées (f)', () => {
  it('champ inconnu, identifiant hostile, autre projet clos : refus, rien d’écrit', async () => {
    const app = await setup();
    const p = await app.call('projects.create', { name: 'T', methodKey: 'builtin.board' });
    const c = await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte' });
    await rejected(app.call('items.update', { id: c.id, rev: c.rev, fields: { inconnu: 'x' } }));
    await rejected(app.call('items.update', { id: '../etc', rev: 1, fields: { echeance: '2026-11-20' } }));
    await rejected(app.call('items.create', { projectId: 'pas-un-projet', typeKey: 'carte', title: 'x' }));
    await rejected(app.call('projects.create', { name: 'x', methodKey: 'builtin.board', id: 'forge' } as never));
    const after = (await app.call('items.get', { id: c.id }))!;
    expect(after.rev).toBe(c.rev);
    expect(after.fields).toEqual(c.fields);
  });
});

describe('fichier du projet de F1A (g)', () => {
  it('un tableau 1.2.0 daté est reconstruit sur un poste qui a la version ; sur un poste simulé qui ne l’a pas : constat', async () => {
    env = testEnv();
    const mk = async (name: string) => {
      const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
      await x.call('workspace.create', { directory: join(env.workspacesDir, name), name });
      return x;
    };
    const a = await mk('A');
    const p = await a.call('projects.create', { name: 'Plan d’été', methodKey: 'builtin.board' });
    await a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte', fields: { responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' } });
    const file = join(env.root, 'plan.posprojet');
    await a.call('projectfile.build', { projectId: p.id, filePath: file, plain: true });
    const first = await a.call('projectfile.inspect', { filePath: file });
    const sha = first.bodySha256;
    const signerFingerprint = first.signature.fingerprint!;

    const b = await mk('B');
    await b.call('projectfile.recognize', { filePath: file, name: 'A' }); // B reconnaît A (F1B)
    const ok = await b.call('projectfile.apply', { filePath: file, expected: { bodySha256: sha, signerFingerprint } });
    expect(ok.projectId).toBe(p.id);
    expect((await b.call('items.list', { projectId: p.id }))[0]!.fields).toMatchObject({ responsable: 'Camille', echeance: '2026-11-20' });

    // Poste simulé sans la 1.2.0 (déclencheurs d'immuabilité levés dans cette base d'essai seulement).
    const c = await mk('C');
    await c.call('projectfile.recognize', { filePath: file, name: 'A' });
    const db = c.requireSession().db;
    for (const t of db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'method_versions'`)) db.run(`DROP TRIGGER "${t.name}"`);
    db.run(`DELETE FROM method_versions WHERE method_key = 'builtin.board' AND version = '1.2.0'`);
    const res = await c.call('projectfile.apply', { filePath: file, expected: { bodySha256: sha, signerFingerprint } }).then(() => 'appliqué', (e: Error) => `refus : ${e.message.slice(0, 120)}`);
    console.log('CONSTAT-TL1-g', res);
    expect(typeof res).toBe('string');
  }, 120_000);
});

describe('compte à lecture partielle (e, leçon 1)', () => {
  const WS = { kind: 'workspace' } as const;
  it('le nom du responsable et les dates d’une carte non lue ne sont cités ni par l’historique ni par le portefeuille', async () => {
    const app = await setup();
    const p = await app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
    const lue = await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte lue' });
    const secrete = await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte réservée' });
    await app.call('access.enableTeam', { confirm: true });
    const tia = await app.call('access.createAccount', { name: 'Tia' });
    const role = await app.call('access.createRole', {
      name: 'Rôle Tia',
      permissions: [
        { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS },
        { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'project', projectId: p.id } },
        { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: p.id } },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: lue.id } },
      ],
    });
    await app.call('access.assign', { accountId: tia.id, roleId: role.id, scope: WS });
    await app.call('items.update', { id: secrete.id, rev: secrete.rev, fields: { responsable: 'SECRET-RESPONSABLE', debut: '2031-03-03', echeance: '2031-04-04' } });
    const probe = async () => JSON.stringify([
      (await app.call('history.list', { projectId: p.id, limit: 200 })),
      (await app.call('portfolio.overview', { today: '2026-10-30' })).rows.find((r) => r.projectId === p.id),
    ]);
    const owner = await probe();
    expect(owner).toMatch(/SECRET-RESPONSABLE|2031-04-04|echeance/); // contrôle positif : le propriétaire lit tout
    await app.call('access.selectAccount', { accountId: tia.id });
    const limited = await probe();
    expect(limited).not.toMatch(/SECRET-RESPONSABLE/);
    expect(limited).not.toMatch(/2031-0[34]-0[34]/);
  }, 60_000);
});
