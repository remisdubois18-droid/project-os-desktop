/**
 * SM-29 (§33, critère 3) — gestes du Studio sur la méthode volumineuse (30 étapes, 200 documents, 100 règles, 50 réunions, plusieurs niveaux de
 * criticité ; `tests/fixtures/studio-volumineuse.ts`, format 2), au facteur ×1 et aux bornes ×3, dans l'application réelle (Electron sous Linux
 * dans un serveur d'affichage virtuel, personne devant l'écran). Une ligne `MESURE | …` par geste (médiane des passages), reportée à la
 * fiche de SM-29. Les fonctions du noyau ont leur propre essai (`tests/unit/sm29-performance-noyau.test.ts`).
 *
 * SEUILS [P, réversibles] : ceux que SM-02 a proposés à ORCH (environ cinq fois sa mesure : page « Méthodes » 0,5 s ; grosse méthode ouverte
 * 2 s en ×1 et 3 s en ×3 ; projet de 200 éléments ouvert 0,7 s), plus trois gestes que SM-02 ne mesurait pas (essai, fenêtre de publication,
 * déplacement d'une étape : 2 s, 2 s, 1 s). Ils disent « l'application reste utilisable » ; un poste plus lent peut les dépasser sans faute
 * de la méthode : l'échec est un signal, jamais une preuve de défaut.
 */
import { expect, test, type Page } from '@playwright/test';
import { performance } from 'node:perf_hooks';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';
import { launch, sandbox } from './app';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { rubrique } from './helpers/espaces';
import { escapeRegExp } from '../helpers/texte-html';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const lignes: string[] = [];
function consigner(nom: string, essais: number[], seuilMs: number): void {
  const t = [...essais].sort((a, b) => a - b);
  const mediane = t[Math.floor(t.length / 2)]!;
  const ligne = `MESURE | ${nom.padEnd(74)} | médiane ${mediane.toFixed(0).padStart(5)} ms | max ${t[t.length - 1]!.toFixed(0).padStart(5)} | seuil ${seuilMs} ms`;
  lignes.push(ligne);
  process.stderr.write(`\n${ligne}\n`);
  expect(mediane, `${nom} : médiane ${mediane.toFixed(0)} ms pour un seuil de ${seuilMs} ms`).toBeLessThanOrEqual(seuilMs);
}
/** Ferme la fenêtre ouverte par Échap, en répétant si la fenêtre n'avait pas encore reçu le focus (poste chargé). */
async function fermerFenetre(page: Page): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Escape');
    if ((await page.getByRole('dialog').count()) === 0) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
async function chrono(fn: () => Promise<void>): Promise<number> {
  const t0 = performance.now();
  await fn();
  return performance.now() - t0;
}

test('gestes du Studio sur la méthode volumineuse : ouverture, essai, publication, déplacement, projet', async () => {
  test.setTimeout(900_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Mesure');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Mesure'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mesure');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  // 1. Ouverture du Studio (sans la grosse méthode : les 11 versions fournies seulement).
  const ouvertures: number[] = [];
  for (let i = 0; i < 5; i++) {
    await rubrique(nav, 'Projets');
    await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toHaveCount(0);
    ouvertures.push(
      await chrono(async () => {
        await rubrique(nav, 'Méthodes');
        await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
        await page.locator('[data-gallery-card]').first().waitFor();
      }),
    );
  }
  consigner('ouverture du Studio (page « Méthodes »)', ouvertures, 500);

  const jeux: [string, MethodDefinition, number][] = [
    ['×1', { ...methodeVolumineuse({ types: 'types', facteur: 1, v2: true }), key: 'user.volumineuse_x1', name: 'Volumineuse x1' }, 2000],
    ['×3', { ...methodeVolumineuse({ types: 'types', facteur: 3, modulesPlafonnes: true, v2: true }), key: 'user.volumineuse_x3', name: 'Volumineuse x3' }, 3000],
  ];
  for (const [nom, def, seuilOuverture] of jeux) {
    await api(page, 'methods.importDefinition', { definition: { ...def, version: '1.0.0' } });
    const brouillon = await api<{ version: string }>(page, 'methods.createDraft', { from: { key: def.key, version: '1.0.0' } });
    // Projet complexe : 100 éléments sur la grosse méthode (le jeu de SM-02 en crée 200 ; 100 suffisent à la lecture).
    const projet = await api<{ id: string }>(page, 'projects.create', { name: `Projet ${nom}`, methodKey: def.key, fields: { criticite: 'moyenne' } });
    for (let i = 0; i < 100; i++) await api(page, 'items.create', { projectId: projet.id, typeKey: (def.objectTypes.find((t) => t.key === 'action') ?? def.objectTypes[0]!).key, title: `Élément ${i}` });

    // 2. Ouverture de la grosse méthode : brouillon ouvert, validation et contrôles affichés.
    const ouverture: number[] = [];
    const essai: number[] = [];
    const publication: number[] = [];
    const deplacement: number[] = [];
    for (let i = 0; i < 3; i++) {
      await rubrique(nav, 'Projets');
      await rubrique(nav, 'Méthodes');
      await ouvrirToutesLesVersions(page);
      const modifier = page.getByRole('button', { name: new RegExp(`^Modifier «\\sVolumineuse ${nom === '×1' ? 'x1' : 'x3'}\\s» v${escapeRegExp(brouillon.version)}`) }).first();
      ouverture.push(
        await chrono(async () => {
          await modifier.click();
          // `waitFor` et non `expect(…).toBeVisible()` : quand son premier regard échoue, `expect` relève toute la page pour son message
          // d'erreur, plus d'une seconde sur cet écran, et cette durée de l'outil serait comptée dans celle de l'application.
          await page.getByRole('heading', { name: new RegExp(`Volumineuse ${nom === '×1' ? 'x1' : 'x3'} v`) }).waitFor({ timeout: 60_000 });
          await page.locator('.studio-ok, [aria-label="Problèmes de la méthode"]').first().waitFor({ timeout: 60_000 });
        }),
      );
      // 3. Déplacement d'une étape (la frise annonce le déplacement).
      deplacement.push(
        await chrono(async () => {
          await page.locator('[data-move="later"]').click();
          await expect(page.locator('[data-move="earlier"]')).toBeEnabled();
        }),
      );
      // 4. Essayer ma méthode (jeu de réponses vide : règles recalculées).
      essai.push(
        await chrono(async () => {
          await page.getByRole('button', { name: 'Essayer ma méthode' }).first().click();
          await page.getByRole('dialog', { name: 'Essayer ma méthode' }).waitFor({ timeout: 60_000 });
        }),
      );
      await fermerFenetre(page);
      // 5. Validation avant publication : la fenêtre de publication montre les problèmes.
      publication.push(
        await chrono(async () => {
          await page.getByRole('button', { name: 'Publier…' }).first().click();
          await page.getByRole('dialog', { name: /^Publier «\sVolumineuse/ }).waitFor({ timeout: 60_000 });
        }),
      );
      await fermerFenetre(page);
      // Abandon des déplacements sans enregistrer : le brouillon n'est pas modifié (retour à la galerie, la garde accepte).
      page.once('dialog', (d) => void d.accept());
      await page.getByRole('button', { name: /^Retour aux méthodes/ }).first().click();
    }
    consigner(`grosse méthode ${nom} : brouillon ouvert, validation affichée`, ouverture, seuilOuverture);
    consigner(`grosse méthode ${nom} : déplacement d’une étape`, deplacement, 1000);
    consigner(`grosse méthode ${nom} : « Essayer ma méthode » ouvert`, essai, 2000);
    consigner(`grosse méthode ${nom} : fenêtre de publication (validation avant publication)`, publication, 2000);

    // 6. Ouverture d'un projet qui utilise la grosse méthode.
    const projets: number[] = [];
    for (let i = 0; i < 3; i++) {
      await rubrique(nav, 'Méthodes');
      await rubrique(nav, 'Projets');
      projets.push(
        await chrono(async () => {
          await page.getByRole('button', { name: `Projet ${nom}` }).first().click();
          await expect(page.getByRole('navigation', { name: 'Menu du projet' }).locator('[data-tab]').first()).toBeVisible({ timeout: 60_000 });
        }),
      );
    }
    consigner(`projet de 100 éléments sur la grosse méthode ${nom} : ouvert`, projets, 700);
  }
  expect(lignes.length).toBeGreaterThan(10);
  await app.close();
});
