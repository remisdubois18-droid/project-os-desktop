/**
 * Doc-B1 (mandat D-288, L2.3-b et L2.3-c) — parcours du chef de projet sur le produit construit : dans « Modèles de
 * documents », aperçu puis « Ajouter à mes modèles » du relevé de décisions, « Choisir la méthode » (Services et
 * changements 2.2.0, méthode fournie), « Relier automatiquement les champs de même nom », liste des décisions reliée par
 * l'écran (filtre « Tous » proposé), « Enregistrer les liens », « Publier la version 1 » ; puis, depuis l'onglet Documents
 * du projet, « Générer un document » : le relevé contient toutes les décisions (prises, abandonnée, à instruire) avec
 * décideur et date. Le procès-verbal de mise en production est ajouté et associé par l'écran, relié et publié par l'API
 * (comme BAO-13), généré depuis le projet : la décision go/no-go n'est jamais remplie à la place d'une personne. Données
 * fictives.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { launch, sandbox } from './app';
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

const METHODE = `${services_2_2_0.name} (${services_2_2_0.version})`;

/** Depuis l'onglet Documents du projet : « Générer un document » avec le modèle nommé. */
async function generer(page: Page, modele: string, titre: string) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Messagerie fictive' }).click();
  await ongletProjet(page, 'Documents', { exact: true });
  await page.getByRole('button', { name: 'Générer un document' }).click();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  // Libellé « Modèle * » (marque d'obligation comprise) : la liste n'est pas nommée par aria-labelledby ici.
  await gen.getByLabel(/^Modèle/).selectOption({ label: `${modele} (v1, Document)` });
  await gen.getByLabel('Titre du document').fill(titre);
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
}

async function texteDuDocument(page: Page, projectId: string, titre: string): Promise<string> {
  const doc = (await api<{ id: string; title: string }[]>(page, 'items.list', { projectId })).find((d) => d.title === titre)!;
  return (await api<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: doc.id })).paragraphs.join('\n');
}

test('relevé de décisions et PV de mise en production : ajout à mes modèles, génération depuis le projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace décisions');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace decisions'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace décisions');
  await api(page, 'methods.importDefinition', { definition: services_2_2_0 });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_2_0.key, fields: { chef_projet: 'Camille Exemple' } });
  const decision = async (title: string, fields: Record<string, string>, to?: string) => {
    const d = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'decision', title, fields });
    if (to) await api(page, 'items.transition', { id: d.id, rev: d.rev, to, ...(to === 'abandonnee' ? { comment: 'Sans objet' } : {}) });
  };
  await decision('Lancer le projet', { decideur: 'Alex Exemple', date_decision: '2026-10-01' }, 'prise');
  await decision('Reporter la bascule', { decideur: 'Dominique Exemple', date_decision: '2026-11-20' }, 'abandonnee');
  await decision('Arbitrer la formation', {});

  // Modèles de documents : les deux nouveaux modèles fournis, aperçu, ajout.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  const lib = page.locator('.documents-library');
  const dialog = page.getByRole('dialog');
  await expect(lib.getByRole('button', { name: 'Aperçu de Procès-verbal de mise en production (modèle générique)' })).toBeVisible();
  await lib.getByRole('button', { name: 'Aperçu de Relevé de décisions (modèle générique)' }).click();
  await expect(dialog.locator('.documents-preview')).toContainText('Décisions du projet');
  await dialog.getByRole('button', { name: 'Ajouter à mes modèles' }).click();
  await expect(dialog).toBeHidden();

  const tpl = page.locator('.documents-template[data-template="Relevé de décisions (modèle générique)"]');
  await expect(tpl.locator('.documents-header')).toContainText('Bibliothèque générique (generique.releve_decisions v1)');
  await tpl.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: METHODE });
  await tpl.getByRole('button', { name: 'Choisir la méthode', exact: true }).click();
  await expect(tpl.locator('.documents-header')).toContainText(`Document · méthode ${services_2_2_0.name}`);
  await tpl.getByRole('button', { name: 'Relier automatiquement les champs de même nom' }).click();
  const AUTO: Record<string, string> = { nom: 'project.name', code: 'project.code', chef_projet: 'project.fields.chef_projet', date: 'generation.date' };
  for (const [slot, source] of Object.entries(AUTO)) await expect(tpl.getByLabel(`Donnée pour « ${slot} »`, { exact: true })).toHaveValue(source);
  // La liste se relie à la main : type « Décisions », filtre « Tous » proposé, une donnée par colonne.
  await tpl.getByLabel('Éléments listés pour « decisions »', { exact: true }).selectOption({ label: 'Décisions' });
  await expect(tpl.getByLabel('Filtre', { exact: true })).toHaveValue('all');
  const COLONNES: Record<string, string> = { ref: 'ref', titre: 'title', decideur: 'fields.decideur', date_decision: 'fields.date_decision', statut: 'state' };
  for (const [colonne, source] of Object.entries(COLONNES)) await tpl.getByLabel(`{{decisions.${colonne}}}`, { exact: true }).selectOption(source);
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.getByText('Modifications non enregistrées')).toBeHidden();
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.getByRole('button', { name: 'Publier la version 1' })).toBeHidden();

  // Depuis le projet : génération ; le relevé contient toutes les décisions.
  await generer(page, 'Relevé de décisions (modèle générique)', 'Relevé de décisions du projet');
  const releve = await texteDuDocument(page, project.id, 'Relevé de décisions du projet');
  expect(releve).toContain('Relevé de décisions — Messagerie fictive');
  expect(releve).toMatch(/D-1\nLancer le projet\nAlex Exemple\n01\/10\/2026\nPrise/);
  expect(releve).toMatch(/D-2\nReporter la bascule\nDominique Exemple\n20\/11\/2026\nAbandonnée/);
  expect(releve).toMatch(/D-3\nArbitrer la formation\n\[Valeur absente : D-3 — Décideur\]/);

  // Procès-verbal de mise en production : ajout et méthode par l'écran ; correspondances et publication par l'API (comme BAO-13).
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  await lib.getByRole('button', { name: 'Aperçu de Procès-verbal de mise en production (modèle générique)' }).click();
  await expect(dialog.locator('.documents-preview')).toContainText('Décision (go / no-go) : ‹decision›');
  await dialog.getByRole('button', { name: 'Ajouter à mes modèles' }).click();
  await expect(dialog).toBeHidden();
  const pv = page.locator('.documents-template[data-template="Procès-verbal de mise en production (modèle générique)"]');
  await pv.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: METHODE });
  await pv.getByRole('button', { name: 'Choisir la méthode', exact: true }).click();
  await expect(pv.locator('.documents-header')).toContainText(`Document · méthode ${services_2_2_0.name}`);
  type Detail = { versions: { id: string; slots: { slot: string; kind: string; columns?: string[] }[] }[] };
  const found = (await api<{ id: string; name: string }[]>(page, 'documents.listTemplates', {})).find((x) => x.name.startsWith('Procès-verbal de mise en production'))!;
  const v = (await api<Detail>(page, 'documents.getTemplate', { templateId: found.id })).versions[0]!;
  const bindings = v.slots.map((x) =>
    x.kind === 'list'
      ? { slot: x.slot, kind: 'list', typeKey: x.slot === 'mises_en_production' ? 'mise_en_production' : 'risque', label: x.slot, filter: 'all', columns: x.columns!.map((c) => ({ column: c, source: c === 'ref' ? 'ref' : c === 'statut' ? 'state' : c === 'titre' ? 'title' : `fields.${c}`, label: c })) }
      : x.slot === 'nom'
        ? { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' }
        : { slot: x.slot, kind: 'scalar', source: 'doc.fields.description', label: 'Document — Description' },
  );
  await api(page, 'documents.setBindings', { versionId: v.id, bindings });
  await api(page, 'documents.publishTemplateVersion', { versionId: v.id });
  await generer(page, 'Procès-verbal de mise en production (modèle générique)', 'PV de mise en production');
  const texte = await texteDuDocument(page, project.id, 'PV de mise en production');
  expect(texte).toContain('Procès-verbal de mise en production — Messagerie fictive');
  expect(texte).toContain('Décision (go / no-go) : [Valeur absente : Document — Description]');
  expect(texte).toContain('Formulations possibles : « go », « go avec réserves », « no-go ».');
  await app.close();
});
