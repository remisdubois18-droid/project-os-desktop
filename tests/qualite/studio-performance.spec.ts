/**
 * SM-02, étape 4 — banc de mesure du Studio sur le jeu volumineux du §33 (30 étapes, 200 livrables, 100 règles, 50 réunions,
 * 4 niveaux de criticité), au facteur ×1 et ×3 (`tests/fixtures/studio-volumineuse.ts`). Application réelle (Electron), espace
 * temporaire, aucune date lue.
 *
 * AUCUN SEUIL DUR : le plan ne fixe pas encore de seuil pour ces mesures (SM-12 : « 30 méthodes en 1 s au plus » ; SM-14,
 * SM-22 : « sous le seuil de SM-02 »). Ce banc ÉCRIT donc les valeurs mesurées (ligne `MESURE | …` par mesure, médiane, minimum,
 * maximum et nombre d'essais) et ne refuse qu'un blocage manifeste (garde-fou de 60 s, pas un seuil). Les chiffres propres à un
 * poste (relevé dans `docs/studio/STUDIO_DEVELOPMENT_STATUS.md`, §Mesures) servent de point de départ aux lots qui touchent
 * le Studio ; ils ne sont comparables qu'à poste égal.
 *
 * Lancement (hors `npm run verify`, comme le reste de ce dossier) :
 *   node scripts/build.mjs && node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts tests/qualite/studio-performance.spec.ts
 *
 * Mesures :
 *  1. ouverture du Studio (page « Méthodes ») sans la grosse méthode, puis avec ×1 et ×3 dans l'espace ;
 *  2. chargement de la grosse méthode : « Copier » → brouillon ouvert, validation et simulation affichées (×1, ×3) ;
 *  3. validation (appel `methods.validate`) et simulation (onglet « Simulation ») de la grosse méthode ;
 *  4. fonctions du noyau en mémoire (validation, simulation), pour séparer le moteur de l'écran ;
 *  5. ouverture d'un projet qui utilise la grosse méthode (200 éléments).
 */
import { expect, test, type Page } from '@playwright/test';
import { performance } from 'node:perf_hooks';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simulateMethod } from '../../src/core/studio/simulation';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';
import { api, createWorkspace, launch, nav, sandbox } from './aides';

/** Garde-fou contre un blocage, jamais un seuil du plan. */
const GARDE_FOU_MS = 60_000;
const mesures: { nom: string; essais: number[] }[] = [];

function ecrire(nom: string, essais: number[]): void {
  const t = [...essais].sort((a, b) => a - b);
  const mediane = t[Math.floor(t.length / 2)]!;
  console.log(`MESURE | ${nom.padEnd(78)} | médiane ${mediane.toFixed(0).padStart(6)} ms | min ${t[0]!.toFixed(0).padStart(6)} | max ${t[t.length - 1]!.toFixed(0).padStart(6)} | ${t.length} essai(s)`);
  mesures.push({ nom, essais });
  expect(t[t.length - 1]!, `${nom} : blocage manifeste`).toBeLessThan(GARDE_FOU_MS);
}

async function chrono(fn: () => Promise<void>): Promise<number> {
  const t0 = performance.now();
  await fn();
  return performance.now() - t0;
}

async function ouvrirMethodes(page: Page): Promise<void> {
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

/** Ouvre le Studio plusieurs fois (en repartant des projets) et rend les durées. */
async function ouvertureStudio(page: Page, fois: number): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < fois; i++) {
    await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toHaveCount(0);
    out.push(await chrono(() => ouvrirMethodes(page)));
  }
  return out;
}

test('studio-performance : mesures du Studio sur le jeu volumineux ×1 et ×3', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { page } = await launch(s);
  await createWorkspace(page, s, 'Mesure Studio', 'Camille Mesure');
  const x1 = methodeVolumineuse({ types: 'options', facteur: 1 });
  const x3p = methodeVolumineuse({ types: 'options', facteur: 3, modulesPlafonnes: true });
  const x3 = methodeVolumineuse({ types: 'options', facteur: 3 });
  /** Les trois jeux : ×1 ; ×3 aux modules plafonnés à 50 (limite actuelle) ; ×3 complet (150 réunions et éléments de départ, hors limite actuelle). */
  const jeux = [['×1', x1], ['×3 plafonné', x3p], ['×3 complet', x3]] as const;
  for (const [nom, def] of jeux) console.log(`JEU | ${nom} : ${def.phases.length} étapes, ${def.objectTypes.length} types, ${JSON.stringify(def).length} octets`);

  // 4. Fonctions du noyau en mémoire (hors écran) : validation et simulation.
  for (const [nom, def] of jeux) {
    const v: number[] = [];
    const sim: number[] = [];
    validateMethodDefinition(def);
    simulateMethod(def);
    for (let i = 0; i < 10; i++) {
      let t0 = performance.now();
      validateMethodDefinition(def);
      v.push(performance.now() - t0);
      t0 = performance.now();
      simulateMethod(def);
      sim.push(performance.now() - t0);
    }
    ecrire(`noyau en mémoire : validateMethodDefinition, jeu ${nom}`, v);
    ecrire(`noyau en mémoire : simulateMethod, jeu ${nom}`, sim);
  }

  // 1. Ouverture du Studio, catalogue fourni seul.
  ecrire('Studio : ouverture de la page « Méthodes », catalogue fourni seul', await ouvertureStudio(page, 5));

  // Les deux grosses méthodes entrent dans l'espace (import réel : validation, empreinte, écriture).
  for (const [nom, def] of jeux) {
    const t0 = performance.now();
    await api(page, 'methods.importDefinition', { definition: def });
    ecrire(`API methods.importDefinition (validation, empreinte, écriture), jeu ${nom}`, [performance.now() - t0]);
  }
  ecrire('Studio : ouverture de la page « Méthodes », avec les trois jeux dans l’espace', await ouvertureStudio(page, 5));

  // 3a. Validation par l'API, aller-retour complet.
  for (const [nom, def] of jeux) {
    const t: number[] = [];
    for (let i = 0; i < 5; i++) t.push(await chrono(async () => void (await api(page, 'methods.validate', { definition: def }))));
    ecrire(`API methods.validate (aller-retour), jeu ${nom}`, t);
  }

  // 2 et 3b. Chargement dans l'éditeur (copie en brouillon), puis onglet « Simulation ».
  await ouvrirMethodes(page);
  for (const [nom, def] of jeux) {
    await page.getByRole('button', { name: `Copier « ${def.name} » v1.0.0` }).click();
    const dialog = page.getByRole('dialog');
    const charge = await chrono(async () => {
      await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
      await expect(page.getByRole('heading', { name: new RegExp(`${def.name} \\(copie\\) v1\\.0\\.0`) })).toBeVisible({ timeout: GARDE_FOU_MS });
      // Validation rendue : « aucune erreur » ou la liste des erreurs bloquantes (le ×3 complet en porte deux, voir le jeu).
      await expect(page.getByText(/Validation : aucune erreur bloquante\.|erreur\(s\) de validation bloquent la publication/)).toBeVisible({ timeout: GARDE_FOU_MS });
    });
    ecrire(`Studio : chargement de la grosse méthode (Copier → brouillon ouvert, validée et simulée), jeu ${nom}`, [charge]);
    const sim = await chrono(async () => {
      await page.getByRole('tab', { name: 'Simulation' }).click();
      await expect(page.getByText(/Aucune alerte : aucun état inaccessible/)).toBeVisible({ timeout: GARDE_FOU_MS });
    });
    ecrire(`Studio : onglet « Simulation » affiché, jeu ${nom}`, [sim]);
    if (nom === '×1') {
      const essai = await chrono(async () => {
        await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
        await expect(page.getByRole('dialog', { name: 'Essayer ma méthode' })).toBeVisible({ timeout: GARDE_FOU_MS });
      });
      ecrire('Studio : « Essayer ma méthode » ouvert, jeu ×1', [essai]);
      await page.keyboard.press('Escape');
    }
    await ouvrirMethodes(page);
  }

  // 5. Projet qui utilise la grosse méthode : 200 éléments (100 de travail, 100 livrables) ; ouverture depuis la liste.
  for (const [nom, def] of jeux) {
    const projet = await api<{ id: string }>(page, 'projects.create', { name: `Projet volumineux ${nom}`, methodKey: def.key, fields: { criticite: 'moyenne' } });
    const sortes = def.objectTypes.find((t) => t.key === 'livrable')!.fields.find((f) => f.key === 'sorte')!.options!;
    for (const type of ['action', 'decision', 'risque', 'anomalie', 'exigence', 'cas_test', 'changement', 'reserve', 'jalon_suivi', 'reunion']) {
      for (let i = 0; i < 10; i++) await api(page, 'items.create', { projectId: projet.id, typeKey: type, title: `${type} ${i}` });
    }
    for (let i = 0; i < 100; i++) await api(page, 'items.create', { projectId: projet.id, typeKey: 'livrable', title: `Livrable ${i}`, fields: { sorte: sortes[i % sortes.length]!.key } });
    const t: number[] = [];
    for (let i = 0; i < 3; i++) {
      await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
      await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
      t.push(
        await chrono(async () => {
          await page.getByRole('button', { name: `Projet volumineux ${nom}` }).first().click();
          await expect(page.getByRole('tab', { name: 'Liste action' })).toBeVisible({ timeout: GARDE_FOU_MS });
        }),
      );
    }
    ecrire(`Projet : ouverture d’un projet de 200 éléments sur la grosse méthode, jeu ${nom}`, t);
  }
  expect(mesures.length).toBeGreaterThan(10);
});
