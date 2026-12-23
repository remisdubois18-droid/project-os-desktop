/**
 * D-322 — « Rechercher » dans l'application assemblée : un mot du texte d'un PDF importé dans Documents, puis un mot du texte d'une
 * pièce jointe (PDF) d'une carte et d'une pièce jointe (texte) d'une réunion. Le texte des pièces jointes est lu en arrière-plan :
 * on relance la recherche jusqu'à ce qu'il soit trouvé. Un clic sur une pièce jointe ouvre la carte, ou l'onglet « Réunions ».
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubriqueProjet } from './helpers/onglets-projet';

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

/** PDF d'une page portant `lines` (police standard, texte latin-1). */
function pdfWith(lines: string[]): Buffer {
  const body = lines.map((l, i) => `BT /F1 12 Tf 40 ${500 - i * 20} Td (${l.replace(/[()\\]/g, '')}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>',
    `<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const TITLE = 'Rechercher ou demander';
const dialog = (page: Page) => page.getByRole('dialog', { name: TITLE });
const field = (page: Page) => dialog(page).getByRole('combobox', { name: TITLE });
const status = (page: Page) => dialog(page).getByRole('status');
const searchButton = (page: Page) => page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Rechercher ou demander', exact: true });

/** Tape `query` jusqu'à ce que le groupe `group` montre une option contenant `text` (lecture des pièces en arrière-plan). */
async function findIn(page: Page, query: string, group: string, text: string) {
  const option = dialog(page).getByRole('group', { name: group }).getByRole('option').filter({ hasText: text });
  await expect(async () => {
    await field(page).fill('');
    await field(page).fill(query);
    await expect(status(page)).toHaveText(/résultats?$/, { timeout: 2_000 });
    await expect(option).toHaveCount(1, { timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  return option;
}

test('texte d’un PDF de Documents et des pièces jointes d’une carte et d’une réunion : trouvé, et la bonne fiche s’ouvre', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Recherche');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Recherche'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Rénovation de l’école', code: 'ECO', methodKey: 'builtin.simple' });
  const doc = join(s.userData, '..', 'diagnostic.pdf');
  writeFileSync(doc, pdfWith(['Rapport de diagnostic', 'Presence de plomb dans les peintures du preau.']));
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: doc, title: 'Diagnostic du bâtiment' });
  const carte = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Réception des travaux' });
  const pv = join(s.userData, '..', 'pv-reception.pdf');
  writeFileSync(pv, pdfWith(['Proces-verbal de reception', 'Reserve : fissure sur la facade nord.']));
  await api(page, 'cardfile.add', { itemId: carte.id, sourcePath: pv });
  const reunion = (await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Réunion de chantier', date: '2026-10-10' })).meeting;
  const consignes = join(s.userData, '..', 'consignes.txt');
  writeFileSync(consignes, 'Accès au chantier par le portail ouest, casque obligatoire.');
  await api(page, 'meetings.addAttachment', { meetingId: reunion.id, sourcePath: consignes });

  await searchButton(page).click();
  await expect(field(page)).toBeFocused();
  // Texte d'un PDF importé dans Documents.
  await findIn(page, 'plomb préau', 'Documents', 'Diagnostic du bâtiment');
  // Texte d'un PDF joint à une carte : famille « Pièces jointes », avec la carte d'origine.
  const pdfJoint = await findIn(page, 'fissure façade', 'Pièces jointes', 'pv-reception.pdf');
  await expect(pdfJoint).toContainText('sur l’élément « Réception des travaux »');
  await shot(page, 'd322-01-piece-jointe', { hideNotifications: true });
  await pdfJoint.click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('dialog').getByLabel('Titre')).toHaveValue('Réception des travaux');
  await page.keyboard.press('Escape');
  // Texte d'une pièce jointe de réunion : l'onglet « Réunions » s'ouvre.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await searchButton(page).click();
  const txt = await findIn(page, 'portail casque', 'Pièces jointes', 'consignes.txt');
  await expect(txt).toContainText('sur la réunion « Réunion de chantier »');
  await txt.click();
  await expect(dialog(page)).toBeHidden();
  await expect(rubriqueProjet(page, 'Réunions', { exact: true })).toHaveAttribute('aria-current', 'page');
  await app.close();
});
