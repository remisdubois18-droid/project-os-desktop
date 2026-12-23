/**
 * IA-ANON, relance 2 (UC-41) — dans l'application assemblée : un **nom de famille écrit seul** (« Mme Martin », alors
 * que « Jean Martin » est dans la liste des personnes) part sous étiquette, et la réponse le rend **tel qu'il était
 * écrit** — jamais « Mme Jean Martin ». Avec lui, un IBAN du titre part sous étiquette.
 *
 * Même moyen d'essai « en ligne » que `ia-anon-etape1` : serveur compatible OpenAI propre à l'essai, connexion saisie à
 * l'adresse réseau de la machine ; sous PROJECT_OS_REQUIRE_ACCESS=1, l'absence d'interface réseau est un échec.
 */
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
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

const KNOWN = 'Jean Martin';
const IBAN = 'FR76 3000 6000 0112 3456 7890 189';

test('nom de famille seul : masqué à l’aperçu, rendu tel qu’il était écrit dans la réponse, jamais complété par le nom entier', async () => {
  const address = lanAddress();
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  let ref = '';
  let label = 'Personne 0';
  const server = await startOnlineServer(() => JSON.stringify({ answer: `Rappeler Mme ${label} avant vendredi. Voir [${ref}].`, sources: [ref] }));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace nom seul');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace nom seul'));
    await page.getByLabel('Votre nom').fill('Zoé Qi');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace nom seul');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'people.add', { name: KNOWN });
    const item = await api<{ ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: `Appeler Mme Martin (Sophie, RH) — virement sur ${IBAN}`, fields: {} });
    ref = item.ref;

    let config = await api<{ id: string; rev: number; sendsOutside: boolean }>(page, 'providers.create', {
      providerId: 'ollama',
      baseUrl: `http://${address}:${server.port}/v1`,
      model: 'modele-simule-a',
      options: { allowInsecure: true },
    });
    expect(config.sendsOutside).toBe(true);
    const tested = await api<{ ok: boolean; error: string | null }>(page, 'providers.test', { id: config.id });
    expect(tested.ok, tested.error ?? '').toBe(true);
    config = await api(page, 'providers.get', { id: config.id });
    await api(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['project'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    const panel = page.locator('[data-project-assistant]');
    await panel.getByLabel('Votre question').fill('Qui faut-il rappeler ?');
    await panel.getByRole('button', { name: 'Envoyer', exact: true }).click();

    // Aperçu : « Martin » seul et l'IBAN sont sous étiquettes ; « Sophie », inconnue du poste, reste (limite dite à l'écran).
    const preview = panel.locator('[data-ask-preview]');
    const anonymized = preview.locator('[data-anonymized-preview="masque"]');
    await expect(anonymized).toBeVisible();
    const sentText = (await anonymized.locator('[data-sent-text]').textContent()) ?? '';
    const masked = /Appeler Mme (Personne \d+) \(Sophie, RH\) — virement sur IBAN 1/.exec(sentText);
    expect(masked, sentText).not.toBeNull();
    label = masked![1]!;
    const whole = (await preview.textContent()) ?? '';
    for (const secret of ['Martin', 'FR76', '3000 6000', '7890 189']) expect(whole, secret).not.toContain(secret);
    await expect(preview).toContainText('1 IBAN');
    expect(server.bodies).toHaveLength(0);
    await shot(page, 'ia-anon-13-nom-seul-apercu');

    // Envoi : rien de nominatif dans le corps reçu ; la réponse rend « Mme Martin », pas « Mme Jean Martin ».
    await panel.getByRole('button', { name: /^Envoyer à / }).click();
    const answer = panel.locator('[data-answer-current]');
    await expect(answer).toBeVisible();
    expect(server.bodies).toHaveLength(1);
    for (const secret of ['Martin', 'FR76', '7890 189']) expect(server.bodies[0]!, secret).not.toContain(secret);
    await expect(answer).toContainText('Rappeler Mme Martin avant vendredi.');
    await expect(answer).not.toContainText(KNOWN);
    await expect(answer).not.toContainText('Personne');
    await shot(page, 'ia-anon-14-nom-seul-reponse');
  } finally {
    await app.close();
    await server.close();
  }
});
