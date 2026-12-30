/**
 * Mandat D-288, tranche anon-v2 (CH-362 ; UC-03, UC-32) — parcours réel dans l'application assemblée (données fictives) :
 * Claire importe le VTT d'un COPIL (« Paul Durand » parle : ni compte ni participant), pose deux repères, génère le brouillon
 * « texte parlé » et publie la version 1. Trois jours plus tard (horloge du processus principal avancée par le harnais), elle
 * applique la règle de conservation des transcriptions depuis « Enregistrements » : la transcription est effacée. Dans un autre
 * projet, Marie Martin tient « Responsable du budget » et une absence datée nomme Luc Petit comme délégataire (posés par les
 * appels publics). « Sauvegarde et restauration » → anonymisation cochée, export en clair : ni « Paul Durand », ni « Marie
 * Martin », ni « Luc Petit » ne sont dans le fichier ; les libellés des rôles restent.
 * Panne : l'aperçu de la conservation demandé avant l'échéance ne supprime rien (« Rien ne serait supprimé maintenant. ») et
 * l'export reste un geste distinct ; la fenêtre d'enregistrement annulée n'écrit rien et n'affiche aucune erreur.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
import { deplierOutilsReunion } from './helpers/blocs-replies';
const FIX = resolve('tests/fixtures/mandat-r1-sources');
const NOTICE = { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Équipe projet', contact: 'Claire', other: '' };
const PSEUDO = /^Personne \d+$/;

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

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

async function stubSave(app: ElectronApplication, save: string | null): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => (p === null ? { canceled: true, filePath: undefined } : { canceled: false, filePath: p });
  }, save);
}

/** Le temps passe : l'horloge du processus principal (celle du service) avance de `days` jours. Harnais seulement. */
/**
 * Horloge avancée de `days` jours dans le processus principal et dans celui de la partie locale (US-017) : le décalage est écrit
 * dans le fichier lu par `helpers/horloge-decalee.cjs`, chargé dans la partie locale par `PROJECT_OS_E2E_BACKEND_REQUIRE`.
 */
async function avancer(clockFile: string, days: number): Promise<void> {
  writeFileSync(clockFile, String(days * 86_400_000));
  await new Promise((r) => setTimeout(r, 300));
}

function methodeRoles(): MethodDefinition {
  const d = structuredClone(phasesMethod) as unknown as Record<string, any>;
  Object.assign(d, { key: 'user.anon_v2_e2e', version: '1.0.0', name: 'Aménagement (rôles)', formatVersion: 2 });
  d.projectRoles = [
    { key: 'resp_budget', label: 'Responsable du budget' },
    { key: 'suppleant', label: 'Suppléant' },
  ];
  const point = { id: 'pt_arbitrage', label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] };
  d.phases = d.phases.map((ph: Record<string, unknown>, i: number) => (i === 0 ? { ...ph, points: [point] } : ph));
  return d as unknown as MethodDefinition;
}

interface Dump {
  name: string;
  rows: Record<string, unknown>[];
}

test('COPIL publié, transcription effacée par la conservation, rôles du projet : export anonymisé sans aucun de ces noms', async () => {
  const s = sandbox();
  mkdirSync(join(s.root, 'recus'), { recursive: true });
  mkdirSync(join(s.root, 'sorties'), { recursive: true });
  const vtt = join(s.root, 'recus', 'copil-partenaire.vtt');
  copyFileSync(join(FIX, 'copil-partenaire.vtt'), vtt);
  // Horloge décalable (US-017) : l'aiguillage d'essai est ignoré par l'application installée.
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée (aiguillage d’essai ignoré)');
  const clockFile = join(s.root, 'decalage-horloge.txt');
  writeFileSync(clockFile, '0');
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clockFile } });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace partenaire');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace partenaire'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partenaire');
    if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
    // Rôles du projet (j4a) : Marie Martin, Luc Petit, absence datée de Marie qui nomme Luc.
    const m = methodeRoles();
    await api(page, 'methods.createDraft', { key: m.key, version: '1.0.0', name: m.name, definition: m });
    await api(page, 'methods.publish', { key: m.key, version: '1.0.0' });
    const square = await api<{ id: string }>(page, 'projects.create', { name: 'Square des Tilleuls', methodKey: m.key });
    await api(page, 'phases.assignRole', { projectId: square.id, roleKey: 'resp_budget', person: 'Marie Martin' });
    await api(page, 'phases.assignRole', { projectId: square.id, roleKey: 'suppleant', person: 'Luc Petit' });
    await api(page, 'phases.assignRole', {
      projectId: square.id,
      roleKey: 'resp_budget',
      person: 'Marie Martin',
      absence: { from: '2026-12-10', to: '2026-12-20', holder: { person: 'Marie Martin', accountId: null }, delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }] },
    });
    // Réunion du partenaire (participante : Chloé Garnier ; Paul Durand n'est que dans la transcription).
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'COPIL du partenaire', date: '2026-12-08' });
    await api(page, 'meetings.addParticipant', { meetingId: meeting.id, name: 'Chloé Garnier', attendance: 'present' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Ouverture' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });

    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Partenariat');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await panel.getByRole('button', { name: 'Importer une transcription…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Importer une transcription' });
    await stubOpenDialog(app, vtt);
    await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
    await dialog.getByLabel('Plateforme').fill('Teams');
    await dialog.getByLabel('Autorisée par').fill('Direction de projet');
    await dialog.getByLabel('Date de l’autorisation').fill('2026-12-08');
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const mode = r1.locator('[data-minutes-mode]');
    await mode.getByLabel('Le texte parlé').click();
    const spoken = mode.locator('[data-spoken]');
    await spoken.getByRole('button', { name: 'Un point commence ici' }).first().click();
    await spoken.getByRole('button', { name: '1. Ouverture' }).click();
    await spoken.getByRole('button', { name: 'Un point commence ici' }).nth(1).click();
    await spoken.getByRole('button', { name: '2. Budget' }).click();
    await expect(spoken.locator('[data-marks-summary]')).toHaveText('2 points sur 2 ont un repère.');
    await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Paul Durand\s: Le budget révisé est prêt\./);
    await r1.getByRole('button', { name: 'Valider le compte rendu' }).click();
    await expect(r1.locator('[data-publish-info]')).toContainText('La version 1 est publiée');

    // Conservation des transcriptions : règle d'un jour.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Enregistrements');
    await autresGestes(page, 'Réglages : notice et conservation');
    const rule = page.locator('[data-retention="transcript"]');
    await rule.getByLabel('Durée (jours) — vide : aucune règle').fill('1');
    await rule.getByLabel('Justification (finalité)').fill('Transcription utile jusqu’au compte rendu');
    await rule.getByRole('button', { name: 'Enregistrer la règle' }).click();
    await expect(page.locator('[data-retention="transcript"]')).toContainText('1 jour après le compte rendu — « Transcription utile jusqu’au compte rendu »');
    // Panne (donnée pas encore échue) : l'aperçu ne propose rien à supprimer.
    await page.locator('[data-retention="transcript"]').getByRole('button', { name: 'Aperçu de ce qui serait supprimé' }).click();
    await expect(page.getByLabel('Aperçu de la conservation : Transcriptions')).toContainText('Rien ne serait supprimé maintenant.');
    // Trois jours plus tard : la règle s'applique.
    await avancer(clockFile, 3);
    await page.locator('[data-retention="transcript"]').getByRole('button', { name: 'Aperçu de ce qui serait supprimé' }).click();
    const apply = page.locator('[data-retention="transcript"]').getByRole('button', { name: /^Appliquer la règle \(1 élément\)$/ });
    await apply.click();
    await expect(page.locator('[data-retention="transcript"]')).toContainText('1 élément supprimé.');

    // Export anonymisé par l'écran de sauvegarde.
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    await page.getByRole('checkbox', { name: /Anonymiser les données des autres personnes/ }).check();
    await page.getByRole('radio', { name: /En clair/ }).check();
    const out = join(s.root, 'sorties', 'export-anonyme.json');
    // Panne : fenêtre d'enregistrement annulée → rien n'est écrit, aucune erreur.
    await stubSave(app, null);
    await page.getByRole('button', { name: 'Exporter les données en clair…' }).click();
    await page.getByRole('dialog', { name: 'Exporter en clair ?' }).getByRole('button', { name: 'Exporter en clair' }).click();
    await expect(page.getByRole('dialog', { name: 'Exporter en clair ?' })).toHaveCount(0);
    await page.waitForTimeout(500); // attente voulue : vérification négative : fenêtre annulée, rien n'est écrit
    expect(existsSync(out)).toBe(false);
    await expect(page.locator('.banner-error, [role="alert"]')).toHaveCount(0);
    await stubSave(app, out);
    await page.getByRole('button', { name: 'Exporter les données en clair…' }).click();
    await page.getByRole('dialog', { name: 'Exporter en clair ?' }).getByRole('button', { name: 'Exporter en clair' }).click();
    await expect(page.getByText('Données exportées (en clair) (autres personnes anonymisées)')).toBeVisible();
    await shot(page, 'anon-v2-01-export');

    const raw = readFileSync(out, 'utf8');
    for (const mot of ['Paul Durand', 'Durand', 'Marie Martin', 'Luc Petit', 'Chloé Garnier']) expect(raw, mot).not.toContain(mot);
    const doc = JSON.parse(raw) as { anonymized?: boolean; tables: Dump[] };
    expect(doc.anonymized).toBe(true);
    const table = (n: string) => doc.tables.find((t) => t.name === n)!;
    // La transcription est vide : les intervenants viennent de la liste gardée avec le compte rendu.
    for (const r of table('recording_transcripts').rows) expect(r.segments).toBe('[]');
    const kept = (n: string) => table(n).rows.map((r) => (JSON.parse(r.speakers as string) as { speaker: string }[]).map((x) => x.speaker));
    const [[marieSpk, paul]] = kept('meeting_minutes_drafts') as [string[]];
    expect(paul).toMatch(PSEUDO);
    expect(marieSpk).toMatch(PSEUDO);
    expect(kept('meeting_minutes')).toEqual([[marieSpk, paul]]);
    const faitsOf = (r: Record<string, unknown>) => (JSON.parse(r.sections as string) as { key: string; body: string }[]).find((x) => x.key === 'faits')!.body;
    expect(faitsOf(table('meeting_minutes_drafts').rows[0]!)).toContain(`${paul} : Le budget révisé est prêt.`);
    expect(faitsOf(table('meeting_minutes').rows[0]!)).toContain(`${paul} : Le budget révisé est prêt.`);
    // Rôles : libellés gardés, titulaire et délégataire remplacés.
    expect(raw).toContain('Rôle « Responsable du budget » : absence de Personne ');
    expect(raw).toMatch(/délégataire prévu\s: Personne \d+ \(«\sSuppléant\s»\)/);
  } finally {
    await app.close();
  }
});
