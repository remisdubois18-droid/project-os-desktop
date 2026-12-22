/**
 * Constat SAP-01 (audit du 21/12/2026) — copie de secours d'une saisie de réunion, côté écran (`features/meetings/common.ts`).
 * La copie part dans la base chiffrée de l'espace (`meetings.saveRecovery`), plus dans le stockage du navigateur : écritures
 * regroupées par pause de frappe, passées dans l'ordre clé par clé ; une copie laissée en clair par une version précédente est
 * reprise dans la base puis effacée du navigateur, jamais avant que la base l'ait acceptée. Fenêtre factice, données fictives.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import commonSource from '../../src/renderer/features/meetings/common.ts?raw';
import {
  clearRecoveryCopy,
  dropStoredCopy,
  flushRecoveryCopiesAndWait,
  flushRecoveryCopies,
  LEGACY_LOCAL_PREFIX,
  readRecoveryCopy,
  RECOVERY_WRITE_DELAY_MS,
  writeRecoveryCopy,
} from '../../src/renderer/features/meetings/common';

const store = new Map<string, string>();
const calls: { method: string; params: any }[] = [];
let handler: (method: string, params: any) => Promise<unknown> = async () => null;
const win = globalThis as unknown as { window: Record<string, unknown> };
win.window = {
  localStorage: {
    get length() {
      return store.size;
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
  addEventListener: () => undefined,
  projectOs: {
    invoke: async (method: string, params: unknown) => {
      calls.push({ method, params });
      try {
        return { ok: true, data: await handler(method, params) };
      } catch (e) {
        return { ok: false, error: { code: 'FORBIDDEN', message: (e as Error).message } };
      }
    },
    on: () => () => undefined,
  },
};

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

beforeEach(() => {
  store.clear();
  calls.length = 0;
  handler = async () => null;
});
afterEach(() => vi.useRealTimers());

describe('copie de secours d’une saisie de réunion, côté écran (SAP-01)', () => {
  it('plus aucune écriture dans le stockage du navigateur', () => {
    expect(commonSource).not.toMatch(/localStorage\.setItem/);
  });

  it('frappes regroupées : une seule écriture, avec le dernier texte, après la pause', async () => {
    vi.useFakeTimers();
    writeRecoveryCopy('general:m1', 'a');
    writeRecoveryCopy('general:m1', 'ab');
    writeRecoveryCopy('general:m1', 'abc');
    expect(calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(RECOVERY_WRITE_DELAY_MS);
    await settle();
    expect(calls).toEqual([{ method: 'meetings.saveRecovery', params: { key: 'general:m1', value: 'abc' } }]);
    expect([...store.keys()]).toEqual([]);
  });

  it('retrait juste après une frappe : la frappe en attente n’est pas écrite, la copie est retirée', async () => {
    vi.useFakeTimers();
    writeRecoveryCopy('notes:p1', 'texte');
    await clearRecoveryCopy('notes:p1');
    await vi.advanceTimersByTimeAsync(RECOVERY_WRITE_DELAY_MS * 2);
    expect(calls).toEqual([{ method: 'meetings.saveRecovery', params: { key: 'notes:p1', value: null } }]);
  });

  it('dans l’ordre, clé par clé : une écriture lente n’est jamais doublée par le retrait qui la suit', async () => {
    const done: string[] = [];
    handler = async (method, params) => {
      if (params.value === 'lent') await new Promise((r) => setTimeout(r, 30));
      done.push(`${method}:${params.value ?? (method === 'meetings.recovery' ? 'lecture' : 'retrait')}`);
      return null;
    };
    writeRecoveryCopy('general:m2', 'lent');
    flushRecoveryCopies();
    const cleared = clearRecoveryCopy('general:m2');
    const read = readRecoveryCopy('general:m2');
    await cleared;
    expect(await read).toBeNull();
    expect(done).toEqual(['meetings.saveRecovery:lent', 'meetings.saveRecovery:retrait', 'meetings.recovery:lecture']);
  });

  it('copie en clair d’une version précédente : reprise dans la base puis effacée du navigateur, heure d’origine gardée', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}general:m3`, JSON.stringify({ value: 'ancienne saisie', at: '2026-12-01T08:00:00.000Z' }));
    handler = async (method, params) => (method === 'meetings.saveRecovery' ? { value: params.value, at: '2026-12-21T10:00:00.000Z' } : null);
    expect(await readRecoveryCopy('general:m3')).toEqual({ value: 'ancienne saisie', at: '2026-12-01T08:00:00.000Z' });
    expect(calls.map((c) => c.method)).toEqual(['meetings.recovery', 'meetings.saveRecovery']);
    expect(store.size).toBe(0);
  });

  it('base qui refuse la copie (projet clôturé) : l’ancienne copie reste où elle est, rien n’est perdu', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}general:m4`, JSON.stringify({ value: 'saisie à garder', at: '2026-12-01T08:00:00.000Z' }));
    handler = async (method) => {
      if (method === 'meetings.saveRecovery') throw new Error('Projet clôturé');
      return null;
    };
    expect(await readRecoveryCopy('general:m4')).toEqual({ value: 'saisie à garder', at: '2026-12-01T08:00:00.000Z' });
    expect(store.has(`${LEGACY_LOCAL_PREFIX}general:m4`)).toBe(true);
  });

  it('copie de la base plus récente que l’ancienne : l’ancienne est effacée sans être écrite', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}minutes:m5`, JSON.stringify({ value: '{"faits":"ancien"}', at: '2026-12-01T08:00:00.000Z' }));
    handler = async () => ({ value: '{"faits":"récent"}', at: '2026-12-21T09:00:00.000Z' });
    expect(await readRecoveryCopy('minutes:m5')).toEqual({ value: '{"faits":"récent"}', at: '2026-12-21T09:00:00.000Z' });
    expect(calls.map((c) => c.method)).toEqual(['meetings.recovery']);
    expect(store.size).toBe(0);
  });

  it('ancienne valeur illisible, qu’aucune version n’a pu proposer : retirée, elle ne retient plus le nettoyage du poste (V-01)', async () => {
    for (const abimee of ['', '{', '{"value":1}']) store.set(`${LEGACY_LOCAL_PREFIX}notes:p9`, abimee);
    expect(await readRecoveryCopy('notes:p9')).toBeNull();
    expect(calls.map((c) => c.method)).toEqual(['meetings.recovery']);
    expect(store.size).toBe(0);
  });

  it('espace fermé (lecture impossible) : l’ancienne copie est rendue et gardée', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}notes:p6`, JSON.stringify({ value: 'note', at: '2026-12-01T08:00:00.000Z' }));
    handler = async () => {
      throw new Error('Aucun espace ouvert');
    };
    expect(await readRecoveryCopy('notes:p6')).toEqual({ value: 'note', at: '2026-12-01T08:00:00.000Z' });
    expect(store.size).toBe(1);
  });

  it('toutes les anciennes copies de l’espace ouvert sont reprises dès qu’une saisie est affichée ; celle d’un autre espace reste', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}general:m7`, JSON.stringify({ value: 'affichée', at: '2026-12-01T08:00:00.000Z' }));
    store.set(`${LEGACY_LOCAL_PREFIX}notes:p7`, JSON.stringify({ value: 'jamais rouverte', at: '2026-12-01T08:00:00.000Z' }));
    store.set(`${LEGACY_LOCAL_PREFIX}minutes:autre-espace`, JSON.stringify({ value: '{}', at: '2026-12-01T08:00:00.000Z' }));
    handler = async (method, params) => {
      if (method === 'meetings.saveRecovery' && params.key === 'minutes:autre-espace') throw new Error('Réunion introuvable');
      return method === 'meetings.saveRecovery' ? { value: params.value, at: '2026-12-21T10:00:00.000Z' } : null;
    };
    await readRecoveryCopy('general:m7');
    await settle();
    await new Promise((r) => setTimeout(r, 10));
    expect([...store.keys()]).toEqual([`${LEGACY_LOCAL_PREFIX}minutes:autre-espace`]);
    expect(calls.filter((c) => c.method === 'meetings.saveRecovery').map((c) => c.params.key).sort()).toEqual(['general:m7', 'minutes:autre-espace', 'notes:p7']);
  });

  it('copie relue identique à la valeur enregistrée : retirée sans perdre une frappe tapée pendant la lecture', async () => {
    vi.useFakeTimers();
    writeRecoveryCopy('general:m8', 'frappe pendant la lecture');
    dropStoredCopy('general:m8');
    await vi.advanceTimersByTimeAsync(RECOVERY_WRITE_DELAY_MS);
    await settle();
    expect(calls.map((c) => c.params.value)).toEqual([null, 'frappe pendant la lecture']);
  });

  it('fermeture de la fenêtre : la copie en attente est écrite et la réponse attend la fin de l’écriture (course du 22/12)', async () => {
    let written = false;
    handler = async (method) => {
      if (method === 'meetings.saveRecovery') {
        await new Promise((r) => setTimeout(r, 30));
        written = true;
      }
      return null;
    };
    writeRecoveryCopy('general:m9', 'dernière frappe');
    await flushRecoveryCopiesAndWait();
    expect(written).toBe(true);
    expect(calls).toEqual([{ method: 'meetings.saveRecovery', params: { key: 'general:m9', value: 'dernière frappe' } }]);
  });
});

