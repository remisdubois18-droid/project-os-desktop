/**
 * BAO-3 (UC-16, UC-20 en lecture) — vue Gantt d'un Planning sur le produit construit : bascule « Frise | Gantt » (frise par défaut), barres et flèches
 * des dépendances, chemin critique et marges en jours de travail de l'équipe (liste lisible au lecteur d'écran), déplacer et allonger une barre au
 * clavier et à la souris avec « Annuler », créer et retirer un lien fin → début avec « Annuler », thème sombre, attributs ARIA, et **aucune requête hors
 * du poste** (toute requête relevée, aucune vers `cdn.svar.dev` ni un autre hôte). Dates fixes lointaines (octobre 2031) : aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type ItemLite = { id: string; ref: string; title: string; fields: Record<string, unknown> };
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

test('Gantt : bascule, chemin critique, clavier, souris, liens, Annuler, thème sombre, aucune requête hors du poste', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  // Toute requête de la fenêtre est relevée (adresse) : seules celles du poste sont permises.
  const requests: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));

  await page.getByLabel('Nom de l’espace').fill('Gantt');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Gantt'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const mk = (title: string, fields: Record<string, string>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title, fields });
  // A 13-17 ; B 20-24 et C 20-21 après A ; D 27-28 après B et C (lundi 13 octobre 2031, lundi à vendredi par défaut).
  const A = await mk('Cadrer', { debut: '2031-10-13', echeance: '2031-10-17' });
  const B = await mk('Rédiger', { debut: '2031-10-20', echeance: '2031-10-24' });
  const C = await mk('Maquetter', { debut: '2031-10-20', echeance: '2031-10-21' });
  const D = await mk('Recetter', { debut: '2031-10-27', echeance: '2031-10-28' });
  await mk('Idée sans date', {});
  const dep = (succ: ItemLite, pred: ItemLite) => api<{ id: string }>(page, 'links.create', { projectId, fromId: succ.id, toId: pred.id, kind: 'depends_on' });
  await dep(B, A);
  await dep(C, A);
  await dep(D, B);
  const dc = await dep(D, C);

  await tab(page, 'Planning').click();
  // La frise reste la vue par défaut, inchangée.
  const sw = page.getByRole('radiogroup', { name: 'Affichage du planning' });
  await expect(sw.getByRole('radio', { name: 'Frise' })).toBeChecked();
  await expect(page.locator('.timeline-row')).toHaveCount(4);
  await sw.getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  await expect(view).toBeVisible();
  await expect(page.locator('.timeline-row')).toHaveCount(0);

  // Barres, flèches (4 liens), jours non travaillés hachurés.
  const chart = page.getByRole('region', { name: 'Diagramme de Gantt' });
  await expect(chart.locator('.wx-bar[data-task-id]')).toHaveCount(4);
  await expect(chart.locator('.wx-links polyline, .wx-links path, .wx-line')).not.toHaveCount(0);
  await expect(chart.locator('.pos-gantt-off').first()).toBeAttached();
  await expect(view.getByTestId('gantt-calendar-sentence')).toBeVisible();

  // Liste lisible : marges et chemin critique comptés à la main (C : 3 jours de marge ; A, B, D critiques).
  const row = (it: ItemLite) => view.locator(`tr[data-row-id="${it.id}"]`);
  await expect(row(A).getByTestId('gantt-critical')).toHaveText('oui');
  await expect(row(B).getByTestId('gantt-critical')).toHaveText('oui');
  await expect(row(D).getByTestId('gantt-critical')).toHaveText('oui');
  await expect(row(C).getByTestId('gantt-critical')).toHaveText('non');
  await expect(row(C).getByTestId('gantt-total-float')).toHaveText('3 jours');
  await expect(row(C)).toContainText(`20/10/2031`);
  await expect(row(D)).toContainText(B.ref);
  await expect(row(D)).toContainText(C.ref);
  await expect(chart.locator(`.wx-bar[data-task-id=":${A.id}"] [data-pos-critical="true"]`)).toBeAttached();
  await expect(chart.locator(`.wx-bar[data-task-id=":${C.id}"] [data-pos-critical="false"]`)).toBeAttached();
  await expect(view.getByRole('heading', { name: 'Non planifiés (1)' })).toBeVisible();
  await shot(page, 'bao3-gantt');

  const fields = async (it: ItemLite) => (await api<ItemLite>(page, 'items.get', { id: it.id })).fields;
  const announce = view.getByTestId('gantt-announce');

  // Clavier : Alt + flèche droite déplace A d'un jour de travail (vendredi 17 → lundi 20).
  const rowButton = row(A).getByTestId('gantt-row');
  await expect(rowButton).toHaveAttribute('aria-keyshortcuts', /Alt\+ArrowRight/);
  await rowButton.focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText(`${A.ref} déplacé : du 14/10/2031 au 20/10/2031.`);
  await expect.poll(() => fields(A)).toMatchObject({ debut: '2031-10-14', echeance: '2031-10-20' });
  // A finit maintenant le jour où B commence : retard sur la dépendance, marge négative.
  await expect(view.getByTestId('gantt-late')).toContainText(B.ref);
  await expect(row(A).getByTestId('gantt-total-float')).toHaveText('-1 jour (retard)');
  // « Annuler » est atteignable au clavier.
  const undo = view.getByTestId('gantt-undo');
  await undo.focus();
  await page.keyboard.press('Enter');
  await expect(announce).toHaveText('Changement annulé.');
  await expect.poll(() => fields(A)).toMatchObject({ debut: '2031-10-13', echeance: '2031-10-17' });

  // Clavier : Alt + Maj + flèche droite allonge C d'un jour de travail.
  await row(C).getByTestId('gantt-row').focus();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect(announce).toHaveText(`${C.ref} : du 20/10/2031 au 22/10/2031.`);
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-22' });
  await expect(row(C).getByTestId('gantt-total-float')).toHaveText('2 jours');
  await view.getByTestId('gantt-undo').click();
  await expect.poll(() => fields(C)).toMatchObject({ echeance: '2031-10-21' });

  // Souris : glisser la barre de C d'une case (un jour du calendrier) vers la droite.
  const bar = chart.locator(`.wx-bar[data-task-id=":${C.id}"]`);
  await bar.scrollIntoViewIfNeeded();
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 16, box.y + box.height / 2, { steps: 4 });
  await page.mouse.move(box.x + box.width / 2 + 32, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(announce).toHaveText(`${C.ref} déplacé : du 21/10/2031 au 22/10/2031.`);
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-21', echeance: '2031-10-22' });
  await view.getByTestId('gantt-undo').click();
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-21' });

  // Liens : retirer « D dépend de C » par la liste, annuler (recréé), puis créer « C dépend de B » par le formulaire, annuler (retiré).
  const links = () => api<{ id: string; fromId: string; toId: string }[]>(page, 'links.list', { projectId, kind: 'depends_on' });
  await row(D).getByRole('button', { name: `Retirer le lien vers ${C.ref}` }).click();
  await expect(announce).toHaveText(`Lien retiré : ${D.ref} ne dépend plus de ${C.ref}.`);
  await expect.poll(async () => (await links()).some((l) => l.id === dc.id)).toBe(false);
  await view.getByTestId('gantt-undo').click();
  await expect.poll(async () => (await links()).some((l) => l.fromId === D.id && l.toId === C.id)).toBe(true);
  await view.getByTestId('gantt-link-succ').selectOption(C.id);
  await view.getByTestId('gantt-link-pred').selectOption(B.id);
  await view.getByRole('button', { name: 'Ajouter le lien' }).click();
  await expect(announce).toHaveText(`Lien ajouté : ${C.ref} dépend de ${B.ref}.`);
  await expect.poll(async () => (await links()).some((l) => l.fromId === C.id && l.toId === B.id)).toBe(true);
  // C dépend de B (fin le 24) et commence le 20 : retard signalé.
  await expect(view.getByTestId('gantt-late')).toContainText(C.ref);
  await view.getByTestId('gantt-undo').click();
  await expect.poll(async () => (await links()).some((l) => l.fromId === C.id && l.toId === B.id)).toBe(false);
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);

  // Accessibilité : aucun attribut ARIA vide ou « undefined », aucun en-tête vide dans la vue.
  const aria = await view.evaluate((root) => {
    type Node = { tagName: string; textContent: string | null; attributes: ArrayLike<{ name: string; value: string }> };
    const all = (sel: string) => Array.from((root as unknown as { querySelectorAll(s: string): ArrayLike<Node> }).querySelectorAll(sel));
    const bad: string[] = [];
    for (const el of all('*')) {
      for (const a of Array.from(el.attributes)) if (a.name.startsWith('aria-') && (a.value.trim() === '' || a.value === 'undefined' || a.value === 'null' || a.value === 'NaN')) bad.push(`${el.tagName}.${a.name}`);
    }
    const emptyHeaders = all('th, [role="columnheader"]').filter((h) => (h.textContent ?? '').trim() === '').length;
    return { bad, emptyHeaders };
  });
  expect(aria).toEqual({ bad: [], emptyHeaders: 0 });
  // Aucun texte anglais de SVAR visible.
  await expect(chart).not.toContainText(/New task|Task name|Start date|Add task/);

  // Thème sombre : les variables de SVAR suivent les jetons du produit.
  const surface = async () =>
    chart.evaluate((el) => {
      type Css = { getPropertyValue(n: string): string; backgroundColor: string };
      const g = globalThis as unknown as { getComputedStyle(e: unknown): Css; document: { documentElement: unknown } };
      return { wx: g.getComputedStyle(el).getPropertyValue('--wx-background').trim(), surface: g.getComputedStyle(g.document.documentElement).getPropertyValue('--surface').trim(), bg: g.getComputedStyle(el).backgroundColor };
    });
  const light = await surface();
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', 'dark'));
  const dark = await surface();
  expect(dark.surface).not.toBe(light.surface);
  expect(dark.bg).not.toBe(light.bg);
  await shot(page, 'bao3-gantt-sombre');
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', 'light'));

  // Le choix est gardé pour la session : retour au Planning après un autre onglet.
  await tab(page, 'Historique').click();
  await tab(page, 'Planning').click();
  await expect(page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' })).toBeChecked();
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Frise' }).check();
  await expect(page.locator('.timeline-row')).toHaveCount(4);

  // Aucune requête hors du poste ; l'écoute a bien vu le chargement du morceau de la vue (preuve qu'elle relève les requêtes).
  expect(requests.some((u) => /GanttView-[\w-]+\.js$/.test(u))).toBe(true);
  const outside = requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(requests.some((u) => u.includes('svar.dev'))).toBe(false);
  await app.close();
});

test('produit construit : aucune adresse cdn.svar.dev hors des cartes de sources (non livrées) ; avis de licence MIT de SVAR React Gantt', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk('dist');
  // Les cartes de sources (`*.map`) gardent le texte source des paquets ; `electron-builder.yml` les exclut du paquet livré (`!dist/**/*.map`).
  expect(readFileSync('electron-builder.yml', 'utf8')).toContain("'!dist/**/*.map'");
  const shipped = files.filter((f) => !f.endsWith('.map'));
  expect(shipped.some((f) => /GanttView-[\w-]+\.js$/.test(f))).toBe(true);
  expect(shipped.filter((f) => readFileSync(f).includes('cdn.svar.dev'))).toEqual([]);
  const notices = readFileSync('dist/THIRD_PARTY_NOTICES.txt', 'utf8');
  const block = notices.split(/\n-{78}\n/).find((b) => b.includes('@svar-ui/react-gantt@2.8.3 — MIT'))!;
  expect(block).toContain('Copyright (c) 2025 XB Software Sp. z o.o');
  expect(block).toContain('Permission is hereby granted, free of charge');
});
