/**
 * Constats FDP-06 et FDP-07 (audit du 21/12/2026), dans l'application assemblée : pour une connexion **hors du poste**, une mention de
 * santé et un mot de passe écrits dans un élément partent sous étiquettes (« Santé 1 », « Secret 1 »), l'aperçu le dit
 * (« 1 mention de santé, 1 mot de passe ou clé ») ; le corps reçu par le service ne les porte pas ; la réponse affichée les
 * retraduit sur le poste ; le lieu du traitement est dit à l'aperçu et dans la liste des services (FDP-07). Même moyen d'essai que `ia-anon-etape1.spec.ts` :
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

const SANTE = 'arrêt maladie';
const DETAIL = 'dépression';
const MDP = 'Soleil2026!';
const SECRETS = [SANTE, DETAIL, 'Soleil2026'];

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

test('assistant Projet en ligne : mention de santé et mot de passe sous étiquettes, dits à l’aperçu, retraduits (FDP-06)', async () => {
  const address = lanAddress();
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  let ref = '';
  const server = await startOnlineServer(() => JSON.stringify({ answer: `L’agent est en Santé 1 : prévoir un remplaçant ; changer Secret 1. Voir [${ref}].`, sources: [ref] }));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace santé');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace santé'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace santé');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Remplacements', methodKey: 'pret.hybride' });
    const item = await api<{ ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: `Agent en ${SANTE} (${DETAIL}) ; mot de passe : ${MDP}`, fields: {} });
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
    await ouvrirProjet(page, 'Remplacements');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    const panel = page.locator('[data-project-assistant]');
    await panel.getByLabel('Votre question').fill('Qui doit être remplacé ?');
    await panel.getByRole('button', { name: 'Envoyer', exact: true }).click();

    const preview = panel.locator('[data-ask-preview]');
    const anonymized = preview.locator('[data-anonymized-preview="masque"]');
    await expect(anonymized).toBeVisible();
    await expect(preview).toContainText('2 mentions de santé, 1 mot de passe ou clé');
    // FDP-07 : lieu du traitement dit à l'aperçu ; IA jointe à une adresse réseau du poste d'essai, donc « selon l'adresse ».
    await expect(preview.locator('[data-processing-zone="depends"]')).toContainText('selon l’adresse saisie');
    const sentText = (await anonymized.locator('[data-sent-text]').textContent()) ?? '';
    expect(sentText).toContain('Agent en Santé 1 (Santé 2) ; mot de passe : Secret 1');
    // Le texte qui part (l'explication de l'aperçu cite « arrêt maladie » comme exemple : seul le texte envoyé compte).
    for (const secret of SECRETS) expect(sentText, secret).not.toContain(secret);
    await shot(page, 'fdp06-01-apercu-sante-secret');

    await panel.getByRole('button', { name: /^Envoyer à / }).click();
    const answer = panel.locator('[data-answer-current]');
    await expect(answer).toBeVisible();
    expect(server.bodies).toHaveLength(1);
    for (const secret of SECRETS) expect(server.bodies[0]!, secret).not.toContain(secret);
    await expect(answer).toContainText(`L’agent est en ${SANTE} : prévoir un remplaçant ; changer ${MDP}.`);
    await expect(answer).not.toContainText('Santé 1');

    // FDP-07 : la liste des services dit où chacun traite les données (capture de l'audit : « hors du poste » seulement).
    await rubrique(nav, 'Services d’IA');
    await expect(page.locator('tr[data-provider="deepseek"]')).toContainText('Chine (hors UE, sans décision d’adéquation)');
    await expect(page.locator('tr[data-provider="mistral"]')).toContainText('Union européenne');
    await expect(page.locator('tr[data-provider="xai"]')).toContainText('États-Unis (hors UE)');
    await expect(page.locator('tr[data-provider-config]').first()).toContainText('Selon l’adresse saisie');
    await shot(page, 'fdp07-liste-lieu-traitement');
  } finally {
    await app.close();
    await server.close();
  }
});
