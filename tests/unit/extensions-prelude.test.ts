/**
 * Code d'appel du processus isolé (`WORKER_PRELUDE`, `src/main/extension-host/sandbox-page.ts`) éprouvé HORS de l'hôte
 * réel (M2R4-N-3) : il est exécuté dans un contexte `vm` de Node qui joue le Worker (aucune isolation : ce test ne prouve
 * rien sur le bac à sable, seulement sur les bornes du code d'appel). Chaque message sortant est reçu tel quel ; un
 * appel reçoit la réponse « permission » d'un courtier simulé. Les mêmes essais tournent dans l'hôte réel
 * (`tests/security/extensions/parametres.js`, parcours non root).
 */
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { WORKER_PRELUDE } from '../../src/main/extension-host/sandbox-page';

interface Outcome {
  done: { ok: boolean; result?: unknown; error?: { message: string } };
  sent: { capability: string; params: unknown; bytes: number; raw: string }[];
  /** Tous les messages sortants, dans l'ordre (texte brut). */
  posted: string[];
}

/** Exécute `code` (corps de fonction asynchrone `(pos, input)`) dans le code d'appel ; rend la fin et les appels envoyés. */
async function runPrelude(code: string, setup?: string): Promise<Outcome> {
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const sent: Outcome['sent'] = [];
  const posted: string[] = [];
  let resolveDone: (d: Outcome['done']) => void = () => undefined;
  const done = new Promise<Outcome['done']>((r) => (resolveDone = r));
  const deliver = (m: unknown) => setTimeout(() => listeners.forEach((l) => l({ data: JSON.stringify(m) })), 0);
  const sandbox: Record<string, unknown> = {
    setTimeout,
    postMessage: (text: string) => {
      posted.push(text);
      let m: { kind: string; seq: number; capability: string; params: unknown; ok?: boolean; result?: unknown; error?: { message: string } };
      try {
        m = JSON.parse(text) as typeof m;
      } catch {
        // Comme l'hôte : un message illisible arrête le processus.
        resolveDone({ ok: false, error: { message: 'MESSAGE ILLISIBLE (hôte : processus arrêté)' } });
        return;
      }
      if (m.kind === 'call') {
        sent.push({ capability: m.capability, params: m.params, bytes: Buffer.byteLength(JSON.stringify(m.params), 'utf8'), raw: text });
        deliver({ kind: 'reply', seq: m.seq, ok: false, error: { code: 'permission', message: 'refusé (courtier simulé)' } });
      } else if (m.kind === 'done') resolveDone({ ok: m.ok === true, result: m.result, error: m.error });
    },
    addEventListener: (_t: string, l: (e: { data: unknown }) => void) => listeners.push(l),
  };
  sandbox.self = sandbox;
  const ctx = createContext(sandbox);
  if (setup) runInContext(setup, ctx);
  runInContext(WORKER_PRELUDE, ctx);
  deliver({ kind: 'start', code, input: {}, token: 'jeton' });
  return { done: await done, sent, posted };
}

const T = `const out = {};
const t = async (label, cap, params) => {
  try { await pos.call(cap, params); out[label] = { ok: true }; }
  catch (e) { out[label] = { ok: false, code: e.code, message: '' + e.message }; }
};
const url = 'https://api.exemple.org/x';`;

describe('code d’appel du processus isolé (sans l’hôte réel)', () => {
  it('bornes 49 152 / 49 153 octets de paramètres, avec « é » (2 octets) et émojis (4 octets) ; nombre exact affiché', async () => {
    const r = await runPrelude(`${T}
const base = JSON.stringify({ url, body: '' }).length;
// n octets exactement : 'é' compte 2, un émoji 4 ; complété par des 'a'.
const fill = (n, ch, w) => { const k = Math.floor((n - base) / w); return { url, body: ch.repeat(k) + 'a'.repeat(n - base - k * w) }; };
await t('e_exact', 'network.fetch', fill(49152, 'é', 2));
await t('e_plus1', 'network.fetch', fill(49153, 'é', 2));
await t('emoji_exact', 'network.fetch', fill(49152, String.fromCodePoint(0x1F600), 4));
await t('emoji_plus1', 'network.fetch', fill(49153, String.fromCodePoint(0x1F600), 4));
return out;`);
    const out = r.done.result as Record<string, { ok: boolean; code: string; message: string }>;
    expect(out.e_exact).toMatchObject({ ok: false, code: 'permission' });
    expect(out.emoji_exact).toMatchObject({ ok: false, code: 'permission' });
    for (const k of ['e_plus1', 'emoji_plus1']) expect(out[k], k).toMatchObject({ ok: false, code: 'limit', message: expect.stringContaining('(49153 octets en JSON ; 48 Kio au plus) : l’appel n’est pas envoyé') });
    // Seuls les appels acceptés sont envoyés, et le texte mesuré est celui envoyé.
    expect(r.sent.map((s) => s.bytes)).toEqual([49_152, 49_152]);
  });

  it('pos.call sans paramètres : « {} » envoyé ; paramètres non sérialisables (fonction) : refus clair, rien envoyé', async () => {
    const r = await runPrelude(`${T}
await t('sans', 'items.list');
await t('fonction', 'items.list', () => 1);
await t('cycle', 'items.list', (() => { const o = {}; o.o = o; return o; })());
return out;`);
    const out = r.done.result as Record<string, { ok: boolean; code: string; message: string }>;
    expect(out.sans).toMatchObject({ ok: false, code: 'permission' });
    for (const k of ['fonction', 'cycle']) expect(out[k], k).toMatchObject({ ok: false, code: 'malformed', message: expect.stringContaining('l’appel n’est pas envoyé') });
    expect(r.sent).toHaveLength(1);
    expect(r.sent[0]).toMatchObject({ capability: 'items.list', params: {} });
  });

  it('noms : vide, 65, majuscules, contrôle, illisible refusés avant l’envoi ; RegExp.exec, test, String, charCodeAt remplacés sans effet', async () => {
    const r = await runPrelude(`${T}
await t('vide', '', {});
await t('n65', 'a'.repeat(65), {});
await t('n64', 'a'.repeat(64), {});
await t('majuscules', 'Items.List', {});
await t('controle', 'items.list\\u001b[31m', {});
await t('illisible', { toString() { throw new Error('nom'); } }, {});
const proto = RegExp.prototype;
const exec = proto.exec, test = proto.test;
proto.exec = () => ['x']; proto.test = () => true;
await t('regexp', 'Items.List', {});
proto.exec = exec; proto.test = test;
const S = self.String, sp = S.prototype, cc = sp.charCodeAt;
self.String = () => 'items.list'; sp.charCodeAt = () => 97;
await t('globaux', 'ITEMS', {});
await t('globaux_taille', 'network.fetch', { url, body: 'é'.repeat(30000) });
self.String = S; sp.charCodeAt = cc;
return out;`);
    const out = r.done.result as Record<string, { ok: boolean; code: string; message: string }>;
    for (const k of ['vide', 'n65', 'majuscules', 'controle', 'regexp', 'globaux']) expect(out[k], k).toMatchObject({ ok: false, code: 'malformed', message: expect.stringContaining('l’appel n’est pas envoyé') });
    expect(out.illisible).toMatchObject({ ok: false, code: 'malformed', message: expect.stringContaining('Nom de capacité illisible') });
    expect(out.n64).toMatchObject({ ok: false, code: 'permission' });
    expect(out.globaux_taille).toMatchObject({ ok: false, code: 'limit' });
    expect(r.sent.map((s) => s.capability)).toEqual(['a'.repeat(64)]);
  });

  it('erreur illisible levée par le code : fin rendue (« erreur illisible »), jamais bloquée', async () => {
    const r = await runPrelude(`throw { get message() { throw new Error('x'); }, toString() { throw new Error('y'); } };`);
    expect(r.done).toMatchObject({ ok: false, error: { message: 'erreur illisible' } });
  });
});

describe('enveloppes du code d’appel à l’abri de toJSON (M2R5-N-1)', () => {
  it('Object.prototype.toJSON et String.prototype.toJSON définis : message de fin et appels intacts, aucun message fabriqué', async () => {
    const r = await runPrelude(`
Object.defineProperty(Object.prototype, 'toJSON', { value() { return 'FABRIQUE'; }, configurable: true });
Object.defineProperty(String.prototype, 'toJSON', { value() { return 'x'; }, configurable: true });
let refus = null;
try { await pos.call('items.list', { projectId: 'p' }); } catch (e) { refus = '' + e.code; }
return { fin: 'vrai', refus };`);
    // Le résultat du code passe par toJSON (c'est son résultat) ; l'enveloppe « done », elle, est intacte.
    expect(r.done, JSON.stringify(r.done)).toEqual({ ok: true, result: 'FABRIQUE', error: undefined });
    expect(r.posted.map((t) => (JSON.parse(t) as { kind: string }).kind)).toEqual(['worker-ready', 'call', 'done']);
    expect(r.sent).toHaveLength(1);
    expect(r.sent[0]!.capability).toBe('items.list');
    expect(JSON.parse(r.sent[0]!.raw)).toMatchObject({ v: 1, kind: 'call', token: 'jeton', capability: 'items.list' });
  });

  it('erreur et texte d’erreur avec guillemets, barre oblique inverse, contrôles, U+2028 : JSON valide, texte exact', async () => {
    const msg = ['a', '"', 'b', String.fromCharCode(92), 'c', String.fromCharCode(1), 'd', String.fromCharCode(0x2028), 'e', String.fromCodePoint(0x1f600)].join('');
    const r = await runPrelude(`throw new Error(${JSON.stringify(msg)});`);
    expect(r.done).toEqual({ ok: false, result: undefined, error: { message: msg } });
  });

  it('résultat non sérialisable (cycle) : fin rendue, pas de blocage', async () => {
    const r = await runPrelude(`const o = {}; o.o = o; return o;`);
    expect(r.done).toMatchObject({ ok: false, error: { message: 'Résultat non transmissible (JSON attendu).' } });
  });
});

describe('règle du nom de capacité : boucle du code d’appel ≡ CAPABILITY_NAME_PATTERN du courtier (M2R5-N-2)', () => {
  it('les 65 536 unités de code (nom d’un caractère), longueurs 0, 1, 64, 65, caractère interdit en tête ou en fin', async () => {
    const { CAPABILITY_NAME_PATTERN } = await import('../../src/core/extensions/permissions');
    const names: string[] = [];
    for (let c = 0; c < 0x10000; c++) names.push(String.fromCharCode(c));
    names.push('', 'a', 'a'.repeat(64), 'a'.repeat(65), 'Items.list', 'items.lisT', '{items', 'items{', 'items-list', 'items:list', 'items`list', 'items/list', 'é', '\u{1F600}', 'items.list_2', '9.9');
    const r = await runPrelude(`
const names = ${JSON.stringify(names)};
const accepted = [];
for (let i = 0; i < names.length; i++) {
  try { await pos.call(names[i], {}); accepted.push(i); } catch (e) { if (e.code !== 'malformed') accepted.push(i); }
}
return accepted;`);
    const accepted = new Set(r.done.result as number[]);
    const mismatches = names.map((n, i) => [n, accepted.has(i), CAPABILITY_NAME_PATTERN.test(n)] as const).filter(([, a, b]) => a !== b);
    expect(mismatches.map(([n, a]) => `${JSON.stringify(n)} : code d’appel ${a ? 'admet' : 'refuse'}`)).toEqual([]);
    // Contrôle : le jeu contient bien des noms admis et refusés.
    expect(accepted.size).toBeGreaterThan(30);
  }, 60_000);
});

describe('M2R6-N-2 : cas limites du code d’appel (essais X10, X12, X15, X16 de la revue)', () => {
  it('X10 (V9) : résultat sans texte JSON (fonction, symbole, undefined, toJSON rendant undefined) → null ; BigInt → non transmissible', async () => {
    for (const ret of ['() => 1', "Symbol('s')", 'undefined', '{ toJSON() { return undefined; } }']) {
      const r = await runPrelude(`return ${ret};`);
      expect(r.done, ret).toEqual({ ok: true, result: null, error: undefined });
    }
    const big = await runPrelude('return 10n;');
    expect(big.done).toMatchObject({ ok: false, error: { message: 'Résultat non transmissible (JSON attendu).' } });
  });

  it('X12 (V15, V16) : API non retirable (non configurable) : compte rendu worker-ready lisible, noms exacts', async () => {
    const r = await runPrelude(
      'return 1;',
      "Object.defineProperty(globalThis, 'fetch', { value: () => 0, configurable: false }); Object.defineProperty(globalThis, 'caches', { value: {}, configurable: false });",
    );
    expect(JSON.parse(r.posted[0]!)).toEqual({ kind: 'worker-ready', remaining: ['fetch', 'caches'] });
    expect(r.posted[0]).toBe('{"kind":"worker-ready","remaining":["fetch","caches"]}');
  });

  it('X16 (V14) : erreur de syntaxe : fin « Code illisible : … », aucun appel', async () => {
    const r = await runPrelude('return (;');
    expect(r.sent).toHaveLength(0);
    expect(r.done.ok).toBe(false);
    expect(r.done.error!.message).toMatch(/^Code illisible : \S/);
  });

  it('X15 (V4) : texte d’erreur contenant chacune des 65 536 unités de code : message lisible, texte identique', async () => {
    const chars: string[] = [];
    for (let c = 0; c < 0x10000; c++) chars.push(String.fromCharCode(c));
    for (let start = 0; start < 0x10000; start += 8192) {
      const msg = chars.slice(start, start + 8192).join('');
      const r = await runPrelude(`throw new Error(${JSON.stringify(msg)});`);
      expect(r.done.error?.message === msg, `tranche ${start}`).toBe(true);
    }
    const pairs = 'a' + String.fromCodePoint(0x1f600) + 'b' + String.fromCharCode(0xde00) + String.fromCharCode(0xd83d) + 'c' + String.fromCharCode(0xd83d);
    const r = await runPrelude(`throw new Error(${JSON.stringify(pairs)});`);
    expect(r.done.error?.message).toBe(pairs);
  }, 60_000);
});
