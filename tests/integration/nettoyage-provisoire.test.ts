/**
 * Dossier provisoire tenu par un autre programme (antivirus, indexation) au moment où l'application le retire. Sous Windows, le retrait est
 * alors refusé quelques instants. Ce qui a réussi reste réussi, et la vraie cause d'un échec reste dite. Le refus est imité ici, à la
 * frontière du système de fichiers ; le nettoyage au lancement suivant est éprouvé ailleurs (`cleanStalePrivateDirs`).
 */
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** `folder` : dossiers tenus ; `refusals` : retraits encore refusés. */
const held = vi.hoisted(() => ({ folder: null as RegExp | null, refusals: 0 }));
const refuse = vi.hoisted(() => (path: unknown): void => {
  if (held.folder?.test(String(path)) && held.refusals > 0) {
    held.refusals--;
    throw Object.assign(new Error(`EBUSY: resource busy or locked, unlink '${String(path)}'`), { code: 'EBUSY', syscall: 'unlink' });
  }
});
vi.mock('node:fs', async (original) => {
  const real = await original<typeof import('node:fs')>();
  const gate = <A extends unknown[]>(f: (...a: A) => void) => (...a: A): void => {
    refuse(a[0]);
    f(...a);
  };
  const over = { rmSync: gate(real.rmSync), unlinkSync: gate(real.unlinkSync), rmdirSync: gate(real.rmdirSync as (p: string) => void) };
  return { ...real, ...over, default: { ...real, ...over } };
});
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  const rm: typeof real.rm = async (path, options) => {
    refuse(path);
    return real.rm(path, options);
  };
  return { ...real, rm, default: { ...real, rm } };
});

import { MailInbox } from '../../src/backend/modules/connectors/mail/inbox';
import { minutesPiece } from '../../src/backend/modules/connectors/minutes-piece';
import { writeExchange } from '../../src/backend/modules/connectors/files';
import { sha256 } from '../../src/backend/util/hash';
import { removeTreeSync } from '../../src/backend/util/files';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { testEnv } from '../helpers/backend';

const hold = (folder: RegExp, refusals = Infinity): void => void Object.assign(held, { folder, refusals });
const left = (prefix: string): string[] => readdirSync(tmpdir()).filter((n) => n.startsWith(`${prefix}p${process.pid}-`));
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-test-nettoyage-'));
});
afterEach(() => {
  Object.assign(held, { folder: null, refusals: 0 });
  for (const prefix of ['pos-mail-piece-', 'pos-m365-cr-', 'pos-natif-']) for (const n of left(prefix)) removeTreeSync(join(tmpdir(), n));
  removeTreeSync(root);
});

/** Boîte du projet réduite à une pièce reçue ; l'import rend un document. */
function inbox(): { box: MailInbox; rows: unknown[][] } {
  const rows: unknown[][] = [];
  const session = {
    db: { all: () => [], run: (_sql: string, ...values: unknown[]) => void rows.push(values) },
    projects: { get: () => ({ id: 'p1' }), assertWritable: () => undefined },
    tx: (f: () => void) => f(),
    now: () => '2026-12-24T10:00:00.000Z',
    actor: { name: 'Camille Test' },
  };
  const mail = { projectOf: () => 'p1', reading: async () => ({ part: { part: '2', fileName: 'devis.pdf' }, content: Buffer.from('octets') }), note: () => undefined };
  return { box: new MailInbox(session as never, mail as never, { importDocument: async () => ({ item: { id: 'd1', ref: 'DOC-1' } }) as never }), rows };
}
const PIECE = { id: 'c1', key: 'm1', part: '2', typeKey: 'document', title: 'Devis' };

describe('pièce d’un message reçue, dossier provisoire tenu', () => {
  it('tenu un instant : le document est rendu, et le dossier retiré', async () => {
    hold(/pos-mail-piece-/, 2);
    const { box, rows } = inbox();
    await expect(box.importFile(PIECE)).resolves.toEqual({ documentId: 'd1', ref: 'DOC-1' });
    expect(rows).toHaveLength(1);
    expect(held.refusals).toBe(0);
    expect(left('pos-mail-piece-')).toEqual([]);
  });

  it('tenu tout le temps : la réussite n’est jamais dite comme un échec', async () => {
    hold(/pos-mail-piece-/);
    await expect(inbox().box.importFile(PIECE)).resolves.toEqual({ documentId: 'd1', ref: 'DOC-1' });
  });
});

describe('autres dossiers provisoires tenus', () => {
  it('compte rendu à joindre : la pièce est rendue', async () => {
    hold(/pos-m365-cr-/);
    const piece = await minutesPiece(
      {
        meeting: async () => ({ minutesVersions: [{ version: 1 }] }) as never,
        exportMinutes: async (p) => {
          writeFileSync(p.targetPath, 'compte rendu');
          return { fileName: 'CR.html', written: { path: p.targetPath } } as never;
        },
      },
      'm1',
      { version: 1, format: 'html' },
    );
    expect(piece.content.toString('utf8')).toBe('compte rendu');
  });

  it('page créée dans Project OS : le document est créé', async () => {
    const env = testEnv();
    try {
      const app = env.makeApp();
      await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
      const projectId = (await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' })).id;
      const typeKey = typesWithTrait((await app.call('projects.get', { id: projectId })).method.definition, 'document')[0]!.key;
      hold(/pos-natif-/);
      await expect(app.call('documents.createPage', { projectId, typeKey, title: 'Note' })).resolves.toMatchObject({ item: { title: 'Note' } });
      expect(left('pos-natif-')).not.toEqual([]);
    } finally {
      env.cleanup();
    }
  });

  it('les fichiers concernés n’emploient plus de retrait nu', () => {
    const connectors = readdirSync('src/backend/modules/connectors', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => join('src/backend/modules/connectors', f));
    const documents = ['index.ts', 'service-native.ts', 'service-rendering.ts'].map((f) => join('src/backend/modules/documents', f));
    expect([...connectors, ...documents].filter((f) => /\brmSync\(/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});

describe('copie de la version précédente d’un fichier d’échange, tenue', () => {
  const paths = () => {
    const file = join(root, 'actions.csv');
    writeFileSync(file, 'avant');
    return { file, copy: join(root, 'copies', 'sync-1', 'avant-actions.csv') };
  };

  it('fichier remis en place : c’est dit, même si la copie reste', () => {
    const { file, copy } = paths();
    const w = writeExchange(file, 'après', sha256(Buffer.from('avant')), copy);
    hold(/sync-1/);
    expect(w.restore()).toBeNull();
    expect(readFileSync(file, 'utf8')).toBe('avant');
    expect(existsSync(copy)).toBe(true);
  });

  it('écriture refusée : la cause reste celle du fichier, pas celle de la copie', () => {
    const { file, copy } = paths();
    chmodSync(file, 0o444);
    hold(/sync-1/);
    expect(() => writeExchange(file, 'après', sha256(Buffer.from('avant')), copy)).toThrow('Le fichier « actions.csv » ne peut pas être écrit : il est verrouillé ou protégé en écriture');
    expect(readFileSync(file, 'utf8')).toBe('avant');
  });
});
