/**
 * FIN-B2 (D-214) — UC-38, extension à code isolé, joué dans l'application assemblée avec l'environnement isolé
 * **réellement actif** : installation d'une extension signée par l'écran, accord de la lecture avec sa portée, exécution
 * qui rend un résultat, refus (tracés, rien ne sort) de tout ce qui n'est pas accordé (projet voisin, autre type,
 * écriture, secret), exécution bornée (boucle arrêtée à la durée maximale), retrait de l'accord (refus ensuite),
 * application restée utilisable.
 *
 * Le bac à sable exige un utilisateur non root (Electron refuse sinon de l'activer). Sous root, le premier essai relance
 * ce même fichier sous `POS_E2E_SANDBOX_USER` (par exemple `ubuntu`) ; sans cette variable, il est sauté en le disant :
 * l'échec explicite sans isolation reste prouvé par `extensions-code.spec.ts` et `extensions-host.spec.ts`.
 * Linux seulement : Windows et macOS restent désactivés (décision SEC-2d).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { sandbox, autoriserExtensionsNonSignees } from './app';
import { launchIsolated } from './helpers/fin-b2-lancement';
import { rubrique } from './helpers/espaces';

const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
const nav = (page: Page, name: string) => rubrique(page, name);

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

test('relance sous un utilisateur non root (bac à sable possible)', async () => {
  test.skip(!isRoot || process.platform !== 'linux', 'déjà non root, ou plateforme sans bac à sable activé : le parcours suivant s’en charge');
  const user = process.env.POS_E2E_SANDBOX_USER;
  test.skip(!user, 'POS_E2E_SANDBOX_USER non défini : le parcours isolé réel n’est pas joué (échec explicite prouvé ailleurs) — à définir, par exemple ubuntu');
  test.setTimeout(300_000);
  const tmp = mkdtempSync(join(tmpdir(), 'pos-finb2-'));
  chmodSync(tmp, 0o1777);
  try {
    const here = resolve('.');
    const r = spawnSync(
      'su',
      [user!, '-s', '/bin/bash', '-c', `cd ${here} && HOME=$(getent passwd ${user} | cut -d: -f6) TMPDIR=${tmp} POS_FINB2_CHILD=1 xvfb-run -a npx playwright test tests/e2e/fin-b2-extension-isolee.spec.ts --reporter=line --output=${tmp}/out`],
      { encoding: 'utf8', timeout: 280_000 },
    );
    expect(r.status, `${r.stdout}\n${r.stderr}`.slice(-4000)).toBe(0);
    expect(r.stdout, 'le parcours isolé doit avoir été joué, non sauté').toMatch(/1 passed/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('UC-38 : extension à code isolé — installation, accord, exécution, refus, borne, retrait', async () => {
  test.skip(isRoot || process.platform !== 'linux', 'bac à sable impossible sous root ou hors Linux : voir l’essai de relance');
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launchIsolated(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Extensions isolées');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Isolees'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await autoriserExtensionsNonSignees(page);
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Extensions isolées');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet accordé', methodKey: 'builtin.simple' });
    const neighbour = await api<{ id: string }>(page, 'projects.create', { name: 'Projet voisin', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action accordée' });
    await api(page, 'items.create', { projectId: neighbour.id, typeKey: 'action', title: 'Action voisine SECRETE' });

    // Isolation vérifiée par l'application elle-même (sans `--no-sandbox`).
    const iso = await api<{ available: boolean; reason: string }>(page, 'extensions.isolation', {});
    expect(iso.available, iso.reason).toBe(true);

    // Installation par l'écran : signature, accord explicite de la lecture et de sa portée.
    const code = `
      const results = {};
      const attempt = async (name, capability, params) => {
        try { results[name] = { ok: true, n: (await pos.call(capability, params)).length ?? 1 }; }
        catch (e) { results[name] = { ok: false, code: e.code }; }
      };
      await attempt('accorde', 'items.list', { projectId: input.projectId });
      await attempt('voisin', 'items.list', { projectId: '${neighbour.id}' });
      await attempt('autreType', 'items.list', { projectId: input.projectId, typeKeys: ['decision'] });
      await attempt('ecriture', 'items.create', { projectId: input.projectId, typeKey: 'action', title: 'intrusion' });
      await attempt('secret', 'secrets.get', { key: 'providers/openai' });
      return results;`;
    const signed = buildCodeExtension(join(s.root, 'lecture.posext'), code, { sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' } });
    await nav(page, 'Extensions');
    await stubOpenDialog(app, signed);
    await page.getByRole('button', { name: 'Installer une extension…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Parcourir…' }).click();
    // D-378 (SEC-N16) : une clé jamais approuvée est un « éditeur non reconnu », nom déclaré non prouvé (politique de
    // l'espace abaissée pour l'essai : l'approbation de la clé n'est pas exigée ici, d378-editeur-non-reconnu la couvre).
    await expect(dialog.getByLabel('Rapport d’inspection')).toContainText('éditeur non reconnu (nom déclaré par le paquet, non prouvé : « Éditeur de démonstration »)');
    const consent = dialog.getByLabel('Accord des permissions');
    await consent.getByLabel(/Accorder « Lire des données »/).check();
    await consent.getByLabel('Portée').selectOption({ label: 'Un type d’objet' });
    await consent.getByLabel('Projet').selectOption({ label: 'Projet accordé' });
    await consent.getByLabel('Type d’objet').fill('action');
    await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const detail = page.getByRole('region', { name: 'Extension Lecture d’un projet (exemple)' });
    const panel = detail.getByRole('region', { name: 'Exécution isolée' });
    await expect(panel.getByLabel('Environnement isolé')).not.toContainText('Aucun environnement isolé vérifié');

    // Exécution par l'écran : un résultat ; l'accordé passe, tout le reste est refusé.
    await panel.getByLabel('Projet transmis au code').selectOption({ label: 'Projet accordé' });
    await panel.getByRole('button', { name: 'Exécuter' }).click();
    const result = panel.getByLabel('Résultat de l’exécution');
    await expect(result).toBeVisible({ timeout: 60_000 });
    await expect(panel.getByLabel('Échec de l’exécution')).toHaveCount(0);
    const text = (await result.textContent()) ?? '';
    expect(text).toContain('accorde');
    expect(text).not.toContain('SECRETE');
    expect(text).not.toContain('intrusion');
    const runs = await api<{ runs: { outcome: string; calls: number; refused: number }[]; calls: { capability: string; allowed: boolean; code: string | null }[] }>(page, 'extensions.activity', { id: 'exemple.lecture' });
    expect(runs.runs[0]).toMatchObject({ outcome: 'completed', calls: 1, refused: 4 });
    expect(runs.calls.filter((c) => c.allowed).map((c) => c.capability)).toEqual(['items.list']);
    expect(runs.calls.filter((c) => !c.allowed)).toHaveLength(4);
    // Rien d'écrit, rien de lu ailleurs : l'écriture tentée n'a créé aucun objet.
    const titles = (await api<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title);
    expect(titles).toEqual(['Action accordée']);

    // Exécution bornée : une boucle infinie est arrêtée à la durée maximale ; l'application reste utilisable.
    const loop = buildCodeExtension(join(s.root, 'boucle.posext'), 'for (;;) {}', { id: 'exemple.boucle', name: 'Boucle sans fin (exemple)', sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' } });
    const inspected = await api<{ checksum: string }>(page, 'extensions.inspect', { path: loop });
    await api(page, 'extensions.install', { path: loop, checksum: inspected.checksum, grants: [] });
    const t0 = Date.now();
    const stopped = await api<{ run: { outcome: string; message: string }; result: unknown }>(page, 'extensions.run', { id: 'exemple.boucle', input: { projectId: project.id } }).catch((e: Error) => ({ error: e.message }));
    const waited = Date.now() - t0;
    if ('error' in stopped) throw new Error(`boucle : ${stopped.error}`);
    expect(stopped.run.outcome).toBe('limit');
    expect(stopped.result).toBeNull();
    expect(stopped.run.message).toMatch(/Durée maximale dépassée/);
    expect(waited, `boucle arrêtée après ${waited} ms`).toBeLessThan(30_000);
    expect((await api<unknown[]>(page, 'projects.list', {})).length).toBe(2);

    // Retrait de l'accord : plus rien n'est lu, refus tracé.
    const ext = await api<{ grants: { id: string; revokedAt: string | null }[] }>(page, 'extensions.get', { id: 'exemple.lecture' });
    await api(page, 'extensions.revoke', { id: 'exemple.lecture', grantId: ext.grants.find((g) => g.revokedAt === null)!.id, reason: 'essai' });
    const after = await api<{ run: { outcome: string; calls: number; refused: number }; result: unknown }>(page, 'extensions.run', { id: 'exemple.lecture', input: { projectId: project.id } });
    // Sans aucun accord : l'exécution se termine, mais les cinq appels sont refusés et aucun n'est accepté.
    expect(after.run).toMatchObject({ outcome: 'completed', calls: 0, refused: 5 });
    expect(JSON.stringify(after.result)).not.toContain('SECRETE');
  } finally {
    await app.close();
  }
});
