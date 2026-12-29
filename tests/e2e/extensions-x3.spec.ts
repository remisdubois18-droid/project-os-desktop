/**
 * Chantier N, mission 2 (lot X3, partie 1) dans l'application assemblée : accord explicite des permissions
 * `data.write` (propositions de création : aucune portée « objet »), `files.choose` (aucune portée) et `network.hosts`
 * (hôtes déclarés cochés un à un) ; aucune portée ni aucun hôte par défaut ; accords affichés avec leurs hôtes ;
 * politique : plafond et avertissement sur l'IA pour le réseau. Exécution dans le Cloud : échec explicite (voir
 * `extensions-code.spec.ts`).
 *
 * Plateforme (REV-IA-5 a, SEC-6) : là où la règle du produit désactive les extensions à code
 * (`codeExtensionsDisabledMessage`, `src/core/extensions/platform.ts`), le premier essai vérifie à la place de l'accord le
 * refus affiché à l'inspection (aucune fenêtre d'accord), puis joue la politique, qui ne dépend pas de la plateforme
 * (seule couverture de bout en bout du plafond et de l'avertissement réseau) ; le second est sauté (précondition absente :
 * aucune version n'est installable, donc ni « déjà accordée » ni « Accords à reconduire »).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot, autoriserExtensionsNonSignees } from './app';
import { rubrique } from './helpers/espaces';

/** Refus de la règle du produit pour ce poste, ou `null` là où le code est admis (Linux). */
const codeRefusal = codeExtensionsDisabledMessage(process.platform);

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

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

const nav = (page: Page, name: string) => rubrique(page, name);

test('lot X3 : accord des propositions, du fichier choisi et des hôtes ; plafond et avertissement réseau', async () => {
  const s = sandbox();
  const ext = buildCodeExtension(join(s.root, 'x3.posext'), 'return 1;', {
    id: 'exemple.x3',
    name: 'Démonstration X3',
    permissions: ['data.write', 'files.choose', 'network.hosts'],
    network: { hosts: [{ url: 'https://api.exemple.org' }, { url: 'https://nas.exemple.lan', local: true }] },
    sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' },
  });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('X3');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'X3'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  await api(page, 'projects.create', { name: 'Projet de démonstration', methodKey: 'builtin.simple' });

  await nav(page, 'Extensions');
  await stubOpenDialog(app, ext);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const consent = dialog.getByLabel('Accord des permissions');
  const install = dialog.getByRole('button', { name: 'Installer l’extension' });

  if (codeRefusal !== null) {
    // Poste où la règle désactive le code : refus à l'inspection, aucune fenêtre d'accord ; la politique reste jouée.
    test.info().annotations.push({ type: 'plateforme', description: `Accord et accords enregistrés non joués : ${codeRefusal}` });
    const refused = dialog.getByRole('alert').filter({ hasText: 'Installation refusée : cette extension exécute du code.' });
    await expect(refused).toHaveCount(1);
    await expect(refused).toContainText(codeRefusal);
    await expect(consent).toHaveCount(0);
    await expect(install).toBeDisabled();
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } else {
    // Propositions d'écriture : portée à choisir (un objet possible depuis P3-6 : modification ou changement d'état).
    await consent.getByLabel(/Accorder «\sProposer des écritures\s»/).check();
    await expect(install).toBeDisabled();
    const kind = consent.locator('#consent-data\\.write-kind');
    await expect(kind.locator('option[value="object"]')).toHaveCount(1);
    await kind.selectOption({ label: 'Un projet (fiche et éléments)' });
    await consent.locator('#consent-data\\.write-project').selectOption({ label: 'Projet de démonstration' });
    // Fichier choisi : aucune portée.
    await consent.getByLabel(/Accorder «\sLire un fichier choisi\s»/).check();
    await expect(consent).toContainText('chaque fichier est choisi par vous');
    // Réseau : aucun hôte coché par défaut ; l'hôte local est signalé.
    await consent.getByLabel(/Accorder «\sRéseau\s: hôtes déclarés\s»/).check();
    await expect(install).toBeDisabled();
    const hosts = consent.getByLabel('Hôtes accordés');
    await expect(hosts).toContainText('hôte local');
    await hosts.getByLabel('https://api.exemple.org').check();
    // Accès au réseau local : accord distinct, jamais coché par défaut, possible seulement pour l'hôte déclaré local
    // et coché (M2-N-1).
    const localAccess = hosts.getByRole('checkbox', { name: 'Accorder l’accès au réseau local pour https://nas.exemple.lan' });
    await expect(localAccess).toBeDisabled();
    await hosts.getByRole('checkbox', { name: /^https:\/\/nas\.exemple\.lan/ }).check();
    await expect(localAccess).not.toBeChecked();
    await localAccess.check();
    await expect(hosts.getByRole('checkbox', { name: /réseau local pour https:\/\/api/ })).toHaveCount(0);
    await shot(page, 'extensions-x3-01-accord');
    await install.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const detail = await api<{ grants: { permission: string; hosts: { origin: string; local: boolean }[] | null; scopeText: string }[] }>(page, 'extensions.get', { id: 'exemple.x3' });
    // Ordre stable (M2-N-2) : accords donnés dans la même milliseconde, triés par permission.
    expect(detail.grants.map((g) => [g.permission, g.hosts])).toEqual([
      ['data.write', null],
      ['files.choose', null],
      [
        'network.hosts',
        [
          { origin: 'https://api.exemple.org', local: false },
          { origin: 'https://nas.exemple.lan', local: true },
        ],
      ],
    ]);
    const panel = page.getByRole('region', { name: 'Exécution isolée' });
    await expect(panel).toContainText('Hôtes : https://api.exemple.org, https://nas.exemple.lan (local)');
  }

  // Politique : avertissement réseau et plafond.
  await page.getByText('Politique de signature de l’Espace de travail').click();
  await expect(page.getByText(/ne peut pas vérifier ce qu’elle fait des données envoyées/)).toBeVisible();
  await page.getByRole('button', { name: /Fixer un plafond/ }).click();
  await expect(page.getByText('Plafond vide : aucune permission ne peut être accordée.')).toBeVisible();
  expect((await api<{ ceiling: unknown[] | null }>(page, 'extensions.policy', {})).ceiling).toEqual([]);
  await shot(page, 'extensions-x3-02-politique');
  await app.close();
});

test('M2R1-N-2 : « déjà accordée » et « Reconduire » affichent « origine (local) » (M2R2-N-1, essai du relecteur)', async () => {
  test.skip(codeRefusal !== null, `Extensions à code désactivées sur ce système (REV-IA-5 a, SEC-6) : ni « déjà accordée » ni « Accords à reconduire ». ${codeRefusal ?? ''}`);
  const s = sandbox();
  const key = publisherKey();
  const network = { hosts: [{ url: 'https://api.exemple.org' }, { url: 'https://nas.exemple.lan', local: true }] };
  const common = { id: 'exemple.textes', name: 'Textes', permissions: ['network.hosts'], network };
  const v1 = buildCodeExtension(join(s.root, 'v1.posext'), 'return 1;', { ...common, sign: { key, publisher: 'Éditeur' } });
  const v2 = buildCodeExtension(join(s.root, 'v2.posext'), 'return 2;', { ...common, version: '1.1.0', sign: { key, publisher: 'Éditeur' } });
  const commonB = { ...common, id: 'exemple.textes_b', name: 'Textes B' };
  const b1 = buildCodeExtension(join(s.root, 'b1.posext'), 'return 1;', commonB);
  const b2 = buildCodeExtension(join(s.root, 'b2.posext'), 'return 2;', { ...commonB, version: '1.1.0' });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Textes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Textes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  const hosts = ['https://api.exemple.org', { origin: 'https://nas.exemple.lan', local: true }];
  const i1 = await api<{ checksum: string }>(page, 'extensions.inspect', { path: v1 });
  await api(page, 'extensions.install', { path: v1, checksum: i1.checksum, grants: [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts }] });
  const ib1 = await api<{ checksum: string }>(page, 'extensions.inspect', { path: b1 });
  await api(page, 'extensions.install', { path: b1, checksum: ib1.checksum, acceptUnsigned: true, grants: [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts }] });
  const attendu = 'tout l’Espace de travail ; hôtes : https://api.exemple.org, https://nas.exemple.lan (local)';

  await nav(page, 'Extensions');
  // Mise à jour signée par la même clé, déclaration inchangée : « déjà accordée : … ».
  await stubOpenDialog(app, v2);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel('Accord des permissions')).toContainText(`déjà accordée : ${attendu}`);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Mise à jour non signée d'une extension non signée : aucune identité commune, reconduction explicite.
  await stubOpenDialog(app, b2);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel('Accords à reconduire')).toContainText(`Reconduire « Réseau : hôtes déclarés » — ${attendu}`);
  await app.close();
});

test('FDP-12 : une extension qui lit et envoie ne lit qu’un seul projet à la fois ; un autre projet demande un nouvel accord', async () => {
  test.skip(codeRefusal !== null, `Aucun accord possible sur cette plateforme : ${codeRefusal}`);
  const s = sandbox();
  const ext = buildCodeExtension(join(s.root, 'lit-envoie.posext'), 'return 1;', {
    id: 'exemple.envoi',
    name: 'Lecture et envoi',
    permissions: ['data.read', 'network.hosts'],
    network: { hosts: [{ url: 'https://api.exemple.org' }] },
    sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' },
  });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('FDP12');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'FDP12'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  await api(page, 'projects.create', { name: 'Projet A', methodKey: 'builtin.simple' });
  await api(page, 'projects.create', { name: 'Projet B', methodKey: 'builtin.simple' });

  await nav(page, 'Extensions');
  await stubOpenDialog(app, ext);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByText(/Elle ne peut lire qu’un seul projet à la fois/)).toBeVisible();
  const consent = dialog.getByLabel('Accord des permissions');
  const install = dialog.getByRole('button', { name: 'Installer l’extension' });
  await consent.getByLabel(/Accorder «\sLire des données\s»/).check();
  const kind = consent.locator('#consent-data\\.read-kind');
  await expect(kind.locator('option[value="workspace"]')).toHaveCount(0);
  // Un type d'élément exige son projet : « Tous les projets » n'est pas proposé, et aucun type tant qu'il n'est pas choisi.
  await kind.selectOption('type');
  await expect(consent.locator('#consent-data\\.read-type')).toHaveCount(0);
  await expect(consent.locator('#consent-data\\.read-project').locator('option', { hasText: 'Tous les projets' })).toHaveCount(0);
  await expect(install).toBeDisabled();
  await kind.selectOption('project');
  await consent.locator('#consent-data\\.read-project').selectOption({ label: 'Projet A' });
  await install.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const panel = page.getByRole('region', { name: 'Exécution isolée' });
  const grants = panel.getByRole('table', { name: 'Permissions accordées' });
  await expect(grants).toContainText('le projet « Projet A »');
  await panel.getByRole('button', { name: 'Choisir le projet à lire…' }).click();
  await expect(page.getByRole('dialog')).toContainText('Un accord sur un autre projet remplace le précédent.');
  await page.locator('#grant-kind').selectOption('project');
  await page.locator('#grant-project').selectOption({ label: 'Projet B' });
  await shot(page, 'extensions-fdp12-autre-projet');
  await page.getByRole('dialog').getByRole('button', { name: 'Accorder', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(grants.getByRole('row').filter({ hasText: 'Projet B' })).toContainText('Retirer');
  await expect(grants.getByRole('row').filter({ hasText: 'Projet A' })).toContainText('Retirée le');
  await app.close();
});
