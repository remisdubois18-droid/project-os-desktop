/**
 * Chantier N, mission 3 (ADR-N8) dans l'application assemblée : panneau d'extension dans l'accueil de l'espace
 * (emplacement P3-7). Cadre rendu par l'application (nom, identifiant, « non vérifiée » ou éditeur vérifié, « contenu
 * fourni par l'extension ») ; rien avant « Afficher » ; dans le Cloud (root, `--no-sandbox`) l'exécution échoue
 * explicitement et rien n'est affiché que l'issue (T14). Le parcours positif est dans `extensions-host.spec.ts`.
 *
 * Plateforme (REV-IA-5 a, SEC-6) : là où la règle du produit désactive les extensions à code
 * (`codeExtensionsDisabledMessage`, `src/core/extensions/platform.ts` ; Windows, macOS), l'application refuse de les
 * installer (vérifié ici par le pont). L'espace est alors préparé AVANT le lancement par le backend réel avec le DOUBLE DE
 * TEST de l'hôte (`FakeHost`, plateforme « linux », aucune isolation ; motif d'`extensions-applied.spec.ts`), puis
 * ouvert dans l'application : même cadre, « Afficher » désactivé et refus de la plateforme dit d'emblée, sans aucun clic
 * ni aucune exécution.
 */
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { STATION_ID_FILE } from '../../src/backend/workspace/lock';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv } from '../helpers/backend';
import { autoriserExtensionsNonSignees, launch, reglagesDuPoste, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

/** Refus de la règle du produit pour ce poste, ou `null` là où le code est admis (Linux). */
const codeRefusal = codeExtensionsDisabledMessage(process.platform);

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

/** Appel au pont dont l'enveloppe est rendue telle quelle (refus attendus). */
async function invoke(page: Page, method: string, params: unknown): Promise<{ ok: boolean; error?: { code: string; message: string } }> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      return r.ok ? { ok: true } : { ok: false, error: { code: r.error.code, message: r.error.message } };
    },
    [method, params] as const,
  );
}

test('panneau d’extension dans l’accueil : cadre de l’application, rien avant « Afficher », échec explicite sans isolation', async () => {
  const s = sandbox();
  const ext = buildCodeExtension(join(s.root, 'panneau.posext'), "await pos.call('ui.render', { blocks: [{ kind: 'heading', text: 'Suivi' }] }); return 1;", {
    id: 'exemple.panneau',
    name: 'Panneau <b>démo</b>',
    permissions: ['ui.panel'],
    sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' },
  });
  const directory = join(s.workspaces, 'Panneaux');
  const grants = [{ permission: 'ui.panel', scope: { kind: 'workspace' } }];
  if (codeRefusal !== null) {
    // Préparation hors de l'application (le code y est refusé à l'installation) ; réglages dans le bac à sable `s`.
    const env = testEnv();
    const backend = env.makeApp({ settingsDir: join(s.root, 'preparation'), defaultWorkspacesDir: s.workspaces, defaultUserName: 'Préparation' });
    registerExtensionHost(backend, new FakeHost());
    await backend.call('workspace.create', { directory, name: 'Panneaux', password: 'essai-chiffrement', rememberOnStation: true });
    await backend.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // extension de test non signée (D-350)
    const prepared = await backend.call('extensions.inspect', { path: ext });
    // SEC-N16, D-378 : « éditeur vérifié » seulement pour une clé approuvée dans l'espace.
    await backend.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [{ fingerprint: prepared.signature.fingerprint!, name: 'Éditeur de démonstration' }] });
    await backend.call('extensions.install', { path: ext, checksum: prepared.checksum, grants: [{ permission: 'ui.panel', scope: { kind: 'workspace' } }] });
    env.cleanup();
    // Un accord ne vaut que sur le poste où il a été donné : le poste de la préparation est celui qui ouvre ensuite l'espace.
    mkdirSync(reglagesDuPoste(s), { recursive: true });
    copyFileSync(join(s.root, 'preparation', STATION_ID_FILE), join(reglagesDuPoste(s), STATION_ID_FILE));
  }
  const { app, page } = await launch(s);
  if (codeRefusal === null) {
    await page.getByLabel('Nom de l’Espace de travail').fill('Panneaux');
    await page.getByLabel('Dossier de l’Espace de travail').fill(directory);
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await autoriserExtensionsNonSignees(page);
    const i = await api<{ checksum: string; signature: { fingerprint: string } }>(page, 'extensions.inspect', { path: ext });
    // SEC-N16, D-378 : « éditeur vérifié » seulement pour une clé approuvée dans l'espace.
    await api(page, 'extensions.setPolicy', { requireSignature: false, approvedPublishers: [{ fingerprint: i.signature.fingerprint, name: 'Éditeur de démonstration' }] });
    await api(page, 'extensions.install', { path: ext, checksum: i.checksum, grants });
  } else {
    await page.getByLabel('Chemin d’un Espace de travail existant').fill(directory);
    await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    // Espace préparé sous d'autres réglages (D-315) : son mot de passe est demandé une fois sur ce poste.
    await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
    await page.locator('[data-workspace-key-prompt]').getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    // L'application refuse d'installer une extension de panneau (ici une seconde, distincte) : `UNSUPPORTED`, texte de la règle.
    const other = buildCodeExtension(join(s.root, 'panneau-b.posext'), 'return 1;', { id: 'exemple.panneau_b', name: 'Panneau B', permissions: ['ui.panel'], sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' } });
    const ib = await api<{ checksum: string; installable: boolean }>(page, 'extensions.inspect', { path: other });
    expect(ib.installable).toBe(false);
    expect(await invoke(page, 'extensions.install', { path: other, checksum: ib.checksum, grants })).toMatchObject({ ok: false, error: { code: 'UNSUPPORTED', message: expect.stringContaining(codeRefusal) } });
  }
  await rubrique(page, 'Projets');
  const panel = page.getByRole('article', { name: 'Panneau de l’extension exemple.panneau' });
  await expect(panel).toBeVisible();
  // Cadre : nom affiché comme texte, identifiant, éditeur vérifié, « contenu fourni par l'extension ».
  await expect(panel).toContainText('Panneau de l’extension « Panneau <b>démo</b> » (exemple.panneau)');
  await expect(panel).toContainText('éditeur vérifié : Éditeur de démonstration');
  await expect(panel).toContainText('contenu fourni par l’extension');
  await expect(panel.locator('b')).toHaveCount(0);
  await expect(panel).not.toContainText('Suivi');
  if (codeRefusal !== null) {
    // Aucun clic (bouton désactivé) : le refus de la plateforme est dit d'emblée, sans exécution refusée inscrite.
    await expect(panel.getByRole('button', { name: 'Afficher' })).toBeDisabled();
    await expect(panel).toContainText(`Rien n’est affiché : exécution Refusée : aucun environnement isolé vérifié — Exécution impossible : ${codeRefusal}`);
    await expect(panel).not.toContainText('Suivi');
    expect(await api(page, 'extensions.isolation', {})).toMatchObject({ available: false, platform: process.platform, mechanism: null, reason: codeRefusal });
    expect((await api<{ runs: unknown[] }>(page, 'extensions.activity', { id: 'exemple.panneau' })).runs).toEqual([]);
    await panel.scrollIntoViewIfNeeded();
    await shot(page, 'extensions-panel-01-accueil');
    await app.close();
    return;
  }
  await panel.getByRole('button', { name: 'Afficher' }).click();
  const isolation = await api<{ available: boolean }>(page, 'extensions.isolation', {});
  if (!isolation.available) {
    // Cloud (root, --no-sandbox) : échec explicite, rien d'autre que l'issue.
    await expect(panel).toContainText(/Rien n’est affiché\s: exécution .*Exécution impossible/);
    await expect(panel).not.toContainText('Suivi');
  } else {
    // Bac à sable actif : description publiée par le processus isolé, rendue par l'application.
    await expect(panel.getByRole('heading', { name: 'Suivi' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Actualiser' })).toBeVisible();
  }
  await shot(page, 'extensions-panel-01-accueil');
  await app.close();
});
