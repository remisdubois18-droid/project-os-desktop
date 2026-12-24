/**
 * F1A étape 6 (b) (UC-42 partiel) — volume : un fichier forgé au-dessus de chaque borne est refusé sans en lire plus que
 * nécessaire ; la fabrication est refusée à la borne (bornes injectées par l'essai, jamais par l'environnement) ; la mesure du
 * gros projet de l'étape 2 est rejouée jusqu'à l'application.
 */
import { closeSync, ftruncateSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildProjectFile } from '../../src/backend/modules/projectfile/service';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { PROJECT_FILE_LIMITS } from '../../src/core/contracts/project-file';
import { HOSTILE_CANARY, judgeOf, forge, hostileKit, joinFile, poste, seedBigProject, splitFile, table, type Kit, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
let kit: Kit;
let env: TestEnv;

beforeAll(async () => {
  kit = await hostileKit();
  env = kit.env;
}, 180_000);
afterAll(() => env?.cleanup());

describe('F1A — fichiers forgés au-dessus des bornes', () => {
  it('fichier de plus de 64 Mio : refusé par la taille seule, sans lecture (fichier creux)', async () => {
    const path = join(env.root, 'recus', 'enorme.posprojet');
    const fd = openSync(path, 'w');
    ftruncateSync(fd, PROJECT_FILE_LIMITS.fileBytes + 1);
    closeSync(fd);
    const t0 = Date.now();
    await kit.refused(path, 'too_big');
    expect(Date.now() - t0).toBeLessThan(2000);
    await expect(readProjectFile(path, judgeOf({ app: kit.b, secrets: kit.bSecrets }))).rejects.toMatchObject({ details: { reason: 'too_big' } });
  });
  it('en-tête de plus de 64 Kio, trop de tables, trop de migrations annoncées : refusés dès l’en-tête', async () => {
    const { header, bodyText } = splitFile(kit.good);
    const pad = ' '.repeat(PROJECT_FILE_LIMITS.headerBytes);
    await kit.refused(kit.put(Buffer.concat([Buffer.from(JSON.stringify(header) + pad + '\n'), Buffer.from(bodyText)])), 'not_project_file');
    await kit.refused(kit.put(joinFile({ ...header, schema: { migrations: Array.from({ length: PROJECT_FILE_LIMITS.migrationIds + 1 }, (_, i) => `m${i}`) } }, bodyText)), 'not_project_file');
    await kit.refused(kit.put(forge(kit.good, (body) => { for (let i = 0; i <= PROJECT_FILE_LIMITS.tables; i++) body.tables.push({ name: `t${i}`, columns: ['id'], rows: [] }); })), ['not_project_file', 'hostile']);
  });
  it('fichier d’une version plus récente, avec plus de tables qu’ici : la réponse dit que le fichier est plus récent', async () => {
    const path = kit.put(forge(kit.good, (body, h) => {
      h.schema.migrations.push('exemple.9999_plus_recent');
      for (let i = body.tables.length; i < 100; i++) body.tables.push({ name: `t${i}`, columns: ['id'], rows: [] });
    }));
    await expect(call(kit.b, 'projectfile.inspect', { filePath: path })).rejects.toMatchObject({ details: { reason: 'schema_differs', side: 'file-newer' } });
  });
  it('trop de lignes au total (deux tables de 150 000 au plus chacune), trop d’entrées d’inventaire, chaîne trop longue : refusés', async () => {
    await kit.refused(
      kit.put(forge(kit.good, (body) => {
        const refs = table(body, 'ref_counters');
        const limits = table(body, 'board_limits');
        for (let i = 0; i < 150_000; i++) refs.rows.push([refs.rows[0]![0], `p${i}`, 1]);
        const row = limits.rows[0]!;
        for (let i = 0; i < 100_001; i++) limits.rows.push([...row]);
      })),
      'hostile',
    );
    await kit.refused(kit.put(forge(kit.good, (body) => { const f = body.files[0]; for (let i = 0; i <= PROJECT_FILE_LIMITS.inventoryEntries; i++) body.files.push({ ...f, rowId: `r${i}` }); })), 'hostile');
    await kit.refused(kit.put(forge(kit.good, (body) => { table(body, 'items').rows[0]![table(body, 'items').columns.indexOf('title')] = 'x'.repeat(PROJECT_FILE_LIMITS.stringChars + 1); })), 'hostile');
  }, 120_000);
  it('trop de colonnes dans une table : refusé', async () => {
    await kit.refused(kit.put(forge(kit.good, (body) => { const t = table(body, 'labels'); for (let i = 0; i <= PROJECT_FILE_LIMITS.columnsPerTable; i++) { t.columns.push(`c${i}`); t.rows.forEach((r) => r.push(null)); } })), 'hostile');
  });
});

describe('F1A — fabrication refusée à la borne (bornes injectées)', () => {
  it.each([
    ['lignes au total', { rowsTotal: 10 }],
    ['lignes par table', { rowsPerTable: 3 }],
    ['colonnes', { columnsPerTable: 4 }],
    ['tables', { tables: 5 }],
    ['fichiers', { inventoryEntries: 1 }],
    ['en-tête', { headerBytes: 100 }],
    ['taille du fichier', { fileBytes: 2000 }],
    ['migrations', { migrationIds: 3 }],
  ])('%s : phrase qui dit la borne, aucun fichier', async (_n, limits) => {
    const path = join(env.root, 'sortie-borne.posprojet');
    const e = await buildProjectFile(
      { session: kit.a.requireSession(), modules: kit.a.modules, profile: kit.a.profile(), projectId: kit.seed.projectId, filePath: path, plain: true, secrets: kit.aSecrets },
      { limits },
    ).then(() => null, (x) => x);
    expect(e).not.toBeNull();
    expect(e.details.reason).toBe('too_big');
    expect(e.message).toMatch(/Ce projet est trop volumineux pour un fichier du projet : [\d\s  ,.]+\S* [^,]*, [\d\s  ]+ au plus\./);
    expect(e.message).not.toContain(HOSTILE_CANARY);
    await expect(readProjectFile(path, judgeOf({ app: kit.a, secrets: kit.aSecrets }))).rejects.toMatchObject({ details: { reason: 'unreadable_source' } });
  });
});

describe('F1A — mesure du gros projet rejouée jusqu’à l’application', () => {
  it('5 000 éléments et 60 000 événements : fabrication, aperçu et application, temps, taille et mémoire', async () => {
    const big = await poste(env, 'Bruno');
    const projectId = await seedBigProject(big.app);
    const out = join(env.root, 'gros.posprojet');
    const t0 = Date.now();
    const built = await call(big.app, 'projectfile.build', { projectId, filePath: out, plain: true });
    const tBuild = Date.now() - t0;
    const receiver = await poste(env, 'Cléo');
    const shared = join(env.root, 'partage-cleo');
    mkdirSync(shared, { recursive: true });
    await call(receiver.app, 'documents.setFolder', { folderPath: shared });
    const t1 = Date.now();
    const insp = await call(receiver.app, 'projectfile.inspect', { filePath: out });
    const tInspect = Date.now() - t1;
    const t2 = Date.now();
    const rss0 = process.memoryUsage().rss;
    await call(receiver.app, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const tApply = Date.now() - t2;
    console.info(`MESURE F1A (volumineux) : ${built.size} octets ; fabrication ${tBuild} ms ; aperçu ${tInspect} ms ; application ${tApply} ms ; résident +${Math.round((process.memoryUsage().rss - rss0) / 1e6)} Mo ; ${insp.counts.items} éléments, ${insp.events} événements`);
    expect(built.size).toBeLessThan(PROJECT_FILE_LIMITS.fileBytes);
    expect(tBuild + tInspect + tApply).toBeLessThan(120_000);
    expect((await call(receiver.app, 'items.list', { projectId })).length).toBe(5000);
  }, 300_000);
});
