/**
 * RCI-06 : une lecture de l'espace ou du poste n'est plus refaite après une écriture qui ne porte que sur le contenu d'un projet.
 * Prouvé sur le vrai moteur : un changement qui la concerne la fait relire ; une écriture de contenu ne change pas sa réponse.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import { exceptProjectContent, neverChanges } from '../../src/renderer/api/refresh';
import { testEnv, type TestEnv } from '../helpers/backend';

const DRAFT = '1.0.0';
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let notices: ChangeNotice[];
const call = (method: string, params?: unknown): Promise<any> => app.call(method as never, params as never);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'A' });
  projectId = (await call('projects.create', { code: 'REL', name: 'Relectures', methodKey: 'builtin.simple' })).id;
  templateId = (await call('documents.addFromLibrary', { libraryKey: 'generique.pv_recette' })).id;
  await call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.brouillon', name: 'Brouillon' });
  await call('packs.create', PACK('ensemble'));
  notices = [];
  app.onChange((n) => notices.push(...n));
});
afterEach(() => env.cleanup());

const PACK = (key: string) => ({ methodKey: 'builtin.simple', methodVersion: '1.3.0', key, version: '1.0.0', name: 'Suivi', workflows: ['action'], forms: [], templates: [] });
const FIXED: [string, unknown?][] = [['app.info'], ['connectors.catalog'], ['documents.library']];
const OF_WORKSPACE = (): [string, unknown?][] => [
  ['profile.get'],
  ['methods.list', { includeDrafts: true }],
  ['methods.get', { key: 'essai.brouillon', version: DRAFT }],
  ['packs.list'],
  ['packs.get', { key: 'ensemble', version: '1.0.0' }],
  ['packs.resolveTemplates', { key: 'ensemble', version: '1.0.0' }],
  ['providers.list'],
  ['providers.catalog'],
  ['providers.localEngine', {}],
  ['documents.listTemplates', { projectId }],
  ['documents.getTemplate', { templateId }],
  ['documents.checkMethodVersion', { methodKey: 'builtin.simple', version: '1.3.0' }],
  ['documents.converterStatus', {}],
  ['documents.oneStatus', {}],
  ['imports.accessStatus', {}],
  ['workspace.current'],
  ['workspace.keyStatus'],
  ['workspace.lockSettings'],
  ['workspace.recoveryStatus'],
  ['workspace.stationProtection'],
  ['recordings.settings'],
  ['meetings.config', { projectId }],
  ['connectors.m365Accounts'],
  ['connectors.googleAccounts'],
  ['connectors.storageAccounts'],
  ['projectfile.signers', {}],
  ['projectfile.signer', {}],
  ['extensions.isolation'],
  ['backup.updateNotice'],
];
const readAll = async (reads: [string, unknown?][]) => Object.fromEntries(await Promise.all(reads.map(async ([m, p]) => [m, JSON.stringify(await call(m, p))])));

describe('relectures ciblées (RCI-06)', () => {
  const changes: [string, [string, unknown?], () => Promise<unknown>][] = [
    ['nom du profil', ['profile.get'], () => call('profile.update', { name: 'Zoé Martin' })],
    ['brouillon de méthode', ['methods.list', { includeDrafts: true }], () => call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.relecture', name: 'Relecture' })],
    ['brouillon de méthode enregistré', ['methods.get', { key: 'essai.brouillon', version: DRAFT }], async () => {
      const { definition } = await call('methods.get', { key: 'essai.brouillon', version: DRAFT });
      await call('methods.updateDraft', { key: 'essai.brouillon', version: DRAFT, definition: { ...definition, description: 'Reprise' } });
    }],
    ['ensemble créé', ['packs.list'], () => call('packs.create', PACK('autre'))],
    ['modèle ajouté', ['documents.listTemplates', {}], () => call('documents.addFromLibrary', { libraryKey: 'generique.pv_recette' })],
    ['modèle renommé', ['documents.getTemplate'], () => call('documents.updateTemplate', { templateId, name: 'Renommé' })],
    ['service d’IA ajouté', ['providers.list'], async () => {
      const service = (await call('providers.catalog')).providers.find((p: { id: string }) => p.id === 'transcription-external');
      await call('providers.create', { providerId: service.id, baseUrl: 'https://exemple.invalid/v1', model: 'modele' });
    }],
  ];
  it.each(changes)('%s changé ailleurs : la lecture est refaite', async (_label, [method, params], change) => {
    const read: [string, unknown?] = [method, params ?? (method === 'documents.getTemplate' ? { templateId } : undefined)];
    const before = await readAll([read]);
    await change();
    expect(await readAll([read])).not.toEqual(before);
    expect(exceptProjectContent(notices)).toBe(true);
  });

  it('écritures de contenu : aucune relecture, et aucune réponse n’a changé', async () => {
    const reads = [...FIXED, ...OF_WORKSPACE()];
    const before = await readAll(reads);
    const [a, b] = [await call('items.create', { projectId, typeKey: 'action', title: 'Un' }), await call('items.create', { projectId, typeKey: 'action', title: 'Deux' })];
    await call('items.update', { id: a.id, rev: a.rev, title: 'Un bis' });
    await call('comment.add', { itemId: a.id, text: 'Vu' });
    await call('checklist.add', { itemId: a.id, text: 'Relire' });
    await call('links.create', { projectId, fromId: a.id, toId: b.id, kind: 'depends_on' });
    const label = (await call('label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0];
    await call('label.attach', { itemId: a.id, labelId: label.id });
    const column = (await call('board.createColumn', { projectId, viewKey: 'kanban', label: 'Attente', rank: 'n' })).columns[0];
    await call('board.placeCard', { itemId: a.id, viewKey: 'kanban', columnId: column.id });
    await call('items.delete', { id: b.id, rev: b.rev });
    expect(new Set(notices.map((n) => n.entityKind)).size).toBeGreaterThan(3);
    expect(exceptProjectContent(notices)).toBe(false);
    expect(await readAll(reads)).toEqual(before);
  });

  it('toute lecture restreinte de l’interface est dans cette liste', () => {
    const restricted = new Set<string>();
    for (const file of readdirSync('src/renderer', { recursive: true, encoding: 'utf8' }).filter((x) => /\.tsx?$/.test(x) && !x.endsWith('refresh.ts'))) {
      const parts = readFileSync(join('src/renderer', file), 'utf8').split('useQuery');
      for (const part of parts.slice(1)) {
        const end = part.search(/,\s*(exceptProjectContent|neverChanges)\b/);
        if (end >= 0) for (const m of part.slice(0, end).matchAll(/call(?:<[^(]*>)?\('([\w.]+)'/g)) restricted.add(m[1]!);
      }
    }
    expect([...restricted].sort()).toEqual([...FIXED, ...OF_WORKSPACE()].map(([m]) => m).sort());
  });

  it('données fixes : aucune écriture ne les change', async () => {
    const before = await readAll(FIXED);
    for (const [, , change] of changes) await change();
    expect(await readAll(FIXED)).toEqual(before);
    expect(neverChanges()).toBe(false);
  });

  it('dans le doute, on relit : avis vide, nature inconnue, contenu et autre chose ensemble', () => {
    const n = (entityKind: string): ChangeNotice => ({ entityKind, entityId: 'x', projectId, action: 'updated' });
    expect([exceptProjectContent([]), exceptProjectContent([n('nouveaute')]), exceptProjectContent([n('item'), n('method')]), exceptProjectContent([n('item')])]).toEqual([true, true, true, false]);
  });
});
