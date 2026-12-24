/**
 * Dossier provisoire tenu par un autre programme (antivirus, indexation) au moment où l'application le retire. Sous Windows, le retrait est
 * alors refusé quelques instants. Ce qui a réussi reste réussi, et la vraie cause d'un échec reste dite. Le refus est imité ici, à la
 * frontière du système de fichiers ; le nettoyage au lancement suivant est éprouvé ailleurs (`cleanStalePrivateDirs`).
 */
import { chmodSync, copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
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
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { sha256 } from '../../src/backend/util/hash';
import { removeTreeSync } from '../../src/backend/util/files';
import type { ApiParsedParams } from '../../src/core/contracts/api';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { buildCodeExtension, buildExtension, EXT_ID, EXT_METHOD_KEY, neutralDocx } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { testEnv, type TestEnv } from '../helpers/backend';
import { EXTENSION_ILLISIBLE } from '../helpers/w4-6-textes';

const hold = (folder: RegExp, refusals = Infinity): void => void Object.assign(held, { folder, refusals });
const left = (prefix: string): string[] => readdirSync(tmpdir()).filter((n) => n.startsWith(`${prefix}p${process.pid}-`));
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-test-nettoyage-'));
});
afterEach(() => {
  Object.assign(held, { folder: null, refusals: 0 });
  const pos = ['pos-mail-piece-', 'pos-m365-cr-', 'pos-natif-', 'pos-cr-', 'pos-extension-', 'pos-extension-run-', 'pos-extension-new-'];
  const projectOs = ['project-os-converti-', 'project-os-piece-', 'project-os-publication-', 'project-os-export-dessin-'];
  for (const prefix of [...pos, ...projectOs]) for (const n of left(prefix)) removeTreeSync(join(tmpdir(), n));
  removeTreeSync(root);
});

type Import = (p: ApiParsedParams<'documents.importFile'>) => Promise<DocumentDetail>;
/** Boîte du projet réduite à une pièce reçue ; l'import rend un document. */
function inbox(
  importDocument: Import = async () => ({ item: { id: 'd1', ref: 'DOC-1' } }) as never,
  piece = { fileName: 'devis.pdf', content: Buffer.from('octets') },
  projectId = 'p1',
): { box: MailInbox; rows: unknown[][] } {
  const rows: unknown[][] = [];
  const session = {
    db: { all: () => [], run: (_sql: string, ...values: unknown[]) => void rows.push(values) },
    projects: { get: () => ({ id: projectId }), assertWritable: () => undefined },
    tx: (f: () => void) => f(),
    now: () => '2026-12-24T10:00:00.000Z',
    actor: { name: 'Camille Test' },
  };
  const mail = { projectOf: () => projectId, reading: async () => ({ part: { part: '2', fileName: piece.fileName }, content: piece.content }), note: () => undefined };
  return { box: new MailInbox(session as never, mail as never, { importDocument: importDocument as never }), rows };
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
    const whole = ['connectors', 'extensions'].map((m) => join('src/backend/modules', m)).flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => join(dir, f)));
    const documents = ['index.ts', 'service-native.ts', 'service-rendering.ts', 'conversions.ts', 'office-export.ts', 'one.ts'].map((f) => join('src/backend/modules/documents', f));
    expect([...whole, ...documents, 'src/backend/modules/meetings/minutes-export.ts'].filter((f) => /\brmSync\(/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});

/** Convertisseur simulé : il recopie un fichier Word renommé, ou rend un dessin enregistré pour une publication. */
describe('ancien format, publication, dessin et compte rendu : dossier provisoire tenu, vraie application', () => {
  const TIERS = 'tests/fixtures/formats/tiers/apache-poi';
  const ENV = [CONVERTER_ENV, 'FAKE_CONVERTER_OUTPUT_DIR'] as const;
  const saved = ENV.map((k) => [k, process.env[k]] as const);
  let env: TestEnv;
  let app: ReturnType<TestEnv['makeApp']>;
  let projectId: string;
  let typeKey: string;
  beforeEach(async () => {
    env = testEnv();
    process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
    delete process.env['FAKE_CONVERTER_OUTPUT_DIR'];
    resetConverterCache();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    projectId = (await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' })).id;
    typeKey = typesWithTrait((await app.call('projects.get', { id: projectId })).method.definition, 'document')[0]!.key;
  });
  afterEach(() => {
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    resetConverterCache();
    env.cleanup();
  });
  const documents = async () => (await app.call('documents.list', { projectId })).length;

  it('pièce « .doc » d’un message : une réussite, une ligne de reprise, un seul document ; nouvelle version aussi', async () => {
    const content = readFileSync(join(CORPUS_DIR, 'texte/note.docx'));
    const { box, rows } = inbox((p) => app.call('documents.importFile', p), { fileName: 'devis.doc', content }, projectId);
    hold(/project-os-converti-/);
    const got = await box.importFile({ ...PIECE, typeKey });
    expect(left('project-os-converti-')).not.toEqual([]);
    expect(rows.some((r) => r.includes(got.documentId))).toBe(true);
    expect(await documents()).toBe(1);
    const next = join(root, 'devis.doc');
    writeFileSync(next, content);
    expect((await app.call('documents.importVersion', { documentId: got.documentId, sourcePath: next, note: 'Relu' })).versions).toHaveLength(2);
  }, 30_000);

  it('publication « .pub » : importée, avec son texte', async () => {
    copyFileSync(join(TIERS, 'demonstration.odg'), join(root, 'source.odg'));
    process.env['FAKE_CONVERTER_OUTPUT_DIR'] = root;
    hold(/project-os-(?:piece|publication)-/);
    const doc = await app.call('documents.importFile', { projectId, typeKey, title: 'Affiche', sourcePath: join(process.cwd(), TIERS, 'demonstration.pub') });
    expect(doc.versions).toHaveLength(1);
    expect(left('project-os-piece-')).not.toEqual([]);
    expect(left('project-os-publication-')).not.toEqual([]);
    expect(await documents()).toBe(1);
  }, 30_000);

  it('dessin exporté : le fichier est écrit', async () => {
    const doc = await app.call('documents.importFile', { projectId, typeKey, title: 'Plan', sourcePath: join(CORPUS_DIR, 'pieces/organisation.odg') });
    hold(/project-os-export-dessin-/);
    const targetPath = join(root, 'plan.odg');
    await expect(app.call('documents.exportOfficeFile', { documentId: doc.item.id, format: 'odg', targetPath })).resolves.toMatchObject({ path: targetPath });
    expect(left('project-os-export-dessin-')).not.toEqual([]);
  }, 30_000);

  it('compte rendu rangé avec la réunion : la pièce est rendue', async () => {
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2026-12-24' })).meeting.id;
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Note' });
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    hold(/pos-cr-/);
    const { attachment } = await app.call('meetings.exportMinutes', { meetingId, version: 1 });
    expect(left('pos-cr-')).not.toEqual([]);
    expect((await app.call('meetings.get', { meetingId })).attachments.map((a) => a.id)).toEqual([attachment!.id]);
  }, 30_000);
});

describe('extensions : dossier provisoire tenu, vraie application', () => {
  let env: TestEnv;
  let app: ReturnType<TestEnv['makeApp']>;
  const file = (name: string): string => join(root, name);
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
  });
  afterEach(() => env.cleanup());

  it('inspectée puis installée, avec sa méthode et son modèle ; désinstallée ensuite', async () => {
    const path = buildExtension(file('ext.posext'), { templates: [{ name: 'Fiche de synthèse', docx: neutralDocx(root) }] });
    hold(/pos-extension-p/);
    const { checksum, installable } = await app.call('extensions.inspect', { path });
    expect(installable).toBe(true);
    expect(await app.call('extensions.install', { path, checksum })).toMatchObject({ added: 2, extension: { id: EXT_ID, state: 'active', incomplete: false } });
    expect(left('pos-extension-')).toHaveLength(2);
    expect(await app.call('extensions.uninstall', { id: EXT_ID })).toMatchObject({ state: 'uninstalled' });
  }, 30_000);

  it('tenu un instant : le dossier est retiré', async () => {
    hold(/pos-extension-p/, 2);
    await app.call('extensions.inspect', { path: buildExtension(file('ext.posext')) });
    expect(held.refusals).toBe(0);
    expect(left('pos-extension-')).toEqual([]);
  });

  it('refusée : la vraie cause reste dite', async () => {
    writeFileSync(file('abime.posext'), 'bonjour');
    hold(/pos-extension-p/);
    await expect(app.call('extensions.inspect', { path: file('abime.posext') })).rejects.toThrow(EXTENSION_ILLISIBLE);
  });

  it('créée : le fichier est écrit et lisible', async () => {
    const source = buildExtension(file('ext.posext'));
    await app.call('extensions.install', { path: source, checksum: (await app.call('extensions.inspect', { path: source })).checksum });
    hold(/pos-extension-new-/);
    const targetPath = file('partage.posext');
    const created = await app.call('extensions.create', { targetPath, id: 'partage.suivi', name: 'Suivi', version: '1.0.0', methods: [{ key: EXT_METHOD_KEY, version: '1.0.0' }], templates: [] });
    expect(created).toMatchObject({ path: targetPath, sha256: sha256(readFileSync(targetPath)) });
    expect(left('pos-extension-new-')).not.toEqual([]);
    expect(await app.call('extensions.inspect', { path: targetPath })).toMatchObject({ manifest: { id: 'partage.suivi' } });
  }, 30_000);

  it('à code : l’exécution a lieu', async () => {
    const host = new FakeHost();
    registerExtensionHost(app, host);
    const path = buildCodeExtension(file('code.posext'), 'return 1;', { permissions: [] });
    const { extension } = await app.call('extensions.install', { path, checksum: (await app.call('extensions.inspect', { path })).checksum, acceptUnsigned: true });
    hold(/pos-extension-run-/);
    expect(await app.call('extensions.run', { id: extension.id })).toMatchObject({ run: { outcome: 'completed' } });
    expect(host.requests.map((r) => r.code)).toEqual(['return 1;']);
    expect(left('pos-extension-run-')).not.toEqual([]);
  }, 30_000);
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
