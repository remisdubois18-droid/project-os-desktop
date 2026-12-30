/** Fiches qu'une page du projet peut citer par « @ » (D-1080) : toutes celles du projet, sauf la page elle-même ; ce qui est à faire d'abord. */
import { useMemo, type ReactNode } from 'react';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { PageCitesProvider, type PageCites } from '../../components/rich-editor/page/cites';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';

export function DocumentCites({ ctx, documentId, children }: { ctx: ProjectContext; documentId: string; children: ReactNode }) {
  const toast = useToast();
  const { items, method, openItem } = ctx;
  const cites = useMemo<PageCites>(() => {
    const def = method.definition;
    const others = items.filter((i) => i.id !== documentId);
    const open = (i: (typeof others)[number]) => (stateCategory(def, i.typeKey, i.state) === 'done' ? 1 : 0);
    return {
      choices: [...others]
        .sort((a, b) => open(a) - open(b) || b.updatedAt.localeCompare(a.updatedAt))
        .map((i) => ({ id: i.id, ref: i.ref, title: i.title, type: findType(def, i.typeKey)?.label ?? i.typeKey })),
      open: (id) => (items.some((i) => i.id === id) ? openItem(id) : toast.info('Cette fiche n’est plus dans le projet : elle est à la corbeille, effacée, ou vient d’un autre projet.')),
    };
  }, [items, method, openItem, documentId, toast]);
  return <PageCitesProvider value={cites}>{children}</PageCitesProvider>;
}
