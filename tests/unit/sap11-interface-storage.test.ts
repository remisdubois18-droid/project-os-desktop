/**
 * SAP-11 : reprise de ce que l'interface gardait sous `file:` (`src/main/interface-storage.ts`). Ordre des écritures joué sur deux
 * stockages en mémoire ; le parcours réel, profil d'avant compris, est dans `tests/e2e/sap11-interface-app.spec.ts`.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterAll, describe, expect, it, vi } from 'vitest';

/** Page factice de la reprise : `loadURL` ne répond jamais (`'bloquee'`) ou échoue ; ce qu'elle devient est relevé. */
const vue = vi.hoisted(() => ({ mode: 'bloquee' as 'bloquee' | 'echec', fermee: 0 }));
vi.mock('electron', () => ({
  WebContentsView: class {
    webContents = {
      setWindowOpenHandler: () => undefined,
      once: () => undefined,
      loadURL: () => (vue.mode === 'echec' ? Promise.reject(new Error('page refusée')) : new Promise(() => undefined)),
      isDestroyed: () => false,
      close: () => void vue.fermee++,
    };
  },
}));
import type { Session } from 'electron';
import { adoptFileStorage, adoptionDone, adoptStep, COPIED_MARK, hasBrowserStorage, ORIGIN_STATE_FILE, RECOVERY_PREFIX, type StoragePage } from '../../src/main/interface-storage';

/** `localStorage` d'une origine : clés en propriétés propres, méthodes héritées (comme dans le navigateur). */
class Store {
  [key: string]: unknown;
  getItem(k: string): string | null {
    return Object.hasOwn(this, k) ? (this[k] as string) : null;
  }
  setItem(k: string, v: string): void {
    this[k] = String(v);
  }
  removeItem(k: string): void {
    delete this[k];
  }
  clear(): void {
    for (const k of Object.keys(this)) delete this[k];
  }
}

function poste(old: Record<string, string>, zoom = 0) {
  const stores = { ancienne: Object.assign(new Store(), old), nouvelle: new Store() };
  const zooms = { ancienne: zoom, nouvelle: 0 };
  let here: 'ancienne' | 'nouvelle' = 'nouvelle';
  /** Rang des étapes de la reprise (ouverture, script, zoom écrit) ; `failAt` : l'étape où tout s'arrête. */
  const page = (failAt = Infinity): StoragePage => {
    const etape = () => {
      if (++p.etapes >= failAt) throw new Error('arrêt');
    };
    p.etapes = 0;
    return {
      open: async (origin) => {
        etape();
        here = origin;
      },
      run: async (script) => {
        etape();
        return runInNewContext(script, { localStorage: stores[here] });
      },
      zoom: () => zooms[here],
      setZoom: (level) => {
        etape();
        zooms[here] = level;
      },
    };
  };
  const p = { stores, zooms, page, etapes: 0 };
  return p;
}

const OLD = { 'projectos.ui.theme': 'sombre', 'project-os.meetings.unsaved.notes:p1': '{"value":"d\'hier « ligne\\u2028»","at":"2026-12-01"}' };

describe('reprise en deux lancements', () => {
  it('premier lancement : tout est copié, zoom compris, et rien n’est effacé ; second : l’ancien est effacé', async () => {
    const p = poste(OLD, 1.5);
    expect(await adoptStep(p.page())).toBe(false);
    expect({ ...p.stores.nouvelle }).toEqual({ ...OLD, [COPIED_MARK]: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect({ ...p.stores.ancienne }).toEqual(OLD);
    expect(p.zooms.nouvelle).toBe(1.5);
    // Entre-temps, l'interface efface une copie de secours et change le thème : la suite n'y revient pas.
    p.stores.nouvelle.removeItem('project-os.meetings.unsaved.notes:p1');
    p.stores.nouvelle.setItem('projectos.ui.theme', 'clair');
    expect(await adoptStep(p.page())).toBe(true);
    expect({ ...p.stores.nouvelle }).toEqual({ 'projectos.ui.theme': 'clair' });
    expect({ ...p.stores.ancienne }).toEqual({});
    expect(p.zooms).toEqual({ ancienne: 0, nouvelle: 1.5 });
  });

  it('copie perdue avant d’atteindre le disque (repère absent) : refaite, sans écraser une valeur déjà présente', async () => {
    const p = poste(OLD);
    p.stores.nouvelle.setItem('projectos.ui.theme', 'systeme');
    expect(await adoptStep(p.page())).toBe(false);
    expect(p.stores.nouvelle.getItem('projectos.ui.theme')).toBe('systeme');
    expect(p.stores.nouvelle.getItem('project-os.meetings.unsaved.notes:p1')).toBe(OLD['project-os.meetings.unsaved.notes:p1']);
  });

  it('arrêt à n’importe quelle étape : les valeurs restent dans au moins un des deux stockages, et la reprise aboutit ensuite', async () => {
    for (const lancement of [1, 2]) {
      // Nombre d'étapes d'un lancement complet : chacune est coupée à son tour.
      const temoin = poste(OLD, 1.5);
      for (let i = 0; i < lancement; i++) await adoptStep(temoin.page());
      expect(temoin.etapes).toBeGreaterThanOrEqual(7);
      for (let failAt = 1; failAt <= temoin.etapes; failAt++) {
        const p = poste(OLD, 1.5);
        if (lancement === 2) await adoptStep(p.page());
        await expect(adoptStep(p.page(failAt))).rejects.toThrow('arrêt');
        for (const [k, v] of Object.entries(OLD)) expect(p.stores.ancienne.getItem(k) ?? p.stores.nouvelle.getItem(k), `lancement ${lancement}, étape ${failAt}, ${k}`).toBe(v);
        for (let i = 0; i < 4 && !(await adoptStep(p.page())); i++);
        expect({ ...p.stores.nouvelle }).toEqual(OLD);
        expect({ ...p.stores.ancienne }).toEqual({});
        expect(p.zooms).toEqual({ ancienne: 0, nouvelle: 1.5 });
      }
    }
  });

  it('rien à reprendre : close au second lancement, quand le repère relu prouve que le stockage s’écrit', async () => {
    const p = poste({});
    expect(await adoptStep(p.page())).toBe(false);
    expect(await adoptStep(p.page())).toBe(true);
    expect({ ...p.stores.nouvelle }).toEqual({});
  });

  it('ancien stockage lu vide au premier passage (tenu par un autre programme) : repris au suivant, puis clos', async () => {
    const p = poste({});
    expect(await adoptStep(p.page())).toBe(false);
    Object.assign(p.stores.ancienne, OLD);
    expect(await adoptStep(p.page())).toBe(false);
    expect({ ...p.stores.nouvelle }).toMatchObject(OLD);
    expect({ ...p.stores.ancienne }).toEqual(OLD);
    expect(await adoptStep(p.page())).toBe(true);
    expect({ ...p.stores.nouvelle }).toEqual(OLD);
    expect({ ...p.stores.ancienne }).toEqual({});
  });

  it('version d’avant relancée entre les deux lancements : sa nouvelle copie de secours est reprise, pas effacée', async () => {
    const p = poste(OLD);
    await adoptStep(p.page());
    p.stores.ancienne.setItem('project-os.meetings.unsaved.notes:p2', 'saisie d’entre-deux');
    expect(await adoptStep(p.page())).toBe(false);
    expect(p.stores.nouvelle.getItem('project-os.meetings.unsaved.notes:p2')).toBe('saisie d’entre-deux');
    expect(await adoptStep(p.page())).toBe(true);
    expect({ ...p.stores.nouvelle }).toEqual({ ...OLD, 'project-os.meetings.unsaved.notes:p2': 'saisie d’entre-deux' });
  });

  it('même saisie poursuivie dans la version d’avant entre les deux lancements : la plus récente l’emporte, les préférences restent', async () => {
    const cle = 'project-os.meetings.unsaved.notes:p1';
    const p = poste(OLD);
    await adoptStep(p.page());
    p.stores.nouvelle.setItem('projectos.ui.theme', 'clair');
    p.stores.ancienne.setItem(cle, 'suite de la saisie');
    expect(await adoptStep(p.page())).toBe(false);
    expect(await adoptStep(p.page())).toBe(true);
    expect({ ...p.stores.nouvelle }).toEqual({ 'projectos.ui.theme': 'clair', [cle]: 'suite de la saisie' });
  });

  it('le préfixe des copies de secours est celui que l’interface relit', () => {
    expect(readFileSync('src/renderer/features/meetings/common.ts', 'utf8')).toContain(`LEGACY_LOCAL_PREFIX = '${RECOVERY_PREFIX}'`);
  });

  it('zoom déjà choisi dans la nouvelle interface : gardé', async () => {
    const p = poste(OLD, 1.5);
    p.zooms.nouvelle = -1;
    await adoptStep(p.page());
    expect(p.zooms.nouvelle).toBe(-1);
  });
});

describe('état gardé dans le profil', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-origine-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('profil neuf : reprise close sans ouvrir de page ; fichier abîmé : reprise à refaire', async () => {
    expect(hasBrowserStorage(dir)).toBe(false);
    expect(adoptionDone(dir)).toBe(false);
    const ses = { protocol: { handle: () => expect.unreachable('aucune page à ouvrir') } } as unknown as Session;
    await adoptFileStorage(ses, dir, dir, false);
    expect(adoptionDone(dir)).toBe(true);
    expect(readdirSync(dir)).toEqual([ORIGIN_STATE_FILE]);
    await adoptFileStorage(ses, dir, dir, true); // déjà close : aucune page
    for (const texte of ['', '{', '[]', 'null', '{"reprise":"copiee"}']) {
      writeFileSync(join(dir, ORIGIN_STATE_FILE), texte);
      expect(adoptionDone(dir), texte).toBe(false);
    }
  });

  it('page bloquée ou refusée : reprise remise au lancement suivant, page fermée, adresses rendues, démarrage libre', async () => {
    const profil = mkdtempSync(join(tmpdir(), 'pos-origine-'));
    const tenus = new Set<string>();
    const ses = { protocol: { handle: (s: string) => void tenus.add(s), unhandle: (s: string) => void tenus.delete(s) }, flushStorageData: () => undefined } as unknown as Session;
    const dit = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      for (const mode of ['bloquee', 'echec'] as const) {
        vue.mode = mode;
        vue.fermee = 0;
        const fin = adoptFileStorage(ses, profil, profil, true);
        expect([...tenus]).toEqual(['file', 'app']);
        await vi.advanceTimersByTimeAsync(mode === 'bloquee' ? 5_000 : 0);
        await fin;
        expect([vue.fermee, tenus.size, adoptionDone(profil)], mode).toEqual([1, 0, false]);
      }
      expect(dit).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
      dit.mockRestore();
      rmSync(profil, { recursive: true, force: true });
    }
  });
});
