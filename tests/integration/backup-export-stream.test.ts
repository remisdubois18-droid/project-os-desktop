/**
 * CH-100 — exports JSON/CSV **en flux borné** (comme les `.posbackup`) au lieu de la matérialisation
 * mémoire : le document `project-os/export` et le CSV du journal sont écrits élément par élément dans
 * l'enveloppe POSENC du temporaire, jamais en un seul tampon.
 *
 * Preuves attendues :
 * - le flux produit est **octet-pour-octet** la forme canonique `JSON.stringify(doc, null, 2)` /
 *   `toCsv` de l'écriture en mémoire (compatibilité des lecteurs : `decryptPayload`, `csv()`) ;
 * - un jeu large s'exporte **sans pic mémoire** de l'ordre du document (mesure honnête) ;
 * - une écriture interrompue ne laisse ni fichier partiel ni temporaire (comportement des archives) ;
 * - le chiffrement reste obligatoire (enveloppe POSENC, jamais de clair sur disque).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptPayload, peekPosencHeader } from '../../src/backend/modules/backup/crypto';
import { AuditService } from '../../src/backend/modules/backup/audit';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Mot de passe des exports chiffrés du test (SEC-01). */
const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

let env: TestEnv;
afterEach(() => env?.cleanup());

async function populate() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Espace flux' });
  const p1 = await app.call('projects.create', { name: 'Projet flux', code: 'FLX', methodKey: 'builtin.simple' });
  const a1 = await app.call('items.create', { projectId: p1.id, typeKey: 'action', title: 'Action une' });
  const d1 = await app.call('items.create', { projectId: p1.id, typeKey: 'decision', title: 'Décision une' });
  await app.call('links.create', { projectId: p1.id, fromId: a1.id, toId: d1.id, kind: 'relates' });
  await app.call('proposals.create', { projectId: p1.id, sourceKind: 'meeting', sourceExcerpt: 'Extrait', targetTypeKey: 'action', payload: { title: 'Proposition' } });
  mkdirSync(join(env.root, 'sorties'), { recursive: true });
  return { app, dir, p1, sorties: join(env.root, 'sorties') };
}

/** Table de test hors sections structurées : `n` lignes de ~4 Kio chacune, en une transaction. */
function benchTable(app: ReturnType<TestEnv['makeApp']>, n: number): void {
  const db = app.requireSession().db;
  db.exec('CREATE TABLE stream_bench (id TEXT, payload TEXT)');
  const filler = 'x'.repeat(4096);
  db.transaction(() => {
    for (let i = 0; i < n; i++) db.run('INSERT INTO stream_bench (id, payload) VALUES (?, ?)', `ligne-${i}`, `${i}-${filler}`);
  });
}

/**
 * Pic de `heapUsed` **vivant** observé pendant `running` : `gc` (exposé par `--expose-gc`, voir
 * `vitest.config.mts`) est appelé avant chaque mesure — le pic retenu est l'ensemble réellement
 * alloué, pas le déchet que V8 n'a pas encore recyclé (ce qui rend la borne honnête et stable sous
 * charge, quand la suite tourne en parallèle). `gc` absent : sondage brut, moins précis.
 */
async function peakHeapDuring<T>(start: () => Promise<T>): Promise<{ result: T; delta: number }> {
  const gc = (globalThis as { gc?: () => void }).gc;
  gc?.();
  const baseline = process.memoryUsage().heapUsed;
  let peak = baseline;
  let done = false;
  const guarded = start().finally(() => {
    done = true;
  });
  let lastGc = 0;
  while (!done) {
    // Collecte bornée à ~30 ms : un GC majeur par sondage ralentirait l'export mesuré.
    if (!gc || Date.now() - lastGc > 30) {
      gc?.();
      lastGc = Date.now();
      const h = process.memoryUsage().heapUsed;
      if (h > peak) peak = h;
    }
    await new Promise((r) => setImmediate(r));
  }
  return { result: await guarded, delta: peak - baseline };
}

describe('export JSON en flux (CH-100)', () => {
  it('produit octet-pour-octet la forme canonique du document (ordre, indentation, sections)', async () => {
    const { app, p1, sorties } = await populate();
    // Événement de lien avec extrémité `link_ends` (lot L5) : verrouille le miroir `withEnd` du flux.
    const db = app.requireSession().db;
    const from = db.get<{ id: string; ref: string }>(`SELECT id, ref FROM items WHERE project_id = ? AND type_key = 'action'`, p1.id)!;
    db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-flux', ?, ?, 'objet-lointain', 'depends_on', '2026-10-09T00:00:00Z', 'Point')`, p1.id, from.id);
    db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES ('l-flux', 'objet-lointain', ?, 'B-7', 'Objet distant', 'En cours', 'active', 0, '2026-10-09T12:00:00Z')`,
      p1.id,
    );
    db.run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, data)
       VALUES ('ev-flux-link', '2026-10-09T12:00:00Z', NULL, 'Point', ?, 'link', 'l-flux', 'created', ?)`,
      p1.id,
      JSON.stringify({ fromId: from.id, toId: 'objet-lointain', kind: 'depends_on' }),
    );

    const dest = join(sorties, 'export.json');
    // Lu AVANT l'export : l'événement `data.exported` est inscrit après l'écriture du fichier.
    const history = await app.call('history.list', { limit: 1000 });
    const res = await app.call('backup.exportData', { destination: dest, password: PW });
    expect(res.encrypted).toBe(true);
    // Aucun temporaire ne subsiste.
    expect(readdirSync(sorties).filter((n) => n.includes('project-os-tmp'))).toEqual([]);

    const raw = await decryptedText(dest);
    // Forme canonique : la re-sérialisation du contenu analysé reproduit les octets du fichier —
    // preuve que le flux est exactement `JSON.stringify(doc, null, 2)` (mêmes clés, ordre, indentation).
    expect(JSON.stringify(JSON.parse(raw), null, 2)).toBe(raw);
    expect(raw.startsWith('{\n  "format": "project-os/export"')).toBe(true);
    expect(raw.endsWith('\n}')).toBe(true);

    const doc = JSON.parse(raw);
    // Ordre des clés racine, identique au document historique.
    expect(Object.keys(doc)).toEqual([
      'format', 'formatVersion', 'exportedAt', 'exportedBy', 'appVersion', 'documentation',
      'workspace', 'methods', 'projects', 'items', 'links', 'proposals', 'events', 'files', 'tables',
    ]);
    // Chaque événement du flux est identique à `history.list` (ordre `seq` croissant), extrémités comprises.
    expect(doc.events.map((e: { seq: number }) => e.seq)).toEqual(history.map((e) => e.seq).reverse());
    for (let i = 0; i < doc.events.length; i++) {
      expect(JSON.stringify(doc.events[i])).toBe(JSON.stringify(history[history.length - 1 - i]));
    }
    // L'extrémité `link_ends` est jointe comme par `history.list`.
    const linkEvent = doc.events.find((e: { id: string }) => e.id === 'ev-flux-link')!;
    expect(linkEvent.data.toEnd).toMatchObject({ itemId: 'objet-lointain', ref: 'B-7' });
    // Tables ligne à ligne, triées, hors sections structurées.
    const names = (doc.tables as { name: string }[]).map((t) => t.name);
    expect(names).toEqual([...names].sort());
    for (const structured of ['method_versions', 'projects', 'items', 'links', 'proposals', 'events']) expect(names).not.toContain(structured);
    // 2 liens : celui créé par l'API + `l-flux` inséré manuellement.
    expect(res.counts).toMatchObject({ projects: 1, items: 2, links: 2, proposals: 1, events: history.length });
    expect(doc.anonymized).toBeUndefined();
  });

  it('export anonymisé : même forme canonique, `anonymized` en dernière clé racine', async () => {
    const { app, sorties } = await populate();
    const dest = join(sorties, 'export-anonyme.json');
    const res = await app.call('backup.exportData', { destination: dest, password: PW, privacy: { anonymizeOthers: true } });
    expect(res.anonymized).toBe(true);
    const raw = await decryptedText(dest);
    expect(JSON.stringify(JSON.parse(raw), null, 2)).toBe(raw);
    const doc = JSON.parse(raw);
    expect(doc.anonymized).toBe(true);
    expect(Object.keys(doc).at(-1)).toBe('anonymized');
    expect(Object.keys(doc.documentation).at(-1)).toBe('anonymization');
  });

  it('export d’un jeu large : le document n’est jamais matérialisé (pic mémoire < taille du fichier)', async () => {
    const { app, sorties } = await populate();
    // ~33 Mio de lignes dans une table ligne à ligne : l'ancien chemin aurait matérialisé
    // objets + chaîne JSON + tampon chiffré (≥ 2-3× le document, ~100 Mio) ; le flux borne à une
    // page — le pic vivant mesuré reste < taille du fichier.
    benchTable(app, 8000);
    const dest = join(sorties, 'export-large.json');
    const { delta } = await peakHeapDuring(() => app.call('backup.exportData', { destination: dest, password: PW }));
    const size = statSync(dest).size;
    console.info(`[CH-100] export ${size} octets, pic heap +${(delta / 1024 / 1024).toFixed(1)} Mio`);
    expect(size).toBeGreaterThan(30 * 1024 * 1024);
    expect(delta).toBeLessThan(size);
    // Le contenu reste intègre et complet.
    const doc = JSON.parse(await decryptedText(dest));
    const bench = (doc.tables as { name: string; rows: unknown[] }[]).find((t) => t.name === 'stream_bench')!;
    expect(bench.rows).toHaveLength(8000);
  });

  it('interruption : annulation → erreur CANCELLED, aucun fichier partiel ni temporaire', async () => {
    const { app, sorties } = await populate();
    benchTable(app, 3000);
    const dest = join(sorties, 'export-annule.json');
    const running = app.call('backup.exportData', { destination: dest, password: PW });
    // Attend que l'opération soit réellement en cours, puis annule.
    let tries = 0;
    while (!(await app.call('backup.progress')) && tries++ < 200) await new Promise((r) => setImmediate(r));
    expect(await app.call('backup.cancel')).toEqual({ cancelled: true });
    await expect(running).rejects.toMatchObject({ code: 'CANCELLED', details: { cancelled: true } });
    // Comportement des archives : rien de partiel à destination, aucun temporaire conservé.
    expect(existsSync(dest)).toBe(false);
    expect(readdirSync(sorties).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
    // L'export suivant fonctionne normalement.
    await expect(app.call('backup.exportData', { destination: dest, password: PW })).resolves.toMatchObject({ path: dest, encrypted: true });
    expect(JSON.parse(await decryptedText(dest))).toMatchObject({ format: 'project-os/export' });
  });

  it('chiffrement toujours actif : enveloppe POSENC `export`, rien en clair sur disque', async () => {
    const { app, sorties } = await populate();
    const dest = join(sorties, 'export-chiffre.json');
    await app.call('backup.exportData', { destination: dest, password: PW });
    // L'enveloppe POSENC est lisible (ligne d'en-tête), mais le document n'est JAMAIS en clair.
    expect(peekPosencHeader(dest)).toMatchObject({ kind: 'export' });
    const onDisk = readFileSync(dest, 'utf8');
    expect(onDisk).not.toContain('project-os/export');
    expect(onDisk).not.toContain('"exportedAt"');
    expect(onDisk).not.toContain('Action une');
    await expect(decryptPayload(dest)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(decryptPayload(dest, { password: 'mauvais mot de passe' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('export CSV du journal en flux (CH-100)', () => {
  it('flux identique à la production en mémoire : BOM, en-tête, lignes, échappement inchangés', async () => {
    const { app, sorties } = await populate();
    const dest = join(sorties, 'journal.csv');
    const res = await app.call('backup.auditExportCsv', { destination: dest, password: PW });
    expect(res.encrypted).toBe(true);
    // Oracle : la méthode `csv()` conservée produit le document historique — le flux doit égaler ses octets.
    const expected = new AuditService(app.requireSession()).csv({}).content;
    const text = await decryptedText(dest);
    expect(text).toBe(expected);
    expect(res.rows).toBe(expected.trim().split('\r\n').length - 1);
    // POSENC `audit-csv` ; rien en clair ; aucun temporaire.
    expect(readFileSync(dest, 'utf8')).not.toContain('N°;Date');
    expect(peekPosencHeader(dest)).toMatchObject({ kind: 'audit-csv' });
    expect(readdirSync(sorties).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });

  it('CSV sur un grand journal : contenu complet et identique, mémoire bornée à un lot', async () => {
    const { app, p1, sorties } = await populate();
    const db = app.requireSession().db;
    db.transaction(() => {
      for (let i = 0; i < 1500; i++) {
        db.run(
          `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, data)
           VALUES (?, '2026-10-09T12:00:00Z', NULL, 'Point', ?, 'item', ?, 'created', ?)`,
          `ev-bulk-${i}`,
          p1.id,
          `objet-${i}`,
          JSON.stringify({ title: `Titre «${i}» ; séparateur\net saut` }),
        );
      }
    });
    const dest = join(sorties, 'journal-large.csv');
    const res = await app.call('backup.auditExportCsv', { destination: dest, password: PW });
    const expected = new AuditService(app.requireSession()).csv({}).content;
    const text = await decryptedText(dest);
    expect(text).toBe(expected);
    expect(res.rows).toBe(expected.trim().split('\r\n').length - 1);
    expect(text.length).toBeGreaterThan(100 * 1024);
  });

  /** Lignes du Journal posées directement, chacune à son projet. */
  function bulkEvents(app: ReturnType<TestEnv['makeApp']>, n: number, projectId: string): void {
    const db = app.requireSession().db;
    db.transaction(() => {
      for (let i = 0; i < n; i++)
        db.run(
          `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, data) VALUES (?, '2026-10-09T12:00:00Z', NULL, ?, ?, 'item', ?, 'created', '{}')`,
          `ev-lot-${i}`,
          i % 3 ? 'Point' : 'Autre',
          i % 2 ? projectId : null,
          `objet-${i}`,
        );
    });
  }

  it('D-895 : filtré ou non, chaque ligne une seule fois et dans l’ordre, au-delà d’un lot', async () => {
    const { app, p1, sorties } = await populate();
    bulkEvents(app, 1700, p1.id);
    const db = app.requireSession().db;
    const seqs = (where: string, ...params: unknown[]) => db.all<{ seq: number }>(`SELECT seq FROM events ${where} ORDER BY seq DESC`, ...params).map((r) => String(r.seq));
    const exported = async (name: string, filters: object) => {
      const dest = join(sorties, name);
      const { rows } = await app.call('backup.auditExportCsv', { ...filters, destination: dest, password: PW });
      const lines = (await decryptedText(dest)).trim().split('\r\n').slice(1);
      expect(rows).toBe(lines.length);
      return lines.map((l) => l.split(';')[0]!.replace(/"/g, ''));
    };
    expect(await exported('tout.csv', {})).toEqual(seqs(''));
    expect(await exported('projet.csv', { projectId: p1.id })).toEqual(seqs('WHERE project_id = ?', p1.id));
    expect(await exported('sans-projet.csv', { projectId: null })).toEqual(seqs('WHERE project_id IS NULL'));
  });

  it('D-895 : l’application répond pendant l’export, et l’annulation ne laisse rien', async () => {
    const { app, p1, sorties } = await populate();
    bulkEvents(app, 4000, p1.id);
    const dest = join(sorties, 'journal-annule.csv');
    let done = false;
    const running = app.call('backup.auditExportCsv', { destination: dest, password: PW }).finally(() => (done = true));
    running.catch(() => undefined);
    let tries = 0;
    while (!(await app.call('backup.progress')) && tries++ < 200) await new Promise((r) => setImmediate(r));
    expect(done).toBe(false);
    expect(await app.call('backup.cancel')).toEqual({ cancelled: true });
    await expect(running).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(existsSync(dest)).toBe(false);
    expect(readdirSync(sorties).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });

  it('D-895 : une opération en plusieurs étapes passe pendant l’export, et l’annulation arrive encore', async () => {
    const { app, p1, sorties } = await populate();
    bulkEvents(app, 20_000, p1.id);
    let done = false;
    const running = app.call('backup.auditExportCsv', { destination: join(sorties, 'journal-lot.csv'), password: PW }).finally(() => (done = true));
    running.catch(() => undefined);
    const { id } = await app.call('batch.begin');
    expect(done).toBe(false);
    await app.call('batch.commit', { id });
    expect(await app.call('backup.cancel')).toEqual({ cancelled: true });
    await expect(running).rejects.toMatchObject({ code: 'CANCELLED' });
  });

  it('D-895 : une ligne écrite pendant l’export n’y entre pas ; espace fermé, l’erreur le dit et rien n’est gardé', async () => {
    const { app, p1, sorties } = await populate();
    bulkEvents(app, 4000, p1.id);
    const before = Number(app.requireSession().db.get<{ n: number }>('SELECT count(*) AS n FROM events')!.n);
    const running = app.call('backup.auditExportCsv', { destination: join(sorties, 'journal-ecriture.csv'), password: PW });
    let tries = 0;
    while (!(await app.call('backup.progress')) && tries++ < 200) await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    await app.call('items.create', { projectId: p1.id, typeKey: 'action', title: 'Pendant l’export' });
    expect((await running).rows).toBe(before);

    const dest = join(sorties, 'journal-ferme.csv');
    const closed = app.call('backup.auditExportCsv', { destination: dest, password: PW });
    closed.catch(() => undefined);
    tries = 0;
    while (!(await app.call('backup.progress')) && tries++ < 200) await new Promise((r) => setImmediate(r));
    await app.call('workspace.close');
    await expect(closed).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    expect(existsSync(dest)).toBe(false);
  });
});
