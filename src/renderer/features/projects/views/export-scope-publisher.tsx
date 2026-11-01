/**
 * Lignes affichées par une vue, publiées pour l'export au choix (TL3C, UC-23 et UC-16 ; D-94 (4), D-97 P1). Chaque vue monte
 * `ExportScopePublisher` (sans rendu) avec ce qu'elle a déjà calculé ; la fenêtre « Exporter… » lit le registre au clic.
 * Rien n'est un état de React : aucune lecture de plus, aucun rendu de plus de la page, aucune mise en page déplacée. Le registre
 * est dans la mémoire de l'écran, jamais écrit ni envoyé ; la valeur s'efface au démontage de la vue (ou au changement de clé) et
 * chaque diffuseur n'efface que sa propre valeur.
 */
import { useEffect } from 'react';
import type { ViewExportScope } from '../../types';

interface Entry {
  token: symbol;
  scope: ViewExportScope;
}

const published = new Map<string, Entry>();
const keyOf = (projectId: string, viewKey: string) => `${projectId}\u0000${viewKey}`;

/** Publie les lignes affichées de la vue ; rend la fonction qui retire CETTE valeur (et seulement elle, si elle n'a pas été remplacée). */
export function publishExportScope(projectId: string, viewKey: string, scope: ViewExportScope): () => void {
  const key = keyOf(projectId, viewKey);
  const token = Symbol('export-scope');
  published.set(key, { token, scope });
  return () => {
    if (published.get(key)?.token === token) published.delete(key);
  };
}

/** Ce que la vue a publié, ou `undefined` si elle n'a rien publié (sortie anticipée, tableau pas prêt, vue démontée). */
export function readPublishedScope(projectId: string, viewKey: string): ViewExportScope | undefined {
  return published.get(keyOf(projectId, viewKey))?.scope;
}

export function ExportScopePublisher({ projectId, viewKey, scope }: { projectId: string; viewKey: string; scope: ViewExportScope }) {
  useEffect(() => publishExportScope(projectId, viewKey, scope), [projectId, viewKey, scope]);
  return null;
}
