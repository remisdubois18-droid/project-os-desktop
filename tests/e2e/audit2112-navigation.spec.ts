/**
 * Audit complet du 21/12/2026, chantier « Navigation et organisation des écrans », dans l'application assemblée, fenêtre de
 * 1366 × 768 (risques : 1024 × 768) :
 * - NOV-06, ERG-02 : réunion neuve, onglet « Préparation » — participants, ordre du jour, horaire et lieu visibles ; le test du
 *   micro est rangé sous « Enregistrer la réunion (facultatif) », replié ; la page est nettement plus courte qu'avant (4 576 px) ;
 * - NOV-07 : « Commencer le compte rendu » reprend les deux points sans note ; une rubrique vide est vide avec un exemple grisé ;
 *   « Valider le compte rendu », puis « Marquer la réunion comme tenue » ;
 * - NOV-12 : budget — phrase de tête, « Saisir l'enveloppe (Fiche projet) », reste disponible, indicateurs repliés ;
 * - ERG-06 : planning sans élément daté — phrase utile, ni frise vide ni export ;
 * - ERG-12 : risques — « Créer une action de traitement » et « Le risque s'est réalisé » dans la fenêtre en 1024 × 768 ;
 * - NOV-18 : fiche projet d'une méthode à jour — « Votre méthode est à jour », versions antérieures repliées ;
 * - NOV-19 : « Éléments supprimés » sous le menu du projet ouvre les éléments supprimés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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

async function fenetre(app: ElectronApplication, largeur: number, hauteur: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [l, h]) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.isVisible()) ?? BrowserWindow.getAllWindows()[0];
      if (!win) return;
      win.setMinimumSize(200, 200);
      win.setContentSize(l as number, h as number);
    },
    [largeur, hauteur] as const,
  );
}

/** Largeur de la fenêtre lue dans la page (les essais se typent sans la bibliothèque DOM). */
const largeurFenetre = (page: Page): Promise<number> => page.evaluate(() => (globalThis as unknown as { innerWidth: number }).innerWidth);

test('audit du 21/12, navigation : réunion, compte rendu, budget, planning, risques, migration, corbeille', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await fenetre(app, 1366, 768);
    await page.getByLabel('Nom de l’Espace de travail').fill('Audit navigation');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Audit navigation'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Audit navigation');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-12-15' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Calendrier' });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte');

    // --- NOV-06, ERG-02 : onglet Préparation.
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /Comité/ }).click();
    const m = page.locator(`.meetings-meeting[data-meeting-ref="${meeting.ref}"]`);
    await expect(m.getByRole('heading', { name: 'Participants' })).toBeVisible();
    await expect(m.getByRole('heading', { name: 'Ordre du jour' })).toBeVisible();
    await expect(m.getByRole('heading', { name: 'Horaire et lieu' })).toBeVisible();
    const recording = m.locator('[data-before-recording]');
    await expect(recording.locator(':scope > summary')).toHaveText('Enregistrer le son de la réunion (facultatif)');
    await expect(recording).not.toHaveAttribute('open', '');
    await expect(m.getByRole('button', { name: 'Tester le micro' })).toBeHidden();
    await expect(m.locator('[data-seance-dossier]')).not.toHaveAttribute('open', '');
    await expect(m.locator('[data-prep-dossier]')).not.toHaveAttribute('open', '');
    const hauteur = await m.locator('.meetings-prep').evaluate((el) => (el as unknown as { scrollHeight: number }).scrollHeight);
    expect(hauteur).toBeLessThan(2300); // 4 576 px au 21/12, avant la tranche
    await shot(page, 'audit2112-nav-01-reunion-preparation');
    // Déplié, le micro est là.
    await recording.locator(':scope > summary').click();
    await expect(m.getByRole('button', { name: 'Tester le micro' })).toBeVisible();

    // --- NOV-07 : compte rendu.
    await m.getByRole('tab', { name: 'Compte rendu' }).click();
    await m.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    await expect(m.getByLabel('Faits et échanges')).toHaveValue('1. Budget\n\n2. Calendrier');
    const pending = m.getByLabel('Propositions en attente');
    await expect(pending).toHaveValue('');
    await expect(pending).toHaveAttribute('placeholder', 'Aucune proposition en attente.');
    await m.getByLabel('Faits et échanges').fill('1. Budget\n   Validé.\n\n2. Calendrier');
    await m.getByRole('button', { name: 'Valider le compte rendu' }).click();
    await expect(m.locator('details[data-version="1"]')).toContainText('Validé.');
    await expect(m.locator('details[data-version="1"]')).toContainText('Aucun élément.');
    await expect(m.getByTestId('mark-held').getByRole('button', { name: 'Marquer la réunion comme tenue' })).toBeVisible();
    await shot(page, 'audit2112-nav-02-compte-rendu-valide');

    // --- NOV-12 : budget, enveloppe d'abord manquante.
    await api(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 24000 } });
    await ongletProjet(page, 'Budget', { exact: true });
    const resume = page.locator('[data-finance="resume"]');
    await expect(resume).toContainText('« Budget envisagé » est vide.');
    await expect(page.getByRole('button', { name: '+ Ligne budgétaire' })).toBeVisible();
    await resume.getByRole('button', { name: 'Le saisir (Fiche projet › Cadrage)' }).click();
    await page.locator('details.form-section[data-section="cadrage"] > summary').click();
    await page.getByLabel('Budget envisagé').fill('30000');
    await page.getByRole('button', { name: 'Enregistrer la fiche' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
    // --- NOV-18 : méthode à jour (même fiche projet).
    await expect(page.locator('[data-migration="a-jour"]')).toHaveText('Votre méthode est à jour.');
    const older = page.locator('[data-migration="anterieures"]');
    if ((await older.count()) > 0) {
      await expect(older).not.toHaveAttribute('open', '');
      await expect(page.getByRole('button', { name: /^Examiner le passage à la version / }).first()).toBeHidden();
    }
    await ongletProjet(page, 'Budget', { exact: true });
    await expect(resume).toContainText(/Reste disponible\s30\s000,00\s€/);
    await expect(resume).not.toContainText('est vide');
    await expect(page.locator('[data-finance="detail-calculs"]')).not.toHaveAttribute('open', '');
    await expect(page.locator('[data-finance="total-planned"]')).toBeHidden();
    await expect(page.locator('[data-finance="lignes"]')).toContainText('Serveurs');
    await shot(page, 'audit2112-nav-03-budget');
    // NOV-12 : plus de zone vide au-dessus de la ligne — l'en-tête du tableau tient sur deux lignes au plus.
    const enTete = await page.locator('[data-finance="lignes"] thead th').first().evaluate((t) => (t as unknown as { getBoundingClientRect(): { height: number } }).getBoundingClientRect().height);
    expect(enTete).toBeLessThan(60);

    // --- ERG-06 : planning sans élément daté.
    await ongletProjet(page, 'Planning', { exact: true });
    await expect(page.getByTestId('timeline-empty')).toHaveText('Ajoutez un élément avec une date de début ou une échéance pour le voir ici.');
    await page.getByRole('button', { name: 'Exporter…' }).click();
    const exporter = page.getByRole('dialog', { name: /^Exporter la vue/ });
    await expect(exporter).toBeVisible();
    await expect(exporter.getByTestId('timeline-print-open')).toHaveCount(0);
    await exporter.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByTestId('timeline-controls')).toHaveCount(0);
    // Choix du propriétaire du 21/12 : « + Action » en haut du Planning, sans menu « Autre élément… ».
    await expect(page.locator('.project-header .create-group').getByRole('button', { name: '+ Action' })).toBeVisible();
    await expect(page.locator('.project-header .create-group').getByTestId('create-other')).toHaveCount(0);

    // --- ERG-12 : risques en 1024 × 768, gestes dans la fenêtre.
    await api(page, 'items.create', { projectId: project.id, typeKey: 'risque', title: 'Retard du fournisseur' });
    await fenetre(app, 1024, 768);
    await ongletProjet(page, 'RAID', { exact: true });
    const ligne = page.locator('[data-raid-section="risks"] .raid-table tbody tr').first();
    await expect(ligne).toContainText('Retard du fournisseur');
    const largeur = await largeurFenetre(page);
    for (const nom of [/^Créer une action de traitement/, /le risque s’est réalisé/]) {
      const bouton = ligne.getByRole('button', { name: nom });
      await expect(bouton).toBeVisible();
      const boite = await bouton.boundingBox();
      expect(boite).not.toBeNull();
      expect(boite!.x + boite!.width).toBeLessThanOrEqual(largeur);
    }
    await shot(page, 'audit2112-nav-04-risques-1024');
    await fenetre(app, 1366, 768);

    // --- ERG-11 : tableau de bord d'un projet par phases, 7 actions dont 1 terminée et 1 en retard, en 1280 × 720.
    const phases = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.phases' });
    const actions: { id: string; rev: number }[] = [];
    for (let n = 1; n <= 7; n++) {
      actions.push(await api<{ id: string; rev: number }>(page, 'items.create', { projectId: phases.id, typeKey: 'action', title: `Action ${n}`, fields: { echeance: n === 1 ? '2020-01-15' : `2099-0${n}-15` } }));
    }
    await api(page, 'items.transition', { id: actions[6]!.id, rev: actions[6]!.rev, to: 'terminee' });
    await fenetre(app, 1280, 720);
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Intranet');
    await ongletProjet(page, 'Tableau de bord', { exact: true });
    const avancement = page.locator('[data-cockpit="avancement"]');
    await expect(avancement).toContainText('1 terminé sur 7');
    await expect(page.getByTestId('avancement-total')).toHaveCount(0); // un seul type suivi : pas de total qui répète
    await expect(page.getByTestId('avancement-detail')).not.toHaveAttribute('open', '');
    await expect(page.locator('[data-measure="termines"]')).toBeHidden();
    await expect(page.locator('[data-cockpit="retards"]')).toContainText('Action 1');
    await expect(page.locator('[data-cockpit="prochaine-action"]')).toContainText('Action 2');
    await expect(page.locator('[data-cockpit="prochaine-action"]')).not.toContainText('Action 1');
    const ecrans = await page.locator('main.content').evaluate((el) => {
      const e = el as unknown as { scrollHeight: number; clientHeight: number };
      return e.scrollHeight / e.clientHeight;
    });
    console.log(`ERG-11 : tableau de bord = ${ecrans.toFixed(2)} hauteur(s) d’écran en 1280 × 720`);
    expect(ecrans).toBeLessThan(1.6); // 3,3 au 21/12 avant la tranche
    await expect(page.getByTestId('cockpit-voir-detail')).not.toHaveAttribute('open', '');
    await expect(page.locator('[data-cockpit="meteo"]')).toBeHidden();
    await shot(page, 'audit2112-nav-05-tableau-de-bord-1280');
    await fenetre(app, 1366, 768);
    await ouvrirProjet(page, 'Refonte');

    // --- Fiche d'une action (NOV-17, ERG-03, ERG-07, NOV-10 points 3 et 4, NOV-19, ERG-05).
    await ongletProjet(page, 'Actions', { exact: true });
    await page.locator('.project-header .create-group').getByRole('button', { name: '+ Action' }).click();
    const fiche = page.getByRole('dialog');
    await expect(fiche.getByTestId('item-submit-why')).toHaveText('Remplissez « Titre »');
    await expect(fiche.getByRole('button', { name: 'Créer' })).toBeDisabled();
    // Responsable et Échéance juste sous le Titre, avant la description.
    const ordre = await fiche.locator('#item-title, #item-f-responsable, #item-f-echeance, #item-f-description').evaluateAll((els) => els.map((e) => (e as unknown as { id: string }).id));
    expect(ordre.slice(0, 3)).toEqual(['item-title', 'item-f-responsable', 'item-f-echeance']);
    // Barre de mise en forme : cachée tant qu'on n'écrit pas dans la description.
    await expect(fiche.locator('.rich-editor-bar')).toBeHidden();
    await fiche.locator('#item-f-description [contenteditable="true"]').click();
    await expect(fiche.locator('.rich-editor-bar')).toBeVisible();
    await fiche.getByLabel('Titre').fill('Demander trois devis');
    await expect(fiche.getByTestId('item-submit-why')).toHaveCount(0);
    await fiche.getByRole('button', { name: 'Créer' }).click();
    await expect(page.locator('.toasts')).toContainText('« Demander trois devis » créé');
    await page.getByRole('button', { name: /Demander trois devis/ }).first().click();
    const ouverte = page.getByRole('dialog');
    await expect(ouverte.getByTestId('item-save-state')).toHaveText('Chaque champ s’enregistre quand vous le quittez.');
    await expect(ouverte.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0); // D-478
    await expect(ouverte.getByTestId('item-more')).not.toHaveAttribute('open', '');
    await shot(page, 'audit2112-nav-06-fiche-action');
    await ouverte.getByRole('button', { name: 'Supprimer' }).click();
    await page.getByRole('dialog', { name: 'Supprimer cet élément ?' }).getByRole('button', { name: 'Supprimer l’élément' }).click();
    const avis = page.locator('.toast', { hasText: '« Demander trois devis » est dans la corbeille' });
    await expect(avis).toBeVisible();
    await expect(avis.getByRole('button', { name: 'Voir les éléments supprimés' })).toBeVisible();
    await avis.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.locator('.toasts')).toContainText('« Demander trois devis » est restauré');

    // --- NOV-19 : « Éléments supprimés » sous le menu du projet.
    await page.getByTestId('project-menu-trash').click();
    await expect(page.locator('[data-tab="tab:trash"][aria-current="page"]')).toBeVisible();
  } finally {
    await app.close();
  }
});
