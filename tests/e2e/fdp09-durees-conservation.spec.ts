/**
 * FDP-08 et FDP-09 (D-469) dans l'application assemblée, horloge avancée :
 * 1. aucune durée au départ : rien dans « Mon travail », rubrique « Durées de conservation » qui le dit ;
 * 2. deux projets clos il y a deux ans : la durée d'un an montre ce qu'elle toucherait **aujourd'hui**, s'enregistre en « signaler
 *    seulement » et n'efface rien ; « Mon travail » porte une ligne ;
 * 3. l'effacement s'active par un second geste : bandeau « Effacement annoncé » ; un projet gelé en sort ;
 * 4. à sept jours de l'échéance, le dernier rappel s'affiche ; fermé, il revient pour un second projet, et n'est noté qu'affiché ;
 * 5. « Effacer maintenant » exige le nom tapé, fait la copie de sécurité puis efface ; le compte rendu et le Journal n'ont aucun nom ;
 * 6. « Tout ce qui la concerne » : la recherche d'une personne, son export chiffré, puis la page lisible rouverte.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_BACKUP_DIR } from '../../src/core/backup/format';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

const DAY = 86_400_000;
/** Valeurs d'essai, sans valeur hors de ce fichier. */
const ESSAI = ['essai', 'chiffrement'].join('-');

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

async function closed(page: Page, name: string, code: string, person: string): Promise<void> {
  const p = await api<{ id: string; rev: number }>(page, 'projects.create', { name, code, methodKey: 'builtin.simple', fields: { chef_projet: person } });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'action', title: `Appeler ${person}`, fields: { responsable: person } });
  const { project } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: p.id });
  await api(page, 'projects.close', { id: p.id, rev: project.rev, kind: 'approved', comment: 'Terminé' });
}

test('durées de conservation : annonce, gel, dernier rappel, effacement confirmé ; tout ce qui concerne une personne', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée (aiguillage d’essai ignoré)');
  test.setTimeout(240_000);
  const s = sandbox();
  const clockFile = join(s.root, 'decalage-horloge.txt');
  writeFileSync(clockFile, '0');
  const advance = async (days: number) => {
    writeFileSync(clockFile, String(days * DAY));
    await new Promise((r) => setTimeout(r, 300));
  };
  const directory = join(s.workspaces, 'Espace');
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clockFile } });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace');
    await page.getByLabel('Dossier de l’Espace de travail').fill(directory);
    await page.locator('#ws-password').fill(ESSAI);
    await page.locator('#ws-password2').fill(ESSAI);
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await closed(page, 'Chantier Zorglub', 'ZRG', 'Zoé Lambert');
    await closed(page, 'Contentieux Marsu', 'MRS', 'Paul Morel');

    // 1. Rien par défaut, même deux ans plus tard.
    await advance(730);
    await rubrique(page, 'Mon travail');
    await expect(page.getByTestId('my-work-retention')).toHaveCount(0);
    await rubrique(page, 'Durées de conservation');
    await expect(page.getByTestId('retention-rule')).toContainText('Aucune durée choisie : rien n’est signalé, rien n’est effacé.');
    await expect(page.locator('[data-retention-project]')).toHaveCount(2);

    // 2. Une durée d'un an : aperçu, puis « signaler seulement ».
    await page.getByRole('button', { name: 'Choisir une durée…' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Enregistrer la durée' })).toBeDisabled();
    await dialog.getByLabel('Nombre d’années après la clôture').fill('1');
    await expect(page.getByTestId('retention-preview')).toContainText('Aujourd’hui, 2 projets clos dépassent cette durée');
    await expect(page.getByTestId('retention-preview')).toContainText('Il n’effacera rien tout seul.');
    await shot(page, 'fdp09-01-apercu');
    await dialog.getByRole('button', { name: 'Enregistrer la durée' }).click();
    await expect(page.getByTestId('retention-rule')).toContainText('1 an après la clôture.');
    await expect(page.getByTestId('retention-banner')).toHaveCount(0);
    await rubrique(page, 'Mon travail');
    await expect(page.getByTestId('my-work-retention')).toContainText('2 projets clos');
    await shot(page, 'fdp09-02-mon-travail');
    await page.getByRole('button', { name: 'Voir les durées de conservation' }).click();

    // 3. Second geste : effacement activé, bandeau ; un projet gelé en sort.
    await page.getByRole('button', { name: 'Activer l’effacement à l’échéance…' }).click();
    await expect(page.getByTestId('retention-preview')).toContainText('annoncé 30 jours à l’avance');
    await dialog.getByRole('button', { name: 'Activer l’effacement', exact: true }).click();
    const banner = page.getByTestId('retention-banner');
    await expect(banner).toContainText('2 projets clos seront effacés le');
    const marsu = page.locator('[data-retention-project="Contentieux Marsu"]');
    await marsu.getByRole('button', { name: /^Geler…/ }).click();
    await expect(dialog.getByRole('button', { name: 'Geler le projet' })).toBeDisabled();
    await dialog.getByLabel('Motif (obligatoire)').fill('Contentieux en cours');
    await dialog.getByRole('button', { name: 'Geler le projet' }).click();
    await expect(marsu).toContainText('Contentieux en cours');
    await expect(banner).toContainText('1 projet clos sera effacé le');
    await shot(page, 'fdp09-03-annonce-et-gel');
    await banner.getByRole('button', { name: 'Fermer' }).click();
    await expect(banner).toHaveCount(0);

    // 4. L'autre projet, dégelé cinq jours plus tard, partirait cinq jours après. À six jours de la première échéance : dernier rappel,
    // malgré la fermeture précédente.
    await advance(730 + 5);
    const { projects } = await api<{ projects: { id: string; name: string }[] }>(page, 'retention.state');
    const marsuId = projects.find((x) => x.name === 'Contentieux Marsu')!.id;
    await api(page, 'retention.release', { projectId: marsuId });
    await advance(730 + 24);
    await page.reload();
    await expect(banner).toContainText('Dernier rappel. 2 projets clos seront effacés à partir du');
    const waiting = async () => (await api<{ projects: { reminder: boolean }[] }>(page, 'retention.state')).projects.some((x) => x.reminder);
    await expect.poll(waiting).toBe(false);
    await banner.getByRole('button', { name: 'Fermer' }).click();
    await expect(banner).toHaveCount(0);
    // Le second entre à son tour dans ses derniers jours : le bandeau revient ; un rappel n'est jamais noté sans être à l'écran.
    await advance(730 + 29);
    expect(await waiting()).toBe(true);
    await api(page, 'projects.create', { name: 'Autre projet', code: 'AUT', methodKey: 'builtin.simple', fields: {} });
    await expect(banner).toContainText('Dernier rappel.');
    await expect.poll(waiting).toBe(false);
    await expect(banner).toBeVisible();
    await api(page, 'retention.hold', { projectId: marsuId, reason: 'Contentieux en cours' });

    // 5. Effacer maintenant : nom tapé, copie de sécurité, compte rendu et Journal sans nom.
    await rubrique(page, 'Durées de conservation');
    await page.locator('[data-retention-project="Chantier Zorglub"]').getByRole('button', { name: /^Effacer maintenant…/ }).click();
    const erase = dialog.getByRole('button', { name: 'Effacer définitivement' });
    await dialog.getByLabel('Tapez le nom du projet pour confirmer').fill('Chantier');
    await expect(erase).toBeDisabled();
    await dialog.getByLabel('Tapez le nom du projet pour confirmer').fill('Chantier Zorglub');
    await erase.click();
    const vault = page.getByRole('dialog', { name: 'Créer le coffre à mots de passe' });
    const report = page.getByTestId('retention-report');
    await expect(vault.or(report).first()).toBeVisible();
    if (await vault.isVisible()) {
      // Poste sans trousseau : sans coffre pour garder la clé de la copie, rien n'est effacé ; la demande est rejouée ensuite.
      await expect(page.locator('[data-retention-project="Chantier Zorglub"]')).toHaveCount(1);
      await vault.getByLabel(/^Mot de passe du coffre/).fill(ESSAI);
      await vault.getByLabel('Confirmer le mot de passe du coffre').fill(ESSAI);
      await vault.getByRole('button', { name: 'Créer le coffre' }).click();
    }
    await expect(report).toContainText('1 projet clos effacé à votre demande');
    await expect(report).not.toContainText('Zorglub');
    await expect(page.locator('[data-retention-project]')).toHaveCount(1);
    expect(readdirSync(join(directory, ...AUTO_BACKUP_DIR.split('/'))).filter((f) => f.startsWith('avant-effacement-'))).toHaveLength(1);
    await shot(page, 'fdp09-04-compte-rendu');
    await report.getByRole('button', { name: 'J’ai lu' }).click();
    await expect(report).toHaveCount(0);
    expect((await api<{ total: number }>(page, 'search.run', { query: 'Zorglub', includeTrash: true })).total).toBe(0);
    await rubrique(page, 'Journal');
    const journal = page.locator('.history-audit-table');
    await expect(journal.locator('tr', { hasText: 'Projet effacé définitivement' })).toHaveCount(1);
    await expect(journal).not.toContainText('Zorglub');

    // 6. Tout ce qui concerne une personne : la fiche de l'autre projet, l'export chiffré, la page relue.
    await rubrique(page, 'Liste des personnes');
    await page.getByRole('button', { name: 'Autres gestes pour Paul Morel' }).click();
    await page.getByRole('menuitem', { name: 'Tout ce qui la concerne' }).click();
    const all = page.getByRole('dialog', { name: 'Tout ce qui concerne Paul Morel' });
    await expect(all.locator('[data-people="tout-total"]')).toContainText('Écritures cherchées : Paul Morel');
    await expect(all).toContainText('Contentieux Marsu');
    await expect(all).not.toContainText('Zorglub');
    await shot(page, 'fdp08-01-tout-ce-qui-la-concerne');
    const file = join(s.root, 'export.posenc');
    const html = join(s.root, 'export.html');
    const save = (path: string) =>
      app.evaluate(({ dialog: d }, p) => {
        (d as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
        (d as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
      }, path);
    await save(file);
    await all.getByLabel('Mot de passe de l’export').fill(`${ESSAI}-export`);
    await all.getByLabel('Confirmation').fill(`${ESSAI}-export`);
    await all.getByRole('button', { name: 'Enregistrer l’export chiffré…' }).click();
    await expect.poll(() => existsSync(file)).toBe(true);
    expect(readFileSync(file).includes('Morel')).toBe(false);
    await api(page, 'people.openEverything', { path: file, password: `${ESSAI}-export`, destination: html });
    expect(readFileSync(html, 'utf8')).toContain('Paul Morel');
  } finally {
    await app.close();
  }
});
