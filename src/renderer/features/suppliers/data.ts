/** Lectures et gestes de l'annuaire (D-786) et des marchés de tous les projets actifs (D-787). */
import { useEffect, useState } from 'react';
import type { SupplierCard } from '../../../core/contracts/api/suppliers';
import { toIsoDate } from '../../../core/domain/dates';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { projectMarkets, type MarketProject, type ProjectMarkets } from '../../../core/suppliers/markets';
import { call, onAppEvent, toApiError } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { ProjectCache } from '../../api/project-cache';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';

export const useSuppliers = () => useQuery(() => call('suppliers.list', {}), []);

/** Une fiche de l'annuaire n'est dans aucun projet : la changer ne fait rien relire d'eux. */
const inProjects = (notices: readonly ChangeNotice[]) => notices.filter((n) => n.entityKind !== 'supplier');

/** « Demandez-le à Ana ou Bo. » */
export const askRight = (admins: readonly string[]): string =>
  `Vous lisez l’annuaire. Pour le changer, il faut le droit « Fournisseurs »${admins.length === 0 ? ', que donne un administrateur de l’équipe' : `. Demandez-le à ${admins.length > 3 ? 'un administrateur de l’équipe' : admins.join(' ou ')}`}.`;

export interface AllMarkets {
  projects: MarketProject[];
  failed: string[];
}

/** Un réglage des achats qui ne se lit pas n'est pas un projet sans marché : il se dit. */
async function readProject(projectId: string): Promise<ProjectMarkets> {
  const summary = await call('procurement.summary', { projectId });
  if (!summary.configured && summary.issues.length > 0) throw new Error(summary.issues[0]!.message);
  return projectMarkets(summary);
}

export function useAllMarkets(): QueryState<AllMarkets> {
  const [cache] = useState(() => new ProjectCache<ProjectMarkets>());
  // Inscrit avant `useQuery` : même après une lecture en échec, un changement périme ce qui était gardé.
  useEffect(() => onAppEvent('data.changed', (notices) => cache.changed(inProjects(notices))), [cache]);
  return useQuery(
    async () => {
      const list = (await call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
      const failed: string[] = [];
      // Une échéance passe avec le jour : ce qui a été lu hier est relu.
      const key = toIsoDate(new Date());
      const read = await Promise.all(
        list.map(async ({ id, name }): Promise<MarketProject | null> => {
          try {
            return { project: { id, name }, markets: await cache.get(id, () => readProject(id), { key }) };
          } catch {
            failed.push(name);
            return null;
          }
        }),
      );
      return { projects: read.filter((p) => p !== null).sort((a, b) => a.project.name.localeCompare(b.project.name, 'fr')), failed };
    },
    [],
    (notices) => inProjects(notices).length > 0,
  );
}

export function useSupplierGestures() {
  const toast = useToast();
  const run = async (gesture: () => Promise<void>) => {
    try {
      await gesture();
    } catch (e) {
      toast.error('Rien n’a changé.', [refusalText(toApiError(e))]);
    }
  };
  return {
    addNames: (names: string[]) =>
      run(async () => {
        const { added } = await call('suppliers.addNames', { names });
        toast.success(added.length === 1 ? `« ${added[0]!.name} » est dans l’annuaire.` : `${added.length} fournisseurs sont dans l’annuaire.`);
      }),
    remove: (card: SupplierCard) =>
      run(async () => {
        const { id: _, rev: __, ...was } = await call('suppliers.remove', { id: card.id, rev: card.rev });
        toast.success(`« ${was.name} » n’est plus dans l’annuaire.`, { actions: [{ label: 'Annuler', run: () => void run(async () => void (await call('suppliers.add', { ...was, restoring: true }))) }] });
      }),
  };
}
