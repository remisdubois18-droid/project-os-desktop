/**
 * Mandat D-288, tranche j4b (S04-c ; D-297, D-298, D-301 ; UC-20, UC-27) : visa par délégation accepté par le jalon, sur l'application
 * assemblée, poste seul. Méthode publiée par l'API (comme s05, s24a et j4a) : point « Arbitrage budgétaire » réservé au « Responsable du
 * budget », délégataire prévu « Suppléant » ; « Délibération budgétaire » à visa du « Responsable du budget », contrôlée à ce point.
 * Dates relatives au jour de l'essai (aucune horloge injectable dans Electron) : le circuit est ouvert aujourd'hui.
 *
 * Geste de Claire : l'absence de Marie a d'abord été déclarée à de mauvaises dates (à venir). Elle ouvre le circuit (Luc Petit, Paul
 * Durand) et inscrit leurs visas reçus — pannes : date du visa dans le futur, puis avant l'ouverture du circuit, dites dans le
 * formulaire resté ouvert. Le jalon refuse : visa de Luc hors de l'absence, Paul délégataire non prévu. Relance au milieu. Claire
 * corrige l'absence (« Rôles du projet »), puis change le visa reçu de Luc (nouvelle source) : le jalon accepte, « visé par Luc Petit
 * pour Marie Martin, absence du … au … » ; l'encart dit le rôle de Luc au moment du visa. « Suppléant » passe ensuite à Paul : l'encart
 * dit toujours ce que Luc tenait, et le document reste fourni (variante A+).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { rubrique } from './helpers/espaces';

type Json = Record<string, any>;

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

/** Jour local décalé, au format AAAA-MM-JJ. */
const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** « du 10/12 au 20/12 » ; années différentes : dates entières. */
const period = (from: string, to: string) => (from.slice(0, 4) === to.slice(0, 4) ? `du ${fr(from).slice(0, 5)} au ${fr(to).slice(0, 5)}` : `du ${fr(from)} au ${fr(to)}`);
/** Jour du visa dit près d'une absence : l'année s'écrit si ce n'est pas celle de l'absence (fin décembre). */
const near = (iso: string, other: string) => (iso.slice(0, 4) === other.slice(0, 4) ? fr(iso).slice(0, 5) : fr(iso));
const esc = (t: string) => t.replace(/[()[\]?.*+^$|\\]/g, '\\$&');

const roles = (page: Page) => page.locator('[data-phases="roles"]');
const ligneRole = (page: Page, cle: string) => roles(page).locator(`tr[data-role="${cle}"]`);
const document = (page: Page) => page.locator('[data-expected-documents] [data-evidence-level="visa"]');

async function ouvrirProjet(page: Page) {
  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Square des Tilleuls' }).click();
  await ongletProjet(page, 'Étapes et jalons');
}
async function ouvrirFiche(page: Page) {
  await document(page).getByRole('button', { name: /DEL-1 Délibération budgétaire/ }).click();
  const fiche = page.getByRole('dialog');
  return { fiche, visas: fiche.getByTestId('visa-panel') };
}

test('visa par délégation : pannes dites, relance, absence corrigée, visa changé, jalon accepté ; rôle gardé au moment du visa', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Quartiers');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Quartiers'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Quartiers');

  // Méthode publiée par l'API ; projet ; rôles ; absence de Marie à de mauvaises dates (à venir) ; délibération produite par un modèle.
  const key = 'user.amenagement_delegation';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Aménagement de quartier', formatVersion: 2 });
  source.projectRoles = [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }];
  source.workflows.push({ key: 'delib', label: 'Cycle des délibérations', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'adoptee', label: 'Adoptée', category: 'done' }] });
  source.objectTypes.push({ key: 'delib', label: 'Délibération', pluralLabel: 'Délibérations', refPrefix: 'DEL', traits: ['document'], workflow: 'delib', fields: [] });
  source.phases[0].points = [{ id: 'pt_arbitrage', label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] }];
  source.deliverables = [{ id: 'doc_delib', label: 'Délibération budgétaire', phase: source.phases[0].key, point: 'pt_arbitrage', typeKey: 'delib', obligation: 'required', evidence: { level: 'visa', visaRoles: ['resp_budget'] } }];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  await api(page, 'methods.publish', { key, version: '1.0.0' });
  const projet = await api(page, 'projects.create', { name: 'Square des Tilleuls', methodKey: key, methodVersion: '1.0.0' });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'resp_budget', person: 'Marie Martin' });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'suppleant', person: 'Luc Petit' });
  const releve = { holder: { person: 'Marie Martin', accountId: null }, delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }] };
  const [faux1, faux2] = [day(2), day(5)];
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { from: faux1, to: faux2, ...releve } });
  const modele = await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.workspaces, 'Modele-DEL.docx'), p('Délibération'), 'DEL'), name: 'Délibération', methodKey: key, typeKey: 'delib' });
  await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
  const delib = await api(page, 'items.create', { projectId: projet.id, typeKey: 'delib', title: 'Délibération budgétaire', methodElement: 'doc_delib' });
  await api(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, documentId: delib.id });
  await api(page, 'items.transition', { id: delib.id, rev: (await api(page, 'items.get', { id: delib.id })).rev, to: 'adoptee' });

  // Circuit ouvert à l'écran sur la version 1 : Luc Petit et Paul Durand (poste seul : relecteurs sans compte).
  await ouvrirProjet(page);
  await expect(document(page)).toHaveAttribute('data-expected-document', 'missing');
  let { fiche, visas } = await ouvrirFiche(page);
  await visas.getByTestId('visa-open').click();
  const ouvrir = visas.getByTestId('visa-open-form');
  for (const nom of ['Luc Petit', 'Paul Durand']) {
    await ouvrir.getByLabel('Relecteur', { exact: true }).fill(nom);
    await ouvrir.getByTestId('visa-open-add').click();
  }
  await ouvrir.getByTestId('visa-open-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');

  // Visa reçu de Paul (délégataire non prévu).
  await visas.getByRole('button', { name: 'Inscrire le visa reçu : Paul Durand' }).click();
  let form = visas.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-favorable').check();
  await form.getByLabel('Source du visa reçu').fill('courriel de Paul');
  await form.getByTestId('visa-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');

  // Visa reçu de Luc. Date proposée : aujourd'hui. Pannes : date future, puis avant l'ouverture du circuit — refus dit, formulaire ouvert.
  await visas.getByRole('button', { name: 'Inscrire le visa reçu : Luc Petit' }).click();
  form = visas.getByTestId('visa-form');
  await expect(form.getByLabel('Date du visa reçu')).toHaveValue(day(0));
  await form.getByTestId('visa-verdict-favorable').check();
  await form.getByLabel('Source du visa reçu').fill(`courriel du ${fr(day(0)).slice(0, 5)}`);
  await form.getByLabel('Date du visa reçu').fill(day(1));
  await form.getByTestId('visa-submit').click();
  await expect(form).toContainText(`La date du visa reçu (${fr(day(1))}) est dans le futur : saisissez le jour où le visa a été donné.`);
  await form.getByLabel('Date du visa reçu').fill(day(-1));
  await form.getByTestId('visa-submit').click();
  await expect(form).toContainText(`La date du visa reçu (${fr(day(-1))}) est avant l’ouverture du circuit (${fr(day(0))})`);
  await expect(form).toBeVisible();
  await form.getByLabel('Date du visa reçu').fill(day(0));
  await form.getByTestId('visa-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
  await expect(visas.getByTestId('visa-reviewer-role').first()).toHaveText('rôle « Suppléant » au moment du visa');
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();

  // Le jalon refuse : hors de l'absence (Luc), délégataire non prévu (Paul).
  await expect(document(page)).toHaveAttribute('data-expected-document', 'missing');
  const manques = document(page).locator('[data-evidence-gaps]');
  await expect(manques).toContainText(`visa de Luc Petit (« Suppléant ») du ${near(day(0), faux1)}, hors de l’absence de Marie Martin (${period(faux1, faux2)}) : il ne vaut pas pour « Responsable du budget »`);
  await expect(manques).toContainText('visa de Paul Durand : cette personne ne tient aucun rôle délégataire prévu par la méthode pour « Responsable du budget »');
  await expect(manques).toContainText('vérifiez l’absence du titulaire et ses délégataires prévus dans « Rôles du projet »');

  // Relance au milieu : tout est relu.
  await app.close();
  ({ app, page } = await launch(s));
  page.on('pageerror', (e) => erreurs.push(e.message));
  await ouvrirProjet(page);
  await expect(document(page)).toHaveAttribute('data-expected-document', 'missing');

  // Claire corrige l'absence dans « Rôles du projet » : retire la mauvaise, déclare la bonne (elle couvre aujourd'hui).
  await ligneRole(page, 'resp_budget').getByRole('button', { name: `Retirer l’absence de Marie Martin ${period(faux1, faux2)}` }).click();
  await expect(ligneRole(page, 'resp_budget').locator('[data-absence-state="withdrawn"]')).toBeVisible();
  const [du, au] = [day(-1), day(3)];
  await ligneRole(page, 'resp_budget').getByRole('button', { name: 'Absence du titulaire…' }).click();
  const fenetre = page.getByRole('dialog', { name: 'Absence du titulaire' });
  await fenetre.getByLabel('Du').fill(du);
  await fenetre.getByLabel('Au').fill(au);
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre).toBeHidden();
  await expect(ligneRole(page, 'resp_budget').locator('[data-absence-state="current"]')).toHaveText(new RegExp(`^En vigueur\\s: ${esc(`absence de Marie Martin ${period(du, au)} — délégataire prévu : Luc Petit (« Suppléant »)`)}`));

  // Claire change le visa reçu de Luc (nouvelle source) : nouveau relevé, pris pendant l'absence.
  ({ fiche, visas } = await ouvrirFiche(page));
  await visas.getByRole('button', { name: 'Changer le visa reçu : Luc Petit' }).click();
  form = visas.getByTestId('visa-form');
  await form.getByLabel('Cause du changement').fill('Visa redonné par courriel après la correction de l’absence');
  await form.getByLabel('Source du visa reçu').fill(`second courriel du ${fr(day(0)).slice(0, 5)}`);
  await form.getByTestId('visa-submit').click();
  await expect(visas.getByTestId('visa-notice')).toContainText('Le visa est changé');
  const roleLuc = visas.getByTestId('visa-reviewer-role').first();
  const auMoment = `rôle « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence ${period(du, au)}`;
  await expect(roleLuc).toHaveText(auMoment);
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();

  // Le jalon accepte, et dit la délégation.
  await expect(document(page)).toHaveAttribute('data-expected-document', 'provided');
  await expect(document(page)).toContainText(`Fourni (version 1) — visé par Luc Petit pour Marie Martin, absence ${period(du, au)}`);
  await expect.poll(async () => ((await api(page, 'phases.overview', { projectId: projet.id })).points as Json[]).find((x) => x.key === 'pt_arbitrage')!.checks.find((c: Json) => c.message === 'Documents obligatoires fournis').ok).toBe(true);

  // « Suppléant » passe de Luc à Paul : l'encart dit toujours ce que Luc tenait ; le document reste fourni (A+).
  await pickPerson(page.getByLabel('Personne du rôle « Suppléant »'), 'Paul Durand');
  await ligneRole(page, 'suppleant').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(ligneRole(page, 'suppleant').getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await expect(document(page)).toHaveAttribute('data-expected-document', 'provided');
  ({ fiche, visas } = await ouvrirFiche(page));
  await expect(visas.getByTestId('visa-reviewer-role').first()).toHaveText(auMoment);
  await expect(fiche).not.toContainText('absente');
  await page.keyboard.press('Escape');
  expect(erreurs).toEqual([]);
  await app.close();
});
