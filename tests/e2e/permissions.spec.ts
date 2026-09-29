/**
 * Permissions du navigateur refusées par défaut à l'interface (revue du moment A des missions 2, A2-M-6) : ni
 * notifications, ni géolocalisation, ni micro ; l'application reste utilisable.
 */
import { expect, test } from '@playwright/test';
import { launch, sandbox } from './app';

test('aucune permission du navigateur accordée à l’interface', async () => {
  const { app, page } = await launch(sandbox());
  try {
    await expect(page.getByRole('heading').first()).toBeVisible();
    const states = await page.evaluate(async () => {
      const names = ['notifications', 'geolocation', 'microphone', 'camera'] as const;
      const out: Record<string, string> = {};
      for (const name of names) {
        try {
          const permissions = (navigator as unknown as { permissions: { query(d: { name: string }): Promise<{ state: string }> } }).permissions;
          out[name] = (await permissions.query({ name })).state;
        } catch (e) {
          out[name] = `erreur : ${(e as Error).name}`;
        }
      }
      try {
        const media = (navigator as unknown as { mediaDevices: { getUserMedia(c: { audio: boolean }): Promise<{ getTracks(): { stop(): void }[] }> } }).mediaDevices;
        const stream = await media.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        out.getUserMedia = 'accordé';
      } catch (e) {
        out.getUserMedia = (e as Error).name;
      }
      return out;
    });
    expect(states.notifications).toBe('denied');
    expect(states.geolocation).toBe('denied');
    expect(states.getUserMedia).not.toBe('accordé');
  } finally {
    await app.close();
  }
});

test('micro refusé sans capture armée, même avec une source audio disponible (P3-3)', async () => {
  const { app, page } = await launch(sandbox(), { fakeMedia: true });
  try {
    await expect(page.getByRole('heading').first()).toBeVisible();
    const result = await page.evaluate(async () => {
      try {
        const media = (navigator as unknown as { mediaDevices: { getUserMedia(c: { audio: boolean }): Promise<{ getTracks(): { stop(): void }[] }> } }).mediaDevices;
        const stream = await media.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        return 'accordé';
      } catch (e) {
        return (e as Error).name;
      }
    });
    expect(result).not.toBe('accordé');
  } finally {
    await app.close();
  }
});

test('politique de contenu de l’application construite : aucun cadre, aucune source de développement (ADRN8-15)', async () => {
  const { app, page } = await launch(sandbox());
  try {
    await expect(page.getByRole('heading').first()).toBeVisible();
    const csp = await page.evaluate(() => {
      const doc = (globalThis as unknown as { document: { querySelector(s: string): { getAttribute(n: string): string | null } | null } }).document;
      return doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '';
    });
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain("connect-src 'self';");
    expect(csp).not.toContain('localhost');
  } finally {
    await app.close();
  }
});
