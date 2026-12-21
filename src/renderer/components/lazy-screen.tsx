/**
 * Écrans chargés à la demande (audit du 2026-12-11, ARCH-04, US-018 ; D-327). L'interface n'est plus un paquet unique : chaque
 * écran d'une rubrique ou d'un onglet de projet est un morceau séparé, chargé au premier affichage. Le démarrage ne lit que
 * l'accueil et le cadre de l'espace ; les autres morceaux sont lus ensuite, en tâche de fond (`preloadLazyScreens`), pour que
 * la navigation reste immédiate.
 *
 * `lazyScreen(() => import('./BudgetTab'), 'BudgetTab')` rend un composant de même signature que `BudgetTab`. Tant que son
 * morceau n'est pas lu, il affiche « Chargement… » à sa place ; une fois lu, il s'affiche directement (aucun clignotement).
 */
import { Component, lazy, Suspense, useState, type ComponentType, type ReactNode } from 'react';
import { Button, Spinner } from './ui';

/** Morceau d'un écran illisible (fichiers de l'application remplacés pendant qu'elle tourne, disque indisponible…). */
class ScreenLoadError extends Error {}

/**
 * Lecture manquée : « Cet écran n'a pas pu être chargé. » et « Réessayer », à la place de l'écran seul (le reste de la fenêtre
 * reste utilisable). Toute autre erreur suit son chemin habituel, vers la barrière d'erreur la plus proche : celle de l'écran
 * (`error-boundary.tsx`, posée par `WorkspaceLayout.tsx`), d'une fenêtre de dialogue, ou à défaut celle de toute la fenêtre
 * (`main.tsx`) — audit du 21/12/2026, RCI-02.
 */
class LoadBoundary extends Component<{ render: () => ReactNode }, { error: unknown; attempt: number }> {
  override state = { error: null as unknown, attempt: 0 };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override render() {
    const { error, attempt } = this.state;
    if (error && !(error instanceof ScreenLoadError)) throw error;
    if (error) {
      return (
        <div className="banner banner-error" role="alert" data-lazy-screen="echec">
          <span>Cet écran n’a pas pu être chargé.</span>{' '}
          <Button size="sm" onClick={() => this.setState({ error: null, attempt: attempt + 1 })}>
            Réessayer
          </Button>
        </div>
      );
    }
    // `render` relit l'écran différé courant : après un échec, c'en est un neuf (React garde l'échec d'un `lazy`).
    return (
      <Suspense key={attempt} fallback={<Spinner />}>
        {this.props.render()}
      </Suspense>
    );
  }
}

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
        if (!component) throw new ScreenLoadError(`Écran « ${String(name)} » introuvable dans son morceau.`);
        loaded = component;
        return component;
      },
      (error: unknown) => {
        // Lecture manquée : un affichage suivant réessaie (React garde l'échec d'un `lazy` : il est remplacé).
        pending = null;
        Deferred = deferred();
        throw new ScreenLoadError(`Écran « ${String(name)} » : lecture impossible.`, { cause: error });
      },
    );
    return pending;
  };
  loaders.push(ensure);
  continuePreload();
  const deferred = () => lazy(() => ensure().then((component) => ({ default: component })));
  let Deferred = deferred();

  function Screen(props: Record<string, unknown>) {
    // Choix figé au montage : passer de l'attente à l'affichage direct démonterait l'écran (son état serait perdu).
    const [ready] = useState(() => loaded);
    if (ready) {
      const Ready = ready;
      return <Ready {...props} />;
    }
    return <LoadBoundary render={() => <Deferred {...props} />} />;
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
