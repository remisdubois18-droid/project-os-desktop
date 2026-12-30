/**
 * Joue un écran réel de plusieurs composants sans navigateur (la suite n'a ni jsdom ni happy-dom) : un moteur de crochets par
 * composant (`fixtures/tableau-blanc/crochets.ts`), effets joués jusqu'à ce que rien ne change. Dans l'essai :
 * `vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact(await orig()))`.
 */
import { elements, flush, makeFakeHooks, renderWith, type FakeHooks, type ReactElement, type ReactNode } from '../fixtures/tableau-blanc/crochets';

type Fn = (...a: unknown[]) => unknown;
let active: FakeHooks | null = null;

/** React dont les crochets sont simulés pendant qu'un écran est joué, et réels sinon. */
export function playedReact<T extends object>(real: T): T {
  const reals = real as unknown as Record<string, Fn>;
  const either =
    (name: 'useState' | 'useRef' | 'useMemo' | 'useEffect') =>
    (...a: unknown[]) =>
      active ? (active[name] as Fn)(...a) : reals[name]!(...a);
  return {
    ...real,
    useState: either('useState'),
    useRef: either('useRef'),
    useMemo: either('useMemo'),
    useEffect: either('useEffect'),
    useCallback: (f: unknown, deps: unknown) => (active ? f : reals.useCallback!(f, deps)),
    useId: () => (active ? 'u' : reals.useId!()),
  };
}

const textOf = (node: ReactNode): string =>
  Array.isArray(node)
    ? node.map(textOf).join('')
    : typeof node === 'string' || typeof node === 'number'
      ? String(node)
      : node && typeof node === 'object' && 'props' in node
        ? textOf((node as ReactElement).props.children)
        : '';

/** `opened` : noms des composants dépliés ; les autres restent des éléments, dont seuls les enfants sont lus. */
export function playScreen(root: unknown, props: object, opened: readonly string[]) {
  const hooks = new Map<string, FakeHooks>();
  const play = (component: (p: object) => ReactNode, p: object): ReactElement[] => {
    const h = hooks.get(component.name) ?? makeFakeHooks();
    hooks.set(component.name, h);
    active = h;
    let tree: ReactNode;
    try {
      tree = renderWith(h, component, p);
    } finally {
      active = null;
    }
    // Les boutons d'une fenêtre sont dans son pied (`footer`), pas dans ses enfants.
    const footed = (e: ReactElement): ReactElement[] => [e, ...elements((e.props as { footer?: ReactNode }).footer)];
    return elements(tree).flatMap(footed).flatMap((e) => (typeof e.type === 'function' && opened.includes((e.type as { name: string }).name) ? play(e.type as never, e.props) : [e]));
  };
  const render = (): ReactElement[] => {
    let list = play(root as never, props);
    for (let i = 0; i < 5 && [...hooks.values()].some((h) => h.effects.length > 0); i++) {
      for (const h of hooks.values()) flush(h);
      list = play(root as never, props);
    }
    return list;
  };
  const byId = (id: string): ReactElement => {
    const e = render().find((x) => x.props.id === id);
    if (!e) throw new Error(`Champ introuvable : ${id}`);
    return e;
  };
  const byText = (text: string, type?: string) => render().find((e) => (type ? e.type === type : 'onClick' in e.props) && textOf(e.props.children).trim().startsWith(text));
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return {
    render,
    value: (id: string) => byId(id).props.value,
    write: (id: string, value: string) => (byId(id).props.onChange as Fn)({ target: { value } }),
    button: (text: string) => byText(text),
    click: async (text: string) => {
      const b = byText(text);
      if (!b) throw new Error(`Bouton introuvable : ${text}`);
      (b.props.onClick as Fn)();
      await settle();
    },
    /** Case à cocher dont le libellé commence par `text` ; absente : `undefined`. */
    box: (text: string) => elements(byText(text, 'label')).find((e) => e.type === 'input'),
    /** Texte de l'élément qui porte cet attribut ; absent : `null`. */
    said: (attribute: string) => {
      const e = render().find((x) => attribute in x.props);
      return e ? textOf(e.props.children).trim() : null;
    },
    settle,
  };
}
