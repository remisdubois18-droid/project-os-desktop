/**
 * SEC-N01 (audit du 2026-12-16, D-396) : la fenêtre de l'application ne lit aucun fichier du poste hors du dossier de son
 * interface. Avant : `fetch`, `XMLHttpRequest` et `<img>` lisaient tout fichier local (la règle « 'self' » d'une page
 * `file:` couvre tout le schéma). Après : refus par le filtre de la session ; les fichiers de l'interface, eux, se lisent
 * toujours (écran, polices, images).
 */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, sandbox } from './app';

/** Image PNG de 1 × 1 point. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('la page ne lit aucun fichier hors de l’application ; ses propres fichiers se lisent', async () => {
  const s = sandbox();
  const secret = join(s.root, 'secret.txt');
  const image = join(s.root, 'image.png');
  writeFileSync(secret, 'contenu personnel');
  writeFileSync(image, PNG);
  const { app, page } = await launch(s);
  try {
    await expect(page).toHaveURL(/index\.html$/, { timeout: 15_000 });
    await expect(page.locator('#root')).not.toBeEmpty();
    const outside = { text: pathToFileURL(secret).href, image: pathToFileURL(image).href };
    const result = await page.evaluate(async ({ text, image: img }) => {
      const g = globalThis as unknown as {
        fetch(u: string): Promise<{ status: number; text(): Promise<string> }>;
        XMLHttpRequest: new () => { open(m: string, u: string): void; send(): void; onload: (() => void) | null; onerror: (() => void) | null; responseText: string; status: number };
        Image: new () => { src: string; onload: (() => void) | null; onerror: (() => void) | null; naturalWidth: number };
        location: { href: string };
      };
      const fetchOutside = await g.fetch(text).then((r) => r.text().then((t) => `lu ${r.status} ${t}`), (e: Error) => `refusé ${e.name}`);
      const xhrOutside = await new Promise<string>((done) => {
        const x = new g.XMLHttpRequest();
        x.open('GET', text);
        x.onload = () => done(`lu ${x.status} ${x.responseText}`);
        x.onerror = () => done('refusé');
        try {
          x.send();
        } catch (e) {
          done(`refusé ${(e as Error).name}`);
        }
      });
      const imgOutside = await new Promise<string>((done) => {
        const i = new g.Image();
        i.onload = () => done(`chargée ${i.naturalWidth}`);
        i.onerror = () => done('refusée');
        i.src = img;
      });
      // Fichier de l'interface elle-même : toujours lisible.
      const own = await g.fetch(g.location.href).then((r) => `lu ${r.status}`, (e: Error) => `refusé ${e.name}`);
      return { fetchOutside, xhrOutside, imgOutside, own };
    }, outside);
    expect(result.fetchOutside).toMatch(/^refusé/);
    expect(result.xhrOutside).toMatch(/^refusé/);
    expect(result.imgOutside).toBe('refusée');
    expect(result.own).toBe('lu 200');
    // Polices de l'interface chargées (fichiers du dossier de l'interface).
    const fonts = await page.evaluate(async () => {
      const d = (globalThis as unknown as { document: { fonts: { ready: Promise<unknown>; forEach(cb: (f: { family: string; status: string }) => void): void } } }).document;
      await d.fonts.ready;
      const out: string[] = [];
      d.fonts.forEach((f) => out.push(`${f.family}:${f.status}`));
      return out;
    });
    expect(fonts.some((f) => f.endsWith(':loaded')), fonts.join(', ')).toBe(true);
  } finally {
    await app.close();
  }
});
