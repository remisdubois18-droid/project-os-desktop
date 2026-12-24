/** Plan de l'équipe (D-558) dans la vraie application : lignes, glisser vers une personne, clavier, « Annuler », absence, autres projets. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

interface Item { id: string; ref: string; fields: Record<string, unknown> }

test('plan de l’équipe : une tâche change de personne et de jour, à la souris puis au clavier, et s’annule', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  // Lundi de la semaine en cours : la période affichée commence là.
  const j = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  // Tous les jours fériés retirés : l'essai compte pareil toute l'année.
  await appelPont(page, 'workcal.setPerson', { account: null, name: 'Nadia Benali', rhythms: [], off: [{ from: j(14), to: j(15), part: 'day' }], worked: [] });
  await appelPont(page, 'workcal.setTeam', { rhythm: null, rhythms: [], closed: [], worked: [{ from: j(0), to: j(27), part: 'day' }], alsaceMoselle: false, holidaysOff: [] });
  const projet = async (name: string, code: string) => (await appelPont<{ id: string }>(page, 'projects.create', { name, code, methodKey: 'builtin.simple', fields: {} })).id;
  const site = await projet('Nouveau site', 'SITE');
  const autre = await projet('Déménagement', 'DEM');
  const creer = (projectId: string, title: string, responsable: string, a: number, b: number) => appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { responsable, debut: j(a), echeance: j(b) } });
  const maquettes = await creer(site, 'Dessiner les maquettes', 'Camille Martin', 7, 9);
  await creer(site, 'Rédiger les textes', 'Nadia Benali', 7, 8);
  // Un parent d'un autre projet résume son sous-élément : il n'est pas compté en plus.
  const cartons = await creer(autre, 'Préparer les cartons', 'Nadia Benali', 8, 10);
  await appelPont(page, 'items.create', { projectId: autre, typeKey: 'action', parentId: cartons.id, title: 'Trier les archives', fields: { responsable: 'Nadia Benali', debut: j(8), echeance: j(10) } });
  const lire = async () => (await appelPont<Item>(page, 'items.get', { id: maquettes.id })).fields;

  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByTestId('planning-switch').getByText('Équipe', { exact: true }).click();
  const ligne = (nom: string) => page.getByRole('region', { name: nom, exact: true });
  const barre = page.locator(`.team-bar[data-item-ref="${maquettes.ref}"]`);
  await expect(ligne('Camille Martin').locator('.team-bar')).toHaveCount(1);
  await expect(ligne('Nadia Benali').locator('.is-absent')).toHaveCount(2);

  await test.step('glisser chez une autre personne, un jour plus tard', async () => {
    const piste = ligne('Nadia Benali').locator('.team-track');
    const [b, p] = [(await barre.boundingBox())!, (await piste.boundingBox())!];
    const jour = p.width / 28;
    await barre.dragTo(piste, { sourcePosition: { x: jour / 2, y: b.height / 2 }, targetPosition: { x: jour * 8.5, y: p.height - 4 } });
    await expect(ligne('Nadia Benali').locator('.team-bar')).toHaveCount(2);
    expect(await lire()).toMatchObject({ responsable: 'Nadia Benali', debut: j(8), echeance: j(10) });
    await page.getByTestId('calendar-move').getByRole('button', { name: 'Annuler' }).click();
    // Un geste commencé avant l'annonce du précédent est refusé : l'essai attend chaque annonce.
    await expect(page.getByTestId('calendar-move')).toContainText('Changement annulé.');
    await expect(ligne('Camille Martin').locator('.team-bar')).toHaveCount(1);
    expect(await lire()).toMatchObject({ responsable: 'Camille Martin', debut: j(7), echeance: j(9) });
  });
  await test.step('au clavier : un jour, puis la personne suivante ; la tâche garde le focus', async () => {
    await barre.focus();
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(async () => (await lire()).echeance).toBe(j(10));
    await expect(page.getByTestId('calendar-move')).toContainText(`${maquettes.ref} déplacé au`);
    await expect(barre).toBeFocused();
    await page.keyboard.press('Alt+ArrowDown');
    await expect(ligne('Nadia Benali').locator('.team-bar')).toHaveCount(2);
    await expect(barre).toBeFocused();
    expect(await lire()).toMatchObject({ responsable: 'Nadia Benali', echeance: j(10) });
    await expect(ligne('Nadia Benali')).toContainText('1 j à plusieurs tâches');
  });
  await test.step('les autres projets s’ajoutent, sans pouvoir être déplacés d’ici', async () => {
    await page.getByRole('checkbox', { name: 'Autres projets' }).check();
    await expect(ligne('Nadia Benali').locator('.team-bar.is-other')).toHaveCount(1);
    await expect(ligne('Nadia Benali').locator('.team-bar.is-other')).toContainText('Déménagement : Trier les archives');
    await expect(ligne('Nadia Benali')).toContainText('3 j à plusieurs tâches');
    await lisibleClairEtSombre(page, 'plan de l’équipe');
  });
  await test.step('une tâche qui n’a qu’un début change de personne, sans gagner de date', async () => {
    const releves = await appelPont<Item>(page, 'items.create', { projectId: site, typeKey: 'action', title: 'Faire les relevés', fields: { responsable: 'Camille Martin', debut: j(7) } });
    const debut = page.locator(`.team-bar[data-item-ref="${releves.ref}"]`);
    await debut.focus();
    await page.keyboard.press('Alt+ArrowDown');
    await expect.poll(async () => (await appelPont<Item>(page, 'items.get', { id: releves.id })).fields.responsable).toBe('Nadia Benali');
    expect((await appelPont<Item>(page, 'items.get', { id: releves.id })).fields.echeance ?? null).toBeNull();
    // Le geste est fini quand il est annoncé et que la barre, dans sa nouvelle ligne, a repris le focus : un geste plus tôt serait refusé.
    await expect(page.getByTestId('calendar-move')).toContainText(`${releves.ref} est maintenant à Nadia Benali.`);
    await expect(ligne('Nadia Benali').locator(`.team-bar[data-item-ref="${releves.ref}"]`)).toBeFocused();
    await page.keyboard.press('Alt+ArrowRight');
    await expect(page.getByTestId('calendar-move')).toContainText('n’a pas de date');
  });
  await app.close();
});
