/**
 * SAP-06 (audit du 21/12/2026) — dans l'application assemblée, le texte d'un PDF reçu est lu dans une fenêtre cachée **en bac à
 * sable** du processus principal, et non plus dans un processus utilitaire qui a tous les droits du compte :
 * - le texte d'un PDF importé dans Documents est trouvé par la recherche (le parcours marche toujours) ;
 * - la fenêtre de lecture a été créée avec `sandbox`, `contextIsolation`, sans Node, sur la session dédiée ; elle est détruite ;
 * - aucun processus utilitaire « Lecture des PDF » n'a été lancé ;
 * - la session dédiée ne sort pas : une requête vers Internet ou vers un fichier du poste y est annulée ;
 * - un PDF abîmé est gardé sans texte, sa note le dit (pas de blocage).
 * Sous Linux en `root` (essais Cloud), Electron tourne avec `--no-sandbox` : la configuration de la fenêtre est vérifiée, pas le
 * bac à sable du système (limite écrite).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { makeTruncatedPdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox } from './app';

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

/** Relève, dans le processus principal, les fenêtres créées (préférences web) et les processus utilitaires lancés. */
async function observer(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ app: a, utilityProcess }) => {
    const g = globalThis as unknown as { __fenetres: Record<string, unknown>[]; __utilitaires: string[]; __fenetresVivantes: () => number };
    g.__fenetres = [];
    g.__utilitaires = [];
    const vivantes = new Set<{ isDestroyed(): boolean }>();
    g.__fenetresVivantes = () => [...vivantes].filter((w) => !w.isDestroyed()).length;
    a.on('browser-window-created', (_e, win) => {
      // Préférences lues une fois la page chargée (encore vides à la création de la fenêtre).
      win.webContents.once('did-finish-load', () => {
        if (!win.webContents.getURL().startsWith('pos-pdf-text:')) return;
        vivantes.add(win);
        const prefs = ((win.webContents as unknown as { getLastWebPreferences(): unknown }).getLastWebPreferences() ?? {}) as Record<string, unknown>;
        g.__fenetres.push({ sandbox: prefs.sandbox, contextIsolation: prefs.contextIsolation, nodeIntegration: prefs.nodeIntegration, javascript: prefs.javascript, show: win.isVisible() });
      });
    });
    const fork = utilityProcess.fork.bind(utilityProcess);
    (utilityProcess as unknown as { fork: typeof fork }).fork = ((modulePath: string, args?: string[], options?: { serviceName?: string }) => {
      g.__utilitaires.push(options?.serviceName ?? '');
      return fork(modulePath, args, options as never);
    }) as typeof fork;
  });
}

test('SAP-06 — texte d’un PDF lu dans une fenêtre cachée en bac à sable, sans réseau ni processus utilitaire', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Lecture');
  // Le dossier proposé suit le nom : attendu ici, il ne s'écrit pas par-dessus la saisie sur un ordinateur lent.
  await expect(page.getByLabel('Dossier de l’Espace de travail')).toHaveValue(/Lecture$/);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Lecture'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await observer(app);
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Rénovation', code: 'REN', methodKey: 'builtin.simple' });

  const doc = join(s.userData, '..', 'diagnostic.pdf');
  writeFileSync(doc, pdfWith(['Rapport de diagnostic', 'Presence de plomb dans les peintures du preau.']));
  const imported = await api<{ item: { id: string }; versions: { note: string | null }[] }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: doc, title: 'Diagnostic' });
  expect(imported.versions[0]!.note ?? '').not.toMatch(/pas pu être lu/);

  // Un PDF abîmé : gardé sans texte, la note le dit.
  const abime = join(s.userData, '..', 'abime.pdf');
  writeFileSync(abime, makeTruncatedPdf());
  const kept = await api<{ versions: { note: string | null }[] }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: abime, title: 'Abîmé' });
  expect(kept.versions[0]!.note ?? '').toMatch(/n’a pas pu être lu|ne contient pas de texte/);

  // Les lectures ont eu lieu dans la fenêtre en bac à sable, détruite ensuite ; aucun processus utilitaire de lecture.
  const fenetres = await app.evaluate(() => (globalThis as unknown as { __fenetres: Record<string, unknown>[] }).__fenetres);
  expect(fenetres.length).toBeGreaterThanOrEqual(2);
  for (const f of fenetres) expect(f).toMatchObject({ sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true, show: false });
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as { __fenetresVivantes: () => number }).__fenetresVivantes())).toBe(0);
  expect(await app.evaluate(() => (globalThis as unknown as { __utilitaires: string[] }).__utilitaires)).not.toContain('Lecture des PDF');

  // La session dédiée ne sort pas : Internet et fichiers du poste refusés.
  const sorties = await app.evaluate(async ({ session }) => {
    const ses = session.fromPartition('pos-lecture-pdf-isolee', { cache: false });
    const essai = async (url: string) => {
      try {
        await ses.fetch(url);
        return 'passé';
      } catch {
        return 'refusé';
      }
    };
    return { internet: await essai('https://example.com/'), fichier: await essai('file:///etc/hostname') };
  });
  expect(sorties).toEqual({ internet: 'refusé', fichier: 'refusé' });
  await app.close();
});
