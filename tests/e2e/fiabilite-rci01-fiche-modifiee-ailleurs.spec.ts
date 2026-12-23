/**
 * RCI-01 (audit du 21/12/2026, chantier Fiabilité des données ; fiche à enregistrement automatique, D-478) — application assemblée. Une
 * fiche est ouverte pendant que le même élément change ailleurs. Attendu : la fiche n'envoie que le champ touché, l'échéance changée
 * ailleurs est montrée et gardée ; le même champ changé des deux côtés est nommé, rien n'est remplacé sans l'accord de la personne
 * (« Garder ma saisie » ou « Prendre la version à jour ») ; une écriture glissée juste avant l'envoi n'efface rien et ne fait rien perdre.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { attendreEnregistre, fermerFiche, phraseFiche, quitterChamp } from './helpers/fiche';
import { appelPont as api } from './helpers/pont';
import { tousLesProjets } from './helpers/projets-filtre';

interface ItemLite {
  id: string;
  rev: number;
  title: string;
  fields: Record<string, unknown>;
}

const lu = (page: Page, id: string) => api<ItemLite>(page, 'items.get', { id });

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
    await page.getByLabel('Nom de l’Espace de travail').fill('Fiche concurrente');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fiche'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await expect(nav).toBeVisible();
    const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
    const a1 = await api<ItemLite>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action suivie', fields: { echeance: '2027-01-10', priorite: 'normale' } });
    await rubrique(page, 'Projets');
    await tousLesProjets(page);
    await page.locator('.project-card', { hasText: 'Alpha' }).click();
    await ongletProjet(page, 'Actions');

    // 1. Sonde de l'audit : l'échéance change ailleurs pendant la frappe du titre ; seul le titre part.
    await page.getByRole('button', { name: 'Action suivie' }).click();
    const fiche = page.getByRole('dialog', { name: /A-1/ });
    const titre = fiche.locator('#item-title');
    const ailleurs = async (change: { title?: string; fields?: Record<string, unknown> }) => {
      const fresh = await api<ItemLite>(page, 'items.get', { id: a1.id });
      await api(page, 'items.update', { id: a1.id, rev: fresh.rev, ...change });
    };
    await titre.fill('Action suivie de près');
    await expect(phraseFiche(fiche)).toHaveAttribute('data-save-state', 'typing');
    await ailleurs({ fields: { echeance: '2027-02-28' } });
    // Le champ non touché montre la version à jour ; la saisie est gardée, aucun conflit.
    await expect(fiche.locator('#item-f-echeance')).toHaveValue('2027-02-28');
    await expect(titre).toHaveValue('Action suivie de près');
    await expect(titre).toBeFocused();
    const banner = fiche.getByTestId('item-changed-elsewhere');
    await expect(banner).toHaveCount(0);
    await shot(page, 'fiabilite-rci01-01-modifiee-ailleurs', { hideNotifications: true });
    await attendreEnregistre(fiche);
    expect(await lu(page, a1.id)).toMatchObject({ title: 'Action suivie de près', fields: { priorite: 'normale', echeance: '2027-02-28' } });
    const history = await api<{ changes?: { field: string; before: unknown; after: unknown }[] }[]>(page, 'history.list', { entityId: a1.id, limit: 10 });
    const echeanceChanges = history.flatMap((h) => h.changes ?? []).filter((c) => c.field === 'fields.echeance');
    // Une seule écriture de l'échéance : celle faite ailleurs ; la fiche ne l'a pas remise au 10/01/2027.
    expect(echeanceChanges.map((c) => c.after)).toEqual(['2027-02-28']);

    // 2. Même champ changé des deux côtés : conflit nommé, quitter le champ n'écrit rien ; les autres champs s'enregistrent toujours.
    await titre.fill('Titre de la fiche');
    await ailleurs({ title: 'Titre venu d’ailleurs' });
    await expect(banner.getByTestId('item-conflicts')).toContainText('Titre : version à jour « Titre venu d’ailleurs », votre saisie « Titre de la fiche »');
    await expect(titre).toBeFocused();
    await quitterChamp(fiche);
    await expect(phraseFiche(fiche)).toContainText('« Titre » a changé ailleurs');
    await fiche.locator('#item-f-priorite').selectOption('haute');
    await expect.poll(async () => (await lu(page, a1.id)).fields.priorite).toBe('haute');
    expect((await lu(page, a1.id)).title).toBe('Titre venu d’ailleurs');
    await expect(titre).toHaveValue('Titre de la fiche');
    await shot(page, 'fiabilite-rci01-02-conflit', { hideNotifications: true });
    await banner.getByRole('button', { name: 'Garder ma saisie : Titre' }).click();
    await attendreEnregistre(fiche);
    await expect(banner).toHaveCount(0);
    expect((await lu(page, a1.id)).title).toBe('Titre de la fiche');
    await titre.fill('Saisie à laisser');
    await ailleurs({ title: 'Titre final' });
    await banner.getByRole('button', { name: 'Prendre la version à jour : Titre' }).click();
    await expect(banner).toHaveCount(0);
    await expect(titre).toHaveValue('Titre final');
    expect((await lu(page, a1.id)).title).toBe('Titre final');

    // 3. Écriture ailleurs juste avant l'envoi, que la fiche n'a pas encore vue : la partie locale refuse (CONFLICT) ; la fiche se relit et
    // renvoie d'elle-même, sans toucher au champ changé ailleurs.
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
    await fiche.locator('#item-f-priorite').selectOption('basse');
    await attendreEnregistre(fiche);
    await expect(fiche.locator('#item-f-debut')).toHaveValue('2027-01-02');
    await fermerFiche(fiche);
    expect(await lu(page, a1.id)).toMatchObject({ title: 'Titre final', fields: { priorite: 'basse', echeance: '2027-02-28', debut: '2027-01-02' } });
    expect(natives, 'aucune boîte du système').toEqual([]);
  } finally {
    await app.close();
  }
});
