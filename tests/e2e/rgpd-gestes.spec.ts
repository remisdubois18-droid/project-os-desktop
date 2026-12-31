/**
 * Corrections RGPD de l'audit du 30/12/2026 (D-1245 à D-1249), application assemblée :
 * 1. répondre à une personne qui n'est pas dans la liste (contact d'un fournisseur) : sa fiche entière est montrée ;
 * 2. la notice dit la durée de conservation réglée ; après un retrait d'accord, l'écran propose de supprimer ce qui reste ;
 *    copie du son, suppression confirmée, trace gardée ;
 * 3. « Durées de conservation » ouvre les modèles RGPD de l'Aide ;
 * 4. un PDF (vraie impression d'Electron) qui reprend un texte écrit par une IA porte la marque ; le même sans ce texte, non.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ZipReader } from '../../src/backend/util/zip';
import { AI_SOURCE_TYPE } from '../../src/core/documents/ai-mark';
import { launch, sandbox, shot } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { rubrique } from './helpers/espaces';
import { contenusGardes } from './helpers/magasin';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}
/** Fenêtres de choix de fichier simulées : ouverture et enregistrement répondent par ces chemins. */
async function stubDialogs(app: ElectronApplication, open: string, save: string): Promise<void> {
  await app.evaluate(
    ({ dialog }, [o, w]) => {
      const d = dialog as unknown as Record<string, unknown>;
      d.showOpenDialog = async () => ({ canceled: false, filePaths: [o] });
      d.showSaveDialog = async () => ({ canceled: false, filePath: w });
    },
    [open, save] as const,
  );
}

test('RGPD : réponse à une personne hors de la liste, suppression d’un enregistrement, modèles, marque des textes d’IA', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace RGPD');
  const audio = join(s.root, 'comite.wav');
  const copie = join(s.root, 'copie-du-son.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(2048, 7)]));
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace RGPD');
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace RGPD');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    await api(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' });
    await api(page, 'suppliers.add', { name: 'Société Q', contact: 'Quentin Exemple', otherNames: [], address: '3 rue des Lilas', phone: '0600000001', email: 'accueil@exemple.test', notes: '' });

    // 1. Une personne hors de la liste : son nom suffit, sa fiche est montrée en entier, et elle n'entre pas dans la liste.
    await rubrique(page, 'Liste des personnes');
    await autresGestes(page, 'Répondre à une personne qui n’est pas dans la liste…');
    await page.getByLabel('Prénom et nom').fill('quentin exemple');
    await shot(page, 'rgpd-01-hors-liste');
    await page.getByRole('button', { name: 'Tout ce qui la concerne', exact: true }).click();
    const everything = page.getByRole('dialog', { name: 'Tout ce qui concerne quentin exemple' });
    await expect(everything.locator('[data-people="tout-total"]')).toContainText('donnée');
    for (const said of ['Société Q', '3 rue des Lilas', '0600000001', 'accueil@exemple.test']) await expect(everything.getByRole('region', { name: 'Données trouvées' })).toContainText(said);
    await shot(page, 'rgpd-02-fiche-entiere');
    await everything.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    expect(JSON.stringify(await api(page, 'people.list', {}))).not.toContain('Quentin');

    // 2. Notice avec la durée réglée, import, retrait de l'accord, copie, suppression.
    await api(page, 'recordings.setRetention', { kind: 'audio', days: 90, justification: 'Rédaction du compte rendu' });
    await rubrique(page, 'Enregistrements');
    await autresGestes(page, 'Réglages : notice et conservation');
    const form = page.getByRole('group', { name: 'Notice aux participants' });
    await expect(form.locator('[data-notice-duration]')).toContainText('90 jours');
    await form.getByLabel('Finalité', { exact: true }).fill('Rédiger le compte rendu du comité.');
    await form.getByRole('button', { name: 'Intérêt légitime' }).click();
    await form.getByLabel('Responsable', { exact: true }).fill('Direction de projet');
    await form.getByLabel('À qui s’adresser', { exact: true }).fill('Camille Test');
    await shot(page, 'rgpd-03-notice');
    await form.getByRole('button', { name: 'Enregistrer la notice' }).click();
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte intranet' });
    await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
    const notice = page.locator('dl[aria-label="Notice aux participants"]');
    for (const said of ['Durée de conservation', '90 jours', 'Direction de projet']) await expect(notice).toContainText(said);
    await page.getByLabel('Les participants ont reçu l’information ci-dessus').check();
    await page.getByRole('button', { name: 'Accorder l’enregistrement' }).click();
    await expect(page.getByText('Enregistrement accordé le')).toBeVisible();
    await stubDialogs(app, audio, copie);
    await page.getByRole('button', { name: 'Importer un fichier audio ou vidéo…' }).click();
    const card = page.locator('[data-recording="comite.wav"]');
    await expect(card).toContainText('par Camille Test');
    await card.getByRole('button', { name: 'Enregistrer une copie du son…' }).click();
    await expect.poll(() => existsSync(copie)).toBe(true);
    expect(readFileSync(copie)).toEqual(readFileSync(audio));
    const left = page.locator('[data-left-after-withdrawal]');
    await expect(left).toHaveCount(0);
    await page.getByLabel('Les participants sont informés de ce retrait ou de ce refus').check();
    await page.getByRole('button', { name: 'Retirer l’accord' }).click();
    await expect(left).toContainText('Un enregistrement de cette réunion reste sur ce poste');
    await shot(page, 'rgpd-04-accord-retire');
    await left.getByRole('button', { name: 'Supprimer cet enregistrement…' }).click();
    const ask = page.getByRole('dialog', { name: 'Supprimer cet enregistrement ?' });
    await expect(ask.getByRole('button', { name: 'Garder' })).toBeFocused();
    await expect(left.getByRole('dialog')).toHaveCount(0);
    await expect(ask).not.toContainText('citations');
    await shot(page, 'rgpd-05-suppression');
    expect(contenusGardes(wsDir)).toHaveLength(1);
    await ask.getByRole('button', { name: 'Supprimer définitivement' }).click();
    await expect(ask).toHaveCount(0);
    await expect(card).toContainText('Son supprimé à la main');
    await expect(left).toHaveCount(0);
    expect(contenusGardes(wsDir)).toHaveLength(0);

    // 3. Les modèles RGPD, depuis la page des durées de conservation.
    await rubrique(page, 'Durées de conservation');
    const fiche = join(s.root, 'fiche-du-registre.docx');
    await stubDialogs(app, audio, fiche);
    await page.getByRole('button', { name: 'Enregistrer la fiche du registre remplie…' }).click();
    await expect(page.getByText(/Fiche enregistrée\. Il reste \d+ passages surlignés à compléter\./)).toBeVisible();
    await shot(page, 'rgpd-07-fiche-du-registre');
    const zip = ZipReader.open(fiche);
    const xml = zip.read(zip.entries.find((e) => e.name === 'word/document.xml')!).toString('utf8');
    zip.close();
    for (const said of ['Contacts des fournisseurs', '90 jours', 'Direction de projet']) expect(xml).toContain(said);
    expect(xml).not.toContain('Quentin');
    await page.getByRole('button', { name: 'Ouvrir les modèles RGPD' }).click();
    await expect(page.locator('#contenu')).toContainText('analyse d’impact');
    await shot(page, 'rgpd-06-modeles');

    // 4. Marque des textes d'IA dans un vrai PDF. Sans texte d'IA d'abord : aucune marque.
    const pdf = async (name: string) => {
      const target = join(s.root, name);
      await stubDialogs(app, audio, target);
      await api(page, 'shell.chooseSaveTarget', { title: 'Exporter', defaultPath: name, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      await api(page, 'documents.exportView', { projectId: project.id, viewKey: 'actions', format: 'pdf', targetPath: target });
      return readFileSync(target).includes(AI_SOURCE_TYPE);
    };
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Commander les badges pour les invités du lancement' });
    expect(await pdf('sans-ia.pdf')).toBe(false);
    const proposal = await api<{ id: string }>(page, 'proposals.create', { projectId: project.id, sourceKind: 'ai', targetTypeKey: 'action', payload: { title: 'Préparer la salle et le matériel de la réunion de lancement' } });
    await api(page, 'proposals.accept', { id: proposal.id });
    expect(await pdf('avec-ia.pdf')).toBe(true);
  } finally {
    await app.close();
  }
});
