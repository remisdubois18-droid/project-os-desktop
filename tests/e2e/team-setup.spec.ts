/**
 * Chantier P — assistants « Faire de cet espace un espace d'équipe » et « Rejoindre une équipe » (UC-42, lot C7 (a) à
 * (c)) dans l'application assemblée, avec un point de synchronisation réel lancé par le test (mode autorité, état
 * initial = sauvegarde faite par l'assistant). Le passage en équipe et la création des comptes passent par l'écran
 * « Membres et rôles » de K (renvoi, NOUVEAU-V7-01) ; aucun second test du parcours d'API de K (NOUVEAU-V7-02).
 *
 * Coffre du poste : l'état lu par l'application (`sync.status`, étape 5) choisit les attentes, strictes dans les deux cas.
 * Dans l'Electron du conteneur Linux, il est indisponible : seule la branche « coffre indisponible » y est exercée ; la
 * branche « coffre disponible » (Windows, DPAPI : champ actif, « Rejoindre » complet et poste inscrit) est à prouver à la
 * recette Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { launch, sandbox, shot } from './app';

const BOOTSTRAP = 'jeton-amorcage-e2e-0123456789abcdef';
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const step = (page: Page, n: number) => page.getByRole('region', { name: new RegExp(`^Étape ${n} :`) });

/** Presse-papiers et, sous Linux, sélection primaire (MC17-P8-1, MC19-P-3), lus par le processus principal. */
const readClip = (app: ElectronApplication, which: 'clipboard' | 'selection') =>
  app.evaluate(async ({ clipboard }, w: 'clipboard' | 'selection') => ((w === 'selection' ? clipboard.selection : clipboard)?.readText() ?? null), which);
const linux = process.platform === 'linux';

const children: ChildProcess[] = [];
test.afterAll(() => {
  for (const c of children) c.kill('SIGKILL');
});

/** Lance le point (processus séparé, boucle locale) sur l'archive donnée ; rend son port. */
function startPoint(root: string, archive: string): Promise<number> {
  const script = join(root, 'sync-server.cjs');
  buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
  const data = join(root, 'point');
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [script], {
      env: { PATH: process.env.PATH ?? '', POS_SYNC_TOKEN: BOOTSTRAP, POS_SYNC_DATA: data, POS_SYNC_ARCHIVE: archive },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(child);
    let output = '';
    const onData = (d: Buffer) => {
      output += String(d);
      const m = /LISTENING (\d+)/.exec(output);
      if (m) done(Number(m[1]));
    };
    child.stdout!.on('data', onData);
    child.stderr!.on('data', onData);
    child.on('exit', (code) => fail(new Error(`point arrêté (${code}) : ${output}`)));
  });
}

test('passer en équipe par l’assistant : sauvegarde, renvoi à « Membres et rôles », point, jeton de compte rendu une seule fois ; rejoindre : refus lisibles', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  await nav(page, 'Mise en place de l’équipe');
  await expect(page.getByRole('heading', { name: 'Mise en place de l’équipe' })).toBeVisible();
  await expect(page.getByTestId('team-access-state')).toHaveText('Espace individuel : le passage en équipe n’a pas encore été fait.');
  // Rien d'irréversible sans le dire : le renvoi au passage en équipe attend la sauvegarde ou un refus explicite.
  const openAccess = step(page, 2).getByRole('button', { name: 'Ouvrir « Membres et rôles »' });
  await expect(openAccess).toBeDisabled();
  await expect(step(page, 3)).toContainText('Disponible après le passage en équipe');

  const before = join(s.root, 'avant-equipe.posbackup');
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, before);
  await step(page, 1).getByRole('button', { name: 'Sauvegarder l’espace maintenant…' }).click();
  await expect(page.getByTestId('team-backup-path')).toContainText('avant-equipe.posbackup');
  await shot(page, 'team-setup-01-sauvegarde');

  // Passage en équipe et comptes : écran de K (aucun second dialogue).
  await openAccess.click();
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByLabel('Nouveau compte').fill('Bob');
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  await expect(page.getByRole('table', { name: 'Comptes' })).toContainText('Bob');

  await nav(page, 'Mise en place de l’équipe');
  await expect(page.getByTestId('team-access-state')).toHaveText('Espace d’équipe. Compte sur ce poste : Camille Test. Comptes actifs : 2.');
  await expect(step(page, 4)).toContainText('Disponible quand l’adresse du point est enregistrée');
  // Lancement d'un point sur ce poste : renvoi à l'écran de O quand sa section `hosting` est déclarée (assemblage),
  // sinon message d'attente (ADR-P1 point 3). Aucun bouton « Démarrer » chez P.
  // Section de O (clé `hosting`, libellé « Point sur ce poste » sur sa branche) : son entrée dans le menu décide du cas.
  const hostingNav = page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Point sur ce poste', exact: true });
  const hostingButton = step(page, 3).getByRole('button', { name: 'Ouvrir l’hébergement du point' });
  const withHosting = (await hostingNav.count()) > 0;
  if (withHosting) {
    await expect(page.getByTestId('team-hosting-pending')).toHaveCount(0);
    await hostingButton.click();
    await expect(hostingNav).toHaveAttribute('aria-current', 'page');
    await nav(page, 'Mise en place de l’équipe');
  } else {
    await expect(page.getByTestId('team-hosting-pending')).toBeVisible();
    await expect(hostingButton).toHaveCount(0);
  }

  // État initial du point : une sauvegarde de l'espace d'équipe, faite par l'assistant.
  const archive = join(s.root, 'etat-initial.posbackup');
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, archive);
  await step(page, 1).getByRole('button', { name: 'Sauvegarder l’espace maintenant…' }).click();
  await expect(page.getByTestId('team-backup-path')).toContainText('etat-initial.posbackup');
  const port = await startPoint(s.root, archive);

  // Adresse du point : schéma du contrat d'abord (adresse vide refusée sans appel), puis contrôle du module.
  await step(page, 3).getByLabel('Adresse du point').fill('  ');
  await step(page, 3).getByRole('button', { name: 'Enregistrer l’adresse du point' }).click();
  await expect(page.getByRole('alert', { name: 'Paramètres refusés' })).toContainText('Adresse du point : obligatoire');
  await step(page, 3).getByLabel('Profil d’hébergement du point').selectOption('cloud');
  await step(page, 3).getByLabel('Adresse du point').fill('http://serveur.exemple');
  await step(page, 3).getByRole('button', { name: 'Enregistrer l’adresse du point' }).click();
  await expect(page.getByRole('alert')).toContainText('HTTPS exigé hors de ce poste');
  await step(page, 3).getByLabel('Profil d’hébergement du point').selectOption('poste');
  await step(page, 3).getByLabel('Adresse du point').fill(`http://127.0.0.1:${port}`);
  await step(page, 3).getByRole('button', { name: 'Enregistrer l’adresse du point' }).click();
  await expect(page.getByTestId('team-point')).toContainText(`http://127.0.0.1:${port}`);

  // Jeton d'un compte : jeton d'amorçage trop court refusé par le schéma ; puis jeton rendu une seule fois.
  const tokens = step(page, 4);
  await tokens.getByLabel('Jeton d’amorçage du point').fill('court');
  await tokens.getByRole('button', { name: 'Émettre le jeton de Bob' }).click();
  await expect(page.getByRole('alert', { name: 'Paramètres refusés' })).toContainText('Jeton d’amorçage du point : au moins 24 caractères');
  // Champs de jeton jamais affichés en clair (MC10-P-5).
  await expect(tokens.getByLabel('Jeton d’amorçage du point')).toHaveAttribute('type', 'password');
  const own = step(page, 5).getByLabel('Jeton du compte de ce poste');
  // Toujours rendu, même sans coffre (MC12-P-1) : type contrôlé sans condition.
  await expect(own).toHaveAttribute('type', 'password');
  await tokens.getByLabel('Jeton d’amorçage du point').fill(BOOTSTRAP);
  await tokens.getByRole('button', { name: 'Émettre le jeton de Bob' }).click();
  const dialog = page.getByRole('dialog', { name: 'Jeton du compte Bob' });
  await expect(dialog).toContainText('Ce jeton n’est affiché qu’une seule fois');
  const bobToken = (await page.getByTestId('issued-token').textContent())?.trim() ?? '';
  expect(bobToken.length).toBeGreaterThanOrEqual(24);
  await shot(page, 'team-setup-02-jeton');
  // Presse-papiers (P-8) : copie par le processus principal (`shell.copySecret`), effacement à la fermeture s'il s'y
  // trouve encore (`shell.clearCopiedSecret`) ; avertissement sur l'historique gardé (MC17-P8-5).
  await expect(page.getByTestId('team-clipboard-note')).toContainText('son historique peut le garder');
  await dialog.getByRole('button', { name: 'Copier le jeton' }).click();
  await expect(page.getByTestId('team-copy-state')).toContainText('Jeton copié : il sera effacé du presse-papiers dans');
  expect(await readClip(app, 'clipboard')).toBe(bobToken);
  if (linux) expect(await readClip(app, 'selection')).toBe(bobToken);
  await dialog.getByRole('button', { name: 'J’ai remis le jeton' }).click();
  await expect(page.getByTestId('issued-token')).toHaveCount(0);
  await expect(page.getByTestId('team-clipboard-cleared')).toHaveText('Le jeton copié a été effacé du presse-papiers.');
  expect(await readClip(app, 'clipboard')).toBe('');
  if (linux) expect(await readClip(app, 'selection')).toBe('');
  await expect(page.locator('body')).not.toContainText(bobToken);

  // Révocation (C7 (c), P-1) : confirmation, puis le point refuse le jeton révoqué (vérifié par le point lui-même).
  await tokens.getByRole('button', { name: 'Révoquer le jeton de Bob' }).click();
  await page.getByRole('dialog', { name: 'Révoquer le jeton de Bob' }).getByRole('button', { name: 'Annuler' }).click();
  expect((await fetch(`http://127.0.0.1:${port}/v1/health`, { headers: { authorization: `Bearer ${bobToken}` } })).status).toBe(200);
  await tokens.getByRole('button', { name: 'Révoquer le jeton de Bob' }).click();
  await page.getByRole('dialog', { name: 'Révoquer le jeton de Bob' }).getByRole('button', { name: 'Révoquer le jeton' }).click();
  await expect(page.getByTestId('team-revoked')).toContainText('Jeton de Bob révoqué');
  expect((await fetch(`http://127.0.0.1:${port}/v1/health`, { headers: { authorization: `Bearer ${bobToken}` } })).status).not.toBe(200);
  // Seconde révocation : aucun jeton actif, rien n'est révoqué ; dit tel quel (P-4, réponse du point lue par K).
  await tokens.getByRole('button', { name: 'Révoquer le jeton de Bob' }).click();
  await page.getByRole('dialog', { name: 'Révoquer le jeton de Bob' }).getByRole('button', { name: 'Révoquer le jeton' }).click();
  await expect(page.getByTestId('team-revoked')).toContainText('Aucun jeton actif pour Bob');
  // Fermetures de la fenêtre du jeton autres que le bouton (MC19-P-1) : Échap, croix, fond ; chaque fois, le jeton
  // encore copié est effacé (presse-papiers et sélection primaire). Jetons du compte de ce poste (Bob reste inchangé).
  const closings: [string, () => Promise<void>][] = [
    ['Échap', () => page.keyboard.press('Escape')],
    ['croix', () => page.getByRole('dialog', { name: 'Jeton du compte Camille Test' }).getByRole('button', { name: 'Fermer' }).click()],
    ['fond', () => page.locator('.modal-backdrop').click({ position: { x: 5, y: 5 } })],
  ];
  for (const [how, close] of closings) {
    await tokens.getByRole('button', { name: 'Émettre le jeton de Camille Test' }).click();
    const ownToken = (await page.getByTestId('issued-token').textContent())?.trim() ?? '';
    await page.getByRole('dialog', { name: 'Jeton du compte Camille Test' }).getByRole('button', { name: 'Copier le jeton' }).click();
    await expect(page.getByTestId('team-copy-state')).toContainText('Jeton copié');
    expect(await readClip(app, 'clipboard'), how).toBe(ownToken);
    // La note de la fermeture précédente a disparu à l'émission : la suivante vient bien de cette fermeture (MC20-P-2).
    await expect(page.getByTestId('team-clipboard-cleared'), how).toHaveCount(0);
    await close();
    await expect(page.getByTestId('issued-token'), how).toHaveCount(0);
    await expect(page.getByTestId('team-clipboard-cleared'), how).toHaveText('Le jeton copié a été effacé du presse-papiers.');
    expect(await readClip(app, 'clipboard'), how).toBe('');
    if (linux) expect(await readClip(app, 'selection'), how).toBe('');
  }
  // Seconde copie en échec (MC23-P-1) : l'écriture du presse-papiers du processus principal est refusée une fois ; la
  // fermeture efface encore le jeton de la première copie réussie (règle de MC20-P-1, dans l'application réelle).
  await tokens.getByRole('button', { name: 'Émettre le jeton de Camille Test' }).click();
  const failDialog = page.getByRole('dialog', { name: 'Jeton du compte Camille Test' });
  const firstCopied = (await page.getByTestId('issued-token').textContent())?.trim() ?? '';
  await failDialog.getByRole('button', { name: 'Copier le jeton' }).click();
  await expect(page.getByTestId('team-copy-state')).toContainText('Jeton copié');
  await app.evaluate(({ clipboard }) => {
    const board = clipboard as unknown as { writeText: (t: string) => unknown };
    const original = board.writeText;
    board.writeText = () => {
      board.writeText = original;
      throw new Error('presse-papiers refusé (essai)');
    };
  });
  await failDialog.getByRole('button', { name: 'Copier le jeton' }).click();
  await expect(page.getByTestId('team-copy-state')).toContainText('Copie impossible');
  expect(await readClip(app, 'clipboard')).toBe(firstCopied);
  await failDialog.getByRole('button', { name: 'J’ai remis le jeton' }).click();
  await expect(page.getByTestId('team-clipboard-cleared')).toHaveText('Le jeton copié a été effacé du presse-papiers.');
  expect(await readClip(app, 'clipboard')).toBe('');
  if (linux) expect(await readClip(app, 'selection')).toBe('');
  // Nouveau jeton pour la suite (« Rejoindre »).
  await tokens.getByRole('button', { name: 'Émettre le jeton de Bob' }).click();
  const bobToken2 = (await page.getByTestId('issued-token').textContent())?.trim() ?? '';
  // Copie puis presse-papiers remplacé par la personne : rien n'est effacé à la fermeture (seulement si le jeton y est).
  await page.getByRole('dialog', { name: 'Jeton du compte Bob' }).getByRole('button', { name: 'Copier le jeton' }).click();
  await expect(page.getByTestId('team-copy-state')).toContainText('Jeton copié');
  await app.evaluate(({ clipboard }) => clipboard.writeText('autre contenu'));
  await page.getByRole('dialog', { name: 'Jeton du compte Bob' }).getByRole('button', { name: 'J’ai remis le jeton' }).click();
  await expect(page.getByTestId('team-clipboard-cleared')).toHaveText('Le presse-papiers ne contenait plus le jeton copié : rien n’a été effacé.');
  expect(await readClip(app, 'clipboard')).toBe('autre contenu');
  if (linux) expect(await readClip(app, 'selection')).toBe('autre contenu');

  // Ce poste : état du coffre lu par l'application (`sync.status`, affiché à l'étape 5). Il décide des attentes de ce
  // parcours, strictes dans les deux cas (§4.2 de l'audit de recette Windows) : coffre indisponible (conteneur Linux de
  // test) ou disponible (Windows, DPAPI).
  await expect(page.getByTestId('team-station-state')).toContainText(/Jeton : (aucun jeton sur ce poste|coffre du poste indisponible)/);
  const vaultAvailable = !(await page.getByTestId('team-station-state').textContent())?.includes('coffre du poste indisponible');
  if (vaultAvailable) {
    await expect(page.getByTestId('team-station-state')).toHaveText('Jeton : aucun jeton sur ce poste. Inscription : poste non inscrit au point.');
    await expect(own).toBeEnabled();
  } else {
    await expect(page.getByTestId('team-station-state')).toHaveText(
      'Jeton : coffre du poste indisponible : aucun jeton ne peut être enregistré sur ce poste. Inscription : coffre du poste indisponible : inscription impossible.',
    );
    await expect(own).toBeDisabled();
  }
  await expect(page.getByTestId('team-files-limit')).toContainText('les fichiers (documents, pièces jointes, enregistrements) ne le sont pas encore');
  await step(page, 6).getByRole('button', { name: 'Ouvrir « Point de synchronisation »' }).click();
  await expect(page.getByRole('heading', { name: 'Point de synchronisation de l’équipe' })).toBeVisible();

  // Rejoindre : schéma du contrat, puis refus du module (dossier non vide) sans quitter l'espace ouvert.
  await nav(page, 'Mise en place de l’équipe');
  await page.getByRole('tab', { name: 'Rejoindre une équipe' }).click();
  const join_ = page.getByRole('region', { name: 'Rejoindre une équipe' });
  await join_.getByLabel('Adresse du point à rejoindre').fill(`http://127.0.0.1:${port}`);
  await join_.getByLabel('Profil d’hébergement du point à rejoindre').selectOption('poste');
  await join_.getByLabel('Jeton de votre compte').fill('court');
  await join_.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
  await expect(join_.getByRole('alert', { name: 'Paramètres refusés' })).toContainText('Jeton : au moins 24 caractères');
  await expect(join_.getByLabel('Jeton de votre compte')).toHaveAttribute('type', 'password');
  await expect(join_.getByRole('alert', { name: 'Paramètres refusés' })).toContainText('Dossier où placer l’espace rejoint : obligatoire');
  const busy = join(s.root, 'dossier-occupe');
  mkdirSync(busy);
  writeFileSync(join(busy, 'fichier.txt'), 'x');
  await join_.getByLabel('Jeton de votre compte').fill(bobToken2);
  // « Choisir… » propose un sous-dossier nouveau du dossier choisi (MC10-P-5, P-M8).
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, s.root);
  await join_.getByRole('button', { name: 'Choisir…' }).click();
  await expect(join_.getByLabel('Dossier où placer l’espace rejoint')).toHaveValue(join(s.root, 'Espace d’équipe'));
  await join_.getByLabel('Dossier où placer l’espace rejoint').fill(busy);
  await join_.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
  await expect(join_.getByRole('alert')).toContainText('existe déjà et n’est pas vide');
  await expect(page.getByRole('navigation', { name: 'Navigation de l’espace' })).toContainText('Équipe');
  await shot(page, 'team-setup-03-rejoindre');
  await app.close();

  // Accueil sans espace ouvert (MC11-P-2) : une nouvelle personne rejoint sans créer d'espace.
  const s2 = sandbox();
  const second = await launch(s2);
  const welcome = second.page.getByRole('region', { name: 'Rejoindre une équipe' });
  await expect(second.page.getByRole('heading', { name: 'Autres façons de commencer' })).toBeVisible();
  await expect(welcome).not.toContainText('L’espace ouvert actuellement est fermé');
  await welcome.getByLabel('Adresse du point à rejoindre').fill(`http://127.0.0.1:${port}`);
  await welcome.getByLabel('Profil d’hébergement du point à rejoindre').selectOption('poste');
  await welcome.getByLabel('Jeton de votre compte').fill(bobToken);
  await welcome.getByLabel('Dossier où placer l’espace rejoint').fill(join(s2.workspaces, 'Rejoint'));
  await welcome.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
  // Jeton révoqué plus haut : le point refuse, l'accueil reste affiché.
  await expect(welcome.getByRole('alert')).toContainText('Le point refuse de fournir son état');
  await welcome.getByLabel('Jeton de votre compte').fill(bobToken2);
  await welcome.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
  // État téléchargé, restauré et ouvert : l'espace d'équipe « Équipe » s'affiche, quel que soit le coffre.
  await expect(second.page.getByRole('navigation', { name: 'Navigation de l’espace' })).toContainText('Équipe', { timeout: 30_000 });
  if (vaultAvailable) {
    // Coffre disponible (Windows) : jeton enregistré et poste inscrit par `sync.join` ; aucune notification d'échec.
    await second.page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
    await expect(second.page.getByTestId('sync-node-state')).toHaveText(/^poste inscrit( depuis le .+)?$/, { timeout: 30_000 });
    await expect(second.page.locator('.toast', { hasText: 'Rejoindre une équipe' })).toHaveCount(0);
  } else {
    // Coffre indisponible (conteneur Linux) : l'enregistrement du jeton échoue après l'ouverture ; le message reste lisible
    // après le changement d'espace (notification) et dit que l'espace rejoint est ouvert mais non inscrit (P-9, MC12-P-2).
    await expect(second.page.locator('.toast', { hasText: 'Rejoindre une équipe' }).last()).toContainText('mais ce poste n’est pas inscrit : inscrivez-le depuis « Point de synchronisation »');
  }
  await shot(second.page, 'team-setup-04-rejoint-depuis-accueil');
  await second.app.close();
});
