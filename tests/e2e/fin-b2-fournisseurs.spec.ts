/**
 * FIN-B2 (D-214) — UC-40 et UC-41, la règle des fournisseurs et des assistants dans l'application assemblée, contre le
 * serveur simulé (aucun réseau extérieur) : un poste sans fournisseur fait tout le travail essentiel ; **aucune requête
 * ne part** tant que la connexion n'est ni testée ni activée après accord, ni après modification, désactivation ou retrait
 * de l'accord de l'assistant ; chaque refus est constaté au serveur de l'application ET au compteur du serveur simulé.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox } from './app';
import { call, ok, refused } from './helpers/fin-b2-api';
import { ongletsProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

interface Config { id: string; rev: number; enabled: boolean; consent: { assistants?: string[] } | null; lastTest: { ok?: boolean } | null }
interface Preview { fingerprint: string }
const TEXT = 'Comité du lundi : Alice envoie le compte rendu avant le 5 octobre.';

test('UC-40, UC-41 : essentiel intact sans fournisseur ; aucun appel sans test, accord, activation ni assistant accordé', async () => {
  test.setTimeout(180_000);
  const server = await startSimulatedAssistantServer();
  /** Ce qui part vers le modèle ; le lieu du modèle est redemandé avant chaque envoi, sans texte de la personne (D-1485). */
  const envois = () => server.requests.filter((r) => r.method === 'POST' && !r.path.endsWith('/api/show')).length;
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Sans IA');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'SansIA'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Sans IA');

    // (a) Poste neuf, sans aucun fournisseur : le travail essentiel se fait, aucun assistant n'est proposé.
    const project = await ok<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const item = await ok<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action sans IA' });
    await ok(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-10-01' });
    expect(await ok<unknown[]>(page, 'providers.list', {})).toEqual([]);
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await expect(page.getByRole('heading', { level: 1, name: 'Refonte intranet' })).toBeVisible();
    await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Assistant IA');
    // Sans connexion, aucun envoi n'est possible : refus du serveur de l'application.
    const fake = { configId: item.id, projectId: project.id, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: TEXT };
    await refused(page, 'providers.preview', fake);
    await refused(page, 'providers.run', { ...fake, fingerprint: 'x'.repeat(16) });
    expect(server.requests).toHaveLength(0);

    // (b) Créer et régler une connexion n'appelle rien ; l'activer sans test réussi est refusé.
    const cfg = await ok<Config>(page, 'providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'modele-simule-a' });
    expect(cfg.enabled).toBe(false);
    expect(cfg.consent).toBeNull();
    const edited = await ok<Config>(page, 'providers.update', { id: cfg.id, rev: cfg.rev, label: 'Assistant local simulé' });
    expect(server.requests).toHaveLength(0);
    const noTest = await refused(page, 'providers.enable', { id: edited.id, rev: edited.rev, consent: true });
    expect(noTest.code).toBe('VALIDATION');
    expect(JSON.stringify(noTest.details)).toMatch(/test/i);
    const input = { configId: edited.id, projectId: project.id, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: TEXT };
    await refused(page, 'providers.preview', input);
    expect(server.requests).toHaveLength(0);

    // (c) Le test de connexion est le seul appel (demandé explicitement) ; l'accord n'est jamais implicite.
    await ok(page, 'providers.test', { id: edited.id });
    const afterTest = server.requests.length;
    const sent = envois();
    expect(afterTest).toBeGreaterThan(0);
    expect(server.requests.every((r) => r.method === 'GET' || r.body.includes('Test de connexion'))).toBe(true);
    const tested = await ok<Config>(page, 'providers.get', { id: edited.id });
    // `consent` est un « vrai » littéral : refus de la validation d'entrée, sans effet.
    await refused(page, 'providers.enable', { id: tested.id, rev: tested.rev, consent: false });
    await refused(page, 'providers.enable', { id: tested.id, rev: tested.rev, consent: true, assistants: [] });
    await refused(page, 'providers.preview', input);
    expect(server.requests).toHaveLength(afterTest);

    // (g) Accord limité à l'assistant « Projet » : « Réunion — actions » reste refusé, sans appel.
    const projectOnly = await ok<Config>(page, 'providers.enable', { id: tested.id, rev: tested.rev, consent: true, assistants: ['project'] });
    expect(projectOnly.consent?.assistants).toEqual(['project']);
    await refused(page, 'providers.preview', input);
    expect(server.requests).toHaveLength(afterTest);

    // Accord complet : l'aperçu n'envoie rien ; l'envoi exige l'empreinte exacte de l'aperçu.
    await ok(page, 'providers.disable', { id: projectOnly.id, rev: projectOnly.rev });
    const reTested = await ok<Config>(page, 'providers.get', { id: projectOnly.id });
    const enabled = await ok<Config>(page, 'providers.enable', { id: reTested.id, rev: reTested.rev, consent: true, assistants: ['meeting-actions'] });
    const preview = await ok<Preview>(page, 'providers.preview', input);
    expect(server.requests).toHaveLength(afterTest);
    await refused(page, 'providers.run', { ...input, fingerprint: `${preview.fingerprint}x` });
    await refused(page, 'providers.run', { ...input, text: `${TEXT} (modifié après l’aperçu)`, fingerprint: preview.fingerprint });
    expect(server.requests).toHaveLength(afterTest);
    const run = await call<{ proposals?: unknown[] }>(page, 'providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(run.ok, run.message).toBe(true);
    expect(envois()).toBe(sent + 1);
    // Une proposition seulement : aucun objet n'est créé par l'assistant.
    expect((await ok<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title).sort()).toEqual(['Action sans IA', 'Comité']);

    // (e) Un changement d'adresse ou de modèle désactive la connexion : plus d'envoi tant qu'elle n'est pas retestée et reconsentie.
    const changed = await ok<Config>(page, 'providers.update', { id: enabled.id, rev: enabled.rev, model: 'modele-simule-b' });
    expect(enabled.enabled).toBe(true);
    expect(enabled.consent?.assistants).toEqual(['meeting-actions']);
    expect(changed.enabled).toBe(false);
    await refused(page, 'providers.preview', input);
    const retest = await ok<Config>(page, 'providers.get', { id: changed.id });
    await refused(page, 'providers.enable', { id: retest.id, rev: retest.rev, consent: true });
    expect(envois()).toBe(sent + 1);

    // (f) Désactivation et retrait : plus aucun envoi ; les données du projet restent, l'essentiel continue.
    await ok(page, 'providers.test', { id: retest.id });
    const retested = await ok<Config>(page, 'providers.get', { id: retest.id });
    const on = await ok<Config>(page, 'providers.enable', { id: retested.id, rev: retested.rev, consent: true });
    const before = server.requests.length;
    const off = await ok<Config>(page, 'providers.disable', { id: on.id, rev: on.rev });
    await refused(page, 'providers.preview', input);
    expect(off.enabled).toBe(false);
    await ok(page, 'providers.archive', { id: off.id, rev: off.rev });
    await refused(page, 'providers.preview', input);
    expect(server.requests).toHaveLength(before);
    await ok(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action après retrait' });
    expect((await ok<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title).sort()).toEqual(['Action après retrait', 'Action sans IA', 'Comité']);

    // Relance : toujours aucune connexion active, aucun envoi, onglet « Assistants » absent.
    await app.close();
    ({ app, page } = await launch(s));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Sans IA');
    expect((await ok<Config[]>(page, 'providers.list', {})).filter((c) => c.enabled)).toEqual([]);
    await refused(page, 'providers.preview', input);
    expect(server.requests).toHaveLength(before);
  } finally {
    await app.close().catch(() => undefined);
    await server.close();
  }
});
