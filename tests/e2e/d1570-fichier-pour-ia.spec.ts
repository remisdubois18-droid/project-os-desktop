/**
 * D-1570 (UC-41) : donner un fichier Word ou PDF à l'assistant « Réunion — actions ». Choisi ou déposé, son texte remplit la case, se relit,
 * et rien ne part avant l'accord. Fournisseur local simulé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pdfLignes } from '../fixtures/pdf-lignes';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { teamsDocx } from '../helpers/teams-docx';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const WORD = 'Alice envoie le compte rendu avant le 5 octobre.';

test('un fichier Word choisi, puis un PDF déposé : texte repris, relu, envoyé sur accord', async () => {
  const server = await startSimulatedAssistantServer();
  /** Ce qui part vers le modèle ; le lieu du modèle est redemandé avant chaque envoi, sans texte de la personne (D-1485). */
  const envois = () => server.requests.filter((r) => r.method === 'POST' && !r.path.endsWith('/api/show')).length;
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace fichier');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace fichier'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace fichier');
    await api(page, 'projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const created = await api<{ id: string }>(page, 'providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'modele-simule-a' });
    await api(page, 'providers.test', { id: created.id });
    const [config] = await api<{ id: string; rev: number }[]>(page, 'providers.list', {});
    await api(page, 'providers.enable', { id: config!.id, rev: config!.rev, consent: true, assistants: ['meeting-actions'] });

    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Travaux');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    const field = page.getByLabel('Texte à lire par l’IA');
    const picker = page.getByLabel('Fichier dont le texte est repris');
    const before = envois();

    // Un fichier qui ne se lit pas : la case garde ce qu'elle a.
    await field.fill('Mes notes');
    await picker.setInputFiles({ name: 'budget.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
    await expect(page.getByRole('alert')).toContainText('Ce type de fichier ne se lit pas ici.');
    await expect(field).toHaveValue('Mes notes');

    await picker.setInputFiles({ name: 'Courrier.docx', mimeType: 'application/octet-stream', buffer: teamsDocx([WORD, 'Bob prépare le budget révisé.']) });
    await expect(field).toHaveValue(`${WORD}\nBob prépare le budget révisé.`);
    await expect(page.getByRole('status').filter({ hasText: 'Courrier.docx' })).toContainText('Relisez-le avant de l’envoyer');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await field.scrollIntoViewIfNeeded();
    await shot(page, 'd1570-01-word-repris');
    // Un second fichier refusé ne fait pas perdre le retour au texte d'avant.
    await picker.setInputFiles({ name: 'Ancien.doc', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
    await expect(page.getByRole('alert')).toContainText('enregistrez-le en .docx');
    await page.getByRole('button', { name: 'Remettre le texte d’avant' }).click();
    await expect(field).toHaveValue('Mes notes');

    // Un PDF déposé sur la case, lu par le vrai lecteur isolé.
    const transfer = await page.evaluateHandle((data) => {
      const w = globalThis as unknown as { DataTransfer: new () => { items: { add(f: File): void } } };
      const t = new w.DataTransfer();
      t.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'Lettre.pdf'));
      return t;
    }, pdfLignes(['Alice envoie le compte rendu', 'avant le 5 octobre.']).toString('base64'));
    await field.dispatchEvent('dragover', { dataTransfer: transfer });
    await expect(page.getByText('Son texte est repris dans la case, à relire.')).toBeVisible();
    await shot(page, 'd1570-02-depot');
    await field.dispatchEvent('drop', { dataTransfer: transfer });
    await expect(field).toHaveValue(WORD);
    expect(envois()).toBe(before);

    await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
    const preview = page.getByLabel('Données envoyées');
    await preview.getByText('Contenu exact de la requête').click();
    await expect(preview.locator('pre')).toContainText(WORD);
    await preview.getByRole('button', { name: /^Envoyer à / }).click();
    await expect(page.getByRole('status').filter({ hasText: 'propositions à valider.' })).toContainText('Aucun élément n’a été créé.');
    expect(envois()).toBe(before + 1);
    await shot(page, 'd1570-03-propositions');
  } finally {
    await app.close();
    await server.close();
  }
});
