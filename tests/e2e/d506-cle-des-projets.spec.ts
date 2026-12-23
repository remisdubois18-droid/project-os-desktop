/**
 * D-506 : « Renouveler aussi la clé » change la clé des projets rangés dans leur dossier, dans l'application assemblée. Deux projets, dont un
 * partagé et un au dossier absent. Un dossier local tient lieu de partage : aucun vrai serveur n'est essayé ici.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const [PASSWORD, NEXT, SHARED, AGAIN] = ['un', 'deux', 'trois', 'quatre'].map((x) => `valeur d essai numero ${x}`) as [string, string, string, string];

async function api<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}
const copied = (page: Page, projectId: string) => expect.poll(async () => (await api<{ status: string }>(page, 'projectcopy.update', { projectId })).status, { timeout: 60_000 }).toBe('upToDate');
/** Le fichier de clé posé dans le dossier : son numéro de clé, et s'il porte un mot de passe. */
const keyIn = (folder: string) => {
  const dir = join(folder, '.project-os');
  const name = readdirSync(dir).find((n) => /^cle-[0-9a-f-]+\.json$/.test(n))!;
  const file = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { keyId: string; envelopes: { password?: unknown } };
  return { keyId: file.keyId, shared: !!file.envelopes.password };
};

test('clé renouvelée : projets nommés avant, dossier absent nommé puis mis à jour, nouveau mot de passe demandé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const folders = { École: join(s.root, 'entreprise', 'École'), Structure: join(s.root, 'entreprise', 'Structure') };
  const away = `${folders.Structure}-debranche`;
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Travaux');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'travaux'));
    await page.locator('#ws-password').fill(PASSWORD);
    await page.locator('#ws-password2').fill(PASSWORD);
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Travaux');
    await ensureTestVault(page);
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const ids: Record<string, string> = {};
    for (const [name, folderPath] of Object.entries(folders)) {
      mkdirSync(folderPath, { recursive: true });
      const { id } = await api<{ id: string }>(page, 'projects.create', { name, code: name === 'École' ? 'ECO' : 'MAI', methodKey: 'test.documents' });
      ids[name] = id;
      await api(page, 'items.create', { projectId: id, typeKey: 'action', title: `Réserver la salle ${name}` });
      await api(page, 'projectfolder.move', { projectId: id, folderPath });
      await copied(page, id);
    }
    await api(page, 'projectcopy.setPassword', { projectId: ids.École, password: SHARED });
    const before = { École: keyIn(folders.École), Structure: keyIn(folders.Structure) };
    expect(before.École.shared).toBe(true);
    renameSync(folders.Structure, away);

    // 1. La case dit ce qui change, avec le nom du projet qui perd son mot de passe.
    await rubrique(page, 'Coffre à mots de passe');
    const panel = page.locator('[data-encryption-panel]');
    await expect(panel.getByTestId('project-keys-notice')).toHaveCount(0);
    await panel.getByLabel('Renouveler aussi la clé (plus long)').check();
    const notice = panel.getByTestId('project-keys-notice');
    await expect(notice).toContainText('n’ouvrira pas leurs prochaines copies');
    await expect(notice).toContainText('Ce projet n’aura plus de mot de passe');
    await expect(notice.getByRole('listitem')).toHaveText(['École']);
    await expect(notice).toContainText('Les copies déjà faites restent lisibles');
    await panel.getByLabel('Mot de passe actuel').fill(PASSWORD);
    await panel.getByLabel('Nouveau mot de passe').fill(NEXT);
    await panel.getByLabel('Confirmer le mot de passe').fill(NEXT);
    await notice.scrollIntoViewIfNeeded();
    await shot(page, 'd506-avant-de-renouveler');
    await panel.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expect(page.getByText('Mot de passe de l’Espace de travail changé et clé renouvelée.')).toBeVisible({ timeout: 60_000 });

    // 2. Un dossier est fait ; l'absent est nommé, jamais annoncé fait.
    const follow = page.getByTestId('project-keys-follow-up');
    await expect(follow).toContainText('Clé changée dans 1 dossier sur 2', { timeout: 60_000 });
    await expect(follow.getByRole('listitem').filter({ hasText: 'Structure' })).toContainText(/absent|introuvable|trouv/i);
    await expect(follow).toContainText('Mot de passe disparu');
    await follow.scrollIntoViewIfNeeded();
    await shot(page, 'd506-suivi');
    expect(keyIn(folders.École).keyId).not.toBe(before.École.keyId);
    expect(keyIn(folders.École).shared).toBe(false);
    expect(keyIn(away)).toEqual(before.Structure);

    // 3. Le dossier revient : il suit.
    renameSync(away, folders.Structure);
    await copied(page, ids.Structure!);
    expect(keyIn(folders.Structure).keyId).not.toBe(before.Structure.keyId);
    await expect(follow).not.toContainText('sur 2', { timeout: 30_000 });

    // 4. La Fiche projet demande un nouveau mot de passe ; une fois choisi, plus rien n'est signalé.
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'École');
    await ongletProjet(page, 'Fiche projet');
    const dropped = page.getByTestId('project-password-dropped');
    await expect(dropped).toBeVisible();
    await dropped.scrollIntoViewIfNeeded();
    await shot(page, 'd506-fiche-projet');
    await dropped.getByRole('button', { name: 'Choisir un nouveau mot de passe…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Partager ce projet' });
    await dialog.getByLabel('Nouveau mot de passe du projet').fill(AGAIN);
    await dialog.getByLabel('Confirmation').fill(AGAIN);
    await dialog.getByRole('button', { name: 'Mettre ce mot de passe' }).click();
    await expect(dialog.getByTestId('share-project-done')).toContainText('Le mot de passe du projet est en place');
    await dialog.getByRole('button', { name: 'Fermer' }).last().click();
    await expect(dropped).toHaveCount(0);
    expect(keyIn(folders.École).shared).toBe(true);
    await rubrique(page, 'Coffre à mots de passe');
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('project-keys-follow-up')).toHaveCount(0);
  } finally {
    await app.close().catch(() => undefined);
  }
});
