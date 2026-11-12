/**
 * SM-29 — instruments de relevé exécutés DANS la page de l'application réelle : contraste (WCAG 2.x AA), focus visible, débordement
 * horizontal, taille de fenêtre et zoom. Repris de `tests/qualite/studio-performance.spec.ts` (SM-02, étape 5), dont le fichier est une
 * spec (non importable) ; la copie est dite à la fiche de SM-29. Écrits en texte : le typage de ce dossier est celui de Node, sans les
 * types du navigateur.
 */
import type { ElectronApplication, Page } from '@playwright/test';

/** Contraste (WCAG 2.x) de tous les textes visibles de l'écran courant : pires cas et nombre sous le seuil AA. */
export const CODE_CONTRASTE = `(() => {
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

export async function releveContraste(page: Page): Promise<{ total: number; sous: number; pires: { texte: string; ratio: number; taille: number }[] }> {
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
export async function releveFocus(page: Page, maxTab: number, confinerA?: string) {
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
export const CODE_DEBORDEMENT = `(() => {
  const largeur = document.documentElement.clientWidth;
  const hors = [];
  for (const el of Array.from(document.body.querySelectorAll('button, a, input, select, textarea, [role="tab"], h1, h2'))) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || getComputedStyle(el).visibility === 'hidden') continue;
    if (r.right > largeur + 1 || r.left < -1) hors.push(el.tagName.toLowerCase() + ' « ' + (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 30) + ' »');
  }
  return { defilementHorizontal: document.documentElement.scrollWidth > largeur + 1, largeur, hauteur: document.documentElement.clientHeight, horsFenetre: hors.length, exemples: hors.slice(0, 4) };
})()`;

export async function releveDebordement(page: Page): Promise<{ defilementHorizontal: boolean; largeur: number; hauteur: number; horsFenetre: number; exemples: string[] }> {
  return page.evaluate(CODE_DEBORDEMENT);
}

export async function fenetre(app: ElectronApplication, largeur: number, hauteur: number, zoom: number) {
  await app.evaluate(({ BrowserWindow }, [l, h, z]) => {
    const w = BrowserWindow.getAllWindows()[0]!;
    if (w.isMaximized()) w.unmaximize();
    w.setContentSize(l!, h!);
    w.webContents.setZoomFactor(z!);
  }, [largeur, hauteur, zoom] as const);
  await new Promise((r) => setTimeout(r, 400));
}
