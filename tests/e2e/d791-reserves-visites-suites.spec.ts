/**
 * D-791 à D-794 (UC-15, UC-16, UC-20, UC-22) dans l'application assemblée, méthode « par phases » : une réserve se note depuis la visite, se place
 * sur le plan, se lève ; le compte rendu part en PDF avec sa photo ; la clôture garde les suites cochées, qui se modifient et se rappellent encore.
 * Second essai : le Studio ajoute les deux rubriques à une méthode qui ne les a pas.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { fileLink } from '../../src/core/domain/link-fields';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

const api = <T,>(page: Page, method: string, params: unknown = {}): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;

async function espace(page: Page, dossier: string, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(dossier, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

const enregistrerSous = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);

test('de la visite à la clôture : réserve placée, levée, compte rendu, suites encore vivantes', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'plan.pdf'), makePdf(2));
  writeFileSync(join(dir, 'joint.png'), makePng(900, 600));
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Travaux');
  const today = isoToday();
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Rénover la salle', methodKey: 'builtin.phases', methodVersion: '1.16.0' });
  const make = (typeKey: string, title: string, fields: object = {}) => api<Item>(page, 'items.create', { projectId, typeKey, title, fields });
  const get = (id: string) => api<Item>(page, 'items.get', { id });
  await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'plan.pdf'), title: 'Plan de la salle' });
  const visite = await make('visite', 'Visite de réception', { date_visite: today, lieu: 'Salle 12' });
  const joint = await make('reserve', 'Joint à refaire', { visite: visite.id, lieu: 'Salle 12', suivi_par: 'Alix Martin', echeance: addDays(today, -3) });
  const piece = (await api<{ files: { id: string; fileName: string }[] }>(page, 'cardfile.add', { itemId: joint.id, sourcePath: join(dir, 'joint.png') })).files[0]!;
  await api(page, 'items.update', { id: joint.id, rev: (await get(joint.id)).rev, fields: { photos: [fileLink(piece.id, 'joint.png')] } });
  const porte = await make('reserve', 'Porte voilée', { echeance: addDays(today, 20) });
  await make('marche', 'Entretien des portes', { date_fin: addDays(today, 200) });
  await make('facture', 'Reprise du mur', { montant: 900, date_echeance: addDays(today, 30) });

  await ouvrirProjet(page, 'Rénover la salle');
  await ongletProjet(page, 'Réserves et visites', { exact: true });
  const dialog = page.getByRole('dialog');
  const row = page.locator(`[data-reserve="${joint.ref}"]`);
  await expect(row).toContainText('Alix Martin');
  await expect(row.getByRole('img', { name: /joint\.png/ })).toBeVisible();

  await test.step('une réserve notée depuis la visite', async () => {
    await page.getByRole('tab', { name: /^Visites/ }).click();
    await shot(page, 'd791-01-visites');
    await page.getByRole('button', { name: `Noter une réserve vue à ${visite.ref}` }).click();
    await dialog.getByLabel('Titre').fill('Peinture à reprendre');
    await shot(page, 'd791-02-noter');
    await dialog.getByRole('button', { name: 'Créer', exact: true }).click();
    await expect(page.locator(`[data-visit="${visite.ref}"]`)).toContainText('dont 2 à lever');
    const neuve = (await api<Item[]>(page, 'items.list', { projectId, typeKeys: ['reserve'] })).find((i) => i.title === 'Peinture à reprendre')!;
    expect(neuve.fields).toMatchObject({ visite: visite.id, lieu: 'Salle 12' });
  });

  await test.step('placée sur le plan', async () => {
    if (await dialog.isVisible()) await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: /^Réserves \(/ }).click();
    await row.getByRole('button', { name: `Placer sur le plan : ${joint.ref}` }).click();
    const cible = dialog.getByTestId('place-target');
    await cible.scrollIntoViewIfNeeded();
    const box = (await cible.boundingBox())!;
    await cible.click({ position: { x: box.width * 0.4, y: box.height * 0.2 } });
    await expect(dialog.getByText('Endroit choisi : page 1.')).toBeVisible();
    await shot(page, 'd792-01-plan');
    await dialog.getByRole('button', { name: 'Enregistrer l’endroit' }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText('Sur le plan, page 1');
    expect((await get(joint.id)).fields.endroit_plan).toMatch(/^Page 1, 40(,\d)?\s% depuis la gauche, (19,9|20|20,1)\s% depuis le haut \([A-Z]+-1, version 1\)$/);
    await row.getByRole('button', { name: `Voir sur le plan : ${joint.ref}` }).click();
    await expect(dialog.locator('[data-place]')).toHaveCount(1);
    await shot(page, 'd792-02-voir');
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await shot(page, 'd791-03-reserves');
    await lisibleClairEtSombre(page, 'Réserves');
  });

  await test.step('compte rendu en PDF', async () => {
    await page.getByRole('tab', { name: /^Visites/ }).click();
    await lisibleClairEtSombre(page, 'Visites');
    const cible = join(dir, 'compte-rendu.pdf');
    await enregistrerSous(app, cible);
    await page.getByRole('button', { name: `Compte rendu de ${visite.ref}` }).click();
    await shot(page, 'd792-03-compte-rendu');
    await page.locator(`[data-export-submit="visit-${visite.ref}"]`).click();
    await expect(page.locator(`[data-export-close="visit-${visite.ref}"]`)).toBeVisible({ timeout: 30_000 });
    expect(existsSync(cible) && readFileSync(cible).subarray(0, 5).toString()).toBe('%PDF-');
    expect(readFileSync(cible).includes('/Image')).toBe(true);
    if (process.env.POS_KEEP_PDF) writeFileSync(process.env.POS_KEEP_PDF, readFileSync(cible));
    await page.locator(`[data-export-close="visit-${visite.ref}"]`).click();
  });

  await test.step('levée d’un clic, avec sa date', async () => {
    await page.getByRole('tab', { name: /^Réserves \(/ }).click();
    await row.getByRole('button', { name: `Lever ${joint.ref}` }).click();
    await expect(dialog.getByLabel('Levée le')).toHaveValue(today);
    // Un jour d'avant la visite se dit, sans rien bloquer (D-1259).
    await expect(dialog.locator('[data-early-lift]')).toBeHidden();
    await dialog.getByLabel('Levée le').fill('2020-01-01');
    await expect(dialog.locator('[data-early-lift]')).toContainText('Vérifiez la date');
    await dialog.getByLabel('Levée le').fill(today);
    await expect(dialog.locator('[data-early-lift]')).toBeHidden();
    await dialog.getByLabel('Commentaire').fill('Joint refait, vu sur place');
    await shot(page, 'd791-04-lever');
    await dialog.getByRole('button', { name: 'Lever la réserve' }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toHaveCount(0);
    expect((await get(joint.id)).fields.levee_le).toBe(today);
  });

  await test.step('encart du tableau de bord', async () => {
    await ongletProjet(page, 'Tableau de bord');
    await page.getByText(/^Voir le détail \(/).click();
    const card = page.locator('[data-cockpit="reserves"]');
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    await shot(page, 'd791-05-encart');
  });

  await test.step('clôture : les lignes cochées deviennent des suites, reliées à leur origine', async () => {
    await ongletProjet(page, 'Fiche projet');
    await page.locator('.closure-panel').getByRole('button', { name: 'Clôturer le projet…' }).click();
    const picker = dialog.getByTestId('closure-followups');
    await expect(picker.locator('[data-followup]')).toHaveCount(4);
    // Une facture encore à payer se garde aussi, à son échéance (D-1411).
    await expect(picker.getByLabel('Échéance : Facture à payer : Reprise du mur')).toHaveValue(addDays(today, 30));
    await picker.locator('[data-followup="reserve"]').filter({ hasText: 'Peinture' }).getByRole('checkbox').uncheck();
    await picker.getByLabel('Un résultat à mesurer plus tard').check();
    await picker.getByLabel('Échéance du résultat à mesurer').fill(addDays(today, 180));
    await picker.scrollIntoViewIfNeeded();
    await shot(page, 'd793-01-cloture');
    await dialog.locator('textarea').last().fill('Travaux reçus.');
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(dialog).toBeHidden();
    const suites = await api<Item[]>(page, 'items.list', { projectId, typeKeys: ['suite'] });
    expect(suites).toHaveLength(4);
    expect(suites.find((i) => i.title === 'Facture à payer : Reprise du mur')!.fields.detail).toMatch(/Reste à payer : 900,00\s€\.$/);
    const links = await api<Link[]>(page, 'links.list', { projectId, kind: 'relates' });
    expect(links.some((l) => l.toId === porte.id && suites.some((x) => x.id === l.fromId))).toBe(true);
  });

  await test.step('projet clôturé : les suites s’ajoutent, se modifient, se terminent et se rappellent', async () => {
    await ongletProjet(page, 'Suites du projet', { exact: true });
    await page.getByRole('button', { name: '+ Suite' }).click();
    await dialog.getByLabel('À suivre').fill('Relancer l’assurance');
    await dialog.getByLabel('Échéance').fill(addDays(today, -2));
    await shot(page, 'd794-01-ajouter');
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(dialog).toBeHidden();
    await shot(page, 'd794-02-suites');
    await lisibleClairEtSombre(page, 'Suites du projet');
    await page.getByTestId('reminders-button').click();
    await expect(page.getByTestId('reminders-panel')).toContainText('Relancer l’assurance');
    await expect(page.getByTestId('reminders-panel')).toContainText('Porte voilée');
    await shot(page, 'd794-03-rappels');
    await page.keyboard.press('Escape');
    const ligne = page.locator('[data-followup]').filter({ hasText: 'Relancer l’assurance' });
    await ligne.getByRole('button', { name: /^Terminer/ }).click();
    await dialog.getByRole('textbox').fill('Attestation reçue');
    await dialog.getByRole('button', { name: 'Terminer', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Terminées ou sans suite (1)')).toBeVisible();
    await ongletProjet(page, 'Réserves et visites', { exact: true });
    await expect(page.getByRole('button', { name: /^Lever/ })).toHaveCount(0);
  });
  await app.close();
});

test('Studio : réserves, visites et suites s’ajoutent, se règlent et se retirent dans un brouillon', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Studio');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode à régler');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const visits = page.getByTestId('visits-studio');
  await visits.locator('summary').click();
  await visits.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(visits.getByLabel('Type qui porte les réserves')).toHaveValue('reserve');
  const followups = page.getByTestId('followups-studio');
  await followups.locator('summary').click();
  await followups.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(followups.getByLabel('Type qui porte les suites')).toHaveValue('suite');
  await visits.scrollIntoViewIfNeeded();
  await shot(page, 'd791-06-studio-reserves');
  await followups.scrollIntoViewIfNeeded();
  await shot(page, 'd793-02-studio-suites');
  await lisibleClairEtSombre(page, 'Réglages du Studio');
  const save = async () => {
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
    const draft = (await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).find((d) => d.status === 'draft')!;
    return (await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version })).definition;
  };
  expect((await save()).modules).toMatchObject({ visits: { reserves: { typeKey: 'reserve' } }, followups: { typeKey: 'suite', noticeDays: 30 } });
  await visits.getByRole('button', { name: 'Retirer ce réglage de la méthode' }).click();
  const after = await save();
  expect(after.modules).not.toHaveProperty('visits');
  expect(after.objectTypes.map((t) => t.key)).toEqual(expect.arrayContaining(['reserve', 'visite', 'suite']));
  await app.close();
});
