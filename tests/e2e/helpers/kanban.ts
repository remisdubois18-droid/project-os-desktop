/**
 * Glisser-déposer d'une carte du Kanban piloté comme le ferait une personne : souris réelle, glisser HTML5 natif
 * de Chromium (`dragstart`, `dragover`, `drop`), sans événement simulé.
 *
 * Pourquoi ne pas appeler `locator.dragTo` : Playwright appuie sur le bouton, puis fait défiler la cible dans la
 * zone visible, *puis* déplace la souris. Quand la fenêtre est courte et que la colonne cible déborde du bas, ce
 * défilement se produit entre l'appui et le premier mouvement ; pour lancer le glissement, Chromium refait le test de
 * collision à la position d'appui, dans la mise en page défilée : il tombe dans la colonne, sous la carte, et ne lance
 * aucun glissement (ni `dragstart`, ni dépôt). Relevé sous Linux lors de ce premier correctif : dans la fenêtre de
 * 1280×813 px utiles (écran xvfb de 1440×900), le défilement n'est que de 5 px et `dragTo` réussit ; à 1024×733, il est
 * de 102 px et `dragTo` échoue.
 *
 * Taille de la fenêtre du poste Windows hébergé : 1008×663 px utiles (journal de la recette Windows de 95029868). À cette
 * taille, la carte et le point de dépôt ne sont souvent pas visibles ensemble : le tableau est plus large que sa zone
 * (colonnes d'au moins 200 px), et une colonne de cinq cartes dépasse le bas de la fenêtre. `POS_E2E_WINDOW=1008x663`
 * (voir `applyHostedDisplay`) reproduit cette taille sous Linux.
 *
 * Ici, les deux points (carte, dépôt) sont calculés **avant** d'appuyer, vérifiés atteignables par la souris
 * (`elementFromPoint` : fenêtre, rognage du tableau, notification qui masquerait la cible) et tenus à distance des bords
 * (zone de défilement automatique de Chromium et du tableau). Quand ils ne sont pas visibles ensemble, le tableau
 * (horizontalement) et la zone de contenu (verticalement) sont d'abord défilés d'une quantité calculée qui les y amène
 * tous deux, comme une personne fait défiler avant de saisir la carte ; rien ne défile alors entre l'appui et le dépôt.
 * Quand aucun défilement ne les réunit (cible trop loin de la carte), la carte est saisie puis le pointeur est tenu près
 * du bord, comme une main : défilement automatique de l'application aux bords gauche et droit du tableau (`KanbanView`
 * `autoScroll`, demande B-6, même geste que `kanban-scroll.spec.ts`), défilement de Chromium aux bords haut et bas de la
 * fenêtre (même geste que `d1a-kanban-ordre.spec.ts`, « colonne plus haute que la fenêtre ») ; le point de dépôt est
 * recalculé avant le lâcher. Le glissement est parcouru en plusieurs pas. Un échec dit où il s'est arrêté (fenêtre,
 * points, défilement, événements vus).
 *
 * Le test garde la charge de vérifier le résultat (carte dans la colonne, notification de refus, persistance) :
 * ce module garantit seulement que la carte a été lâchée sur la colonne visée.
 */
import { test, type ElectronApplication, type Page } from '@playwright/test';

/** Types du navigateur décrits ici : les tests sont compilés sans la bibliothèque DOM. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface El {
  contains(other: unknown): boolean;
  closest(selector: string): El | null;
  getBoundingClientRect(): Box;
  getAttribute(name: string): string | null;
  querySelector(selector: string): El | null;
  querySelectorAll(selector: string): ArrayLike<El>;
  dataset: Record<string, string | undefined>;
  parentElement: El | null;
  scrollWidth: number;
  clientWidth: number;
  scrollHeight: number;
  clientHeight: number;
  scrollLeft: number;
  scrollTop: number;
}
export interface Doc {
  querySelector(selector: string): El | null;
  elementFromPoint(x: number, y: number): El | null;
  addEventListener(type: string, listener: (e: { target: unknown }) => void, capture: boolean): void;
}
export interface Win {
  document: Doc;
  innerWidth: number;
  innerHeight: number;
  getComputedStyle(el: El): { overflowY: string };
  __posDnd?: Seen;
}

export interface Point {
  x: number;
  y: number;
}
/** Événements de glisser-déposer vus par la page depuis l'armement (`dragstart`, colonnes ayant reçu un `drop`). */
export interface Seen {
  dragstart: number;
  /** Une entrée par dépôt : le nom accessible (`Colonne <nom>`) et l'identifiant de la colonne qui l'a reçu. */
  drops: { label: string; id: string }[];
}
/** Défilement à ajouter (px) : `dx` au défilement horizontal du tableau, `dy` au défilement vertical de la zone de contenu. */
export interface Shift {
  dx: number;
  dy: number;
}
/** Côté où la cible reste hors de la zone atteignable : -1 à gauche (ou en haut), 1 à droite (ou en bas), 0 atteinte sur cet axe. */
export type Side = -1 | 0 | 1;
export interface Layout {
  win: { w: number; h: number };
  card: Point | null;
  target: Point | null;
  /** Carte et point de dépôt atteignables, aucun défilement à faire avant l'appui. */
  ready: boolean;
  /** Défilement à faire avant l'appui pour réunir la carte et le point de dépôt dans la zone atteignable. */
  move: Shift | null;
  /** Aucun défilement ne les réunit : défilement qui amène la carte seule, au plus près de la cible (`null` : cible hors d'atteinte). */
  near: Shift | null;
  /** Où est la cible, au défilement actuel, par rapport à la zone atteignable. */
  side: { x: Side; y: Side };
  /** Abscisse de dépôt dans la colonne cible quand elle est atteinte horizontalement. */
  aimX: number | null;
  /** Bords du tableau, haut de la zone de contenu et défilements (actuel / maximal), pour le diagnostic et le maintien au bord. */
  view: { left: number; right: number; paneTop: number; scrollLeft: number; maxLeft: number; scrollTop: number; maxTop: number } | null;
}

/** Zone de défilement automatique des bords pendant un glisser : le pointeur reste en deçà (px). */
export const EDGE = 48;
/** Part visible minimale (px) de la carte et de la colonne cible quand le défilement est calculé. */
const MARGIN = 24;

/**
 * Une colonne du tableau se vise par son **nom** (`Colonne <nom>` : nom accessible de la colonne) ou, quand deux colonnes
 * portent le même nom, par son identifiant (`data-column-id`). Les colonnes sont libres (K-LIBRE) : l'étape de la méthode
 * n'est plus un attribut de la colonne.
 */
export type ColumnRef = { name: string } | { id: string };

/** Où lâcher la carte dans la colonne : juste avant une carte, juste après une carte, ou en bas de la colonne. */
export type Position = { before: string } | { after: string } | { bottom: true };
export type DropSpot = ColumnRef & Position;

/**
 * Noms des colonnes de départ d'un projet de la « Méthode simple » (une colonne par étape, aux noms de la méthode : crochet de
 * création de projet, migration `boards.0004`). Les essais gardent leurs clés d'étape lisibles ; la colonne se vise par son nom.
 */
export const START_COLUMN: Readonly<Record<string, string>> = {
  a_faire: 'À faire',
  en_cours: 'En cours',
  bloquee: 'Bloquée',
  terminee: 'Terminée',
  annulee: 'Annulée',
  fait: 'Fait',
  en_validation: 'En validation',
};

/** Sélecteur CSS d'une colonne (le nom est mis entre guillemets, ceux du nom sont échappés). */
export function columnSelector(column: ColumnRef): string {
  if ('id' in column) return `.kanban-col[data-column-id="${column.id}"]`;
  return `.kanban-col[aria-label="Colonne ${column.name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
}

/** Sélecteur d'une carte posée dans la colonne visée. */
export const cardIn = (column: ColumnRef, ref: string): string => `${columnSelector(column)} .kanban-card[data-item-ref="${ref}"]`;

const columnText = (column: ColumnRef): string => ('id' in column ? `la colonne ${column.id}` : `« ${column.name} »`);
const spotText = (column: ColumnRef, pos?: Position): string => {
  const where = !pos ? '' : 'before' in pos ? `avant ${pos.before} dans ` : 'after' in pos ? `après ${pos.after} dans ` : 'en bas de ';
  return `${where}${columnText(column)}`;
};

/**
 * Fenêtre d'essai réduite : `POS_E2E_WINDOW=LxH` (par exemple `1008x663`, la fenêtre du poste Windows hébergé) fixe la taille
 * utile (zone de la page, en px) de la fenêtre principale ; sans cette variable, ne fait rien. À appeler après chaque
 * `launch`. Honorée seulement par les parcours qui l'appellent (`grep applyHostedDisplay tests/e2e`) : ailleurs, la
 * variable est sans effet.
 */
export async function applyHostedDisplay(app: ElectronApplication): Promise<void> {
  const m = /^(\d{3,5})x(\d{3,5})$/.exec(process.env.POS_E2E_WINDOW ?? '');
  if (!m) return;
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setContentSize(size.w, size.h), { w: Number(m[1]), h: Number(m[2]) });
}

/** Arme l'enregistreur d'événements de la page et le remet à zéro. */
export async function arm(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = globalThis as unknown as Win;
    if (w.__posDnd) {
      w.__posDnd.dragstart = 0;
      w.__posDnd.drops = [];
      return;
    }
    const seen: Seen = { dragstart: 0, drops: [] };
    w.__posDnd = seen;
    w.document.addEventListener('dragstart', () => void seen.dragstart++, true);
    w.document.addEventListener(
      'drop',
      (e) => {
        const col = (e.target as El).closest('.kanban-col');
        seen.drops.push({ label: col?.getAttribute('aria-label') ?? '?', id: col?.dataset.columnId ?? '?' });
      },
      true,
    );
  });
}

export const seenBy = (page: Page): Promise<Seen> => page.evaluate(() => ({ ...(globalThis as unknown as Win).__posDnd! }));

const droppedOn = (seen: Seen, column: ColumnRef): boolean =>
  seen.drops.some((d) => ('id' in column ? d.id === column.id : d.label === `Colonne ${column.name}`));

/**
 * Points d'appui (carte) et de dépôt (colonne, ou position précise dans la colonne), ou `null` quand le point n'est pas
 * atteignable par la souris : hors fenêtre, rogné par le tableau, masqué par un autre élément (notification, dialogue) ou
 * trop près d'un bord. Sans position : dans le haut de la colonne (en-tête et premières cartes), la partie la plus souvent
 * visible. « Avant X » vise le haut de la carte X, « après X » son bas, « en bas » juste sous la dernière carte de la colonne
 * (hors la carte glissée) ; une colonne vide se vise dans son haut. Quand ce point est hors de la fenêtre, une autre
 * ordonnée qui donne **la même place** est visée : l'application place la carte d'après le nombre de cartes affichées dont
 * le milieu est au-dessus du pointeur (`insertionIndex`), donc « en bas » est aussi la moitié basse de la dernière carte,
 * « avant X » la bande entre le milieu de la carte précédente et celui de X.
 *
 * Calcule aussi le défilement à faire avant l'appui (`move`), ou, quand aucun ne réunit la carte et le dépôt, celui qui amène
 * la carte seule au plus près de la cible (`near`). `shift`, s'il est donné, est appliqué avant la mesure.
 */
function layout(page: Page, ref: string, column: ColumnRef, pos: Position | undefined, shift?: Shift): Promise<Layout> {
  return page.evaluate(
    ({ ref, selector, pos, edge, margin, shift }) => {
      const w = globalThis as unknown as Win;
      const d = w.document;
      const card = d.querySelector(`.kanban-card[data-item-ref="${ref}"]`);
      const col = d.querySelector(selector);
      const board = col?.closest('.kanban') ?? null;
      const win = { w: w.innerWidth, h: w.innerHeight };
      if (!card || !col || !board) return { win, card: null, target: null, ready: false, move: null, near: null, side: { x: 0, y: 0 }, aimX: null, view: null } as Layout;
      // Zone qui fait défiler le tableau verticalement (`.content`) : premier ancêtre qui défile et déborde.
      let pane = board.parentElement;
      while (pane && !(/(auto|scroll)/.test(w.getComputedStyle(pane).overflowY) && pane.scrollHeight > pane.clientHeight + 1)) pane = pane.parentElement;
      if (shift) {
        board.scrollLeft += shift.dx;
        if (pane) pane.scrollTop += shift.dy;
      }
      const mid = (lo: number, hi: number) => (hi > lo ? (lo + hi) / 2 : null);
      const reach = (el: El, x: number | null, y: number | null): Point | null => {
        if (x === null || y === null) return null;
        const hit = d.elementFromPoint(x, y);
        return hit && el.contains(hit) ? { x: Math.round(x), y: Math.round(y) } : null;
      };
      const c = card.getBoundingClientRect();
      const t = col.getBoundingClientRect();
      const b = board.getBoundingClientRect();
      // Tableau plus large que la fenêtre : l'application le fait défiler près de ses bords pendant un glisser
      // (KanbanView `autoScroll`, demande B-6) ; le point de dépôt reste hors de cette zone, sinon la mise en page
      // bougerait sous le pointeur.
      const inset = board.scrollWidth > board.clientWidth ? Math.min(96, (b.right - b.left) / 4) + 4 : 0;
      const left = b.left + inset;
      const right = Math.min(b.right - inset, win.w - edge);
      const top = edge;
      const bottom = win.h - edge;
      const cardX = mid(Math.max(c.left, left), Math.min(c.right, right));
      const cardY = mid(Math.max(c.top, top), Math.min(c.bottom, bottom));
      const targetX = mid(Math.max(t.left, left), Math.min(t.right, right));
      // Ordonnées de dépôt qui donnent la même place (`lo`…`hi`) et point visé de préférence (`at`).
      const centre = (r: Box) => (r.top + r.bottom) / 2;
      const others = Array.from(col.querySelectorAll('.kanban-card')).filter((e) => e.dataset.itemRef !== ref);
      const rs = others.map((e) => e.getBoundingClientRect());
      const head = { lo: t.top + 24, hi: t.bottom - 16, at: t.top + 60 };
      let span: { lo: number; hi: number; at: number } | null = null;
      if (!pos) span = head;
      else if ('bottom' in pos) {
        const r = rs[rs.length - 1];
        span = r ? { lo: centre(r) + 6, hi: t.bottom - 6, at: r.bottom + 14 < t.bottom - 4 ? r.bottom + 14 : r.bottom - 6 } : head;
      } else {
        const i = others.findIndex((e) => e.dataset.itemRef === ('before' in pos ? pos.before : pos.after));
        const r = rs[i];
        const prev = rs[i - 1];
        const next = rs[i + 1];
        if (r) {
          span =
            'before' in pos
              ? { lo: prev ? centre(prev) + 6 : t.top + 24, hi: centre(r) - 6, at: r.top + 6 }
              : { lo: centre(r) + 6, hi: next ? centre(next) - 6 : t.bottom - 6, at: r.bottom - 6 };
        }
      }
      let targetY: number | null = null;
      if (span) {
        const lo = Math.max(span.lo, top);
        const hi = Math.min(span.hi, bottom);
        if (pos ? hi >= lo : hi > lo) targetY = Math.min(Math.max(span.at, lo), hi);
      }
      const from = reach(card, cardX, cardY);
      const to = reach(col, targetX, targetY);

      // Défilements possibles. Intervalle de décalages d pour lesquels [lo − d, hi − d] recouvre [a, z] d'au moins `need` px.
      type Range = [number, number];
      const over = (lo: number, hi: number, a: number, z: number, need: number): Range => [lo - z + need, hi - a - need];
      const and = (...list: Range[]): Range => [Math.max(...list.map((r) => r[0])), Math.min(...list.map((r) => r[1]))];
      const empty = (r: Range) => Math.ceil(r[0]) > Math.floor(r[1]);
      // Aucun défilement s'il suffit ; sinon le milieu de l'intervalle (le plus loin de ses deux bords).
      const pick = (r: Range): number | null => (empty(r) ? null : r[0] <= 0 && r[1] >= 0 ? 0 : Math.round((Math.ceil(r[0]) + Math.floor(r[1])) / 2));
      const pr = pane ? pane.getBoundingClientRect() : null;
      const paneTop = pr ? pr.top : 0;
      const view = {
        left: Math.round(b.left),
        right: Math.round(b.right),
        paneTop: Math.round(paneTop),
        scrollLeft: Math.round(board.scrollLeft),
        maxLeft: board.scrollWidth - board.clientWidth,
        scrollTop: pane ? Math.round(pane.scrollTop) : 0,
        maxTop: pane ? pane.scrollHeight - pane.clientHeight : 0,
      };
      // Bande verticale du calcul : celle de la fenêtre, restreinte à la partie visible de la zone de contenu.
      const fTop = Math.max(top, paneTop + edge);
      const fBottom = Math.min(bottom, pr && pane ? pr.top + pane.clientHeight - edge : bottom);
      const limX: Range = [-view.scrollLeft, view.maxLeft - view.scrollLeft];
      const limY: Range = [-view.scrollTop, view.maxTop - view.scrollTop];
      const cardRX = and(over(c.left, c.right, left, right, margin), limX);
      const cardRY = and(over(c.top, c.bottom, fTop, fBottom, margin), limY);
      const colRX = and(over(t.left, t.right, left, right, margin), limX);
      const spanRY = span ? and(over(span.lo, span.hi, fTop, fBottom, 8), limY) : null;
      const atRY = span && pos ? and(over(span.at, span.at, fTop + 4, fBottom - 4, 0), limY) : null;
      const fx = pick(and(cardRX, colRX));
      const fyAt = atRY ? pick(and(cardRY, atRY)) : null;
      const fySpan = spanRY ? pick(and(cardRY, spanRY)) : null;
      const atInBand = !!span && span.at >= top && span.at <= bottom;
      let ready = false;
      let move: Shift | null = null;
      // Point préféré hors de la fenêtre mais atteignable en défilant : défiler d'abord ; sinon une autre ordonnée de même place.
      if (pos && span && !atInBand && fx !== null && fyAt !== null) move = { dx: fx, dy: fyAt };
      else if (from && to) ready = true;
      else if (fx !== null && fySpan !== null) move = { dx: fx, dy: fySpan };
      // Sans défilement commun : la carte seule, à l'extrémité de ses défilements possibles la plus proche de la cible.
      const toward = (own: Range, goal: Range | null): number | null => {
        if (!goal || empty(own) || empty(goal)) return null;
        if (Math.ceil(goal[0]) > Math.floor(own[1])) return Math.floor(own[1]);
        if (Math.floor(goal[1]) < Math.ceil(own[0])) return Math.ceil(own[0]);
        return pick(and(own, goal));
      };
      const goalY = atRY && !empty(atRY) ? atRY : spanRY;
      const nx = toward(cardRX, colRX);
      const ny = toward(cardRY, goalY);
      const near = !ready && !move && nx !== null && ny !== null ? { dx: nx, dy: ny } : null;
      // Côté de la cible au défilement actuel (décalage nul hors de l'intervalle). À l'horizontale, la colonne n'est tenue pour
      // atteinte qu'à moitié visible dans la bande, pour que le dépôt ne se fasse pas au ras de la zone de défilement.
      const sideOf = (r: Range | null): Side => (!r ? 0 : r[0] > 0 ? 1 : r[1] < 0 ? -1 : 0);
      const side = {
        x: sideOf(over(t.left, t.right, left, right, Math.max(margin, Math.min(t.right - t.left, right - left) / 2))),
        y: sideOf(!span ? null : atRY && !empty(atRY) ? over(span.at, span.at, fTop + 4, fBottom - 4, 0) : over(span.lo, span.hi, fTop, fBottom, 8)),
      };
      return { win, card: from, target: to, ready, move, near, side, aimX: targetX === null ? null : Math.round(targetX), view } as Layout;
    },
    { ref, selector: columnSelector(column), pos, edge: EDGE, margin: MARGIN, shift },
  );
}

export const describe = (l: Layout): string =>
  `fenêtre ${l.win.w}×${l.win.h} px, carte ${l.card ? `atteignable en (${l.card.x}, ${l.card.y})` : 'non atteignable'}, ` +
  `colonne cible ${l.target ? `atteignable en (${l.target.x}, ${l.target.y})` : 'non atteignable'}` +
  (l.view
    ? `, tableau de ${l.view.left} à ${l.view.right} px défilé de ${l.view.scrollLeft} px sur ${l.view.maxLeft}, contenu défilé de ${l.view.scrollTop} px sur ${l.view.maxTop}`
    : '');

const add = (a: Shift, b: Shift): Shift => ({ dx: a.dx + b.dx, dy: a.dy + b.dy });

/**
 * Attend une mise en page stable (deux mesures identiques) et y amène la carte et le point de dépôt, en défilant avant l'appui
 * quand il le faut. Rend la mesure finale, le défilement fait, et `auto` quand seule la carte a pu être amenée (le dépôt
 * demandera le défilement automatique pendant le glisser).
 */
async function prepare(page: Page, ref: string, column: ColumnRef, pos: Position | undefined, label: string): Promise<{ last: Layout; shifted: Shift; auto: boolean }> {
  const deadline = Date.now() + 10_000;
  let shifted: Shift = { dx: 0, dy: 0 };
  let previous = '';
  let last = await layout(page, ref, column, pos);
  for (;;) {
    const now = JSON.stringify(last);
    if (now === previous) {
      if (last.ready) return { last, shifted, auto: false };
      const step = last.move ?? last.near;
      if (step && (step.dx !== 0 || step.dy !== 0)) {
        await layout(page, ref, column, pos, step);
        shifted = add(shifted, step);
      } else if (!last.move && last.near && last.card) return { last, shifted, auto: true };
    }
    if (Date.now() > deadline) {
      throw new Error(
        `Glisser-déposer de ${label} impossible avant l'appui : ${describe(last)}` +
          (shifted.dx || shifted.dy ? ` (défilé de ${shifted.dx} px à l'horizontale et ${shifted.dy} px à la verticale)` : '') +
          (!last.move && !last.near && !last.ready ? ' ; la colonne cible reste hors d\'atteinte, même en défilant.' : '.'),
      );
    }
    previous = now;
    await page.waitForTimeout(100); // attente voulue : rythme du sondage de la disposition (boucle bornée par l'échéance)
    last = await layout(page, ref, column, pos);
  }
}

/**
 * Glissement en cours : tient le pointeur près du bord, du côté de la cible, tant qu'elle n'est pas atteinte sur l'axe. Bords
 * gauche et droit du tableau (à 50 px : zone de défilement de l'application, comme `kanban-scroll.spec.ts`), bords bas et haut
 * de la fenêtre (à 30 px : défilement de Chromium, comme `d1a-kanban-ordre.spec.ts`). S'arrête aussi quand plus rien ne défile.
 */
async function holdNearEdge(page: Page, probe: () => Promise<Layout>, axis: 'x' | 'y', holdY: number): Promise<Layout> {
  let l = await probe();
  let still = 0;
  let mark = '';
  for (let i = 0; i < 300 && l.side[axis] !== 0 && l.view && still < 25; i++) {
    const v = l.view;
    const p =
      axis === 'x'
        ? { x: l.side.x > 0 ? v.right - 50 - (i % 3) : v.left + 50 + (i % 3), y: holdY }
        : { x: l.aimX ?? (v.left + v.right) / 2, y: l.side.y > 0 ? l.win.h - 30 - (i % 3) : Math.max(v.paneTop, 0) + 30 + (i % 3) };
    await page.mouse.move(p.x, p.y);
    if (axis === 'y') await page.waitForTimeout(30); // attente voulue : rythme du maintien au bord bas (défilement automatique)
    l = await probe();
    const now = `${l.view?.scrollLeft}/${l.view?.scrollTop}`;
    still = now === mark ? still + 1 : 0;
    mark = now;
  }
  return l;
}

/**
 * Glissement par le défilement automatique (bouton déjà appuyé sur la carte en `from`) : lance le glissement, tient le
 * pointeur au bord jusqu'à ce que la colonne cible soit atteinte, puis vise le point de dépôt recalculé, en un seul pas
 * (sans repasser par une zone de défilement). Rend le point de dépôt, ou `null` quand Chromium n'a pas lancé le glissement.
 */
async function dragByAutoScroll(page: Page, ref: string, column: ColumnRef, pos: Position | undefined, label: string, first: Layout, from: Point): Promise<{ to: Point; text: string } | null> {
  const probe = () => layout(page, ref, column, pos);
  const v = first.view!;
  const start =
    first.side.x !== 0
      ? { x: first.side.x > 0 ? v.right - 50 : v.left + 50, y: from.y }
      : first.side.y !== 0
        ? { x: first.aimX ?? from.x, y: first.side.y > 0 ? first.win.h - 30 : Math.max(v.paneTop, 0) + 30 }
        : { x: first.aimX ?? from.x, y: from.y };
  await page.mouse.move(start.x, start.y, { steps: Math.min(30, Math.max(6, Math.ceil(Math.hypot(start.x - from.x, start.y - from.y) / 24))) });
  if ((await seenBy(page)).dragstart === 0) return null;
  let l = await holdNearEdge(page, probe, 'x', from.y);
  if (l.aimX === null) throw new Error(`Glisser-déposer de ${label} : le défilement automatique du tableau n'a pas amené la colonne cible (${describe(l)}).`);
  if (l.side.y !== 0) l = await holdNearEdge(page, probe, 'y', from.y);
  // Approche : le point de dépôt est visé dès qu'il existe (le défilement de Chromium s'arrête quand le pointeur quitte le bord),
  // puis remesuré jusqu'à ce qu'il ne bouge plus.
  for (let k = 0; k < 30; k++) {
    if (l.target) await page.mouse.move(l.target.x, l.target.y);
    await page.waitForTimeout(100); // attente voulue : rythme de la visée, remesurée jusqu'à un point de dépôt stable
    const n = await probe();
    if (n.target && l.target && n.target.x === l.target.x && n.target.y === l.target.y) return { to: n.target, text: describe(n) };
    l = n;
  }
  throw new Error(`Glisser-déposer de ${label} : point de dépôt non atteint après le défilement automatique (${describe(l)}).`);
}

/**
 * Glisse la carte `ref` à la souris vers une colonne (dans son haut) ou vers une position précise de la colonne. Échoue si
 * Chromium ne lance pas le glissement ou si le dépôt n'atteint pas la colonne. Points calculés **avant** l'appui, vérifiés
 * atteignables et tenus à distance des bords, après un défilement calculé quand la carte et le dépôt ne sont pas visibles
 * ensemble ; rien ne défile alors entre l'appui et le dépôt. Quand aucun défilement ne les réunit, défilement automatique
 * pendant le glisser (pointeur tenu au bord), puis point de dépôt recalculé. Le glissement est parcouru en plusieurs pas,
 * comme une main. Quand aucun `dragstart` n'a été vu (rien n'a alors été déplacé), une seconde tentative est faite pour le
 * diagnostic : hors Windows, un glissement qui ne démarre qu'au second geste fait échouer le parcours (défaut de
 * l'application ou de l'essai, jamais une réussite) ; sous Windows seulement, il est toléré et tracé (annotation
 * `dnd-seconde-tentative`, console), le glisser natif n'y ayant pas encore été éprouvé. Un glissement lancé dont le dépôt
 * échoue n'est jamais rejoué. `onHold` s'exécute pendant le maintien, juste avant le lâcher (capture d'écran du trait
 * d'insertion). Le test garde la charge de vérifier le résultat.
 */
async function dragTo(page: Page, ref: string, column: ColumnRef, pos: Position | undefined, onHold?: () => Promise<void>): Promise<void> {
  const label = `${ref} → ${spotText(column, pos)}`;
  // La carte et la colonne visée sont amenées dans la fenêtre *avant* l'appui : le haut de la colonne en haut de la zone
  // visible (la colonne est plus haute que la fenêtre quand elle compte beaucoup de cartes : voir `kanban-scroll.spec.ts`).
  // Quand cela ne suffit pas à les réunir (fenêtre étroite ou courte), `prepare` complète par un défilement calculé.
  await page.locator(columnSelector(column)).evaluate((el) => (el as unknown as { scrollIntoView(o: unknown): void }).scrollIntoView({ block: 'start' }));
  await page.locator(`.kanban-card[data-item-ref="${ref}"]`).scrollIntoViewIfNeeded();
  let report = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    await arm(page);
    const { last, shifted, auto } = await prepare(page, ref, column, pos, label);
    const from = last.card!;
    let text = describe(last);
    if (shifted.dx || shifted.dy) text += ` (défilé avant l'appui de ${shifted.dx} px à l'horizontale et ${shifted.dy} px à la verticale)`;
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    let to: Point | null = null;
    try {
      if (!auto) {
        to = last.target!;
        const distance = Math.hypot(to.x - from.x, to.y - from.y);
        await page.mouse.move(to.x, to.y, { steps: Math.min(30, Math.max(6, Math.ceil(distance / 24))) });
      } else {
        const done = await dragByAutoScroll(page, ref, column, pos, label, last, from);
        if (done) {
          to = done.to;
          text += ` ; défilement automatique pendant le glisser, puis ${done.text}`;
        }
      }
      if (to) {
        if (pos) {
          // Une main ne s'arrête jamais net : quelques petits mouvements sur place font arriver `dragover` à la position finale
          // (le dernier pas d'un déplacement synthétique n'en produit pas toujours un avant le lâcher). La fin reste sur place :
          // à la limite de deux zones de la carte, chaque pixel ferait un `dragenter` sans jamais de `dragover`.
          for (const dy of [1, 0, 0, 0]) {
            await page.mouse.move(to.x, to.y + dy);
            await page.waitForTimeout(60); // attente voulue : rythme des petits mouvements avant le lâcher
          }
        }
        if (onHold) await onHold();
      }
    } finally {
      await page.mouse.up();
    }
    const seen = await seenBy(page);
    console.log(`[e2e] glisser ${label} : ${text}`);
    const started = to !== null;
    if (seen.dragstart > 0 && started) {
      if (!droppedOn(seen, column)) {
        throw new Error(`Glisser-déposer de ${label} : le glissement a démarré mais le dépôt n'a pas atteint la colonne (dépôts vus : ${seen.drops.map((d) => d.label).join(', ') || 'aucun'} ; ${text}).`);
      }
      if (attempt > 1) {
        if (process.platform !== 'win32') {
          throw new Error(`${report} Le glissement n'a démarré qu'au second geste : toléré sous Windows seulement, refusé ici.`);
        }
        test.info().annotations.push({ type: 'dnd-seconde-tentative', description: report });
        console.warn(`[e2e] ${report}`);
      }
      return;
    }
    if (seen.dragstart > 0) {
      throw new Error(`Glisser-déposer de ${label} : le glissement a démarré tard, après le départ vers le bord ; il n'est pas rejoué (${text}).`);
    }
    report = `Glissement de ${label} : aucun dragstart à la tentative ${attempt} (${text}).`;
  }
  throw new Error(`${report} Chromium n'a pas lancé le glissement HTML5 de la carte, deux fois de suite.`);
}

/** Glisse la carte `ref` à la souris jusqu'à une colonne. */
export const dragCardToColumn = (page: Page, ref: string, column: ColumnRef, onHold?: () => Promise<void>): Promise<void> => dragTo(page, ref, column, undefined, onHold);

/** Glisse la carte `ref` à la souris jusqu'à une position précise d'une colonne. */
export const dragCardToPosition = (page: Page, ref: string, spot: DropSpot, onHold?: () => Promise<void>): Promise<void> => {
  const { before, after, bottom } = spot as { before?: string; after?: string; bottom?: true };
  const pos: Position = before !== undefined ? { before } : after !== undefined ? { after } : { bottom: bottom! };
  const column: ColumnRef = 'id' in spot ? { id: spot.id } : { name: spot.name };
  return dragTo(page, ref, column, pos, onHold);
};
