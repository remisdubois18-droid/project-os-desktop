/**
 * D-500, à l'écran : un Espace de travail de la 0.9.0 est restauré puis ouvert. Ses anciennes versions, en clair, sont chiffrées sans rien
 * demander, et se relisent. Un fichier gardé que plus rien ne cite est montré à la page Sauvegarde, et ne part qu'après confirmation.
 */
import { expect, test } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { rubrique } from './helpers/espaces';
import { contenusGardes, versionLue } from './helpers/magasin';
import { appelPont } from './helpers/pont';

const LIVRE = join(__dirname, '..', 'fixtures', 'espaces-livres');
const livre = JSON.parse(readFileSync(join(LIVRE, '0.9.0.json'), 'utf8')) as { motDePasseEspace: string; motDePasseSauvegarde: string };

test.skip(Boolean(process.env.PROJECT_OS_E2E_EXECUTABLE), 'Horloge décalée : sources seulement');

test('Espace de travail d’une version d’avant : ses anciens fichiers sont chiffrés tout seuls ; un fichier sans usage est montré puis supprimé', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const horloge = join(s.root, 'horloge.txt');
  writeFileSync(horloge, '0');
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: horloge } });
  try {
    // La base sera mise à jour : la clé de la copie de sécurité faite avant va dans le coffre du poste.
    await ensureTestVault(page);
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
    await app.evaluate(({ dialog: d }, path) => {
      d.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
    }, join(LIVRE, '0.9.0.posbackup'));
    await dialog.getByRole('button', { name: 'Parcourir…' }).first().click();
    await dialog.getByLabel(/Mot de passe/).first().fill(livre.motDePasseSauvegarde);
    await dialog.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
    await page.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' }).click();
    await expect(page.locator('.sidebar-ws-name')).toBeVisible({ timeout: 60_000 });

    const { directory } = await appelPont<{ directory: string }>(page, 'workspace.current');
    const enClair = () =>
      (readdirSync(join(directory, 'files', 'documents'), { recursive: true }) as string[]).filter((f) => /[\\/](versions|originals)[\\/].*\.[a-z]+$/.test(f));
    await expect.poll(enClair, { timeout: 60_000 }).toEqual([]);
    const journal = () => appelPont<{ action: string; projectId: string | null; data: { count: number } }[]>(page, 'history.list', {});
    await expect.poll(async () => (await journal()).filter((e) => e.action === 'files_sealed').length, { timeout: 30_000 }).toBe(1);

    // Chaque version se relit, de l'écran comme d'un autre logiciel.
    let lues = 0;
    for (const { id: projectId } of await appelPont<{ id: string }[]>(page, 'projects.list', {})) {
      for (const { item } of await appelPont<{ item: { id: string } }[]>(page, 'documents.list', { projectId })) {
        const { versions } = await appelPont<{ versions: { absolutePath: string; intact: boolean }[] }>(page, 'documents.get', { documentId: item.id });
        for (const version of versions) {
          expect(version.intact).toBe(true);
          expect(readFileSync(await versionLue(page, version)).length).toBeGreaterThan(0);
          lues += 1;
        }
      }
    }
    expect(lues).toBeGreaterThan(0);

    // Reste d'un arrêt brutal : montré passé un jour, supprimé seulement après confirmation.
    const avant = contenusGardes(directory);
    writeFileSync(join(directory, 'files', '.contents', `${randomBytes(32).toString('hex')}.project-os`), 'x'.repeat(3072));
    const pageSauvegarde = async () => {
      await rubrique(page, 'Projets');
      await rubrique(page, 'Sauvegarde et restauration');
      await autresGestes(page);
    };
    await pageSauvegarde();
    await expect(page.getByTestId('backup-other-actions').getByRole('heading', { name: 'Vérifier une sauvegarde' })).toBeVisible();
    await expect(page.getByTestId('backup-uncited')).toHaveCount(0);
    writeFileSync(horloge, String(2 * 24 * 60 * 60 * 1000));
    await expect.poll(() => appelPont<{ files: number } | null>(page, 'backup.uncitedFiles')).not.toBeNull();
    await pageSauvegarde();
    const ligne = page.getByTestId('backup-uncited');
    await expect(ligne.getByTestId('backup-uncited-count')).toHaveText(
      '1 fichier (3 Ko) que plus aucun document ni projet n’utilise. Il n’est dans aucune sauvegarde.',
    );
    await shot(page, 'd500-passage-1-sans-usage');
    await ligne.getByRole('button', { name: 'Supprimer…' }).click();
    const fenetre = page.getByRole('dialog', { name: 'Supprimer les fichiers gardés sans usage ?' });
    await expect(fenetre.getByTestId('backup-uncited-confirm')).toHaveText('1 fichier (3 Ko) sera supprimé définitivement.');
    await shot(page, 'd500-passage-2-confirmation');
    await fenetre.getByRole('button', { name: 'Annuler' }).click();
    await expect(fenetre).toHaveCount(0);
    expect(contenusGardes(directory)).toHaveLength(avant.length + 1);
    await ligne.getByRole('button', { name: 'Supprimer…' }).click();
    await fenetre.getByRole('button', { name: 'Supprimer définitivement' }).click();
    await expect(ligne).toHaveCount(0);
    expect(contenusGardes(directory)).toEqual(avant);
    expect((await journal()).filter((e) => e.action === 'uncited_files_removed')).toMatchObject([{ data: { count: 1 } }]);
  } finally {
    await app.close();
  }
});
