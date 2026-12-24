/** « Ouvert par » (D-538) : relu tant que la page est montrée, seulement pour un projet partagé. Un avis, jamais un verrou. */
import { useEffect, useMemo } from 'react';
import type { OpenedDocument } from '../../../core/contracts/api/documents-open';
import type { Project } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';

const EVERY_MS = 15_000;

export function useOpenedDocuments(project: Pick<Project, 'id' | 'teamRights'>): ReadonlyMap<string, OpenedDocument> {
  const { id } = project;
  const shared = project.teamRights !== undefined;
  // Un avis en retard ne vaut pas un message d'erreur : le passage suivant le relit.
  const { data, reload } = useQuery(() => (shared ? call('documents.opened', { projectId: id }).catch(() => []) : Promise.resolve([])), [id, shared], () => false);
  useEffect(() => {
    if (!shared) return;
    const again = () => void (document.visibilityState === 'visible' && reload());
    const timer = window.setInterval(again, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [shared, reload]);
  return useMemo(() => new Map((data ?? []).map((o) => [o.documentId, o])), [data]);
}

const people = (names: readonly string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]!);

/** Dans la liste des documents. */
export function openedLabel({ names, where }: OpenedDocument): string {
  if (names.length === 0) return 'Ouvert ailleurs';
  return `${where === 'program' ? 'Ouvert par' : 'Modifié en ce moment par'} ${people(names)}`;
}

/** En tête de la page du document. */
export function openedNotice(o: OpenedDocument): string {
  const head = o.names.length === 0 ? 'Ce document est ouvert dans un autre logiciel, ici ou chez un collègue.' : `Ce document est ${o.where === 'program' ? 'ouvert' : 'en cours de modification'} par ${people(o.names)}.`;
  return `${head} Mieux vaut attendre qu’il soit libre avant de le modifier.`;
}
