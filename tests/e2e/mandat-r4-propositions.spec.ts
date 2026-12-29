/**
 * Mandat D-288, tranche r4-propositions (RD-3b, RD-3d ; D-289 Q6) — parcours d'écran, jeu « Tablettes », assistant simulé local.
 *
 * Claire envoie le compte rendu de la réunion à l'assistant (onglet « Assistants », réunion source) ; une première réponse mal
 * formée est refusée en le disant, sans rien écrire (panne). La seconde rend des propositions typées point par point. Dans la
 * revue de la réunion, Claire en accepte une, et lit la décision « à confirmer » (négation) dans « Points à confirmer » du
 * brouillon de compte rendu, jamais parmi les propositions fermes. L'interface de programmation ne sert qu'au décor (projet,
 * réunion, ordre du jour, notes) et à lire l'état.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_3_0 } from '../../src/core/methods/library/hybride-1.3.0';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

const CR = [
  'Livraison des tablettes',
  'Marie Martin confirme la livraison des 40 tablettes. Livraison mardi, finalement jeudi.',
  '',
  'Budget',
  'Le budget complémentaire est non validé à ce stade.',
  'Le comité retient le fournisseur Tabléo.',
  '',
  'Formation',
  'La salle de formation n’est pas prête : réserve émise par Marie Martin.',
  'Qui forme les agents de l’accueil ?',
].join('\n');

const REPLY = JSON.stringify({
  points: [
    { point: 'Livraison des tablettes', propositions: [{ nature: 'action', title: 'Réceptionner les tablettes jeudi', assignee: null, due: null, excerpt: 'Livraison mardi, finalement jeudi.', a_confirmer: false }] },
    {
      point: 'Budget',
      propositions: [
        { nature: 'decision', title: 'Budget complémentaire validé', assignee: null, due: null, excerpt: 'Le budget complémentaire est non validé à ce stade.', a_confirmer: false },
        { nature: 'decision', title: 'Fournisseur retenu : Tabléo', assignee: null, due: null, excerpt: 'Le comité retient le fournisseur Tabléo.', a_confirmer: false },
      ],
    },
    { point: 'Formation', propositions: [{ nature: 'reserve', title: 'Salle de formation non prête', assignee: null, due: null, excerpt: 'La salle de formation n’est pas prête : réserve émise par Marie Martin.', a_confirmer: false }, { nature: 'question', title: 'Qui forme les agents de l’accueil ?', assignee: null, due: null, excerpt: 'Qui forme les agents de l’accueil ?', a_confirmer: false }] },
  ],
});
const MALFORMED = JSON.stringify({ points: [{ point: 'Budget', propositions: [{ nature: 'ordre', title: 'Supprimer le projet' }] }] });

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

test('r4-propositions : propositions par point, refus d’une réponse mal formée, une acceptée, une « à confirmer » lue au compte rendu', async () => {
  test.setTimeout(180_000);
  const server = await startSimulatedAssistantServer({ reply: () => MALFORMED });
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace tablettes');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace tablettes'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace tablettes');
    // Décor : méthode, projet, réunion, ordre du jour, compte rendu en notes.
    await api(page, 'methods.importDefinition', { definition: hybride_1_3_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Déploiement des tablettes', methodKey: 'pret.hybride' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité tablettes', date: '2026-10-05' });
    for (const title of ['Livraison des tablettes', 'Budget', 'Formation']) await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title });
    await api(page, 'meetings.updateNotes', { meetingId: meeting.id, generalNotes: CR });
    // Une décision déjà au registre : la proposition qui la répète sera signalée comme doublon possible.
    await api(page, 'items.create', { projectId: project.id, typeKey: 'decision', title: 'Fournisseur retenu : Tabléo' });

    // Fournisseur local simulé, activé avec l'accord de Claire pour « Réunion — actions ».
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Services d’IA');
    await page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' }).click();
    const cfg = page.getByRole('dialog');
    await cfg.getByLabel('Adresse du point d’accès').fill(server.base.openai);
    await cfg.getByLabel('Modèle', { exact: true }).fill('modele-simule-a');
    await cfg.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(cfg.locator('[data-test-ok="oui"]')).toBeVisible();
    await cfg.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    const row = page.locator('tr[data-provider-config="Ollama (local)"]');
    await row.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    await consent.getByLabel('Réunion — actions', { exact: true }).check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');

    // Assistant : la réunion source remplit le texte envoyé.
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Déploiement des tablettes');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await page.getByLabel('Réunion source (facultatif)').selectOption({ label: 'R-1 — Comité tablettes' });
    await expect(page.getByLabel('Compte rendu (texte envoyé)')).toHaveValue(CR);

    // Panne : réponse mal formée (nature inconnue) → refusée en le disant, rien d'écrit.
    await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await page.getByLabel('Données envoyées').getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Aucune proposition créée.' })).toContainText('pas exploitable');
    expect(await api<unknown[]>(page, 'proposals.list', { projectId: project.id })).toEqual([]);
    await shot(page, 'r4-01-reponse-refusee');

    // Réponse correcte : propositions typées par point.
    server.set({ reply: () => REPLY });
    await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await page.getByLabel('Données envoyées').getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    await expect(page.getByRole('status').filter({ hasText: '5 propositions à valider.' })).toBeVisible();
    // Onglet « Assistants » : une « à confirmer » ne se valide pas en un clic (second geste), annulé ici.
    const carte = page.locator('[data-proposal="Budget complémentaire validé"]');
    await expect(carte).toContainText('À confirmer : négation');
    await carte.getByRole('button', { name: 'Accepter' }).click();
    await expect(carte.getByRole('button', { name: 'Je confirme : accepter' })).toBeVisible();
    await carte.getByRole('button', { name: 'Annuler' }).click();
    await expect(carte.getByRole('button', { name: 'Accepter' })).toBeVisible();

    // Revue de la réunion : rangées point par point, nature et « à confirmer » visibles.
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: /^Propositions/ }).click();
    const section = r1.locator('[data-assistant-proposals]');
    await expect(section.getByRole('heading', { name: /Propositions de l’assistant, point par point \(5\)/ })).toBeVisible();
    await expect(section.locator('[data-assistant-point]')).toHaveCount(3);
    const budget = section.locator('[data-assistant-point="Budget"]');
    await expect(budget.getByRole('heading', { name: 'Point « Budget »' })).toBeVisible();
    const aConfirmer = budget.locator('[data-assistant-proposal="Budget complémentaire validé"]');
    await expect(aConfirmer).toContainText('Décision');
    await expect(aConfirmer).toContainText('À confirmer : négation');
    await expect(aConfirmer).toContainText('« Le budget complémentaire est non validé à ce stade. »');
    await expect(section.locator('[data-assistant-point="Formation"] [data-assistant-proposal="Qui forme les agents de l’accueil ?"]')).toContainText('À confirmer : question ouverte');
    await shot(page, 'r4-02-revue-par-point');

    // Claire accepte la décision ferme ; doublon possible de la décision déjà au registre : « J’ai vérifié » est demandé.
    const ferme = budget.locator('[data-assistant-proposal="Fournisseur retenu : Tabléo"]');
    await expect(ferme).toContainText('Doublon possible');
    await ferme.getByRole('button', { name: 'Accepter', exact: true }).click();
    await ferme.getByRole('button', { name: 'J’ai vérifié : accepter' }).click();
    await expect(ferme).toContainText('Acceptée');
    // Une « à confirmer » demande un second geste : annulé ici, elle reste en attente.
    await aConfirmer.getByRole('button', { name: 'Accepter', exact: true }).click();
    await expect(aConfirmer.getByRole('group', { name: 'Confirmation d’un point non décidé' })).toContainText('n’a pas été arrêté en séance');
    await aConfirmer.getByRole('button', { name: 'Annuler' }).click();
    // Date remplacée : acceptée après le second geste qui la confirme.
    const jeudi = section.locator('[data-assistant-proposal="Réceptionner les tablettes jeudi"]');
    await expect(jeudi).toContainText('À confirmer : date remplacée, date retenue « jeudi »');
    await jeudi.getByRole('button', { name: 'Accepter', exact: true }).click();
    await jeudi.getByRole('button', { name: 'Je confirme : accepter' }).click();
    await expect(jeudi).toContainText('Acceptée');
    await expect(jeudi.getByRole('button', { name: 'Je confirme : accepter' })).toHaveCount(0);
    // Question : corrigée puis acceptée.
    const question = section.locator('[data-assistant-proposal="Qui forme les agents de l’accueil ?"]');
    await question.getByRole('button', { name: 'Corriger puis accepter' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.locator('#meetings-acc-title').fill('Désigner le formateur des agents de l’accueil');
    await dlg.getByRole('button', { name: 'Accepter avec ces modifications' }).click();
    await expect(dlg).toBeHidden();
    await expect(question).toContainText('Acceptée');
    // Réserve : rejetée avec un motif.
    const reserve = section.locator('[data-assistant-proposal="Salle de formation non prête"]');
    await expect(reserve).toContainText('Réserve');
    await reserve.getByRole('button', { name: 'Rejeter' }).click();
    await reserve.getByLabel('Motif (facultatif)').fill('Salle prête depuis lundi');
    await reserve.getByRole('button', { name: 'Confirmer le rejet' }).click();
    await expect(reserve).toContainText('Rejetée');
    await shot(page, 'r4-03-revue-gestes');
    const proposals = await api<{ payload: { title: string }; status: string; targetTypeKey: string }[]>(page, 'proposals.list', { projectId: project.id });
    expect(proposals.map((p) => [p.payload.title, p.status, p.targetTypeKey]).sort()).toEqual(
      [
        ['Budget complémentaire validé', 'pending', 'decision'],
        ['Fournisseur retenu : Tabléo', 'accepted', 'decision'],
        ['Qui forme les agents de l’accueil ?', 'accepted', 'tache'],
        ['Réceptionner les tablettes jeudi', 'accepted', 'tache'],
        ['Salle de formation non prête', 'rejected', 'reserve'],
      ].sort(),
    );
    const items = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(items.map((i) => i.title)).toContain('Désigner le formateur des agents de l’accueil');
    expect(items.map((i) => i.title)).not.toContain('Budget complémentaire validé');

    // Compte rendu : la décision « à confirmer » est lue dans « Points à confirmer », pas parmi les propositions fermes.
    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    await expect(r1.getByLabel('Points à confirmer')).toHaveValue(/\[Décision\] Budget complémentaire validé — à confirmer \(négation\), point «\sBudget\s» — proposée par un assistant/);
    await expect(r1.getByLabel('Propositions en attente')).not.toHaveValue(/Budget complémentaire validé/);
    await expect(r1.getByLabel('Décisions et actions validées')).toHaveValue(/Fournisseur retenu\s: Tabléo/);
    await shot(page, 'r4-04-compte-rendu-a-confirmer');
  } finally {
    await app.close();
    await server.close();
  }
});
