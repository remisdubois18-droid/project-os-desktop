/**
 * Petit document pour rendre un vrai composant React sans navigateur (aucune bibliothèque de DOM dans le dépôt) : juste ce que React demande, et les
 * règles du navigateur qui décident du **focus** au clavier, relevées dans Chromium :
 * - un élément retiré du document, ou qui devient `disabled`, perd le focus, qui revient à la page (`document.body`) ;
 * - `focus()` ne fait rien sur un élément `disabled` ou hors du document ;
 * - l'effet d'une touche se joue après `keydown`, sur l'élément qui a **alors** le focus : Entrée y presse un bouton, Tab passe au suivant.
 */
type Handler = (e: PetitEvent) => void;
type Listener = { type: string; fn: Handler | { handleEvent: Handler }; capture: boolean };

export class PetitEvent {
  target!: PetitElement;
  currentTarget: unknown = null;
  relatedTarget: PetitElement | null = null;
  defaultPrevented = false;
  cancelBubble = false;
  readonly timeStamp = Date.now();
  readonly bubbles = true;
  readonly cancelable = true;
  [key: string]: unknown;
  constructor(readonly type: string, more: Record<string, unknown> = {}) {
    Object.assign(this, more);
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
  stopPropagation() {
    this.cancelBubble = true;
  }
}

/** Un nœud, puis ses parents jusqu'à la racine. */
function lineage(node: PetitNode | null): PetitNode[] {
  return node ? [node, ...lineage(node.parentNode)] : [];
}

class PetitNode {
  parentNode: PetitElement | null = null;
  childNodes: PetitNode[] = [];
  listeners: Listener[] = [];
  constructor(readonly nodeType: number, readonly nodeName: string, readonly ownerDocument: PetitDocument, public nodeValue: string | null = null) {}
  get firstChild(): PetitNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): PetitNode | null {
    return this.childNodes.at(-1) ?? null;
  }
  get nextSibling(): PetitNode | null {
    return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null;
  }
  get isConnected(): boolean {
    return this.ownerDocument.documentElement.contains(this);
  }
  get textContent(): string {
    return this.nodeType === 3 ? (this.nodeValue ?? '') : this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(text: string) {
    for (const c of [...this.childNodes]) this.removeChild(c);
    if (text !== '') this.appendChild(this.ownerDocument.createTextNode(text));
  }
  contains(node: PetitNode | null): boolean {
    return lineage(node).includes(this);
  }
  appendChild(child: PetitNode): PetitNode {
    return this.insertBefore(child, null);
  }
  insertBefore(child: PetitNode, before: PetitNode | null): PetitNode {
    child.parentNode?.removeChild(child);
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, child);
    child.parentNode = this as unknown as PetitElement;
    return child;
  }
  removeChild(child: PetitNode): PetitNode {
    const { activeElement, body } = this.ownerDocument;
    this.childNodes.splice(this.childNodes.indexOf(child), 1);
    child.parentNode = null;
    if (child.contains(activeElement)) this.ownerDocument.activeElement = body;
    return child;
  }
  addEventListener(type: string, fn: Listener['fn'], options?: boolean | { capture?: boolean }) {
    this.listeners.push({ type, fn, capture: typeof options === 'boolean' ? options : options?.capture === true });
  }
  removeEventListener(type: string, fn: Listener['fn']) {
    this.listeners = this.listeners.filter((l) => l.type !== type || l.fn !== fn);
  }
  dispatchEvent(e: PetitEvent): boolean {
    e.target = this as unknown as PetitElement;
    const path: PetitNode[] = [...lineage(this), this.ownerDocument as unknown as PetitNode];
    const win = globalThis as unknown as { event: unknown };
    const before = win.event;
    win.event = e;
    for (const [nodes, capture] of [[[...path].reverse(), true], [path, false]] as const)
      for (const n of nodes) {
        if (e.cancelBubble) break;
        e.currentTarget = n;
        for (const l of n.listeners.filter((x) => x.type === e.type && x.capture === capture)) (typeof l.fn === 'function' ? l.fn : l.fn.handleEvent.bind(l.fn))(e);
      }
    win.event = before;
    return !e.defaultPrevented;
  }
}

const FOCUSABLE = ['BUTTON', 'INPUT', 'SELECT'];

export class PetitElement extends PetitNode {
  readonly namespaceURI = 'http://www.w3.org/1999/xhtml';
  readonly attributes = new Map<string, string>();
  readonly style: Record<string, unknown> = { setProperty: () => undefined };
  scrollTop = 0;
  scrollLeft = 0;
  clientHeight = 0;
  private off = false;
  constructor(readonly tagName: string, doc: PetitDocument) {
    super(1, tagName, doc);
  }
  get disabled(): boolean {
    return this.off;
  }
  set disabled(value: boolean) {
    this.off = value;
    if (value && this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = this.ownerDocument.body;
  }
  get children(): PetitElement[] {
    return this.childNodes.filter((c): c is PetitElement => c instanceof PetitElement);
  }
  get parentElement(): PetitElement | null {
    return this.parentNode;
  }
  /** Rien n'est mis en page : aucun rectangle. */
  getClientRects(): [] {
    return [];
  }
  get cells(): PetitElement[] {
    return this.children;
  }
  get cellIndex(): number {
    return this.parentNode!.children.indexOf(this);
  }
  get dataset(): Record<string, string> {
    return Object.fromEntries([...this.attributes].filter(([k]) => k.startsWith('data-')).map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (_, c: string) => c.toUpperCase()), v]));
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
    if (name === 'disabled') this.disabled = true;
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
    if (name === 'disabled') this.disabled = false;
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  /** Sélecteurs simples : `balise.classe[attribut="valeur"]`, une liste séparée par des virgules. */
  matches(selector: string): boolean {
    return selector.split(',').some((one) => {
      const tag = /^\s*[a-z]+/i.exec(one)?.[0].trim();
      const classes = [...one.replace(/\[[^\]]*\]/g, '').matchAll(/\.([\w-]+)/g)].map((m) => m[1]!);
      const attributes = [...one.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
      const own = (this.getAttribute('class') ?? '').split(' ');
      return (!/:disabled/.test(one) || this.disabled) && (!tag || tag.toUpperCase() === this.tagName) && classes.every((c) => own.includes(c)) && attributes.every(([, k, v]) => (v === undefined ? this.hasAttribute(k!) : this.getAttribute(k!) === v));
    });
  }
  closest(selector: string): PetitElement | null {
    return lineage(this).find((n): n is PetitElement => n instanceof PetitElement && n.matches(selector)) ?? null;
  }
  querySelectorAll(selector: string): PetitElement[] {
    return this.children.flatMap((c) => [...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  querySelector(selector: string): PetitElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  get focusable(): boolean {
    return this.isConnected && !this.disabled && (FOCUSABLE.includes(this.tagName) || this.hasAttribute('tabindex'));
  }
  focus() {
    if (this.focusable) this.ownerDocument.moveFocus(this);
  }
  scrollIntoView() {}
  getBoundingClientRect() {
    return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
  }
}

class PetitInput extends PetitElement {
  type = 'text';
  defaultValue = '';
  checked = false;
  selectionStart = 0;
  selectionEnd = 0;
  private text = '';
  get value(): string {
    return this.text;
  }
  set value(v: string) {
    this.text = v;
  }
  select() {}
}

class PetitSelect extends PetitElement {
  multiple = false;
  get options(): PetitElement[] {
    return this.querySelectorAll('option');
  }
}

export class PetitDocument extends PetitNode {
  readonly documentElement: PetitElement;
  readonly body: PetitElement;
  activeElement: PetitElement;
  readonly defaultView = globalThis;
  /** React y lit que l'évènement `input` existe. */
  readonly oninput = null;
  constructor() {
    super(9, '#document', null as never);
    (this as { ownerDocument: PetitDocument }).ownerDocument = this;
    this.documentElement = new PetitElement('HTML', this);
    this.body = new PetitElement('BODY', this);
    this.documentElement.appendChild(this.body);
    this.activeElement = this.body;
  }
  querySelector(selector: string): PetitElement | null {
    return this.documentElement.querySelector(selector);
  }
  createElement(tag: string): PetitElement {
    if (tag === 'input') return new PetitInput('INPUT', this);
    return new (tag === 'select' ? PetitSelect : PetitElement)(tag.toUpperCase(), this);
  }
  createElementNS(_ns: string, tag: string): PetitElement {
    return this.createElement(tag);
  }
  createTextNode(text: string): PetitNode {
    return new PetitNode(3, '#text', this, text);
  }
  createComment(text: string): PetitNode {
    return new PetitNode(8, '#comment', this, text);
  }
  /** Le focus quitte l'élément qui l'a ; rend cet élément (`null` : la page). */
  leaveFocus(to: PetitElement): PetitElement | null {
    const from = this.activeElement === this.body ? null : this.activeElement;
    this.activeElement = this.body;
    for (const type of ['blur', 'focusout']) from?.dispatchEvent(new PetitEvent(type, { relatedTarget: to === this.body ? null : to }));
    return from;
  }
  /** Le focus arrive, si la sortie n'a pas retiré ou désactivé la destination entre-temps. */
  takeFocus(to: PetitElement, from: PetitElement | null) {
    if (to === this.body || !to.focusable) return;
    this.activeElement = to;
    for (const type of ['focus', 'focusin']) to.dispatchEvent(new PetitEvent(type, { relatedTarget: from }));
  }
  /** `focus()` appelé par le code : d'une traite. */
  moveFocus(to: PetitElement) {
    if (this.activeElement !== to) this.takeFocus(to, this.leaveFocus(to));
  }
}

/** Pose un petit document à la place de celui du navigateur ; à appeler **avant** d'importer `react-dom/client`, qui y regarde en se chargeant. */
export function installPetitDocument(): PetitDocument {
  const doc = new PetitDocument();
  const nothing = () => undefined;
  const Observer = class { observe = nothing; disconnect = nothing; };
  Object.assign(globalThis, {
    window: globalThis, document: doc, innerWidth: 1280, innerHeight: 720, Element: PetitElement, HTMLElement: PetitElement, HTMLIFrameElement: class {},
    ResizeObserver: Observer, MutationObserver: Observer, requestAnimationFrame: () => 0, cancelAnimationFrame: nothing,
    getSelection: () => ({ anchorNode: null, focusNode: null }), addEventListener: nothing, removeEventListener: nothing,
  });
  return doc;
}

/** Laisse React redessiner : dans un navigateur, il le fait entre deux évènements d'un même geste. */
export const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

/** Gestes d'une personne : touche, saisie, clic ; l'écran est redessiné à la fin de chacun. */
export function gestures(doc: PetitDocument) {
  const press = async (el: PetitElement) => {
    if (!el.disabled) el.dispatchEvent(new PetitEvent('click', { button: 0, detail: 0 }));
    await settle();
  };
  const go = async (to: PetitElement) => {
    if (doc.activeElement === to) return;
    const from = doc.leaveFocus(to);
    await settle();
    doc.takeFocus(to, from);
    await settle();
  };
  return {
    async key(key: string, more: { repeat?: boolean; shiftKey?: boolean; altKey?: boolean } = {}) {
      const kept = doc.activeElement.dispatchEvent(new PetitEvent('keydown', { key, keyCode: 0, charCode: 0, repeat: false, ...more }));
      await settle();
      if (!kept) return;
      const at = doc.activeElement;
      if (key === 'Enter' && at.tagName === 'BUTTON') await press(at);
      if (key === 'Tab') {
        // Un élément focalisable hors tabulation (`tabindex="-1"`) garde sa place dans l'ordre : la suite part de lui.
        const all = doc.body.querySelectorAll('button,input,select,[tabindex]').filter((el) => el === at || (el.focusable && el.getAttribute('tabindex') !== '-1'));
        const i = all.indexOf(at);
        await go(all[more.shiftKey ? (i < 0 ? all.length - 1 : i - 1) : i + 1] ?? doc.body);
      }
    },
    async type(text: string) {
      const input = doc.activeElement;
      if (input.tagName !== 'INPUT') throw new Error(`Aucun champ n’a le focus (${input.tagName}).`);
      Object.getOwnPropertyDescriptor(PetitInput.prototype, 'value')!.set!.call(input, text);
      input.dispatchEvent(new PetitEvent('input'));
      await settle();
    },
    /** Clic de souris : la zone cliquée prend le focus si elle le peut, sinon la page. */
    async click(el: PetitElement) {
      let to: PetitElement | null = el;
      while (to && !(to instanceof PetitElement && to.focusable)) to = to.parentNode;
      await go(to ?? doc.body);
      await press(el);
    },
  };
}
