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
import { recoveredBodies } from '../../src/renderer/features/meetings/MinutesPanel';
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

  it('sans la moindre pause, la copie part quand même toutes les deux secondes (D-1261)', async () => {
    vi.useFakeTimers();
    for (let i = 1; i <= 50; i++) {
      writeRecoveryCopy('general:m1', 'x'.repeat(i));
      await vi.advanceTimersByTimeAsync(100);
    }
    const written = calls.map((c) => String((c.params as { value: string }).value).length);
    expect(written).toHaveLength(2);
    expect(written[0]).toBeLessThanOrEqual(21);
    expect(written[1]! - written[0]!).toBeLessThanOrEqual(21);
    await vi.advanceTimersByTimeAsync(RECOVERY_WRITE_DELAY_MS);
    expect(calls).toHaveLength(3);
    expect(calls[2]!.params).toEqual({ key: 'general:m1', value: 'x'.repeat(50) });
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
    handler = async (method, params) => (method === 'meetings.saveRecovery' ? { value: params.value, at: params.at } : null);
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

  it('copie déjà dans la base : identique, l’ancienne est retirée ; différente, les deux restent, celle de la base est proposée', async () => {
    const ancienne = { value: 'ancien', at: '2026-12-01T08:00:00.000Z' };
    for (const [value, at, proposee, reste] of [
      ['ancien', '2026-12-21T09:00:00.000Z', 'ancien', 0],
      ['récent', '2026-12-21T09:00:00.000Z', 'récent', 1],
      ['plus vieux', '2026-11-21T09:00:00.000Z', 'plus vieux', 1],
    ] as const) {
      calls.length = 0;
      store.set(`${LEGACY_LOCAL_PREFIX}general:m5`, JSON.stringify(ancienne));
      handler = async () => ({ value, at });
      expect((await readRecoveryCopy('general:m5'))?.value).toBe(proposee);
      expect(calls.map((c) => c.method)).toEqual(['meetings.recovery']);
      expect(store.size).toBe(reste);
      if (reste) expect(await takeOldNotes()).toMatchObject([{ why: expect.stringContaining('un autre texte') }]);
    }
  });

  it('écran de la réunion (saisie enregistrée, abandonnée ou écartée) : l’ancienne note que la base refuse n’est jamais retirée', async () => {
    store.set(`${LEGACY_LOCAL_PREFIX}minutes:m6`, JSON.stringify({ value: '{"disparue":"texte"}', at: '2026-12-01T08:00:00.000Z' }));
    handler = async (method) => (method === 'meetings.get' ? { minutesDraft: { sections: [{ key: 'faits', body: '' }] } } : null);
    // Partie que le compte rendu n'a plus : l'écran ne pourrait pas la proposer, la note n'est donc pas reprise.
    expect(await recoveredBodies('minutes:m6', { sections: [{ key: 'faits', body: '' }] } as never)).toBeNull();
    dropStoredCopy('minutes:m6');
    await clearRecoveryCopy('minutes:m6');
    expect(await takeOldNotes()).toMatchObject([{ key: 'minutes:m6', fields: [{ value: 'texte' }], why: expect.stringContaining('plus, ou pas encore') }]);
    // Partie retrouvée : reprise.
    handler = async (method, p) => (method === 'meetings.get' ? { minutesDraft: { sections: [{ key: 'disparue', body: '' }] } } : p.value ? { value: p.value, at: p.at } : null);
    expect(await takeOldNotes()).toEqual([]);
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
    garder('notes:ailleurs', 'autre Espace de travail', '3');
    store.set(`${LEGACY_LOCAL_PREFIX}notes:abimee`, '{"value":"coup');
    garder('general:ailleurs', 'réunion d’ailleurs', '6');
    garder('general:supprimee', 'réunion supprimée', '7');
    // Refus à l'écriture, ou dès la lecture (réunion supprimée ou inconnue).
    const refus: Record<string, string> = { 'general:annulee': 'IMMUTABLE', 'minutes:close': 'FORBIDDEN', 'notes:ailleurs': 'NOT_FOUND' };
    const lecture: Record<string, string> = { 'general:ailleurs': 'NOT_FOUND', 'general:supprimee': 'IMMUTABLE' };
    handler = async (method, params) => {
      if (method === 'meetings.get') return { minutesDraft: { sections: [{ key: 'faits' }, { key: 'suites' }] } };
      if (method === 'meetings.recovery' && lecture[params.key]) throw Object.assign(new Error('refus'), { code: lecture[params.key] });
      if (method !== 'meetings.saveRecovery') return null;
      if (refus[params.key]) throw Object.assign(new Error('refus'), { code: refus[params.key] });
      return { value: params.value, at: '2026-12-21T10:00:00.000Z' };
    };
    const left = await takeOldNotes();
    expect(left).toMatchObject([
      { key: 'notes:abimee', at: null, fields: [{ value: '{"value":"coup' }] },
      { key: 'notes:ailleurs', at: '2026-12-03T08:00:00.000Z', fields: [{ value: 'autre Espace de travail' }], why: expect.stringContaining('Son point de l’ordre du jour') },
      { key: 'minutes:close', fields: [{ value: 'un' }, { value: 'deux' }], why: expect.stringContaining('clôturé') },
      { key: 'general:annulee', fields: [{ value: 'réunion annulée' }], why: expect.stringContaining('annulée') },
      { key: 'general:ailleurs', why: expect.stringContaining('Sa réunion n’est pas dans cet Espace de travail') },
      { key: 'general:supprimee', why: expect.stringContaining('supprimée') },
    ]);
    expect([...store.keys()].sort()).toEqual(left.map((n) => LEGACY_LOCAL_PREFIX + n.key).sort());
    // Le geste de la personne ne retire que la note choisie.
    removeOldNote('minutes:close');
    expect((await takeOldNotes()).map((n) => n.key)).toEqual(['notes:abimee', 'notes:ailleurs', 'general:annulee', 'general:ailleurs', 'general:supprimee']);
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

