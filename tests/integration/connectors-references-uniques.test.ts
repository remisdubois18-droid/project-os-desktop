/**
 * Tranche CF-E1a (fiche `connecteurs-familles` v11, §2.11 et §3.2) — références uniques et rapprochement sûr, par les
 * appels réels du module (`connectors.analyse`, `apply`, `run`), sur un poste (mode individuel ou équipe sans point) ou
 * deux espaces individuels qui relient le même fichier d'échange.
 * - S, D : mode individuel ; une référence déjà portée par une ligne n'est jamais écrite une seconde fois ; un doublon
 *   fait à la main ne réécrit pas l'objet ;
 * - E6, EU7 : deux espaces ; une référence écrite par l'autre espace ne réécrit ni ne crée rien par défaut ;
 * - X7, X7-un-espace : deux espaces, deux types ; au plus deux objets ; un fichier n'appartient qu'à une connexion par
 *   espace ;
 * - X7m : deux espaces, méthodes différentes ; cas 1 témoin de la limite écrite (confirmation par défaut) ; cas 2 garde ;
 *   cas 3 et 4 : rien n'est appliqué par politique (R3 h) ;
 * - F7 : équipe, un poste, refus partiel ; motifs qui nomment la ligne qui bloque ; aucun doublon ;
 * - R5n7 : 5 000 lignes, analyse bornée.
 * Après chaque application, aucune clé du fichier n'est portée par deux lignes si elle ne l'était pas avant.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { ConnectorAnalysis, ConnectorSyncRow, SyncChoices } from '../../src/core/contracts/api/connectors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const sheet = (typeKey = 'action', extra: { target: string; column: string }[] = []) => ({
  typeKey,
  idColumn: 'Référence',
  fields: [{ target: 'title', column: 'Titre', master: 'file' as const }, ...extra.map((f) => ({ ...f, master: 'file' as const }))],
});
function space(name: string, dir: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${dir}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}
function exchange(rows: string[][], headers = ['Référence', 'Titre']): string {
  mkdirSync(join(env.root, 'echange'), { recursive: true });
  const file = join(env.root, 'echange', 'suivi.csv');
  writeFileSync(file, CSV_BOM + csvLines([headers, ...rows], ';'));
  return file;
}
/** Clés (colonne des références) du fichier, dans l'ordre. */
const keysOf = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l !== '')
    .map((l) => l.split(';')[0]!.trim().toUpperCase())
    .filter((k) => k !== '');
const repeated = (keys: string[]) => [...new Set(keys.filter((k, i) => keys.indexOf(k) !== i))];
const items = (w: BackendApp, projectId: string) =>
  w.requireSession().db.all<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE project_id = ? ORDER BY seq', projectId).map((r) => [r.ref, r.title]);
const at = (an: { rows: ConnectorSyncRow[] }, line: number) => an.rows.find((r) => r.line === line)!;
/** Application confirmée qui contrôle qu'aucune clé n'est écrite deux fois (règle de la fiche, après chaque application). */
async function applyChecked(w: BackendApp, id: string, file: string, choices: SyncChoices = {}): Promise<ConnectorAnalysis> {
  const before = repeated(keysOf(file));
  const an = await w.call('connectors.analyse', { id, choices });
  await w.call('connectors.apply', { id, fingerprint: an.fingerprint, choices });
  expect(repeated(keysOf(file)).filter((k) => !before.includes(k))).toEqual([]);
  return an;
}

describe('mode individuel', () => {
  it('S : ligne à référence de forme Project OS inconnue ici et ligne nouvelle → aucune référence écrite deux fois', async () => {
    env = testEnv();
    const a = space('Alex', 'a');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Seul' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
    const first = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Premier', fields: {} });
    const file = exchange([[first.ref, 'Premier']]);
    const c = await a.call('connectors.create', { projectId: alpha, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: sheet() });
    await applyChecked(a, c.id, file);
    exchange([[first.ref, 'Premier'], ['A-2', 'Ligne ignorée'], ['', 'Nouvelle']]);
    const s1 = await applyChecked(a, c.id, file, { rows: { 'line:3': 'skip', 'line:4': 'create' } });
    expect(at(s1, 3)).toMatchObject({ kind: 'new_in_file', status: 'signal', decision: 'keep', allowed: ['keep', 'create'] });
    expect(at(s1, 4)).toMatchObject({ status: 'error' });
    expect(at(s1, 4).errors.join(' ')).toContain('La référence A-2 que recevrait l’objet créé figure déjà à la ligne 3 du fichier, qui attend votre choix');
    for (let k = 0; k < 2; k++) await applyChecked(a, c.id, file);
    expect(keysOf(file)).toEqual(['A-1', 'A-2']);
    expect(items(a, alpha)).toEqual([['A-1', 'Premier']]);
  });

  it('D : doublon fait à la main → les deux lignes en erreur, l’objet n’est pas réécrit', async () => {
    env = testEnv();
    const a = space('Alex', 'a');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Seul' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
    const first = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Premier', fields: {} });
    const file = exchange([[first.ref, 'Premier']]);
    const c = await a.call('connectors.create', { projectId: alpha, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: sheet() });
    await applyChecked(a, c.id, file);
    exchange([[first.ref, 'Copie modifiée à la main'], [first.ref, 'Premier']]);
    for (let k = 0; k < 2; k++) {
      const an = await applyChecked(a, c.id, file);
      expect([at(an, 2).status, at(an, 3).status]).toEqual(['error', 'error']);
      expect(an.rows.filter((r) => r.kind === 'missing_in_file')).toEqual([]);
    }
    expect(items(a, alpha)).toEqual([['A-1', 'Premier']]);
  });
});

/** Deux espaces individuels, même méthode, qui relient le même fichier ; premières synchronisations faites. */
async function twoSpaces(rows: (ref1: string) => string[][] = (ref1) => [[ref1, 'Premier']]) {
  env = testEnv();
  const w1 = space('Camille', '1');
  const w2 = space('Bob', '2');
  await w1.call('workspace.create', { directory: join(env.root, 'espaces', 'W1'), name: 'Espace de Camille' });
  await w2.call('workspace.create', { directory: join(env.root, 'espaces', 'W2'), name: 'Espace de Bob' });
  const p1 = (await w1.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
  const p2 = (await w2.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
  const first1 = await w1.call('items.create', { projectId: p1, typeKey: 'action', title: 'Premier', fields: {} });
  await w2.call('items.create', { projectId: p2, typeKey: 'action', title: 'Premier', fields: {} });
  const file = exchange(rows(first1.ref));
  const c1 = await w1.call('connectors.create', { projectId: p1, kind: 'spreadsheet', label: 'Partage', filePath: file, spreadsheet: sheet() });
  const c2 = await w2.call('connectors.create', { projectId: p2, kind: 'spreadsheet', label: 'Partage', filePath: file, spreadsheet: sheet() });
  await applyChecked(w1, c1.id, file);
  await applyChecked(w2, c2.id, file);
  return { w1, w2, p1, p2, c1, c2, file, first1 };
}

describe('deux espaces individuels, un fichier', () => {
  it('E6 : la référence A-2 écrite par l’espace 1 désigne dans l’espace 2 un autre objet → rien d’écrit par défaut, objet intact', async () => {
    const { w1, w2, p2, c1, c2, file, first1 } = await twoSpaces();
    const bobItem = await w2.call('items.create', { projectId: p2, typeKey: 'action', title: 'Objet de Bob', fields: {} });
    exchange([[first1.ref, 'Premier'], ['', 'Ligne de Camille']]);
    await applyChecked(w1, c1.id, file);
    expect(keysOf(file)).toEqual(['A-1', 'A-2']);
    const a2 = await applyChecked(w2, c2.id, file);
    expect(at(a2, 3)).toMatchObject({ kind: 'matched', status: 'signal', decision: 'keep', allowed: ['keep', 'link'], itemId: bobItem.id });
    expect(at(a2, 3).warnings.some((w) => w.startsWith('Première synchronisation'))).toBe(false);
    const after = w2.requireSession().db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', bobItem.id);
    expect(after).toEqual({ ref: 'A-2', title: 'Objet de Bob' });
    expect(w2.requireSession().db.all<{ action: string }>('SELECT action FROM events WHERE entity_id = ? ORDER BY seq', bobItem.id).map((e) => e.action)).toEqual(['created']);
  });

  it('EU7 : références de l’espace 1 inconnues dans l’espace 2 → « à revoir », rien n’est créé ; l’objet de Camille garde son titre', async () => {
    const { w1, w2, p1, p2, c1, c2, file, first1 } = await twoSpaces();
    const obj = await w1.call('items.create', { projectId: p1, typeKey: 'action', title: 'Objet de Camille', fields: {} });
    exchange([[first1.ref, 'Premier'], ['', 'Ligne de Camille']]);
    await applyChecked(w1, c1.id, file, { rows: { 'line:3': 'create' } });
    const a2 = await applyChecked(w2, c2.id, file);
    expect([3, 4].map((l) => [at(a2, l).kind, at(a2, l).status, at(a2, l).allowed.join('|')])).toEqual([
      ['new_in_file', 'signal', 'keep|create'],
      ['new_in_file', 'signal', 'keep|create'],
    ]);
    expect(items(w2, p2)).toEqual([['A-1', 'Premier']]);
    await applyChecked(w1, c1.id, file);
    expect(w1.requireSession().db.get('SELECT ref, title FROM items WHERE id = ?', obj.id)).toEqual({ ref: 'A-2', title: 'Objet de Camille' });
  });

  it('X7 : deux types (actions, décisions) sur un même fichier, trois tours par défaut → au plus deux objets', async () => {
    env = testEnv();
    const a = space('Camille', '1');
    const d = space('Bob', '2');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'W1'), name: 'Espace 1' });
    await d.call('workspace.create', { directory: join(env.root, 'espaces', 'W2'), name: 'Espace 2' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
    const alpha2 = (await d.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
    const first = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Premier', fields: {} });
    const file = exchange([[first.ref, 'Premier']]);
    const cA = await a.call('connectors.create', { projectId: alpha, kind: 'spreadsheet', label: 'Actions', filePath: file, spreadsheet: sheet('action') });
    const cD = await d.call('connectors.create', { projectId: alpha2, kind: 'spreadsheet', label: 'Décisions', filePath: file, spreadsheet: sheet('decision') });
    for (let k = 1; k <= 3; k++) {
      await applyChecked(a, cA.id, file);
      await applyChecked(d, cD.id, file);
    }
    expect(items(a, alpha).length + items(d, alpha2).length).toBeLessThanOrEqual(2);
    const last = await a.call('connectors.analyse', { id: cA.id });
    expect(at(last, 2)).toMatchObject({ kind: 'new_in_file', status: 'signal', allowed: ['keep', 'create'] });
    expect(at(last, 2).warnings[0]).toMatch(/elle a la forme des références du type « Décision », pas de ce type \(« Action »\)/);
  });

  it('X7-un-espace : dans un même espace, un fichier n’appartient qu’à une connexion, même pour un autre type', async () => {
    env = testEnv();
    const a = space('Camille', 'a');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Espace' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
    const file = exchange([['A-1', 'Premier']]);
    await a.call('connectors.create', { projectId: alpha, kind: 'spreadsheet', label: 'Actions', filePath: file, spreadsheet: sheet('action') });
    const refused = await a.call('connectors.create', { projectId: alpha, kind: 'spreadsheet', label: 'Décisions', filePath: file, spreadsheet: sheet('decision') }).then(
      () => '',
      (e: { message: string; details?: unknown }) => JSON.stringify(e.details ?? e.message),
    );
    expect(refused).toContain('un fichier n’appartient qu’à une connexion');
  });
});

/** Méthode importée dont les préfixes diffèrent de « simple » (T, J, K). */
function tachesMethod(): MethodDefinition {
  const def = JSON.parse(JSON.stringify(simpleMethod)) as MethodDefinition;
  const prefixes: Record<string, string> = { action: 'T', decision: 'J', risque: 'K' };
  return { ...def, key: 'local.taches', version: '1.0.0', name: 'Méthode des tâches', objectTypes: def.objectTypes.map((t) => ({ ...t, refPrefix: prefixes[t.key] ?? `Z${t.refPrefix}` })) };
}

describe('X7m : deux espaces, méthodes différentes', () => {
  async function pair(m1: { method: string; type: string; def?: MethodDefinition }, m2: { method: string; type: string; def?: MethodDefinition }) {
    env = testEnv();
    const w1 = space('Camille', '1');
    const w2 = space('Bob', '2');
    await w1.call('workspace.create', { directory: join(env.root, 'espaces', 'W1'), name: 'Espace 1' });
    await w2.call('workspace.create', { directory: join(env.root, 'espaces', 'W2'), name: 'Espace 2' });
    if (m1.def) await w1.call('methods.importDefinition', { definition: m1.def });
    if (m2.def) await w2.call('methods.importDefinition', { definition: m2.def });
    const p1 = (await w1.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: m1.method })).id;
    const p2 = (await w2.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: m2.method })).id;
    return { w1, w2, p1, p2 };
  }

  for (const [n, m1, m2] of [
    [1, { method: 'builtin.simple', type: 'action' }, { method: 'local.taches', type: 'action', def: tachesMethod() }],
    [2, { method: 'builtin.phases', type: 'livrable' }, { method: 'builtin.simple', type: 'action' }],
  ] as const) {
    it(`X7m cas ${n} : trois tours par défaut, confirmés`, async () => {
      const { w1, w2, p1, p2 } = await pair(m1, m2);
      const first = await w1.call('items.create', { projectId: p1, typeKey: m1.type, title: 'Premier', fields: {} });
      const file = exchange([[first.ref, 'Premier']]);
      const c1 = await w1.call('connectors.create', { projectId: p1, kind: 'spreadsheet', label: 'Un', filePath: file, spreadsheet: sheet(m1.type) });
      const c2 = await w2.call('connectors.create', { projectId: p2, kind: 'spreadsheet', label: 'Deux', filePath: file, spreadsheet: sheet(m2.type) });
      const later: ConnectorAnalysis[] = [];
      for (let k = 1; k <= 3; k++) {
        const r1 = await applyChecked(w1, c1.id, file);
        const r2 = await applyChecked(w2, c2.id, file);
        if (k > 1) later.push(r1, r2);
      }
      const total = items(w1, p1).length + items(w2, p2).length;
      if (n === 1) {
        // Témoin de la limite écrite (fiche §2.11, « Méthodes différentes sur un même fichier ») : sous confirmation par
        // défaut, chaque espace crée la ligne de l'autre et réécrit sa référence, avec l'avertissement « Réécriture … ».
        expect(total).toBe(6);
        const created = later.flatMap((an) => an.rows.filter((r) => r.kind === 'new_in_file' && r.status === 'create'));
        expect(created.length).toBeGreaterThan(0);
        for (const r of created) expect(r.warnings.some((w) => w.startsWith('Réécriture : l’identifiant'))).toBe(true);
      } else {
        // Garde : la méthode « simple » a le préfixe du type de l'autre ou l'autre a le sien → R3 d, au plus deux objets.
        expect(total).toBeLessThanOrEqual(2);
      }
    });
  }

  for (const [n, m1, m2] of [
    [3, { method: 'builtin.simple', type: 'action' }, { method: 'local.taches', type: 'action', def: tachesMethod() }],
    [4, { method: 'builtin.phases', type: 'livrable' }, { method: 'builtin.simple', type: 'action' }],
  ] as const) {
    it(`X7m cas ${n} : ligne nouvelle de l’espace 1, politique de l’espace 2 → rien n’est appliqué (R3 h)`, async () => {
      const { w1, w2, p1, p2 } = await pair(m1, m2);
      const first1 = await w1.call('items.create', { projectId: p1, typeKey: m1.type, title: 'Premier', fields: {} });
      const first2 = await w2.call('items.create', { projectId: p2, typeKey: m2.type, title: 'Premier de Bob', fields: {} });
      const file = exchange([[first1.ref, 'Premier'], [first2.ref, 'Premier de Bob']]);
      const c1 = await w1.call('connectors.create', { projectId: p1, kind: 'spreadsheet', label: 'Un', filePath: file, spreadsheet: sheet(m1.type) });
      const c2 = await w2.call('connectors.create', { projectId: p2, kind: 'spreadsheet', label: 'Deux', filePath: file, spreadsheet: sheet(m2.type) });
      // Première synchronisation de chacun, confirmée, en ignorant la ligne de l'autre.
      for (const [w, c] of [[w1, c1], [w2, c2]] as const) {
        const pre = await w.call('connectors.analyse', { id: c.id });
        await applyChecked(w, c.id, file, { rows: Object.fromEntries(pre.rows.filter((r) => r.kind === 'new_in_file' && r.allowed.includes('skip')).map((r) => [r.id, 'skip' as const])) });
      }
      await w1.call('items.create', { projectId: p1, typeKey: m1.type, title: 'Objet de Camille', fields: {} });
      await applyChecked(w1, c1.id, file);
      const fileBefore = readFileSync(file);
      const itemsBefore = items(w2, p2);
      const cur2 = await w2.call('connectors.get', { id: c2.id });
      await w2.call('connectors.setPolicy', { id: c2.id, rev: cur2.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
      const run = await w2.call('connectors.run', { id: c2.id });
      expect(run.applied).toBe(false);
      expect(run.sync).toBeNull();
      expect(run.reasons.join(' ')).toMatch(/créations? avec un identifiant d’un autre outil ou d’une autre méthode, qui (serait|seraient) remplacés? dans le fichier : à confirmer\./);
      const foreign = run.analysis.rows.filter((r) => r.kind === 'new_in_file' && r.line !== null && r.line !== 3);
      expect(foreign.length).toBeGreaterThan(0);
      expect(readFileSync(file).equals(fileBefore)).toBe(true);
      expect(items(w2, p2)).toEqual(itemsBefore);
      // Sous confirmation, la création reste proposée par défaut, avec l'avertissement de la réécriture (I6).
      for (const r of foreign) expect([r.status, r.warnings.some((w) => w.startsWith('Réécriture : l’identifiant'))]).toEqual(['create', true]);
    });
  }
});
