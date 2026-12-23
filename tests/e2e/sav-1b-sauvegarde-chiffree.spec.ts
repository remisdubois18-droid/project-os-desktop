/**
 * SAV-FINALISATION, T-D (SAV-1b-2 ; UC-03, REV-DE-2) — dans l'application de bureau réelle, une sauvegarde demandée par le
 * pont sans mot de passe est refusée en mots simples, sans rien écrire ; avec un mot de passe, elle réussit (chiffrée).
 * Les boutons de l'écran exigent déjà un mot de passe : ce parcours éprouve l'appel direct par le pont (`projectOs.invoke`),
 * le seul chemin par lequel une archive complète en clair pouvait encore être écrite.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

type Reponse = { ok: true; data: unknown } | { ok: false; error: { code: string; message: string } };

async function invoke(page: Page, method: string, params: unknown): Promise<Reponse> {
  return page.evaluate(
    async ([m, p]) => (await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never)) as never,
    [method, params] as const,
  );
}

test('pont : sauvegarde sans mot de passe refusée en mots simples, rien d’écrit ; avec mot de passe, sauvegarde chiffrée', async () => {
  const s = sandbox();
  const out = join(s.root, 'sorties');
  mkdirSync(out, { recursive: true });
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace chiffré');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace chiffré'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace chiffré');

    // Appel direct par le pont, sans mot de passe, vers un « .zip » : refusé, aucun fichier ni temporaire.
    const refus = await invoke(page, 'backup.create', { destination: join(out, 'x.zip') });
    expect(refus.ok).toBe(false);
    if (refus.ok) return;
    expect(refus.error.code).toBe('VALIDATION');
    expect(refus.error.message).toMatch(/^Une sauvegarde est toujours chiffrée/);
    expect(refus.error.message).toMatch(/mot de passe/);
    expect(refus.error.message).not.toMatch(/depth|desktop|profondeur|premier niveau|imbriqu|SEC-01|Error/i);
    expect(readdirSync(out)).toEqual([]);

    // Avec un mot de passe : la sauvegarde réussit, chiffrée.
    const ok = await invoke(page, 'backup.create', { destination: join(out, 'espace.posbackup'), password: 'mot-de-passe-d-essai' });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect((ok.data as { encrypted: boolean }).encrypted).toBe(true);
    expect(existsSync(join(out, 'espace.posbackup'))).toBe(true);
    expect(readdirSync(out)).toEqual(['espace.posbackup']);
  } finally {
    await app.close();
  }
});
