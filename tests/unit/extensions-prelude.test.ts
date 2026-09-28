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
}

/** Exécute `code` (corps de fonction asynchrone `(pos, input)`) dans le code d'appel ; rend la fin et les appels envoyés. */
async function runPrelude(code: string): Promise<Outcome> {
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const sent: Outcome['sent'] = [];
  let resolveDone: (d: Outcome['done']) => void = () => undefined;
  const done = new Promise<Outcome['done']>((r) => (resolveDone = r));
  const deliver = (m: unknown) => setTimeout(() => listeners.forEach((l) => l({ data: JSON.stringify(m) })), 0);
  const sandbox: Record<string, unknown> = {
    setTimeout,
    postMessage: (text: string) => {
      const m = JSON.parse(text) as { kind: string; seq: number; capability: string; params: unknown; ok?: boolean; result?: unknown; error?: { message: string } };
      if (m.kind === 'call') {
        sent.push({ capability: m.capability, params: m.params, bytes: Buffer.byteLength(JSON.stringify(m.params), 'utf8'), raw: text });
        deliver({ kind: 'reply', seq: m.seq, ok: false, error: { code: 'permission', message: 'refusé (courtier simulé)' } });
      } else if (m.kind === 'done') resolveDone({ ok: m.ok === true, result: m.result, error: m.error });
    },
    addEventListener: (_t: string, l: (e: { data: unknown }) => void) => listeners.push(l),
  };
  sandbox.self = sandbox;
  const ctx = createContext(sandbox);
  runInContext(WORKER_PRELUDE, ctx);
  deliver({ kind: 'start', code, input: {}, token: 'jeton' });
  return { done: await done, sent };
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
