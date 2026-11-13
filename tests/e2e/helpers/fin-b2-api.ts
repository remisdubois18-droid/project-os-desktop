/** FIN-B2 — appels de l'interface de programmation depuis l'essai, avec la réponse brute (refus compris). */
import { expect, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';

export interface Reply<T> {
  ok: boolean;
  data?: T;
  code?: string;
  message?: string;
  details?: unknown;
}

/** Rend la réponse sans lever : réussite ou refus du serveur. */
export async function call<T>(page: Page, method: string, params: unknown): Promise<Reply<T>> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      return r.ok ? { ok: true, data: r.data } : { ok: false, code: String(r.error.code), message: r.error.message, details: (r.error as { details?: unknown }).details };
    },
    [method, params] as const,
  ) as Promise<Reply<T>>;
}

export async function ok<T>(page: Page, method: string, params: unknown): Promise<T> {
  const r = await call<T>(page, method, params);
  if (!r.ok) throw new Error(`${method} : ${r.message}`);
  return r.data as T;
}

/** Exige un refus et rend son code et son message. */
export async function refused(page: Page, method: string, params: unknown): Promise<{ code: string; message: string; details: unknown }> {
  const r = await call(page, method, params);
  expect(r.ok, `${method} aurait dû être refusé`).toBe(false);
  return { code: r.code ?? '', message: r.message ?? '', details: r.details };
}
