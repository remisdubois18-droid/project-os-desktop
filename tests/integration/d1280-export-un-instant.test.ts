/**
 * D-1280 : l'export de toutes les données se lit sur une copie figée. Un geste fait pendant qu'il lit n'y est pas à moitié : ni lien ni
 * commentaire sans son élément, ni ligne sautée, ni inventaire de fichiers d'un autre moment.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as snapshot from '../../src/backend/modules/backup/snapshot';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

interface Doc {
  items: { id: string; title: string }[];
  links: { fromId: string; toId: string }[];
  events: { action: string }[];
  files: { path: string; size: number; sha256: string }[];
  tables: { name: string; columns: string[]; rows: Record<string, unknown>[] }[];
}

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const leftovers = () => readdirSync(tmpdir()).filter((n) => n.startsWith('project-os-sauvegarde-')).sort();

async function open() {
  env = testEnv();
  const app = env.makeApp();
  const ws = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: ws, name: 'Espace' });
  const project = await app.call('projects.create', { name: 'Projet', code: 'PRJ', methodKey: 'builtin.simple' });
  const out = join(env.root, 'sorties');
  mkdirSync(out);
  const read = (name: string) => JSON.parse(readFileSync(join(out, name), 'utf8')) as Doc;
  return { app, ws, project, out, read };
}

/** `during(n)` se joue une fois la n-ième copie figée prise, avant que l'export ne la lise. */
function whileReading(during: (n: number) => unknown): void {
  const taken = snapshot.frozenCopy;
  let n = 0;
  vi.spyOn(snapshot, 'frozenCopy').mockImplementation(async (...args: Parameters<typeof taken>) => {
    const copy = await taken(...args);
    await during(++n);
    return copy as never;
  });
}

describe('export de toutes les données pris à un seul instant (D-1280)', () => {
  it.each([{}, { privacy: { anonymizeOthers: true } }])('une suppression définitive et des ajouts pendant la lecture ne laissent rien à moitié %j', async (more) => {
    const { app, project, out, read } = await open();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) ids.push((await app.call('items.create', { projectId: project.id, typeKey: 'action', title: `Action ${i}` })).id);
    // Plus d'une page de lecture (500 lignes), rangées élément par élément.
    for (const itemId of ids) for (let i = 0; i < 180; i++) await app.call('comment.add', { itemId, text: `Note ${i}` });
    const first = await app.call('items.get', { id: ids[0]! });
    await app.call('items.delete', { id: ids[0]!, rev: first.rev });
    whileReading(async () => {
      await app.call('trash.purge', { projectId: project.id, targets: [{ kind: 'item', id: ids[0]! }] });
      const added = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Ajoutée pendant' });
      await app.call('links.create', { projectId: project.id, kind: 'relates_to', fromId: added.id, toId: ids[1]! });
      await app.call('comment.add', { itemId: added.id, text: 'Pendant' });
    });
    await app.call('backup.exportData', { destination: join(out, 'e.json'), plain: true, ...more } as never);
    const doc = read('e.json');
    expect(doc.items.map((i) => i.id).sort()).toEqual([...ids].sort());
    expect(doc.links).toEqual([]);
    const comments = doc.tables.find((t) => t.name === 'card_comments')!;
    expect(comments.columns).not.toContain('project-os:rowid');
    for (const id of ids) expect(comments.rows.filter((r) => r['item_id'] === id)).toHaveLength(180);
    expect(comments.rows).toHaveLength(720);
    // L'export suivant, lui, voit les gestes.
    vi.restoreAllMocks();
    await app.call('backup.exportData', { destination: join(out, 'f.json'), plain: true, ...more } as never);
    const next = read('f.json');
    expect(next.links).toHaveLength(1);
    expect(next.tables.find((t) => t.name === 'card_comments')!.rows).toHaveLength(541);
  }, 60_000);

  it('un fichier enregistré ou effacé pendant l’inventaire : l’export reprend, et dit le fichier d’après', async () => {
    const { app, ws, out, read } = await open();
    const at = (name: string) => join(ws, 'files', 'documents', name);
    mkdirSync(join(ws, 'files', 'documents'), { recursive: true });
    for (const name of ['garde.txt', 'grandit.txt', 'raccourcit.txt', 'part.txt']) writeFileSync(at(name), 'contenu de départ');
    const before = leftovers();
    whileReading((n) => {
      if (n > 1) return;
      writeFileSync(at('grandit.txt'), 'contenu de départ, puis une suite');
      writeFileSync(at('raccourcit.txt'), 'court');
      rmSync(at('part.txt'));
    });
    await app.call('backup.exportData', { destination: join(out, 'e.json'), plain: true });
    const files = Object.fromEntries(read('e.json').files.map((f) => [f.path, [f.size, f.sha256]]));
    const line = (text: string) => [Buffer.byteLength(text), sha(text)];
    expect(files['files/documents/garde.txt']).toEqual(line('contenu de départ'));
    expect(files['files/documents/grandit.txt']).toEqual(line('contenu de départ, puis une suite'));
    expect(files['files/documents/raccourcit.txt']).toEqual(line('court'));
    expect(files['files/documents/part.txt']).toBeUndefined();
    expect(snapshot.frozenCopy).toHaveBeenCalledTimes(2);
    expect(leftovers()).toEqual(before);
  });

  it('espace fermé pendant la lecture : export arrêté, rien d’écrit ni de laissé', async () => {
    const { app, project, out } = await open();
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action' });
    const before = leftovers();
    whileReading(() => app.call('workspace.close'));
    await expect(app.call('backup.exportData', { destination: join(out, 'e.json'), plain: true })).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(readdirSync(out)).toEqual([]);
    expect(leftovers()).toEqual(before);
  });

  it('plus de place sur le poste pour la copie : c’est le poste qui est nommé', async () => {
    const { app, out } = await open();
    const before = leftovers();
    vi.spyOn(snapshot, 'frozenCopy').mockRejectedValue(Object.assign(new Error('database or disk is full'), { code: 'SQLITE_FULL' }));
    await expect(app.call('backup.exportData', { destination: join(out, 'e.json'), plain: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Il manque de la place sur ce poste pour préparer l’export. Rien n’a été écrit. Libérez de la place, puis réessayez.',
    });
    expect(readdirSync(out)).toEqual([]);
    expect(leftovers()).toEqual(before);
  });

  it('un fichier qui change sans cesse : refus qui le nomme, rien d’écrit ni de laissé', async () => {
    const { app, ws, out } = await open();
    mkdirSync(join(ws, 'files', 'documents'), { recursive: true });
    const file = join(ws, 'files', 'documents', 'journal.txt');
    writeFileSync(file, 'début');
    const before = leftovers();
    whileReading((n) => writeFileSync(file, `${'x'.repeat(n * 10)} et encore`));
    await expect(app.call('backup.exportData', { destination: join(out, 'e.json'), plain: true })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Le fichier « journal.txt » a changé pendant l’export. Rien n’a été écrit. Fermez-le s’il est ouvert, puis recommencez.',
    });
    expect(existsSync(join(out, 'e.json'))).toBe(false);
    expect(readdirSync(out)).toEqual([]);
    expect(leftovers()).toEqual(before);
  });
});
