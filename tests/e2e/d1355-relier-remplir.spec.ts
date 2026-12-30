/**
 * D-1355 et D-1356, dans l'application assemblée : ChatGPT propose de relier deux tâches et de remplir un champ ajouté par la personne ; elle relit,
 * accepte, et voit pourquoi une boucle ne s'accepte pas. L'application ChatGPT elle-même n'est pas essayée ici.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

test('relier deux tâches et remplir un champ ajouté, après accord', async () => {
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
    for (const title of ['Choisir le prestataire', 'Signer le contrat', 'Installer']) await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title, fields: {} });
    const { project } = await appelPont<{ project: { rev: number } }>(page, 'projects.get', { id: projet.id });
    const champ = { typeKey: 'action', label: 'Avis du client', type: 'enum', section: null, options: ['Favorable', 'Réservé'] };
    const { scope } = await appelPont<{ scope: string }>(page, 'projects.fieldPlan', { id: projet.id, field: champ });
    await appelPont(page, 'projects.addField', { id: projet.id, rev: project.rev, field: champ, scope });

    await rubrique(page, 'Lecture par une IA');
    const chatgpt = page.locator('[data-reader="chatgpt"]');
    await chatgpt.getByRole('button', { name: 'Ouvrir la lecture à ChatGPT…' }).click();
    const permettre = dialog.getByLabel(/Laisser ChatGPT proposer des changements/);
    await dialog.getByLabel(/Nouvelle paie/).check();
    await dialog.getByLabel(/J’accepte que ChatGPT/).check();
    await permettre.check();
    await expect(dialog).toContainText('un lien entre deux éléments');
    await dialog.getByLabel(/J’accepte que ChatGPT/).check();
    await permettre.scrollIntoViewIfNeeded();
    await shot(page, 'd1355-01-permettre');
    await dialog.getByRole('button', { name: 'Ouvrir la lecture', exact: true }).click();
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
    expect(await outil('element', { projet: projet.id, reference: 'A-2' })).toContain('Avis du client (un choix : Favorable ; Réservé)');
    const proposer = (...changements: unknown[]) => outil('proposer', { projet: projet.id, repere, changements });
    expect(
      await proposer(
        { nature: 'relier', reference: 'A-2', relation: 'attend', avec: 'A-1', pourquoi: 'Le contrat suit le choix.' },
        { nature: 'modifier', reference: 'A-2', champs: [{ nom: 'Avis du client', valeur: 'Favorable' }], pourquoi: 'Le client a dit oui.' },
        { nature: 'relier', reference: 'A-1', relation: 'attend', avec: 'A-2', pourquoi: 'À l’envers.' },
      ),
    ).toContain('3 changements reçus');
    expect(await appelPont<unknown[]>(page, 'links.list', { projectId: projet.id })).toEqual([]);

    await page.getByTestId('reading-waiting').getByRole('button', { name: 'Nouvelle paie' }).click();
    const ligne = (texte: string) => page.getByTestId('proposal').filter({ hasText: texte });
    await expect(ligne('Le contrat suit le choix.').getByTestId('proposal-link')).toHaveText('Lien à ajouter : A-2 « Signer le contrat » attend A-1 « Choisir le prestataire »');
    await expect(ligne('Le client a dit oui.').getByRole('row', { name: 'Avis du client (vide) Favorable' })).toBeVisible();
    await shot(page, 'd1355-02-relire');
    await sain('relire');

    await ligne('Le client a dit oui.').getByRole('button', { name: /^Accepter/ }).click();
    await expect(page.getByRole('heading', { name: 'Propositions à valider (2)' })).toBeVisible();
    await ligne('Le contrat suit le choix.').getByRole('button', { name: /^Accepter/ }).click();
    await expect.poll(async () => (await appelPont<{ kind: string }[]>(page, 'links.list', { projectId: projet.id })).map((l) => l.kind)).toEqual(['depends_on']);
    // L'autre sens ferait maintenant une boucle : l'écran le dit, et il ne reste qu'à rejeter.
    const boucle = ligne('À l’envers.');
    await expect(boucle).toContainText('Lien impossible');
    await expect(boucle.getByRole('button', { name: /^Accepter/ })).toHaveCount(0);
    await shot(page, 'd1355-03-boucle');
    await sain('boucle');
    await boucle.getByRole('button', { name: /^Rejeter/ }).click();
    await expect(page.getByText('Aucune proposition en attente.')).toBeVisible();
    const items = await appelPont<{ ref: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: projet.id });
    expect(Object.values(items.find((i) => i.ref === 'A-2')!.fields)).toContain('favorable');
  } finally {
    await app.close();
  }
});
