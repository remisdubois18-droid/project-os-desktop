/**
 * D-338 (SEC-04, US-006) — mise à jour de l'application, sur l'application assemblée depuis les sources. La clé de publication
 * d'essai et l'installation simulée passent par les aiguillages de développement (`src/main/updates/dev-switches.ts`), ignorés
 * en empaqueté : le lancement réel de l'installateur NSIS reste à prouver par la recette Windows.
 *
 * 1. Sans clé connue : l'écran dit que les mises à jour ne sont pas encore activées (cas de la version livrée aujourd'hui).
 * 2. Avec la clé d'essai : réglage d'un dossier, « Vérifier maintenant », « Installer et redémarrer » : l'installateur est
 *    copié et contrôlé, l'application se ferme seule et l'installateur (simulé) est lancé à la fin, avec les arguments NSIS.
 * 3. Avis falsifié : refusé, rien n'est proposé.
 * 4. Au lancement suivant, dans un espace : le bandeau annonce la nouvelle version.
 * 5. Mise à jour faite : dite une fois au lancement suivant, avec la version et un accès aux nouveautés (D-1427).
 */
import { expect, test, type Page } from '@playwright/test';
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, reglagesDuPoste, sandbox, shot, type Sandbox } from './app';
import { rubrique } from './helpers/espaces';

const EMPAQUETE = !!process.env.PROJECT_OS_E2E_EXECUTABLE;
const MOTIF = 'aiguillages de développement de la mise à jour ignorés par l’application installée';

function publish(dir: string, privateKey: KeyObject, keyId: string, version: string, opts: { tamper?: boolean; expiresAt?: string } = {}) {
  mkdirSync(dir, { recursive: true });
  const file = `Project-OS-Setup-${version}.exe`;
  const bytes = Buffer.from(`installateur d'essai ${version}\n`.repeat(2000));
  writeFileSync(join(dir, file), bytes);
  const payload = JSON.stringify({ product: 'project-os', version, publishedAt: '2026-12-15', expiresAt: opts.expiresAt ?? new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10), notes: 'Nouveautés de l’essai.', platform: 'win32-x64', installers: { leger: { file, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } } });
  const signature = sign(null, Buffer.from(payload), privateKey).toString('base64');
  writeFileSync(join(dir, 'project-os-update.json'), JSON.stringify({ format: 1, keyId, payload: opts.tamper ? payload.replace('Nouveautés', 'Piège') : payload, signature }));
  return { file, bytes };
}

function testKey(s: Sandbox) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pemFile = join(s.root, 'cle-essai.pem');
  writeFileSync(pemFile, publicKey.export({ type: 'spki', format: 'pem' }));
  const keyId = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16);
  return { privateKey, keyId, pemFile };
}

async function openUpdatesFromWelcome(page: Page) {
  await page.getByRole('button', { name: 'Mises à jour…' }).click();
  await expect(page.getByRole('heading', { name: 'Mises à jour de Project OS' })).toBeVisible();
}

async function creerEspace(page: Page, s: Sandbox) {
  await page.getByLabel('Nom de l’Espace de travail').fill('Mises à jour');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'MAJ'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('button', { name: 'Créer mon premier projet' })).toBeVisible();
}

function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const before = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return fn().finally(() => {
    for (const [k, v] of Object.entries(before)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
}

test('sans clé de publication : mises à jour pas encore activées, version affichée', async () => {
  const s = sandbox();
  await withEnv({ PROJECT_OS_UPDATE_TEST_KEY: undefined, PROJECT_OS_UPDATE_TEST_INSTALL: undefined }, async () => {
    const { app, page } = await launch(s);
    await openUpdatesFromWelcome(page);
    await expect(page.locator('[data-current-version]')).toHaveText(/^\d+\.\d+\.\d+$/);
    await expect(page.locator('[data-updates-disabled]')).toContainText('pas encore activées');
    await shot(page, 'd338-01-non-activees');
    await app.close();
  });
});

test('dossier réglé, vérifier, installer : installateur contrôlé puis lancé à la fermeture', async () => {
  test.skip(EMPAQUETE, MOTIF);
  const s = sandbox();
  const k = testKey(s);
  const source = join(s.root, 'versions');
  const pub = publish(source, k.privateKey, k.keyId, '99.0.0');
  const log = join(s.root, 'installation.jsonl');
  await withEnv({ PROJECT_OS_UPDATE_TEST_KEY: k.pemFile, PROJECT_OS_UPDATE_TEST_INSTALL: log }, async () => {
    const { app, page } = await launch(s);
    await openUpdatesFromWelcome(page);
    await page.getByRole('radio', { name: 'Dans un dossier' }).check();
    await page.getByRole('textbox', { name: 'Dossier des nouvelles versions' }).fill(source);
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await page.getByRole('button', { name: 'Vérifier maintenant' }).click();
    const result = page.locator('[data-update-result="available"]');
    await expect(result).toContainText('Version 99.0.0 disponible');
    await expect(result).toContainText('Nouveautés de l’essai.');
    await shot(page, 'd338-02-version-disponible');
    // Réglage écrit dans settings.json du poste.
    const settings = JSON.parse(readFileSync(join(s.userData, 'settings.json'), 'utf8')) as { updates?: unknown };
    expect(settings.updates).toMatchObject({ source: { kind: 'folder', path: source }, autoCheck: true });
    const closed = app.waitForEvent('close');
    await result.getByRole('button', { name: 'Installer et redémarrer' }).click();
    await closed;
    const lines = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { installer: string; args: string[] });
    const copied = join(s.userData, 'updates', '99.0.0', pub.file);
    expect(lines).toEqual([{ installer: copied, args: ['/S', '--updated', '/currentuser', '--force-run'] }]);
    expect(readFileSync(copied)).toEqual(pub.bytes);
  });
});

test('avis de version falsifié : refusé, aucune installation proposée', async () => {
  test.skip(EMPAQUETE, MOTIF);
  const s = sandbox();
  const k = testKey(s);
  const source = join(s.root, 'versions');
  publish(source, k.privateKey, k.keyId, '99.0.0', { tamper: true });
  await withEnv({ PROJECT_OS_UPDATE_TEST_KEY: k.pemFile, PROJECT_OS_UPDATE_TEST_INSTALL: join(s.root, 'installation.jsonl') }, async () => {
    const { app, page } = await launch(s);
    await openUpdatesFromWelcome(page);
    await page.getByRole('radio', { name: 'Dans un dossier' }).check();
    await page.getByRole('textbox', { name: 'Dossier des nouvelles versions' }).fill(source);
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await page.getByRole('button', { name: 'Vérifier maintenant' }).click();
    await expect(page.locator('[data-update-result="failed"]')).toContainText('signature');
    await expect(page.getByRole('button', { name: 'Installer et redémarrer' })).toHaveCount(0);
    await shot(page, 'd338-03-avis-falsifie');
    await app.close();
    expect(existsSync(join(s.root, 'installation.jsonl'))).toBe(false);
  });
});

test('au lancement, dans un espace : bandeau « Nouvelle version »', async () => {
  test.skip(EMPAQUETE, MOTIF);
  const s = sandbox();
  const k = testKey(s);
  const source = join(s.root, 'versions');
  publish(source, k.privateKey, k.keyId, '99.0.0');
  await withEnv({ PROJECT_OS_UPDATE_TEST_KEY: k.pemFile, PROJECT_OS_UPDATE_TEST_INSTALL: join(s.root, 'installation.jsonl') }, async () => {
    const first = await launch(s);
    await creerEspace(first.page, s);
    // Pas de source au premier lancement : aucun bandeau.
    await expect(first.page.locator('[data-update-banner]')).toHaveCount(0);
    await rubrique(first.page, 'Mises à jour');
    await first.page.getByRole('radio', { name: 'Dans un dossier' }).check();
    await first.page.getByRole('textbox', { name: 'Dossier des nouvelles versions' }).fill(source);
    await first.page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(first.page.getByRole('button', { name: 'Vérifier maintenant' })).toBeEnabled();
    await first.app.close();

    const again = await launch(s);
    const banner = again.page.locator('[data-update-banner]');
    await expect(banner).toContainText('Nouvelle version de Project OS disponible (99.0.0)');
    await shot(again.page, 'd338-04-bandeau');
    // SAP-14 : la source remise en arrière (avis bien signé, mais plus ancien) est refusée et signalée dans l'espace.
    publish(source, k.privateKey, k.keyId, '98.0.0');
    await rubrique(again.page, 'Mises à jour');
    await again.page.getByRole('button', { name: 'Vérifier maintenant' }).click();
    await expect(again.page.locator('[data-update-result="failed"]')).toContainText('a déjà lu un avis pour la version 99.0.0');
    const alert = again.page.locator('[data-update-alert]');
    await expect(alert).toContainText('Mises à jour : avis refusé.');
    await expect(banner).toHaveCount(0);
    // Avis arrivé à sa date de fin : refusé.
    publish(source, k.privateKey, k.keyId, '99.0.0', { expiresAt: '2026-12-01' });
    await again.page.getByRole('button', { name: 'Vérifier maintenant' }).click();
    await expect(again.page.locator('[data-update-result="failed"]')).toContainText('n’est plus valable depuis le 01/12/2026');
    await expect(alert).toContainText('n’est plus valable');
    // Avis à jour : la nouvelle version est de nouveau annoncée.
    publish(source, k.privateKey, k.keyId, '99.0.0');
    await again.page.getByRole('button', { name: 'Vérifier maintenant' }).click();
    await expect(banner).toContainText('Nouvelle version de Project OS disponible (99.0.0)');
    await banner.getByRole('button', { name: 'Plus tard' }).click();
    await expect(banner).toHaveCount(0);
    await again.app.close();
  });
});

test('mise à jour faite : dite une fois au lancement suivant, avec les nouveautés (D-1427)', async () => {
  const s = sandbox();
  const first = await launch(s);
  await creerEspace(first.page, s);
  const { version } = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as { version: string };
  await first.app.close();
  // Note laissée par l'application juste avant de lancer l'installateur.
  writeFileSync(join(reglagesDuPoste(s), 'update-problem.txt'), JSON.stringify({ to: version, message: null, said: false }));

  const again = await launch(s);
  const done = again.page.locator('[data-update-done-banner]');
  await expect(done).toContainText(`La mise à jour est faite. Vous êtes en ${version}.`);
  await shot(again.page, 'd1427-01-mise-a-jour-faite');
  await done.getByRole('button', { name: 'Voir les nouveautés' }).click();
  await expect(done).toHaveCount(0);
  await expect(again.page.getByRole('heading', { name: /Nouveautés/ }).first()).toBeVisible();
  await again.app.close();

  const third = await launch(s);
  await expect(third.page.locator('.sidebar-ws-name')).toBeVisible();
  await expect(third.page.locator('[data-update-done-banner]')).toHaveCount(0);
  await third.app.close();
});
