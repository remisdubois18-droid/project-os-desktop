/**
 * Lien d'un texte riche en lecture (EDITEUR, étapes 4 et 5) : un bouton au style de lien, jamais un lien du navigateur (aucun
 * attribut d'adresse dans la page). Ce fichier n'importe pas Lexical : il sert à la lecture seule, hors du morceau de l'éditeur.
 *
 * Le clic (ou Entrée) appelle `shell.openExternal` : le PROCESSUS PRINCIPAL rejuge l'adresse et pose la confirmation, qui montre
 * l'hôte réel et l'adresse complète. L'écran n'ajoute aucune fenêtre et ne fait aucun appel « pour voir » : seulement au geste de la
 * personne, et par `callIfAllowed` (en équipe, un appel refusé serait inscrit au Journal).
 */
import { useState } from 'react';
import { callIfAllowed } from '../permissions';
import { RICH_LINK_NOT_ALLOWED, RICH_LINK_OPEN_FAILED, richLinkTitle } from './labels';
import './rich-link.css';

export function RichLinkButton({ text, address }: { text: string; address: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await callIfAllowed('shell.openExternal', { url: address });
      if (result === null) setError(RICH_LINK_NOT_ALLOWED);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : RICH_LINK_OPEN_FAILED);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="rich-link" data-rich-link="" title={richLinkTitle(address)} aria-disabled={busy || undefined} onClick={() => void open()}>
        {text}
      </button>
      {error && (
        <span className="rich-link-error" role="alert">
          {' '}
          {error}
        </span>
      )}
    </>
  );
}
