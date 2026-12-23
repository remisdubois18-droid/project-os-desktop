/**
 * IA-REF (UC-41) — dans l'application assemblée : depuis la fiche d'une tâche, l'assistant remplit le champ « Élément du
 * carnet » (champ « référence ») après l'aperçu qui montre la liste des éléments désignables, masquée (connexion hors
 * du poste) ; une réponse hors liste n'écrit rien ; une référence de la liste écrit l'élément, marqué « Rempli par
 * l'assistant » à côté du champ ; « Annuler » rend la valeur d'avant. Même moyen d'essai qu'IA-ANON.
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

test('IA-REF — remplir un champ « référence » : liste masquée à l’aperçu, réponse vérifiée, marque à côté du champ, annulation', async () => {
  const address = lanAddress();
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (connexion « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : la connexion « hors du poste » ne peut pas être simulée.');
  let reply = 'H-99';
  const server = await startOnlineServer(() => reply);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace référence');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace référence'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace référence');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'people.add', { name: PERSON });
    const h1 = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'histoire', title: `Atelier avec ${PERSON} (${EMAIL})`, fields: {} });
    const h2 = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'histoire', title: 'Annuaire des agents', fields: {} });
    expect([h1.ref, h2.ref]).toEqual(['H-1', 'H-2']);
    const TITLE = 'Écrire le courrier aux agents';
    const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'tache', title: TITLE, fields: { histoire: h1.id } });
    let config = await api<{ id: string; rev: number; sendsOutside: boolean }>(page, 'providers.create', { providerId: 'ollama', baseUrl: `http://${address}:${server.port}/v1`, model: 'modele-simule-a', options: { allowInsecure: true } });
    expect((await api<{ ok: boolean }>(page, 'providers.test', { id: config.id })).ok).toBe(true);
    config = await api(page, 'providers.get', { id: config.id });
    await api(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['project'] });
    const histoire = async () => (await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: item.id })).fields.histoire ?? null;

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Tableau des tâches', { exact: true });
    await page.getByRole('button', { name: TITLE }).first().click();
    const fill = page.locator('[data-assistant-fill]');
    await expect(fill).toBeVisible();
    await fill.getByText('Remplir un champ avec l’assistant').click();
    // Résultat 1 : le champ « référence » est proposé.
    await fill.getByLabel('Champ à remplir').selectOption({ label: 'Élément du carnet' });
    await fill.getByRole('button', { name: 'Voir ce qui serait envoyé' }).click();
    const preview = fill.locator('[data-fill-preview]');
    await expect(preview).toContainText('Les données quittent ce poste.');
    // Résultat 3 : la liste est montrée avant l'accord, masquée, références lisibles ; rien n'est encore parti.
    const sent = (await preview.locator('[data-sent-text]').textContent()) ?? '';
    expect(sent).toContain('Éléments que le champ peut désigner');
    expect(sent).toMatch(/- \[H-1\] Atelier avec Personne \d+ \(Courriel \d+\)/);
    expect(sent).toContain('- [H-2] Annuaire des agents');
    expect(sent).toContain('Valeur actuelle du champ : [H-1]');
    for (const secret of [PERSON, 'Durand', EMAIL, h1.id, h2.id]) expect(sent, secret).not.toContain(secret);
    await expect(preview).toContainText('Les titres de 2 éléments partent ; seuls les noms, montants et coordonnées connus de ce poste sont masqués : relisez la liste.');
    expect(server.bodies).toHaveLength(0);
    await shot(page, 'ia-ref-01-apercu-liste-masquee');

    // Résultat 4 : une référence hors de la liste envoyée — dit à l'écran, rien n'est écrit, aucune marque.
    await preview.getByRole('button', { name: 'Remplir « Élément du carnet »' }).click();
    await expect(fill.locator('[data-fill-failed]')).toContainText('la réponse n’est pas la référence d’un élément de la liste envoyée');
    await expect(fill.locator('[data-fill-failed]')).toContainText('rien n’a été écrit');
    expect(await histoire()).toBe(h1.id);
    await expect(page.locator('[data-field-fill-mark]')).toHaveCount(0);
    expect(server.bodies).toHaveLength(1);

    // Une référence de la liste : l'élément est écrit, la marque est à côté du champ.
    reply = '[H-2]';
    await fill.getByRole('button', { name: 'Voir ce qui serait envoyé' }).click();
    await fill.locator('[data-fill-preview]').getByRole('button', { name: 'Remplir « Élément du carnet »' }).click();
    const fieldMark = page.locator('[data-field-fill-mark="histoire"]');
    await expect(fieldMark).toContainText('Rempli par l’assistant');
    expect(await histoire()).toBe(h2.id);
    await expect(page.locator('#item-f-histoire')).toHaveValue(h2.id);
    expect(await fieldMark.evaluate((el) => !!el.parentElement?.parentElement?.querySelector('#item-f-histoire'))).toBe(true);
    expect(server.bodies).toHaveLength(2);
    for (const body of server.bodies) for (const secret of [PERSON, 'Durand', EMAIL]) expect(body, secret).not.toContain(secret);
    const markRow = fill.locator('[data-fill-mark="histoire"]');
    await expect(markRow).toHaveAttribute('data-fill-state', 'annulable');
    await fieldMark.scrollIntoViewIfNeeded();
    await shot(page, 'ia-ref-02-champ-reference-rempli');

    // Résultat 5 : « Annuler » à côté du champ rend la valeur d'avant, par une écriture ordinaire visible à l'historique.
    await fieldMark.getByRole('button', { name: 'Annuler le remplissage du champ « Élément du carnet »' }).click();
    await expect(page.locator('[data-field-fill-mark]')).toHaveCount(0);
    expect(await histoire()).toBe(h1.id);
    await expect(page.locator('#item-f-histoire')).toHaveValue(h1.id);
    await expect(markRow).toHaveAttribute('data-fill-state', 'annule');
    const events = await api<{ changes: { field: string; before: unknown; after: unknown }[] }[]>(page, 'history.list', { entityId: item.id });
    expect(events.flatMap((e) => e.changes).filter((x) => x.field === 'fields.histoire')).toHaveLength(2);
    await shot(page, 'ia-ref-03-remplissage-annule');
  } finally {
    await app.close();
    await server.close();
  }
});
