/**
 * Mesure automatique de l'accessibilité d'un écran (US-047, constat ACC-01 de l'audit du 2026-12-11 ; D-336).
 *
 * Le moteur axe-core (outil de développement, MPL-2.0, jamais distribué : `docs/DEPENDENCIES.md`) est injecté dans la page
 * de l'application assemblée, puis lancé sur les règles WCAG 2.0 et 2.1, niveaux A et AA, base du RGAA 4.1. Messages en
 * français (fichier `locales/fr.json` du paquet). Pas d'enveloppe `@axe-core/playwright` : elle ouvre une page vierge pour
 * finir l'analyse, ce qu'une fenêtre Electron ne permet pas.
 *
 * Une mesure automatique ne vaut pas un audit RGAA : elle trouve environ un tiers des défauts (contraste, nom accessible,
 * rôles et attributs ARIA, structure). Le parcours avec un lecteur d'écran (NVDA) reste à faire par une personne.
 */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Lu depuis la racine du dépôt, comme `dist/main/main.js` dans `app.ts` (les essais sont lancés depuis la racine).
const SOURCE_AXE = readFileSync(resolve('node_modules/axe-core/axe.min.js'), 'utf8');
const LOCALE_FR = readFileSync(resolve('node_modules/axe-core/locales/fr.json'), 'utf8');

/** Règles mesurées : WCAG 2.0 et 2.1, A et AA (référentiel du RGAA 4.1). */
export const ETIQUETTES_WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] as const;

/** Gravités qui bloquent l'essai (critère d'acceptation d'US-047 : 0 violation « serious » ou « critical »). */
const GRAVITES_BLOQUANTES = new Set(['serious', 'critical']);

export interface Violation {
  regle: string;
  gravite: string;
  aide: string;
  /** Sélecteurs des éléments en défaut (au plus 5 par règle, pour un message lisible). */
  cibles: string[];
  /** Résumé de la vérification en échec pour le premier élément (contraste mesuré, nom manquant…). */
  detail: string;
  total: number;
}

export interface Mesure {
  violations: Violation[];
  /** Vérifications qu'axe ne sait pas trancher (contraste sur un dégradé, texte sur une image…) : à regarder à la main. */
  aVerifier: Violation[];
}

/**
 * Lance axe-core sur la page telle qu'elle est et rend toutes les violations (toutes gravités) et les points à vérifier à la
 * main. `exclure` : sélecteurs laissés hors de la mesure (à justifier à l'appel). `reglesEnPlus` : règles d'axe hors des
 * étiquettes mesurées, activées en plus (règles expérimentales, ex. `label-content-name-mismatch`, WCAG 2.5.3 ; lot G4).
 */
export async function mesurerAccessibilite(page: Page, exclure: string[] = [], reglesEnPlus: string[] = []): Promise<Mesure> {
  const deja = await page.evaluate('typeof globalThis.axe === "object"');
  if (!deja) {
    await page.evaluate(SOURCE_AXE);
    await page.evaluate(`globalThis.axe.configure({ locale: ${LOCALE_FR} })`);
  }
  const script = `(async () => {
    const contexte = ${JSON.stringify(exclure)}.length ? { include: [document], exclude: ${JSON.stringify(exclure)}.map((s) => [s]) } : document;
    const regles = Object.fromEntries(${JSON.stringify(reglesEnPlus)}.map((id) => [id, { enabled: true }]));
    const r = await globalThis.axe.run(contexte, { runOnly: { type: 'tag', values: ${JSON.stringify(ETIQUETTES_WCAG)} }, rules: regles, resultTypes: ['violations', 'incomplete'] });
    const resume = (v) => ({
      regle: v.id,
      gravite: v.impact || 'inconnue',
      aide: v.help,
      cibles: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
      detail: (v.nodes[0] && v.nodes[0].failureSummary || '').split('\\n').slice(0, 3).join(' '),
      total: v.nodes.length,
    });
    return { violations: r.violations.map(resume), aVerifier: r.incomplete.map(resume) };
  })()`;
  return (await page.evaluate(script)) as Mesure;
}

/** Texte lisible d'une liste de violations, pour un message d'échec. */
export function decrire(violations: Violation[]): string {
  return violations.map((v) => `- [${v.gravite}] ${v.regle} (${v.total}) : ${v.aide}\n    ${v.cibles.join('\n    ')}\n    ${v.detail}`).join('\n');
}

/** Gravités qui font échouer un essai (critère d'acceptation d'US-047 : 0 violation « serious » ou « critical »). */
export function graves(violations: Violation[]): Violation[] {
  return violations.filter((v) => GRAVITES_BLOQUANTES.has(v.gravite));
}

/** Aucune violation grave relevée par axe sur l'écran montré, en clair puis en sombre. */
export async function lisibleClairEtSombre(page: Page, ecran: string): Promise<void> {
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
    const axe = graves((await mesurerAccessibilite(page)).violations);
    expect.soft(axe, `${ecran} (${theme})\n${decrire(axe)}`).toEqual([]);
  }
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
}
