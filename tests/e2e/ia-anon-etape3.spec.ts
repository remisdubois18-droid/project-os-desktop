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
  // Relance 1 (M4) : jamais ignoré sans bruit — sous PROJECT_OS_REQUIRE_ACCESS=1 (recette), l'absence d'interface réseau est un échec.
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  const server = await startOnlineServer(() => 'Personne 1 relance le prestataire et confirme la date.');
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace remplissage');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace remplissage'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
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

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Actions', { exact: true });
    await page.getByRole('button', { name: TITLE }).click();
    const fill = page.locator('[data-assistant-fill]');
    await expect(fill).toBeVisible();
    await expect(fill).toContainText('Aucun champ de cet élément n’a été rempli par l’assistant.');
    await expect(page.locator('[data-field-fill-mark]')).toHaveCount(0);
    await fill.getByText('Remplir un champ avec l’assistant').click();
    // Relance 1 (I6) : fiche avec des modifications non enregistrées — l'aperçu est bloqué, l'écran dit pourquoi.
    const title = page.locator('#item-title');
    await title.fill(`${TITLE} (modifié)`);
    await expect(fill.locator('[data-fill-unsaved]')).toContainText('saisie non enregistrée');
    await expect(fill.getByRole('button', { name: 'Voir ce qui serait envoyé' })).toBeDisabled();
    await title.fill(TITLE);
    await expect(fill.locator('[data-fill-unsaved]')).toHaveCount(0);
    await expect(fill.getByRole('button', { name: 'Voir ce qui serait envoyé' })).toBeEnabled();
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
    // Relance 1 (I6) : le champ affiché porte la valeur retraduite, et la marque est à côté de lui, dans le formulaire.
    // EDITEUR (D-258) : la fiche ouverte montre l'éditeur riche, rechargé avec la valeur remplie ; la suite lit la zone de texte « avec ses marques ».
    await expect(page.getByTestId('rich-editor-input')).toHaveText(FILLED);
    await page.getByTestId('rich-editor-input').focus(); // ERG-03 (audit du 21/12) : la barre paraît quand on écrit dans la description
    await page.getByRole('button', { name: 'Modifier avec les signes de mise en forme' }).click();
    const descriptionField = page.locator('textarea#item-f-description');
    await expect(descriptionField).toHaveValue(FILLED);
    const fieldMark = page.locator('[data-field-fill-mark="description"]');
    await expect(fieldMark).toBeVisible();
    await expect(fieldMark).toContainText('Rempli par l’assistant');
    expect(await fieldMark.evaluate((el) => !!el.parentElement?.parentElement?.querySelector('#item-f-description'))).toBe(true);
    await expect(page.locator('[data-field-fill-mark]')).toHaveCount(1);
    await shot(page, 'ia-anon-08-champ-rempli');

    await markRow.getByRole('button', { name: 'Annuler le remplissage du champ « Description »' }).click();
    await expect(markRow).toHaveAttribute('data-fill-state', 'annule');
    expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: item.id })).fields.description).toBe('Ancienne description');
    await expect(descriptionField).toHaveValue('Ancienne description');
    await expect(page.locator('[data-field-fill-mark]')).toHaveCount(0);
    // L'historique de l'élément montre les deux écritures ordinaires.
    const events = await api<{ changes: { field: string; before: unknown; after: unknown }[] }[]>(page, 'history.list', { entityId: item.id });
    expect(events.flatMap((e) => e.changes).filter((x) => x.field === 'fields.description')).toHaveLength(2);
    await shot(page, 'ia-anon-09-remplissage-annule');
  } finally {
    await app.close();
    await server.close();
  }
});

test('relance 1 — remplir un champ « personne » : aucun nom ne part, le vrai nom est écrit et marqué à côté du champ ; « Annuler » à côté du champ', async () => {
  const address = lanAddress();
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  let reply = 'Personne 1';
  const server = await startOnlineServer(() => reply);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace personne');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace personne'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace personne');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'people.add', { name: PERSON });
    const TITLE = `Relancer le prestataire avec ${PERSON}`;
    const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: TITLE, fields: {} });
    let config = await api<{ id: string; rev: number }>(page, 'providers.create', { providerId: 'ollama', baseUrl: `http://${address}:${server.port}/v1`, model: 'modele-simule-a', options: { allowInsecure: true } });
    expect((await api<{ ok: boolean }>(page, 'providers.test', { id: config.id })).ok).toBe(true);
    config = await api(page, 'providers.get', { id: config.id });
    await api(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['project'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Actions', { exact: true });
    await page.getByRole('button', { name: TITLE }).click();
    const fill = page.locator('[data-assistant-fill]');
    await fill.getByText('Remplir un champ avec l’assistant').click();
    await fill.getByLabel('Champ à remplir').selectOption({ label: 'Responsable' });
    await fill.getByRole('button', { name: 'Voir ce qui serait envoyé' }).click();
    const preview = fill.locator('[data-fill-preview]');
    const sent = (await preview.locator('[data-sent-text]').textContent()) ?? '';
    expect(sent).toContain('« Responsable »');
    expect(sent).toContain('le nom d’une seule personne');
    expect(sent).toContain('avec Personne 1');
    expect(sent).not.toContain('Durand');

    // Une étiquette que ce poste n'a pas posée : dite à l'écran, rien n'est écrit, aucune marque.
    reply = 'Personne 9';
    await preview.getByRole('button', { name: 'Remplir « Responsable »' }).click();
    await expect(fill.locator('[data-fill-failed]')).toContainText('« Personne 9 »');
    await expect(fill.locator('[data-fill-failed]')).toContainText('rien n’a été écrit');
    expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: item.id })).fields.responsable ?? null).toBeNull();
    await expect(page.locator('[data-field-fill-mark]')).toHaveCount(0);

    // L'étiquette posée par ce poste : le vrai nom est écrit dans le champ affiché, la marque est à côté du champ.
    reply = 'Personne 1';
    await fill.getByRole('button', { name: 'Voir ce qui serait envoyé' }).click();
    await fill.locator('[data-fill-preview]').getByRole('button', { name: 'Remplir « Responsable »' }).click();
    const fieldMark = page.locator('[data-field-fill-mark="responsable"]');
    await expect(fieldMark).toContainText('Rempli par l’assistant');
    await expect(page.locator('#item-f-responsable')).toHaveValue(PERSON);
    expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: item.id })).fields.responsable).toBe(PERSON);
    expect(server.bodies).toHaveLength(2);
    for (const body of server.bodies) expect(body).not.toContain('Durand');
    await fieldMark.scrollIntoViewIfNeeded();
    await expect(fieldMark).toBeVisible();
    await shot(page, 'ia-anon-12-personne-remplie');

    // « Annuler » à côté du champ : la valeur d'avant (vide) revient, la marque disparaît.
    await fieldMark.getByRole('button', { name: 'Annuler le remplissage du champ « Responsable »' }).click();
    await expect(page.locator('[data-field-fill-mark]')).toHaveCount(0);
    await expect(page.locator('#item-f-responsable')).toHaveValue('');
    expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: item.id })).fields.responsable ?? null).toBeNull();
  } finally {
    await app.close();
    await server.close();
  }
});
