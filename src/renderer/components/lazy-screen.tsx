/**
 * Écrans chargés à la demande (audit du 2026-12-11, ARCH-04, US-018 ; D-327). L'interface n'est plus un paquet unique : chaque
 * écran d'une rubrique ou d'un onglet de projet est un morceau séparé, chargé au premier affichage. Le démarrage ne lit que
 * l'accueil et le cadre de l'espace ; les autres morceaux sont lus ensuite, en tâche de fond (`preloadLazyScreens`), pour que
 * la navigation reste immédiate.
 *
 * `lazyScreen(() => import('./BudgetTab'), 'BudgetTab')` rend un composant de même signature que `BudgetTab`. Tant que son
 * morceau n'est pas lu, il affiche « Chargement… » à sa place ; une fois lu, il s'affiche directement (aucun clignotement).
 */
import { lazy, Suspense, useState, type ComponentType } from 'react';
import { Spinner } from './ui';

type AnyComponent = ComponentType<Record<string, unknown>>;

const loaders: (() => Promise<unknown>)[] = [];
const ensures = new WeakMap<object, () => Promise<unknown>>();

export function lazyScreen<M, K extends keyof M>(load: () => Promise<M>, name: K): M[K] {
  let loaded: AnyComponent | null = null;
  let pending: Promise<AnyComponent> | null = null;
  const ensure = (): Promise<AnyComponent> => {
    pending ??= load().then(
      (m) => {
        const component = m[name] as unknown as AnyComponent | undefined;
        if (!component) throw new Error(`Écran « ${String(name)} » introuvable dans son morceau.`);
        loaded = component;
        return component;
      },
      (error: unknown) => {
        // Lecture manquée : un affichage suivant réessaie.
        pending = null;
        throw error;
      },
    );
    return pending;
  };
  loaders.push(ensure);
  continuePreload();
  const Deferred = lazy(() => ensure().then((component) => ({ default: component })));

  function Screen(props: Record<string, unknown>) {
    // Choix figé au montage : passer de l'attente à l'affichage direct démonterait l'écran (son état serait perdu).
    const [ready] = useState(() => loaded);
    if (ready) {
      const Ready = ready;
      return <Ready {...props} />;
    }
    return (
      <Suspense fallback={<Spinner />}>
        <Deferred {...props} />
      </Suspense>
    );
  }
  Screen.displayName = `Différé(${String(name)})`;
  ensures.set(Screen, ensure);
  return Screen as unknown as M[K];
}

/** Lance tout de suite la lecture du morceau d'un écran rendu par `lazyScreen` (écran presque toujours affiché ensuite). */
export function preloadScreen(screen: unknown): void {
  const ensure = typeof screen === 'function' ? ensures.get(screen) : undefined;
  void ensure?.().catch(() => undefined);
}

/**
 * Lit un à un, quand l'interface est au repos, les morceaux des écrans pas encore affichés (appelé une fois le premier écran
 * monté). Les écrans déclarés plus tard (morceau lu entre-temps) sont pris à leur tour. Sans effet au second appel.
 */
let preloadStarted = false;
let preloadRunning = false;
let preloadNext = 0;
export function preloadLazyScreens(): void {
  preloadStarted = true;
  continuePreload();
}

function continuePreload(): void {
  if (!preloadStarted || preloadRunning) return;
  const load = loaders[preloadNext];
  if (!load) return;
  preloadRunning = true;
  const idle = (next: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(next, { timeout: 2000 }) : setTimeout(next, 50));
  idle(() => {
    void load()
      .catch(() => undefined)
      .finally(() => {
        preloadNext += 1;
        preloadRunning = false;
        continuePreload();
      });
  });
}
