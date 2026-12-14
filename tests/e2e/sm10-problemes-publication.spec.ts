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
import { launch, sandbox, type Sandbox, reglerRappels } from './app';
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
  await reglerRappels(page, { background: false }); // EP-14 : la croix ferme (sinon elle cache la fenêtre)
  await page.getByLabel('Nom de l’espace').fill('Problèmes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Problèmes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Problèmes');
  return { app, page };
}

const closeMainWindow = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
const summary = (page: Page) => page.getByRole('region', { name: 'Problèmes de la méthode' });
type Doc = { activeElement: { id: string; closest(selector: string): { id: string } | null } | null };
const activeId = (page: Page) => page.evaluate(() => (globalThis as unknown as { document: Doc }).document.activeElement?.id ?? '');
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
  // Relance 2 (constat 4) : le champ précis du contrôle (son message), pas un bouton de la carte.
  await expect.poll(() => activeId(page)).toBe('studio-objectTypes-0-rules-0-message');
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
  // Relance 2 (constat 7) : la fermeture forcée à 3 s ne doit pas se faire passer pour la réponse reçue — on attend plus de 3 s.
  await page.waitForTimeout(3500);
  expect(page.isClosed()).toBe(false);
  await expect(page.getByLabel('Nom de la méthode')).toHaveValue('Méthode Garde modifiée');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  expect((await api<{ definition: { name: string } }>(page, 'methods.get', { key: 'user.garde', version: '1.0.0' })).definition.name).toBe('Méthode Garde');

  // « Quitter sans enregistrer » : la fenêtre se ferme ; relancé, le brouillon enregistré est intact.
  await closeMainWindow(app);
  await expect(ask).toBeVisible();
  const closed = page.waitForEvent('close', { timeout: 1500 });
  const t0 = Date.now();
  await ask.getByRole('button', { name: 'Quitter sans enregistrer', exact: true }).click().catch(() => undefined);
  await closed; // moins de 1,5 s : la réponse est reçue, ce n'est pas le délai de 3 s
  expect(Date.now() - t0).toBeLessThan(1500);
  await app.close().catch(() => undefined);
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Problèmes');
  expect((await api<{ status: string; definition: { name: string } }>(page, 'methods.get', { key: 'user.garde', version: '1.0.0' })).definition.name).toBe('Méthode Garde');

  // Sans modification : fermeture directe, aucun dialogue.
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Garde » v1.0.0' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const closedDirect = page.waitForEvent('close', { timeout: 1500 });
  const t1 = Date.now();
  await closeMainWindow(app);
  await closedDirect;
  expect(Date.now() - t1).toBeLessThan(1500);
  await app.close().catch(() => undefined);
});

test('relance 2 — constat 7 : « Enregistrer » à la fermeture enregistre puis ferme ; relancé, le nom enregistré est lu', async () => {
  const s = sandbox();
  let { app, page } = await start(s);
  await draftWithOneCheck(page, 'user.enreg', 'Méthode Enreg');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Enreg » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByLabel('Nom de la méthode').fill('Méthode Enreg modifiée');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await closeMainWindow(app);
  const ask = page.getByRole('dialog', { name: /enregistrer/i });
  await expect(ask).toBeVisible();
  const closed = page.waitForEvent('close', { timeout: 2500 });
  const t0 = Date.now();
  await ask.getByRole('button', { name: 'Enregistrer', exact: true }).click().catch(() => undefined);
  await closed;
  expect(Date.now() - t0).toBeLessThan(2500);
  await app.close().catch(() => undefined);
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Problèmes');
  expect((await api<{ definition: { name: string } }>(page, 'methods.get', { key: 'user.enreg', version: '1.0.0' })).definition.name).toBe('Méthode Enreg modifiée');
  await app.close().catch(() => undefined);
});

test('relance 2 — constat 1 : fenêtre réduite puis fermée avec un brouillon modifié → elle est restaurée et le dialogue est visible', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithOneCheck(page, 'user.reduite', 'Méthode Réduite');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Réduite » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByLabel('Nom de la méthode').fill('Méthode Réduite modifiée');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  // Sous xvfb sans gestionnaire de fenêtres, `minimize()` ne change pas l'état : la fenêtre réduite est simulée sur l'instance
  // (état « réduit » lu par `isMinimized`, appels de `restore`/`show`/`focus` comptés) — limite dite à la fiche.
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0] as unknown as Record<string, unknown> & { __calls: string[]; __min: boolean };
    w.__calls = [];
    w.__min = true;
    w.isMinimized = () => w.__min;
    const wrap = (name: string, after?: () => void) => {
      const orig = (w[name] as (...a: unknown[]) => unknown).bind(w);
      w[name] = (...a: unknown[]) => {
        w.__calls.push(name);
        after?.();
        return orig(...a);
      };
    };
    wrap('restore', () => { w.__min = false; });
    wrap('show');
    wrap('focus');
  });
  await closeMainWindow(app);
  await expect(page.getByRole('dialog', { name: /enregistrer/i })).toBeVisible();
  const calls = await app.evaluate(({ BrowserWindow }) => (BrowserWindow.getAllWindows()[0] as unknown as { __calls: string[] }).__calls);
  expect(calls).toEqual(['restore', 'show', 'focus']);
  await app.close().catch(() => undefined);
});

test('relance 2 — constat 8 : « Vérifier la méthode (n problèmes) » est dans l’en-tête, unique, et mène à la région des problèmes', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithBlocking(page, 'user.verif', 'Méthode Vérif');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Vérif » v1.0.0' }).click();
  const verify = page.getByRole('button', { name: /^Vérifier la méthode/ });
  await expect(verify).toHaveCount(1);
  await expect(verify).toHaveAccessibleName('Vérifier la méthode (2 problèmes)');
  await verify.click();
  await expect(summary(page)).toBeFocused();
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
  await expect(page.getByRole('tab', { name: 'Étapes', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => focusedId(page)).toMatch(/^studio-closure/);
  await app.close();
});

// ---- Relance 3 (revue d'ORCH du 2026-11-05) ----

test('relance 3 — constat 1 : après « Annuler » puis après Échap, « Nom de la méthode » garde le focus', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithOneCheck(page, 'user.focus', 'Méthode Focus');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Focus » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  const name = page.getByLabel('Nom de la méthode');
  await name.fill('Méthode Focus modifiée');
  await expect(name).toBeFocused();
  const ask = page.getByRole('dialog', { name: /enregistrer/i });

  await closeMainWindow(app);
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(ask).toBeHidden();
  await expect(name).toBeFocused();

  await closeMainWindow(app);
  await expect(ask).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();
  await expect(name).toBeFocused();
  await app.close().catch(() => undefined);
});

test('relance 3 — constat 2 : « Enregistrer le brouillon » refusé affiche des messages en français, sans « Too small »', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithBlocking(page, 'user.zod', 'Méthode Zod');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Zod » v1.0.0' }).click();
  await summary(page).getByRole('button', { name: /Aller à l’élément — Le contrôle bloquant/ }).click();
  await expect.poll(() => activeId(page)).toBe('studio-objectTypes-0-rules-0-message');
  await page.locator('#studio-objectTypes-0-rules-0-message').fill('');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  const banner = page.getByRole('alert').filter({ hasText: 'Enregistrement impossible' });
  await expect(banner).toBeVisible();
  await expect(banner).not.toContainText(/Too small|expected|Invalid/);
  await expect(banner).toContainText('trop courte ou vide');
  await app.close();
});

test('relance 3 — constat 4 : une vue dont les colonnes sont inconnues mène au groupe des colonnes, jamais à un bouton grisé', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  const key = 'user.colonnes';
  const def = buildGuidedDraft({ ...emptyAnswers(), name: 'Méthode Colonnes', genres: ['action'], views: ['list', 'kanban'] }) as MethodDefinition;
  const views = def.views.map((v) => (v.kind === 'list' ? { ...v, columns: ['colonne_a', 'colonne_b'] } : v));
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: 'Méthode Colonnes' });
  await api(page, 'methods.updateDraft', { key, version: '1.0.0', definition: { ...def, views, key, version: '1.0.0' } });
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Colonnes » v1.0.0' }).click();
  const item = summary(page).getByRole('listitem').filter({ hasText: 'Colonne inconnue' }).first();
  await expect(item).toBeVisible();
  await item.getByRole('button').click();
  await expect.poll(() => focusedId(page)).toMatch(/^studio-views-\d+-columns$/);
  const disabled = await page.evaluate(() => (globalThis as unknown as { document: { activeElement: { disabled?: boolean } | null } }).document.activeElement?.disabled ?? false);
  expect(disabled).toBe(false);
  await app.close();
});
test('intégration (D-171) — constat 4 : une vue à une seule colonne inconnue ne met jamais le focus sur « Retirer »', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  const key = 'user.colonneseule';
  const def = buildGuidedDraft({ ...emptyAnswers(), name: 'Méthode Colonne seule', genres: ['action'], views: ['list', 'kanban'] }) as MethodDefinition;
  const views = def.views.map((v) => (v.kind === 'list' ? { ...v, columns: ['colonne_a'] } : v));
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: 'Méthode Colonne seule' });
  await api(page, 'methods.updateDraft', { key, version: '1.0.0', definition: { ...def, views, key, version: '1.0.0' } });
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Colonne seule » v1.0.0' }).click();
  const item = summary(page).getByRole('listitem').filter({ hasText: 'Colonne inconnue' }).first();
  await expect(item).toBeVisible();
  await item.getByRole('button').click();
  await expect.poll(() => focusedId(page)).toMatch(/^studio-views-\d+/);
  const state = await page.evaluate(() => {
    const el = (globalThis as unknown as { document: { activeElement: { disabled?: boolean; className?: string } | null } }).document.activeElement;
    return { disabled: el?.disabled ?? false, danger: (el?.className ?? '').split(' ').includes('btn-danger') };
  });
  expect(state).toEqual({ disabled: false, danger: false });
  await app.close();
});


test('relance 3 — D-168 : avec des points à vérifier et aucun bloquant, seule la phrase de comptage est affichée', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await draftWithOneCheck(page, 'user.phrase', 'Méthode Phrase');
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Méthode Phrase » v1.0.0' }).click();
  const region = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(region).toContainText('1 problème détecté : 0 bloquant, 1 à vérifier');
  await expect(region).not.toContainText('aucune erreur bloquante');
  await app.close();
});
