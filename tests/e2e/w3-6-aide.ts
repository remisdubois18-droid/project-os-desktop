/**
 * W3-6 — aide commune des parcours « extensions, fournisseurs, assistants, connecteurs, imports » joués par l'écran.
 * Contrôles faits à chaque écran traversé : mots (pas d'anglais courant, de clé technique, de « (s) », d'apostrophe
 * droite, de « dérogation »), fenêtre de 1366 × 768 sans défilement horizontal, focus visible au clavier.
 */
import { expect, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Sandbox } from './app';

export async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

export async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

export async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

export const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

/** Fenêtre de 1366 × 768 (poste de bureau courant). */
export async function petiteFenetre(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]!;
    w.setContentSize(1366, 768);
  });
}

export async function creerEspace(page: Page, s: Sandbox, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

// Classes Unicode (drapeau u) : `\w` et `\b` ASCII ne voient pas les lettres accentuées (« créé(s) », « l'équipe »).
const MOTS_INTERDITS: [string, RegExp][] = [
  ['« (s) »', /\p{L}\(s\)/u],
  ['« dérogation »', /dérogation/iu],
  ['« Phase » pour une étape', /(?<![\p{L}\d_])Phases?(?![\p{L}\d_])/u],
  ['apostrophe droite', /[\p{L}\d]'\p{L}/u],
  ['anglais courant', /(?<![\p{L}\d_])(Cancel|Close|Save|Delete|Loading|Submit|Apply|Error|Failed|Success|Settings|Provider|Connector|Extension installed|Enabled|Disabled)(?![\p{L}\d_])/u],
  ['clé technique', /(?<![\p{L}\d_])(undefined|null|NaN|FORBIDDEN|VALIDATION|builtin\.[a-z_]+|[A-Z]{3,}(?:_[A-Z]{2,})+)(?![\p{L}\d_])|\[object/u],
];

/**
 * Lit le texte visible de l'écran (hors zones de saisie) et rend les entorses aux consignes de mots. Les apostrophes
 * droites ne sont cherchées que dans le texte affiché par l'application, jamais dans ce que la personne a saisi.
 */
export async function entorsesDeMots(page: Page, portee = 'body'): Promise<string[]> {
  const texte = await page.locator(portee).first().evaluate((el) => (el as unknown as { innerText: string }).innerText);
  return entorsesDeTexte(texte);
}

/** Entorses aux consignes de mots dans un texte d'écran (fonction pure, essayée sans Electron). */
export function entorsesDeTexte(texte: string): string[] {
  const out: string[] = [];
  for (const [nom, re] of MOTS_INTERDITS) {
    const m = re.exec(texte);
    if (m) out.push(`${nom} : « ${texte.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, ' ')} »`);
  }
  return out;
}

export async function aucuneEntorse(page: Page, ecran: string, portee = 'body'): Promise<void> {
  expect(await entorsesDeMots(page, portee), `mots de l'écran « ${ecran} »`).toEqual([]);
}

/** Aucun défilement horizontal de la page ni d'un conteneur principal à 1366 × 768. */
export async function sansDefilementHorizontal(page: Page, ecran: string): Promise<void> {
  const exces = await page.evaluate(`(() => {
    const d = document.documentElement;
    const out = [];
    if (d.scrollWidth > d.clientWidth + 1) out.push('page ' + d.scrollWidth + ' > ' + d.clientWidth);
    for (const el of document.querySelectorAll('main, [role="dialog"], .content, .main')) {
      if (el.scrollWidth > el.clientWidth + 1) out.push((el.className || el.tagName) + ' ' + el.scrollWidth + ' > ' + el.clientWidth);
    }
    return out;
  })()`);
  expect(exces, `défilement horizontal sur « ${ecran} »`).toEqual([]);
}

/** Le contrôle qui a le focus a un contour ou une ombre visibles. */
export async function focusVisible(page: Page, ecran: string): Promise<void> {
  const r = await page.evaluate(`(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return { ok: false, why: 'aucun élément n’a le focus' };
    const cs = getComputedStyle(el);
    const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
    const ombre = cs.boxShadow !== 'none';
    const bord = false;
    return { ok: outline || ombre || bord, why: el.tagName + ' ' + (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40) + ' outline=' + cs.outlineStyle + ' ' + cs.outlineWidth + ' shadow=' + cs.boxShadow };
  })()`);
  expect((r as { ok: boolean; why: string }).ok, `focus visible sur « ${ecran} » : ${(r as { why: string }).why}`).toBe(true);
}
