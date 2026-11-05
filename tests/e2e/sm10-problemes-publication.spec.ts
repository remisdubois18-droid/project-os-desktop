/**
 * SM-10 (UC-13 ; §22, §40, Test E ; ARB-I-11, ARB-I-28, ARB-R-17) — dans l'application assemblée : un problème de la méthode
 * est un bouton qui met l'élément au point ; publier avec des points à vérifier se fait par le bouton « …malgré N points à
 * vérifier » (plus de case) ; un bloquant désactive le bouton et renvoie au problème ; « Retour aux méthodes » ; fermer la
 * fenêtre avec un brouillon modifié ouvre un dialogue à trois choix, sans enregistrement automatique.
 * Preuve e2e sous Linux (Electron réel, xvfb) ; personne devant l'écran, rien sous Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { buildGuidedDraft, emptyAnswers } from '../../src/core/studio/guided';
import { launch, sandbox, type Sandbox } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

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

/** Brouillon dont la vue liste n'affiche aucune colonne : une alerte de simulation, donc un point « à vérifier ». */
async function draftWithOneCheck(page: Page, key: string, name: string): Promise<void> {
  const def = buildGuidedDraft({ ...emptyAnswers(), name, genres: ['action'], views: ['list', 'kanban'] }) as MethodDefinition;
  const views = def.views.map((v) => (v.kind === 'list' ? { ...v, columns: [] } : v));
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name });
  await api(page, 'methods.updateDraft', { key, version: '1.0.0', definition: { ...def, views, key, version: '1.0.0' } });
}

/** Même brouillon, plus un contrôle bloquant jamais satisfait : enregistrable, mais la barre de publication le refuse (P3). */
async function draftWithBlocking(page: Page, key: string, name: string): Promise<void> {
  const def = buildGuidedDraft({ ...emptyAnswers(), name, genres: ['action'], views: ['list', 'kanban'] }) as MethodDefinition;
  const views = def.views.map((v) => (v.kind === 'list' ? { ...v, columns: [] } : v));
  const types = def.objectTypes.map((t, i) =>
    i === 0
      ? {
          ...t,
          fields: [...t.fields, { key: 'charge_test', label: 'Charge', type: 'number' as const, min: 0, max: 100 }],
          rules: [{ key: 'r1', severity: 'error' as const, message: 'Charge négative interdite', condition: { op: 'lt' as const, field: 'charge_test', value: 0 } }],
        }
      : t,
  );
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name });
  await api(page, 'methods.updateDraft', { key, version: '1.0.0', definition: { ...def, views, objectTypes: types, key, version: '1.0.0' } });
}

async function openMethods(page: Page) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

async function start(s: Sandbox) {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Problèmes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Problèmes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Problèmes');
  return { app, page };
}

const closeMainWindow = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
const summary = (page: Page) => page.getByRole('region', { name: 'Problèmes de la méthode' });
type Doc = { activeElement: { id: string; closest(selector: string): { id: string } | null } | null };
const focusedId = (page: Page) =>
  page.evaluate(() => {
    const d = (globalThis as unknown as { document: Doc }).document;
    return d.activeElement?.closest('[id^="studio-"]')?.id ?? d.activeElement?.id ?? '';
  });

test('un problème est un bouton : l’élément prend le focus ; publier malgré les points à vérifier par le bouton, sans case', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithOneCheck(page, 'user.atelier', 'Méthode Atelier');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Atelier » v1.0.0' }).click();

  await expect(summary(page)).toContainText('1 problème détecté : 0 bloquant, 1 à vérifier');
  await expect(summary(page)).toContainText('À vérifier : La vue liste « Actions » n’affiche aucune colonne.');
  await expect(summary(page)).not.toContainText('⚠');
  await expect(summary(page)).not.toContainText('views[');
  await summary(page).getByRole('button', { name: /Aller à l’élément/ }).click();
  await expect.poll(() => focusedId(page)).toMatch(/^studio-views-\d+-columns$/);

  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog', { name: /Publier « Méthode Atelier » version 1\.0\.0/ });
  await expect(dialog.getByLabel('J’ai pris connaissance de ces alertes et je confirme la publication')).toHaveCount(0);
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  const publish = dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0 malgré 1 point à vérifier', exact: true });
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
  expect((await api<{ status: string }>(page, 'methods.get', { key: 'user.atelier', version: '1.0.0' })).status).toBe('published');
  await app.close();
});

test('un bloquant désactive le bouton, une phrase renvoie au problème ; « Retour aux méthodes »', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithBlocking(page, 'user.chantier', 'Méthode Chantier');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Chantier » v1.0.0' }).click();

  // La barre de publication (P3) compte comme bloquante : 1 bloquant, 1 à vérifier, dans l’écran même.
  await expect(summary(page)).toContainText('2 problèmes détectés : 1 bloquant, 1 à vérifier');
  await expect(summary(page)).toContainText('Bloquant : Le contrôle bloquant « Charge négative interdite »');
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  const publish = dialog.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0/ });
  await expect(publish).toBeDisabled();
  await expect(dialog).toContainText('Corrigez le problème bloquant avant de publier.');
  await dialog.getByRole('button', { name: 'Voir le problème' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => focusedId(page)).toMatch(/^studio-(objectTypes|tab-types)/);
  expect((await api<{ status: string }>(page, 'methods.get', { key: 'user.chantier', version: '1.0.0' })).status).toBe('draft');

  // Une erreur de validation (nom vide) : bloquante, en français, et son bouton met le champ au point.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Général' }).click();
  await page.getByLabel('Nom de la méthode').fill('');
  const item = summary(page).getByRole('listitem').filter({ hasText: 'Libellé obligatoire.' });
  await expect(item).toContainText('Bloquant : Libellé obligatoire.');
  await expect(summary(page)).toContainText('3 problèmes détectés : 2 bloquants, 1 à vérifier');
  await item.getByRole('button').click();
  await expect(page.getByLabel('Nom de la méthode')).toBeFocused();
  await page.getByLabel('Nom de la méthode').fill('Méthode Chantier');
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();

  // « Retour aux méthodes » (le nom « Retour au catalogue » n’existe plus dans l’éditeur).
  await expect(page.getByRole('button', { name: 'Retour au catalogue' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await app.close();
});

test('fermer la fenêtre : brouillon modifié → trois choix, rien d’enregistré seul ; propre → fermeture directe', async () => {
  const s = sandbox();
  let { app, page } = await start(s);
  await draftWithOneCheck(page, 'user.garde', 'Méthode Garde');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Garde » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByLabel('Nom de la méthode').fill('Méthode Garde modifiée');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();

  // Fermer : le dialogue s'ouvre, la fenêtre reste. « Annuler » : on reste, la saisie est gardée.
  await closeMainWindow(app);
  const ask = page.getByRole('dialog', { name: /enregistrer/i });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Enregistrer', exact: true })).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Quitter sans enregistrer', exact: true })).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Annuler', exact: true })).toBeVisible();
  await ask.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByLabel('Nom de la méthode')).toHaveValue('Méthode Garde modifiée');
  expect((await api<{ definition: { name: string } }>(page, 'methods.get', { key: 'user.garde', version: '1.0.0' })).definition.name).toBe('Méthode Garde');

  // « Quitter sans enregistrer » : la fenêtre se ferme ; relancé, le brouillon enregistré est intact.
  await closeMainWindow(app);
  await expect(ask).toBeVisible();
  const closed = page.waitForEvent('close');
  await ask.getByRole('button', { name: 'Quitter sans enregistrer', exact: true }).click().catch(() => undefined);
  await closed;
  await app.close().catch(() => undefined);
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Problèmes');
  expect((await api<{ status: string; definition: { name: string } }>(page, 'methods.get', { key: 'user.garde', version: '1.0.0' })).definition.name).toBe('Méthode Garde');

  // Sans modification : fermeture directe, aucun dialogue.
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Garde » v1.0.0' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const closedDirect = page.waitForEvent('close');
  await closeMainWindow(app);
  await closedDirect;
  await app.close().catch(() => undefined);
});

test('relance — constat 1 : le dialogue de fermeture est visible et cliquable au-dessus de l’essai', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithOneCheck(page, 'user.essai', 'Méthode Essai');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Essai » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByLabel('Nom de la méthode').fill('Méthode Essai modifiée');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Essayer', exact: false }).first().click();
  await closeMainWindow(app);
  const ask = page.getByRole('dialog', { name: /enregistrer/i });
  await expect(ask).toBeVisible();
  // Cliquable : aucun autre calque ne capte le clic (Playwright vérifie que la cible reçoit le clic).
  await ask.getByRole('button', { name: 'Annuler', exact: true }).click({ timeout: 5000 });
  await expect(ask).toBeHidden();
  await expect(page.getByRole('dialog').first()).toBeVisible(); // l’essai reste ouvert
  await app.close().catch(() => undefined);
});

test('relance — constat 5 : un bloquant de la barre de publication ne s’accompagne pas de « aucune erreur bloquante »', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithBlocking(page, 'user.barre', 'Méthode Barre');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Barre » v1.0.0' }).click();
  await expect(summary(page)).toContainText('1 bloquant');
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).not.toContainText('aucune erreur bloquante');
  await app.close();
});

test('relance — constat 6 : un problème du jalon de clôture mène à l’onglet des étapes, focus dans la carte de clôture', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  const key = 'user.cloture';
  const def = buildGuidedDraft({ ...emptyAnswers(), name: 'Méthode Clôture', genres: ['action'], views: ['list', 'kanban'] }) as MethodDefinition;
  const views = def.views.map((v) => (v.kind === 'list' ? { ...v, columns: [] } : v));
  const closure = {
    checks: [{ kind: 'project' as const, message: 'Budget respecté', condition: { op: 'gt' as const, field: 'budget_test', value: 100 } }],
  };
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: 'Méthode Clôture' });
  await api(page, 'methods.updateDraft', {
    key,
    version: '1.0.0',
    definition: { ...def, views, key, version: '1.0.0', projectFields: [...(def.projectFields ?? []), { key: 'budget_test', label: 'Budget', type: 'number', min: 0, max: 10 }], closure },
  });
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Clôture » v1.0.0' }).click();
  const item = summary(page).getByRole('listitem').filter({ hasText: 'Budget respecté' });
  await expect(item).toBeVisible();
  await item.getByRole('button').click();
  await expect(page.getByRole('tab', { name: 'Phases', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => focusedId(page)).toMatch(/^studio-closure/);
  await app.close();
});
