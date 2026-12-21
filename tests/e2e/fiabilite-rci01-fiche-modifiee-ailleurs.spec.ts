/**
 * RCI-01 (audit du 21/12/2026, chantier Fiabilité des données) — application assemblée. Rejoue la sonde de l'audit : la fiche d'une
 * action est ouverte, la priorité y est changée, l'échéance est changée ailleurs pendant la saisie (autre écriture, révision 2),
 * puis « Enregistrer ». Avant : la fiche renvoyait sa copie ancienne avec la nouvelle révision et l'échéance revenait au 10/01/2027,
 * sans avertissement. Attendu : un bandeau dit que l'élément a changé ailleurs, l'échéance à jour est montrée et gardée, seule la
 * priorité est enregistrée. Puis le même champ changé des deux côtés : le conflit est nommé, « Revoir la fiche » n'écrit rien,
 * « Enregistrer ma saisie » remplace la valeur en connaissance de cause.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { appelPont as api } from './helpers/pont';
import { tousLesProjets } from './helpers/projets-filtre';

interface ItemLite {
  id: string;
  rev: number;
  fields: Record<string, unknown>;
}

const fields = async (page: Page, id: string) => (await api<ItemLite>(page, 'items.get', { id })).fields;

test('RCI-01 : une modification faite ailleurs pendant la saisie n’est plus écrasée sans avertir', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  try {
    await page.getByLabel('Nom de l’espace').fill('Fiche concurrente');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Fiche'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await expect(nav).toBeVisible();
    const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
    const a1 = await api<ItemLite>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action suivie', fields: { echeance: '2027-01-10', priorite: 'normale' } });
    await rubrique(page, 'Projets');
    await tousLesProjets(page);
    await page.locator('.project-card', { hasText: 'Alpha' }).click();
    await ongletProjet(page, 'Actions');

    // 1. Sonde de l'audit : priorité changée dans la fiche, échéance changée ailleurs, « Enregistrer ».
    await page.getByRole('button', { name: 'Action suivie' }).click();
    const fiche = page.getByRole('dialog', { name: /A-1/ });
    await fiche.locator('#item-f-priorite').selectOption('haute');
    await expect(fiche.getByTestId('item-save-state')).toHaveText('Modifications non enregistrées');
    await expect(fiche.getByTestId('item-changed-elsewhere')).toHaveCount(0);
    const fresh = await api<ItemLite>(page, 'items.get', { id: a1.id });
    await api(page, 'items.update', { id: a1.id, rev: fresh.rev, fields: { echeance: '2027-02-28' } });
    const banner = fiche.getByTestId('item-changed-elsewhere');
    await expect(banner).toContainText('Cet élément a été modifié ailleurs pendant votre saisie.');
    await expect(banner.getByTestId('item-conflicts')).toHaveCount(0);
    // Le champ non touché montre la version à jour ; la saisie est gardée.
    await expect(fiche.locator('#item-f-echeance')).toHaveValue('2027-02-28');
    await expect(fiche.locator('#item-f-priorite')).toHaveValue('haute');
    await shot(page, 'fiabilite-rci01-01-modifiee-ailleurs', { hideNotifications: true });
    await fiche.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(fiche).toBeHidden();
    expect(await fields(page, a1.id)).toMatchObject({ priorite: 'haute', echeance: '2027-02-28' });
    const history = await api<{ changes?: { field: string; before: unknown; after: unknown }[] }[]>(page, 'history.list', { entityId: a1.id, limit: 10 });
    const echeanceChanges = history.flatMap((h) => h.changes ?? []).filter((c) => c.field === 'fields.echeance');
    // Une seule écriture de l'échéance : celle faite ailleurs ; la fiche ne l'a pas remise au 10/01/2027.
    expect(echeanceChanges.map((c) => c.after)).toEqual(['2027-02-28']);

    // 2. Même champ changé des deux côtés : conflit nommé, « Revoir la fiche » n'écrit rien, « Enregistrer ma saisie » remplace.
    await page.getByRole('button', { name: 'Action suivie' }).click();
    await expect(fiche.locator('#item-f-echeance')).toHaveValue('2027-02-28');
    await fiche.locator('#item-f-echeance').fill('2027-03-15');
    const again = await api<ItemLite>(page, 'items.get', { id: a1.id });
    await api(page, 'items.update', { id: a1.id, rev: again.rev, fields: { echeance: '2027-04-01' } });
    await expect(banner.getByTestId('item-conflicts')).toHaveText('Échéance : version à jour « 01/04/2027 », votre saisie « 15/03/2027 »');
    await expect(fiche.locator('#item-f-echeance')).toHaveValue('2027-03-15');
    await shot(page, 'fiabilite-rci01-02-conflit', { hideNotifications: true });
    await fiche.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const confirm = page.getByRole('dialog', { name: 'Remplacer une modification faite ailleurs ?' });
    await expect(confirm).toContainText('Échéance : version à jour « 01/04/2027 », votre saisie « 15/03/2027 »');
    await confirm.getByRole('button', { name: 'Revoir la fiche' }).click();
    await expect(confirm).toBeHidden();
    await expect(fiche).toBeVisible();
    expect(await fields(page, a1.id)).toMatchObject({ echeance: '2027-04-01' });
    await fiche.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await confirm.getByRole('button', { name: 'Enregistrer ma saisie' }).click();
    await expect(fiche).toBeHidden();
    expect(await fields(page, a1.id)).toMatchObject({ priorite: 'haute', echeance: '2027-03-15' });

    // 3. Écriture ailleurs juste avant l'envoi, que la fiche n'a pas encore vue : refus de la partie locale (CONFLICT), message
    // clair, saisie gardée ; la fiche se relit et le second « Enregistrer » passe.
    await page.getByRole('button', { name: 'Action suivie' }).click();
    await fiche.locator('#item-f-priorite').selectOption('basse');
    await app.evaluate(({ ipcMain }, channel) => {
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
      const original = handlers.get(channel)!;
      ipcMain.removeHandler(channel);
      let once = true;
      ipcMain.handle(channel, async (event, payload: { method?: string; params?: { id: string; rev: number } }) => {
        if (once && payload?.method === 'items.update') {
          once = false;
          // Autre écriture glissée juste avant celle de la fiche (même élément, autre champ).
          await original(event, { ...payload, params: { id: payload.params!.id, rev: payload.params!.rev, fields: { debut: '2027-01-02' } } });
        }
        return original(event, payload);
      });
    }, IPC_INVOKE_CHANNEL);
    await fiche.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(fiche.getByRole('alert').first()).toContainText('Cet élément venait d’être modifié ailleurs');
    await expect(fiche.locator('#item-f-priorite')).toHaveValue('basse');
    await expect(fiche.locator('#item-f-debut')).toHaveValue('2027-01-02');
    await fiche.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(fiche).toBeHidden();
    expect(await fields(page, a1.id)).toMatchObject({ priorite: 'basse', echeance: '2027-03-15', debut: '2027-01-02' });
    expect(natives, 'aucune boîte du système').toEqual([]);
  } finally {
    await app.close();
  }
});
