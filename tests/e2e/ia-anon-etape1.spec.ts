/**
 * IA-ANON, étape 1 (UC-41) — dans l'application assemblée : pour une connexion **hors du poste**, l'aperçu montre le
 * texte exact qui part, sous étiquettes ; le corps reçu par le service est ce texte ; la réponse affichée porte les
 * vrais noms.
 *
 * Moyen d'essai « en ligne » sans rien changer au produit ni lui faire lire une variable d'essai : un petit serveur
 * compatible OpenAI, propre à cet essai, écoute sur toutes les interfaces, et la connexion est saisie à l'adresse
 * **réseau** de la machine (pas 127.0.0.1) : le produit la tient pour « hors du poste ». Sans interface réseau, le
 * parcours est ignoré (et le dit).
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

const PERSON = 'Mia Durand-Vasseur';
const EMAIL = 'mia.durand@structure.example';
const PHONE = '04 65 71 55 00';
const SECRETS = [PERSON, 'Durand', EMAIL, PHONE, '12 500'];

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

test('assistant Projet en ligne : aperçu sous étiquettes, corps reçu = aperçu, réponse aux vrais noms', async () => {
  const address = lanAddress();
  // Relance 1 (M4) : jamais ignoré sans bruit — sous PROJECT_OS_REQUIRE_ACCESS=1 (recette), l'absence d'interface réseau est un échec.
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  let ref = '';
  const server = await startOnlineServer(() => JSON.stringify({ answer: `Personne 1 doit être relancée (Courriel 1). Voir [${ref}].`, sources: [ref] }));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace masquage');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace masquage'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace masquage');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'people.add', { name: PERSON });
    const item = await api<{ ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: `Relancer ${PERSON} (${EMAIL}, ${PHONE}) pour 12 500 €`, fields: {} });
    ref = item.ref;

    // Connexion à l'adresse réseau de la machine : « hors du poste » pour le produit.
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
    await panel.getByLabel('Votre question').fill(`Que doit faire ${PERSON} ?`);
    await panel.getByRole('button', { name: 'Envoyer', exact: true }).click();

    // L'aperçu : texte exact, sous étiquettes, lisible sans ouvrir le détail ; aucune donnée masquée à l'écran de l'aperçu.
    const preview = panel.locator('[data-ask-preview]');
    await expect(preview).toContainText('Les données quittent ce poste.');
    const anonymized = preview.locator('[data-anonymized-preview="masque"]');
    await expect(anonymized).toBeVisible();
    await expect(anonymized).toContainText('Texte exact qui part vers l’IA en ligne');
    await expect(preview).toContainText('remplacé par des étiquettes');
    await expect(preview).toContainText('ni envoyée ni enregistrée');
    const sentText = (await anonymized.locator('[data-sent-text]').textContent()) ?? '';
    expect(sentText).toContain('Relancer Personne 1 (Courriel 1, Téléphone 1) pour Montant A');
    expect(sentText).toContain('Question : Que doit faire Personne 1 ?');
    expect(sentText).toContain(`[${ref}]`);
    const whole = (await preview.textContent()) ?? '';
    for (const secret of SECRETS) expect(whole, secret).not.toContain(secret);
    expect(server.bodies).toHaveLength(0);
    await shot(page, 'ia-anon-01-apercu-etiquettes');

    // Envoi : le service reçoit le texte de l'aperçu, rien de nominatif ; la réponse affichée porte les vrais noms.
    await preview.getByText('Contenu exact de la requête').click();
    const shownBody = (await preview.locator('pre').textContent()) ?? '';
    await panel.getByRole('button', { name: /^Envoyer à / }).click();
    const answer = panel.locator('[data-answer-current]');
    await expect(answer).toBeVisible();
    expect(server.bodies).toHaveLength(1);
    expect(server.bodies[0]).toBe(shownBody);
    expect((JSON.parse(server.bodies[0]!) as { messages: { content: string }[] }).messages[1]!.content).toBe(sentText);
    for (const secret of SECRETS) expect(server.bodies[0]!, secret).not.toContain(secret);
    await expect(answer).toContainText(`${PERSON} doit être relancée (${EMAIL}).`);
    await expect(answer).not.toContainText('Personne 1');
    await shot(page, 'ia-anon-02-reponse-retraduite');
  } finally {
    await app.close();
    await server.close();
  }
});
