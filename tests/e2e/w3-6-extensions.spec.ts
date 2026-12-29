/**
 * W3-6 (D-220) — parcours d'une personne : extension installée, accordée, retirée, par l'écran, fenêtre de 1366 × 768 :
 * extension de contenu (inspection, installation, méthode proposée, désactivation, désinstallation) puis extension qui
 * demande une permission (accord explicite avec portée, retrait), clavier (Tab, Entrée, Échap), mots, relance au milieu.
 * Fichiers `.posext` préparés par le harnais (impossible à fabriquer à l'écran) ; dialogue natif de fichier simulé.
 */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';
import { buildCodeExtension, buildExtension, neutralDocx, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot, autoriserExtensionsNonSignees } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { api, aucuneEntorse, creerEspace, focusVisible, nav, petiteFenetre, sansDefilementHorizontal, stubOpenDialog } from './w3-6-aide';
import { nouveauProjet } from './helpers/espaces';

test('W3-6 extensions : installer, accorder, retirer, au clavier, 1366 × 768, avec relance', async () => {
  const s = sandbox();
  const contenu = buildExtension(join(s.root, 'suivi-leger.posext'), { templates: [{ name: 'Fiche de synthèse', docx: neutralDocx(s.root, 'synthese.docx') }] });
  const code = buildCodeExtension(join(s.root, 'lecture.posext'), 'return 1;', { sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' } });

  let { app, page } = await launch(s);
  await petiteFenetre(app);
  await creerEspace(page, s, 'Espace extensions');
  await autoriserExtensionsNonSignees(page);
  await api<{ id: string }>(page, 'projects.create', { name: 'Projet témoin', methodKey: 'builtin.simple' });

  await nav(page, 'Extensions');
  await expect(page.getByText('Aucune extension installée')).toBeVisible();
  await aucuneEntorse(page, 'Extensions vide');
  await sansDefilementHorizontal(page, 'Extensions vide');

  // Clavier : le bouton d'installation s'atteint par Tab, a un focus visible et s'ouvre par Entrée ; Échap ferme sans rien installer.
  const installer = page.getByRole('button', { name: 'Installer une extension…' });
  await tabUntilFocused(page, installer);
  await focusVisible(page, 'bouton Installer une extension');
  await page.keyboard.press('Enter');
  let dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // Le focus reste dans la fenêtre ouverte (Tab ne la quitte pas), et revient au bouton à la fermeture par Échap.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(`!!document.activeElement && !!document.activeElement.closest('[role="dialog"]')`), `Tab n° ${i + 1} : le focus a quitté la fenêtre`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(installer).toBeFocused();
  await expect(page.getByText('Aucune extension installée')).toBeVisible();

  // Fichier qui n'est pas une extension : refus lisible en français, rien d'installé.
  const faux = join(s.root, 'pas-une-extension.posext');
  writeFileSync(faux, 'ceci n’est pas une archive');
  await stubOpenDialog(app, faux);
  await installer.click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await aucuneEntorse(page, 'fichier qui n’est pas une extension');
  await expect(dialog.getByRole('alert')).not.toContainText(/Error|ENOENT|EISDIR|undefined/);
  await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByText('Aucune extension installée')).toBeVisible();

  // Extension de contenu : inspection, installation.
  await stubOpenDialog(app, contenu);
  await installer.click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel('Rapport d’inspection')).toContainText('Permissions demandées : aucune');
  await aucuneEntorse(page, 'inspection d’une extension de contenu');
  await sansDefilementHorizontal(page, 'inspection d’une extension de contenu');
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  await expect(dialog).toBeHidden();
  const detail = page.getByRole('region', { name: 'Extension Suivi léger (exemple)' });
  await expect(detail).toContainText('Active');
  await aucuneEntorse(page, 'extension de contenu installée');

  // Extension qui demande une permission : l'installation attend l'accord et la portée. Là où la règle du produit désactive
  // le code (Windows, macOS ; REV-IA-5 a, SEC-6), refus dès l'inspection, aucun accord proposé (mêmes contrôles que
  // extensions-code.spec.ts) ; le reste du parcours se joue avec l'extension de contenu seule (seconde recette Windows, run
  // 43733136882, D-231).
  const codeRefusal = codeExtensionsDisabledMessage(process.platform);
  await stubOpenDialog(app, code);
  await installer.click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  if (codeRefusal !== null) {
    const refused = dialog.getByRole('alert').filter({ hasText: 'Installation refusée : cette extension exécute du code.' });
    await expect(refused).toHaveCount(1);
    await expect(refused).toContainText(codeRefusal);
    await expect(dialog.getByLabel('Accord des permissions')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
    await aucuneEntorse(page, 'refus d’une extension à code');
    await sansDefilementHorizontal(page, 'refus d’une extension à code');
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } else {
    const consent = dialog.getByLabel('Accord des permissions');
    await consent.getByLabel(/Accorder «\sLire des données\s»/).check();
    await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
    await aucuneEntorse(page, 'accord des permissions');
    await sansDefilementHorizontal(page, 'accord des permissions');
    await consent.getByLabel('Portée').selectOption({ label: 'Un projet (fiche et éléments)' });
    await consent.getByLabel('Projet').selectOption({ label: 'Projet témoin' });
    await shot(page, 'w3-6-extension-accord');
    await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
    await expect(dialog).toBeHidden();
    const detailCode = page.getByRole('region', { name: 'Extension Lecture d’un projet (exemple)' });
    await expect(detailCode).toContainText('éditeur non reconnu (nom déclaré par le paquet, non prouvé : « Éditeur de démonstration »)'); // SEC-N16, D-378
    await aucuneEntorse(page, 'extension accordée');
  }

  // Relance au milieu : extensions, accord et état conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await petiteFenetre(app);
  await nav(page, 'Extensions');
  await expect(page.getByRole('row', { name: /Suivi léger \(exemple\)/ })).toContainText('Active');
  if (codeRefusal !== null) {
    // Rien d'installé pour l'extension à code refusée.
    await expect(page.getByRole('row', { name: /Lecture d’un projet \(exemple\)/ })).toHaveCount(0);
    expect((await api<{ id: string }[]>(page, 'extensions.list', {})).map((e) => e.id)).not.toContain('exemple.lecture');
  } else {
    await expect(page.getByRole('row', { name: /Lecture d’un projet \(exemple\)/ })).toBeVisible();
    const apres = await api<{ grants: { revokedAt: string | null; permission: string }[] }>(page, 'extensions.get', { id: 'exemple.lecture' });
    expect(apres.grants.filter((g) => g.revokedAt === null && g.permission === 'data.read')).toHaveLength(1);

    // Retrait de l'accord par l'écran, puis désinstallation de l'extension de contenu ; le projet reste intact.
    await page.getByRole('button', { name: 'Détails de Lecture d’un projet (exemple)' }).click();
    const exec = page.getByRole('region', { name: 'Exécution isolée' });
    await exec.getByRole('button', { name: 'Retirer' }).click();
    await expect(exec).toContainText('Retirée le');
    await aucuneEntorse(page, 'accord retiré');
  }
  // Méthode proposée (l'extension fabriquée apporte « Suivi léger »), puis désactivation : la méthode n'est plus proposée.
  const assistant = async () => {
    await nav(page, 'Projets');
    await nouveauProjet(page);
    return page.getByRole('dialog');
  };
  let w = await assistant();
  await expect(w.getByRole('radio', { name: /Suivi léger/ })).toBeVisible();
  await aucuneEntorse(page, 'assistant de projet avec la méthode de l’extension');
  await w.getByRole('button', { name: 'Annuler' }).click();
  await expect(w).toBeHidden();
  await nav(page, 'Extensions');
  await page.getByRole('button', { name: 'Détails de Suivi léger (exemple)' }).click();
  await page.getByRole('button', { name: 'Désactiver…' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motif').fill('Essai terminé');
  await aucuneEntorse(page, 'désactivation d’une extension');
  await dialog.getByRole('button', { name: 'Désactiver' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('region', { name: 'Extension Suivi léger (exemple)' })).toContainText('Désactivée');
  await aucuneEntorse(page, 'extension désactivée');
  w = await assistant();
  await expect(w.getByRole('radio', { name: /Méthode simple/ })).toBeVisible();
  await expect(w.getByRole('radio', { name: /Suivi léger/ })).toHaveCount(0);
  await w.getByRole('button', { name: 'Annuler' }).click();
  await expect(w).toBeHidden();
  await nav(page, 'Extensions');
  await page.getByRole('button', { name: 'Détails de Suivi léger (exemple)' }).click();
  await page.getByRole('button', { name: 'Désinstaller…' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Aucune méthode, version, modèle ni donnée n’est retiré');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Désinstaller…' }).click();
  await dialog.getByRole('button', { name: 'Désinstaller' }).click();
  await expect(page.getByRole('region', { name: 'Extension Suivi léger (exemple)' })).toContainText('Désinstallée');
  await nav(page, 'Projets');
  await page.getByRole('button', { name: /Projet témoin/ }).first().click();
  await expect(page.getByRole('heading', { name: /Projet témoin/ })).toBeVisible();
  await aucuneEntorse(page, 'projet après désinstallation');
  await app.close();
});
