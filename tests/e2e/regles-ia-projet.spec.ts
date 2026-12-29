/**
 * D-1010 à D-1013 (UC-41), dans l'application assemblée, avec une connexion tenue pour « hors du poste » (même moyen que `ia-anon-etape1`) :
 * mots toujours masqués et aperçu à chaque question réglés dans la Fiche projet, écart montré sous la réponse, projet interdit.
 */
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const lanAddress = (): string | null =>
  Object.values(networkInterfaces())
    .flat()
    .find((i) => i && !i.internal && i.family === 'IPv4')?.address ?? null;

/** Serveur compatible OpenAI de l'essai : liste de modèles et clavardage ; garde les corps reçus. */
async function startOnlineServer(reply: () => string) {
  const bodies: string[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') return res.end(JSON.stringify({ data: [{ id: 'modele-simule-a' }] }));
      const test = body.includes('Test de connexion');
      if (!test) bodies.push(body);
      res.end(JSON.stringify({ model: 'modele-simule-a', choices: [{ message: { role: 'assistant', content: test ? 'ok' : reply() } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '0.0.0.0', resolve));
  return { port: (server.address() as AddressInfo).port, bodies, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

test('Fiche projet : mots masqués, aperçu à chaque question, écart signalé, puis projet interdit aux IA en ligne', async () => {
  const address = lanAddress();
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale : la connexion « hors du poste » ne peut pas être simulée.');
  const server = await startOnlineServer(() => JSON.stringify({ answer: 'Pour Masqué 1, A-1 est terminée.', sources: ['A-1'] }));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace IA'));
    await page.getByLabel('Votre nom').fill('Camille Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Mes projets');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer Hélianthe' });
    await api(page, 'vault.create', { password: 'mot-de-passe-coffre-assistant-ia' });
    const c = await api<{ id: string; rev: number }>(page, 'providers.create', { providerId: 'openai', baseUrl: `http://${address}:${server.port}/v1`, model: 'modele-simule-a', options: { allowInsecure: true } });
    await api(page, 'providers.setKey', { id: c.id, key: 'sk-cle-factice-e2e-regles-0042' });
    await api(page, 'providers.test', { id: c.id });
    const { rev } = await api<{ rev: number }>(page, 'providers.get', { id: c.id });
    await api(page, 'providers.enable', { id: c.id, rev, consent: true, assistants: ['project'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Fiche projet');
    const card = page.getByTestId('project-ai-rules');
    await card.getByLabel('Mot ou expression à masquer').fill('Hélianthe');
    await card.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(card.getByRole('button', { name: 'Retirer « Hélianthe »' })).toBeVisible();
    await card.getByRole('checkbox', { name: 'Montrer ce qui part à chaque question' }).check();
    await expect(card.getByRole('checkbox', { name: 'Montrer ce qui part à chaque question' })).toBeEnabled();
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'd1010-fiche-regles-ia');

    await ongletProjet(page, 'Assistant IA', { exact: true });
    const conv = page.locator('[data-project-assistant]');
    const pending = conv.locator('[data-pending-preview]');
    for (const [i, question] of ['Où en est Hélianthe ?', 'Et ensuite ?'].entries()) {
      await conv.getByLabel('Votre question').fill(question);
      await conv.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await expect(pending).toContainText('Avant chaque question');
      await expect(pending.locator('[data-masked-count]')).toContainText('de votre liste');
      expect(server.bodies).toHaveLength(i);
      await pending.getByRole('button', { name: /^Envoyer à/ }).click();
      await expect(conv.locator('[data-turn]').nth(i).locator('[data-answer-text]')).toContainText('Pour Hélianthe, A-1 est terminée.');
    }
    for (const body of server.bodies) expect(body).not.toMatch(/h[ée]lianthe/i);
    const last = conv.locator('[data-turn]').last();
    await expect(last.locator('[data-answer-gaps]')).toContainText('1 écart');
    await expect(last.locator('[data-gaps]')).toContainText('son état est');
    await last.scrollIntoViewIfNeeded();
    await shot(page, 'd1013-reponse-avec-ecart');

    await ongletProjet(page, 'Fiche projet');
    await card.getByRole('checkbox', { name: 'Interdire ce projet aux IA en ligne' }).check();
    await expect(page.getByText('Projet interdit aux IA en ligne')).toBeVisible();
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await expect(conv.locator('[data-online-forbidden]')).toBeVisible();
    await conv.getByLabel('Votre question').fill('Encore ?');
    await conv.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(conv.getByText('rien n’a été envoyé')).toBeVisible();
    expect(server.bodies).toHaveLength(2);
    await shot(page, 'd1010-projet-interdit');
  } finally {
    await app.close();
    await server.close();
  }
});
