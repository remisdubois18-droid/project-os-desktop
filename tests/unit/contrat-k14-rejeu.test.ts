/**
 * Lot K-14, correction K14L-4 (coordination, 2026-10-02) : source d'un rejeu (`ReplayRequest.source`, `'point'` ou
 * `'received'`), exposée aux modules par `session.callInfo().replaySource`, et heure de l'horloge du processus
 * (`session.clockNow()`), jamais l'heure d'origine d'un rejeu. Sert à l'échéance de `recordingShares.retire` : contrôlée
 * à l'origine et au point, jamais au rejeu sur un poste d'une opération reçue du point.
 *
 * Sur l'application réelle (SQLite temporaire, modules réels), comme les tests d'EC-56 : valeur exposée pendant le
 * rejeu et dans ses appels imbriqués ; `null` hors rejeu ; valeur invalide refusée sans rien exécuter ; aucune fuite vers
 * un appel concurrent, un appel suivant ou une écriture tardive ; garde-fou statique des appels `.replay(` du produit.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { REPLAY_SOURCES, type BackendModule, type ModuleContext, type ReplayRequest } from '../../src/backend/modules/types';
import type { SessionCallInfo } from '../../src/backend/workspace/session';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
const contexts = new Map<string, ModuleContext>();
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const CLOCK = '2026-10-02T12:00:00.000Z';
const AT = '2026-09-30T08:15:00.000Z';

function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
}

interface Seen {
  label: string;
  info: SessionCallInfo;
  now: string;
  clockNow: string;
}

/**
 * Application réelle dont `items.create` (méthode capturable du noyau) est remplacé par un gestionnaire témoin qui note
 * ce qu'un module voit, puis fait un appel imbriqué (`items.get`, remplacé aussi) ; aucune écriture.
 */
async function setup() {
  env = testEnv();
  contexts.clear();
  const app = env.makeApp({ modules: withContexts(), clock: () => new Date(CLOCK) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'rejeu'), name: 'Rejeu' });
  const s = app.requireSession();
  const seen: Seen[] = [];
  const note = (label: string) => seen.push({ label, info: s.callInfo(), now: s.now(), clockNow: s.clockNow() });
  let gate: Promise<void> | null = null;
  let late: Promise<void> | null = null;
  app.registerHandlers(
    {
      'items.create': async (p: { title: string }) => {
        if (p.title === 'attente' && gate) await gate;
        note(p.title);
        await app.call('items.get', { id: 'imbrique' });
        if (p.title === 'tardif') late = new Promise((resolve) => setTimeout(() => (note('après la fin'), resolve()), 5));
        return null;
      },
      'items.get': () => (note('imbriqué'), null),
    },
    { override: true },
  );
  const replay = (title: string, extra: Partial<ReplayRequest> = {}) =>
    contexts.get('sync')!.capture.replay({
      id: newId(),
      method: 'items.create',
      params: { projectId: 'p1', typeKey: 'action', title },
      createdIds: [],
      accountId: 'compte-1',
      accountName: 'Compte 1',
      at: AT,
      ...extra,
    });
  return { app, s, seen, replay, setGate: (g: Promise<void>) => (gate = g), late: () => late };
}

describe('K14L-4 : source d’un rejeu exposée aux modules', () => {
  it('valeur exposée pendant le rejeu et dans ses appels imbriqués ; `null` sans source et hors rejeu ; horloge du processus', async () => {
    const { app, seen, replay } = await setup();
    expect(REPLAY_SOURCES).toEqual(['point', 'received']);
    for (const source of REPLAY_SOURCES) expect(await replay(source, { source }), source).toMatchObject({ ok: true });
    expect(await replay('sans source')).toMatchObject({ ok: true });
    await app.call('items.create', { projectId: 'p1', typeKey: 'action', title: 'direct' });
    const view = seen.map((x) => [x.label, x.info.replayed, x.info.replaySource, x.info.depth]);
    expect(view).toEqual([
      ['point', true, 'point', 0],
      ['imbriqué', true, 'point', 1],
      ['received', true, 'received', 0],
      ['imbriqué', true, 'received', 1],
      ['sans source', true, null, 0],
      ['imbriqué', true, null, 1],
      ['direct', false, null, 0],
      ['imbriqué', false, null, 1],
    ]);
    // Pendant un rejeu : `now()` rend l'heure d'origine, `clockNow()` l'horloge du processus (échéance de `retire`).
    for (const x of seen.filter((y) => y.info.replayed)) expect([x.now, x.clockNow]).toEqual([AT, CLOCK]);
    for (const x of seen.filter((y) => !y.info.replayed)) expect([x.now, x.clockNow]).toEqual([CLOCK, CLOCK]);
  });

  it('valeur invalide : rejeu refusé (`VALIDATION`), gestionnaire jamais appelé', async () => {
    const { seen, replay } = await setup();
    for (const source of ['autre', '', 'POINT', 'Point', 42, null, { v: 'point' }, ['point']]) {
      const res = await replay('invalide', { source: source as never });
      expect(res, JSON.stringify(source)).toMatchObject({ ok: false, error: { code: 'VALIDATION', details: { fields: ['source'] } } });
    }
    expect(seen).toEqual([]);
  });

  it('aucune fuite : appel concurrent pendant le rejeu, appel suivant, écriture tardive après la fin', async () => {
    const { app, seen, replay, setGate, late } = await setup();
    let release!: () => void;
    setGate(new Promise<void>((resolve) => (release = resolve)));
    const replaying = replay('attente', { source: 'point' });
    await app.call('items.create', { projectId: 'p1', typeKey: 'action', title: 'concurrent' });
    release();
    expect(await replaying).toMatchObject({ ok: true });
    await app.call('items.create', { projectId: 'p1', typeKey: 'action', title: 'suivant' });
    expect(await replay('tardif', { source: 'received' })).toMatchObject({ ok: true });
    await late();
    const byLabel = Object.fromEntries(seen.filter((x) => x.label !== 'imbriqué').map((x) => [x.label, [x.info.replayed, x.info.replaySource]]));
    expect(byLabel).toEqual({
      concurrent: [false, null],
      attente: [true, 'point'],
      suivant: [false, null],
      tardif: [true, 'received'],
      'après la fin': [false, null],
    });
  });
});

/* ------------------------------------------------------------------ Garde-fou statique des appels de rejeu du produit */

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
function replayArguments(text: string): string[] {
  const out: string[] = [];
  const re = /\.replay\(/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    for (; i < text.length && depth > 0; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
    }
    out.push(text.slice(start, i - 1).trim());
  }
  return out;
}

/** Seuls emplacements qui posent une source, chacun avec sa valeur : le point (`'point'`), le poste (`'received'`). */
const SOURCE_ALLOWED: Record<string, string> = {
  'src/backend/sync-server/authority.ts': 'point',
  'src/backend/modules/sync/service.ts': 'received',
};

/** Appels `.replay(` qui posent une source hors de son emplacement ou avec une autre valeur. */
function sourceIssues(calls: { file: string; arg: string }[]): string[] {
  const out: string[] = [];
  for (const c of calls) {
    // Clé écrite (`source: 'point'`) ou abrégée (`{ ...op, source }`) : une source abrégée hors des deux emplacements
    // admis est signalée telle quelle (K14V-5).
    const m = /\bsource\s*:\s*([^,}\n]+)/.exec(c.arg) ?? (/[{,]\s*source\s*[,}]/.test(c.arg) ? [, '(abrégée)'] : null);
    if (!m) continue;
    const value = m[1]!.trim().replace(/^['"`]|['"`]$/g, '');
    if (SOURCE_ALLOWED[c.file] !== value) out.push(`${c.file} : source « ${value} »`);
  }
  return out;
}

describe('K14L-4 : la source n’est posée que par K, au point et au poste', () => {
  const calls = files('src').flatMap((f) => replayArguments(code(f)).map((arg) => ({ file: f.split('\\').join('/'), arg })));

  it('les appels de rejeu du produit existent (garde du contrôle) ; aucune source ailleurs ni autrement', () => {
    expect(calls.some((c) => c.file === 'src/backend/modules/sync/service.ts')).toBe(true);
    expect(calls.some((c) => c.file === 'src/backend/sync-server/authority.ts')).toBe(true);
    expect(sourceIssues(calls)).toEqual([]);
    const posed = calls.filter((c) => /\bsource\s*:/.test(c.arg)).map((c) => c.file);
    console.info(`[K14L-4] appels de rejeu qui posent une source : ${posed.length ? posed.join(', ') : 'aucun (K les ajoute)'}`);
  });

  it('le garde-fou voit une source mal placée ou inversée (témoins)', () => {
    expect(
      sourceIssues([
        { file: 'src/backend/modules/sync/service.ts', arg: "{ id, method, source: 'point' }" },
        { file: 'src/backend/modules/recordings/service.ts', arg: "{ id, source: 'received' }" },
        { file: 'src/backend/sync-server/authority.ts', arg: "{ id, source: 'point' }" },
        { file: 'src/backend/modules/sync/service.ts', arg: "{ id, source: 'received', at }" },
      ]),
    ).toEqual(['src/backend/modules/sync/service.ts : source « point »', 'src/backend/modules/recordings/service.ts : source « received »']);
  });
});
