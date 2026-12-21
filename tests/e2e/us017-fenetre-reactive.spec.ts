/**
 * US-017 (ARCH-01, D-331) — la fenêtre ne se fige plus pendant une requête longue : la partie locale (base, modules)
 * tourne dans un processus séparé ; le processus principal, qui fait vivre la fenêtre, reste libre.
 *
 * Banc de l'audit : 20 000 éléments (quatre imports de 5 000 lignes, chacun une seule requête longue), puis des
 * recherches globales sur l'espace entier. Pendant tout ce temps, la boucle du processus principal est mesurée par une
 * minuterie de 10 ms : aucun retard de plus de 100 ms n'est admis (critère d'acceptation d'US-017).
 *
 * Relevé du 14/12/2026 (session Cloud, Linux) : avant (main 1362ca83), la boucle restait bloquée de 1 à 2 s par import
 * et 886 ms par recherche ; après, moins de 20 ms. Les appels de l'essai ne rendent qu'un champ du résultat : un résultat
 * entier passerait par le protocole de Playwright, qui traverse le processus principal et fausserait la mesure.
 */
import { expect, test, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { appelPont } from './helpers/pont';

test.setTimeout(600_000);

/** Appel par le pont de l'écran ; seul un champ du résultat revient à l'essai. */
async function petit(page: Page, method: string, params: unknown, field: string): Promise<string> {
  return page.evaluate(
    async ([m, p, f]) => {
      const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await (bridge.invoke as (method: string, params: unknown) => Promise<{ ok: boolean; data?: Record<string, unknown>; error?: { message: string } }>)(m as string, p);
      if (!r.ok) throw new Error(`${m as string} : ${r.error?.message ?? 'refusé'}`);
      return String(r.data?.[f as string]);
    },
    [method, params, field] as const,
  );
}

test('banc 20 000 éléments : imports et recherches longs, boucle du processus principal jamais bloquée plus de 100 ms', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    // Processus séparé présent, sous son nom (relevés d'Electron).
    const names = await app.evaluate(({ app: a }) => a.getAppMetrics().map((m) => `${m.type}:${m.name ?? ''}`));
    expect(names).toContain('Utility:Project OS — partie locale');

    await appelPont(page, 'workspace.create', { directory: join(s.workspaces, 'Banc'), name: 'Banc', password: 'essai-chiffrement' });
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Banc', methodKey: 'builtin.simple', fields: {} })).id;

    // Mesure de la boucle du processus principal : retard de chaque tour d'une minuterie de 10 ms.
    await app.evaluate(() => {
      const g = globalThis as unknown as { __lag: { max: number; ticks: number }; __lagTimer: NodeJS.Timeout };
      g.__lag = { max: 0, ticks: 0 };
      let last = performance.now();
      g.__lagTimer = setInterval(() => {
        const now = performance.now();
        g.__lag.max = Math.max(g.__lag.max, now - last - 10);
        g.__lag.ticks++;
        last = now;
      }, 10);
    });

    const durations: number[] = [];
    for (let lot = 0; lot < 4; lot++) {
      const path = join(s.root, `lot-${lot}.csv`);
      const rows = Array.from({ length: 5000 }, (_, i) => `Carte ${lot * 5000 + i} rapport budget comité ${i % 97}`);
      writeFileSync(path, ['Titre', ...rows].join('\n') + '\n');
      const t0 = Date.now();
      // Empreinte seule rendue à l'essai : l'aperçu entier (2,4 Mo) passerait par le protocole de Playwright, qui traverse
      // le processus principal et fausserait la mesure (artefact de l'essai, pas du produit).
      const preview = { fingerprint: await petit(page, 'imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' }, 'fingerprint') };
      await petit(page, 'imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: preview.fingerprint }, 'id');
      durations.push(Date.now() - t0);
    }
    for (const query of ['rapport', 'comité 42', 'budget carte', 'Carte 19999']) {
      const t0 = Date.now();
      await petit(page, 'search.run', { query, limit: 100 }, 'total');
      durations.push(Date.now() - t0);
    }
    const lag = await app.evaluate(() => {
      const g = globalThis as unknown as { __lag: { max: number; ticks: number }; __lagTimer: NodeJS.Timeout };
      clearInterval(g.__lagTimer);
      return g.__lag;
    });
    console.log(`US-017 : durées des requêtes (ms) ${durations.join(', ')} ; retard maximal de la boucle principale ${Math.round(lag.max)} ms sur ${lag.ticks} tours.`);
    // Le banc est bien long (sinon la mesure ne prouverait rien)…
    expect(Math.max(...durations)).toBeGreaterThan(300);
    // … et la fenêtre n'a jamais attendu plus de 100 ms.
    expect(lag.ticks).toBeGreaterThan(100);
    expect(lag.max).toBeLessThan(100);
    // L'interface répond toujours.
    await expect(page.locator('body')).toBeVisible();
  } finally {
    await app.close();
    rmSync(s.root, { recursive: true, force: true });
  }
});
