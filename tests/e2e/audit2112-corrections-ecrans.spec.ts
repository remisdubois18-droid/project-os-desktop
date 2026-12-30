/**
 * Vérification de l'audit du 21/12/2026, chantier « corrections d'écran », dans l'application assemblée :
 * - V-05 : la note d'un point incertain figure au compte rendu, même quand le type de réunion n'a pas de rubrique pour elle ;
 * - V-06, V-21 : un statut qui disparaît attend le choix de la personne ; une valeur retirée se lit en mots ;
 * - V-10 : l'onglet ou la fiche en panne ne remplace pas la page, et le projet se rouvre sur un onglet qui marche ;
 * - V-15 : « Voir les éléments supprimés » marche aussi la seconde fois ;
 * - V-16, V-22 : la dernière saisie et l'élément reviennent par « Annuler » ;
 * - V-19 : « Détail des calculs » annonce son dépassement ; V-20 : deux pages vides tiennent dans l'écran ;
 * - V-21 : un filtre qui vide le planning le dit et s'efface ; V-22 : un poste neuf propose la restauration.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { resolveMeetingsConfig } from '../../src/core/meetings/config';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { launch, optionsCreation, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Fausse la réponse d'une lecture dans le processus principal (même moyen que `audit2112-barriere-erreur.spec.ts`) ; `null` rétablit. */
async function fausser(app: ElectronApplication, method: string | null, data: unknown = null): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, [channel, m, d]) => {
      const g = globalThis as unknown as { __posBreak?: { method: string | null; data: unknown } };
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => Promise<unknown>> })._invokeHandlers;
      if (!g.__posBreak) {
        const original = handlers.get(channel as string)!;
        g.__posBreak = { method: null, data: null };
        handlers.set(channel as string, async (event: unknown, payload: unknown) => {
          const b = g.__posBreak!;
          if (b.method && (payload as { method?: unknown } | null)?.method === b.method) return { ok: true, data: b.data };
          return original(event, payload);
        });
      }
      g.__posBreak.method = m as string | null;
      g.__posBreak.data = d;
    },
    [IPC_INVOKE_CHANNEL, method, data] as const,
  );
}

async function nouvelEspace(nom: string): Promise<{ app: ElectronApplication; page: Page }> {
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  await page.setViewportSize({ width: 1440, height: 900 });
  // V-22 : poste neuf, sans espace : la restauration d'une sauvegarde est proposée sous la création.
  await expect(page.locator('[data-welcome-restore]').getByRole('button', { name: 'Restaurer une sauvegarde…' })).toBeVisible();
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
  return { app, page };
}

const menuProjet = (page: Page) => page.getByRole('navigation', { name: 'Menu du projet' });

test('compte rendu et changement de version : rien ne manque, rien n’est choisi d’office (V-05, V-06, V-21)', async () => {
  test.setTimeout(120_000);
  const { app, page } = await nouvelEspace('Corrections A');
  try {
    // Type de réunion sans rubrique « Points incertains ».
    const config = structuredClone(resolveMeetingsConfig(phasesMethod).config);
    const type = config.meetingTypes[0]!;
    type.sections = type.sections.filter((x) => x.kind !== 'uncertain');
    const methode = (version: string, avecBloquee: boolean): MethodDefinition => {
      const d = structuredClone(phasesMethod);
      const wf = d.workflows.find((w) => w.key === d.objectTypes.find((t) => t.key === 'action')!.workflow)!;
      const first = wf.states.find((x) => x.key === wf.initial)!;
      // Statut propre à la première version, seul de son nom : son retrait doit laisser le choix.
      if (avecBloquee) {
        wf.states.push({ ...first, key: 'en_attente_essai', label: 'Suspendue' });
        wf.transitions = [...(wf.transitions ?? []), { from: '*', to: 'en_attente_essai', label: 'Suspendre' }];
      }
      return { ...d, key: 'exemple.corrections', version, name: 'Méthode des corrections', modules: { ...d.modules, meetings: { ...(d.modules?.['meetings'] as object), ...config } } } as MethodDefinition;
    };
    await api(page, 'methods.importDefinition', { definition: methode('1.0.0', true) });
    await api(page, 'methods.importDefinition', { definition: methode('1.1.0', false) });
    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Projet A', methodKey: 'exemple.corrections', methodVersion: '1.0.0' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: projet.id, title: 'Comité', date: '2026-12-15', meetingType: type.key });
    const pt = await api<{ id: string }>(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Livraison' });
    await api(page, 'meetings.updateAgendaPoint', { id: pt.id, notes: 'Date à confirmer par le fournisseur.', uncertain: true });
    const action = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Relancer' });
    await api(page, 'items.transition', { id: action.id, rev: action.rev, to: 'en_attente_essai' });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Projet A');

    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /Comité/ }).click();
    await page.getByRole('tab', { name: 'Compte rendu' }).click();
    await page.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    const faits = page.locator('textarea').filter({ hasText: 'Livraison' }).filter({ hasText: 'point incertain' });
    await expect(faits).toHaveValue(/1\. Livraison — point incertain\n\s*Date à confirmer par le fournisseur\./);
    await shot(page, 'audit2112-corr-01-point-incertain');

    await ongletProjet(page, 'Fiche projet', { exact: true });
    await page.getByRole('button', { name: 'Version de la méthode', exact: true }).click();
    await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
    const d = page.getByRole('dialog');
    const choix = d.getByLabel(/«\sSuspendue\s» \(1\s+élément\) devient/);
    await expect(choix).toHaveValue('');
    const passer = d.getByRole('button', { name: 'Passer à la version 1.1.0' });
    await expect(d.locator('[data-migration="statuts-a-choisir"]')).toBeVisible();
    await expect(passer).toBeDisabled();
    await shot(page, 'audit2112-corr-02-statut-a-choisir');
    await choix.selectOption({ index: 1 });
    await expect(passer).toBeEnabled();
    await passer.click();
    await expect(d).toBeHidden();
  } finally {
    await app.close();
  }
});

test('panne d’onglet et de fiche, liens, corbeille, budget, pages vides, filtre du planning (V-10, V-15, V-16, V-19 à V-22)', async () => {
  test.setTimeout(180_000);
  const { app, page } = await nouvelEspace('Corrections B');
  try {
    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Projet B', methodKey: simpleMethod.key });
    await api(page, 'projects.create', { name: 'Projet phases', methodKey: phasesMethod.key });
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Demander un devis', fields: { echeance: '2027-01-15' } });
    await rubrique(page, 'Projets');

    // --- V-20 : projet neuf, les deux pages vides tiennent dans la fenêtre.
    await ouvrirProjet(page, 'Projet phases');
    for (const nom of ['Communications', 'Suivi des changements']) {
      await ongletProjet(page, nom, { exact: true });
      await page.waitForLoadState('networkidle');
      await expect(page.locator('[data-project-panel] .spinner')).toHaveCount(0);
      const ecrans = await page.locator('main.content').evaluate((el) => {
        const e = el as unknown as { scrollHeight: number; clientHeight: number };
        return e.scrollHeight / e.clientHeight;
      });
      expect(ecrans, nom).toBeLessThanOrEqual(1); // 1,35 et 1,20 avant la correction
      await shot(page, nom === 'Communications' ? 'audit2112-corr-03-communications-vide' : 'audit2112-corr-04-impacts-vide');
    }
    await expect(page.getByRole('button', { name: 'Créer une demande de changement' })).toBeVisible();

    // --- V-10 : onglet en panne : menu gardé, autre onglet utilisable, projet rouvert ailleurs.
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Projet B');
    await ongletProjet(page, 'Actions', { exact: true });
    await fausser(app, 'communications.list', { rows: 42 });
    await ongletProjet(page, 'Communications', { exact: true });
    const panne = page.locator('[data-project-panel] [data-error-boundary="screen"]');
    await expect(panne).toBeVisible();
    await expect(menuProjet(page)).toBeVisible();
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Projet B');
    // Rouvert sur le premier onglet du projet, vu d'abord : l'absence de panne se lit sur un écran affiché.
    await expect(menuProjet(page).locator('[data-tab][aria-current="page"]')).toHaveAttribute('data-rubrique', 'Tableau de bord');
    await expect(page.locator('[data-project-panel] [data-cockpit]:not([hidden])').first()).toBeVisible();
    await expect(panne).toHaveCount(0);
    await ongletProjet(page, 'Actions', { exact: true });
    // Fiche en panne : une fenêtre qui se ferme, la liste reste derrière.
    await fausser(app, 'items.availableTransitions', { a: 1 });
    await page.getByRole('button', { name: /Demander un devis/ }).first().click();
    const fichePanne = page.getByRole('dialog').locator('[data-error-boundary="dialog"]');
    await expect(fichePanne).toBeVisible();
    await shot(page, 'audit2112-corr-05-fiche-en-panne');
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await fausser(app, null);

    // --- V-16, V-22, V-15 : saisir, supprimer aussitôt, « Annuler » ; deux fois, avec le même lien suivi à chaque fois.
    for (const titre of ['Demander deux devis', 'Demander trois devis']) {
      await page.getByRole('button', { name: /Demander .* devis/ }).first().click();
      const fiche = page.getByRole('dialog');
      await expect(fiche.getByTestId('item-save-state')).toBeVisible();
      await fiche.getByLabel('Titre').fill(titre); // le champ garde le curseur : rien n'est encore enregistré
      await fiche.getByRole('button', { name: 'Supprimer' }).click();
      await page.getByRole('dialog', { name: 'Supprimer cet élément ?' }).getByRole('button', { name: 'Supprimer l’élément' }).click();
      // Le message nomme encore l'ancien titre (dit dans la demande) : on le cherche par sa fin.
      const avis = page.locator('.toast', { hasText: 'est dans la corbeille' }).last();
      await avis.getByRole('button', { name: 'Voir les éléments supprimés' }).click();
      await expect(page.locator('[data-tab="tab:trash"][aria-current="page"]')).toBeVisible();
      await expect(page.locator('[data-project-panel]')).toContainText(titre);
      await page.locator('[data-project-panel]').getByRole('button', { name: /^Restaurer/ }).first().click();
      await ongletProjet(page, 'Actions', { exact: true });
      await expect(page.getByRole('button', { name: new RegExp(titre) }).first()).toBeVisible();
    }
    await page.getByRole('button', { name: /Demander trois devis/ }).first().click();
    let fiche = page.getByRole('dialog');
    await expect(fiche.getByTestId('item-save-state')).toBeVisible();
    await fiche.getByLabel('Titre').fill('Demander quatre devis');
    await fiche.getByRole('button', { name: 'Supprimer' }).click();
    await page.getByRole('dialog', { name: 'Supprimer cet élément ?' }).getByRole('button', { name: 'Supprimer l’élément' }).click();
    await expect(page.getByRole('button', { name: /^A-\d+.*Demander/ })).toHaveCount(0);
    await page.locator('.toast', { hasText: 'est dans la corbeille' }).last().getByRole('button', { name: 'Annuler' }).click();
    // L'élément lui-même, pas seulement le message : dans la liste, puis dans sa fiche, avec la dernière saisie et l'échéance.
    await page.locator('[data-project-panel]').getByRole('button', { name: /Demander quatre devis/ }).first().click();
    fiche = page.getByRole('dialog');
    await expect(fiche.getByLabel('Titre')).toHaveValue('Demander quatre devis');
    const lus = await api<{ title: string; deletedAt: string | null; fields: Record<string, unknown> }[] | { items: { title: string; deletedAt: string | null; fields: Record<string, unknown> }[] }>(page, 'items.list', { projectId: projet.id });
    const items = Array.isArray(lus) ? lus : lus.items;
    expect(items.find((i) => i.title === 'Demander quatre devis')).toMatchObject({ deletedAt: null, fields: { echeance: '2027-01-15' } });
    await fermerFiche(fiche);

    // --- V-21 : un filtre qui cache tout le planning le dit, et s'efface d'un clic.
    await ongletProjet(page, 'Planning', { exact: true });
    await expect(page.getByTestId('timeline-empty')).toHaveCount(0);
    await page.getByTestId('kanban-filter-open').click();
    const filtre = page.getByRole('dialog');
    await filtre.locator('#kanban-filter-text').fill('introuvable');
    await filtre.locator('.modal-footer').getByRole('button').last().click();
    await expect(filtre).toHaveCount(0);
    const vide = page.getByTestId('view-filter-empty');
    await expect(vide).toBeVisible();
    await shot(page, 'audit2112-corr-06-planning-filtre');
    await vide.getByRole('button', { name: 'Effacer le filtre' }).click();
    await expect(vide).toHaveCount(0);
    await expect(page.locator('[data-project-panel]')).toContainText('Demander quatre devis');

    // --- V-19 : le bloc replié du budget annonce son dépassement.
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 1000, montant_engage: 5000, montant_realise: 5000 } });
    await ongletProjet(page, 'Budget', { exact: true });
    const detail = page.locator('[data-finance="detail-calculs"]');
    await expect(detail).not.toHaveAttribute('open', '');
    await expect(detail.locator(':scope > summary [data-fold-alerts]')).toHaveAttribute('data-fold-alerts', '1');
    await shot(page, 'audit2112-corr-07-budget-alerte');
    await ongletProjet(page, 'Tableau de bord', { exact: true });
    // Les quatre dépassements que la page Budget liste sous « Alertes (4) ».
    await expect(page.getByTestId('cockpit-voir-detail').locator(':scope > summary [data-fold-alerts]')).toHaveAttribute('data-fold-alerts', '4');
    await shot(page, 'audit2112-corr-08-tableau-de-bord-alerte');
  } finally {
    await app.close();
  }
});
