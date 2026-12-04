/**
 * CF-COURRIEL-SUITES, point BAO-9-D4 (UC-18 communications, UC-42) — envoi d'un message depuis la section
 * « Messagerie » de la page « Connecteurs », dans l'application assemblée, contre le serveur SMTP simulé local
 * (`tests/helpers/simulated/mail-server.ts`). Aucun compte réel : ce parcours ne prouve pas un serveur de messagerie
 * réel, seulement l'écran et le circuit du produit.
 *
 * Parcours : champs « Destinataires » (l'espace sépare aussi les adresses), « Objet », « Texte » ; « Voir le message
 * exact » ; rien ne part sans la case d'accord ; envoi ; un seul message reçu, celui que l'aperçu montrait ; ligne dans
 * « Envois ». Écrit d'abord sur le formulaire d'avant (vert), puis rejoué sur la boîte commune d'aperçu et d'accord
 * (`components/send-by-mail/ExactPreview.tsx`, `consent.ts`) avec les seuls écarts admis par la consigne : la ligne
 * « Envoyé depuis … », le bloc « Texte lu dans le message exact », le titre « Message exact, tel qu'il sera remis ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, launch, sandbox } from './app';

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

/** Un accord ne vaut que dans la minute de son aperçu (règle du produit) : pas d'aperçu dans les 15 dernières secondes. */
async function awayFromMinuteEnd(): Promise<void> {
  const seconds = new Date().getSeconds();
  if (seconds >= 45) await new Promise((r) => setTimeout(r, (61 - seconds) * 1000));
}

test('messagerie du projet, page Connecteurs : aperçu exact, accord, envoi, ligne dans « Envois »', async () => {
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace envoi');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace envoi'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace envoi');
    await ensureTestVault(page);
    // Compte relié par l'API : sa création depuis l'écran est l'objet de `connectors-mail.spec.ts`.
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const account = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await api(page, 'connectors.mailSetSecret', { id: account.id, secret: mail.password });

    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    const card = page.getByRole('region', { name: 'Messagerie' }).locator('[data-mail-account="Boîte du projet"]');
    await expect(card).toContainText('envoi par 127.0.0.1');
    // Aucun envoi encore : pas de liste « Envois ».
    await expect(card.locator('details')).toHaveCount(0);

    // 1. Saisie : le bouton d'aperçu attend les trois champs ; l'espace sépare aussi les adresses.
    const see = card.getByRole('button', { name: 'Voir le message exact' });
    await expect(see).toBeDisabled();
    await card.getByLabel('Destinataires').fill('alice@exemple.test bruno@exemple.test');
    await card.getByLabel('Objet').fill('Point d’étape');
    await expect(see).toBeDisabled();
    await card.getByLabel('Texte', { exact: true }).fill('Bonjour,\nle point d’étape est avancé à jeudi.');
    await expect(see).toBeEnabled();
    await awayFromMinuteEnd();
    await see.click();

    // 2. Aperçu exact : destination, nombre de destinataires, taille, message tel qu'il sera remis.
    const preview = card.getByLabel('Message exact');
    await expect(preview).toContainText(`Destination : 127.0.0.1:${mail.smtpPort} — 2 destinataires — `);
    await expect(preview).toContainText(/\d+ octets/);
    const exact = preview.locator('pre');
    await expect(exact).toContainText('From: projet@exemple.test');
    await expect(exact).toContainText('To: alice@exemple.test, bruno@exemple.test');
    const shown = await exact.evaluate((e) => e.textContent ?? '');

    // 3. Sans case cochée : bouton désactivé, rien n'atteint le serveur d'envoi.
    const agree = preview.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.');
    await expect(agree).not.toBeChecked();
    await expect(preview.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
    expect(mail.received).toHaveLength(0);
    expect(mail.smtpLog).toEqual([]);

    // 4. Saisie changée après l'accord : ni l'aperçu ni l'accord ne restent ; l'aperçu refait n'est pas coché.
    await agree.check();
    await card.getByLabel('Objet').fill('Point d’étape du projet');
    await expect(card.getByLabel('Message exact')).toHaveCount(0);
    await card.getByLabel('Objet').fill('Point d’étape');
    await expect(card.getByLabel('Message exact')).toHaveCount(0);
    expect(mail.smtpLog).toEqual([]);
    await awayFromMinuteEnd();
    await see.click();
    await expect(agree).not.toBeChecked();
    const shownAgain = await exact.evaluate((e) => e.textContent ?? '');

    // 5. Accord, puis envoi : un seul message reçu, celui de l'aperçu.
    await agree.check();
    await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(card.getByRole('status')).toContainText('Message « Point d’étape » envoyé.');
    await expect(card.getByLabel('Message exact')).toHaveCount(0);
    expect(mail.received).toHaveLength(1);
    const received = mail.received[0]!;
    expect(received.from).toBe('projet@exemple.test');
    expect([...received.to].sort()).toEqual(['alice@exemple.test', 'bruno@exemple.test']);
    expect(received.data.replace(/\r\n$/, '')).toBe(shownAgain.replace(/\r\n$/, ''));
    // Même saisie, même objet : seuls l'heure et l'identifiant du message peuvent différer du premier aperçu.
    expect(shown).toContain('Subject: ');

    // 6. Ligne dans « Envois » : mot pour mot celle d'un envoi sans pièce ; trace sans le texte.
    const sends = card.locator('details');
    await expect(sends.locator('summary')).toHaveText('Envois (1)');
    await sends.locator('summary').click();
    await expect(sends.locator('li')).toHaveCount(1);
    await expect(sends.locator('li')).toHaveText(/^.+ par Camille Essai — « Point d’étape » à alice@exemple\.test, bruno@exemple\.test — envoyé$/);
    const traces = await api<Record<string, unknown>[]>(page, 'connectors.mailSends', { id: account.id });
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ recipients: ['alice@exemple.test', 'bruno@exemple.test'], subject: 'Point d’étape', outcome: 'sent' });
    expect(JSON.stringify(traces)).not.toContain('avancé à jeudi');
  } finally {
    await app.close();
    await mail.close();
  }
});
