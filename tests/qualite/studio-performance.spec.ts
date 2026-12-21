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
import { ouvrirToutesLesVersions } from '../e2e/helpers/studio-galerie';
import { ouvrirReglagesDetailles, ouvrirReglagesSiEditeur } from '../e2e/helpers/studio-reglages';
import { api, createWorkspace, launch, sandbox, rubrique } from './aides';
import { fenetre, releveContraste, releveDebordement, releveFocus } from '../e2e/helpers/sm29-releves';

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
  await rubrique(page, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

/** Ouvre le Studio plusieurs fois (en repartant des projets) et rend les durées. */
async function ouvertureStudio(page: Page, fois: number): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < fois; i++) {
    await rubrique(page, 'Projets');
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
  const jeuxNoyau = [['×1', x1], ['×3 plafonné', x3p], ['×3 complet', x3]] as const;
  /**
   * SM-12 (passage accordé par ORCH) : l'import refuse le ×3 complet (« Cette méthode contient des erreurs », bornes de SM-04) ;
   * les mesures qui passent par l'API et l'écran portent donc sur ×1 et ×3 plafonné (modules à 50). Le ×3 complet reste mesuré
   * en mémoire, dans le noyau seulement. La taille mesurée à l'écran au facteur ×3 baisse donc de 150 à 50 modules.
   */
  const jeux = [['×1', x1], ['×3 plafonné', x3p]] as const;
  for (const [nom, def] of jeuxNoyau) console.log(`JEU | ${nom} : ${def.phases.length} étapes, ${def.objectTypes.length} types, ${JSON.stringify(def).length} octets`);

  // 4. Fonctions du noyau en mémoire (hors écran) : validation et simulation.
  for (const [nom, def] of jeuxNoyau) {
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
  ecrire('Studio : ouverture de la page « Méthodes », avec les deux jeux importables dans l’espace', await ouvertureStudio(page, 5));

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
      // Validation rendue : « aucune erreur » ou la phrase de comptage d'ARB-I-28 (SM-10 ; le ×3 complet en porte deux, voir le jeu).
      await expect(
        page.getByRole('region', { name: 'Validation de la méthode' }).getByText(/Validation : aucune erreur bloquante\.|problèmes? détectés?/).first(),
      ).toBeVisible({ timeout: GARDE_FOU_MS });
    });
    ecrire(`Studio : chargement de la grosse méthode (Copier → brouillon ouvert, validée et simulée), jeu ${nom}`, [charge]);
    const sim = await chrono(async () => {
      await ouvrirReglagesSiEditeur(page);
      await page.getByRole('tab', { name: 'Simulation' }).click();
      await expect(page.getByText(/Aucune alerte : aucun statut inaccessible/)).toBeVisible({ timeout: GARDE_FOU_MS });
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
      await rubrique(page, 'Méthodes');
      await rubrique(page, 'Projets');
      t.push(
        await chrono(async () => {
          await page.getByRole('button', { name: `Projet volumineux ${nom}` }).first().click();
          // D-348 : le projet ouvert a son menu à gauche (« Menu du projet ») et son titre ; plus d'onglets « Liste … ».
          await expect(page.getByRole('heading', { name: `Projet volumineux ${nom}`, level: 1 })).toBeVisible({ timeout: GARDE_FOU_MS });
          await expect(page.getByRole('navigation', { name: 'Menu du projet' })).toBeVisible({ timeout: GARDE_FOU_MS });
        }),
      );
    }
    ecrire(`Projet : ouverture d’un projet de 200 éléments sur la grosse méthode, jeu ${nom}`, t);
  }
  expect(mesures.length).toBeGreaterThan(10);
});

/* ------------------------------------------------------------------------------------------------------------------------
 * Relevé d'accessibilité et de petit écran du Studio, ÉTAT ACTUEL (étape 5 de SM-02 ; ARB-E-09). Constate, ne corrige rien :
 * clavier, focus visible, contraste, zoom 200 %, 1024×640 et 1366×768. Les lots d'écran du Studio (SM-09, 12, 29) le reprennent
 * comme point de départ. Aucune assertion sur le résultat (c'est un relevé) ; seul un blocage fait échouer. Les lignes
 * `RELEVE | …` sont reportées dans la section « Mesures et relevés » de `docs/studio/STUDIO_DEVELOPMENT_STATUS.md`.
 * ---------------------------------------------------------------------------------------------------------------------- */

type EcranReleve = { nom: string; ouvrir: () => Promise<void> };


test('studio-accessibilite : relevé clavier, focus, contraste, zoom 200 % et petits écrans (état actuel)', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  // Sans le dépliage automatique des zones repliables des essais : l'écran est celui d'une personne.
  const { app, page } = await launch(s, { depliages: false });
  await createWorkspace(page, s, 'Relevé accessibilité', 'Camille Relevé');
  await fenetre(app, 1280, 800, 1);

  const ecrans: EcranReleve[] = [
    {
      nom: 'Studio — page « Méthodes »',
      ouvrir: async () => {
        await ouvrirMethodes(page);
      },
    },
    {
      nom: 'Studio — éditeur d’un brouillon (onglet « Général »)',
      ouvrir: async () => {
        await ouvrirMethodes(page);
        const existe = await page.getByRole('heading', { name: /Méthode simple \(copie\)/ }).count();
        if (!existe) {
          await ouvrirToutesLesVersions(page); // SM-12 : tableau rangé sous « Plus d’options »
          await page.getByRole('button', { name: /^Copier « Méthode simple » v/ }).first().click();
          await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
        } else {
          await ouvrirToutesLesVersions(page); // SM-12 : tableau rangé sous « Plus d’options »
          await page.getByRole('button', { name: /^Modifier « Méthode simple \(copie\) »/ }).first().click();
        }
        await expect(page.getByRole('heading', { name: /Méthode simple \(copie\)/ })).toBeVisible();
        await expect(page.getByText(/Validation : aucune erreur bloquante/)).toBeVisible();
      },
    },
    {
      nom: 'Studio — éditeur, onglet « Étapes » (étapes et jalons)',
      ouvrir: async () => {
        await ouvrirReglagesDetailles(page); // SM-09 : onglets sous « Réglages détaillés » (SM-12, passage accordé)
        await page.getByRole('tab', { name: 'Étapes' }).click();
      },
    },
    {
      nom: 'Studio — « Essayer ma méthode »',
      ouvrir: async () => {
        await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
        await expect(page.getByRole('dialog', { name: 'Essayer ma méthode' })).toBeVisible();
      },
    },
  ];

  // Vérification de l'instrument : un texte pâle et un bouton sans indicateur de focus, posés exprès, doivent être détectés.
  await page.evaluate(`(() => {
    const d = document.createElement('div');
    d.id = 'sonde-instrument';
    d.innerHTML = '<p style="color:#bbbbbb;background:#ffffff;font-size:14px;margin:0">Texte pâle de contrôle</p><button style="outline:none;box-shadow:none;border:1px solid #888">Sans focus visible</button>';
    document.body.prepend(d);
  })()`);
  const sonde = await releveContraste(page);
  expect(sonde.sous, 'l’instrument de contraste doit voir le texte pâle').toBeGreaterThanOrEqual(1);
  const sondeFocus = await releveFocus(page, 3);
  expect(sondeFocus.sansIndicateur.join(' '), 'l’instrument de focus doit voir le bouton sans indicateur').toContain('Sans focus visible');
  await page.evaluate("document.getElementById('sonde-instrument').remove()");
  console.log('RELEVE | instrument | texte pâle et bouton sans indicateur posés exprès : détectés (contraste et focus)');

  for (const ecran of ecrans) {
    await ecran.ouvrir();
    // Clavier et focus : 60 appuis sur Tab depuis le début de la page.
    const f = await releveFocus(page, 60, ecran.nom.includes('Essayer') ? '[role="dialog"]' : undefined);
    console.log(`RELEVE | ${ecran.nom} | clavier : ${f.atteints} contrôles distincts atteints en 60 Tab, focus perdu ${f.perdu} fois${ecran.nom.includes('Essayer') ? `, focus hors de la fenêtre ouverte ${f.dehors} fois sur 60` : ''}, sans indicateur visible : ${f.sansIndicateur.length}${f.sansIndicateur.length ? ` (${f.sansIndicateur.slice(0, 3).join(' ; ')})` : ''}`);
    const c = await releveContraste(page);
    console.log(`RELEVE | ${ecran.nom} | contraste (WCAG AA) : ${c.sous} texte(s) sous le seuil sur ${c.total}${c.pires.length ? ` ; pires : ${c.pires.map((p) => `${p.ratio}:1 « ${p.texte} » ${p.taille}px`).join(' ; ')}` : ''}`);
    for (const [l, h, z, nom] of [
      [1366, 768, 1, '1366×768'],
      [1024, 640, 1, '1024×640'],
      [1280, 800, 2, 'zoom 200 % (fenêtre 1280×800)'],
    ] as const) {
      await fenetre(app, l, h, z);
      const d = await releveDebordement(page);
      console.log(`RELEVE | ${ecran.nom} | ${nom} : fenêtre utile ${d.largeur}×${d.hauteur} px, défilement horizontal ${d.defilementHorizontal ? 'OUI' : 'non'}, contrôles hors fenêtre ${d.horsFenetre}${d.exemples.length ? ` (${d.exemples.join(' ; ')})` : ''}`);
    }
    await fenetre(app, 1280, 800, 1);
    if (ecran.nom.includes('Essayer')) {
      // Échap ferme la fenêtre et rend le focus au bouton qui l'a ouverte.
      await page.keyboard.press('Escape');
      const rendu = (await page.evaluate("(document.activeElement && document.activeElement.textContent || '').trim().slice(0, 40)")) as string;
      console.log(`RELEVE | ${ecran.nom} | Échap ferme la fenêtre : ${await page.getByRole('dialog', { name: 'Essayer ma méthode' }).count() === 0 ? 'oui' : 'NON'} ; focus rendu à « ${rendu} »`);
    }
  }
});
