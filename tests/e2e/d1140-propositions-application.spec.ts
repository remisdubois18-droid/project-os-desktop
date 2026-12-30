/**
 * D-1140 à D-1142, dans l'application assemblée : permettre à ChatGPT de proposer, déposer par l'adresse locale, relire dans « Propositions », accepter
 * et refuser. L'application ChatGPT elle-même n'est pas essayée ici.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

test('permettre, déposer, relire, accepter et refuser', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const reglages = join(s.root, 'reglages-chatgpt');
  mkdirSync(reglages);
  writeFileSync(join(reglages, 'config.toml'), '');
  const { app, page } = await launch(s, { env: { CODEX_HOME: reglages } });
  const dialog = page.getByRole('dialog');
  const sain = async (ecran: string) => {
    const v = graves((await mesurerAccessibilite(page)).violations);
    expect(v, `${ecran}\n${decrire(v)}`).toEqual([]);
  };
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Lecture'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Mes projets');
    const [methode] = await appelPont<{ key: string; version: string }[]>(page, 'methods.list', {});
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouvelle paie', code: 'PAIE', methodKey: methode!.key, methodVersion: methode!.version });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Relire le contrat', fields: {} });

    await rubrique(page, 'Lecture par une IA');
    const chatgpt = page.locator('[data-reader="chatgpt"]');
    await chatgpt.getByRole('button', { name: 'Ouvrir la lecture à ChatGPT…' }).click();
    const permettre = dialog.getByLabel(/Laisser ChatGPT proposer des changements/);
    await expect(permettre).not.toBeChecked();
    await dialog.getByLabel(/Nouvelle paie/).check();
    await dialog.getByLabel(/J’accepte que ChatGPT/).check();
    // Permettre après l'accord le redemande.
    await permettre.check();
    const ouvrir = dialog.getByRole('button', { name: 'Ouvrir la lecture', exact: true });
    await expect(ouvrir).toBeDisabled();
    await dialog.getByLabel(/J’accepte que ChatGPT lise ces projets et me propose des changements/).check();
    await permettre.scrollIntoViewIfNeeded();
    await shot(page, 'd1140-01-permettre');
    await sain('permettre');
    await ouvrir.click();
    await chatgpt.getByRole('button', { name: 'Ajouter à ChatGPT' }).click();
    await expect(chatgpt.getByTestId('reading-propose')).toContainText('peut proposer des changements');

    // Écrit après le clic : la phrase au-dessus se lisait déjà avant.
    await expect.poll(() => readFileSync(join(reglages, 'config.toml'), 'utf8')).toContain('url = "');
    const config = readFileSync(join(reglages, 'config.toml'), 'utf8');
    const url = /url = "([^"]+)"/.exec(config)![1]!;
    const cle = /"X-Project-OS-Cle" = "([^"]+)"/.exec(config)![1]!;
    const outil = async (name: string, args: unknown): Promise<string> => {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Project-OS-Cle': cle }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
      return ((await r.json()) as { result: { content: { text: string }[] } }).result.content[0]!.text;
    };
    const repere = /Repère pour « proposer » : (\w+)/.exec(await outil('projets', {}))![1]!;
    const recu = await outil('proposer', {
      projet: projet.id,
      repere,
      changements: [
        { nature: 'creer', type: 'Action', titre: 'Relancer le prestataire', echeance: '2031-02-14', pourquoi: 'Sa réponse est attendue.' },
        { nature: 'modifier', reference: 'A-1', titre: 'Relire le contrat signé', pourquoi: 'Le titre précise la version.' },
      ],
    });
    expect(recu).toContain('2 changements reçus');

    const attente = page.getByTestId('reading-waiting');
    await expect(attente).toContainText('2 propositions en attente');
    expect(await appelPont<unknown[]>(page, 'items.list', { projectId: projet.id })).toHaveLength(1);
    await shot(page, 'd1140-02-en-attente');
    await sain('en attente');
    await attente.getByRole('button', { name: 'Nouvelle paie' }).click();
    await expect(page.getByText('Pourquoi, selon ChatGPT : Sa réponse est attendue.')).toBeVisible();
    await expect(page.getByText(/Déposée par ChatGPT le/)).toHaveCount(2);
    await shot(page, 'd1140-03-relire');
    await sain('relire');

    const ligne = (texte: string) => page.locator('[data-proposal-id], .proposal, li, article').filter({ hasText: texte }).last();
    await ligne('Sa réponse est attendue.').getByRole('button', { name: /^Accepter/ }).click();
    await expect.poll(async () => (await appelPont<{ title: string }[]>(page, 'items.list', { projectId: projet.id })).map((i) => i.title).sort()).toEqual(['Relancer le prestataire', 'Relire le contrat']);
    await ligne('Le titre précise la version.').getByRole('button', { name: /^Rejeter/ }).click();
    await expect.poll(async () => (await appelPont<unknown[]>(page, 'proposals.list', { projectId: projet.id, status: ['pending'] })).length).toBe(0);
    expect((await appelPont<{ title: string }[]>(page, 'items.list', { projectId: projet.id })).map((i) => i.title)).toContain('Relire le contrat');
    await shot(page, 'd1140-04-decide');
  } finally {
    await app.close();
  }
});
