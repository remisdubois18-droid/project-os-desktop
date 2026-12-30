/**
 * Mandat D-288, tranche B-2 (L2bis-B3, L2bis-B10) — application construite : depuis un point d'avancement, le chef de projet
 * exporte le diaporama de comité ; le fichier est relu par un **lecteur indépendant** (python-pptx, bibliothèque MIT employée
 * par l'essai seulement ; annoté et non essayé si absente) : dix diapositives, tuile d'avancement datée (« Arrêté au » jour
 * de l'export, source), aucune note d'orateur (notes générées sur demande seulement : relecture, réserve 4), ce que le lecteur
 * de séance du produit confirme. LibreOffice l'ouvre si installé.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { slideNotes } from '../../src/backend/modules/documents/pptx';
import { launch, sandbox } from './app';
import { pathToFileURL } from 'node:url';
import { nouveauProjet } from './helpers/espaces';

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

const READER = `
import json, sys
from pptx import Presentation
prs = Presentation(sys.argv[1])
out = []
for slide in prs.slides:
    texts = []
    for shape in slide.shapes:
        if shape.has_text_frame:
            texts += [p.text for p in shape.text_frame.paragraphs if p.text]
        if getattr(shape, 'has_table', False) and shape.has_table:
            for row in shape.table.rows:
                texts += [c.text for c in row.cells]
    out.append({'texts': texts, 'notes': slide.notes_slide.notes_text_frame.text if slide.has_notes_slide else None})
print(json.dumps(out))
`;
import { deplierDetailTableauDeBord } from './helpers/blocs-replies';
const python = (): string | null => {
  for (const c of ['/usr/local/bin/python3', '/usr/bin/python3']) if (existsSync(c) && spawnSync(c, ['-I', '-c', 'import pptx'], { stdio: 'ignore' }).status === 0) return c;
  return null;
};
const frToday = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

test('diaporama de comité : KPI daté, sans note d’orateur, relu par un lecteur indépendant', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Comité');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Comite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Tablettes');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  for (const title of ['Relancer le fournisseur', 'Commander les tablettes']) {
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.getByLabel('Titre').fill(title);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  }

  await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
  await page.locator('[data-cockpit="meteo"]').getByRole('button', { name: 'Points d’avancement' }).click();
  const tab = page.getByTestId('reports-tab');
  await page.getByRole('button', { name: '+ Point d’avancement' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  await form.getByRole('radio', { name: 'Bon' }).check();
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(tab.locator('.report-entry')).toHaveCount(1);

  const dir = mkdtempSync(join(tmpdir(), 'mandat-b2-e2e-'));
  const out = join(dir, 'comite.pptx');
  // Jour lu avant et après l'export : un passage de minuit pendant l'essai est admis.
  const days = new Set([frToday()]);
  await stubSaveDialog(app, out);
  await tab.getByRole('button', { name: /Exporter le diaporama de comité du point/ }).click();
  await expect(page.getByText(`Diaporama enregistré : ${out}`)).toBeVisible();
  days.add(frToday());
  expect(existsSync(out)).toBe(true);

  const notes = slideNotes(out);
  expect(notes).toEqual(Array.from({ length: 11 }, () => null));
  const bin = python();
  if (bin) {
    const slides = JSON.parse(execFileSync(bin, ['-I', '-c', READER, out], { encoding: 'utf8', timeout: 60_000 })) as { texts: string[]; notes: string | null }[];
    expect(slides.map((x) => x.texts[0])).toEqual(['Tablettes — Rapport d’avancement', 'Météo', 'Fait depuis le dernier point', 'Avancement', 'Indicateurs du comité', 'Retards', 'Éléments bloqués', 'Écarts', 'Risques ouverts', 'Décisions attendues', 'Prochaines échéances']);
    const kpi = slides[3]!.texts;
    expect(kpi.slice(0, 3)).toEqual(['Avancement', '0 %', '0 élément terminé sur 2']);
    expect([...days].map((d) => `Arrêté au ${d}`)).toContain(kpi[3]);
    expect(kpi[4]).toMatch(/^Source\s: Project OS, /);
    expect(slides.map((x) => x.notes)).toEqual(notes);
  } else {
    test.info().annotations.push({ type: 'python-pptx', description: 'absent de ce poste : relecture indépendante non essayée' });
  }

  const soffice = ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice'].find((c) => existsSync(c));
  if (soffice) {
    const profile = mkdtempSync(join(tmpdir(), 'mandat-b2-lo-'));
    execFileSync(soffice, [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--convert-to', 'pdf', '--outdir', dir, out], { timeout: 120_000, stdio: 'ignore' });
    expect(readdirSync(dir)).toContain('comite.pdf');
  } else {
    test.info().annotations.push({ type: 'LibreOffice', description: 'absent de ce poste : ouverture du diaporama non essayée' });
  }
  expect(erreurs).toEqual([]);
  await app.close();
});
