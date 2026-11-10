/**
 * Origine « extension » des méthodes et des modèles de documents (écart EC-29, réponse I-1) : lue par
 * `extensions.origins` et affichée à côté de l'origine technique dans le Studio, l'assistant de projet et la
 * bibliothèque des modèles. Une lecture en échec n'empêche rien : l'écran s'affiche sans cette information.
 *
 * SM-12 : le droit est lu sans trace avant l'appel (`callIfAllowed`), et relu à chaque changement de compte ou de rôle. Un
 * compte qui n'a pas ce droit (compte sans attribution, par exemple) ne déclenche plus aucun refus inscrit au Journal en
 * ouvrant ces écrans ; il ne voit pas l'origine, comme avant (l'appel lui était refusé).
 */
import type { ContributionOrigin, ExtensionState } from '../../../core/contracts/api/extensions';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';

const STATE_SUFFIX: Record<ExtensionState, string> = { active: '', disabled: ', désactivée', uninstalled: ', désinstallée' };

/** « issue de l’extension « Nom » 1.0.0 », avec l'état de l'extension s'il n'est pas actif. */
export function extensionOriginText(origin: ContributionOrigin | undefined): string | null {
  return origin ? `issue de l’extension « ${origin.extensionName} » ${origin.extensionVersion}${STATE_SUFFIX[origin.state]}` : null;
}

export interface ExtensionOrigins {
  method(key: string, version: string): string | null;
  template(templateId: string): string | null;
}

export function useExtensionOrigins(): ExtensionOrigins {
  const origins = useQuery(() => callIfAllowed('extensions.origins', {}), [], (n) => n.some((x) => x.entityKind === 'extension' || x.entityKind.startsWith('access')));
  const data = origins.error ? undefined : (origins.data ?? undefined);
  return {
    method: (key, version) => extensionOriginText(data?.methods[`${key}@${version}`]),
    template: (templateId) => extensionOriginText(data?.templates[templateId]),
  };
}
