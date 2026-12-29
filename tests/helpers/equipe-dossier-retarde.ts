/** Le dossier partagé, tel que le voit un ordinateur à qui les envois d'un autre ne sont pas encore arrivés. */
import { cpSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect } from 'vitest';
import { dossier, passage, soi, type Ordinateur } from './equipe-assemblee';

/** Sous Windows, l'antivirus ou l'indexation tient parfois un dossier un instant (EPERM) : reprises bornées, puis l'erreur d'origine. */
async function deplacer(ici: string, la: string): Promise<void> {
  for (let reste = 10; ; reste -= 1) {
    try {
      return renameSync(ici, la);
    } catch (e) {
      const passager = process.platform === 'win32' && ['EPERM', 'EBUSY', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '');
      if (!passager || reste === 0) throw e;
      await new Promise((suite) => setTimeout(suite, 300));
    }
  }
}

let cachettes = 0;
export async function sansLEnvoiDe(o: Ordinateur, fn: () => Promise<unknown>): Promise<void> {
  const id = soi(o).device_id;
  const caches = readdirSync(dossier, { recursive: true, withFileTypes: true })
    .filter((f) => f.isDirectory() && f.name === id)
    .map((f) => [join(f.parentPath, f.name), join(dirname(dossier), `cachette-${String((cachettes += 1))}`)] as const);
  expect(caches.length).toBeGreaterThan(0);
  for (const [ici, la] of caches) await deplacer(ici, la);
  await fn();
  for (const [ici, la] of caches) {
    cpSync(la, ici, { recursive: true, force: true });
    rmSync(la, { recursive: true, maxRetries: 5, retryDelay: 100 });
  }
}
export async function tours(n: number, ...qui: Ordinateur[]): Promise<void> {
  for (let i = 0; i < n; i += 1) for (const o of qui) await passage(o);
}
/** `*` : administrateur. */
export async function vue(o: Ordinateur): Promise<string> {
  const v = await o.call('team.overview');
  return v.kind === 'active' ? `${v.members.map((m) => m.name + (m.admin ? '*' : '')).sort().join(' ')}${v.disputes.length > 0 ? ' (à confirmer)' : ''}` : v.kind;
}
