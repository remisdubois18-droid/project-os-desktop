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
import { ongletProjet } from './helpers/onglets-projet';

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

test('Gantt : bascule, chemin critique, clavier, souris, liens, Annuler, thème sombre, aucune requête hors du poste', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  // Toute requête de la fenêtre est relevée (adresse) : seules celles du poste sont permises.
  const requests: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));

  // Une tentative bloquée par la politique de contenu (police ou icône sur un CDN) n'émet pas toujours de requête : on relève aussi l'évènement.
  await page.evaluate(() => {
    const g = globalThis as unknown as { __csp: string[]; document: { addEventListener(t: string, f: (e: { blockedURI: string; violatedDirective: string }) => void): void } };
    g.__csp = [];
    g.document.addEventListener('securitypolicyviolation', (e) => g.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.getByLabel('Nom de l’espace').fill('Gantt');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Gantt'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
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

  await ongletProjet(page, 'Planning', { exact: true });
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
  // F1 (UX-R01) : l'aide du planning est repliée ; « Comment lire le planning ? » la déplie.
  await view.getByTestId('gantt-help-toggle').click();
  await expect(view.getByTestId('gantt-calendar-sentence')).toBeVisible();
  await view.getByTestId('gantt-help-toggle').click();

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

  // GANTT-LIENS (D-258) : un geste du Gantt repousse désormais les successeurs. Le retard sur une dépendance (valeur de BAO-3, inchangée) se montre
  // quand une date est changée hors du Gantt : A écrit au 14-20 par la méthode, sans repoussement.
  const a0 = await api<ItemLite & { rev: number }>(page, 'items.get', { id: A.id });
  await api(page, 'items.update', { id: A.id, rev: a0.rev, fields: { debut: '2031-10-14', echeance: '2031-10-20' } });
  // A finit maintenant le jour où B commence : retard sur la dépendance, marge négative.
  await expect(view.getByTestId('gantt-late')).toContainText(B.ref);
  await expect(row(A).getByTestId('gantt-total-float')).toHaveText('-1 jour (retard)');
  const a1 = await api<ItemLite & { rev: number }>(page, 'items.get', { id: A.id });
  await api(page, 'items.update', { id: A.id, rev: a1.rev, fields: { debut: '2031-10-13', echeance: '2031-10-17' } });
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);

  // Clavier : Alt + flèche droite déplace A d'un jour de travail (vendredi 17 → lundi 20) ; GANTT-LIENS : B et C repoussés d'un jour, puis D (après B).
  const rowButton = row(A).getByTestId('gantt-row');
  await expect(rowButton).toHaveAttribute('aria-keyshortcuts', /Alt\+ArrowRight/);
  await rowButton.focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText(`${A.ref} déplacé : du 14/10/2031 au 20/10/2031. 3 éléments repoussés : ${B.ref} (+ 1 j), ${C.ref} (+ 1 j), ${D.ref} (+ 1 j).`);
  await expect.poll(() => fields(A)).toMatchObject({ debut: '2031-10-14', echeance: '2031-10-20' });
  await expect.poll(() => fields(B)).toMatchObject({ debut: '2031-10-21', echeance: '2031-10-27' });
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);
  // « Annuler » est atteignable au clavier, et remet toutes les dates.
  const undo = view.getByTestId('gantt-undo');
  await undo.focus();
  await page.keyboard.press('Enter');
  await expect(announce).toHaveText('Changement annulé.');
  await expect.poll(() => fields(A)).toMatchObject({ debut: '2031-10-13', echeance: '2031-10-17' });
  await expect.poll(() => fields(B)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-24' });
  await expect.poll(() => fields(D)).toMatchObject({ debut: '2031-10-27', echeance: '2031-10-28' });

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
  // GANTT-LIENS : C dépend de B (fin le 24) et commençait le 20 : C est repoussé au lundi 27 (+ 5 j), D après C (+ 2 j) ; aucun retard.
  await expect(announce).toHaveText(`Lien ajouté : ${C.ref} dépend de ${B.ref}. 2 éléments repoussés : ${C.ref} (+ 5 j), ${D.ref} (+ 2 j).`);
  await expect.poll(async () => (await links()).some((l) => l.fromId === C.id && l.toId === B.id)).toBe(true);
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-27', echeance: '2031-10-28' });
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);
  // Un seul « Annuler » : dates remises, puis lien retiré.
  await view.getByTestId('gantt-undo').click();
  await expect.poll(async () => (await links()).some((l) => l.fromId === C.id && l.toId === B.id)).toBe(false);
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-21' });
  await expect.poll(() => fields(D)).toMatchObject({ debut: '2031-10-27', echeance: '2031-10-28' });
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);

  // Icônes de SVAR (police « wxi » non chargée) : aucune icône vide. Le bouton qui retire un lien choisi sur le dessin porte « × » et un nom.
  await expect(async () => {
    await chart.locator('.wx-links g.wx-line').first().dispatchEvent('click');
    await expect(chart.locator('.wx-delete-button-icon')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await expect(chart.getByRole('button', { name: 'Retirer le lien' })).toBeVisible();
  const icons = await chart.evaluate((root) => {
    type El = { className: unknown };
    const g = globalThis as unknown as { getComputedStyle(e: unknown, p?: string): { content: string; display: string } };
    return Array.from((root as unknown as { querySelectorAll(s: string): ArrayLike<El> }).querySelectorAll('[class*="wxi-"]')).map((el) => ({
      cls: String(el.className),
      display: g.getComputedStyle(el).display,
      before: g.getComputedStyle(el, '::before').content,
    }));
  });
  for (const i of icons) expect(i.display === 'none' || (i.before !== 'none' && i.before !== '""' && i.before !== ''), JSON.stringify(i)).toBe(true);
  const deleteIcon = icons.find((i) => i.cls.includes('wx-delete-button-icon'));
  expect(deleteIcon?.display).not.toBe('none');
  expect(deleteIcon?.before).toContain('×');
  await page.keyboard.press('Escape');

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
  await ongletProjet(page, 'Historique', { exact: true });
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' })).toBeChecked();
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Frise' }).check();
  await expect(page.locator('.timeline-row')).toHaveCount(4);

  // Aucune requête hors du poste ; l'écoute a bien vu le chargement du morceau de la vue (preuve qu'elle relève les requêtes).
  expect(requests.some((u) => /GanttView-[\w-]+\.js$/.test(u))).toBe(true);
  const outside = requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(requests.some((u) => u.includes('svar.dev'))).toBe(false);
  // Ni tentative bloquée par la politique de contenu (police, icône, feuille).
  expect(await page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp)).toEqual([]);
  await app.close();
});

test('Gantt : marges et gestes aux jours de la personne en charge (vendredi chômé), deux Alt + → enchaînés, projet clos en lecture seule', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Gantt');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Gantt'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  // Paule ne travaille pas le vendredi (rythme lundi à jeudi depuis 2000).
  const monThu = { weeks: [[1, 2, 3, 4].map((day) => ({ day, part: 'day' }))], anchor: null };
  await api(page, 'workcal.setPerson', { account: null, name: 'Paule', rhythms: [{ from: '2000-01-01', rhythm: monThu }], off: [], worked: [] });
  const mk = (title: string, fields: Record<string, string>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title, fields });
  // X (sans responsable) lundi 13 - lundi 20 : fin du projet. P (Paule) mercredi 15 - jeudi 16. U (« Inconnu », sans ligne de jours) 15 - 16.
  const X = await mk('Socle', { debut: '2031-10-13', echeance: '2031-10-20' });
  const P = await mk('Rédiger', { debut: '2031-10-15', echeance: '2031-10-16', responsable: 'Paule' });
  const U = await mk('Relire', { debut: '2031-10-15', echeance: '2031-10-16', responsable: 'Inconnu' });

  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  const row = (it: ItemLite) => view.locator(`tr[data-row-id="${it.id}"]`);
  // Paule : ]16, 20] = lundi 20 seulement (vendredi chômé) → 1 jour ; « Inconnu » : jours de base → vendredi 17 et lundi 20 → 2 jours.
  await expect(row(P).getByTestId('gantt-total-float')).toHaveText('1 jour');
  await expect(row(P).getByTestId('gantt-days')).toHaveText('jours de Paule');
  await expect(row(U).getByTestId('gantt-total-float')).toHaveText('2 jours');
  await expect(row(U).getByTestId('gantt-days')).toContainText('jours de départ');
  await expect(row(U).getByTestId('gantt-days-mention')).toHaveCount(0);
  await expect(row(X).getByTestId('gantt-critical')).toHaveText('oui');
  await shot(page, 'bao3-gantt-personne');

  const fields = async (it: ItemLite) => (await api<ItemLite>(page, 'items.get', { id: it.id })).fields;
  const announce = view.getByTestId('gantt-announce');
  // Deux Alt + → enchaînés : le second part du rev rendu par le premier, sans attendre la relecture de la liste ; un jour de travail de Paule chacun.
  // Le second appui part dans le même tour que l'annonce du premier (observateur de la zone aria-live) : la liste du projet n'est pas encore relue.
  await page.evaluate((id) => {
    type El = { dispatchEvent(e: unknown): boolean };
    const g = globalThis as unknown as {
      document: { querySelector(s: string): El | null };
      MutationObserver: new (f: () => void) => { observe(t: El, o: object): void; disconnect(): void };
      KeyboardEvent: new (t: string, o: object) => unknown;
      __second: string;
    };
    const ann = g.document.querySelector('[data-testid="gantt-announce"]')!;
    const btn = g.document.querySelector(`tr[data-row-id="${id}"] [data-testid="gantt-row"]`)!;
    g.__second = 'en attente';
    const obs = new g.MutationObserver(() => {
      obs.disconnect();
      btn.dispatchEvent(new g.KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true }));
      g.__second = 'envoyé';
    });
    obs.observe(ann, { childList: true, characterData: true, subtree: true });
  }, P.id);
  await row(P).getByTestId('gantt-row').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText(`${P.ref} déplacé : du 20/10/2031 au 21/10/2031.`);
  expect(await page.evaluate(() => (globalThis as unknown as { __second: string }).__second)).toBe('envoyé');
  await expect.poll(() => fields(P)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-21' });
  // Un échec (lien d'un élément vers lui-même) n'efface pas l'annulation du geste précédent.
  await view.getByTestId('gantt-link-succ').selectOption(P.id);
  await view.getByTestId('gantt-link-pred').selectOption(P.id);
  await view.getByRole('button', { name: 'Ajouter le lien' }).click();
  await expect(announce).toHaveText('Le changement n’a pas été enregistré : Un élément ne peut pas dépendre de lui-même.');
  await expect(view.getByTestId('gantt-undo')).toBeVisible();
  // « Annuler » est toujours offert et défait le second geste seulement.
  await view.getByTestId('gantt-undo').click();
  await expect(announce).toHaveText('Changement annulé.');
  await expect.poll(() => fields(P)).toMatchObject({ debut: '2031-10-16', echeance: '2031-10-20' });

  // Souris : une case vers la droite depuis le jeudi 16 vise le vendredi 17, chômé par Paule : la dépose tombe sur le lundi 20.
  const chart = page.getByRole('region', { name: 'Diagramme de Gantt' });
  const bar = chart.locator(`.wx-bar[data-task-id=":${P.id}"]`);
  await bar.scrollIntoViewIfNeeded();
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 16, box.y + box.height / 2, { steps: 4 });
  await page.mouse.move(box.x + box.width / 2 + 32, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(announce).toHaveText(`${P.ref} déplacé : du 20/10/2031 au 21/10/2031.`);
  await expect.poll(() => fields(P)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-21' });

  // Projet clos : le Gantt se lit sans rien changer, une phrase le dit ; aucun geste n'écrit.
  const project = (await api<{ id: string; rev: number }[]>(page, 'projects.list', {})).find((p) => p.id === projectId)!;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Terminé' });
  await ongletProjet(page, 'Historique', { exact: true });
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(view.getByTestId('gantt-readonly')).toHaveText('Ce projet n’est pas modifiable : le Gantt est en lecture seule.');
  await expect(view.getByRole('button', { name: 'Ajouter le lien' })).toHaveCount(0);
  await expect(row(P).getByTestId('gantt-row')).not.toHaveAttribute('aria-keyshortcuts', /.+/);
  await row(P).getByTestId('gantt-row').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText('Ce projet n’est pas modifiable : le Gantt est en lecture seule.');
  await expect(view.getByTestId('gantt-undo')).toHaveCount(0);
  await expect.poll(() => fields(P)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-21' });
  await shot(page, 'bao3-gantt-lecture-seule');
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
  // Relance 1 (I4) : chaque paquet @svar-ui livré porte un texte de licence, repris de react-gantt pour les sept livrés sans fichier.
  const svar = notices
    .split(/\n-{78}\n/)
    .map((b) => b.slice(Math.max(0, b.search(/^\S+@\S+ — /m))))
    .filter((b) => b.startsWith('@svar-ui/'));
  // 27 nom@version @svar-ui installés ; seuls ceux réellement regroupés sont dans l'avis.
  expect(svar.length).toBeGreaterThan(7);
  expect(svar.filter((b) => !b.includes('Permission is hereby granted'))).toEqual([]);
  expect(svar.filter((b) => b.includes('texte MIT de XB Software repris de @svar-ui/react-gantt@2.8.3/license.txt')).map((b) => b.split(' — ')[0]).sort()).toEqual([
    '@svar-ui/core-locales@2.6.2',
    '@svar-ui/grid-locales@2.7.6',
    '@svar-ui/lib-dom@0.12.2',
    '@svar-ui/lib-dom@0.14.2',
    '@svar-ui/lib-react@1.3.0',
    '@svar-ui/lib-react@1.3.1',
    '@svar-ui/lib-state@1.10.1',
  ]);
});
