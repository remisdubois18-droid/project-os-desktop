/**
 * Accord d'un envoi (chantier `accord-envoi`), dans l'application assemblée, contre le serveur SMTP simulé local : aperçu
 * d'un courriel, relecture au-delà d'un changement de minute, envoi réussi ; le même accord rejoué est refusé ; un aperçu
 * de plus de dix minutes est refusé, puis refait et envoyé. L'horloge de la partie locale est avancée par l'essai
 * (`horloge-decalee.cjs`, sources seulement).
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} → ${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('courriel relu plus d’une minute : envoyé une seule fois ; après dix minutes, l’aperçu est à refaire', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée (aiguillage d’essai ignoré)');
  const mail = await startSimulatedMail();
  const s = sandbox();
  const clockFile = join(s.root, 'decalage-horloge.txt');
  let offset = 0;
  const avancer = async (ms: number) => {
    writeFileSync(clockFile, String((offset += ms)));
    await new Promise((r) => setTimeout(r, 300)); // attente voulue : le décalage est relu toutes les 50 ms
  };
  await avancer(0);
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clockFile } });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace accord');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace accord'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace accord');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const account = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await api(page, 'connectors.mailSetSecret', { id: account.id, secret: mail.password });
    await rubrique(page, 'Connecteurs');
    const card = page.getByRole('region', { name: 'Messagerie' }).locator('[data-mail-account="Boîte du projet"]');
    await card.getByLabel('Destinataires').fill('alice@exemple.test');
    await card.getByLabel('Objet').fill('Point d’étape');
    await card.getByLabel('Texte', { exact: true }).fill('Bonjour.');
    const see = card.getByRole('button', { name: 'Voir le message exact' });
    const preview = card.getByLabel('Message exact');
    const agree = preview.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.');
    const go = preview.getByRole('button', { name: 'Envoyer', exact: true });

    // Aperçu cinq secondes après le début d'une minute de l'horloge décalée ; l'empreinte de cet aperçu est relue par l'API.
    await avancer(65_000 - (Date.now() % 60_000));
    await see.click();
    await expect(agree).toBeVisible();
    const input = { id: account.id, to: ['alice@exemple.test'], subject: 'Point d’étape', body: 'Bonjour.' };
    const { fingerprint, message } = await api<{ fingerprint: string; message: string }>(page, 'connectors.mailPreviewSend', input);

    // Relecture : la minute change (deux fois), puis accord et envoi.
    await avancer(120_000);
    await agree.check();
    await go.click();
    await expect(card.getByRole('status')).toContainText('Message « Point d’étape » envoyé.');
    expect(mail.received.map((m) => m.data)).toEqual([message]);

    // Le même accord ne repart pas.
    await expect(api(page, 'connectors.mailSend', { ...input, fingerprint, consent: true })).rejects.toThrow(/un accord ne sert qu’une fois/);
    expect(mail.received).toHaveLength(1);

    // Aperçu oublié onze minutes : refusé, rien ne part ; refait, il part.
    await avancer(60_000);
    await see.click();
    await agree.check();
    await avancer(11 * 60_000);
    await go.click();
    await expect(card).toContainText('Cet aperçu n’est plus valable : il sert pendant 10 minutes');
    expect(mail.received).toHaveLength(1);
    await see.click();
    await agree.check();
    await go.click();
    await expect.poll(() => mail.received.length).toBe(2);
  } finally {
    await app.close();
    await mail.close();
  }
});
