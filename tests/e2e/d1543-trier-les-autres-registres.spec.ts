/**
 * D-1543 (UC-16, UC-18, UC-21), dans la vraie application : fournisseurs, marchés et alertes de tous les projets, matériel et salles, marchés et achats
 * d'un projet, réserves et visites, livrables, exigences et matrice de traçabilité se rangent par leurs titres.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedCompliance } from '../../src/core/compliance';
import { addDays } from '../../src/core/domain/dates';
import { methodeRecette } from '../fixtures/bao14/methode';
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
const titre = (table: Locator, name: string) => table.locator('thead').getByRole('button', { name, exact: true });
/** Un clic sur ce titre donne ces lignes, dans cet ordre ; `attr` : ce qui nomme une ligne. */
async function trie(table: Locator, name: string, attr: string, attendu: readonly string[]): Promise<void> {
  await titre(table, name).click();
  await expect.poll(() => table.locator(`tbody tr[${attr}]`).evaluateAll((l, a) => l.map((r) => r.getAttribute(a)), attr), { message: name }).toEqual(attendu);
}
const ouvert = (page: Page, nom: string) => page.locator('[data-register-tabs="procurement"]').getByRole('tab', { name: nom, exact: true }).click();

test('fournisseurs, salles, achats, réserves et livrables se trient par leurs titres', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  page.setDefaultTimeout(8_000);
  const today = isoToday();
  const { id: lot } = await api<{ id: string }>(page, 'projects.create', { name: 'Lot', methodKey: 'builtin.phases' });
  const { id: annexe } = await api<{ id: string }>(page, 'projects.create', { name: 'Annexe', methodKey: 'builtin.phases' });
  const creer = (typeKey: string, title: string, fields: Record<string, unknown> = {}, dans = lot) => api<Lite>(page, 'items.create', { projectId: dans, typeKey, title, fields });
  const zinc = await creer('fournisseur', 'Zinc et fils');
  const arc = await creer('fournisseur', 'Arc', {}, annexe);
  const m1 = await creer('marche', 'Toiture', { titulaire: zinc.id, montant_initial: 9000, date_fin: addDays(today, 300) });
  const m2 = await creer('marche', 'Peinture', { titulaire: zinc.id, montant_initial: 200, date_fin: addDays(today, 100) });
  const m3 = await creer('marche', 'Éclairage', { titulaire: arc.id, montant_initial: 5000 }, annexe);
  const f1 = await creer('facture', 'Acompte', { marche: m1.id, montant: 300, date_echeance: addDays(today, 20) });
  const f2 = await creer('facture', 'Solde', { marche: m1.id, montant: 800, date_echeance: addDays(today, 10) });
  await api(page, 'suppliers.addNames', { names: ['Arc', 'Zinc et fils'] });

  await test.step('marchés et fournisseurs de tous les projets', async () => {
    await rubrique(page, 'Fournisseurs et marchés');
    const marches = page.getByRole('table', { name: 'Marchés de tous les projets' });
    await expect(marches).toBeVisible();
    await trie(marches, 'Montant actuel', 'data-item-id', [m1.id, m3.id, m2.id]);
    await trie(marches, 'Montant actuel', 'data-item-id', [m2.id, m3.id, m1.id]);
    await trie(marches, 'Fin', 'data-item-id', [m2.id, m1.id, m3.id]);
    await shot(page, 'd1543-marches');
    await lisibleClairEtSombre(page, 'marchés triés');
    await page.getByRole('tab', { name: 'Fournisseurs' }).click();
    const annuaire = page.getByRole('table', { name: 'Annuaire des fournisseurs' });
    await trie(annuaire, 'Marchés en cours', 'data-supplier', ['Zinc et fils', 'Arc']);
    await trie(annuaire, 'Fournisseur', 'data-supplier', ['Arc', 'Zinc et fils']);
    await trie(annuaire, 'Fournisseur', 'data-supplier', ['Zinc et fils', 'Arc']);
    await shot(page, 'd1543-fournisseurs');
  });

  await test.step('salles et matériel, puis les réservations d’un projet', async () => {
    const chose = (name: string, kind: string) => api<{ id: string }>(page, 'bookings.addThing', { name, kind, place: '', count: 1, notes: '' });
    const salle = await chose('Salle Horizon', 'room');
    const camion = await chose('Camion', 'equipment');
    const reserver = (thingId: string, jour: string, label: string) => api(page, 'bookings.save', { thingId, startAt: `${jour}T09:00`, endAt: `${jour}T10:00`, quantity: 1, label, projectId, itemId: null });
    await reserver(salle.id, addDays(today, 3), 'Atelier');
    await reserver(camion.id, addDays(today, 5), 'Visite');
    await rubrique(page, 'Matériel et salles');
    const plan = page.getByRole('table', { name: 'Réservations de la semaine' });
    await trie(plan, 'Salle ou matériel', 'data-thing', ['Camion', 'Salle Horizon']);
    await trie(plan, 'Salle ou matériel', 'data-thing', ['Salle Horizon', 'Camion']);
    await shot(page, 'd1543-salles');
    await ouvrirProjet(page, 'Chantier');
    await ongletProjet(page, 'Matériel et salles', { exact: true });
    const table = page.getByRole('table', { name: 'Réservations du projet' });
    await titre(table, 'Salle ou matériel').click();
    await expect(table.locator('tbody tr').first()).toContainText('Camion');
    await titre(table, 'Quand').click();
    await expect(table.locator('tbody tr').first()).toContainText('Salle Horizon');
  });

  await test.step('marchés et achats du projet : pièces, articles, factures, matériel', async () => {
    const bc = await creer('commande', 'Écrans', { montant: 900 });
    const l1 = await creer('ligne_commande', 'Écran', { commande: bc.id, quantite: 2, prix_unitaire: 400 });
    const l2 = await creer('ligne_commande', 'Bras', { commande: bc.id, quantite: 10, prix_unitaire: 10 });
    const e1 = await creer('materiel', 'Portable', { numero_serie: 'Z-9' });
    const e2 = await creer('materiel', 'Borne', { numero_serie: 'A-1' });
    await ouvrirProjet(page, 'Lot');
    await ongletProjet(page, 'Marchés et achats', { exact: true });
    const pieces = page.locator(`[data-procurement="marche"][data-item-ref="${m1.ref}"]`).getByRole('table', { name: 'Pièces du marché' });
    await trie(pieces, 'Montant', 'data-item-ref', [f2.ref, f1.ref]);
    await ouvert(page, 'Commandes et réceptions');
    const articles = page.getByRole('table', { name: `Articles de ${bc.ref}` });
    await trie(articles, 'Commandé', 'data-item-ref', [l2.ref, l1.ref]);
    await trie(articles, 'Montant', 'data-item-ref', [l1.ref, l2.ref]);
    await ouvert(page, 'Factures');
    const factures = page.getByRole('table', { name: 'Factures du projet' });
    await trie(factures, 'Échéance', 'data-item-ref', [f2.ref, f1.ref]);
    await trie(factures, 'Facture', 'data-item-ref', [f1.ref, f2.ref]);
    await shot(page, 'd1543-factures');
    await ouvert(page, 'Matériel');
    const materiel = page.getByRole('table', { name: 'Matériel du projet' });
    await trie(materiel, 'Numéro de série', 'data-item-ref', [e2.ref, e1.ref]);
  });

  await test.step('réserves : dans chaque groupe, puis en une seule liste ; visites', async () => {
    const v1 = await creer('visite', 'Ouverture', { date_visite: addDays(today, -9), lieu: 'Toit' });
    const v2 = await creer('visite', 'Réception', { date_visite: today, lieu: 'Hall' });
    const arcDuLot = await creer('fournisseur', 'Arc');
    const r1 = await creer('reserve', 'Joint', { entreprise: arcDuLot.id, echeance: addDays(today, 30), visite: v1.id });
    const r2 = await creer('reserve', 'Porte', { entreprise: arcDuLot.id, echeance: addDays(today, 5) });
    const r3 = await creer('reserve', 'Vitre', { entreprise: zinc.id, echeance: addDays(today, 1) });
    await ongletProjet(page, 'Réserves et visites', { exact: true });
    const reserves = page.getByRole('table', { name: 'Réserves du projet' });
    await trie(reserves, 'Pour le', 'data-reserve', [r2.ref, r1.ref, r3.ref]);
    await shot(page, 'd1543-reserves');
    await page.locator('#visits-by').selectOption('none');
    await expect.poll(() => reserves.locator('tr[data-reserve]').evaluateAll((l) => l.map((r) => r.getAttribute('data-reserve')))).toEqual([r3.ref, r2.ref, r1.ref]);
    await page.getByRole('tab', { name: /^Visites/ }).click();
    const visites = page.getByRole('table', { name: 'Visites du projet' });
    await trie(visites, 'Lieu', 'data-visit', [v2.ref, v1.ref]);
    await trie(visites, 'Réserves vues', 'data-visit', [v1.ref, v2.ref]);
  });

  await test.step('livrables', async () => {
    const a = await creer('livrable', 'Plan', { echeance: addDays(today, 9) });
    const b = await creer('livrable', 'Dossier', { echeance: addDays(today, 2) });
    const c = await creer('livrable', 'Notice');
    await ongletProjet(page, 'Suivi des livrables', { exact: true });
    const table = page.getByRole('table', { name: 'Livrables du projet' });
    await trie(table, 'Échéance', 'data-deliverable', [b.ref, a.ref, c.ref]);
    await trie(table, 'Échéance', 'data-deliverable', [a.ref, b.ref, c.ref]);
    await shot(page, 'd1543-livrables');
  });
  await app.close();
});

test('exigences, preuves et matrice de traçabilité se trient par leurs titres', async () => {
  test.setTimeout(180_000);
  const { app, page } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  page.setDefaultTimeout(8_000);
  const today = isoToday();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.exigences', name: 'Méthode de test' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedCompliance(draft.definition) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await api(page, 'methods.importDefinition', { definition: methodeRecette('test.recette') });
  const { id: regles } = await api<{ id: string }>(page, 'projects.create', { name: 'Règles', methodKey: 'test.exigences' });
  const { id: portail } = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'test.recette' });
  const creer = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<Lite>(page, 'items.create', { projectId, typeKey, title, fields });

  await test.step('exigences et preuves', async () => {
    const e1 = await creer(regles, 'exigence', 'Accueil accessible', { controle_mois: 12, prochain_controle: addDays(today, 40) });
    const e2 = await creer(regles, 'exigence', 'Extincteurs', { controle_mois: 12, prochain_controle: addDays(today, 4) });
    const p1 = await creer(regles, 'preuve', 'Attestation', { exigences: [e1.id], valable_au: addDays(today, 200) });
    await api(page, 'items.transition', { id: p1.id, rev: p1.rev, to: 'acceptee' });
    const p2 = await creer(regles, 'preuve', 'Habilitation', { valable_au: addDays(today, 90) });
    await ouvrirProjet(page, 'Règles');
    await ongletProjet(page, 'Exigences et preuves', { exact: true });
    const table = page.getByRole('table', { name: 'Exigences du projet' });
    await trie(table, 'Contrôle', 'data-requirement', [e2.ref, e1.ref]);
    await trie(table, 'Exigence', 'data-requirement', [e1.ref, e2.ref]);
    await trie(table, 'Preuve valable', 'data-requirement', [e2.ref, e1.ref]);
    await shot(page, 'd1543-exigences');
    await page.getByRole('tab', { name: /^Toutes les preuves/ }).click();
    await trie(page.getByRole('table', { name: 'Preuves du projet' }), 'Validité', 'data-proof', [p2.ref, p1.ref]);
  });

  await test.step('matrice : une exigence garde ses cas de test ensemble', async () => {
    const e1 = await creer(portail, 'exigence', 'Connexion');
    const e2 = await creer(portail, 'exigence', 'Recherche');
    await creer(portail, 'cas_test', 'Connexion valide', { exigence: e1.id, niveau: 'validation' });
    await creer(portail, 'cas_test', 'Mot de passe erroné', { exigence: e1.id, niveau: 'validation' });
    await ouvrirProjet(page, 'Portail');
    await ongletProjet(page, 'Recette', { exact: true });
    const table = page.locator('.quality-matrix');
    await trie(table, 'Cas de test', 'data-requirement', [e2.ref, e1.ref, e1.ref]);
    await trie(table, 'Cas de test', 'data-requirement', [e1.ref, e1.ref, e2.ref]);
    await shot(page, 'd1543-matrice');
  });
  await app.close();
});
