/**
 * IA-ANON, étape 3 (UC-41) — dans l'application assemblée : depuis la fiche d'un élément, l'assistant remplit un champ
 * de texte après l'aperçu du texte exact (masqué, connexion hors du poste) ; le champ porte la valeur retraduite et la
 * marque « rempli par l'assistant » ; « Annuler » rend la valeur d'avant. Même moyen d'essai que l'étape 1.
 */
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { launch, sandbox, shot } from './app';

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

test('remplir un champ avec l’assistant puis annuler, depuis la fiche de l’élément', async () => {
  const address = lanAddress();
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  const server = await startOnlineServer(() => 'Personne 1 relance le prestataire et confirme la date.');
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace remplissage');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace remplissage'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace remplissage');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'people.add', { name: PERSON });
    const TITLE = `Relancer le prestataire avec ${PERSON}`;
    const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: TITLE, fields: { description: 'Ancienne description' } });
    let config = await api<{ id: string; rev: number; sendsOutside: boolean }>(page, 'providers.create', { providerId: 'ollama', baseUrl: `http://${address}:${server.port}/v1`, model: 'modele-simule-a', options: { allowInsecure: true } });
    expect((await api<{ ok: boolean }>(page, 'providers.test', { id: config.id })).ok).toBe(true);
    config = await api(page, 'providers.get', { id: config.id });
    await api(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['project'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await page.getByRole('tab', { name: 'Actions', exact: true }).click();
    await page.getByRole('button', { name: TITLE }).click();
    const fill = page.locator('[data-assistant-fill]');
    await expect(fill).toBeVisible();
    await expect(fill).toContainText('Aucun champ de cet élément n’a été rempli par l’assistant.');
    await fill.getByText('Remplir un champ avec l’assistant').click();
    await fill.getByLabel('Champ à remplir').selectOption({ label: 'Description' });
    await fill.getByLabel('Consigne (facultative)').fill('Rédige une description courte.');
    await fill.getByRole('button', { name: 'Voir ce qui serait envoyé' }).click();
    const preview = fill.locator('[data-fill-preview]');
    await expect(preview).toContainText('Les données quittent ce poste.');
    const sent = (await preview.locator('[data-sent-text]').textContent()) ?? '';
    expect(sent).toContain('Relancer le prestataire avec Personne 1');
    expect(sent).not.toContain('Durand');
    await expect(preview).toContainText('rempli tout de suite, marqué « rempli par l’assistant »');
    expect(server.bodies).toHaveLength(0);
    await shot(page, 'ia-anon-07-remplir-apercu');

    await preview.getByRole('button', { name: 'Remplir « Description »' }).click();
    const markRow = fill.locator('[data-fill-mark="description"]');
    await expect(markRow).toHaveAttribute('data-fill-state', 'annulable');
    await expect(markRow).toContainText('« Description » : rempli par l’assistant');
    expect(server.bodies).toHaveLength(1);
    expect(server.bodies[0]!).not.toContain('Durand');
    const FILLED = `${PERSON} relance le prestataire et confirme la date.`;
    expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: item.id })).fields.description).toBe(FILLED);
    await shot(page, 'ia-anon-08-champ-rempli');

    await markRow.getByRole('button', { name: 'Annuler le remplissage du champ « Description »' }).click();
    await expect(markRow).toHaveAttribute('data-fill-state', 'annule');
    expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: item.id })).fields.description).toBe('Ancienne description');
    // L'historique de l'élément montre les deux écritures ordinaires.
    const events = await api<{ changes: { field: string; before: unknown; after: unknown }[] }[]>(page, 'history.list', { entityId: item.id });
    expect(events.flatMap((e) => e.changes).filter((x) => x.field === 'fields.description')).toHaveLength(2);
    await shot(page, 'ia-anon-09-remplissage-annule');
  } finally {
    await app.close();
    await server.close();
  }
});
