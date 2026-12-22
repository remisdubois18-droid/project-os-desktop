/**
 * Service des documents tel que les appels de l'écran s'en servent (D-490) : chaque méthode est menée par `onShares`, et peut donc se faire
 * attendre quand des documents sont sur un dossier partagé. Sans dossier partagé, c'est le service lui-même.
 */
import { onShares, shareRootsOf } from '../../workspace/share-run';
import type { WorkspaceSession } from '../../workspace/session';
import { DocumentService } from './service';

/** Méthodes qui se font déjà attendre : elles mènent elles-mêmes leurs gestes par `onShares`. */
const OWN_STEPS = ['importTemplate', 'importTemplateVersion', 'addFromLibrary', 'copyTemplate', 'exportTemplateFile', 'withChosenSourceCopy'] as const;
type OwnSteps = (typeof OWN_STEPS)[number];
type Awaitable<F> = F extends (...args: infer A) => infer R ? (...args: A) => R | Promise<Awaited<R>> : F;
/** Une méthode dont le résultat n'est pas attendu est une erreur : son refus passerait inaperçu. */
export type Documents = Pick<DocumentService, OwnSteps> & { [K in Exclude<keyof DocumentService, OwnSteps>]: Awaitable<DocumentService[K]> };

/** Résultats qui désignent un fichier à lire ensuite : il est apporté sur le poste, sous son nom. */
const READ_NEXT: ReadonlySet<string> = new Set(['versionFile', 'originalFile', 'nativeExport']);
const bring = <T>(value: T, local: (path: string) => string): T => {
  const { path } = value as { path?: unknown };
  return typeof path === 'string' ? { ...value, path: local(path) } : value;
};

export function documentsOnShares(s: WorkspaceSession): Documents {
  const service = s.service('documents', () => new DocumentService(s));
  if (shareRootsOf(s).length === 0) return service;
  return new Proxy(service, {
    get(target, name) {
      const member: unknown = Reflect.get(target, name, target);
      if (typeof member !== 'function') return member;
      const call = member as (...args: unknown[]) => unknown;
      if ((OWN_STEPS as readonly unknown[]).includes(name)) return call.bind(target);
      return (...args: unknown[]) => onShares(s, () => call.apply(target, args), READ_NEXT.has(String(name)) ? bring : undefined);
    },
  }) as Documents;
}
