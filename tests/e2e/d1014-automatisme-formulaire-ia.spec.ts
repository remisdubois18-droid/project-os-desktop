/**
 * D-1014 à D-1016, dans l'application assemblée (serveur d'IA simulé) : un automatisme, un formulaire et un rapport décrits en une phrase, relus,
 * puis ouverts dans leur fenêtre ordinaire. Rien n'est enregistré sans la personne ; l'automatisme n'agit pas tant qu'elle ne l'active pas.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const AUTOMATISME = { nom: 'Relancer les urgences', type: 'action', quand: { quoi: 'echeance', jours: '1' }, si: [{ quoi: 'valeur', champ: 'priorite', valeur: 'Haute' }], alors: [{ quoi: 'rappel', texte: 'En retard : {titre}' }], impossible: 'Envoyer un SMS.' };
const FORMULAIRE = {
  titre: 'Signaler un risque', cree: 'risque', message: 'Merci de répondre avant vendredi.',
  questions: [
    { id: '1', question: 'Que peut-il arriver ?', sorte: 'court', va_dans: 'intitule' },
    { id: '2', question: 'Quelqu’un est-il en danger ?', sorte: 'oui-non', va_dans: 'suite' },
    { id: '3', question: 'Qu’avez-vous déjà fait ?', sorte: 'long', va_dans: 'suite', si: { question: '2', reponses: ['Oui'] } },
  ],
};
const RAPPORT = { titre: 'Retards et charge', encarts: [{ titre: 'En retard', montre: 'nombre', sur: 'items', mesures: ['late'] }, { titre: 'Travail ouvert par personne', montre: 'barres', sur: 'items', mesures: ['count'], par: 'person', avancement: ['todo', 'active'] }] };

test('décrire un automatisme, un formulaire et un rapport : relire, régler, enregistrer', async () => {
  test.setTimeout(180_000);
  const server = await startSimulatedAssistantServer({ reply: (t) => JSON.stringify(t.includes('RELANCE') ? AUTOMATISME : t.includes('DANGER') ? FORMULAIRE : RAPPORT) });
  const s = sandbox();
  const { app, page } = await launch(s);
  const dialog = page.getByRole('dialog');
  const entree = page.getByRole('button', { name: 'Décrire et laisser l’IA proposer…' });
  const sain = async (ecran: string) => {
    const v = graves((await mesurerAccessibilite(page)).violations);
    expect(v, `${ecran}\n${decrire(v)}`).toEqual([]);
  };
  const demander = async (label: string, need: string) => {
    await dialog.getByLabel(label).fill(need);
    await dialog.getByRole('button', { name: 'Voir ce qui part' }).click();
    await expect(dialog.locator('[data-sent-text]')).toContainText(need);
    await dialog.getByRole('button', { name: /^Envoyer à/ }).click();
    await expect(dialog.getByRole('heading', { name: 'Proposition à relire' })).toBeVisible();
  };
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Nom de l’Espace de travail').fill('Phrases');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Phrases'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Phrases');
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Salle', methodKey: 'builtin.simple' });
    await appelPont(page, 'items.create', { projectId, typeKey: 'action', title: 'Choisir le lieu', fields: { priorite: 'haute', echeance: '2099-01-05' } });
    await ouvrirProjet(page, 'Salle');

    // Sans service d'IA : aucun bouton de plus.
    await ongletProjet(page, 'Automatismes');
    await expect(page.getByRole('heading', { name: 'Modèles prêts' })).toBeVisible();
    await expect(entree).toHaveCount(0);
    const made = await appelPont<{ id: string }>(page, 'providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'modele-simule-a' });
    await appelPont(page, 'providers.test', { id: made.id });
    const c = await appelPont<{ id: string; rev: number }>(page, 'providers.get', { id: made.id });
    await appelPont(page, 'providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['administration'] });

    // Un automatisme.
    await entree.click();
    await demander('Que doit faire l’automatisme ?', 'RELANCE : me prévenir le lendemain d’une urgence en retard, et par SMS.');
    await expect(dialog.getByTestId('flow-proposed')).toContainText('1 jour après l’échéance d’un élément « Action », si « Priorité » est « Haute »');
    await expect(dialog).toContainText('Envoyer un SMS.');
    await shot(page, 'd1014-01-proposition');
    await sain('automatisme proposé');
    await dialog.getByRole('button', { name: 'Régler et essayer…' }).click();
    await expect(dialog.getByLabel('Actif dès l’enregistrement')).not.toBeChecked();
    // Quitter ce que l'IA a proposé se confirme.
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await dialog.getByRole('button', { name: 'Essayer sans rien changer' }).click();
    await expect(dialog).toContainText('Choisir le lieu');
    await shot(page, 'd1014-02-reglage');
    const flows = async () => (await appelPont<{ flows: { name: string; enabled: boolean }[] }>(page, 'flow.list', { projectId })).flows;
    expect(await flows()).toEqual([]);
    await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(dialog).toBeHidden();
    expect(await flows()).toMatchObject([{ name: 'Relancer les urgences', enabled: false }]);

    // Un formulaire.
    await ongletProjet(page, 'Formulaires');
    await entree.click();
    await demander('Que doit demander le formulaire ?', 'DANGER : signaler un risque.');
    await expect(dialog.locator('[data-proposed-question="Qu’avez-vous déjà fait ?"]')).toContainText('si « Quelqu’un est-il en danger ? » : Oui');
    await shot(page, 'd1015-01-proposition');
    await sain('formulaire proposé');
    await dialog.getByRole('button', { name: 'Relire dans l’éditeur…' }).click();
    await expect(dialog.getByLabel('Titre du formulaire')).toHaveValue('Signaler un risque');
    await shot(page, 'd1015-02-editeur');
    await dialog.getByRole('button', { name: 'Enregistrer le formulaire' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-form="Signaler un risque"]')).toBeVisible();

    // Un rapport : un encart écarté.
    await rubrique(page, 'Rapports');
    await entree.click();
    await demander('Que doit montrer le rapport ?', 'Les retards et le travail de chacun.');
    await dialog.getByRole('checkbox', { name: /En retard/ }).uncheck();
    await shot(page, 'd1016-01-proposition');
    await sain('rapport proposé');
    await dialog.getByRole('button', { name: 'Créer ce rapport' }).click();
    await expect(page.locator('[data-rapport="Retards et charge"]')).toBeVisible();
    // Puis d'autres encarts dans ce rapport.
    await entree.click();
    await demander('Que doit montrer le rapport ?', 'Les retards et le travail de chacun.');
    await dialog.getByRole('button', { name: 'Ajouter au rapport' }).click();
    const widgets = async () => (await appelPont<{ definition: { widgets: { id: string }[] } }[]>(page, 'portfolio.reports', undefined))[0]!.definition.widgets.map((w) => w.id);
    await expect.poll(widgets).toHaveLength(3);
    expect(new Set(await widgets()).size).toBe(3);
    await shot(page, 'd1016-02-rapport');
  } finally {
    await app.close();
    await server.close();
  }
});
