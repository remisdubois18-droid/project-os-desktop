/**
 * BAO-13 — parcours réel sur le produit construit : les dix modèles fournis (deux ajoutés par MANDAT-AUTONOMIE Doc-B1, un par x-e) sont visibles, l'aperçu de la note de
 * cadrage, « Ajouter à mes modèles », « Choisir la méthode » sur une méthode fournie qui a le type Document (cycle hybride
 * 1.1.0, vue « Registre des documents » : demande 3 de METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), « Relier automatiquement
 * les champs de même nom » (liaison par le nom, par l'écran), génération dans un projet : version 1 et compte rendu qui
 * signale les valeurs absentes. Étape 2 : bilan v2 généré avec les étapes (une étape passée par une décision), les nombres
 * d'éléments et les totaux du budget ; la liste « Étapes du projet » est proposée par l'écran de liaison. Relance 1 (D4) :
 * en équipe, un compte sans « Lire le budget » génère le bilan par l'écran ; la fenêtre de génération lui dit que les totaux
 * ne sont pas repris ; la phrase n'est ni dans le document, ni dans le compte rendu rangé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_1_0 } from '../../src/core/methods/library/hybride-1.1.0';
import { launch, sandbox, sansCodeSurCePoste } from './app';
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

test('modèles de livrables : dix modèles, aperçu, ajout, méthode, génération avec valeurs absentes signalées', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace livrables');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace livrables'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace livrables');
  await api(page, 'methods.importDefinition', { definition: hybride_1_1_0 });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet livrables', methodKey: hybride_1_1_0.key, fields: { objectifs: 'Objectifs du projet livrables' } });

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const lib = page.locator('.documents-library');
  await expect(lib.locator('[data-library]')).toHaveCount(10); // x-e (mandat D-288) : dossier d'exploitation ajouté (essai recalé, note x-e).
  for (const n of ['Note de cadrage', 'Fiche projet', 'Procès-verbal de recette', 'Bilan de projet']) await expect(lib.getByRole('button', { name: `Aperçu de ${n} (modèle générique)` })).toBeVisible();

  await lib.getByRole('button', { name: 'Aperçu de Note de cadrage (modèle générique)' }).click();
  await expect(dialog.locator('.documents-preview')).toContainText('Besoin et objectifs');
  await expect(dialog.locator('.documents-preview')).toContainText('Critères de réussite');
  await dialog.getByRole('button', { name: 'Ajouter à mes modèles' }).click();
  await expect(dialog).toBeHidden();

  const tpl = page.locator('.documents-template[data-template="Note de cadrage (modèle générique)"]');
  await expect(tpl.locator('.documents-header')).toContainText('Bibliothèque générique (generique.note_cadrage v1)');
  await tpl.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Hybride : jalons et itérations (1.1.0)' });
  await tpl.getByRole('button', { name: 'Choisir la méthode', exact: true }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Document · méthode Hybride : jalons et itérations');

  // Liaison par le nom, par l'écran : les emplacements qui portent le nom d'une donnée de la méthode se relient seuls.
  await tpl.getByRole('button', { name: 'Relier automatiquement les champs de même nom' }).click();
  const AUTO: Record<string, string> = { nom: 'project.name', code: 'project.code', chef_projet: 'project.fields.chef_projet', date: 'generation.date', objectifs: 'project.fields.objectifs', perimetre: 'project.fields.perimetre', enveloppe_budgetaire: 'project.fields.enveloppe_budgetaire' };
  for (const [slot, source] of Object.entries(AUTO)) await expect(tpl.getByLabel(`Donnée pour « ${slot} »`, { exact: true })).toHaveValue(source);
  await expect(tpl.getByLabel('Donnée pour « contexte »', { exact: true })).toHaveValue('');
  await expect(tpl.locator('[data-auto-bind]')).not.toContainText('ambigu');
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.getByText('Modifications non enregistrées')).toBeHidden();

  type Detail = { id: string; versions: { id: string; bindings: { slot: string; kind: string; source?: string }[]; slots: { slot: string; kind: string; columns?: string[] }[] }[] };
  const found = (await api<{ id: string; name: string }[]>(page, 'documents.listTemplates', {})).find((x) => x.name.startsWith('Note de cadrage'))!;
  const t = await api<Detail>(page, 'documents.getTemplate', { templateId: found.id });
  const v = t.versions[0]!;
  // Ce que l'écran a enregistré : exactement les sept liaisons attendues (écrites à la main), aucune autre.
  expect(Object.fromEntries(v.bindings.map((b) => [b.slot, b.source]))).toEqual(AUTO);

  // Le reste (emplacements à saisir ou à relier à la main) est relié par l'API, comme les autres parcours documentaires, pour publier.
  const bindings = [
    ...v.bindings,
    ...v.slots
      .filter((x) => !(x.slot in AUTO))
      .map((x) =>
        x.kind === 'list'
          ? { slot: x.slot, kind: 'list', typeKey: 'risque', label: 'Risques', filter: 'all', columns: x.columns!.map((c) => ({ column: c, source: c === 'ref' ? 'ref' : c === 'statut' ? 'state' : c === 'titre' ? 'title' : `fields.${c}`, label: c })) }
          : { slot: x.slot, kind: 'scalar', source: 'doc.fields.nature', label: 'Document — Nature du document' },
      ),
  ];
  await api(page, 'documents.setBindings', { versionId: v.id, bindings });
  await api(page, 'documents.publishTemplateVersion', { versionId: v.id });
  const g = await api<{ version: { version: number }; report: { missing: { slot: string }[] } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Note de cadrage du projet' });
  expect(g.version.version).toBe(1);
  expect(g.report.missing.length).toBeGreaterThan(0);
  // Les valeurs reliées par le nom et présentes ne sont pas signalées absentes ; une valeur sans donnée l'est.
  const absents = g.report.missing.map((m) => m.slot);
  expect(absents).toEqual(expect.arrayContaining(['chef_projet', 'perimetre']));
  expect(absents).not.toContain('nom');
  expect(absents).not.toContain('objectifs');

  await page.getByRole('button', { name: 'Projet livrables' }).first().click();
  // Méthode 1.1.0 : le type Document a son propre onglet « Registre des documents » (sans homonyme, aucune clé) ; le
  // document généré y est un élément.
  await ongletProjet(page, 'Registre des documents', { exact: true });
  await expect(page.getByRole('row', { name: /DOC-1 Note de cadrage du projet/ })).toBeVisible();
  await app.close();
});

test('bilan de projet v2 : étapes, jalon, nombres d’éléments et totaux du budget repris à la génération', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace bilan');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace bilan'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace bilan');
  await api(page, 'methods.importDefinition', { definition: hybride_1_1_0 });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet bilan', methodKey: hybride_1_1_0.key, fields: { objectifs: 'Objectifs du bilan' } });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 120000, montant_engage: 104000, montant_realise: 98500 } });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action en retard', fields: { echeance: '2026-01-15' } });
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: project.id });
  await api(page, 'phases.decide', { projectId: project.id, rev: detail.project.rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Décision du parcours' });

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  const lib = page.locator('.documents-library');
  await lib.getByRole('button', { name: 'Aperçu de Bilan de projet (modèle générique)' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.documents-preview')).toContainText('Étapes et jalons');
  await dialog.getByRole('button', { name: 'Ajouter à mes modèles' }).click();
  await expect(dialog).toBeHidden();
  const tpl = page.locator('.documents-template[data-template="Bilan de projet (modèle générique)"]');
  await expect(tpl.locator('.documents-header')).toContainText('Bibliothèque générique (generique.bilan_projet v2)');
  await tpl.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Hybride : jalons et itérations (1.1.0)' });
  await tpl.getByRole('button', { name: 'Choisir la méthode', exact: true }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Document · méthode Hybride : jalons et itérations');

  // Liaison par le nom : étapes, nombres et totaux se relient seuls ; la liste « Étapes du projet » est proposée par l'écran.
  await tpl.getByRole('button', { name: 'Relier automatiquement les champs de même nom' }).click();
  const AUTO: Record<string, string> = { etape_actuelle: 'phases.current', jalon_a_franchir: 'phases.milestone', en_retard: 'stats.overdue', termines: 'stats.done', ouverts: 'stats.open', totaux_du_budget: 'budget.totals' };
  for (const [slot, source] of Object.entries(AUTO)) await expect(tpl.getByLabel(`Donnée pour « ${slot} »`, { exact: true })).toHaveValue(source);
  await tpl.getByLabel('Éléments listés pour « etapes »', { exact: true }).selectOption({ label: 'Étapes du projet' });
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.getByText('Modifications non enregistrées')).toBeHidden();

  type Detail = { id: string; versions: { id: string; bindings: { slot: string; kind: string; source?: string; typeKey?: string }[]; slots: { slot: string; kind: string; columns?: string[] }[] }[] };
  const found = (await api<{ id: string; name: string }[]>(page, 'documents.listTemplates', {})).find((x) => x.name.startsWith('Bilan de projet'))!;
  const t = await api<Detail>(page, 'documents.getTemplate', { templateId: found.id });
  const v = t.versions[0]!;
  expect(v.bindings.find((b) => b.slot === 'etapes')).toMatchObject({ kind: 'list', typeKey: '@etapes' });
  // Colonnes des étapes et emplacements restants reliés par l'API, pour publier (comme le premier parcours).
  const ETAPES: Record<string, string> = { etape: 'label', statut: 'status', jalon: 'milestone', fin_prevue: 'plannedEnd', validee_le: 'exitedAt' };
  const kept = v.bindings.filter((b) => b.kind === 'scalar');
  const bindings = [
    ...kept,
    ...v.slots
      .filter((x) => !kept.some((b) => b.slot === x.slot))
      .map((x) =>
        x.slot === 'etapes'
          ? { slot: 'etapes', kind: 'list', typeKey: '@etapes', label: 'Étapes du projet', filter: 'all', columns: x.columns!.map((c) => ({ column: c, source: ETAPES[c]!, label: c })) }
          : x.kind === 'list'
            ? { slot: x.slot, kind: 'list', typeKey: 'risque', label: 'Risques', filter: 'all', columns: x.columns!.map((c) => ({ column: c, source: c === 'ref' ? 'ref' : c === 'statut' ? 'state' : 'title', label: c })) }
            : { slot: x.slot, kind: 'scalar', source: 'doc.fields.nature', label: 'Document — Nature du document' },
      ),
  ];
  await api(page, 'documents.setBindings', { versionId: v.id, bindings });
  await api(page, 'documents.publishTemplateVersion', { versionId: v.id });
  const g = await api<{ document: { item: { id: string } }; version: { version: number }; report: { lists: { slot: string; rows: number }[] } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Bilan du projet' });
  expect(g.version.version).toBe(1);
  expect(g.report.lists.find((l) => l.slot === 'etapes')!.rows).toBe(5);
  const text = (await api<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: g.document.item.id })).paragraphs.join('\n');
  expect(text).toContain('Étape actuelle : Conception générale');
  expect(text).toContain('Jalon à franchir : Conception validée');
  expect(text).toContain('Éléments en retard : 1');
  expect(text).toContain('Budget : prévu 120\u00a0000 €, commandé 104\u00a0000 €, payé 98\u00a0500 €');
  expect(text).toMatch(/Cadrage.*Passée.*Lancement décidé/s);

  // Relance 1 (D4) : compte en équipe qui lit le projet, les étapes et chaque élément, mais pas le budget.
  const PHRASE = 'Totaux du budget non repris : votre compte ne lit pas tout le budget du projet.';
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const bea = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bea' });
  const WS = { kind: 'workspace' };
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Sans budget',
    permissions: [
      ...['projects', 'documents', 'templates', 'items', 'milestones'].map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS })),
      ...['documents', 'items'].map((group) => ({ grant: { kind: 'group', group, nature: 'write' }, scope: WS })),
    ],
  });
  await api(page, 'access.assign', { accountId: bea.id, roleId: role.id, scope: WS });
  await api(page, 'access.selectAccount', { accountId: bea.id });
  await expect(page.getByTestId('current-account')).toContainText('Bea');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Projet bilan' }).click();
  await ongletProjet(page, 'Documents', { exact: true });
  await page.getByRole('button', { name: 'Générer un document' }).click();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await gen.getByLabel('Titre du document').fill('Bilan de Bea');
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  // La fenêtre de génération le dit au compte qui génère (message de fin).
  await expect(page.getByText(PHRASE)).toBeVisible();
  type Stored = { item: { id: string; title: string }; versions: { report: unknown }[] };
  const docs = (await api<{ id: string; title: string }[]>(page, 'items.list', { projectId: project.id })).filter((d) => d.title === 'Bilan de Bea');
  const beaDoc = docs.find((d) => d.title === 'Bilan de Bea')!;
  // Ni dans le document, ni dans le compte rendu rangé (relu par elle, puis par le propriétaire).
  const body = (await api<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: beaDoc.id })).paragraphs.join('\n');
  expect(body).not.toMatch(/Budget :|non repris|120\u00a0000/);
  expect(JSON.stringify(await api<Stored>(page, 'documents.get', { documentId: beaDoc.id }))).not.toContain('non repris');
  await api(page, 'access.selectAccount', { accountId: owner.id });
  expect(JSON.stringify(await api<Stored>(page, 'documents.get', { documentId: beaDoc.id }))).not.toContain('non repris');
  const denied = (await api<{ action: string; data: { capability?: string } }[]>(page, 'history.list', { limit: 200 })).filter((e) => e.action === 'access.denied' && /finance|budget/.test(e.data?.capability ?? ''));
  expect(denied).toEqual([]);
  await app.close();
});
