/**
 * IA-REF (UC-41) — dans l'application assemblée : une demande de formule faite depuis le Studio apparaît, après
 * l'envoi, dans le tableau « Envois » de l'aide « Formule proposée par l'assistant » (envois faits depuis ce poste),
 * sans contenu ; une réponse illisible y figure aussi. Même moyen d'essai qu'IA-ANON.
 */
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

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

test('IA-REF — une demande de formule apparaît dans « Envois » après l’envoi, sans contenu', async () => {
  const address = lanAddress();
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  let reply = JSON.stringify({ formula: { op: 'sub', args: [{ field: 'montant_prevu' }, { field: 'montant_engage' }] } });
  const server = await startOnlineServer(() => reply);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace envois');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace envois'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace envois');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    let config = await api<{ id: string; rev: number; sendsOutside: boolean }>(page, 'providers.create', { providerId: 'ollama', baseUrl: `http://${address}:${server.port}/v1`, model: 'modele-simule-a', options: { allowInsecure: true } });
    expect((await api<{ ok: boolean }>(page, 'providers.test', { id: config.id })).ok).toBe(true);
    config = await api(page, 'providers.get', { id: config.id });
    await api(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['administration'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Méthodes');
    await page.getByRole('button', { name: new RegExp(`^Copier «\\s${hybride_1_0_0.name}\\s» v`) }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Types d’éléments' }).click();
    const insert = page.locator('[data-formula-by-assistant]');
    await insert.getByText('Formule proposée par l’assistant').click();
    const runs = insert.locator('[data-formula-runs]');
    await expect(runs).toContainText('Envois');
    await expect(runs).toContainText('envois faits depuis ce poste');
    await expect(runs).toContainText('Aucun envoi.');

    const INSTRUCTION = 'Le reste à engager ZQF : prévu moins engagé.';
    const send = async () => {
      await insert.getByLabel('Type d’élément').selectOption('ligne_budgetaire');
      await insert.getByLabel('Champ à calculer').selectOption('montant_realise');
      await insert.getByLabel('Ce que le champ doit calculer').fill(INSTRUCTION);
      await insert.getByRole('button', { name: 'Voir ce qui serait envoyé' }).click();
      await insert.locator('[data-formula-preview]').getByRole('button', { name: /^Demander la formule à / }).click();
    };
    await send();
    await expect(insert.locator('[data-formula-proposal="valide"]')).toBeVisible();
    const rows = runs.locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toHaveAttribute('data-formula-run', 'proposed');
    await expect(rows.first()).toContainText('Formule proposée');
    await expect(rows.first()).toContainText('Camille Test');
    await expect(rows.first()).toContainText('(modele-simule-a)');
    await expect(rows.first()).toContainText(`${address}`);
    await expect(rows.first()).toContainText(`${server.bodies[0]!.length} caractères`);
    await expect(runs.locator('thead th')).toHaveText(['Date', 'Connexion', 'Destination', 'Envoyé', 'Résultat']);

    // Une réponse illisible laisse aussi sa ligne, la plus récente d'abord.
    reply = 'Je ne sais pas écrire cette formule ZQR.';
    await send();
    await expect(insert.locator('[data-formula-failed]')).toBeVisible();
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toHaveAttribute('data-formula-run', 'unreadable');
    await expect(rows.first()).toContainText('Réponse illisible');
    await expect(rows.nth(1)).toHaveAttribute('data-formula-run', 'proposed');
    // Sans contenu : ni la consigne, ni la réponse.
    const shown = (await runs.textContent()) ?? '';
    for (const secret of ['ZQF', 'ZQR', 'prévu moins engagé', 'montant_prevu']) expect(shown, secret).not.toContain(secret);
    expect(server.bodies).toHaveLength(2);
    await runs.scrollIntoViewIfNeeded();
    await shot(page, 'ia-ref-04-envois-formule');
  } finally {
    await app.close();
    await server.close();
  }
});
