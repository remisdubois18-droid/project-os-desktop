/** « Ouvert par » (D-538) : relu tant que la page est montrée, seulement pour un projet partagé. Un avis, jamais un verrou. */
import { useEffect, useMemo } from 'react';
import type { OpenedDocument } from '../../../core/contracts/api/documents-open';
import type { Project } from '../../../core/contracts/entities';
import { isShared } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';

const EVERY_MS = 15_000;

export function useOpenedDocuments(project: Pick<Project, 'id' | 'teamRights'>): ReadonlyMap<string, OpenedDocument> {
  const { id } = project;
  const shared = isShared(project);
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
