/**
 * D-740 à D-743, dans l'application assemblée : ouvrir la lecture à Claude et à ChatGPT, lire par le vrai programme joint au fichier pour Claude et par
 * l'adresse locale, voir la trace, tout couper. Les applications Claude et ChatGPT elles-mêmes ne sont pas essayées ici.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

const copie = (app: ElectronApplication) => app.evaluate(({ clipboard }) => clipboard.readText());

/** Une question posée au programme que Claude lance : une ligne reçue, une ligne rendue. */
function demanderCommeClaude(fichier: string, dossier: string, code: string, outil: string): Promise<string> {
  const contenu = unzipSync(readFileSync(fichier));
  const { server } = JSON.parse(new TextDecoder().decode(contenu['manifest.json'])) as { server: { mcp_config: { env: Record<string, string> } } };
  const programme = join(dossier, 'programme-claude.js');
  writeFileSync(programme, contenu['server/index.js']!);
  return new Promise((resolve, reject) => {
    const enfant = spawn(process.execPath, [programme], { env: { ...process.env, ...server.mcp_config.env, PROJECT_OS_CODE: code }, stdio: ['pipe', 'pipe', 'inherit'] });
    let recu = '';
    enfant.on('error', reject);
    enfant.stdout.on('data', (d: Buffer) => {
      recu += d.toString('utf8');
      if (!recu.includes('\n')) return;
      enfant.kill();
      resolve(recu);
    });
    enfant.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: outil, arguments: {} } })}\n`);
  });
}

test('ouvrir la lecture, lire, voir la trace, tout couper', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const reglages = join(s.root, 'reglages-chatgpt');
  mkdirSync(reglages);
  writeFileSync(join(reglages, 'config.toml'), 'model = "essai"\n');
  const { app, page } = await launch(s, { env: { CODEX_HOME: reglages } });
  const dialog = page.getByRole('dialog');
  const sain = async (ecran: string) => {
    const v = graves((await mesurerAccessibilite(page)).violations);
    expect(v, `${ecran}\n${decrire(v)}`).toEqual([]);
  };
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Nom de l’Espace de travail').fill('Lecture');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Lecture'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Lecture');
    const [methode] = await appelPont<{ key: string; version: string }[]>(page, 'methods.list', {});
    for (const [name, code] of [['Nouvelle paie', 'PAIE'], ['Site interne', 'SITE']]) await appelPont(page, 'projects.create', { name, code, methodKey: methode!.key, methodVersion: methode!.version });

    await rubrique(page, 'Lecture par une IA');
    const claude = page.locator('[data-reader="claude"]');
    const chatgpt = page.locator('[data-reader="chatgpt"]');
    await expect(claude).toContainText('Coupé');
    await expect(chatgpt).toContainText('Coupé');
    await expect(page.getByRole('button', { name: 'Tout couper' })).toHaveCount(0);
    await shot(page, 'd740-01-coupe');
    await sain('coupé');

    // Rien n'est coché d'avance ; un choix changé après l'accord le redemande.
    await claude.getByRole('button', { name: 'Ouvrir la lecture à Claude…' }).click();
    await expect(dialog.getByRole('checkbox', { checked: true })).toHaveCount(0);
    const ouvrir = dialog.getByRole('button', { name: 'Ouvrir la lecture', exact: true });
    await dialog.getByLabel(/Nouvelle paie/).check();
    await expect(ouvrir).toBeDisabled();
    await dialog.getByLabel(/J’accepte que Claude/).check();
    await dialog.getByLabel(/Textes longs/).check();
    await expect(ouvrir).toBeDisabled();
    await dialog.getByLabel(/J’accepte que Claude/).check();
    await shot(page, 'd740-02-choix');
    await sain('choix');
    await ouvrir.click();
    await expect(dialog).toBeHidden();
    await expect(claude).toContainText('À terminer');

    const fichier = join(s.root, 'Project OS.mcpb');
    await app.evaluate(({ dialog: d }, p) => {
      (d as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, fichier);
    await claude.getByRole('button', { name: 'Enregistrer le fichier…' }).click();
    await expect(page.getByText(/Fichier enregistré/)).toBeVisible();
    await claude.getByRole('button', { name: 'Copier le code' }).click();
    await expect(claude).toContainText('Ouvert');
    const code = await copie(app);
    expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const lu = await demanderCommeClaude(fichier, s.root, code, 'projets');
    expect(lu).toContain('Nouvelle paie');
    expect(lu).not.toContain('Site interne');

    // ChatGPT : ses réglages gardent ce qui y était.
    await chatgpt.getByRole('button', { name: 'Ouvrir la lecture à ChatGPT…' }).click();
    await dialog.getByLabel(/Site interne/).check();
    await dialog.getByLabel(/J’accepte que ChatGPT/).check();
    await ouvrir.click();
    await chatgpt.getByRole('button', { name: 'Ajouter à ChatGPT' }).click();
    await expect(chatgpt).toContainText('Ouvert');
    const config = readFileSync(join(reglages, 'config.toml'), 'utf8');
    expect(config).toContain('model = "essai"');
    const url = /url = "([^"]+)"/.exec(config)![1]!;
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//);
    const cle = /"X-Project-OS-Cle" = "([^"]+)"/.exec(config)![1]!;
    const lire = () =>
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Project-OS-Cle': cle }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'projets', arguments: {} } }) });
    const reponse = await (await lire()).text();
    expect(reponse).toContain('Site interne');
    expect(reponse).not.toContain('Nouvelle paie');

    const trace = page.getByRole('table', { name: 'Dernières lectures' });
    await expect(trace.getByRole('row')).toHaveCount(3);
    await expect(trace).toContainText('Nouvelle paie');
    await shot(page, 'd740-03-ouvert');
    await sain('ouvert');

    // Un nouveau code demande d'abord.
    await claude.getByRole('button', { name: 'Copier un nouveau code' }).click();
    await page.getByRole('button', { name: 'Garder l’ancien' }).click();
    expect(await demanderCommeClaude(fichier, s.root, code, 'projets')).toContain('Nouvelle paie');

    await page.getByRole('button', { name: 'Tout couper' }).click();
    await expect(claude).toContainText('Coupé');
    await expect(chatgpt).toContainText('Coupé');
    await expect(lire()).rejects.toThrow();
    expect(readFileSync(join(reglages, 'config.toml'), 'utf8').trim()).toBe('model = "essai"');
    expect(await demanderCommeClaude(fichier, s.root, code, 'projets')).not.toContain('Nouvelle paie');

    await page.setViewportSize({ width: 900, height: 700 });
    await shot(page, 'd740-04-etroit');
    await page.emulateMedia({ colorScheme: 'dark' });
    await sain('coupé, écran étroit et sombre');
  } finally {
    await app.close();
  }
});
