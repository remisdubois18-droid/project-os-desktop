/**
 * MANDAT D-288, tranche l3-2 — recette finale, étape 1 (L3.5-d), rejouée dans l'application assemblée (Electron réel, Linux) sur
 * l'exemple neutre « Intervention réseau » (L3.5-e, `tests/fixtures/methods/`) : importer le pack d'exemple, créer DEUX projets en 1.0.0
 * (un petit projet, un projet critique), préparer la 1.1.0 qui rend le procès-verbal de réception obligatoire, l'ESSAYER avant de la
 * publier (petit contre critique : étapes, documents exigés, rôle qui décide, indicateurs calculables — L3.5-a, b, c), la publier, puis
 * migrer UN SEUL projet : l'autre reste en 1.0.0, intact, et n'exige pas le procès-verbal.
 *
 * Pannes : un pack abîmé est refusé sans rien importer ; un projet modifié ailleurs pendant que sa migration est examinée à l'écran
 * ferme l'examen sans rien migrer, et une migration sur la révision dépassée est refusée par le noyau ; le projet ne change pas.
 * Accès limité : un compte qui ne lit que le projet resté en 1.0.0 ne voit pas l'autre, ne l'obtient pas et ne peut pas migrer.
 *
 * Les étapes se suivent (mode série) : une étape rouge arrête les suivantes. Sélecteurs par rôle et nom accessible ; l'API ne sert
 * qu'à lire (instantanés) et aux cas de panne ou de droits qu'aucun geste d'écran ne produit.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { INTERVENTION_RESEAU_KEY } from '../fixtures/methods/intervention-reseau';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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
/** Appel qui doit échouer : rend le code et le message (jamais d'exception). */
async function refus(page: Page, method: string, params?: unknown): Promise<{ ok: boolean; code?: string; message?: string }> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      return r.ok ? { ok: true } : { ok: false, code: r.error.code, message: r.error.message };
    },
    { method, params },
  );
}

async function installerEspion(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as unknown as { __appels: string[] };
    g.__appels = [];
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel);
    if (!original) throw new Error('canal du pont introuvable');
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: { method?: string }) => {
      g.__appels.push(String(payload?.method));
      return original(event, payload);
    });
  }, IPC_INVOKE_CHANNEL);
}
const viderEspion = (app: ElectronApplication) => app.evaluate(() => void ((globalThis as unknown as { __appels: string[] }).__appels = []));
const appels = (app: ElectronApplication): Promise<string[]> => app.evaluate(() => (globalThis as unknown as { __appels: string[] }).__appels.slice());

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const NOM = 'Intervention réseau';

async function ouvrirMethodes(page: Page) {
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}
async function ouvrirProjets(page: Page) {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
}
async function ouvrirProjet(page: Page, nom: string) {
  await ouvrirProjets(page);
  await page.getByText(nom, { exact: true }).first().click();
}
async function projetNomme(page: Page, nom: string): Promise<Json> {
  const p = (await api<Json[]>(page, 'projects.list')).find((x) => x.name === nom);
  if (!p) throw new Error(`projet introuvable : ${nom}`);
  return p;
}
/** « Nouveau projet » sur l'exemple, version et criticité choisies à l'écran. */
async function creerProjet(page: Page, nom: string, criticite: string) {
  await ouvrirProjets(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: new RegExp(NOM) }).check();
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Nom du projet').fill(nom);
  await dialog.getByRole('combobox', { name: 'Criticité' }).selectOption({ label: criticite });
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText(`${NOM} · v1.0.0`)).toBeVisible();
}
/** Ce que l'on garde d'un projet : version, réponses, éléments, décisions, Journal, attendus. */
async function instantane(page: Page, id: string): Promise<Json> {
  const vue = await api<Json>(page, 'phases.overview', { projectId: id });
  const projet = (await api<Json>(page, 'projects.get', { id })).project as Json;
  const items = (await api<Json[]>(page, 'items.list', { projectId: id })).map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state }));
  const evenements = (await api<Json[]>(page, 'history.list', { projectId: id, limit: 500 })).map((e) => ({ seq: e.seq, entityKind: e.entityKind, entityId: e.entityId, action: e.action }));
  return { version: projet.methodVersion, rev: projet.rev, fields: projet.fields, courant: vue.current, items, decisions: vue.decisions, evenements, attendus: vue.expected };
}
const pvExige = (inst: Json): boolean => (inst.attendus.documents as Json[]).find((d) => d.label === 'Procès-verbal de réception')!.required;

const etat: { app?: ElectronApplication; dir?: string; empreinte10?: string; avantB?: Json; erreurs: string[] } = { erreurs: [] };
let page: Page;

test.describe.configure({ mode: 'serial' });

test.describe('Mandat D-288, l3-2 — deux projets en 1.0.0, un seul migré vers la 1.1.0 qui rend le procès-verbal obligatoire', () => {
  test.beforeAll(async () => {
    const s = sandbox();
    etat.dir = s.root;
    const l = await launch(s);
    etat.app = l.app;
    page = l.page;
    page.on('pageerror', (e) => etat.erreurs.push(e.message));
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByLabel('Nom de l’espace').fill('Recette l3-2');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Recette'));
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette l3-2');
    // Le pack d'exemple tel qu'il est versé au dépôt, et une copie abîmée (coupée en plein milieu).
    const texte = readFileSync(join(__dirname, '..', 'fixtures', 'methods', 'intervention-reseau-1.0.0.json'), 'utf8');
    writeFileSync(join(s.root, 'intervention-reseau-1.0.0.json'), texte);
    writeFileSync(join(s.root, 'pack-abime.json'), texte.slice(0, Math.floor(texte.length / 2)));
  });
  test.afterAll(async () => {
    expect(etat.erreurs).toEqual([]);
    await etat.app?.close();
  });

  const importer = async (fichier: string) => {
    await ouvrirMethodes(page);
    await page.locator('[data-gallery-paths]').getByRole('button', { name: /Importer un fichier/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Importer un pack de méthode' });
    await dialog.getByLabel('Fichier du pack').fill(join(etat.dir!, fichier));
    await dialog.getByRole('button', { name: 'Lire le pack' }).click();
    return dialog;
  };

  test('panne — un pack abîmé est refusé avec un message ; rien n’est importé', async () => {
    const avant = await api<Json[]>(page, 'methods.list', { includeDrafts: true });
    const dialog = await importer('pack-abime.json');
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Importer', exact: true })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toBeHidden();
    expect(await api<Json[]>(page, 'methods.list', { includeDrafts: true })).toEqual(avant);
  });

  test('L3.5-e — importer l’exemple neutre : la version 1.0.0 est publiée dans l’espace', async () => {
    const dialog = await importer('intervention-reseau-1.0.0.json');
    await expect(dialog).toContainText(NOM);
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog).toBeHidden();
    const v10 = await api<Json>(page, 'methods.get', { key: INTERVENTION_RESEAU_KEY, version: '1.0.0' });
    expect(v10.status).toBe('published');
    etat.empreinte10 = v10.checksum as string;
  });

  test('deux projets créés en 1.0.0 : un petit projet et un projet critique', async () => {
    await creerProjet(page, 'Intervention A', 'Petit projet');
    await creerProjet(page, 'Intervention B', 'Projet critique');
    for (const nom of ['Intervention A', 'Intervention B']) expect((await projetNomme(page, nom)).methodVersion).toBe('1.0.0');
    // En 1.0.0, le procès-verbal de réception n'est exigé ni de l'un ni de l'autre.
    expect(pvExige(await instantane(page, (await projetNomme(page, 'Intervention A')).id))).toBe(false);
    expect(pvExige(await instantane(page, (await projetNomme(page, 'Intervention B')).id))).toBe(false);
  });

  test('V2 en brouillon : au Studio, le procès-verbal de réception devient obligatoire ; la 1.0.0 ne bouge pas', async () => {
    await ouvrirMethodes(page);
    await page.getByRole('button', { name: `Nouvelle version de « ${NOM} » v1.0.0` }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Version')).toHaveValue('1.1.0');
    await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
    await expect(page.getByRole('heading', { name: /Intervention réseau v1\.1\.0/ })).toBeVisible();
    await page.getByRole('tab', { name: 'Étapes', exact: true }).click();
    await frise(page).getByRole('button', { name: /^2\. Intervention/ }).click();
    const etape = page.getByRole('region', { name: 'Étape Intervention' });
    const obligation = etape.getByLabel('Obligation du document « Procès-verbal de réception »');
    await expect(obligation).toHaveValue('optional');
    await obligation.selectOption('required');
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
    const v11 = (await api<Json>(page, 'methods.get', { key: INTERVENTION_RESEAU_KEY, version: '1.1.0' })).definition as Json;
    expect(v11.deliverables.find((d: Json) => d.id === 'doc_pv').obligation).toBe('required');
    expect((await api<Json>(page, 'methods.get', { key: INTERVENTION_RESEAU_KEY, version: '1.0.0' })).checksum).toBe(etat.empreinte10);
  });

  test('L3.5-a, b, c — essayer la 1.1.0 avant de la publier : petit contre critique, rôle qui décide, indicateurs ; rien n’est écrit', async () => {
    const projetsAvant = await api<Json[]>(page, 'projects.list');
    await installerEspion(etat.app!);
    await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
    const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await expect(essai.getByRole('tab', { name: 'Scénarios', exact: true })).toHaveAttribute('aria-selected', 'true');
    await essai.getByRole('button', { name: 'Ajouter un scénario' }).click();
    const un = essai.getByRole('region', { name: 'Scénario 1' });
    const deux = essai.getByRole('region', { name: 'Scénario 2' });
    await un.getByLabel('Criticité', { exact: true }).selectOption({ label: 'Petit projet' });
    await deux.getByLabel('Criticité', { exact: true }).selectOption({ label: 'Projet critique' });

    // Étapes et documents exigés, pour chacun.
    for (const col of [un, deux]) {
      await expect(col.locator('[data-step]')).toHaveCount(3);
      await expect(col.locator('[data-step="intervention"]')).toContainText('Procès-verbal de réception obligatoire');
      await expect(col.locator('[data-step="intervention"]')).toContainText('Fournir le document « Procès-verbal de réception ».');
    }
    // Rôle qui décide, sous chaque point.
    await expect(un.locator('[data-step="preparation"]')).toContainText('Préparation validée obligatoire Rôle qui décide : Responsable technique');
    await expect(un.locator('[data-step="intervention"]')).toContainText('Rôle qui décide : Commanditaire');
    await expect(un.locator('[data-step="closure"]')).toContainText('Rôle qui décide : non précisé par la méthode');
    await expect(un.locator('[data-step="intervention"]')).not.toContainText('Revue des risques');
    await expect(deux.locator('[data-step="intervention"]')).toContainText('Revue des risques');
    // Écarts, en phrases.
    const ecarts = essai.getByRole('region', { name: 'Différences entre les scénarios' });
    await expect(ecarts).toContainText('Point « Revue des risques » : obligatoire seulement dans Scénario 2 (absent dans Scénario 1). Rôle qui décide : Commanditaire.');
    await expect(ecarts).toContainText('Document « Plan de retour arrière » : obligatoire seulement dans Scénario 2 (facultatif dans Scénario 1). Règle de la méthode : « Projet critique ».');
    await expect(ecarts).toContainText('Réunion « Réunion de décision d’intervention » : obligatoire seulement dans Scénario 2 (facultatif dans Scénario 1).');
    await expect(ecarts).not.toContainText('Procès-verbal');
    // Indicateurs calculables.
    const indicateurs = essai.getByRole('region', { name: 'Indicateurs de ce projet' });
    await expect(indicateurs).toContainText('Avancement : calculable');
    await expect(indicateurs).toContainText('Prochain jalon : calculable');
    await expect(indicateurs).toContainText('Risques : non applicable — Sans objet : la méthode n’a pas de registre des risques.');
    await expect(indicateurs).toContainText('Budget : non applicable — La méthode du projet ne configure pas de budget.');
    await expect(indicateurs).toContainText('En retard : calculable');
    expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);

    await essai.locator('button.btn', { hasText: /^Fermer$/ }).click();
    await expect(essai).toBeHidden();
    // Lectures de fond de l'application (dont `checklist.counts`, compteur de la barre latérale) : seule une écriture compterait.
    const lecture = (m: string) => /\.(get|list|status|myPermissions|validate|overview|counts)$/.test(m);
    expect((await appels(etat.app!)).filter((m) => !lecture(m))).toEqual([]);
    expect(await api(page, 'projects.list')).toEqual(projetsAvant);
    await viderEspion(etat.app!);
  });

  test('publier la 1.1.0 : la 1.0.0 garde son empreinte', async () => {
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog', { name: `Publier « ${NOM} » version 1.1.0` });
    await expect(publication.getByRole('region', { name: 'Ce qui change' })).toContainText('Par rapport à la version 1.0.0');
    await publication.getByRole('button', { name: /^Publier définitivement la version 1\.1\.0/ }).click();
    await expect(publication).toBeHidden();
    expect((await api<Json>(page, 'methods.get', { key: INTERVENTION_RESEAU_KEY, version: '1.1.0' })).status).toBe('published');
    expect((await api<Json>(page, 'methods.get', { key: INTERVENTION_RESEAU_KEY, version: '1.0.0' })).checksum).toBe(etat.empreinte10);
  });

  test('L3.5-d — migrer le seul projet A : il passe en 1.1.0 et exige le procès-verbal ; B ne bouge pas', async () => {
    const a = await projetNomme(page, 'Intervention A');
    const b = await projetNomme(page, 'Intervention B');
    const avantA = await instantane(page, a.id);
    etat.avantB = await instantane(page, b.id);
    await ouvrirProjet(page, 'Intervention A');
    await ongletProjet(page, 'Fiche projet');
    await page.getByRole('button', { name: 'Examiner la migration vers 1.1.0' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Ce qui change pour ce projet');
    await expect(dialog).toContainText('Procès-verbal de réception');
    expect(await instantane(page, a.id)).toEqual(avantA); // examiner n'écrit rien
    await dialog.getByRole('button', { name: 'Migrer vers la version 1.1.0' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(`${NOM} · v1.1.0`)).toBeVisible();

    const apresA = await instantane(page, a.id);
    expect(apresA.version).toBe('1.1.0');
    expect(apresA.fields).toEqual(avantA.fields);
    expect(apresA.items).toEqual(avantA.items);
    expect(apresA.courant).toBe(avantA.courant);
    for (const e of avantA.evenements) expect(apresA.evenements).toContainEqual(e);
    expect(pvExige(apresA)).toBe(true);
    // B : identique en tout (version, réponses, éléments, décisions, Journal, attendus) ; le procès-verbal n'y est pas exigé.
    const apresB = await instantane(page, b.id);
    expect(apresB).toEqual(etat.avantB);
    expect(apresB.version).toBe('1.0.0');
    expect(pvExige(apresB)).toBe(false);
  });

  test('B le dit à l’écran ; la galerie compte un projet par version', async () => {
    await ouvrirProjet(page, 'Intervention B');
    await ongletProjet(page, 'Fiche projet');
    await expect(page.getByText(`Ce projet suit la version 1.0.0 de « ${NOM} ». La version 1.1.0 existe : rien ne change pour ce projet tant que vous ne changez pas de version.`)).toBeVisible();
    await ouvrirMethodes(page);
    const v10 = page.locator(`tr[data-method="${INTERVENTION_RESEAU_KEY}@1.0.0"]`);
    const v11 = page.locator(`tr[data-method="${INTERVENTION_RESEAU_KEY}@1.1.0"]`);
    await expect(v10.locator('td').nth(4)).toHaveText('1');
    await expect(v11.locator('td').nth(4)).toHaveText('1');
  });

  test('panne — version concurrente : B est modifié ailleurs pendant que sa migration est examinée à l’écran ; rien n’est migré, B reste en 1.0.0', async () => {
    const lu = await projetNomme(page, 'Intervention B');
    // Le geste du chef de projet : ouvrir l'examen de la migration de B à l'écran.
    await ouvrirProjet(page, 'Intervention B');
    await ongletProjet(page, 'Fiche projet');
    await page.getByRole('button', { name: 'Examiner la migration vers 1.1.0' }).click();
    const dialog = page.getByRole('dialog', { name: 'Migration vers la version 1.1.0' });
    await expect(dialog).toContainText('Ce qui change pour ce projet');
    await expect(dialog.getByRole('button', { name: 'Migrer vers la version 1.1.0' })).toBeEnabled();
    // Pendant ce temps, B est modifié hors de cette fenêtre (simulé par l'API) : sa révision avance.
    await api(page, 'projects.update', { id: lu.id, rev: lu.rev, description: 'Créneau d’intervention déplacé.' });
    const apresModif = await instantane(page, lu.id);
    expect(apresModif.rev).toBeGreaterThan(lu.rev);
    // Relecture R3, constat : l'écran ne laisse pas confirmer sur la révision dépassée. La fiche est remontée à chaque révision
    // (`ProjectPage.tsx`, clé `id:rev`) : la fenêtre d'examen se ferme, la fiche montre la nouvelle révision, rien n'est migré.
    await expect(dialog).toBeHidden();
    await expect(page.getByText(`révision ${apresModif.rev}`)).toBeVisible();
    await expect(page.getByLabel('Description')).toHaveValue('Créneau d’intervention déplacé.');
    await expect(page.getByText(`${NOM} · v1.0.0`)).toBeVisible();
    expect(await instantane(page, lu.id)).toEqual(apresModif);
    // Le refus du noyau sur la révision lue avant la modification (ce que ferait un clic parti juste avant la notification) :
    // aucun geste d'écran ne le produit de façon reproductible, il est donc joué par l'API.
    const r = await refus(page, 'projects.migrate', { id: lu.id, rev: lu.rev, toVersion: '1.1.0' });
    expect(r.ok).toBe(false);
    expect(r.code).toBe('CONFLICT');
    expect(r.message).toContain('modifié entre-temps');
    const apres = await instantane(page, lu.id);
    expect(apres).toEqual(apresModif);
    expect(apres.version).toBe('1.0.0');
    expect(pvExige(apres)).toBe(false);
  });

  test('accès limité — un compte qui ne lit que B ne voit pas A, ne l’obtient pas et ne peut pas migrer B', async () => {
    const a = await projetNomme(page, 'Intervention A');
    const b = await projetNomme(page, 'Intervention B');
    await api(page, 'access.enableTeam', { confirm: true });
    await sansCodeSurCePoste(page);
    const lecteur = await api<Json>(page, 'access.createAccount', { name: 'Lecteur B' });
    const role = await api<Json>(page, 'access.createRole', {
      name: 'Lecture d’un projet',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } },
      ],
    });
    await api(page, 'access.assign', { accountId: lecteur.id, roleId: role.id, scope: { kind: 'project', projectId: b.id } });
    await api(page, 'access.selectAccount', { accountId: lecteur.id });

    expect((await api<Json[]>(page, 'projects.list')).map((p) => p.name)).toEqual(['Intervention B']);
    const lireA = await refus(page, 'projects.get', { id: a.id });
    expect(lireA.ok).toBe(false);
    expect(lireA.message ?? '').not.toContain('Intervention A');
    const migrerB = await refus(page, 'projects.migrate', { id: b.id, rev: b.rev, toVersion: '1.1.0' });
    expect(migrerB.ok).toBe(false);
    expect(migrerB.code).toBe('FORBIDDEN');
    expect((await api<Json>(page, 'projects.get', { id: b.id })).project.methodVersion).toBe('1.0.0');
    await ouvrirProjets(page);
    await expect(page.getByText('Intervention B', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Intervention A', { exact: true })).toHaveCount(0);
  });
});
