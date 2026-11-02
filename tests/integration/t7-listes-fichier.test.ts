/**
 * T7a, étape 2 (UC-42) : les listes à cocher voyagent dans le fichier du projet **signé** (version 2). Les colonnes `list_id`
 * (cases) et les lignes de `checklist_lists` sont vérifiées par `verify.ts` comme références de ligne : un fichier dont une case
 * désigne une liste absente, d'une autre carte ou d'un autre projet est refusé en entier, rien n'est écrit chez le receveur.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { forge, hostileKit, setCell, signerOf, table, type Kit, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);

let kit: Kit;
let env: TestEnv;
let a: BackendApp;
let b: BackendApp;
let projectId: string;
let itemId: string;
let goodPath: string;
let good: Buffer;
let madeId: string;

beforeAll(async () => {
  kit = await hostileKit();
  ({ env, a, b } = kit);
  projectId = kit.seed.projectId;
  itemId = kit.seed.items.a2;
  // Une carte à trois listes, des cases cochées, un ordre modifié.
  const l1 = (await call(a, 'checklist.addList', { itemId, title: 'Avant' })).lists.at(-1);
  const l2 = (await call(a, 'checklist.addList', { itemId, title: 'Après' })).lists.at(-1);
  await call(a, 'checklist.add', { itemId, text: 'Écrire', listId: l1.id });
  const done = await call(a, 'checklist.add', { itemId, text: 'Relire', listId: l1.id });
  await call(a, 'checklist.add', { itemId, text: 'Envoyer', listId: l2.id });
  await call(a, 'checklist.toggle', { id: done.lists.find((l: any) => l.id === l1.id).entries[1].id, done: true });
  await call(a, 'checklist.move', { id: done.lists.find((l: any) => l.id === l1.id).entries[1].id, direction: 'up' });
  await call(a, 'checklist.moveList', { id: l2.id, direction: 'up' });
  // T7b : un responsable, une échéance et une carte créée depuis une case voyagent aussi (colonne `converted_item_id` = référence de ligne).
  const made = await call(a, 'items.create', { projectId, typeKey: 'action', title: 'Écrire', fields: {} });
  await call(a, 'checklist.setDetails', { id: done.lists.find((l: any) => l.id === l1.id).entries[0].id, assignee: 'Paul', dueOn: '2026-03-10' });
  await call(a, 'checklist.markConverted', { id: done.lists.find((l: any) => l.id === l1.id).entries[0].id, itemId: made.id });
  madeId = made.id;
  const out = join(kit.env.root, 't7');
  mkdirSync(out, { recursive: true });
  goodPath = join(out, 'listes.posprojet');
  await call(a, 'projectfile.build', { projectId, filePath: goodPath, plain: true });
  good = readFileSync(goodPath);
}, 240_000);
afterAll(() => env?.cleanup());

describe('T7a et T7b : listes, détails et carte créée dans le fichier du projet signé', () => {
  it('une case qui désigne une liste inconnue ou absente du fichier : fichier refusé en entier', async () => {
    const lists = (body: any) => table(body, 'checklist_lists');
    const mutations: [string, (body: any) => void][] = [
      ['liste inconnue', 
(body: any) => setCell(table(body, 'checklist_items'), 0, 'list_id', '01a00000-0000-7000-8000-00000000dead')],
      ['liste retirée du fichier', (body: any) => void lists(body).rows.pop()],
      ['carte créée inconnue', (body: any) => setCell(table(body, 'checklist_items'), 0, 'converted_item_id', '01a00000-0000-7000-8000-00000000beef')],
      ['carte créée d’un autre projet du receveur', (body: any) => setCell(table(body, 'checklist_items'), 0, 'converted_item_id', kit.bOther.itemId)],
    ];
    for (const [name, mutate] of mutations) {
      const forged = forge(good, mutate, { recount: true });
      await kit.refused(kit.put(forged), ['hostile', 'altered']).catch((e) => {
        throw new Error(`${name} : ${(e as Error).message}`);
      });
    }
  });
  it('le fichier porte la table des listes ; appliqué chez un autre poste, il retrouve listes, cases, états cochés et ordre', async () => {
    const text = good.toString('utf8');
    expect(text).toContain('checklist_lists');
    const sha = (await call(b, 'projectfile.inspect', { filePath: goodPath })).bodySha256;
    await call(b, 'projectfile.apply', { filePath: goodPath, expected: { bodySha256: sha, signerFingerprint: await signerOf(b, goodPath) } });
    const atA = await call(a, 'checklist.list', { itemId });
    const atB = await call(b, 'checklist.list', { itemId });
    expect(atB).toEqual(atA);
    expect(atB.lists.map((l: any) => l.title)).toEqual(['Liste à cocher', 'Après', 'Avant'].filter((t) => atA.lists.some((l: any) => l.title === t)));
    expect(atB.lists.find((l: any) => l.title === 'Avant').entries.map((e: any) => [e.text, e.done])).toEqual([['Relire', true], ['Écrire', false]]);
    expect(atB.total).toBe(atA.total);
    const detailed = atB.entries.find((e: any) => e.text === 'Écrire');
    expect(detailed).toMatchObject({ assignee: 'Paul', dueOn: '2026-03-10', converted: true, convertedItemId: madeId });
    expect((await call(b, 'checklist.counts', { projectId })).counts[itemId]).toEqual({ done: 1, total: atA.total, nextDue: '2026-03-10', dues: ['2026-03-10'] });
  });

});
