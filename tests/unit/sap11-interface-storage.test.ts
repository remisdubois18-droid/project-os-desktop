/**
 * SAP-11 : reprise de ce que l'interface gardait sous `file:` (`src/main/interface-storage.ts`). Ordre des écritures joué sur deux
 * stockages en mémoire ; le parcours réel, profil d'avant compris, est dans `tests/e2e/sap11-interface-app.spec.ts`.
 */
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ WebContentsView: class {} }));
import type { Session } from 'electron';
import { adoptFileStorage, adoptionDone, adoptStep, COPIED_MARK, hasBrowserStorage, ORIGIN_STATE_FILE, type StoragePage } from '../../src/main/interface-storage';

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
  const page = (failAt = Infinity): StoragePage => {
    let n = 0;
    return {
      open: async (origin) => void (here = origin),
      run: async (script) => {
        if (++n >= failAt) throw new Error('arrêt');
        return runInNewContext(script, { localStorage: stores[here] });
      },
      zoom: () => zooms[here],
      setZoom: (level) => void (zooms[here] = level),
    };
  };
  return { stores, zooms, page };
}

const OLD = { 'projectos.ui.theme': 'sombre', 'project-os.meetings.unsaved.notes:p1': '{"value":"d\'hier « ligne\\u2028»","at":"2026-12-01"}' };

describe('reprise en deux lancements', () => {
  it('premier lancement : tout est copié, zoom compris, et rien n’est effacé ; second : l’ancien est effacé', async () => {
    const p = poste(OLD, 1.5);
    expect(await adoptStep(p.page())).toBe(false);
    expect({ ...p.stores.nouvelle }).toEqual({ ...OLD, [COPIED_MARK]: '1' });
    expect({ ...p.stores.ancienne }).toEqual(OLD);
    expect(p.zooms.nouvelle).toBe(1.5);
    // Entre-temps, l'interface efface une copie de secours et change le thème : la suite n'y revient pas.
    p.stores.nouvelle.removeItem('project-os.meetings.unsaved.notes:p1');
    p.stores.nouvelle.setItem('projectos.ui.theme', 'clair');
    expect(await adoptStep(p.page())).toBe(true);
    expect({ ...p.stores.nouvelle }).toEqual({ 'projectos.ui.theme': 'clair' });
    expect({ ...p.stores.ancienne }).toEqual({});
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
      for (let failAt = 1; failAt <= 4; failAt++) {
        const p = poste(OLD);
        if (lancement === 2) await adoptStep(p.page());
        await adoptStep(p.page(failAt)).catch(() => undefined);
        for (const [k, v] of Object.entries(OLD)) expect(p.stores.ancienne.getItem(k) ?? p.stores.nouvelle.getItem(k), `lancement ${lancement}, étape ${failAt}, ${k}`).toBe(v);
        for (let i = 0; i < 3 && !(await adoptStep(p.page())); i++);
        expect({ ...p.stores.nouvelle }).toEqual(OLD);
        expect({ ...p.stores.ancienne }).toEqual({});
      }
    }
  });

  it('rien à reprendre : close aussitôt, sans repère', async () => {
    const p = poste({});
    expect(await adoptStep(p.page())).toBe(true);
    expect({ ...p.stores.nouvelle }).toEqual({});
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
});
