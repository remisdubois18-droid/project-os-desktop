/**
 * Appel d'une méthode de l'API du produit par le pont de l'application (`window.projectOs`), depuis une page Playwright.
 * Renvoie les données ; un refus du produit fait échouer l'appel avec son message.
 */
import type { Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';

export async function appelPont<T = unknown>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await (bridge.invoke as (method: string, params: unknown) => Promise<{ ok: boolean; data?: unknown; error?: { message: string } }>)(m as string, p);
      if (!r.ok) throw new Error(`${m as string} : ${r.error?.message ?? 'refusé'}`);
      return r.data;
    },
    [method, params] as const,
  ) as Promise<T>;
}
