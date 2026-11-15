/**
 * Chantier P — assistants « Faire de cet espace un espace d'équipe » et « Rejoindre une équipe » (UC-42, lot C7 (a) à
 * (c)) dans l'application assemblée, avec un point de synchronisation réel lancé par le test (mode autorité, état
 * initial = sauvegarde faite par l'assistant). Le passage en équipe et la création des comptes passent par l'écran
 * « Membres et rôles » de K (renvoi, NOUVEAU-V7-01) ; aucun second test du parcours d'API de K (NOUVEAU-V7-02).
 *
 * Coffre du poste : l'état lu par l'application (`sync.status`, étape 5) choisit les attentes, strictes dans les deux cas.
 * Avec `launch` (chargeur de Playwright, `--password-store=basic`), le coffre est indisponible sous Linux. La branche
 * « coffre disponible » (Windows, DPAPI ; sous Linux : trousseau réel et `POS_P_COFFRE=1`, voir la fiche P) est exercée par
 * la seconde instance : « Rejoindre » complet, compte choisi, poste inscrit.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:https';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { ensureTestVault, launch, sandbox, shot, creerCompte, reporterLaCleDeRecuperation } from './app';
import { launchAvecCoffre } from '../qualite/aides';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';

const BOOTSTRAP = 'jeton-amorcage-e2e-0123456789abcdef';
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const step = (page: Page, n: number) => page.getByRole('region', { name: new RegExp(`^Étape ${n} :`) });

/** Presse-papiers et, sous Linux, sélection primaire (MC17-P8-1, MC19-P-3), lus par le processus principal. */
const readClip = (app: ElectronApplication, which: 'clipboard' | 'selection') =>
  app.evaluate(async ({ clipboard }, w: 'clipboard' | 'selection') => ((w === 'selection' ? clipboard.selection : clipboard)?.readText() ?? null), which);
const linux = process.platform === 'linux';

/**
 * Coffre réel sous Linux (MC33-P-1, P-2) : le chargeur Electron de Playwright impose `--password-store=basic`, donc le coffre
 * est toujours indisponible avec `launch`. Avec `POS_P_COFFRE=1` (passage sous un trousseau réel, voir la fiche P), la
 * seconde instance est lancée par `launchAvecCoffre` (chantier Q, lecture seule), qui ne passe pas par ce chargeur.
 */
const withVaultLauncher = process.env.POS_P_COFFRE === '1';

/** État du nœud de ce poste lu par l'application (`sync.node`, toujours permise, même sans compte choisi). */
const nodeState = (page: Page) =>
  page.evaluate(async () => {
    const r = await (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown): Promise<{ ok: boolean; data?: { state: string } }> } }).projectOs.invoke('sync.node');
    return r.ok ? (r.data?.state ?? null) : null;
  });

/** Enregistre toute notification « Rejoindre une équipe » apparue depuis l'appel, même retirée ensuite (MC33-P-3). */
const watchJoinToasts = (page: Page) =>
  page.evaluate(() => {
    // Types du navigateur décrits ici : les tests sont compilés sans la bibliothèque DOM.
    interface El { textContent: string | null }
    type Elements = { forEach(f: (e: El) => void): void };
    interface Doc { body: unknown; querySelectorAll(sel: string): Elements }
    type Observer = new (cb: () => void) => { observe(target: unknown, opts: Record<string, boolean>): void };
    const g = globalThis as unknown as { document: Doc; MutationObserver: Observer; __joinToasts: string[] };
    const seen: string[] = [];
    g.__joinToasts = seen;
    // Notifications déjà affichées au départ (refus précédent) : ignorées, seules les nouvelles comptent.
    const before = new Set<El>();
    g.document.querySelectorAll('.toast').forEach((t) => before.add(t));
    const scan = () =>
      g.document.querySelectorAll('.toast').forEach((t) => {
        const text = t.textContent ?? '';
        if (!before.has(t) && text.includes('Rejoindre une équipe') && !seen.includes(text)) seen.push(text);
      });
    new g.MutationObserver(scan).observe(g.document.body, { childList: true, subtree: true, characterData: true });
  });
const joinToasts = (page: Page) => page.evaluate(() => (globalThis as unknown as { __joinToasts: string[] }).__joinToasts);

const children: ChildProcess[] = [];
test.afterAll(() => {
  for (const c of children) c.kill('SIGKILL');
});

/** Lance le point (processus séparé, boucle locale) sur l'archive donnée ; rend son port. */
function startPoint(root: string, archive: string, tls?: { cert: string; key: string }, name = 'point'): Promise<number> {
  const script = join(root, 'sync-server.cjs');
  buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
  const data = join(root, name);
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [script], {
      env: {
        PATH: process.env.PATH ?? '',
        // Windows : redondant sous Node (libuv recopie du parent SYSTEMROOT, TEMP, PATH, USERPROFILE, WINDIR… quand l'environnement fourni ne les contient pas) ; explicite par prudence.
        ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot ?? '', TEMP: process.env.TEMP ?? '', TMP: process.env.TMP ?? '' } : {}),
        POS_SYNC_TOKEN: BOOTSTRAP,
        POS_SYNC_DATA: data,
        POS_SYNC_ARCHIVE: archive,
        ...(tls ? { POS_SYNC_TLS_CERT: tls.cert, POS_SYNC_TLS_KEY: tls.key } : {}),
      },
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

/** Jeton d'un compte émis par un point HTTPS autosigné (jeton d'amorçage ; certificat du point comme seule autorité). */
function issueTokenHttps(port: number, ca: string, accountId: string): Promise<string> {
  return new Promise((done, fail) => {
    const req = request(
      { host: '127.0.0.1', port, path: '/v1/tokens', method: 'POST', ca, headers: { authorization: `Bearer ${BOOTSTRAP}`, 'content-type': 'application/json' } },
      (res) => {
        let body = '';
        res.on('data', (d: Buffer) => (body += String(d)));
        res.on('end', () => (res.statusCode === 200 ? done((JSON.parse(body) as { token: string }).token) : fail(new Error(`HTTP ${res.statusCode} : ${body}`))));
      },
    );
    req.on('error', fail);
    req.end(JSON.stringify({ accountId }));
  });
}

test('passer en équipe par l’assistant : sauvegarde, renvoi à « Membres et rôles », point, jeton de compte rendu une seule fois ; rejoindre : refus lisibles', async () => {
  // Joué sous Windows aussi (D-229, décision d'ORCH sur D1) : la fin du parcours crée le certificat du point par
  // `deploy/point/generer-certificat.sh`, qui exige `sh` et `openssl` sur le PATH. Assertion d'entrée, jamais un saut : un poste
  // sans eux échoue ici, avec la cause, et non au bout du parcours.
  const sonde = spawnSync('sh', ['-c', 'openssl version'], { encoding: 'utf8' });
  expect(
    sonde.status,
    `« sh -c "openssl version" » doit réussir sur ce poste (certificat autosigné du point, deploy/point/generer-certificat.sh) : code ${sonde.status}, ${sonde.error ? `erreur ${sonde.error.message}` : `sortie d'erreur « ${(sonde.stderr ?? '').trim()} »`}`,
  ).toBe(0);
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
  // SEC-01 : mot de passe dédié + confirmation avant la création (toujours chiffrée).
  const pw1 = step(page, 1);
  await pw1.getByLabel('Mot de passe de la sauvegarde').fill('mot-de-passe-e2e');
  await pw1.getByLabel('Confirmation du mot de passe').fill('mot-de-passe-e2e');
  await step(page, 1).getByRole('button', { name: 'Sauvegarder l’espace maintenant…' }).click();
  await expect(page.getByTestId('team-backup-path')).toContainText('avant-equipe.posbackup');
  await shot(page, 'team-setup-01-sauvegarde');

  // Passage en équipe et comptes : écran de K (aucun second dialogue).
  await openAccess.click();
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  // Code par défaut en équipe (D-50) : avec un coffre utilisable (Windows), le code du compte est posé au passage ; sans coffre
  // (conteneur Linux de test), le passage n'est pas fait en silence : l'écran l'explique et propose la dérogation tracée, prise ici
  // pour garder à ce parcours son poste sans coffre (le coffre indisponible est attendu plus bas).
  const passage = page.getByRole('dialog', { name: 'Passer en espace d’équipe' });
  // D-226 : attendre que la fenêtre ait choisi son chemin (`isVisible` ne patiente pas : la branche « sans coffre » était prise
  // à tort quand le champ du code n'était pas encore rendu, observé avec un coffre utilisable).
  const champCode = passage.getByLabel('Code de votre compte');
  await expect(champCode.or(passage.getByText('Ce poste ne peut pas conserver de code'))).toBeVisible();
  if (await champCode.isVisible()) {
    await passage.getByLabel('Code de votre compte').fill('code-camille');
    await passage.getByLabel('Confirmer le code').fill('code-camille');
    await passage.getByRole('button', { name: 'Passer en équipe' }).click();
    await reporterLaCleDeRecuperation(page);
  } else {
    await expect(passage).toContainText('Ce poste ne peut pas conserver de code');
    await shot(page, 'team-setup-passage-sans-coffre');
    await passage.getByRole('button', { name: 'Passer sans code, en connaissance de cause…' }).click();
    await expect(passage).toContainText('Aujourd’hui, choisir un compte de cet espace d’équipe demande un code.');
    await passage.getByLabel('Je comprends que n’importe quel utilisateur de ce poste pourra agir sous le nom d’un compte sans code.').check();
    await passage.getByRole('button', { name: 'Passer en équipe sans code' }).click();
    await expect(page.getByTestId('code-waiver-banner')).toContainText('Sans code sur ce poste — retiré par Camille Test le ');
  }
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await creerCompte(page, 'Bob');
  await expect(page.getByRole('table', { name: 'Comptes' })).toContainText('Bob');
  // Rôle de Bob sur tout l'espace, attribué par l'écran de K comme le ferait l'administratrice : sans rôle, Bob ne
  // verrait pas le point de synchronisation sur le poste qui rejoint (refus par défaut ; branche « coffre disponible »).
  // Rôle le plus étroit qui suffit (MC35-P-3) : copie du préréglage « Observateur » (toutes les lectures, aucune écriture).
  await page.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau rôle…' }).click();
  await page.getByRole('dialog').getByLabel('Nom du rôle').fill('Observateur');
  await page.getByRole('dialog').getByLabel('Partir de').selectOption('preset:observateur');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer le rôle' }).click();
  const roleDialog = page.getByRole('dialog', { name: 'Rôle « Observateur »' });
  await expect(roleDialog).toContainText('(lecture) — tout l’espace');
  // Rôle étroit (MC36-P-2) : aucune écriture ni administration dans ses permissions.
  await expect(roleDialog).not.toContainText('écriture');
  await expect(roleDialog).not.toContainText('administration');
  await roleDialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(roleDialog).toBeHidden();
  // Étroitesse prouvée par l'API (MC38-P-2) : uniquement des lectures sur tout l'espace (aucune écriture, même accordée
  // capacité par capacité). Depuis T8a (Q-AP-8) le préréglage accorde la lecture de chaque groupe, sauf l'assistant,
  // et non plus la lecture de nature seule.
  const observerPermissions = await page.evaluate(async () => {
    const r = await (globalThis as unknown as { projectOs: { invoke(m: string): Promise<{ ok: boolean; data?: { name: string; permissions: { grant: unknown; scope: unknown }[] }[] }> } }).projectOs.invoke('access.roles');
    return r.data?.find((role) => role.name === 'Observateur')?.permissions.map(({ grant, scope }) => ({ grant, scope })) ?? null;
  });
  expect(observerPermissions).not.toBeNull();
  expect(observerPermissions!.length).toBeGreaterThan(0);
  for (const { grant, scope } of observerPermissions!) {
    expect(scope).toEqual({ kind: 'workspace' });
    const g = grant as { kind: string; nature?: string; method?: string };
    const readOnly = (g.kind === 'group' && g.nature === 'read') || (g.kind === 'capability' && /^providers\.(catalog|list|get|localEngine)$/.test(g.method ?? ''));
    expect(readOnly, JSON.stringify(grant)).toBe(true);
  }
  await page.getByRole('tab', { name: 'Attributions' }).click();
  await page.getByLabel('Compte', { exact: true }).selectOption({ label: 'Bob' });
  await page.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Observateur' });
  await page.getByLabel('Portée', { exact: true }).selectOption({ label: 'Tout l’espace' });
  await page.getByRole('button', { name: 'Attribuer' }).click();
  await expect(page.getByRole('table', { name: 'Attributions' })).toContainText('Bob');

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

  // État initial du point : archive de l'espace d'équipe produite par l'API sans mot de passe — transport
  // interne en clair sous un nom « .zip » (comme `hosting.createPoint` en production ; « .posbackup » est
  // réservé aux archives chiffrées, SEC-01 ; le point la restaure sans connaître de clé).
  const archive = join(s.root, 'etat-initial.zip');
  await page.evaluate(async (destination) => {
    const r = await (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown): Promise<{ ok: boolean; error?: { message: string } }> } }).projectOs.invoke('backup.create', { destination });
    if (!r.ok) throw new Error(r.error?.message ?? 'backup.create a échoué');
  }, archive);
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
  await expect(page.getByTestId('team-files-limit')).toContainText('les projets que chaque compte peut lire, les réunions, les droits de l’équipe et les pièces jointes sont transmis aux autres postes ; l’audio et la transcription d’un enregistrement restent sur le poste qui l’a fait tant qu’ils ne sont pas partagés');
  await step(page, 6).getByRole('button', { name: 'Ouvrir « Point de synchronisation »' }).click();
  await expect(page.getByRole('heading', { name: 'Point de synchronisation de l’équipe' })).toBeVisible();

  // Rejoindre : schéma du contrat, puis refus du module (dossier non vide) sans quitter l'espace ouvert.
  await nav(page, 'Mise en place de l’équipe');
  await page.getByRole('tab', { name: 'Rejoindre une équipe' }).click();
  const join_ = page.getByRole('region', { name: 'Rejoindre une équipe' });
  // Affichage de la section : aucun focus posé d'office (MC73-P-1) ; il reste sur l'onglet choisi, une fois les effets passés.
  await expect(join_.getByLabel('Adresse du point à rejoindre')).toBeVisible();
  await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))))');
  await expect(join_.getByLabel('Adresse du point à rejoindre')).not.toBeFocused();
  await expect(page.getByRole('tab', { name: 'Rejoindre une équipe' })).toBeFocused();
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
  // Identifiant du compte de Bob, pour lui émettre un jeton sur le point HTTPS plus bas.
  const bobId = await page.evaluate(async () => {
    const r = await (globalThis as unknown as { projectOs: { invoke(m: string): Promise<{ ok: boolean; data?: { id: string; name: string }[] }> } }).projectOs.invoke('access.accounts');
    return r.data?.find((a) => a.name === 'Bob')?.id ?? '';
  });
  expect(bobId).not.toBe('');
  await app.close();

  // Accueil sans espace ouvert (MC11-P-2) : une nouvelle personne rejoint sans créer d'espace.
  const s2 = sandbox();
  const second = withVaultLauncher ? await launchAvecCoffre(s2) : await launch(s2).then(({ app: a, page: p }) => ({ page: p, close: () => a.close() }));
  // Seconde instance arrêtée même si une attente échoue (MC35-P-2).
  try {
    const welcome = second.page.getByRole('region', { name: 'Rejoindre une équipe' });
    // Mode compact à l'accueil (U-5) : seul le bouton est visible au premier lancement ; il déplie le formulaire.
    await expect(welcome.getByLabel('Adresse du point à rejoindre')).toHaveCount(0);
    await expect(welcome.getByRole('button', { name: 'Rejoindre une équipe…' })).toHaveAttribute('aria-expanded', 'false');
    await welcome.getByRole('button', { name: 'Rejoindre une équipe…' }).click();
    // Au dépliage, le focus passe au premier champ du formulaire (MC72-P-1).
    await expect(welcome.getByLabel('Adresse du point à rejoindre')).toBeFocused();
    await expect(second.page.getByRole('heading', { name: 'Autres façons de commencer' })).toBeVisible();
    await expect(welcome).not.toContainText('L’espace ouvert actuellement est fermé');
    await welcome.getByLabel('Adresse du point à rejoindre').fill(`http://127.0.0.1:${port}`);
    await welcome.getByLabel('Profil d’hébergement du point à rejoindre').selectOption('poste');
    await welcome.getByLabel('Jeton de votre compte').fill(bobToken);
    await welcome.getByLabel('Dossier où placer l’espace rejoint').fill(join(s2.workspaces, 'Rejoint'));
    await welcome.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
    // Jeton révoqué plus haut : le point refuse, l'accueil reste affiché.
    // Depuis L2-a/b (protocole 2), le jeton est refusé dès la porte de santé du point (FORBIDDEN),
    // avant même la demande d'état — le message nomme le jeton plutôt que l'état.
    await expect(welcome.getByRole('alert')).toContainText('Le point refuse ce jeton');
    await welcome.getByLabel('Jeton de votre compte').fill(bobToken2);
    await watchJoinToasts(second.page);
    await welcome.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
    // État téléchargé, restauré et ouvert : l'espace d'équipe « Équipe » s'affiche, quel que soit le coffre.
    const secondNav = second.page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await expect(secondNav).toContainText('Équipe', { timeout: 30_000 });
    // État du coffre lu dans cette instance (MC33-P-4) : `sync.node` rend `unavailable` sans coffre, `registered` une fois
    // la jonction finie avec coffre ; on attend l'un des deux (fin de la jonction).
    await expect.poll(() => nodeState(second.page), { timeout: 30_000 }).toMatch(/^(registered|unavailable)$/);
    const secondVault = (await nodeState(second.page)) === 'registered';
    // Coffre attendu dans cette instance : lancement avec coffre, ou coffre lu disponible par la première (Windows) (MC35-P-1).
    if (withVaultLauncher || vaultAvailable) expect(secondVault, 'coffre attendu disponible dans la seconde instance').toBe(true);
    if (secondVault) {
      // Coffre disponible : jeton enregistré et poste inscrit par `sync.join` ; aucune notification d'échec pendant toute
      // l'attente (observée depuis le clic, MC33-P-3).
      expect(await joinToasts(second.page)).toEqual([]);
    } else {
      // Coffre indisponible : l'enregistrement du jeton échoue après l'ouverture ; le message reste lisible après le
      // changement d'espace (notification) et dit que l'espace rejoint est ouvert mais non inscrit (P-9, MC12-P-2).
      await expect(second.page.locator('.toast', { hasText: 'Rejoindre une équipe' }).last()).toContainText('mais ce poste n’est pas inscrit : inscrivez-le depuis « Point de synchronisation »');
      expect((await joinToasts(second.page)).some((t) => t.includes('mais ce poste n’est pas inscrit'))).toBe(true);
    }
    // Dans les deux branches : la jonction ne choisit pas de compte à la place de la personne (choix de la coordination,
    // MC33-P-1) ; l'étape finale « Choisir mon compte et définir mon code » remplace le renvoi à Membres : Bob y choisit son
    // compte et définit son code (D-50). Sans coffre (conteneur Linux), l'étape l'explique ; adaptation retenue : coffre créé
    // par `ensureTestVault` sur cette seconde instance (et non la dérogation, que Bob, sans compte choisi, ne pourrait pas
    // prendre), puis « Vérifier à nouveau » et pose du code. Puis une écriture lui est refusée par son rôle (MC38-P-2 :
    // code et message du contrôle d'accès, pas « aucun compte choisi »).
    const finish = second.page.getByRole('dialog', { name: 'Choisir mon compte et définir mon code' });
    await expect(finish).toBeVisible({ timeout: 30_000 });
    await finish.getByLabel('Mon compte').selectOption({ label: 'Bob' });
    if (!secondVault) {
      await expect(finish).toContainText('Ce poste ne peut pas conserver de code');
      await shot(second.page, 'team-setup-join-sans-coffre');
      await ensureTestVault(second.page);
      // C5 (D-G) : sans titulaire de jeton confirmé, la prise du compte exigerait un code d'invitation (qu'aucun compte de ce
      // poste neuf ne peut émettre). Le coffre existe maintenant : le poste est inscrit avec le jeton de Bob, que le point confirme.
      await second.page.evaluate(async (token) => {
        const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
        const set = await bridge.invoke('sync.setToken', { token });
        if (!set.ok) throw new Error(set.error.message);
        const registered = await bridge.invoke('sync.register', { confirm: true });
        if (!registered.ok) throw new Error(registered.error.message);
      }, bobToken2);
      await expect.poll(() => nodeState(second.page), { timeout: 30_000 }).toBe('registered');
      await finish.getByRole('button', { name: 'Vérifier à nouveau' }).click();
    }
    await finish.getByLabel('Nouveau code').fill('code-bob');
    await finish.getByLabel('Confirmer le code').fill('code-bob');
    await shot(second.page, 'team-setup-join-etape-finale');
    await finish.getByRole('button', { name: 'Définir le code et choisir' }).click();
    await expect(second.page.getByTestId('current-account')).toContainText('Compte : Bob');
    // RC-16 : tout compte actif crée un projet et en devient propriétaire (`projects.create` n'est plus refusée à Bob) ;
    // le refus attendu se déplace sur une écriture qui reste réservée à l'administration (créer un compte).
    type Reponse = { ok: boolean; data?: unknown; error?: { code: string; message: string } };
    const appel = (method: string, params: unknown) =>
      second.page.evaluate(
        async ([m, p]) => {
          const r = await (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<Reponse> } }).projectOs.invoke(m as string, p);
          return r;
        },
        [method, params] as const,
      );
    // Bob ne peut pas lister les comptes (réservé à l'administration) : sonde par son aperçu de permissions et ses projets.
    const decision = async () => ((await appel('access.myPermissions', {})).data as { capabilities: { method: string; decision: string }[] }).capabilities.find((c) => c.method === 'access.createAccount')?.decision;
    const nbProjets = async () => ((await appel('projects.list', {})).data as unknown[]).length;
    // Sonde avant : Bob crée son projet (ce que fait un propriétaire) et y écrit.
    const projet = await appel('projects.create', { name: 'Projet de Bob', methodKey: 'builtin.simple' });
    expect(projet.ok, JSON.stringify(projet.error)).toBe(true);
    const projetId = (projet.data as { id: string }).id;
    expect((await appel('items.create', { projectId: projetId, typeKey: 'action', title: 'Action de Bob', fields: {} })).ok).toBe(true);
    // Écriture qui reste interdite : même compte, même session, refus lisible et rien n'est écrit (sonde après).
    expect(await decision()).toBe('denied');
    const avant = await nbProjets();
    const write = await appel('access.createAccount', { name: 'Intrus' });
    expect(write.ok).toBe(false);
    expect(write.error?.code).toBe('FORBIDDEN');
    expect(write.error?.message).toContain('le compte « Bob » n’a pas la permission');
    expect(await decision()).toBe('denied');
    expect(await nbProjets()).toBe(avant);
    expect(avant).toBeGreaterThanOrEqual(1);
    if (secondVault) {
      await secondNav.getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
      await expect(second.page.getByTestId('sync-node-state')).toHaveText(/^poste inscrit( depuis le .+)?$/);
      expect(await joinToasts(second.page)).toEqual([]);
    }
    await shot(second.page, 'team-setup-04-rejoint-depuis-accueil');
  } finally {
    await second.close();
  }

  // Épinglage (MC36-P-1, O-3) : point HTTPS à certificat autosigné (script d'exploitation du point), même état initial.
  // Empreinte illisible : message exact du contrat, aucun appel ; sans empreinte : certificat refusé ; bonne empreinte
  // (forme d'OpenSSL à deux-points, majuscules, normalisée par la fonction partagée `normalizeCertificateSha256`) : jonction.
  const certDir = join(s.root, 'certificat');
  // Sortie d'erreur gardée : en cas d'échec, l'erreur levée par `execFileSync` la porte (« Command failed: … » suivi du texte du script),
  // sauf pour l'étape « openssl req » que le script fait taire (2>/dev/null dans deploy/point/generer-certificat.sh) : son échec
  // n'est dit que par le code de sortie ; la sonde ci-dessus ne couvre que l'absence d'openssl.
  execFileSync('sh', [resolve('deploy/point/generer-certificat.sh'), '127.0.0.1', certDir], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  const tls = { cert: join(certDir, 'point.crt'), key: join(certDir, 'point.key') };
  const certPem = readFileSync(tls.cert, 'utf8');
  const fingerprint = new X509Certificate(certPem).fingerprint256; // « AB:CD:… »
  const httpsPort = await startPoint(s.root, archive, tls, 'point-https');
  const bobHttpsToken = await issueTokenHttps(httpsPort, certPem, bobId);
  const s3 = sandbox();
  const third = await launch(s3);
  try {
    const pinJoin = third.page.getByRole('region', { name: 'Rejoindre une équipe' });
    await pinJoin.getByRole('button', { name: 'Rejoindre une équipe…' }).click();
    await pinJoin.getByLabel('Adresse du point à rejoindre').fill(`https://127.0.0.1:${httpsPort}`);
    await pinJoin.getByLabel('Profil d’hébergement du point à rejoindre').selectOption('poste');
    await pinJoin.getByLabel('Jeton de votre compte').fill(bobHttpsToken);
    await pinJoin.getByLabel('Dossier où placer l’espace rejoint').fill(join(s3.workspaces, 'Rejoint-https'));
    await pinJoin.getByLabel('Empreinte du certificat du point (facultatif)').fill('AB:CD:pas-une-empreinte');
    await pinJoin.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
    await expect(pinJoin.getByRole('alert', { name: 'Paramètres refusés' })).toHaveText(
      'Empreinte du certificat du point illisible : 64 caractères hexadécimaux attendus (empreinte SHA-256 du certificat), avec ou sans deux-points ni espaces — par exemple la sortie de « openssl x509 -noout -fingerprint -sha256 » ou celle du script de certificat du point.',
    );
    await pinJoin.getByLabel('Empreinte du certificat du point (facultatif)').fill('');
    await pinJoin.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
    // Sans empreinte : refus du transport (certificat autosigné non reconnu), pas un refus de format (MC38-P-3).
    await expect(pinJoin.getByRole('alert', { name: 'Paramètres refusés' })).toHaveCount(0);
    // Message de K pour un certificat non reconnu (MC38-P-4 ; fin de la transition MC40-S-3, MC41-P-1).
    await expect(pinJoin.getByRole('alert')).toContainText('Certificat du point non reconnu (');
    await expect(third.page.getByRole('heading', { name: 'Autres façons de commencer' })).toBeVisible();
    // Empreinte bien formée mais différente (dernier caractère changé) : refus de l'épinglage, rien n'est envoyé (MC38-P-1).
    const wrong = fingerprint.slice(0, -1) + (fingerprint.endsWith('0') ? '1' : '0');
    await pinJoin.getByLabel('Empreinte du certificat du point (facultatif)').fill(wrong);
    await pinJoin.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
    await expect(pinJoin.getByRole('alert', { name: 'Paramètres refusés' })).toHaveCount(0);
    await expect(pinJoin.getByRole('alert')).toContainText('n’a pas l’empreinte épinglée sur ce poste');
    await expect(pinJoin.getByRole('alert')).toContainText('Rien n’a été envoyé (ni jeton ni donnée).');
    await expect(third.page.getByRole('heading', { name: 'Autres façons de commencer' })).toBeVisible();
    await pinJoin.getByLabel('Empreinte du certificat du point (facultatif)').fill(fingerprint);
    await pinJoin.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
    await expect(third.page.getByRole('navigation', { name: 'Navigation de l’espace' })).toContainText('Équipe', { timeout: 30_000 });
    await expect.poll(() => nodeState(third.page), { timeout: 30_000 }).toMatch(/^(registered|unavailable)$/);
    await shot(third.page, 'team-setup-05-rejoint-https-epingle');
  } finally {
    await third.app.close();
  }
});
