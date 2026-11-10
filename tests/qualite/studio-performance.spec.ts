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
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { performance } from 'node:perf_hooks';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simulateMethod } from '../../src/core/studio/simulation';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';
import { ouvrirToutesLesVersions } from '../e2e/helpers/studio-galerie';
import { ouvrirReglagesDetailles } from '../e2e/helpers/studio-reglages';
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

/* ------------------------------------------------------------------------------------------------------------------------
 * Relevé d'accessibilité et de petit écran du Studio, ÉTAT ACTUEL (étape 5 de SM-02 ; ARB-E-09). Constate, ne corrige rien :
 * clavier, focus visible, contraste, zoom 200 %, 1024×640 et 1366×768. Les lots d'écran du Studio (SM-09, 12, 29) le reprennent
 * comme point de départ. Aucune assertion sur le résultat (c'est un relevé) ; seul un blocage fait échouer. Les lignes
 * `RELEVE | …` sont reportées dans la section « Mesures et relevés » de `docs/studio/STUDIO_DEVELOPMENT_STATUS.md`.
 * ---------------------------------------------------------------------------------------------------------------------- */

type EcranReleve = { nom: string; ouvrir: () => Promise<void> };

/*
 * Les fonctions de relevé tournent DANS la page : écrites en texte (comme `DEPLIER_LES_REPLIABLES` de `tests/e2e/app.ts`), car le
 * typage de ce dossier est celui de Node, sans les types du navigateur.
 */

/** Contraste (WCAG 2.x) de tous les textes visibles de l'écran courant : pires cas et nombre sous le seuil AA. */
const CODE_CONTRASTE = `(() => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (css) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const lum = (c) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const blend = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const fond = (el) => {
    const pile = [];
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 0) pile.push(c);
      if (c[3] >= 1) break;
    }
    let out = [255, 255, 255, 1];
    for (const c of pile.reverse()) out = blend(c, out);
    return out;
  };
  const pires = [];
  let total = 0;
  let sous = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const vus = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || vus.has(el) || !(n.textContent || '').trim()) continue;
    vus.add(el);
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (st.visibility === 'hidden' || st.display === 'none' || r.width === 0 || r.height === 0 || Number(st.opacity) === 0) continue;
    const arriere = fond(el);
    const fg = blend(rgba(st.color), arriere);
    const L1 = lum(fg);
    const L2 = lum(arriere);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const px = parseFloat(st.fontSize);
    const gras = parseInt(st.fontWeight, 10) >= 700;
    const grand = px >= 24 || (px >= 18.66 && gras);
    total++;
    if (ratio < (grand ? 3 : 4.5)) {
      sous++;
      pires.push({ texte: (n.textContent || '').trim().slice(0, 40), ratio: Math.round(ratio * 100) / 100, taille: px });
    }
  }
  pires.sort((a, b) => a.ratio - b.ratio);
  return { total, sous, pires: pires.slice(0, 5) };
})()`;

async function releveContraste(page: Page): Promise<{ total: number; sous: number; pires: { texte: string; ratio: number; taille: number }[] }> {
  return page.evaluate(CODE_CONTRASTE);
}

/**
 * Focus du contrôle courant : indicateur visible = au moins un trait de style change entre « avec le focus » et « sans le focus »
 * (la même ombre décorative présente dans les deux états n'est pas un indicateur de focus). Rend null si le focus est sur la page.
 */
const CODE_FOCUS = (confinerA: string | null) => `(() => {
  const a = document.activeElement;
  if (!a || a === document.body) return null;
  const trace = () => {
    const st = getComputedStyle(a);
    return [st.outlineStyle, st.outlineWidth, st.outlineColor, st.boxShadow, st.borderColor, st.backgroundColor, st.textDecorationLine].join('|');
  };
  const avec = trace();
  a.blur();
  const sans = trace();
  a.focus();
  const nom = (a.getAttribute('aria-label') || a.textContent || a.getAttribute('title') || a.tagName).trim().replace(/\\s+/g, ' ').slice(0, 50);
  const role = a.getAttribute('role');
  return { nom: a.tagName.toLowerCase() + (role ? '[' + role + ']' : '') + ' « ' + nom + ' »', indicateur: avec !== sans, dedans: ${confinerA === null ? 'true' : `!!a.closest(${JSON.stringify(confinerA)})`} };
})()`;

/** Focus : chaque contrôle tabulable montre-t-il un indicateur ? Le focus reste-t-il dans la fenêtre ouverte (`confinerA`) ? */
async function releveFocus(page: Page, maxTab: number, confinerA?: string) {
  const parcours: { nom: string; indicateur: boolean }[] = [];
  let perdu = 0;
  let dehors = 0;
  await page.evaluate('document.activeElement && document.activeElement.blur()');
  // Départ : début de la page ; dans une fenêtre ouverte, la fenêtre elle-même (un clic ailleurs la fermerait).
  if (confinerA === undefined) await page.locator('body').click({ position: { x: 1, y: 1 } }).catch(() => undefined);
  else await page.locator(confinerA).first().focus();
  for (let i = 0; i < maxTab; i++) {
    await page.keyboard.press('Tab');
    const r = (await page.evaluate(CODE_FOCUS(confinerA ?? null))) as { nom: string; indicateur: boolean; dedans: boolean } | null;
    if (r === null) perdu++;
    else {
      parcours.push(r);
      if (!r.dedans) dehors++;
    }
  }
  const uniques = new Set(parcours.map((p) => p.nom));
  return { atteints: uniques.size, sansIndicateur: [...new Set(parcours.filter((p) => !p.indicateur).map((p) => p.nom))], perdu, dehors, debut: parcours.slice(0, 6).map((p) => p.nom) };
}

/** Débordement : défilement horizontal de la page, contrôles dont le bord dépasse la fenêtre (à droite ou à gauche). */
const CODE_DEBORDEMENT = `(() => {
  const largeur = document.documentElement.clientWidth;
  const hors = [];
  for (const el of Array.from(document.body.querySelectorAll('button, a, input, select, textarea, [role="tab"], h1, h2'))) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || getComputedStyle(el).visibility === 'hidden') continue;
    if (r.right > largeur + 1 || r.left < -1) hors.push(el.tagName.toLowerCase() + ' « ' + (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 30) + ' »');
  }
  return { defilementHorizontal: document.documentElement.scrollWidth > largeur + 1, largeur, hauteur: document.documentElement.clientHeight, horsFenetre: hors.length, exemples: hors.slice(0, 4) };
})()`;

async function releveDebordement(page: Page): Promise<{ defilementHorizontal: boolean; largeur: number; hauteur: number; horsFenetre: number; exemples: string[] }> {
  return page.evaluate(CODE_DEBORDEMENT);
}

async function fenetre(app: ElectronApplication, largeur: number, hauteur: number, zoom: number) {
  await app.evaluate(({ BrowserWindow }, [l, h, z]) => {
    const w = BrowserWindow.getAllWindows()[0]!;
    if (w.isMaximized()) w.unmaximize();
    w.setContentSize(l!, h!);
    w.webContents.setZoomFactor(z!);
  }, [largeur, hauteur, zoom] as const);
  await new Promise((r) => setTimeout(r, 400));
}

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
      nom: 'Studio — éditeur, onglet « Phases » (étapes et jalons)',
      ouvrir: async () => {
        await ouvrirReglagesDetailles(page); // SM-09 : onglets sous « Réglages détaillés » (SM-12, passage accordé)
        await page.getByRole('tab', { name: 'Phases' }).click();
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
