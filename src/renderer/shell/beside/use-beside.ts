/** Regarder un second projet à côté (D-1393) : le dernier autre projet ouvert, sinon un autre projet actif. La fenêtre permet ensuite d'en choisir un autre. */
import { useRef } from 'react';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { useToast } from '../../components/toast';

const bridge = (globalThis as { projectOsBeside?: { open(projectId: string): Promise<boolean> } }).projectOsBeside;

/** `seen` : projets ouverts, du plus récent au plus ancien. */
export const projectBeside = (open: string | null, seen: readonly string[], active: readonly { id: string }[]): string | null =>
  seen.find((id) => id !== open && active.some((p) => p.id === id)) ?? active.find((p) => p.id !== open)?.id ?? null;

export function useBeside(open: string | null, projects: readonly ProjectSummary[] | null | undefined): { offered: boolean; show: () => void } {
  const toast = useToast();
  const seen = useRef<string[]>([]);
  if (open !== null && seen.current[0] !== open) seen.current = [open, ...seen.current.filter((id) => id !== open)].slice(0, 20);
  const other = projectBeside(open, seen.current, projects ?? []);
  return {
    offered: bridge !== undefined && other !== null,
    show: () => {
      if (other === null) return toast.info('Il faut un deuxième projet actif pour en regarder deux côte à côte.');
      void bridge?.open(other).then((ok) => {
        if (!ok) toast.error('La seconde fenêtre ne s’est pas ouverte', ['Réessayez une fois l’Espace de travail ouvert.']);
      });
    },
  };
}
