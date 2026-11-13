/**
 * W3-1 — contrôles d'écran communs au parcours « sans IA » (fichier propre à W3-1) : taille de fenêtre, débordement
 * horizontal, mots interdits à l'écran (anglais courant, clé technique, « Phase », « (s) », « dérogation », apostrophe droite).
 */
import { expect, type ElectronApplication, type Page } from '@playwright/test';

export async function fenetre(app: ElectronApplication, largeur = 1366, hauteur = 768): Promise<void> {
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(w!, h!);
  }, [largeur, hauteur] as const);
}

/** Mesure faite dans la page (texte : le projet des essais n'a pas la bibliothèque DOM). */
const MESURE = `(() => {
  const d = document.documentElement;
  const c = document.querySelector('.content');
  const texte = (document.body.innerText || '');
  const valeurs = Array.from(document.querySelectorAll('input, textarea')).map((e) => e.value || '').join('\\n');
  return { document: d.scrollWidth - d.clientWidth, contenu: c ? c.scrollWidth - c.clientWidth : 0, texte, valeurs };
})()`;

const INTERDITS: [string, RegExp][] = [
  ['« (s) »', /\w\(s\)/],
  ['« dérogation »', /d[ée]rogation/i],
  ['« Phase » pour une étape', /\bPhases?\b/],
  ['apostrophe droite dans un mot', /\p{L}'\p{L}/u],
  ['clé technique', /\b(builtin\.|undefined|\[object|NaN\b|null\b|projects\.|items\.|meetings\.|FORBIDDEN|NOT_FOUND|VALIDATION)/],
  ['anglais courant', /\b(Loading|Error|Cancel|Delete|Save|Submit|Search|Settings|Dashboard|Overview|Please|Failed|Undefined|Warning|Close)\b/],
];

/** Vérifie l'écran courant : pas de défilement horizontal, aucun mot interdit. `libelle` nomme l'écran dans le message. */
export async function controlerEcran(page: Page, libelle: string, options: { tolere?: RegExp[] } = {}): Promise<void> {
  const m = (await page.evaluate(MESURE)) as { document: number; contenu: number; texte: string; valeurs: string };
  expect(m.document, `${libelle} : le document défile horizontalement`).toBeLessThanOrEqual(1);
  expect(m.contenu, `${libelle} : la zone de contenu défile horizontalement`).toBeLessThanOrEqual(1);
  // Les saisies de la personne (champs) ne sont pas du texte du produit : seul le texte affiché est contrôlé.
  const texte = m.texte;
  for (const [nom, motif] of INTERDITS) {
    const trouve = texte.match(motif);
    if (trouve && !(options.tolere ?? []).some((t) => t.test(trouve[0]))) {
      const i = trouve.index ?? 0;
      throw new Error(`${libelle} : ${nom} à l'écran → « ${texte.slice(Math.max(0, i - 40), i + 60).replace(/\n/g, ' ⏎ ')} »`);
    }
  }
}
