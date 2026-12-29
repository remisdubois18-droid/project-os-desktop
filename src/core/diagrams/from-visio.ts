/**
 * Reprise d'une page Visio (`.vsdx`) en schéma du produit (D-725). Le fichier vient d'ailleurs : il est **non fiable**.
 *
 * - Le paquet est ouvert, borné et analysé par le lecteur commun (`documents/package.ts`) ; ici n'arrivent que des éléments XML déjà lus.
 * - Rien n'est suivi : ni lien, ni image, ni macro, ni formule (`F`) ; seules les valeurs écrites (`V`) sont lues, une fois chacune.
 * - Le résultat passe par la porte de tout schéma (`checkDiagram`) : textes nettoyés, nombres bornés, identifiants écrits par le produit.
 * - Ce qui ne se reprend pas est dit (`losses`), jamais passé sous silence.
 * - Un gabarit peut être énorme et cité par des milliers de formes : ses cellules et son texte ne sont calculés qu'une fois (`onceFor`).
 *
 * Repère de Visio : pouces, ordonnée vers le haut, position au point d'ancrage (`Pin`), dans le repère du groupe pour une forme groupée.
 */
import { attr, decodeXml, elements, type XmlElement } from '../documents/xml';
import { PosError } from '../contracts/errors';
import { foldText } from '../domain/text';
import { checkDiagram, diagramVersionOf, PROCEDURE_SHAPES, type DiagramColor, type DiagramModel, type DiagramNode, type DiagramShape } from './model';
import { CONTROL, DIAGRAM_LIMITS } from './model-rules';
import { SHAPE_NAMES } from './shapes';
import { VSDX_OWN_MARK, VSDX_PX_PER_INCH } from '../formats/vsdx-writer';

/** Pixels du dessin pour un pouce : les textes de Visio sont plus petits que les nôtres. */
const PX_PER_INCH = 144;
/** Étendue du dessin repris, sous la borne des positions. */
const MAX_EXTENT = 90_000;
/** Formes d'une page lues au plus, traits et décors compris. */
export const VISIO_MAX_SHAPES = 20_000;
export const VISIO_MAX_PAGES = 200;

export interface VisioMaster {
  name: string;
  /** Forme du gabarit, par identifiant ; la première vaut pour la forme entière. */
  root: XmlElement | undefined;
  byId: ReadonlyMap<string, XmlElement>;
}

export interface VisioPageSource {
  /** Racine de `visio/pages/pageN.xml`. */
  content: XmlElement;
  /** `PageSheet` de la page (échelle), s'il est écrit. */
  sheet: XmlElement | undefined;
  masters: ReadonlyMap<string, VisioMaster>;
}

export interface VisioDiagram {
  /** `null` : la page ne contient aucune forme à reprendre. */
  model: DiagramModel | null;
  shapes: number;
  links: number;
  /** Ce qui n'est pas repris, en phrases courtes. */
  losses: string[];
}

export const localName = (e: XmlElement): string => e.name.slice(e.name.lastIndexOf(':') + 1);
export const childrenNamed = (e: XmlElement, name: string): XmlElement[] => elements(e).filter((c) => localName(c) === name);
const childNamed = (e: XmlElement, name: string): XmlElement | undefined => elements(e).find((c) => localName(c) === name);
const shapesIn = (e: XmlElement): XmlElement[] =>
  elements(e)
    .filter((c) => localName(c) === 'Shapes')
    .flatMap((s) => childrenNamed(s, 'Shape'));

/** Gabarit : chaque forme par son identifiant, en un seul parcours. */
export function visioMaster(name: string, content: XmlElement | undefined): VisioMaster {
  const byId = new Map<string, XmlElement>();
  const first = content ? shapesIn(content) : [];
  const stack = [...first];
  while (stack.length > 0) {
    const s = stack.pop()!;
    const id = attr(s, 'ID');
    if (id !== undefined && !byId.has(id)) byId.set(id, s);
    for (const c of shapesIn(s)) stack.push(c);
  }
  return { name: name.slice(0, 200), root: first[0], byId };
}

/** Garde un calcul par élément XML : il n'est fait qu'une fois, et part avec le fichier lu. */
function onceFor<T>(compute: (e: XmlElement) => T): (e: XmlElement) => T {
  const kept = new WeakMap<XmlElement, { value: T }>();
  return (e) => {
    const known = kept.get(e);
    if (known) return known.value;
    const value = compute(e);
    kept.set(e, { value });
    return value;
  };
}

/** Cellules d'une forme : la valeur écrite dans la page, sinon celle du gabarit. */
class Cells {
  private readonly own: Map<string, string>;
  constructor(
    shape: XmlElement,
    private readonly inherited: Cells | null,
  ) {
    this.own = new Map();
    for (const c of elements(shape)) {
      if (localName(c) !== 'Cell') continue;
      const name = attr(c, 'N');
      const value = attr(c, 'V');
      if (name !== undefined && value !== undefined) this.own.set(name, value);
    }
  }
  text(name: string): string | undefined {
    return this.own.get(name) ?? this.inherited?.text(name);
  }
  number(name: string): number | undefined {
    const raw = this.text(name);
    if (raw === undefined || raw === '' || raw.length > 40) return undefined;
    const v = Number(raw);
    // Au-delà, ce n'est plus la mesure d'une page.
    return Math.abs(v) <= 1e7 ? v : undefined;
  }
}

const masterCells = onceFor((e) => new Cells(e, null));

/** Texte brut lu au plus, avant tout décodage : un libellé en garde 300 signes. */
const MAX_RAW_TEXT = 20_000;
function startOfText(text: XmlElement): string {
  let raw = '';
  let out = '';
  for (const c of text.children) {
    if (raw.length + out.length >= MAX_RAW_TEXT) break;
    if (c.type === 'text') raw += c.raw.slice(0, MAX_RAW_TEXT);
    else if (c.type === 'raw' && c.raw.startsWith('<![CDATA[')) {
      out += decodeXml(raw) + c.raw.slice(9, Math.min(c.raw.length - 3, MAX_RAW_TEXT));
      raw = '';
    }
  }
  return out + decodeXml(raw);
}

/** Texte d'une forme : une ligne par paragraphe, sans signe de contrôle. Seul le début est lu : un libellé en garde 300 signes. */
const ownLines = onceFor((shape): string[] | null => {
  const text = childNamed(shape, 'Text');
  if (!text) return null;
  return startOfText(text)
    .slice(0, 5_000)
    .replace(/\p{Surrogate}/gu, '')
    .split(/[\r\n\u2028\u2029]/)
    .map((l) => l.replace(new RegExp(CONTROL.source, 'g'), ' ').replace(/ {2,}/g, ' ').trim())
    .filter((l) => l !== '');
});
const linesOf = (shape: XmlElement, master: XmlElement | undefined): string[] => ownLines(shape) ?? (master ? ownLines(master) : null) ?? [];
/** Vrai si une forme contient, à n'importe quelle profondeur, un texte écrit dans la page. */
const writesInside: (shape: XmlElement) => boolean = onceFor((shape) => shapesIn(shape).some((s) => (ownLines(s)?.length ?? 0) > 0 || writesInside(s)));

const cut = (text: string): string => {
  const signs = Array.from(text);
  return signs.length <= DIAGRAM_LIMITS.labelChars ? text : `${signs.slice(0, DIAGRAM_LIMITS.labelChars - 1).join('')}…`;
};

/** Forme du produit d'après le nom du gabarit, en français ou en anglais. L'ordre compte : « base de données » avant « données ». */
const SHAPE_WORDS: readonly (readonly [DiagramShape | 'terminator', readonly string[]])[] = [
  ['start', ['start event', 'evenement de debut', 'evenement de demarrage']],
  ['end', ['end event', 'evenement de fin']],
  ['terminator', ['terminator', 'terminateur', 'terminaison', 'start/end', 'debut/fin']],
  ['decision', ['decision', 'gateway', 'passerelle', 'diamond', 'losange']],
  ['subprocess', ['subprocess', 'sub-process', 'sous-processus', 'predefined process', 'processus predefini']],
  ['database', ['database', 'base de donnees', 'direct data', 'stored data', 'donnees stockees', 'cylinder', 'cylindre']],
  ['document', ['document']],
  ['manual', ['manual operation', 'operation manuelle', 'trapezoid', 'trapeze']],
  ['delay', ['delay', 'delai', 'attente']],
  ['reference', ['page reference', 'renvoi', 'reference sur la page', 'reference hors page']],
  ['note', ['annotation', 'callout', 'legende', 'comment', 'sticky']],
  ['data', ['data', 'donnees', 'input/output', 'entree/sortie', 'parallelogram']],
];
const ORG_WORDS = ['executive', 'manager', 'position', 'consultant', 'vacancy', 'assistant', 'cadre', 'directeur', 'responsable', 'poste', 'poste vacant'];
/** Cadres des diagrammes à couloirs : ils entourent le dessin, sans être une étape. */
const FRAME_WORDS = ['cff container', 'swimlane list', 'phase list', 'separator', 'separateur', 'conteneur cff'];
/** Les organigrammes récents nomment leurs gabarits « Executive Belt », « Position Belt »… */
const isOrgShape = (master: string) => ORG_WORDS.some((w) => master === w || master.startsWith(`${w} `));
const LANE_WORDS = ['swimlane', 'couloir'];

const fold = (name: string) => foldText(name.slice(0, 200)).trim();
/** Nom d'un gabarit sans le numéro que Visio ajoute aux copies (« Process.12 »). */
const plainName = (name: string) => fold(name).replace(/\.\d{1,9}$/, '');

/** Couleur de fond la plus proche de la palette ; gris, blanc et noir : neutre. */
function colorOf(fill: string | undefined): DiagramColor | undefined {
  const m = fill && /^#([0-9a-f]{6})$/i.exec(fill);
  if (!m) return undefined;
  const [r, g, b] = [0, 2, 4].map((k) => parseInt(m[1]!.slice(k, k + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range < 0.08) return undefined;
  const hue = (max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4) * 60;
  if (hue < 15 || hue >= 330) return 'red';
  if (hue < 42) return 'orange';
  if (hue < 70) return 'yellow';
  if (hue < 170) return 'green';
  return hue < 255 ? 'blue' : 'purple';
}

interface Found {
  visioId: string;
  master: string;
  lines: string[];
  color: DiagramColor | undefined;
  /** Cadre dans la page, en pouces, ordonnée vers le haut. */
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Connector {
  visioId: string;
  label: string;
  begin: { x: number; y: number };
  end: { x: number; y: number };
  reversed: boolean;
  /** Trait à angle droit, selon Visio. */
  elbow: boolean;
}

const plural = (count: number, one: string, many: string) => `${count.toLocaleString('fr-FR')} ${count > 1 ? many : one}`;

/** Lit une page. Un seul parcours des formes ; les liens se retrouvent par identifiant. */
export function diagramFromVisio(page: VisioPageSource): VisioDiagram {
  const found: Found[] = [];
  const lanes: Found[] = [];
  const connectors: Connector[] = [];
  /** Élément repris qui contient chaque forme : un lien accroché à une partie d'un groupe vise le groupe. */
  const holder = new Map<string, string>();
  const lost = { pictures: 0, bare: 0, loose: 0, doubled: 0, cut: 0, titles: 0, inner: 0, lanes: 0 };

  /** Formes citées par un lien : une forme sans texte y reste. */
  const glued = new Map<string, { begin?: string; end?: string }>();
  const targets = new Set<string>();
  for (const list of childrenNamed(page.content, 'Connects')) {
    for (const c of childrenNamed(list, 'Connect')) {
      const from = attr(c, 'FromSheet');
      const to = attr(c, 'ToSheet');
      const cell = attr(c, 'FromCell');
      if (from === undefined || to === undefined || (cell !== 'BeginX' && cell !== 'EndX')) continue;
      glued.set(from, { ...glued.get(from), [cell === 'BeginX' ? 'begin' : 'end']: to });
      targets.add(to);
    }
  }

  interface Pending {
    shape: XmlElement;
    /** Coin bas gauche du groupe dans la page. */
    ox: number;
    oy: number;
    master: VisioMaster | undefined;
    parent: string | null;
    /** L'élément repris a son propre texte : celui de ses parties ne s'y ajoute pas. */
    covered: boolean;
  }
  const stack: Pending[] = shapesIn(page.content)
    .reverse()
    .map((shape) => ({ shape, ox: 0, oy: 0, master: undefined, parent: null, covered: false }));
  let read = 0;
  while (stack.length > 0) {
    const { shape, ox, oy, master: above, parent, covered } = stack.pop()!;
    if (++read > VISIO_MAX_SHAPES)
      throw new PosError('VALIDATION', `Cette page Visio contient plus de ${VISIO_MAX_SHAPES.toLocaleString('fr-FR')} formes. Partagez-la en plusieurs pages, puis recommencez.`);
    const visioId = attr(shape, 'ID') ?? '';
    const masterId = attr(shape, 'Master');
    const master = masterId !== undefined ? page.masters.get(masterId) : above;
    const model = masterId !== undefined ? master?.root : above?.byId.get(attr(shape, 'MasterShape') ?? '');
    const cells = new Cells(shape, model ? masterCells(model) : null);
    const name = plainName((masterId !== undefined ? master?.name : undefined) ?? attr(shape, 'NameU') ?? attr(shape, 'Name') ?? '');
    const w = Math.abs(cells.number('Width') ?? 0);
    const h = Math.abs(cells.number('Height') ?? 0);
    const x = ox + (cells.number('PinX') ?? 0) - (cells.number('LocPinX') ?? w / 2);
    const y = oy + (cells.number('PinY') ?? 0) - (cells.number('LocPinY') ?? h / 2);
    const lines = linesOf(shape, model);
    const inside = shapesIn(shape);
    // Une partie d'un élément déjà repris : seul son identifiant compte, pour les liens.
    if (parent !== null) {
      holder.set(visioId, parent);
      if (covered && (ownLines(shape)?.length ?? 0) > 0) lost.inner += 1;
      if (glued.has(visioId)) lost.loose += 1;
      for (const c of inside) stack.push({ shape: c, ox: x, oy: y, master, parent, covered });
      continue;
    }
    const [bx, by, ex, ey] = [cells.number('BeginX'), cells.number('BeginY'), cells.number('EndX'), cells.number('EndY')];
    if (bx !== undefined && ex !== undefined) {
      const starts = Number(cells.text('BeginArrow') ?? 0) > 0;
      const ends = Number(cells.text('EndArrow') ?? 0) > 0;
      connectors.push({ visioId, label: lines.join(' '), begin: { x: ox + bx, y: oy + (by ?? 0) }, end: { x: ox + ex, y: oy + (ey ?? 0) }, reversed: starts && !ends, elbow: cells.text('ShapeRouteStyle') === '1' });
      continue;
    }
    if (FRAME_WORDS.some((f) => name.startsWith(f))) {
      if (lines.length > 0) lost.titles += 1;
      continue;
    }
    if (attr(shape, 'Type') === 'Foreign') {
      lost.pictures += 1;
      continue;
    }
    // Un simple regroupement (sans gabarit) : chacune de ses formes est reprise à sa place ; son titre, s'il en a un, est dit perdu.
    if (inside.length > 0 && masterId === undefined && above === undefined && (lines.length === 0 || writesInside(shape))) {
      if (lines.length > 0) lost.titles += 1;
      for (const c of [...inside].reverse()) stack.push({ shape: c, ox: x, oy: y, master, parent: null, covered: false });
      continue;
    }
    // Texte d'un groupe : le sien, sinon celui de ses parties.
    const partLines: string[] = [];
    if (lines.length === 0) {
      const parts = [...inside].reverse();
      for (let seen = 0; parts.length > 0 && seen < 200 && partLines.length < 20; seen++) {
        const part = parts.pop()!;
        partLines.push(...linesOf(part, master?.byId.get(attr(part, 'MasterShape') ?? '')));
        for (const c of [...shapesIn(part)].reverse()) parts.push(c);
      }
    }
    const item: Found = { visioId, master: name, lines: lines.length > 0 ? lines : partLines, color: colorOf(cells.text('FillForegnd')), x, y, w, h };
    holder.set(visioId, visioId);
    for (const c of inside) stack.push({ shape: c, ox: x, oy: y, master, parent: visioId, covered: lines.length > 0 });
    if (LANE_WORDS.some((l) => name.startsWith(l))) lanes.push(item);
    else found.push(item);
  }

  // Un lien accroché garde ses deux bouts ; un trait posé contre une forme la rejoint.
  const candidates = found.filter((f) => f.lines.length > 0 || targets.has(f.visioId));
  if (candidates.length > DIAGRAM_LIMITS.nodes) throw tooMany();
  const near = (at: { x: number; y: number }) => {
    let best: Found | undefined;
    for (const f of candidates) if (at.x >= f.x - 0.1 && at.x <= f.x + f.w + 0.1 && at.y >= f.y - 0.1 && at.y <= f.y + f.h + 0.1 && (!best || f.w * f.h < best.w * best.h)) best = f;
    return best?.visioId;
  };
  if (connectors.length > DIAGRAM_LIMITS.edges)
    throw new PosError('VALIDATION', `Cette page Visio contient plus de ${DIAGRAM_LIMITS.edges.toLocaleString('fr-FR')} liens. Partagez-la en plusieurs pages, puis recommencez.`);
  const links: { from: string; to: string; label: string; elbow: boolean }[] = [];
  for (const c of connectors) {
    const at = glued.get(c.visioId);
    const begin = (at?.begin !== undefined ? holder.get(at.begin) : undefined) ?? near(c.begin);
    const end = (at?.end !== undefined ? holder.get(at.end) : undefined) ?? near(c.end);
    if (begin === undefined || end === undefined || begin === end) lost.loose += 1;
    else links.push(c.reversed ? { from: end, to: begin, label: c.label, elbow: c.elbow } : { from: begin, to: end, label: c.label, elbow: c.elbow });
  }

  const linked = new Set([...links.flatMap((l) => [l.from, l.to]), ...[...targets].map((t) => holder.get(t) ?? '')]);
  const kept = found.filter((f) => {
    if (f.lines.length > 0 || linked.has(f.visioId)) return true;
    lost.bare += 1;
    return false;
  });
  if (kept.length > DIAGRAM_LIMITS.nodes) throw tooMany();

  const model = kept.length === 0 ? null : toModel(kept, lanes, links, page.sheet, lost);
  const losses: string[] = [];
  if (lost.pictures) losses.push(plural(lost.pictures, 'image', 'images'));
  if (lost.bare) losses.push(plural(lost.bare, 'forme sans texte ni lien', 'formes sans texte ni lien'));
  if (lost.titles) losses.push(plural(lost.titles, 'titre de cadre ou de groupe', 'titres de cadre ou de groupe'));
  if (lost.inner) losses.push(plural(lost.inner, 'texte placé dans une forme qui a déjà le sien', 'textes placés dans une forme qui a déjà le sien'));
  if (lost.lanes) losses.push(plural(lost.lanes, 'couloir', 'couloirs'));
  if (lost.loose) losses.push(plural(lost.loose, 'trait qui ne relie pas deux formes', 'traits qui ne relient pas deux formes'));
  if (lost.doubled) losses.push(plural(lost.doubled, 'lien en double', 'liens en double'));
  if (lost.cut) losses.push(plural(lost.cut, 'texte raccourci à 300 signes', 'textes raccourcis à 300 signes'));
  return { model, shapes: model?.nodes.length ?? 0, links: model ? model.edges.length + model.nodes.filter((n) => n.parent !== undefined).length : 0, losses };
}

const tooMany = () =>
  new PosError('VALIDATION', `Cette page Visio contient plus de ${DIAGRAM_LIMITS.nodes.toLocaleString('fr-FR')} formes à reprendre. Partagez-la en plusieurs pages, puis recommencez.`);

const known = (name: string): DiagramShape | 'terminator' | undefined => SHAPE_WORDS.find(([, words]) => words.some((w) => name.includes(w)))?.[0];

/** Nos propres exports écrivent la forme devant le libellé (« Décision : … ») : elle redevient une forme. */
function writtenShape(label: string): { shape: DiagramShape; label: string } | null {
  for (const shape of PROCEDURE_SHAPES) {
    const prefix = `${SHAPE_NAMES[shape]} : `;
    if (shape !== 'step' && label.startsWith(prefix)) return { shape, label: label.slice(prefix.length) };
  }
  return null;
}

function toModel(
  kept: readonly Found[],
  lanes: readonly Found[],
  links: readonly { from: string; to: string; label: string; elbow: boolean }[],
  sheet: XmlElement | undefined,
  lost: { doubled: number; cut: number; loose: number; lanes: number },
): DiagramModel {
  const label = (text: string): string => {
    const out = cut(text);
    if (out !== text) lost.cut += 1;
    return out;
  };
  // Un schéma exporté par Project OS revient à sa taille, ses couloirs en bandes horizontales.
  const own = sheet !== undefined && childrenNamed(sheet, 'Section').some((s) => attr(s, 'N') === 'User' && childrenNamed(s, 'Row').some((r) => attr(r, 'N') === VSDX_OWN_MARK));
  // Couloirs verticaux : le dessin est tourné, pour que chaque couloir devienne une bande horizontale.
  const turned = !own && lanes.length > 0 && lanes.filter((l) => l.h > l.w).length * 2 > lanes.length;
  const sheetCells = sheet ? new Cells(sheet, null) : null;
  const ratio = (sheetCells?.number('PageScale') ?? 1) / (sheetCells?.number('DrawingScale') ?? 1);
  const centers = kept.map((f) => ({ x: turned ? -(f.y + f.h / 2) : f.x + f.w / 2, y: turned ? f.x + f.w / 2 : -(f.y + f.h / 2) }));
  const finite = (v: number) => (Number.isFinite(v) ? v : 0);
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const c of centers) {
    left = Math.min(left, finite(c.x));
    top = Math.min(top, finite(c.y));
    right = Math.max(right, finite(c.x));
    bottom = Math.max(bottom, finite(c.y));
  }
  const wanted = (own ? VSDX_PX_PER_INCH : PX_PER_INCH) * (ratio > 0 && Number.isFinite(ratio) ? ratio : 1);
  const scale = Math.min(wanted, MAX_EXTENT / Math.max(right - left, bottom - top, 1e-9));
  /** Taille minimale d'une forme reprise ; un dessin fait ici garde la sienne. */
  const least = (min: number) => (own ? DIAGRAM_LIMITS.minSize : min);
  const side = (v: number, min: number) => Math.round(Math.min(DIAGRAM_LIMITS.maxSize, Math.max(min, finite(v * scale))));

  const ids = new Map(kept.map((f, k) => [f.visioId, `n${k + 1}`]));
  const out = new Set(links.map((l) => l.from));
  const into = new Set(links.map((l) => l.to));
  const place = (k: number, w: number, h: number) => ({ x: Math.round((finite(centers[k]!.x) - left) * scale - w / 2), y: Math.round((finite(centers[k]!.y) - top) * scale - h / 2) });

  // Organigramme : la plupart des formes viennent des gabarits d'organigramme, et personne n'a deux responsables. Il n'a ni couloir ni
  // mot sur ses traits : une page qui en a reste une procédure, sans rien perdre.
  if (lanes.length === 0 && links.every((l) => l.label === '') && kept.filter((f) => isOrgShape(f.master)).length * 2 > kept.length) {
    const chart = orgModel(kept, links, ids, centers, (k) => ({ ...place(k, 200, 64) }), label);
    if (chart) return chart;
  }

  lost.lanes = Math.max(0, lanes.length - DIAGRAM_LIMITS.lanes);
  const bands = lanes
    .slice(0, DIAGRAM_LIMITS.lanes)
    .sort((a, b) => (turned ? a.x - b.x : b.y - a.y))
    .map((l, k) => ({ id: `l${k + 1}`, label: label(l.lines.join(' ')) || `Couloir ${k + 1}`, from: l }));
  const nodes = kept.map((f, k): DiagramNode => {
    const text = f.lines.join(' ');
    const written = f.master === '' || f.master === 'element' ? writtenShape(text) : null;
    const word = known(f.master);
    const shape: DiagramShape = written?.shape ?? (word === 'terminator' ? (into.has(f.visioId) && !out.has(f.visioId) ? 'end' : into.has(f.visioId) ? 'step' : 'start') : (word ?? 'step'));
    const [w, h] = shape === 'reference' ? [side(f.w, least(48)), side(f.h, least(48))] : [side(f.w, least(120)), side(f.h, least(44))];
    const cx = f.x + f.w / 2;
    const cy = f.y + f.h / 2;
    const lane = bands.find((b) => cx >= b.from.x && cx <= b.from.x + b.from.w && cy >= b.from.y && cy <= b.from.y + b.from.h);
    return { id: `n${k + 1}`, label: label(written?.label ?? text), shape, ...(f.color ? { color: f.color } : {}), ...place(k, w, h), w, h, ...(lane ? { lane: lane.id } : {}) };
  });
  const seen = new Set<string>();
  const edges: DiagramModel['edges'] = [];
  for (const l of links) {
    const [from, to] = [ids.get(l.from), ids.get(l.to)];
    // Trait accroché au cadre d'un couloir : il ne relie pas deux étapes.
    if (!from || !to) {
      lost.loose += 1;
      continue;
    }
    if (seen.has(`${from} ${to}`)) {
      lost.doubled += 1;
      continue;
    }
    seen.add(`${from} ${to}`);
    // Un schéma exporté par Project OS retrouve ses flèches à angle droit ; un autre dessin garde des traits droits.
    edges.push({ from, to, ...(l.label ? { label: label(l.label) } : {}), ...(own && l.elbow ? { route: 'elbow' as const } : {}) });
  }
  const model = { kind: 'procedure' as const, nodes, edges, ...(bands.length > 0 ? { lanes: bands.map(({ id, label: name }) => ({ id, label: name })) } : {}) };
  return checkDiagram({ schemaVersion: diagramVersionOf(model), ...model }) as DiagramModel;
}

/** `null` : les liens ne forment pas un arbre ; la page est alors reprise comme une procédure, sans rien perdre. */
function orgModel(
  kept: readonly Found[],
  links: readonly { from: string; to: string }[],
  ids: ReadonlyMap<string, string>,
  centers: readonly { x: number; y: number }[],
  at: (k: number) => { x: number; y: number },
  label: (text: string) => string,
): DiagramModel | null {
  const rank = new Map(kept.map((f, k) => [f.visioId, k]));
  const parent = new Map<string, string>();
  for (const l of links) {
    const [a, b] = [rank.get(l.from), rank.get(l.to)];
    if (a === undefined || b === undefined) return null;
    // Le sens du trait varie d'un organigramme à l'autre : le responsable est celui qui est placé plus haut.
    const [boss, under] = centers[a]!.y <= centers[b]!.y ? [l.from, l.to] : [l.to, l.from];
    if (parent.has(under) && parent.get(under) !== boss) return null;
    parent.set(under, boss);
  }
  const nodes = kept.map((f, k): DiagramNode => {
    const above = parent.get(f.visioId);
    const detail = f.lines.slice(1).join(', ');
    return {
      id: `n${k + 1}`,
      label: label(f.lines[0] ?? ''),
      ...(detail ? { detail: label(detail) } : {}),
      ...(f.color ? { color: f.color } : {}),
      ...at(k),
      ...(above !== undefined ? { parent: ids.get(above)! } : {}),
    };
  });
  try {
    return checkDiagram({ schemaVersion: 2, kind: 'orgchart', nodes, edges: [] }) as DiagramModel;
  } catch {
    return null;
  }
}
