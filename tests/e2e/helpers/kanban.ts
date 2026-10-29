/**
 * Glisser-déposer d'une carte du Kanban piloté comme le ferait une personne : souris réelle, glisser HTML5 natif
 * de Chromium (`dragstart`, `dragover`, `drop`), sans événement simulé.
 *
 * Pourquoi ne pas appeler `locator.dragTo` : Playwright appuie sur le bouton, puis fait défiler la cible dans la
 * zone visible, *puis* déplace la souris. Quand la fenêtre est courte et que la colonne cible déborde du bas, ce
 * défilement se produit entre l'appui et le premier mouvement ; pour lancer le glissement, Chromium refait le test de
 * collision à la position d'appui, dans la mise en page défilée : il tombe dans la colonne, sous la carte, et ne lance
 * aucun glissement (ni `dragstart`, ni dépôt). Marge de la carte : la moitié de sa hauteur (le pointeur est à son
 * centre) ; une carte plus courte a moins de marge. Relevé sous Linux lors du correctif (non remesuré depuis) : dans
 * la fenêtre de 1280×813 px utiles (écran xvfb de 1440×900), le défilement n'est que de 5 px, le pointeur reste sur la
 * carte et `dragTo` réussit ; à 1024×733, il est de 102 px et `dragTo` échoue. Avec `POS_E2E_WINDOW=1024x700` (voir
 * `applyHostedDisplay`), `dragTo` échoue comme sous Windows ; ce module y réussit. **Hypothèse, non mesurée** : l'écran
 * du poste Windows hébergé (1024×768 supposé) raccourcit ainsi la fenêtre ; seule la signature de l'échec Windows a été
 * reproduite. La ligne `[e2e] glisser … fenêtre W×H px` imprimée à chaque glissement donnera la taille réelle au
 * prochain passage.
 *
 * Ici, les deux points (carte, dépôt) sont calculés **avant** d'appuyer, vérifiés atteignables par la souris
 * (`elementFromPoint` : fenêtre, rognage du tableau, notification qui masquerait la cible) et tenus à distance des bords
 * (zone de défilement automatique de Chromium et du tableau) ; rien ne défile entre l'appui et le dépôt. Le glissement
 * est ensuite parcouru en plusieurs pas, comme une main. Un échec dit où il s'est arrêté (fenêtre, points, événements vus).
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
  dataset: Record<string, string | undefined>;
  scrollWidth: number;
  clientWidth: number;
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
export interface Layout {
  win: { w: number; h: number };
  card: Point | null;
  target: Point | null;
}

/** Zone de défilement automatique des bords pendant un glisser : le pointeur reste en deçà (px). */
export const EDGE = 48;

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
 * Écran court simulé (hypothèse de l'écran hébergé, voir l'en-tête) : `POS_E2E_WINDOW=1024x700` fixe la taille utile
 * (zone de la page, en px) de la fenêtre principale ; sans cette variable, ne fait rien. À appeler après chaque
 * `launch`. Honorée seulement par les parcours qui l'appellent (`tranche1.spec.ts`, `studio.spec.ts`) : sur le reste
 * de la suite, la variable est sans effet.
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
 * (hors la carte glissée) ; une colonne vide se vise dans son haut.
 */
function layout(page: Page, ref: string, column: ColumnRef, pos: Position | undefined): Promise<Layout> {
  return page.evaluate(
    ({ ref, selector, pos, edge }) => {
      const w = globalThis as unknown as Win;
      const d = w.document;
      const card = d.querySelector(`.kanban-card[data-item-ref="${ref}"]`);
      const col = d.querySelector(selector);
      const board = col?.closest('.kanban') ?? null;
      const win = { w: w.innerWidth, h: w.innerHeight };
      if (!card || !col || !board) return { win, card: null, target: null };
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
      const cardX = mid(Math.max(c.left, b.left + inset), Math.min(c.right, b.right - inset, win.w - edge));
      const cardY = mid(Math.max(c.top, edge), Math.min(c.bottom, win.h - edge));
      const targetX = mid(Math.max(t.left, b.left + inset), Math.min(t.right, b.right - inset, win.w - edge));
      let targetY: number | null = null;
      if (!pos) {
        const lo = Math.max(t.top + 24, edge);
        const hi = Math.min(t.bottom - 16, win.h - edge);
        targetY = hi > lo ? Math.min(Math.max(t.top + 60, lo), hi) : null;
      } else {
        const other = (r: string) => col.querySelector(`.kanban-card[data-item-ref="${r}"]`);
        if ('before' in pos) {
          const o = other(pos.before);
          if (o) targetY = o.getBoundingClientRect().top + 6;
        } else if ('after' in pos) {
          const o = other(pos.after);
          if (o) targetY = o.getBoundingClientRect().bottom - 6;
        } else {
          const cards = Array.from((col as unknown as { querySelectorAll(s: string): El[] }).querySelectorAll('.kanban-card')).filter((e) => e.dataset.itemRef !== ref);
          const last = cards[cards.length - 1];
          if (!last) targetY = t.top + 60;
          else {
            const r = last.getBoundingClientRect();
            targetY = r.bottom + 14 < t.bottom - 4 ? r.bottom + 14 : r.bottom - 6;
          }
        }
        if (targetY !== null && (targetY < edge || targetY > win.h - edge)) targetY = null;
      }
      return { win, card: reach(card, cardX, cardY), target: reach(col, targetX, targetY) };
    },
    { ref, selector: columnSelector(column), pos, edge: EDGE },
  );
}

export const describe = (l: Layout): string =>
  `fenêtre ${l.win.w}×${l.win.h} px, carte ${l.card ? `atteignable en (${l.card.x}, ${l.card.y})` : 'non atteignable'}, ` +
  `colonne cible ${l.target ? `atteignable en (${l.target.x}, ${l.target.y})` : 'non atteignable'}`;

/**
 * Glisse la carte `ref` à la souris vers une colonne (dans son haut) ou vers une position précise de la colonne. Échoue si
 * Chromium ne lance pas le glissement ou si le dépôt n'atteint pas la colonne. Points calculés **avant** l'appui, vérifiés
 * atteignables et tenus à distance des bords ; rien ne défile entre l'appui et le dépôt ; le glissement est parcouru en
 * plusieurs pas, comme une main. Quand aucun `dragstart` n'a été vu (rien n'a alors été déplacé), une seconde tentative est
 * faite pour le diagnostic : hors Windows, un glissement qui ne démarre qu'au second geste fait échouer le parcours (défaut
 * de l'application ou de l'essai, jamais une réussite) ; sous Windows seulement, il est toléré et tracé (annotation
 * `dnd-seconde-tentative`, console), le glisser natif n'y ayant pas encore été éprouvé. Un glissement lancé dont le dépôt
 * échoue n'est jamais rejoué. `onHold` s'exécute pendant le maintien, juste avant le lâcher (capture d'écran du trait
 * d'insertion). Le test garde la charge de vérifier le résultat.
 */
async function dragTo(page: Page, ref: string, column: ColumnRef, pos: Position | undefined, onHold?: () => Promise<void>): Promise<void> {
  const label = `${ref} → ${spotText(column, pos)}`;
  // La carte et la colonne visée sont amenées dans la fenêtre *avant* l'appui : le haut de la colonne en haut de la zone
  // visible (la colonne est plus haute que la fenêtre quand elle compte beaucoup de cartes : voir `kanban-scroll.spec.ts`).
  await page.locator(columnSelector(column)).evaluate((el) => (el as unknown as { scrollIntoView(o: unknown): void }).scrollIntoView({ block: 'start' }));
  await page.locator(`.kanban-card[data-item-ref="${ref}"]`).scrollIntoViewIfNeeded();
  let report = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    await arm(page);
    const deadline = Date.now() + 10_000;
    let previous = '';
    let last = await layout(page, ref, column, pos);
    while (!(last.card && last.target && JSON.stringify(last) === previous)) {
      if (Date.now() > deadline) {
        throw new Error(
          `Glisser-déposer de ${label} impossible avant l'appui : ${describe(last)}. ` +
            'Si la colonne et la carte ne tiennent pas ensemble dans la fenêtre, utiliser le défilement automatique (kanban-scroll.spec.ts).',
        );
      }
      previous = JSON.stringify(last);
      await page.waitForTimeout(100);
      last = await layout(page, ref, column, pos);
    }
    const from = last.card;
    const to = last.target;
    const text = describe(last);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      await page.mouse.move(to.x, to.y, { steps: Math.min(30, Math.max(6, Math.ceil(distance / 24))) });
      if (pos) {
        // Une main ne s'arrête jamais net : quelques petits mouvements sur place font arriver `dragover` à la position finale
        // (le dernier pas d'un déplacement synthétique n'en produit pas toujours un avant le lâcher).
        for (const dy of [1, 0, 1, 0]) {
          await page.mouse.move(to.x, to.y + dy);
          await page.waitForTimeout(60);
        }
      }
      if (onHold) await onHold();
    } finally {
      await page.mouse.up();
    }
    const seen = await seenBy(page);
    console.log(`[e2e] glisser ${label} : ${text}`);
    if (seen.dragstart > 0) {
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
