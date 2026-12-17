/**
 * SAV-1 (REV-DE-2, UC-03) : export au choix, chiffré par défaut ou **en clair** sur demande explicite.
 *
 * Preuves attendues :
 * - exactement l'un de `password` ou `plain: true` : ni l'un ni l'autre, ou les deux → `VALIDATION`, rien écrit
 *   (un oubli de mot de passe ne produit jamais un fichier en clair) ;
 * - en clair : même document `project-os/export` v1 que l'export chiffré déchiffré (hors date d'export et
 *   ligne de journal de l'export précédent), sur plusieurs blocs d'écriture, aucun en-tête POSENC, fichier créé
 *   en 0600 sous Linux (un remplacement garde les droits du fichier remplacé) ; journal sans le chemin ;
 * - extension d'un fichier chiffré refusée pour un export en clair ; journal `data.exported` avec `encrypted` dans les
 *   deux cas ;
 * - remplacement seulement confirmé (R-41) ; annulation : ni fichier ni temporaire.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptPayload, peekPosencHeader } from '../../src/backend/modules/backup/crypto';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-de-test';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function populate() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace clair' });
  const p = await app.call('projects.create', { name: 'Projet clair', code: 'CLR', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lisible', fields: { responsable: 'Bernard' } });
  const sorties = join(env.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  return { app, sorties };
}

type Doc = Record<string, unknown> & { events: { action: string }[]; exportedAt: string; tables: { name: string }[] };

/**
 * Document comparable : sans date d'export ni lignes de journal des exports (l'export précédent en ajoute une), ni la chaîne
 * d'empreintes du Journal (D-397), qui a un maillon de plus pour cette ligne.
 */
const comparable = (doc: Doc) => {
  const { exportedAt: _e, ...rest } = doc;
  return { ...rest, events: doc.events.filter((e) => e.action !== 'data.exported'), tables: doc.tables.filter((t) => t.name !== 'event_chain') };
};

describe('export au choix (SAV-1, REV-DE-2)', () => {
  it('ni mot de passe ni « en clair », ou les deux : refus, rien écrit', async () => {
    const { app, sorties } = await populate();
    const dest = join(sorties, 'export.json');
    await expect(app.call('backup.exportData', { destination: dest })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('backup.exportData', { destination: dest, password: PW, plain: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    // `plain: false` n'est pas un choix : refusé comme une absence.
    await expect(app.call('backup.exportData', { destination: dest, plain: false } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(sorties)).toEqual([]);
    const events = await app.call('backup.auditQuery', {});
    expect(events.events.some((e) => e.action === 'data.exported')).toBe(false);
  });

  it('en clair : même document que l’export chiffré, sans enveloppe, journal « encrypted: false »', async () => {
    const { app, sorties } = await populate();
    // Document de plusieurs blocs d'écriture (seuil de vidage : 256 Kio) : l'égalité porte sur le flux entier.
    const db = app.requireSession().db;
    db.exec('CREATE TABLE clair_remplissage (id TEXT, payload TEXT)');
    db.transaction(() => {
      for (let i = 0; i < 200; i++) db.run('INSERT INTO clair_remplissage (id, payload) VALUES (?, ?)', `r-${i}`, `${i}-${'z'.repeat(4096)}`);
    });
    const chiffre = join(sorties, 'export.posexport');
    const clair = join(sorties, 'export.json');
    const r1 = await app.call('backup.exportData', { destination: chiffre, password: PW });
    const r2 = await app.call('backup.exportData', { destination: clair, plain: true });
    expect(r1.encrypted).toBe(true);
    expect(r2).toMatchObject({ path: clair, encrypted: false, replaced: false, anonymized: false });
    expect(r2.size).toBe(statSync(clair).size);
    expect(r2.size).toBeGreaterThan(3 * 256 * 1024);

    const raw = readFileSync(clair, 'utf8');
    expect(raw.startsWith('{')).toBe(true);
    expect(peekPosencHeader(clair)).toBeNull();
    const plainDoc = JSON.parse(raw) as Doc;
    const encDoc = JSON.parse((await decryptPayload(chiffre, { password: PW })).plain.toString('utf8')) as Doc;
    expect(plainDoc.format).toBe('project-os/export');
    expect(raw).toContain('Action lisible');
    expect(comparable(plainDoc)).toEqual(comparable(encDoc));
    if (process.platform !== 'win32') expect(statSync(clair).mode & 0o777).toBe(0o600);

    const exported = (await app.call('backup.auditQuery', {})).events.filter((e) => e.action === 'data.exported');
    expect(exported.map((e) => (e.data as { encrypted?: unknown }).encrypted).sort()).toEqual([false, true]);
    // Le Journal, lisible par tout compte qui lit l'espace, ne dit pas où se trouve l'export en clair.
    const plainEvent = exported.find((e) => (e.data as { encrypted?: unknown }).encrypted === false)!;
    expect(plainEvent.data).toMatchObject({ fileName: 'export.json' });
    expect(JSON.stringify(plainEvent.data)).not.toContain(sorties);
  });

  it('un export en clair ne porte jamais l’extension d’un fichier chiffré', async () => {
    const { app, sorties } = await populate();
    for (const name of ['export.posexport', 'EXPORT.PosExport', 'export.posbackup']) {
      await expect(app.call('backup.exportData', { destination: join(sorties, name), plain: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(readdirSync(sorties)).toEqual([]);
    // L'export chiffré garde le choix du nom (compatibilité des appelants existants en « .json »).
    await expect(app.call('backup.exportData', { destination: join(sorties, 'chiffre.json'), password: PW })).resolves.toMatchObject({ encrypted: true });
  });

  it('remplacement seulement confirmé ; jamais dans l’espace ; dossier absent refusé', async () => {
    const { app, sorties } = await populate();
    const dest = join(sorties, 'export.json');
    await app.call('backup.exportData', { destination: dest, plain: true });
    await expect(app.call('backup.exportData', { destination: dest, plain: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    const again = await app.call('backup.exportData', { destination: dest, plain: true, overwrite: true });
    expect(again.replaced).toBe(true);
    const wsDir = app.requireSession().info.directory;
    await expect(app.call('backup.exportData', { destination: join(wsDir, 'dedans.json'), plain: true, overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('backup.exportData', { destination: join(sorties, 'absent', 'x.json'), plain: true })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(readdirSync(sorties).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });

  it('annulation pendant l’écriture en clair : ni fichier partiel ni temporaire', async () => {
    const { app, sorties } = await populate();
    const db = app.requireSession().db;
    db.exec('CREATE TABLE clair_bench (id TEXT, payload TEXT)');
    const filler = 'y'.repeat(4096);
    db.transaction(() => {
      for (let i = 0; i < 3000; i++) db.run('INSERT INTO clair_bench (id, payload) VALUES (?, ?)', `l-${i}`, filler);
    });
    const dest = join(sorties, 'annule.json');
    const running = app.call('backup.exportData', { destination: dest, plain: true });
    let tries = 0;
    while (!(await app.call('backup.progress')) && tries++ < 200) await new Promise((r) => setImmediate(r));
    expect(await app.call('backup.cancel')).toEqual({ cancelled: true });
    await expect(running).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(existsSync(dest)).toBe(false);
    expect(readdirSync(sorties)).toEqual([]);
  });
});
