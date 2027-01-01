/**
 * D-1544 (UC-15 à UC-20, UC-22), dans la vraie application : argent à recevoir, invités, parties prenantes, suites, formations, journal de chantier,
 * changements, réunions et corbeille se rangent par leurs titres.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addDays } from '../../src/core/domain/dates';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { isoToday, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

interface Lite {
  id: string;
  ref: string;
  rev: number;
}
/** Un clic sur ce titre donne ces lignes, dans cet ordre ; `attr` : ce qui nomme une ligne. */
async function trie(table: Locator, name: string | RegExp, attr: string, attendu: readonly string[]): Promise<void> {
  await table.locator('thead').getByRole('button', { name, exact: true }).click();
  await expect.poll(() => table.locator(`tbody tr[${attr}]`).evaluateAll((l, a) => l.map((r) => r.getAttribute(a)), attr), { message: String(name) }).toEqual(attendu);
}
/** Un projet suivi avec la méthode la plus récente de cette clé, et de quoi y créer des éléments. */
async function projet(page: Page, key: string, name: string) {
  await api(page, 'methods.importDefinition', { definition: METHOD_LIBRARY.filter((e) => e.definition.key === key).at(-1)!.definition });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name, methodKey: key });
  const creer = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<Lite>(page, 'items.create', { projectId, typeKey, title, fields });
  return { projectId, creer };
}

test('les derniers tableaux se trient par leurs titres', async () => {
  test.setTimeout(300_000);
  const { app, page } = await setupFree(sandbox(), 'Départ', 0, false, /Méthode simple/, 'action');
  page.setDefaultTimeout(8_000);
  const today = isoToday();
  const jour = (n: number) => addDays(today, n);

  await test.step('événement : argent, invités, parties prenantes, suites', async () => {
    const { creer } = await projet(page, 'pret.evenement', 'Portes ouvertes');
    const a = await creer('financement', 'Aide', { montant: 900 });
    const b = await creer('financement', 'Billets', { montant: 12000 });
    const s1 = await creer('somme_a_recevoir', 'Acompte', { financement: b.id, montant: 100, attendue_le: jour(30) });
    const s2 = await creer('somme_a_recevoir', 'Solde', { financement: a.id, montant: 50, attendue_le: jour(5) });
    const s3 = await creer('somme_a_recevoir', 'Don', { financement: a.id });
    const g1 = await creer('invite', 'Zoé Bernard', { nom: 'Zoé Bernard', invitation_le: jour(-2) });
    const g2 = await creer('invite', 'Alix Martin', { nom: 'Alix Martin' });
    const p1 = await creer('partie_prenante', 'Riverains', { influence: 'moyenne', interet: 'fort' });
    const p2 = await creer('partie_prenante', 'Direction', { influence: 'forte', interet: 'faible' });
    const p3 = await creer('partie_prenante', 'Presse');
    const f1 = await creer('suite', 'Garantie', { echeance: jour(90) });
    const f2 = await creer('suite', 'Bilan', { echeance: jour(-3) });
    await ouvrirProjet(page, 'Portes ouvertes');

    await ongletProjet(page, 'Argent à recevoir', { exact: true });
    await trie(page.getByRole('table', { name: 'Financements du projet' }), 'Montant', 'data-funding', [b.ref, a.ref]);
    await page.getByRole('tab', { name: /^Toutes les sommes/ }).click();
    const sommes = page.getByRole('table', { name: 'Sommes à recevoir' });
    await trie(sommes, 'Montant', 'data-payment', [s1.ref, s2.ref, s3.ref]);
    await trie(sommes, 'Montant', 'data-payment', [s2.ref, s1.ref, s3.ref]);
    await trie(sommes, 'Somme', 'data-payment', [s1.ref, s2.ref, s3.ref]);
    await shot(page, 'd1544-argent');
    await lisibleClairEtSombre(page, 'sommes triées');

    await ongletProjet(page, 'Invités et programme', { exact: true });
    await page.getByRole('tab', { name: /^Invités \(/ }).click();
    const invites = page.getByRole('table', { name: 'Invités et leur réponse' });
    await trie(invites, 'Personne', 'data-guest', [g2.ref, g1.ref]);
    await trie(invites, 'Invitation', 'data-guest', [g1.ref, g2.ref]);
    await shot(page, 'd1544-invites');

    await ongletProjet(page, 'Parties prenantes', { exact: true });
    const registre = page.getByRole('table', { name: 'Registre des parties prenantes' });
    await trie(registre, 'Influence', 'data-item-ref', [p2.ref, p1.ref, p3.ref]);
    await trie(registre, 'Intérêt', 'data-item-ref', [p1.ref, p2.ref, p3.ref]);
    await trie(registre, 'Nom', 'data-item-ref', [p2.ref, p3.ref, p1.ref]);
    await shot(page, 'd1544-parties-prenantes');

    await ongletProjet(page, 'Suites du projet', { exact: true });
    const suites = page.getByRole('table', { name: 'Suites à suivre' });
    await trie(suites, 'Suite', 'data-followup', [f1.ref, f2.ref]);
    await trie(suites, 'Situation', 'data-followup', [f2.ref, f1.ref]);
  });

  await test.step('formations : les sessions, puis une colonne par formation', async () => {
    const { creer } = await projet(page, 'pret.accompagnement', 'Nouvel outil');
    const c = await creer('formation', 'Prise en main', { places: 8 });
    const s1 = await creer('session_formation', 'Matin', { formation: c.id, date_session: jour(3), places: 1 });
    const s2 = await creer('session_formation', 'Soir', { formation: c.id, date_session: jour(9), places: 6 });
    await creer('inscription', 'Alix', { personne: 'Alix Martin', formation: c.id, session: s1.id });
    await creer('inscription', 'Zoé', { personne: 'Zoé Bernard', formation: c.id });
    await ouvrirProjet(page, 'Nouvel outil');
    await ongletProjet(page, 'Formations', { exact: true });
    const sessions = page.getByRole('table', { name: 'Sessions de Prise en main' });
    await trie(sessions, 'Places', 'data-session', [s2.ref, s1.ref]);
    await trie(sessions, 'Date et lieu', 'data-session', [s1.ref, s2.ref]);
    await page.getByRole('tab', { name: /^Par personne/ }).click();
    const gens = page.getByRole('table', { name: 'Où en est chaque personne pour chaque formation' });
    await trie(gens, 'Prise en main', 'data-person', ['Zoé Bernard', 'Alix Martin']);
    await trie(gens, 'Personne', 'data-person', ['Alix Martin', 'Zoé Bernard']);
    await shot(page, 'd1544-formations');
  });

  await test.step('travaux : journal de chantier, changements, corbeille', async () => {
    const { creer } = await projet(page, 'pret.travaux', 'Salle rénovée');
    await creer('journee_chantier', 'J1', { jour: jour(-2), effectifs: 'Alpha : 2' });
    await creer('journee_chantier', 'J2', { jour: jour(-1), effectifs: 'Alpha : 7' });
    await creer('journee_chantier', 'J3', { jour: jour(-3) });
    const c1 = await creer('changement', 'Cloison', { impact_delai: 2, impact_cout: 900 });
    const c2 = await creer('changement', 'Peinture', { impact_delai: 9, impact_cout: 100 });
    const c3 = await creer('changement', 'Prises');
    await ouvrirProjet(page, 'Salle rénovée');
    await ongletProjet(page, 'Journal de chantier', { exact: true });
    const jours = page.getByRole('table', { name: 'Journées du chantier' });
    await trie(jours, 'Effectifs', 'data-day', [jour(-1), jour(-2), jour(-3)]);
    await trie(jours, 'Journée', 'data-day', [jour(-3), jour(-2), jour(-1)]);
    await shot(page, 'd1544-journal');
    await ongletProjet(page, 'Suivi des changements', { exact: true });
    const demandes = page.getByRole('table', { name: 'Demandes de changement du projet' });
    await trie(demandes, 'Impact sur le délai', 'data-change-ref', [c2.ref, c1.ref, c3.ref]);
    await trie(demandes, 'Impact sur le coût', 'data-change-ref', [c1.ref, c2.ref, c3.ref]);
    await trie(demandes, 'Impact sur le coût', 'data-change-ref', [c2.ref, c1.ref, c3.ref]);
    await shot(page, 'd1544-changements');
    for (const i of [c3, c1]) await api(page, 'items.delete', { id: i.id, rev: i.rev });
    await ongletProjet(page, 'Éléments supprimés', { exact: true });
    const corbeille = page.getByRole('table', { name: /^Éléments supprimés du projet/ });
    await trie(corbeille, 'Élément', 'data-item-ref', [c1.ref, c3.ref]);
    await trie(corbeille, 'Supprimé', 'data-item-ref', [c1.ref, c3.ref]);
    await trie(corbeille, 'Supprimé', 'data-item-ref', [c3.ref, c1.ref]);
  });

  await test.step('ressources d’un projet, puis réunions de tous les projets', async () => {
    const { creer } = await projet(page, 'pret.travaux', 'Toiture');
    const a1 = await creer('action', 'Mesurer', { charge: 2, responsable: 'Zoé Bernard' });
    const a2 = await creer('action', 'Poser', { charge: 8, responsable: 'Alix Martin' });
    const r1 = await creer('reunion', 'Zinguerie', { date_reunion: jour(1) });
    const r2 = await creer('reunion', 'Accès', { date_reunion: jour(3) });
    await ouvrirProjet(page, 'Toiture');
    await ongletProjet(page, 'Ressources', { exact: true });
    const charge = page.getByRole('table', { name: 'Affectations des éléments' });
    await trie(charge, /^Charge/, 'data-item', [a2.ref, a1.ref]);
    await trie(page.getByRole('table', { name: 'Personnes du projet' }), 'Personne', 'data-person', ['Alix Martin', 'Camille', 'Zoé Bernard']);
    await rubrique(page, 'Réunions');
    const reunions = page.getByTestId('meetings-all');
    await trie(reunions, 'Réunion', 'data-item-ref', [r2.ref, r1.ref]);
    await trie(reunions, 'Date', 'data-item-ref', [r1.ref, r2.ref]);
    await shot(page, 'd1544-reunions');
  });
  await app.close();
});
