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
  readRecoveryCopy,
  RECOVERY_WRITE_DELAY_MS,
  writeRecoveryCopy,
} from '../../src/renderer/features/meetings/common';
import { LEGACY_LOCAL_PREFIX, removeOldNote, takeOldNotes } from '../../src/renderer/components/old-meeting-notes';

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
        return { ok: false, error: { code: (e as { code?: string }).code ?? 'FORBIDDEN', message: (e as Error).message } };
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

  it('clé vide : retirée ; valeur illisible : jamais retirée sans la personne (V-01)', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}notes:p9`, '');
    expect(await readRecoveryCopy('notes:p9')).toBeNull();
    expect(store.size).toBe(0);
    store.set(`${LEGACY_LOCAL_PREFIX}notes:p9`, '{"value":1}');
    expect(await readRecoveryCopy('notes:p9')).toBeNull();
    expect(store.size).toBe(1);
  });

  it('espace fermé (lecture impossible) : l’ancienne copie est rendue et gardée', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}notes:p6`, JSON.stringify({ value: 'note', at: '2026-12-01T08:00:00.000Z' }));
    handler = async () => {
      throw new Error('Aucun espace ouvert');
    };
    expect(await readRecoveryCopy('notes:p6')).toEqual({ value: 'note', at: '2026-12-01T08:00:00.000Z' });
    expect(store.size).toBe(1);
  });

  it('ouverture d’un espace : ses anciennes notes sont reprises ; celles qu’il refuse sont rendues avec la raison, et restent', async () => {
    const garder = (key: string, value: string, jour: string) => store.set(LEGACY_LOCAL_PREFIX + key, JSON.stringify({ value, at: `2026-12-0${jour}T08:00:00.000Z` }));
    garder('general:m7', 'reprise', '1');
    garder('general:annulee', 'réunion annulée', '5');
    garder('minutes:close', '{"faits":"un","suites":"deux"}', '4');
    garder('notes:ailleurs', 'autre espace', '3');
    store.set(`${LEGACY_LOCAL_PREFIX}notes:abimee`, '{"value":"coup');
    const refus: Record<string, string> = { 'general:annulee': 'IMMUTABLE', 'minutes:close': 'FORBIDDEN', 'notes:ailleurs': 'NOT_FOUND' };
    handler = async (method, params) => {
      if (method !== 'meetings.saveRecovery') return null;
      if (refus[params.key]) throw Object.assign(new Error('refus'), { code: refus[params.key] });
      return { value: params.value, at: '2026-12-21T10:00:00.000Z' };
    };
    const left = await takeOldNotes();
    expect(left).toMatchObject([
      { key: 'notes:abimee', at: null, fields: [{ value: '{"value":"coup' }] },
      { key: 'notes:ailleurs', at: '2026-12-03T08:00:00.000Z', fields: [{ value: 'autre espace' }], why: expect.stringContaining('autre espace') },
      { key: 'minutes:close', fields: [{ value: 'un' }, { value: 'deux' }], why: expect.stringContaining('clôturé') },
      { key: 'general:annulee', fields: [{ value: 'réunion annulée' }], why: expect.stringContaining('annulée') },
    ]);
    expect([...store.keys()].sort()).toEqual(left.map((n) => LEGACY_LOCAL_PREFIX + n.key).sort());
    // Le geste de la personne ne retire que la note choisie.
    removeOldNote('minutes:close');
    expect((await takeOldNotes()).map((n) => n.key)).toEqual(['notes:abimee', 'notes:ailleurs', 'general:annulee']);
  });

  it('espace fermé ou repris ailleurs pendant la reprise : rien n’est proposé à la suppression, tout reste', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}general:m8`, JSON.stringify({ value: 'à reprendre plus tard', at: '2026-12-01T08:00:00.000Z' }));
    for (const code of ['WORKSPACE_NOT_OPEN', 'WORKSPACE_LOCKED', 'INTERNAL']) {
      handler = async () => {
        throw Object.assign(new Error('refus'), { code });
      };
      expect(await takeOldNotes(), code).toEqual([]);
      expect(store.size).toBe(1);
    }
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

