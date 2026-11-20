/**
 * SCHEMAS T2a (UC-16, UC-21) — carte reliée aux tâches et contenus hostiles, sur le produit construit :
 * - une branche désigne une tâche existante ; son libellé de tâche suit le renommage ; tâche supprimée ou inconnue : libellé
 *   neutre ; seul l'identifiant est rangé (ni le fichier ni la recherche ne portent le titre de la tâche) ;
 * - un compte qui lit les schémas mais pas les tâches ne voit aucun titre, et **aucun refus n'est inscrit au Journal** ;
 * - collage et dépôt d'image ou de HTML refusés ; libellés hostiles rendus en texte ; fichier de schéma non valide refusé avec
 *   un message, sans casser l'écran ; aucune requête hors du poste, aucune violation de la politique de contenu.
 */
import { expect, test, type Page } from '@playwright/test';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type ItemLite = { id: string; ref: string; title: string; rev: number };
type Detail = { item: { id: string }; workingPath: string; versions: { id: string; version: number; absolutePath: string }[] };
type Model = { schemaVersion: 1; kind: 'mindmap'; nodes: { id: string; label: string; x: number; y: number; parent?: string; itemId?: string }[]; edges: { from: string; to: string }[] };

async function watch(page: Page): Promise<{ requests: string[]; errors: string[]; violations(): Promise<string[]> }> {
  const requests: string[] = [];
  const errors: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.evaluate(() => {
    const g = globalThis as unknown as { __csp: string[]; document: { addEventListener(t: string, f: (e: { blockedURI: string; violatedDirective: string }) => void): void } };
    g.__csp = [];
    g.document.addEventListener('securitypolicyviolation', (e) => g.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  return { requests, errors, violations: () => page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp) };
}

async function openProject(page: Page, s: Sandbox, name: string): Promise<string> {
  await page.getByLabel('Nom de l’espace').fill('Schémas');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Schemas'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  return (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
}

const linked = (a: string, ghost: string): Model => ({
  schemaVersion: 1,
  kind: 'mindmap',
  nodes: [
    { id: 'n1', label: 'Lancement', x: 0, y: 80 },
    { id: 'n2', label: 'Rédaction', x: 280, y: 0, parent: 'n1', itemId: a },
    { id: 'n3', label: 'Branche libre', x: 280, y: 80, parent: 'n1' },
    { id: 'n4', label: 'Tâche d’ailleurs', x: 280, y: 160, parent: 'n1', itemId: ghost },
  ],
  edges: [],
});

test('carte reliée : le libellé suit la tâche ; tâche supprimée ou inconnue : libellé neutre ; seul l’identifiant est rangé', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const seen = await watch(page);
  const projectId = await openProject(page, s, 'Refonte du site');
  const a = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title: 'Rédiger la note de cadrage' });
  const b = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title: 'Choisir un hébergeur confidentiel' });
  const doc = await api<Detail>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte reliée', content: linked(a.id, 'tache-d-un-autre-projet') });

  await ongletProjet(page, 'Schémas', { exact: true });
  await page.locator(`[data-diagram-row="${doc.item.id}"]`).click();
  const canvas = page.getByTestId('diagram-canvas');
  const task = (id: string) => canvas.locator(`[data-diagram-task="${id}"]`);
  await expect(task('n2')).toHaveText(`${a.ref} Rédiger la note de cadrage`);
  await expect(task('n4')).toHaveText('Tâche non accessible');
  await expect(task('n3')).toHaveCount(0);
  // Le plan dit la même chose, pour qui lit la tâche.
  const plan = page.getByTestId('diagram-plan');
  await expect(plan.locator('[data-plan-node="n2"]')).toContainText(`tâche : ${a.ref} Rédiger la note de cadrage`);
  await expect(plan.locator('[data-plan-node="n4"]')).toContainText('tâche : Tâche non accessible');

  // La tâche est renommée ailleurs : le libellé suit, sans rouvrir le schéma ni l'enregistrer.
  const renamed = await api<ItemLite>(page, 'items.update', { id: a.id, rev: a.rev, title: 'Rédiger la note (version courte)' });
  await expect(task('n2')).toHaveText(`${a.ref} Rédiger la note (version courte)`);
  await expect(page.getByTestId('diagram-editor')).toHaveAttribute('data-dirty', 'false');
  await shot(page, 'schemas-t2-carte-reliee');

  // Relier une branche libre à une tâche, à l'écran ; puis enregistrer.
  await plan.locator('[data-plan-node="n3"]').click();
  await page.getByLabel('Tâche reliée').selectOption({ label: `${b.ref} Choisir un hébergeur confidentiel` });
  await expect(page.getByTestId('diagram-announce')).toHaveText('« Branche libre » relié à une tâche.');
  await expect(task('n3')).toHaveText(`${b.ref} Choisir un hébergeur confidentiel`);
  await page.getByTestId('diagram-save').click();
  await expect(page.getByTestId('diagram-announce')).toHaveText('Version 2 du schéma enregistrée.');

  // Seul l'identifiant est rangé : ni le fichier, ni le plan, ni la recherche ne portent le titre de la tâche.
  const read = await api<{ content: Model; outline: string }>(page, 'documents.readDiagram', { documentId: doc.item.id });
  expect(read.content.nodes.find((n) => n.id === 'n3')!.itemId).toBe(b.id);
  expect(read.outline).not.toContain('hébergeur');
  expect(read.outline).not.toContain(b.id);
  const detail = await api<Detail>(page, 'documents.get', { documentId: doc.item.id });
  const file = readFileSync(detail.versions.at(-1)!.absolutePath, 'utf8');
  expect(file).toContain(b.id);
  expect(file).not.toContain('hébergeur');
  expect(file).not.toContain('Rédiger');
  expect(await api<unknown[]>(page, 'documents.search', { projectId, query: 'hébergeur' })).toEqual([]);

  // La tâche est supprimée : libellé neutre, rien de plus ; délier reste possible.
  await api(page, 'items.delete', { id: a.id, rev: renamed.rev });
  await expect(task('n2')).toHaveText('Tâche non accessible');
  await plan.locator('[data-plan-node="n2"]').click();
  await expect(page.getByLabel('Tâche reliée')).toHaveValue(a.id);
  await expect(page.getByLabel('Tâche reliée').locator('option:checked')).toHaveText('Tâche non accessible');
  await page.getByLabel('Tâche reliée').selectOption({ label: 'Aucune (branche libre)' });
  await expect(page.getByTestId('diagram-announce')).toHaveText('« Rédaction » n’est plus relié à une tâche.');
  await expect(task('n2')).toHaveCount(0);

  const outside = seen.requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(await seen.violations()).toEqual([]);
  expect(seen.errors).toEqual([]);
  await app.close();
});

test('équipe : une branche reliée à une tâche que le compte ne lit pas montre le libellé neutre, et aucun refus n’est inscrit au Journal', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const seen = await watch(page);
  const projectId = await openProject(page, s, 'Refonte du site');
  const a = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title: 'Rédiger la note de cadrage' });
  // Une tâche d'un autre projet, que Lou ne lira pas : son identifiant est rangé dans le schéma (fichier venu d'ailleurs).
  const other = await api<{ id: string }>(page, 'projects.create', { name: 'Projet réservé', methodKey: 'builtin.simple', fields: {} });
  const secret = await api<ItemLite>(page, 'items.create', { projectId: other.id, typeKey: 'action', title: 'Négocier le contrat secret' });
  const doc = await api<Detail>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte reliée', content: linked(a.id, secret.id) });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const fromSeq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  // Lou n'a de droit que sur « Refonte du site » : la tâche de « Projet réservé » lui est illisible (aucun appel n'est fait pour le vérifier :
  // un appel refusé serait inscrit au Journal, et l'essai compte justement ces inscriptions).
  await expect(page.locator('.sidebar-sub').getByRole('button', { name: 'Projet réservé' })).toHaveCount(0);
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Refonte du site' }).click();
  await ongletProjet(page, 'Schémas', { exact: true });
  // Lecture seule : pas de création pour ce compte.
  await expect(page.getByTestId('diagrams-tab')).toBeVisible();
  await expect(page.locator(`[data-diagram-row="${doc.item.id}"]`)).toBeVisible();
  await expect(page.getByTestId('diagram-new')).toHaveCount(0);
  await page.locator(`[data-diagram-row="${doc.item.id}"]`).click();
  const canvas = page.getByTestId('diagram-canvas');
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(4);
  // La tâche de son projet : son titre ; celle qu'il ne lit pas : le libellé neutre, rien de plus.
  await expect(canvas.locator('[data-diagram-task="n2"]')).toHaveText(`${a.ref} Rédiger la note de cadrage`);
  await expect(canvas.locator('[data-diagram-task="n4"]')).toHaveText('Tâche non accessible');
  await expect(page.getByTestId('diagram-editor')).not.toContainText('contrat secret');
  await expect(page.getByTestId('diagram-version')).toContainText('lecture seule');
  await expect(page.getByTestId('diagram-save')).toHaveCount(0);
  await expect(page.getByTestId('diagram-add')).toHaveCount(0);
  await page.getByTestId('diagram-plan').locator('[data-plan-node="n4"]').click();
  await expect(page.getByLabel('Tâche reliée')).toBeDisabled();
  await expect(page.getByLabel('Libellé', { exact: true })).toHaveAttribute('readonly', '');
  // Au clavier non plus, rien ne change en lecture seule.
  await page.getByTestId('diagram-plan').focus();
  await page.keyboard.press('Alt+KeyN');
  await page.keyboard.press('Delete');
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(4);
  await shot(page, 'schemas-t2-carte-lecture-seule');
  await page.getByTestId('diagram-close').click();

  // Retour au compte administrateur : aucun refus inscrit pendant le passage de Lou.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  const since = (await api<{ seq: number; action: string }[]>(page, 'history.list', { limit: 200 })).filter((e) => e.seq > fromSeq);
  expect(since.length).toBeGreaterThan(0);
  expect(since.filter((e) => /denied|refus/i.test(e.action))).toEqual([]);

  const outside = seen.requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(await seen.violations()).toEqual([]);
  await app.close();
});

test('contenus hostiles : collage et dépôt d’image ou de HTML refusés, libellés rendus en texte, fichier non valide refusé sans casser l’écran', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const seen = await watch(page);
  const projectId = await openProject(page, s, 'Refonte du site');
  const hostile = ['<img src=x onerror="globalThis.__pwned=1">', '<script>globalThis.__pwned=2</script>', '"><svg onload="globalThis.__pwned=3">', 'javascript:globalThis.__pwned=4'];
  const model = { schemaVersion: 1, kind: 'mindmap', nodes: hostile.map((label, k) => ({ id: `h${k}`, label, x: 0, y: k * 80, ...(k > 0 ? { parent: 'h0' } : {}) })), edges: [{ from: 'h1', to: 'h2', label: '<b onmouseover="globalThis.__pwned=5">x</b>' }] };
  const doc = await api<Detail>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: '<img src=x onerror="globalThis.__pwned=6">', content: model });

  await ongletProjet(page, 'Schémas', { exact: true });
  await page.locator(`[data-diagram-row="${doc.item.id}"]`).click();
  const editor = page.getByTestId('diagram-editor');
  const canvas = page.getByTestId('diagram-canvas');
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(4);
  // Chaque libellé est là tel quel, en texte ; aucune image, aucun script, aucun lien n'a été créé depuis un libellé.
  for (let k = 0; k < hostile.length; k++) await expect(canvas.locator(`[data-diagram-node="h${k}"] .diagram-node__label`)).toHaveText(hostile[k]!);
  await expect(editor.locator('img, script, iframe, object, embed, foreignObject')).toHaveCount(0);
  await expect(editor.locator('a')).toHaveCount(1); // la mention de la bibliothèque seulement
  expect(await page.evaluate(() => (globalThis as unknown as { __pwned?: number }).__pwned)).toBeUndefined();

  // Collage d'une image : refusé, le libellé ne change pas.
  await page.getByTestId('diagram-plan').locator('[data-plan-node="h0"]').click();
  const label = page.getByLabel('Libellé', { exact: true });
  await label.focus();
  const paste = (kind: 'image' | 'html') =>
    page.evaluate(
      `(() => {
        const dt = new DataTransfer();
        if (${JSON.stringify(kind)} === 'image') dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'capture.png', { type: 'image/png' }));
        else {
          dt.setData('text/html', '<img src=x onerror="globalThis.__pwned=7"><b>Texte collé</b>');
          dt.setData('text/plain', 'Texte collé');
        }
        const event = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
        document.activeElement.dispatchEvent(event);
        return event.defaultPrevented;
      })()`,
    );
  expect(await paste('image')).toBe(true);
  await expect(page.getByTestId('diagram-announce')).toContainText('Collage refusé');
  await expect(label).toHaveValue(hostile[0]!);
  // Collage d'un contenu mis en forme : le HTML est refusé, seul son texte simple est gardé.
  await label.fill('');
  expect(await paste('html')).toBe(true);
  await expect(page.getByTestId('diagram-announce')).toHaveText('Mise en forme retirée : seul le texte a été collé.');
  await expect(label).toHaveValue('Texte collé');
  await page.keyboard.press('Enter');
  await expect(canvas.locator('[data-diagram-node="h0"] .diagram-node__label')).toHaveText('Texte collé');

  // Dépôt d'un fichier image sur le dessin : refusé, rien ne change.
  const dropped = await page.evaluate(
    `(() => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'capture.png', { type: 'image/png' }));
      const target = document.querySelector('[data-testid="diagram-canvas"]');
      const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true });
      target.dispatchEvent(over);
      const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
      target.dispatchEvent(drop);
      return [over.defaultPrevented, drop.defaultPrevented];
    })()`,
  );
  expect(dropped).toEqual([true, true]);
  await expect(page.getByTestId('diagram-announce')).toContainText('Dépôt refusé');
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(4);
  await expect(editor.locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => (globalThis as unknown as { __pwned?: number }).__pwned)).toBeUndefined();

  // Dernière version non valide (copie de travail modifiée hors de l'application, relevée comme version) : la dernière version
  // valide est ouverte et la personne le lit ; rien du fichier hostile n'est rendu (relance 1).
  await page.getByTestId('diagram-save').click();
  await expect(page.getByTestId('diagram-announce')).toHaveText('Version 2 du schéma enregistrée.');
  await page.getByTestId('diagram-close').click();
  const detail = await api<Detail>(page, 'documents.get', { documentId: doc.item.id });
  writeFileSync(detail.workingPath, JSON.stringify({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, html: '<img src=x onerror="globalThis.__pwned=8">' }], edges: [] }));
  await api(page, 'documents.syncExternal', { documentId: doc.item.id });
  await page.locator(`[data-diagram-row="${doc.item.id}"]`).click();
  // Relance 2 : rien n'est « modifié » à l'ouverture ; lecture seule jusqu'au geste explicite « Repartir de cette version ».
  await expect(page.getByTestId('diagram-open-notice')).toHaveText('La version 3 n’est pas un schéma valide : la version 2, la dernière valide, est ouverte en lecture seule. « Repartir de cette version » permet de l’enregistrer comme version 4 ; rien n’a été modifié.');
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(4);
  await expect(page.getByTestId('diagram-version')).toContainText('version 2 (la dernière est la 3)');
  await expect(page.getByTestId('diagram-version')).toContainText('lecture seule');
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  await expect(page.getByTestId('diagram-save')).toHaveCount(0);
  await expect(page.getByTestId('diagram-export-svg')).toHaveCount(0);
  await shot(page, 'schemas-t2-fichier-refuse');
  await page.getByTestId('diagram-restart').click();
  await expect(editor).toHaveAttribute('data-dirty', 'true');
  await expect(page.getByTestId('diagram-announce')).toHaveText('Vous repartez de la version 2 : Enregistrer fera la version 4.');
  await page.getByTestId('diagram-save').click();
  await expect(page.getByTestId('diagram-announce')).toHaveText('Version 4 du schéma enregistrée.');
  const restored = await api<{ version: number; content: Model }>(page, 'documents.readDiagram', { documentId: doc.item.id });
  expect(restored.version).toBe(4);
  expect(restored.content.nodes.map((n) => n.id)).toEqual(['h0', 'h1', 'h2', 'h3']);
  await page.getByTestId('diagram-close').click();

  // Refus d'une autre nature (fichier de la version altéré sur le disque) : jamais contourné ; le message du service est dit,
  // sans la phrase réservée aux contenus non valides.
  const altered = await api<Detail>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte altérée', content: model });
  chmodSync(altered.versions[0]!.absolutePath, 0o644);
  writeFileSync(altered.versions[0]!.absolutePath, JSON.stringify({ ...model, nodes: model.nodes.slice(0, 1), edges: [] }));
  await ongletProjet(page, 'Documents', { exact: true });
  await ongletProjet(page, 'Schémas', { exact: true });
  await page.locator(`[data-diagram-row="${altered.item.id}"]`).click();
  const refused = page.getByTestId('diagram-editor-error');
  await expect(refused).toContainText('Ce schéma ne peut pas être ouvert');
  await expect(refused).toContainText('a été altéré sur le disque');
  await expect(refused).not.toContainText('schéma valide');
  await expect(page.getByTestId('diagram-canvas')).toHaveCount(0);
  await refused.getByRole('button', { name: 'Retour aux schémas' }).click();
  await expect(page.getByTestId('diagrams-tab')).toBeVisible();
  expect(await page.evaluate(() => (globalThis as unknown as { __pwned?: number }).__pwned)).toBeUndefined();

  const outside = seen.requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(await seen.violations()).toEqual([]);
  await app.close();
});

test('format plus récent : la version écrite par une application plus récente n’est jamais masquée (lecture seule, rien n’est enregistré)', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const seen = await watch(page);
  const projectId = await openProject(page, s, 'Refonte du site');
  const model = { schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'n1', label: 'Lancement', x: 0, y: 0 }, { id: 'n2', label: 'Budget', x: 260, y: 0, parent: 'n1' }], edges: [] };
  const doc = await api<Detail>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte partagée', content: model });
  // Un poste à l'application plus récente a écrit la version 2 au format 2 (avec un champ que ce poste ne connaît pas).
  const future = { schemaVersion: 2, kind: 'mindmap', theme: 'sombre', nodes: [...model.nodes, { id: 'n3', label: 'Travail de l’autre poste', x: 260, y: 100, parent: 'n1', icon: 'étoile' }], edges: [] };
  writeFileSync(doc.workingPath, JSON.stringify(future));
  await api(page, 'documents.syncExternal', { documentId: doc.item.id });
  const versionsOf = async () => (await api<Detail>(page, 'documents.get', { documentId: doc.item.id })).versions.map((v) => v.version);
  expect(await versionsOf()).toEqual([1, 2]);

  await ongletProjet(page, 'Schémas', { exact: true });
  await page.locator(`[data-diagram-row="${doc.item.id}"]`).click();
  const editor = page.getByTestId('diagram-editor');
  const notice = page.getByTestId('diagram-open-notice');
  await expect(notice).toContainText('Ce schéma a été écrit par une version plus récente de l’application (la version 2)');
  await expect(notice).toContainText('La version 1, la dernière qu’il sait lire, est ouverte en lecture seule ; rien ne sera enregistré ici.');
  await expect(notice).not.toContainText('pas un schéma valide');
  await expect(page.getByTestId('diagram-canvas').locator('[data-diagram-node]')).toHaveCount(2);
  await expect(page.getByTestId('diagram-version')).toContainText('version 1 (la dernière est la 2)');
  await expect(page.getByTestId('diagram-version')).toContainText('lecture seule');
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  await expect(page.getByTestId('diagram-save')).toHaveCount(0);
  await expect(page.getByTestId('diagram-restart')).toHaveCount(0);
  await expect(page.getByTestId('diagram-export-png')).toHaveCount(0);
  await shot(page, 'schemas-r2-format-recent');

  // Au clavier : ni ajout, ni enregistrement.
  await page.getByTestId('diagram-plan').focus();
  await page.keyboard.press('Alt+N');
  await page.keyboard.press('Control+S');
  await expect(page.getByTestId('diagram-canvas').locator('[data-diagram-node]')).toHaveCount(2);
  await expect(editor).toHaveAttribute('data-dirty', 'false');

  // Quitter ne propose rien : rien n'est à enregistrer.
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await ongletProjet(page, 'Schémas', { exact: true });
  await page.locator(`[data-diagram-row="${doc.item.id}"]`).click();
  await expect(notice).toBeVisible();
  await page.getByTestId('diagram-close').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('diagrams-tab')).toBeVisible();

  // Rien n'a été enregistré : la version 2 de l'autre poste reste la dernière, intacte.
  expect(await versionsOf()).toEqual([1, 2]);
  const latest = await api<Detail>(page, 'documents.get', { documentId: doc.item.id });
  expect(JSON.parse(readFileSync(latest.versions[1]!.absolutePath, 'utf8'))).toEqual(future);

  const outside = seen.requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(await seen.violations()).toEqual([]);
  await app.close();
});
