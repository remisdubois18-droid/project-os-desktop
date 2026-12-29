/**
 * Mandat D-288, tranche x-b4 (EXT-B4, partie sans Q9) — « rejouer le diagnostic des pièces » depuis la page Sauvegarde, sur
 * l'application construite.
 *
 * Poste d'origine : espace « Interventions réseau », « Dossier des documents » partagé réglé, deux documents de l'« École des
 * Tilleuls » (PV de recette, Plan de câblage), sauvegarde chiffrée. Poste neuf (second bac à sable) : restauration à l'identique
 * par l'écran, avec le dossier partagé ; l'espace s'ouvre. Panne : le partage devient injoignable (dossier renommé) ; Claire
 * rejoue le diagnostic depuis « Sauvegarde et restauration » : message distinct, rien d'autre. La DSI rétablit le partage, mais
 * incomplet (PV retiré, plan d'un autre contenu) : le rejeu nomme les deux pièces et dit la date de la sauvegarde du partage à
 * demander. La DSI restaure les pièces : le rejeu dit que rien ne manque. Le rejeu n'écrit rien dans le partage.
 *
 * Limites : vrai partage SMB et poste Windows à qualifier (Q12) ; « compte sans droit de sauvegarde » essayé en intégration, comme
 * espace d'équipe simulé (D-291 Q25 : pas de comptes en V1).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { launch, sandbox } from './app';
import { overwriteFile } from '../helpers/remplacer-fichier';
import { rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

/** Contenu du partage (chemin, taille, date), hors fichier témoin passager du contrôle du dossier à l'ouverture. */
function snapshot(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      if (name.startsWith('.projectos-controle-')) continue;
      const p = join(d, name);
      const st = statSync(p);
      out.push(`${p}|${st.size}|${st.mtimeMs}`);
      if (st.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return out;
}

const para = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const PASSWORD = 'Claire-sauvegarde-2026';

test('rejouer le diagnostic des pièces : partage injoignable, rétabli incomplet avec la date à demander, puis complet', async () => {
  test.setTimeout(300_000);
  const a = sandbox();
  const share = join(a.root, 'Documents ProjectOS');
  mkdirSync(share, { recursive: true });
  const archive = join(a.root, 'Interventions réseau 2026-12-04.posbackup');
  const keep = join(a.root, 'copies-dsi');
  mkdirSync(keep);
  const paths: Record<string, string> = {};

  // 1. Poste d'origine.
  {
    const { app, page } = await launch(a);
    try {
      await page.getByLabel('Nom de l’Espace de travail').fill('Interventions réseau');
      await page.getByLabel('Dossier de l’Espace de travail').fill(join(a.workspaces, 'Interventions réseau'));
      await page.getByLabel('Votre nom').fill('Claire');
      await page.locator('#ws-password').fill('essai-chiffrement');
      await page.locator('#ws-password2').fill('essai-chiffrement');
      await page.locator('#ws-remember').check();
      await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Interventions réseau');
      await api(page, 'documents.setFolder', { folderPath: share });
      await api(page, 'methods.importDefinition', { definition: noteMethod() });
      const project = await api<{ id: string }>(page, 'projects.create', { name: 'École des Tilleuls', methodKey: NOTE_METHOD_KEY });
      for (const [title, text] of [
        ['PV de recette', 'Réception prononcée sans réserve'],
        ['Plan de câblage', 'Plan de câblage du préau'],
      ] as const) {
        const doc = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(a.root, `${title}.docx`), para(text)), title });
        const detail = await api<{ versions: { absolutePath: string }[] }>(page, 'documents.get', { documentId: doc.item.id });
        paths[title] = detail.versions[0]!.absolutePath;
        expect(paths[title]!.startsWith(share)).toBe(true);
        copyFileSync(paths[title]!, join(keep, title));
      }
      await api(page, 'backup.create', { destination: archive, password: PASSWORD });
    } finally {
      await app.close();
    }
  }

  // 2. Poste neuf : restauration à l'identique par l'écran, avec le dossier partagé.
  const b = sandbox();
  const { app, page } = await launch(b);
  try {
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Fichier de sauvegarde').fill(archive);
    await dialog.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await dialog.getByLabel('Mot de passe de la sauvegarde').fill(PASSWORD);
    await dialog.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await expect(dialog.getByText('Sauvegarde valide.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
    const folder = dialog.getByLabel('Dossier des documents partagé de l’entreprise');
    await expect(folder).toBeVisible();
    await stubChoose(app, share);
    await dialog.getByRole('button', { name: 'Parcourir…' }).last().click();
    await expect(folder).toHaveValue(share);
    await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: 'Espace de travail restauré' })).toBeVisible();
    await expect(dialog.getByTestId('restore-diagnostic')).toContainText('2 pièces présentes dans le dossier partagé');
    // Poste neuf : pas d'avis « même PC ».
    await expect(dialog.getByTestId('restore-diagnostic-station-folder')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Interventions réseau');

    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    const card = page.getByTestId('backup-documents-replay');
    const replay = card.getByRole('button', { name: 'Rejouer le diagnostic des pièces' });

    // 3. Panne : partage injoignable. Message distinct, rien d'autre.
    const cut = `${share}-coupe`;
    renameSync(share, cut);
    try {
      await replay.click();
      await expect(card.getByTestId('documents-replay-unreachable')).toContainText('Le dossier partagé des documents est encore injoignable');
      await expect(card.getByTestId('restore-diagnostic')).toHaveCount(0);
      await expect(card).not.toContainText('Demandez à votre service informatique');
    } finally {
      renameSync(cut, share);
    }

    // 4. La DSI rétablit le partage, incomplet : PV retiré, plan d'un autre contenu.
    rmSync(paths['PV de recette']!);
    overwriteFile(paths['Plan de câblage']!, 'plan remplacé');
    const before = snapshot(share);
    await replay.click();
    const diag = card.getByTestId('restore-diagnostic');
    await expect(diag).toContainText('0 pièce présente dans le dossier partagé');
    await expect(diag).toContainText('2 pièces manquantes ou différentes');
    const list = diag.getByRole('list', { name: 'Pièces manquantes ou différentes' });
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(list).toContainText(/École des Tilleuls — PV de recette \(N-\d+\), version 1\s: introuvable/);
    await expect(list).toContainText(/École des Tilleuls — Plan de câblage \(N-\d+\), version 1\s: autre contenu que la version enregistrée/);
    await expect(card.getByTestId('restore-diagnostic-request-from')).toContainText(
      /^Demandez à votre service informatique une restauration du dossier partagé depuis une sauvegarde faite après le \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/,
    );
    await expect(card.getByTestId('documents-replay-unreachable')).toHaveCount(0);
    expect(snapshot(share)).toEqual(before);

    // 5. La DSI restaure les pièces : plus rien ne manque, plus de date.
    copyFileSync(join(keep, 'PV de recette'), paths['PV de recette']!);
    // Le plan est resté en place, rangé en lecture seule : copyFileSync dessus est refusé sous Windows (EPERM).
    overwriteFile(paths['Plan de câblage']!, readFileSync(join(keep, 'Plan de câblage')));
    await replay.click();
    await expect(card.getByTestId('restore-diagnostic')).toContainText('2 pièces présentes dans le dossier partagé');
    await expect(card.getByTestId('restore-diagnostic')).toContainText('0 pièce manquante ou différente');
    await expect(card.getByTestId('restore-diagnostic-request-from')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
