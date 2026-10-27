/**
 * Modèles partagés avec l'équipe (DOC-2, UC-23, UC-24 ; D-49 « modèles qui voyagent : oui, avec un avertissement »).
 * - mention « Partagé avec l'équipe » sur la fiche et dans la liste d'un modèle d'un espace d'équipe dont un point est configuré ;
 * - avertissement **avant diffusion** : « ce modèle sera visible de tous les membres de l'équipe » ; pour un modèle importé en
 *   gardant ses métadonnées identifiantes, dit qu'elles voyagent avec lui (nom d'auteur, société… — contrôle R-16) ;
 * - rappel de la connexion au point (D-SD-15 B) : publier et ajouter une version à un modèle existant demandent le point,
 *   créer un modèle reste possible hors ligne ;
 * - avertissement macros d'une version de modèle reçue d'un autre membre (D-SD-6 A) : même mécanisme que les documents
 *   (`common.ts`), ici seulement la décision d'avertir.
 * Espace individuel : rien de tout cela (aucune diffusion).
 */
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge } from '../../components/ui';
import { MACRO_FILE } from './common';

export const DIFFUSION_HEADLINE = 'Ce modèle sera visible de tous les membres de l’équipe.';

export interface DiffusionInput {
  /** Espace partagé avec l'équipe (équipe + point configuré). */
  shared: boolean;
  /** Le modèle est importé ou copié en **gardant** ses métadonnées identifiantes. */
  keepsIdentifying: boolean;
  /** Métadonnées identifiantes détectées dans le fichier (libellés lisibles). */
  identifying: readonly string[];
}

/** Texte de l'avertissement avant diffusion ; `null` quand rien n'est diffusé (espace individuel). */
export function diffusionWarning(i: DiffusionInput): { headline: string; identifying: string | null } | null {
  if (!i.shared) return null;
  const travels = i.keepsIdentifying && i.identifying.length > 0;
  return {
    headline: DIFFUSION_HEADLINE,
    identifying: travels
      ? `Ses métadonnées identifiantes (nom d’auteur, société…) voyagent avec lui, puisque vous les gardez : ${i.identifying.join(' ; ')}. Retirez-les pour qu’elles ne soient pas diffusées.`
      : null,
  };
}

/** Avertissement avant diffusion, à placer dans la fenêtre d'import, de copie ou de nouvelle version. */
export function DiffusionNotice(props: DiffusionInput) {
  const w = diffusionWarning(props);
  if (!w) return null;
  return (
    <div className="banner banner-warning documents-note" role="alert" data-diffusion-warning="true">
      <strong>{w.headline}</strong>
      {w.identifying && <> {w.identifying}</>}
    </div>
  );
}

/** Mention « partagé avec l'équipe » (liste et fiche d'un modèle). */
export function SharedBadge({ shared }: { shared: boolean | undefined }) {
  if (!shared) return null;
  return (
    <Badge tone="info" title="Ce modèle est visible de tous les membres de l’équipe et parvient aux autres postes.">
      Partagé avec l’équipe
    </Badge>
  );
}

/** Rappel de la connexion au point (D-SD-15 B), près de « Publier » et de « Nouvelle version ». */
export function ConnectionNote({ shared }: { shared: boolean | undefined }) {
  if (!shared) return null;
  return (
    <p className="muted small" role="note" data-connection-note="true">
      Pour publier une version ou enregistrer une nouvelle version d’un modèle, ce poste doit être connecté au point de l’équipe ; créer un modèle reste possible hors ligne.
    </p>
  );
}

/** Espace partagé avec l'équipe : équipe active et point configuré (même condition que le journal de synchronisation). */
export function useSharedWithTeam(): boolean {
  const status = useQuery(() => call('sync.status').catch(() => null), [], () => false);
  return !!status.data?.available && !!status.data.point;
}

/**
 * Faut-il avertir avant la première ouverture d'une version de modèle (D-SD-6 A) ? Oui quand l'espace est en équipe, que la version
 * a été ajoutée par un autre membre, qu'elle a des macros (extension du fichier ou remarque « contenu actif » de l'import) et
 * qu'elle n'a pas déjà été confirmée sur ce poste. La copie d'une personne n'est jamais avertie.
 */
export function templateNeedsMacroWarning(v: { team: boolean; me: string | undefined; createdBy: string; fileName: string; notices: readonly string[]; acknowledged: boolean }): boolean {
  if (!v.team || !v.me || v.createdBy === v.me || v.acknowledged) return false;
  return MACRO_FILE.test(v.fileName) || v.notices.some((n) => /^Contenu actif : (Macros|Feuille de macros|Script en ligne)/.test(n));
}
