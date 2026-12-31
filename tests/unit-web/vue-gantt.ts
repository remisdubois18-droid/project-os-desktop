/**
 * La vraie `GanttView`, rendue dans le petit document (`helpers/petit-dom.ts`), avec un faux pont qui garde éléments et liens. Une écriture attend que l'essai la
 * laisse finir (`finish`), comme sur un poste lent. L'essai remplace d'abord le composant du diagramme : `vi.mock('@svar-ui/react-gantt', …)`.
 */
import { createElement } from 'react';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withHalves, type DayHalves } from '../../src/core/domain/day-halves';
import { gestures, installPetitDocument, PetitEvent, settle, type PetitElement } from '../helpers/petit-dom';

export const ganttDef = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' }],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', label: 'À faire', category: 'todo' }] }],
  phases: [],
  views: [],
} as unknown as MethodDefinition;
export const ganttItem = (n: number, title: string, debut: string, echeance: string, more: Partial<Item> = {}): Item =>
  ({ id: `i${n}`, projectId: 'p', typeKey: 'carte', ref: `A-${n}`, title, state: 'afaire', fields: { debut, echeance }, phase: null, rev: 1, deletedAt: null, ...more }) as unknown as Item;
/** « `succ` dépend de `pred` ». */
export const ganttLink = (succ: number, pred: number, more: Partial<Link> = {}): Link =>
  ({ id: `l${succ}-${pred}`, projectId: 'p', fromId: `i${succ}`, toId: `i${pred}`, kind: 'depends_on', createdAt: '', createdBy: '', ...more }) as unknown as Link;

type Params = Record<string, unknown>;
const WRITES = new Set(['items.create', 'items.delete', 'items.restore', 'items.update', 'items.setProgress', 'items.setPlanPlace', 'items.setScheduling', 'links.create', 'links.update', 'links.delete']);

export async function ganttScreen() {
  const doc = installPetitDocument();
  const screen = {
    doc,
    person: gestures(doc),
    items: [] as Item[],
    links: [] as Link[],
    /** Éléments mis à la corbeille. */
    trash: [] as Item[],
    def: ganttDef,
    /** Écritures demandées, dans l'ordre. */
    written: [] as { method: string; params: Params }[],
    waiting: [] as ((refusal?: string) => void)[],
    /** Contrôle demandé par « Analyser » (D-1290), au-dessus de la vue. */
    analysis: null as 'check' | 'chance' | null,
  };
  const listeners = new Set<(e: unknown) => void>();
  const save = (method: string, params: Params): unknown => {
    const id = params.id;
    if (method === 'items.create') {
      const made = { ...ganttItem(screen.items.length + 1, String(params.title), '', ''), fields: params.fields as Item['fields'] };
      screen.items = [...screen.items, made];
      return made;
    }
    if (method === 'items.update' || method === 'items.setProgress') {
      const change = (i: Item) => (method === 'items.update' ? { fields: { ...i.fields, ...(params.fields as object) } } : params);
      screen.items = screen.items.map((i) => (i.id === id ? ({ ...i, ...change(i), rev: i.rev + 1 } as Item) : i));
      return screen.items.find((i) => i.id === id);
    }
    if (method === 'items.setScheduling') {
      screen.items = screen.items.map((i) => (i.id === id ? { ...withHalves(i, params.halves as DayHalves), rev: i.rev + 1 } : i));
      return screen.items.find((i) => i.id === id);
    }
    if (method === 'items.setPlanPlace') {
      const { parentId, planRank } = params as { parentId?: string | null; planRank: string | null };
      screen.items = screen.items.map((i) => (i.id === id ? ({ ...i, planRank: planRank ?? undefined, ...(parentId === undefined ? {} : { parentId: parentId ?? undefined }) } as Item) : i));
      return screen.items.find((i) => i.id === id);
    }
    if (method === 'items.delete' || method === 'items.restore') {
      const deletedAt = method === 'items.delete' ? '2027-01-01T00:00:00.000Z' : null;
      const at = [...screen.items, ...screen.trash].find((i) => i.id === id)!;
      const next = { ...at, rev: at.rev + 1, deletedAt } as Item;
      screen.items = [...screen.items.filter((i) => i.id !== id), ...(deletedAt ? [] : [next])];
      screen.trash = [...screen.trash.filter((i) => i.id !== id), ...(deletedAt ? [next] : [])];
      return next;
    }
    if (method === 'links.create') {
      const { fromId, toId, ...timing } = params as { fromId: string; toId: string };
      const made = { ...ganttLink(0, 0, timing), id: `neuf-${screen.links.length}`, fromId, toId };
      screen.links = [...screen.links, made];
      return made;
    }
    if (method === 'links.update') {
      screen.links = screen.links.map((l) => (l.id === id ? ({ ...l, ...params } as Link) : l));
      return screen.links.find((l) => l.id === id);
    }
    screen.links = screen.links.filter((l) => l.id !== id);
    return null;
  };
  Object.assign(globalThis, {
    projectOs: {
      invoke: async (method: string, params: Params) => {
        if (WRITES.has(method)) {
          screen.written.push({ method, params });
          const refusal = await new Promise<string | undefined>((done) => screen.waiting.push(done));
          return refusal ? { ok: false, error: { code: 'VALIDATION', message: refusal } } : { ok: true, data: save(method, params) };
        }
        if (method === 'items.get') return { ok: true, data: screen.items.find((i) => i.id === params.id) };
        if (method === 'links.list') return { ok: true, data: screen.links };
        if (method === 'baselines.list') return { ok: true, data: [] };
        if (method === 'profile.get') return { ok: true, data: { name: 'Camille' } };
        // Équipe jamais réglée : lundi à vendredi.
        if (method === 'workcal.get') return { ok: true, data: { team: { source: 'default' }, people: [], project: null } };
        return method.startsWith('batch.') ? { ok: true, data: { id: 'lot' } } : { ok: false, error: { code: 'UNSUPPORTED', message: method } };
      },
      on: (event: string, listener: (e: unknown) => void) => {
        if (event === 'data.changed') listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    },
  });
  const { createRoot } = await import('react-dom/client');
  const { GanttView } = await import('../../src/renderer/features/projects/gantt/GanttView');
  let root: ReturnType<typeof createRoot> | null = null;

  const calm = async () => {
    for (let i = 0; i < 12; i++) await settle();
  };
  /** Dessine la vue avec les données du moment ; les liens sont relus. */
  const draw = async () => {
    if (!root) {
      const host = doc.createElement('div');
      doc.body.appendChild(host);
      root = createRoot(host as unknown as Element);
    }
    const ctx = { project: { id: 'p', name: 'Atelier', status: 'active', fields: {} }, method: { definition: screen.def }, items: screen.items, moduleData: {}, openItem: () => undefined };
    root.render(createElement(GanttView, { view: { key: 'planning', kind: 'timeline', label: 'Planning', typeKeys: ['carte'] }, ctx, analysis: screen.analysis } as never));
    for (const tell of listeners) tell([{ projectId: 'p', entityKind: 'link', action: 'updated' }]);
    await calm();
  };
  const part = (testId: string): PetitElement | null => doc.body.querySelector(`[data-testid="${testId}"]`);
  return Object.assign(screen, {
    calm,
    draw,
    part,
    /** Ouvre une vue neuve. */
    async open(items: Item[], links: Link[] = [], def: MethodDefinition = ganttDef) {
      Object.assign(screen, { items, links, trash: [], def, written: [], waiting: [] });
      await draw();
    },
    /** L'écriture en attente finit (ou est refusée), et la vue est relue. */
    async finish(refusal?: string) {
      screen.waiting.shift()!(refusal);
      await calm();
      if (root) await draw();
    },
    async leave() {
      root?.unmount();
      root = null;
      await settle();
      doc.body.textContent = '';
    },
    async submit(form: PetitElement) {
      form.dispatchEvent(new PetitEvent('submit'));
      await calm();
    },
    button: (start: string) => doc.body.querySelectorAll('button').find((b) => (b.getAttribute('aria-label') ?? b.textContent).startsWith(start))!,
    row: (n: number) => doc.body.querySelector(`tr[data-row-id="i${n}"]`)!,
    said: () => part('gantt-announce')!.textContent,
    /** Ce qui a le focus, comme un lecteur d'écran le nomme ; « la page » : focus perdu. */
    here: () => (doc.activeElement === doc.body ? 'la page' : (doc.activeElement.getAttribute('aria-label') ?? doc.activeElement.getAttribute('data-testid') ?? doc.activeElement.textContent)),
  });
}
