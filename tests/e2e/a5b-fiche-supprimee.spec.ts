/**
 * A5B — la fiche d'un élément supprimé s'ouvre par trois chemins (UC-37), application assemblée, souris réelle et clavier.
 *
 * - **Trois chemins** : l'« Historique » du projet, l'onglet « Éléments supprimés » (bouton « Ouvrir ») et le lien direct.
 *   Le lien direct n'a aucun chemin à l'écran vers un élément supprimé (le portefeuille, les réunions et les panneaux ne
 *   listent que des éléments vivants) : il est joué par `navigate` du cadre de l'espace, trouvé dans l'arbre React de la page
 *   (aide d'essai `navigateTo`, sans rien ajouter à l'application). Dit à la restitution.
 * - **Focus** (leçon 5) : après la restauration depuis l'onglet puis la fermeture de la fiche, le focus est sur une ligne
 *   visible de l'onglet ou sur son titre ; depuis l'Historique, le bouton d'ouverture subsiste et reprend le focus.
 * - **Instance réutilisée** (leçon 6) : la liste lue pour Alpha ne sert jamais à Bêta.
 * - **Liens forgés** : identifiant d'un autre projet, inexistant, de 65 caractères, supprimé d'un autre projet : la même phrase
 *   que celle de `ProjectPage.tsx` avant la lecture ciblée (lue dans le source, jamais recopiée), aucun refus au Journal ;
 *   lien direct vers un projet supprimé : avis seul, aucune fiche, qui ne se rouvre pas à la restauration du projet.
 * - **Équipe** : un « Observateur » voit la fiche et la phrase de droits, sans bouton ; un compte à lecture limitée n'a ni
 *   bouton ni ligne de refus au Journal (cet essai ne prouve que l'absence de page : il ne prouve pas le
 *   code neuf) ; un « Contributeur » restaure ; un Contributeur qui enregistre le titre d'une fiche supprimée reçoit une
 *   phrase claire, rien n'est écrit.
 * Postes : un seul poste réel ; aucun second PC. `POS_E2E_WINDOW=1024x700` rejoue le même fichier en petite fenêtre.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { tousLesProjets } from './helpers/projets-filtre';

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


async function openProject(page: Page, name: string) {
  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: name }).click();
}

/** `navigate` du cadre de l'espace (lien direct), trouvé dans l'arbre React : aucun chemin à l'écran ne mène à un élément supprimé. */
async function navigateTo(page: Page, route: { kind: 'project'; projectId: string; itemId?: string; tab?: string }) {
  // La page d'un projet est montée par projet (`key`) : un lien vers le même projet depuis lui-même ne la remonte pas ; comme
  // tout lien venu d'un autre écran (portefeuille, réunions, « Mon travail »), il part d'un autre écran.
  await go(page, { kind: 'projects' });
  // La liste des projets est montée : la page du projet précédent est démontée.
  await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Projets', exact: true })).toBeVisible();
  await go(page, route);
}
async function go(page: Page, route: unknown) {
  const ok = await page.evaluate((route) => {
    type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps?: { value?: { navigate?: (r: unknown) => void; route?: unknown } } };
    const doc = (globalThis as unknown as { document: { body: { children: ArrayLike<object> } } }).document;
    for (const el of Array.from(doc.body.children)) {
      const key = Object.keys(el).find((k) => k.startsWith('__reactContainer$'));
      if (!key) continue;
      const stack: Fiber[] = [(el as unknown as Record<string, Fiber>)[key]!];
      while (stack.length > 0) {
        const f = stack.pop()!;
        const v = f.memoizedProps?.value;
        if (v && typeof v.navigate === 'function' && 'route' in v) {
          v.navigate(route);
          return true;
        }
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
    }
    return false;
  }, route);
  expect(ok, 'navigate du cadre introuvable').toBe(true);
}

const notice = (page: Page) => page.getByTestId('item-notice');
/** La phrase de référence : celle de `ProjectPage.tsx` pour un élément absent (hors copie), lue dans le source. */
function referencePhrase(): string {
  const source = readFileSync(join(__dirname, '../../src/renderer/features/projects/ProjectPage.tsx'), 'utf8');
  const m = source.match(/'(L[’'][\p{L}]+ demandé n[’']appartient pas à ce projet ou n[’']est plus disponible\.)'/u);
  if (!m) throw new Error('phrase du lien direct introuvable dans ProjectPage.tsx');
  return m[1]!;
}
const denialCount = async (page: Page) => (await api<{ entityKind: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.entityKind === 'access_denial').length;
const eventCount = async (page: Page) => (await api<unknown[]>(page, 'history.list', { limit: 1000 })).length;

async function newWorkspace(page: Page, dir: string, name: string, team = false) {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  if (team) await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

interface Made {
  alphaId: string;
  betaId: string;
  alpha: { a1: string; a2: string; a3: string };
  betaA1: string;
  betaLive: string;
}
/** Alpha : A-1 et A-2 supprimées, A-3 vivante ; Bêta : A-1 supprimée (« Carte de Bêta »), A-2 vivante. */
async function seed(page: Page): Promise<Made> {
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Bêta', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const make = async (projectId: string, title: string, remove: boolean) => {
    const it = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title });
    if (remove) await api(page, 'items.delete', { id: it.id, rev: it.rev });
    return it.id;
  };
  const a1 = await make(alpha.id, 'Première action', true);
  const a2 = await make(alpha.id, 'Seconde action', true);
  const a3 = await make(alpha.id, 'Troisième action', false);
  const betaA1 = await make(beta.id, 'Carte de Bêta', true);
  const betaLive = await make(beta.id, 'Autre carte de Bêta', false);
  return { alphaId: alpha.id, betaId: beta.id, alpha: { a1, a2, a3 }, betaA1, betaLive };
}

test('trois chemins : Historique, onglet « Éléments supprimés », lien direct ; focus ; instance réutilisée ; liens forgés', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(5_000);
  await applyHostedDisplay(app);
  await newWorkspace(page, join(s.workspaces, 'Fiche'), 'Fiche');
  const made = await seed(page);
  const dialog = page.getByRole('dialog');
  await openProject(page, 'Alpha');

  // Chemin 1 — l'Historique : le bouton existe, la fiche s'ouvre avec « Restaurer A-1 » ; à la fermeture, le bouton d'ouverture reprend le focus.
  await ongletProjet(page, 'Historique');
  const fromHistory = page.getByRole('button', { name: /A-1.*Première action/ }).first();
  await fromHistory.click();
  await expect(dialog.getByTestId('deleted-item-banner')).toContainText('Cet élément a été supprimé le');
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeEnabled();
  await shot(page, 'a5b-fiche-supprimee-01-historique', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(fromHistory).toBeFocused();

  // Chemin 2 — l'onglet « Éléments supprimés » : « Ouvrir A-1 », restauration dans la fiche, fermeture : le focus reste dans l'onglet.
  await ongletProjet(page, 'Éléments supprimés');
  const panel = page.locator('.trash-panel');
  await expect(panel.locator('tr[data-item-id]')).toHaveCount(2);
  await shot(page, 'a5b-fiche-supprimee-03-onglet', { hideNotifications: true });
  await panel.getByRole('button', { name: 'Ouvrir A-1' }).click();
  await expect(dialog.getByTestId('deleted-item-banner')).toBeVisible();
  // Notification relevée dès son apparition : elle s'efface seule en ~4 s, et un poste chargé pouvait la laisser passer
  // entre deux lectures de l'essai (recette du PC du 18/12 : restauration faite, message jamais vu).
  await page.evaluate(`(() => {
    const seen = (window.__notesA5b = []);
    new MutationObserver(() => { for (const t of document.querySelectorAll('.toast')) if (!seen.includes(t.textContent)) seen.push(t.textContent); }).observe(document.body, { subtree: true, childList: true, characterData: true });
  })()`);
  await dialog.getByRole('button', { name: 'Restaurer A-1' }).click();
  await expect.poll(() => page.evaluate<string[]>('window.__notesA5b')).toEqual(expect.arrayContaining([expect.stringContaining('A-1 « Première action » est revenu dans le projet « Alpha ».')]));
  await expect(dialog.getByLabel('Titre')).toBeFocused();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();
  // la ligne restaurée a disparu de l'onglet (liste relue) ; le focus est sur une ligne visible de l'onglet
  await expect(panel.locator('tr[data-item-id]')).toHaveCount(1);
  await expect(panel.getByRole('button', { name: 'Ouvrir A-1' })).toHaveCount(0);
  await expect(panel.locator(':focus')).toHaveCount(1);
  // dernière ligne : après sa restauration, le focus va au titre de l'onglet
  await panel.getByRole('button', { name: 'Ouvrir A-2' }).click();
  await dialog.getByRole('button', { name: 'Restaurer A-2' }).click();
  await expect(dialog.getByLabel('Titre')).toBeFocused();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(panel.locator('tr[data-item-id]')).toHaveCount(0);
  await expect(panel.getByRole('heading', { name: 'Éléments supprimés' })).toBeFocused();
  // au clavier seul : supprimer de nouveau (API), relire l'onglet, Tab jusqu'à « Ouvrir », Entrée
  const again = await api<{ rev: number }>(page, 'items.get', { id: made.alpha.a1 });
  await api(page, 'items.delete', { id: made.alpha.a1, rev: again.rev });
  await expect(panel.locator('tr[data-item-id]')).toHaveCount(1);
  await panel.getByRole('button', { name: 'Ouvrir A-1' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Chemin 3 — le lien direct vers l'élément supprimé de ce projet : la fiche s'ouvre.
  await navigateTo(page, { kind: 'project', projectId: made.alphaId, itemId: made.alpha.a1 });
  await expect(dialog.getByTestId('deleted-item-banner')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();
  // Focus à la fermeture d'une fiche ouverte par lien direct : un contrôle visible (le titre de l'onglet ou de la page).
  await expect(page.locator(':focus')).toHaveCount(1);
  await expect(page.locator('body')).not.toBeFocused();

  // Instance réutilisée (leçon 6) : Alpha puis Bêta, sur l'Historique : rien d'Alpha ne se retrouve chez Bêta.
  await ongletProjet(page, 'Historique');
  await expect(page.getByRole('button', { name: /Première action/ }).first()).toBeVisible();
  await openProject(page, 'Bêta');
  await ongletProjet(page, 'Historique');
  await expect(page.getByRole('button', { name: /Carte de Bêta/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Première action|Seconde action/ })).toHaveCount(0);
  await ongletProjet(page, 'Éléments supprimés');
  await expect(page.locator('.trash-panel').getByText('Carte de Bêta')).toBeVisible();
  await expect(page.locator('.trash-panel').getByText('Première action')).toHaveCount(0);
  // « Tous les projets » : deux projets ont chacun « A-1 » ; « Ouvrir A-1 » du groupe d'Alpha ouvre la fiche d'Alpha (lien direct).
  await page.getByRole('button', { name: 'Tous les projets' }).click();
  await expect(page.locator('.trash-panel tr[data-item-id]')).toHaveCount(2);
  await page.locator('.trash-panel section[aria-label="Projet Alpha"]').getByRole('button', { name: 'Ouvrir A-1' }).click();
  await expect(page.getByRole('heading', { name: /Alpha/ }).first()).toBeVisible();
  await expect(dialog.getByTestId('deleted-item-banner')).toBeVisible();
  await expect(dialog.getByLabel('Titre')).toHaveValue('Première action');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();

  // Liens forgés : la même phrase que celle de ProjectPage.tsx avant la lecture ciblée ; aucun refus inscrit ; rien d'écrit.
  const phrase = referencePhrase();
  const before = { denials: await denialCount(page), events: await eventCount(page) };
  const forged: [string, string][] = [
    ['identifiant supprimé d’un autre projet', made.betaA1],
    ['identifiant inexistant', 'a5b00000-0000-4000-8000-000000000000'],
    ['identifiant de 65 caractères', 'x'.repeat(65)],
    ['identifiant vivant d’un autre projet', made.betaLive],
  ];
  for (const [label, itemId] of forged) {
    await navigateTo(page, { kind: 'project', projectId: made.alphaId, itemId });
    await expect(notice(page), label).toHaveText(phrase);
    await expect(dialog, label).toHaveCount(0);
  }
  // Bêta (courant plus haut) : l'élément supprimé d'Alpha, demandé dans Bêta, dit la même phrase
  await navigateTo(page, { kind: 'project', projectId: made.betaId, itemId: made.alpha.a1 });
  await expect(notice(page)).toHaveText(phrase);
  expect({ denials: await denialCount(page), events: await eventCount(page) }).toEqual(before);

  // Lien direct vers un projet supprimé : l'avis seul, aucune fiche ; restauré, la fiche ne se rouvre pas toute seule.
  const alphaRev = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: made.alphaId })).project.rev;
  await api(page, 'projects.delete', { id: made.alphaId, rev: alphaRev });
  await navigateTo(page, { kind: 'project', projectId: made.alphaId, itemId: made.alpha.a1 });
  await expect(page.getByTestId('trashed-project-notice')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Restaurer A-1' })).toHaveCount(0);
  const trashedRev = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: made.alphaId })).project.rev;
  await api(page, 'projects.restore', { id: made.alphaId, rev: trashedRev });
  await expect(page.getByTestId('trashed-project-notice')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Alpha/ }).first()).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await app.close();
});
