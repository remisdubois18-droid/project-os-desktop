/**
 * D-229 (constat de la vérification complète) : la reprise du focus du partage (`focusId`, 23fae593) remettait le focus sur le
 * résultat d'un dépôt quand, dans les 600 ms, la personne avait choisi un autre élément puis qu'une fenêtre ouverte depuis
 * celui-ci se fermait (le focus passe un instant par le corps du document avant que la fenêtre le rende à son déclencheur).
 * Vu sous charge : `f1b-signature-fichier.spec.ts:121` (« Le repère de mon ordinateur » attendu, résultat du dépôt reçu).
 * Règle tenue : jamais volé à un élément encore présent, focalisé après l'élément visé ; repris si le focus retombe sur le corps
 * sans qu'aucun tel élément existe (cas de `f3-relais-projet` : déclencheur d'une fenêtre retiré).
 *
 * Faux document minimal (le dépôt n'a pas de DOM de test) : `activeElement`, `body`, `getElementById`, événement `focusin`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusId } from '../../src/renderer/features/sharing/use-sharing';

type Listener = (e: { target: unknown }) => void;

class FakeEl {
  isConnected = true;
  constructor(
    readonly id: string,
    private readonly doc: FakeDoc,
  ) {}
  focus(): void {
    if (!this.isConnected || this.doc.activeElement === this) return;
    this.doc.activeElement = this;
    for (const l of [...this.doc.listeners]) l({ target: this });
  }
  /** Retiré du document : le focus, s'il était là, retombe sur le corps (sans `focusin`). */
  remove(): void {
    this.isConnected = false;
    if (this.doc.activeElement === this) this.doc.activeElement = this.doc.body;
  }
}

class FakeDoc {
  listeners = new Set<Listener>();
  readonly body: FakeEl;
  activeElement: FakeEl;
  private readonly els = new Map<string, FakeEl>();
  constructor() {
    this.body = new FakeEl('body', this);
    this.activeElement = this.body;
  }
  add(id: string): FakeEl {
    const el = new FakeEl(id, this);
    this.els.set(id, el);
    return el;
  }
  getElementById(id: string): FakeEl | null {
    const el = this.els.get(id);
    return el && el.isConnected ? el : null;
  }
  addEventListener(type: string, l: Listener): void {
    if (type === 'focusin') this.listeners.add(l);
  }
  removeEventListener(type: string, l: Listener): void {
    if (type === 'focusin') this.listeners.delete(l);
  }
}

let doc: FakeDoc;
const saved = (globalThis as { document?: unknown }).document;

beforeEach(() => {
  vi.useFakeTimers();
  doc = new FakeDoc();
  (globalThis as { document?: unknown }).document = doc;
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  (globalThis as { document?: unknown }).document = saved;
});

describe('focusId : reprise du focus jamais volée à un élément choisi ensuite (D-229)', () => {
  it('dépôt, puis clic sur « Le repère de mon ordinateur », fenêtre ouverte puis fermée : le focus n’est pas repris par le résultat', () => {
    const result = doc.add('sharing-deposit-result');
    const button = doc.add('mine');
    focusId('sharing-deposit-result');
    expect(doc.activeElement).toBe(result);
    vi.advanceTimersByTime(20);
    button.focus(); // la personne clique le bouton
    const close = doc.add('dialog-close');
    close.focus(); // la fenêtre prend le focus
    vi.advanceTimersByTime(40);
    close.remove(); // la fenêtre se ferme : un instant sur le corps
    expect(doc.activeElement).toBe(doc.body);
    vi.advanceTimersByTime(700); // toutes les reprises passent
    expect(doc.activeElement).not.toBe(result);
    button.focus(); // la fenêtre rend le focus à son déclencheur
    expect(doc.activeElement).toBe(button);
  });

  it('cas de f3-relais-projet gardé : le focus retombe sur le corps après un élément depuis retiré ; il est repris', () => {
    const target = doc.add('relay-title');
    focusId('relay-title');
    expect(doc.activeElement).toBe(target);
    const trigger = doc.add('old-trigger');
    trigger.focus(); // une fenêtre qui se ferme rend tard le focus à son déclencheur…
    trigger.remove(); // …déjà retiré par le rendu
    expect(doc.activeElement).toBe(doc.body);
    vi.advanceTimersByTime(60);
    expect(doc.activeElement).toBe(target);
  });

  it('élément visé rendu après l’appel : cherché puis focalisé ; le focus perdu sur le corps est repris', () => {
    focusId('late');
    vi.advanceTimersByTime(40);
    const late = doc.add('late');
    vi.advanceTimersByTime(20);
    expect(doc.activeElement).toBe(late);
    late.isConnected = true;
    doc.activeElement = doc.body; // perdu sans autre focalisation
    vi.advanceTimersByTime(200);
    expect(doc.activeElement).toBe(late);
  });

  it('écouteur retiré après la dernière reprise', () => {
    doc.add('x');
    focusId('x');
    expect(doc.listeners.size).toBe(1);
    vi.advanceTimersByTime(700);
    expect(doc.listeners.size).toBe(0);
  });
});
