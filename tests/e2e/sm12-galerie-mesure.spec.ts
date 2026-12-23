/**
 * SM-12 — Mesures de la galerie des méthodes (critère (1) du plan ; fiche, point 12). Application réelle (Electron), espace
 * temporaire, écran d'une personne (`depliages: false`). Une mesure = du clic sur « Méthodes » jusqu'à la dernière carte
 * complète (ligne des étapes lue, ou carte dite illisible) et affichée (deux images plus tard), prise DANS la page (observateur
 * de mutations, horloge de la page) : elle ne dépend pas du rythme d'interrogation de l'outil d'essai. Médiane de cinq ouvertures ; chaque mesure est écrite
 * (`MESURE | …`, comme le banc de SM-02).
 *
 * Seuils proposés par la fiche (à confirmer par ORCH, Demande 2 de SM-02) : espace neuf 500 ms ; 30 méthodes 1 000 ms ; grosse
 * méthode du jeu §33 ×1 présente : galerie 1 000 ms, « Ouvrir » sa carte jusqu'à la page lisible 2 000 ms ; ×3 (modules à 50) :
 * mesuré et écrit, sans seuil dans ce lot. Les valeurs valent pour le poste où elles sont prises.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { phasesMethod_1_3_0 } from '../../src/core/methods/builtin';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';
import { launch, sandbox, optionsCreation } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const mediane = (essais: number[]) => [...essais].sort((a, b) => a - b)[Math.floor(essais.length / 2)]!;
function ecrire(nom: string, essais: number[]): number {
  const t = [...essais].sort((a, b) => a - b);
  const m = mediane(essais);
  console.log(`MESURE | ${nom.padEnd(86)} | médiane ${m.toFixed(0).padStart(6)} ms | min ${t[0]!.toFixed(0).padStart(6)} | max ${t[t.length - 1]!.toFixed(0).padStart(6)} | ${t.length} essai(s)`);
  return m;
}

/**
 * Dans la page : clique le bouton désigné, puis attend la condition par un observateur de mutations ; rend la durée (horloge
 * de la page). Texte : le projet des essais n'a pas la bibliothèque DOM.
 */
const CHRONO = `async ({ clic, cartes }) => {
  const bouton = Array.from(document.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === clic);
  if (!bouton) throw new Error('bouton absent : ' + clic);
  // cartes > 0 : galerie complète (au moins ce nombre de cartes, plus aucune lecture en cours) ; 0 : page d'une version lisible.
  const fini = () =>
    cartes > 0
      ? document.querySelectorAll('[data-gallery-card]').length >= cartes && document.querySelectorAll('[data-gallery-content="loading"]').length === 0
      : !!document.querySelector('.studio-viewer') && !document.querySelector('[data-gallery-root]');
  const t0 = performance.now();
  bouton.click();
  await new Promise((resolve, reject) => {
    const garde = setTimeout(() => reject(new Error('condition jamais atteinte après ' + clic)), 30000);
    const voir = () => {
      if (!fini()) return false;
      clearTimeout(garde);
      observer.disconnect();
      // Deux images plus tard : la mise en page et l'affichage de l'écran complet sont comptés, pas seulement son arbre.
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)));
      return true;
    };
    const observer = new MutationObserver(() => void voir());
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    voir();
  });
  return performance.now() - t0;
}`;
/** `cartes` > 0 : jusqu'à la galerie complète ; 0 : jusqu'à la page d'une version lisible. */
const chrono = (page: Page, clic: string, cartes: number): Promise<number> => page.evaluate(`(${CHRONO})(${JSON.stringify({ clic, cartes })})`);

async function ouverturesDeLaGalerie(page: Page, cartes: number, fois = 5): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < fois; i++) {
    // D-348 : « Méthodes » est dans la partie « Studio » ; on en sort par l'autre rubrique de la même partie.
    await rubrique(page, 'Modèles de documents');
    await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toHaveCount(0);
    out.push(await chrono(page, 'Méthodes', cartes));
    await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  }
  return out;
}

test('galerie : espace neuf, 30 méthodes, grosse méthode ×1 et ×3 (mesures écrites, trois seuils)', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  await page.getByLabel('Nom de l’Espace de travail').fill('Mesure galerie');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Mesure galerie'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mesure galerie');
  console.log(`POSTE | ${process.platform} ${process.arch}, un seul ouvrier, Electron réel sous serveur X virtuel`);

  // 1. Espace neuf : quatre méthodes fournies et six méthodes de référence (dix cartes).
  const neuf = ecrire('Galerie : ouverture, espace neuf (4 fournies, 6 de référence)', await ouverturesDeLaGalerie(page, 10));

  // 2. Trente méthodes de l'espace (importées par l'API), en plus des dix cartes.
  for (let i = 0; i < 30; i++) {
    const n = String(i + 1).padStart(2, '0');
    await api(page, 'methods.importDefinition', { definition: { ...structuredClone(phasesMethod_1_3_0), key: `user.mesure_${n}`, version: '1.0.0', name: `Méthode de mesure ${n}` } });
  }
  const trente = ecrire('Galerie : ouverture, 30 méthodes dans l’espace (40 cartes)', await ouverturesDeLaGalerie(page, 40));

  // 3. Grosse méthode du jeu §33, ×1, présente.
  const x1 = methodeVolumineuse({ types: 'options', facteur: 1 });
  await api(page, 'methods.importDefinition', { definition: x1 });
  const avecX1 = ecrire('Galerie : ouverture, grosse méthode ×1 présente (41 cartes)', await ouverturesDeLaGalerie(page, 41));
  const ouvrir = async (nom: string): Promise<number[]> => {
    const out: number[] = [];
    for (let i = 0; i < 5; i++) {
      await rubrique(page, 'Modèles de documents');
      await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toHaveCount(0);
      await chrono(page, 'Méthodes', 41);
      out.push(await chrono(page, `Ouvrir la version 1.0.0 de « ${nom} »`, 0));
      await expect(page.getByRole('heading', { level: 1, name: new RegExp(nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })).toBeVisible();
    }
    return out;
  };
  const ouvrirX1 = ecrire('Galerie : « Ouvrir » la carte de la grosse méthode ×1 jusqu’à la page lisible', await ouvrir(x1.name));

  // 4. ×3, modules plafonnés à 50 : mesuré et écrit, sans seuil dans ce lot.
  const x3 = methodeVolumineuse({ types: 'options', facteur: 3, modulesPlafonnes: true });
  await api(page, 'methods.importDefinition', { definition: x3 });
  ecrire('Galerie : ouverture, grosses méthodes ×1 et ×3 (modules à 50) présentes (42 cartes) — sans seuil', await ouverturesDeLaGalerie(page, 42));
  ecrire('Galerie : « Ouvrir » la carte de la grosse méthode ×3 (modules à 50) — sans seuil', await ouvrir(x3.name));

  expect(neuf, 'espace neuf : 500 ms au plus').toBeLessThanOrEqual(500);
  expect(trente, '30 méthodes : 1 000 ms au plus').toBeLessThanOrEqual(1000);
  expect(avecX1, 'grosse méthode ×1 présente : galerie en 1 000 ms au plus').toBeLessThanOrEqual(1000);
  expect(ouvrirX1, 'grosse méthode ×1 : « Ouvrir » jusqu’à la page lisible en 2 000 ms au plus').toBeLessThanOrEqual(2000);
  await app.close();
});
