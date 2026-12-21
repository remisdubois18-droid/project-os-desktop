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
const mesure = (ignorer: string) => `(() => {
  const masques = ${JSON.stringify(ignorer)} ? Array.from(document.querySelectorAll(${JSON.stringify(ignorer)})) : [];
  const anciens = masques.map((e) => e.style.display);
  masques.forEach((e) => { e.style.display = 'none'; });
  const d = document.documentElement;
  const c = document.querySelector('.content');
  const texte = (document.body.innerText || '');
  const valeurs = Array.from(document.querySelectorAll('input, textarea')).map((e) => e.value || '').join('\\n');
  masques.forEach((e, i) => { e.style.display = anciens[i]; });
  return { document: d.scrollWidth - d.clientWidth, contenu: c ? c.scrollWidth - c.clientWidth : 0, texte, valeurs };
})()`;

const INTERDITS: [string, RegExp][] = [
  ['« (s) »', /\w\(s\)/],
  ['« dérogation »', /d[ée]rogation/i],
  ['« Phase » pour une étape', /\bPhases?\b/],
  ['apostrophe droite dans un mot', /\p{L}'\p{L}/u],
  ['clé technique', /\b(builtin\.|undefined|\[object|NaN\b|null\b|projects\.|items\.|meetings\.|FORBIDDEN|NOT_FOUND|VALIDATION)/],
  // Identifiant technique : UUID, ou « agenda.<identifiant>.notes » (nom de champ suivi d'un identifiant).
  ['identifiant', /\b[0-9a-f]{8}-[0-9a-f]{4}(?:-[0-9a-f]+)+\b|\b[a-z]+\.[0-9a-f]{8,}(?:-[0-9a-f]+)*\.[a-z]+\b|\b[a-z]+\.[0-9a-f]{8,}(?:-[0-9a-f]+)*\b/],
  // Une lettre avant le tiret bas suffit (a_faire) ; une seule bosse suffit (methodKey, projectId, currentPhase). La bosse doit être un
  // mot technique (Key, Id, Phase…) : les libellés de boutons collés par `innerText` (« lettresRenommerOuvrir ») sont du français.
  ['valeur ou clé brute (snake_case, camelCase, état en anglais)', /\b([a-z]+_[a-z_]+|[a-z]{2,}(?:[A-Z][a-z]*)*(?:Key|Ids?|Phase|Kind|Type|Status|State|Ref|At|By|Date|Name|Url|Count|Rev|Index)|closed|archived)\b/],
  ['anglais courant', /\b(Loading|Error|Cancel|Delete|Save|Submit|Search|Settings|Dashboard|Overview|Please|Failed|Undefined|Warning|Close)\b/],
];

/** Vérifie l'écran courant : pas de défilement horizontal, aucun mot interdit. `libelle` nomme l'écran dans le message. */
export async function controlerEcran(page: Page, libelle: string, options: { tolere?: RegExp[]; ignorer?: string } = {}): Promise<void> {
  const m = (await page.evaluate(mesure(options.ignorer ?? ''))) as { document: number; contenu: number; texte: string; valeurs: string };
  expect(m.document, `${libelle} : le document défile horizontalement`).toBeLessThanOrEqual(1);
  expect(m.contenu, `${libelle} : la zone de contenu défile horizontalement`).toBeLessThanOrEqual(1);
  // Les saisies de la personne (champs) ne sont pas du texte du produit : seul le texte affiché est contrôlé.
  const entorse = entorseDeTexte(m.texte, options.tolere ?? []);
  if (entorse) throw new Error(`${libelle} : ${entorse}`);
}

/** Cherche, dans le texte affiché, un mot interdit non toléré ; rend le message de l'entorse, ou null (fonction pure, essayée sans Electron). */
export function entorseDeTexte(texte: string, tolere: RegExp[] = []): string | null {
  // Une tolérance n'excuse que le mot entier qu'elle désigne (jamais un mot plus long qui la contient).
  const toleree = (mot: string) =>
    tolere.some((t) => {
      const r = new RegExp(t.source, t.flags.replace(/[gy]/g, ''));
      const m = r.exec(mot);
      return m !== null && m.index === 0 && m[0] === mot;
    });
  for (const [nom, motif] of INTERDITS) {
    // Chaque occurrence est examinée : une occurrence tolérée n'empêche pas de voir les suivantes.
    for (const trouve of texte.matchAll(new RegExp(motif.source, motif.flags.replace('g', '') + 'g'))) {
      if (toleree(trouve[0])) continue;
      const i = trouve.index ?? 0;
      return `${nom} à l'écran → « ${texte.slice(Math.max(0, i - 40), i + 60).replace(/\n/g, ' ⏎ ')} »`;
    }
  }
  return null;
}

/** La fenêtre ouverte tient dans la fenêtre de l'application (1366 × 768) : rien de coupé, boutons du bas atteignables. */
export async function fenetreOuverteVisible(page: Page, libelle: string): Promise<void> {
  const m = (await page.evaluate(`(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return null;
    const r = d.getBoundingClientRect();
    const hautes = Array.from(d.querySelectorAll('button')).map((b) => b.getBoundingClientRect());
    return { gauche: r.left, droite: r.right, haut: r.top, bas: r.bottom, largeur: window.innerWidth, hauteur: window.innerHeight, defile: d.scrollHeight > d.clientHeight + 1 || getComputedStyle(d).overflowY !== 'visible', boutons: hautes.length };
  })()`)) as { gauche: number; droite: number; haut: number; bas: number; largeur: number; hauteur: number; defile: boolean } | null;
  expect(m, `${libelle} : aucune fenêtre ouverte`).not.toBeNull();
  expect(m!.gauche, `${libelle} : fenêtre coupée à gauche`).toBeGreaterThanOrEqual(0);
  expect(m!.droite, `${libelle} : fenêtre coupée à droite`).toBeLessThanOrEqual(m!.largeur + 1);
  expect(m!.haut, `${libelle} : fenêtre coupée en haut`).toBeGreaterThanOrEqual(-1);
  // Plus haute que l'écran : elle doit défiler (sinon des boutons sont hors d'atteinte).
  if (m!.bas > m!.hauteur + 1) expect(m!.defile, `${libelle} : fenêtre plus haute que l'écran et sans défilement`).toBe(true);
}

/** Le contrôle qui a le focus est visible : contour ou ombre portée distincts (pas de focus invisible). */
export async function focusVisible(page: Page, libelle: string): Promise<void> {
  await page.waitForTimeout(150); // attente voulue : contours dessinés en fondu (`transition: all`) avant la mesure
  const m = (await page.evaluate(`(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return { aucun: true };
    const c = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return { aucun: false, nom: (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40), contour: c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0, ombre: c.boxShadow !== 'none', bordure: c.borderColor, visible: r.width > 0 && r.height > 0 };
  })()`)) as { aucun: boolean; nom?: string; contour?: boolean; ombre?: boolean; visible?: boolean };
  expect(m.aucun, `${libelle} : aucun contrôle n'a le focus`).toBe(false);
  expect(m.visible, `${libelle} : le contrôle au focus (« ${m.nom} ») n'est pas affiché`).toBe(true);
  expect(m.contour || m.ombre, `${libelle} : le focus de « ${m.nom} » n'est pas visible (ni contour ni ombre)`).toBe(true);
}
