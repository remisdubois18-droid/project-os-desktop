/**
 * B4-REPRISE-AUTRE-PROJET — parcours réel dans l'application assemblée (UC-25 cas 3) : générer un document en reprenant les
 * valeurs des champs d'un document d'un AUTRE projet de la même méthode (ici le projet de l'an dernier, clôturé, resté à
 * l'ancienne version de la méthode). Espace individuel : le filtre de lecture est un « tout accordé », sa preuve est faite
 * par l'API réelle en mode équipe (`b4-reprise-autre-api.test.ts`), pas ici.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { b4Method, NEW_VERSION, OLD_VERSION } from '../fixtures/b4-reprise/method';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { versionLue } from './helpers/magasin';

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

test('cas 3 — document d’un autre projet : deux listes, états, préremplissage, fichier, source intacte, refus, accessibilité', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace reprise');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace reprise'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace reprise');

  // Méthode à deux versions : l'an dernier (clôturé) à l'ancienne, le projet courant à la récente.
  const fields = { objectif: 'Moderniser', responsable: 'Camille' };
  await api(page, 'methods.importDefinition', { definition: b4Method(OLD_VERSION) });
  const old = await api<{ id: string }>(page, 'projects.create', { name: 'Plan 2025', code: 'OLD', methodKey: NOTE_METHOD_KEY, methodVersion: OLD_VERSION, fields });
  await api(page, 'methods.importDefinition', { definition: b4Method(NEW_VERSION) });
  const current = await api<{ id: string }>(page, 'projects.create', { name: 'Plan 2026', code: 'NEW', methodKey: NOTE_METHOD_KEY, methodVersion: NEW_VERSION, fields });
  const other = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier voisin', code: 'VOI', methodKey: NOTE_METHOD_KEY, methodVersion: NEW_VERSION, fields });
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: NOTE_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
  const gen = (projectId: string, title: string, f: Record<string, unknown>) => api<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId, templateId: tpl.id, title, fields: f });
  const source = (await gen(old.id, 'Plan de projet 2025', { redacteur: 'Rémi', auteur: 'Alice', resume: 'Résumé de l’an dernier', niveau: 'haut', taille: 4 })).document.item.id;
  const ephemeral = (await gen(other.id, 'Éphémère', { auteur: 'Bob', niveau: 'bas' })).document.item.id;
  const p = await api<{ project: { rev: number } }>(page, 'projects.get', { id: old.id });
  await api(page, 'projects.close', { id: old.id, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
  const sourceSide = async () => JSON.stringify([await api(page, 'items.get', { id: source }), (await api<{ project: { rev: number } }>(page, 'projects.get', { id: old.id })).project.rev, (await api<unknown[]>(page, 'documents.list', { projectId: old.id })).length]);
  const sourceBefore = await sourceSide();

  await ouvrirProjet(page, 'Plan 2026');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.getByRole('button', { name: 'Générer un document' }).click();
  const dialog = page.getByRole('dialog');
  const mode = dialog.getByLabel('Reprendre depuis', { exact: true });
  await mode.selectOption({ label: 'Un document d’un autre projet de la même méthode' });

  // Deux contrôles étiquetés ; le second est désactivé avec une raison lisible tant qu'aucun projet n'est choisi.
  const projectSel = dialog.getByLabel('Projet d’origine', { exact: true });
  const docSel = dialog.getByLabel('Document d’origine', { exact: true });
  await expect(docSel).toBeDisabled();
  await expect(dialog.locator('[data-reuse-source-why]')).toHaveText('Choisissez d’abord un projet d’origine.');
  await expect(docSel).toHaveAttribute('aria-describedby', 'documents-reuse-source-why');
  await shot(page, 'b4-reprise-deux-listes');
  await projectSel.selectOption({ label: 'Plan 2025' });
  await expect(docSel).toBeEnabled();
  await docSel.selectOption({ label: 'N-1 — Plan de projet 2025' });

  const panel = dialog.locator('[data-reuse-panel]');
  const summary = panel.locator('[data-reuse-summary]');
  await expect(summary).toHaveAttribute('role', 'status');
  await expect(summary).toContainText('Depuis un document d’un autre projet (version 1)');
  await expect(summary).not.toContainText('N-1');
  await expect(panel.locator('[data-reuse-line="auteur"]')).toContainText('Sera repris');
  await expect(panel.locator('[data-reuse-line="niveau"]')).toContainText('Diffère');
  await expect(panel.locator('[data-reuse-line="niveau"]').getByRole('checkbox')).not.toBeChecked();
  await expect(panel.locator('[data-reuse-line="service"]')).toContainText('Manque dans le document d’origine');
  await expect(panel.locator('[data-reuse-line="double"]')).toContainText('Ne peut pas être repris');
  await expect(panel).toContainText('Seuls les champs du document sont repris');
  await expect(panel.locator('[data-reuse-line]').filter({ hasText: /valeurs saisies dans le fichier/ })).toHaveCount(0);

  // Préremplissage visible, étiqueté ; le résumé (section repliée) ouvre sa section et est compté.
  const auteur = dialog.locator('[data-generation-field="auteur"]');
  await expect(auteur.locator('select[data-person-picker]')).toHaveValue('Alice');
  await expect(auteur).toContainText('Repris d’un document d’un autre projet');
  await expect(dialog.locator('details[data-section="others"]')).toHaveAttribute('open', '');
  await expect(dialog.locator('[data-generation-field="resume"]').locator('input')).toHaveValue('Résumé de l’an dernier');
  await expect(panel.locator('[data-reuse-hidden]')).toContainText('dans « Autres informations (facultatif) »');
  await panel.locator('[data-reuse-line="double"]').scrollIntoViewIfNeeded();
  await shot(page, 'b4-reprise-etats-autre-projet');
  await auteur.scrollIntoViewIfNeeded();
  await shot(page, 'b4-reprise-prerempli-autre-projet');

  // Décocher une ligne la laisse à sa valeur de départ (clic puis attente de l'état, jamais `uncheck()`).
  await panel.locator('[data-reuse-line="auteur"]').getByRole('checkbox').click();
  await expect(auteur.locator('select[data-person-picker]')).toHaveValue('');
  await panel.locator('[data-reuse-line="auteur"]').getByRole('checkbox').click();
  await expect(auteur.locator('select[data-person-picker]')).toHaveValue('Alice');

  // Changement de projet au clavier : le document choisi et les cases sont remis à zéro, le focus reste sur la liste du projet.
  await projectSel.focus();
  await page.keyboard.press('ArrowDown');
  await expect(projectSel).not.toHaveValue(old.id);
  await expect(docSel).toHaveValue('');
  await expect(panel.locator('[data-reuse-summary]')).toHaveCount(0);
  await expect(auteur.locator('select[data-person-picker]')).toHaveValue('');
  await expect(projectSel).toBeFocused();

  // Passer à un autre mode (clavier) démonte les listes : le focus reste sur le sélecteur de mode, visible.
  await mode.focus();
  await page.keyboard.press('ArrowUp');
  await expect(mode).toHaveValue('project');
  await expect(projectSel).toHaveCount(0);
  await expect(mode).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(mode).toHaveValue('other_project');
  await expect(projectSel).toHaveValue('');
  await expect(docSel).toBeDisabled();
  await expect(mode).toBeFocused();

  // Annuler laisse tout intact (et Échap ferme la fenêtre).
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await sourceSide()).toBe(sourceBefore);
  expect((await api<unknown[]>(page, 'documents.list', { projectId: current.id })).length).toBe(0);

  // Génération réelle.
  await page.getByRole('button', { name: 'Générer un document' }).click();
  const d2 = page.getByRole('dialog');
  await d2.getByLabel('Reprendre depuis', { exact: true }).selectOption({ label: 'Un document d’un autre projet de la même méthode' });
  await d2.getByLabel('Projet d’origine', { exact: true }).selectOption({ label: 'Plan 2025' });
  await d2.getByLabel('Document d’origine', { exact: true }).selectOption({ label: 'N-1 — Plan de projet 2025' });
  await expect(d2.locator('[data-generation-field="auteur"]').locator('select[data-person-picker]')).toHaveValue('Alice');
  await d2.getByRole('button', { name: 'Générer' }).click();
  await expect(d2).toBeHidden();
  const list = await api<{ item: { id: string; ref: string } }[]>(page, 'documents.list', { projectId: current.id });
  expect(list).toHaveLength(1);
  const detail = await api<{ item: { fields: Record<string, string> }; versions: { absolutePath: string; report: { notices?: string[]; carryOver?: { kind: string; source: { documentId: string } } } }[] }>(page, 'documents.get', { documentId: list[0]!.item.id });
  expect(detail.item.fields).toMatchObject({ redacteur: 'Rémi', auteur: 'Alice', resume: 'Résumé de l’an dernier' });
  expect(detail.item.fields.niveau).toBe('bas');
  expect(readPart(await versionLue(page, detail.versions[0]!))).toContain('Rémi');
  const report = detail.versions[0]!.report;
  expect(report.carryOver).toMatchObject({ kind: 'other_project', source: { documentId: source } });
  const notice = (report.notices ?? []).find((n) => n.includes('autre projet'))!;
  expect(notice).toContain('valeurs reprises d’un document d’un autre projet de la même méthode (version 1)');
  expect(JSON.stringify(report)).not.toMatch(/Plan 2025|Plan de projet 2025/);
  expect(await sourceSide()).toBe(sourceBefore);
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const phrase = page.getByText('d’un autre projet de la même méthode').first();
  await phrase.scrollIntoViewIfNeeded();
  await expect(phrase).toBeVisible();
  await shot(page, 'b4-reprise-compte-rendu-autre-projet');

  // Refus à l'écran : le document d'origine est supprimé entre l'affichage du plan et « Générer ».
  await page.getByRole('button', { name: 'Documents', exact: true }).first().click().catch(() => undefined);
  await page.getByRole('button', { name: 'Générer un document' }).click();
  const d3 = page.getByRole('dialog');
  await d3.getByLabel('Reprendre depuis', { exact: true }).selectOption({ label: 'Un document d’un autre projet de la même méthode' });
  await d3.getByLabel('Projet d’origine', { exact: true }).selectOption({ label: 'Chantier voisin' });
  await d3.getByLabel('Document d’origine', { exact: true }).selectOption({ label: 'N-1 — Éphémère' });
  const p3 = d3.locator('[data-reuse-panel]');
  await expect(p3.locator('[data-reuse-line="niveau"]')).toContainText('Déjà identique');
  await expect(p3.locator('[data-reuse-line="auteur"]')).toContainText('Sera repris');
  const e = await api<{ rev: number }>(page, 'items.get', { id: ephemeral });
  const before = (await api<unknown[]>(page, 'documents.list', { projectId: current.id })).length;
  // Suppression puis « Générer » dans le même tour : l'écran n'a pas encore rechargé sa liste, c'est le serveur qui refuse.
  await page.evaluate(async ([id, rev]) => {
    const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    await bridge.invoke('items.delete' as never, { id, rev } as never);
    (globalThis as unknown as { document: { querySelector(s: string): { click(): void } } }).document.querySelector('button[form="documents-generate"]').click();
  }, [ephemeral, e.rev] as const);
  const banner = d3.locator('[role="alert"]').first();
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('supprimé');
  await expect(d3).toBeVisible();
  // Le choix supprimé n'est plus affiché comme un plan valable ; le focus reste sur un contrôle visible de la fenêtre.
  await expect(d3.locator('[data-reuse-summary]')).toHaveCount(0);
  await expect(d3.locator(':focus')).toHaveCount(1);
  await expect(d3.locator(':focus')).toBeVisible();
  expect((await api<unknown[]>(page, 'documents.list', { projectId: current.id })).length).toBe(before);
  await shot(page, 'b4-reprise-refus-source-supprimee');
  await app.close();
});

test('cas 3 — aucune source lisible : la même phrase, annoncée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace seul');
  await api(page, 'methods.importDefinition', { definition: b4Method(NEW_VERSION) });
  await api(page, 'projects.create', { name: 'Seul', code: 'SEU', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'O', responsable: 'R' } });
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: NOTE_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
  await ouvrirProjet(page, 'Seul');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.getByRole('button', { name: 'Générer un document' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reprendre depuis', { exact: true }).selectOption({ label: 'Un document d’un autre projet de la même méthode' });
  const empty = dialog.locator('[data-reuse-no-source]');
  await expect(empty).toHaveText('Aucun autre projet de la même méthode ne contient de document.');
  await expect(empty).toHaveAttribute('role', 'status');
  await shot(page, 'b4-reprise-liste-vide');
  await app.close();
});
