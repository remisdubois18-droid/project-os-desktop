/**
 * Mandat D-288, tranche suites-v2, sur le produit assemblé. Données fictives.
 *
 * 1. Charge (EXT-C-a, suite) : l'onglet « Charge » sépare le retard de la charge sans date par la marque que rend `finance.workload` ; Lou,
 *    qui ne lit que ce projet (la charge partagée du portefeuille ne lui est pas permise), voit la **même séparation**, rien de l'autre
 *    projet, et aucun refus n'est inscrit.
 * 2. « Mon travail » (EXT-F-3, S33) : un jalon à surveiller dit son échéance à part (« … jours de travail ») ; sa fiche, ouverte depuis
 *    « Mon travail », y ramène à sa fermeture (Échap) ; saisie non enregistrée : « Quitter sans enregistrer ? », une seule fois, puis
 *    retour (« Abandonner les modifications », ou « Enregistrer et fermer », titre relu par `items.get`) ; « Enregistrer » de la fiche :
 *    même retour ; passage à une autre fiche depuis la fiche : on reste sur le projet ; fiche ouverte depuis « Projets » : on reste sur le projet.
 * 3. PDF du dossier d'opportunité (EXT-D4, suite) lu par `pdfjs-dist` : en mode individuel, les montants du rapprochement figé ; en équipe
 *    (administrateur), puis pour Lou (sans « Lire le budget »), la mention seule.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reconciliationOf, type OpportunityData } from '../../src/core/analyses/opportunity';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { formatAmount } from '../../src/core/finance/format';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { simpleMethod } from '../../src/core/methods/builtin';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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
const denials = async (page: Page) => (await api<{ entityKind: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.entityKind === 'access_denial').length;

test('charge : séparation par la marque de `finance.workload`, la même pour Lou (sans lecture du portefeuille), aucun refus inscrit', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Charge marquée');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'ChargeMarquee'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const other = await api<{ id: string }>(page, 'projects.create', { name: 'Voisin', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  await action(project.id, 'Migration', { responsable: 'Claire', charge: 10, debut: '2020-01-06', echeance: '2020-01-17' });
  await action(project.id, 'Bilan', { responsable: 'Claire', charge: 1 });
  await action(project.id, 'Recette', { responsable: 'Paul', charge: 3 });
  await action(other.id, 'Confidentiel', { responsable: 'Claire', charge: 4, echeance: '2020-02-14' });

  const openCharge = async () => {
    await page.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Chantier' }).first().click();
    await ongletProjet(page, 'Charge', { exact: true });
  };
  const late = page.locator('[data-finance="a-replanifier"]');
  const undated = page.locator('[data-finance="non-planifiee"]');
  const expectSplit = async () => {
    await expect(late.getByRole('heading', { name: 'En retard, à replanifier' })).toBeVisible();
    await expect(late.locator('li')).toHaveCount(1);
    await expect(late.locator('li').filter({ hasText: 'Migration' })).toContainText(': 10 j');
    await expect(undated.getByRole('heading', { name: 'Charge non planifiée (sans date)' })).toBeVisible();
    await expect(undated.locator('li')).toHaveCount(2);
    await expect(page.locator('[data-finance="non-planifiee-melee"]')).toHaveCount(0);
    await expect(page.locator('div.finance')).not.toContainText('Confidentiel');
  };
  await openCharge();
  await expectSplit();

  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lecture = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  await api(page, 'access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: project.id } });
  const before = await denials(page);

  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await openCharge();
  // Lou ne lit pas le portefeuille : la séparation vient de la charge du projet, la même que pour le propriétaire.
  await expectSplit();
  await expect(page.locator('table.finance-workload tr[data-resource="Claire"] [data-finance="dont-retard"]')).toHaveText('dont 10 j en retard');
  await late.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-suites-v2-01-charge-lou', { hideNotifications: true });
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  expect(await denials(page)).toBe(before);
  await app.close();
});

/** Méthode simple avec un type « Jalon » (trait jalon, date, responsable). */
function jalonsMethod(): MethodDefinition {
  const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
  d.key = 'exemple.jalons';
  d.version = '1.0.0';
  d.name = 'Méthode avec jalons (essai)';
  d.objectTypes.push({ key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', refPrefix: 'J', traits: ['milestone'], workflow: 'action', fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }, { key: 'porteur', label: 'Responsable', type: 'person' }], roles: { date: 'date_jalon', assignee: 'porteur' } } as never);
  return d;
}

test('« Mon travail » : échéance en jours de travail à part ; retour à « Mon travail » à la fermeture de la fiche qui en vient, et d’elle seule', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Retour');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Retour'));
  await page.getByLabel('Votre nom').fill('Bruno Morel');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const today = isoToday();
  await api(page, 'methods.importDefinition', { definition: jalonsMethod() });
  const travaux = await api<{ id: string }>(page, 'projects.create', { name: 'Travaux de la médiathèque', methodKey: 'exemple.jalons', methodVersion: '1.0.0', fields: {} });
  const reception = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Réception du lot 1', fields: { date_jalon: addDays(today, -7), porteur: 'Bruno Morel' } });
  const visite = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Visite du chantier', fields: { date_jalon: addDays(today, 1), porteur: 'Bruno Morel' } });
  const prep = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: travaux.id, typeKey: 'action', title: 'Préparer la visite', parentId: visite.id, fields: { responsable: 'Bruno Morel' } });

  const heading = page.getByRole('heading', { name: 'Mon travail', exact: true });
  const encart = page.locator('[data-cockpit="my-work-milestones"]');
  const ligne = (titre: string) => encart.locator(':scope > ul > li', { hasText: titre });
  const fiche = page.locator('#item-title');
  const toMyWork = async () => {
    await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
    await expect(heading).toBeVisible();
    await expect(ligne('Réception du lot 1')).toBeVisible();
  };
  await toMyWork();

  // Échéance dite à part, en jours de travail (jours de l'équipe, lundi à vendredi au départ).
  const due = (titre: string) => ligne(titre).locator('[data-milestone-due]');
  await expect(due('Réception du lot 1')).toHaveText(/^en retard de \d+ jours? de travail$/);
  await expect(due('Visite du chantier')).toHaveText(/^(demain|au prochain jour de travail|tombe un jour non travaillé|dans \d+ jours? de travail)$/);
  await expect(ligne('Réception du lot 1')).toContainText('responsable : Bruno Morel · dépassé');
  await shot(page, 'mandat-suites-v2-02-jalons-jours-de-travail', { hideNotifications: true });

  // Fiche ouverte depuis « Mon travail », fermée par Échap : retour à « Mon travail ».
  await ligne('Réception du lot 1').getByRole('button', { name: /Réception du lot 1/ }).first().click();
  await expect(fiche).toHaveValue('Réception du lot 1');
  await expect(heading).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(fiche).toHaveCount(0);
  await expect(heading).toBeVisible();
  await expect(ligne('Visite du chantier')).toBeVisible();

  // Saisie non enregistrée, puis Échap : « Quitter sans enregistrer ? » ; Échap la referme (la saisie reste), « Abandonner » ramène à « Mon
  // travail », sans seconde question.
  await ligne('Réception du lot 1').getByRole('button', { name: /Réception du lot 1/ }).first().click();
  await expect(fiche).toHaveValue('Réception du lot 1');
  await fiche.fill('Réception du lot 1 (brouillon)');
  await page.keyboard.press('Escape');
  const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await expect(quitter).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(quitter).toHaveCount(0);
  await expect(fiche).toHaveValue('Réception du lot 1 (brouillon)');
  await expect(heading).toHaveCount(0);
  await page.keyboard.press('Escape');
  await quitter.getByRole('button', { name: 'Abandonner les modifications' }).click();
  await expect(heading).toBeVisible();
  await expect(fiche).toHaveCount(0);
  await expect(quitter).toHaveCount(0);
  expect((await api<{ title: string }>(page, 'items.get', { id: reception.id })).title).toBe('Réception du lot 1');

  // Saisie, puis Échap et « Enregistrer et fermer » : enregistré, puis retour à « Mon travail », sans seconde question ; titre relu.
  await ligne('Réception du lot 1').getByRole('button', { name: /Réception du lot 1/ }).first().click();
  await expect(fiche).toHaveValue('Réception du lot 1');
  await fiche.fill('Réception du lot 1 — réserves notées');
  await page.keyboard.press('Escape');
  await quitter.getByRole('button', { name: 'Enregistrer et fermer' }).click();
  await expect(heading).toBeVisible();
  await expect(fiche).toHaveCount(0);
  await expect(quitter).toHaveCount(0);
  expect((await api<{ title: string }>(page, 'items.get', { id: reception.id })).title).toBe('Réception du lot 1 — réserves notées');
  await expect(ligne('Réception du lot 1 — réserves notées')).toBeVisible();

  // Saisie, puis « Enregistrer » (bouton de la fiche, qui la ferme) : même retour ; titre relu.
  await ligne('Réception du lot 1').getByRole('button', { name: /Réception du lot 1/ }).first().click();
  await expect(fiche).toHaveValue('Réception du lot 1 — réserves notées');
  await fiche.fill('Réception du lot 1 — réserves levées');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(heading).toBeVisible();
  await expect(fiche).toHaveCount(0);
  await expect(quitter).toHaveCount(0);
  expect((await api<{ title: string }>(page, 'items.get', { id: reception.id })).title).toBe('Réception du lot 1 — réserves levées');
  await expect(ligne('Réception du lot 1 — réserves levées')).toBeVisible();

  // Passage à une autre fiche depuis la fiche venue de « Mon travail » : la fermeture de cette autre fiche laisse sur le projet.
  await ligne('Visite du chantier').getByRole('button', { name: /Visite du chantier/ }).first().click();
  await expect(fiche).toHaveValue('Visite du chantier');
  await page.getByTestId('wbs-children').getByRole('button', { name: new RegExp(`${prep.ref} « Préparer la visite »`) }).click();
  await expect(fiche).toHaveValue('Préparer la visite');
  await page.keyboard.press('Escape');
  await expect(fiche).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Travaux de la médiathèque/ })).toBeVisible();
  await expect(heading).toHaveCount(0);

  // Fiche ouverte depuis « Projets » (le projet, puis son « Historique ») : on reste sur le projet.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Travaux de la médiathèque' }).first().click();
  await ongletProjet(page, 'Historique');
  await page.getByRole('button', { name: new RegExp(prep.ref) }).first().click();
  await expect(fiche).toHaveValue('Préparer la visite');
  await page.keyboard.press('Escape');
  await expect(fiche).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Travaux de la médiathèque/ })).toBeVisible();
  await expect(heading).toHaveCount(0);

  // Sortie d'étape et onglet : aucune route de retour n'est posée ailleurs ; un nouveau passage par « Mon travail » marche encore.
  await toMyWork();
  await ligne('Visite du chantier').getByRole('button', { name: /Visite du chantier/ }).first().click();
  await expect(fiche).toHaveValue('Visite du chantier');
  await page.keyboard.press('Escape');
  await expect(heading).toBeVisible();
  await app.close();
});

const DOSSIER: OpportunityData = {
  context: 'Portail des usagers.',
  options: 'A ou B.',
  risks: 'Retard du prestataire.',
  recommendation: 'Retenir B.',
  matrixId: null,
  currency: '€',
  investment: 12_000,
  years: [{ gain: 6_000, cost: 500 }],
  rate: null,
};

async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}
async function pdfText(file: string): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (let n = 1; n <= doc.numPages; n++) text += `${(await (await doc.getPage(n)).getTextContent()).items.map((i: any) => i.str).join(' ')}\n`;
  return text.replace(/\s+/g, ' ');
}
/** Montant cherché sans aucun blanc : l'extraction coupe un montant d'une colonne étroite (« 98 76 5 € »). */
const compact = (text: string) => text.replace(/\s+/g, '');
const amount = (n: number) => compact(`${formatAmount(n)} €`);

test('PDF du dossier d’opportunité : montants du rapprochement figé en mode individuel ; mention seule en équipe (administrateur, Lou)', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Dossier');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Dossier'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: simpleMethod.key, version: simpleMethod.version }, key: 'test.dossier', name: 'Méthode simple avec analyses' });
  const fin = withRecommendedFinance(draft.definition);
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...fin, modules: { ...(fin.modules ?? {}), analyses: {} } } });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet du portail', methodKey: draft.key, methodVersion: draft.version, fields: {} });
  const frozen = reconciliationOf(DOSSIER, { currency: '€', planned: 98_765, committed: 4_321, actual: 1_234, envelope: 150_000, forecast: 99_999 }, '2026-12-07T10:15:00.000Z', 'Rita');
  await api(page, 'analysis.create', { projectId: project.id, kind: 'opportunity', title: 'Dossier du portail', data: { ...DOSSIER, reconciliation: frozen } });
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  const exportAs = async (name: string) => {
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Projet du portail' }).first().click();
    await ongletProjet(page, 'Analyses', { exact: true });
    await page.locator('[data-analyses="liste"] button').filter({ hasText: 'Dossier du portail' }).click();
    const editor = page.locator('[data-analyses="editeur"]');
    const pdf = join(out, name);
    await stubSave(app, pdf);
    await editor.getByRole('button', { name: 'Exporter en PDF…' }).click();
    await expect(editor.locator('[data-analyses="export-fait"]')).toContainText(name);
    expect(readFileSync(pdf).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    return pdfText(pdf);
  };
  const MENTION = 'ses montants ne sont pas montrés ici';

  // Mode individuel (V1 : un poste seul, D-289 Q4) : le tableau du rapprochement figé, avec ses montants.
  const individual = await exportAs('individuel.pdf');
  expect(individual).toMatch(/Rapprochement figé le \d\d\/\d\d\/\d{4} par Rita/);
  for (const n of [98_765, 150_000, 1_234]) expect(compact(individual)).toContain(amount(n));
  expect(individual).not.toContain(MENTION);
  expect(compact(individual)).toContain(amount(12_000));

  // Équipe, administrateur : la mention seule.
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const admin = await exportAs('equipe-admin.pdf');
  expect(admin).toContain(MENTION);
  for (const n of [98_765, 150_000]) expect(compact(admin)).not.toContain(amount(n));

  // Lou lit le projet et ses éléments, pas le budget : la mention seule, aucun refus inscrit.
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture du projet', permissions: ['projects', 'items'].map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: { kind: 'workspace' } })) });
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
  const before = await denials(page);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  const louText = await exportAs('lou.pdf');
  expect(louText).toContain(MENTION);
  for (const n of [98_765, 150_000]) expect(compact(louText)).not.toContain(amount(n));
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  expect(await denials(page)).toBe(before);
  await app.close();
});
