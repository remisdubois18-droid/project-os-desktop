/**
 * Lecture limitée expliquée (fiche `uc08-visibilite`, tranche T0 ; UC-08, UC-36 « aucun échec silencieux ») : un écran
 * dont la lecture de base s'est abstenue ou a été refusée le dit, au lieu de charger sans fin ou d'afficher un refus
 * brut.
 *
 * Le refus d'une liste est rendu à partir de l'erreur déjà reçue, sans nouvel appel. D-428 (lot 2) : la page « projet lu
 * en partie », choisie par l'aperçu des droits, est retirée avec le mode équipe (V1 sans comptes ni droits).
 */
import type { ApiError } from '../../api/client';
import { StatusIcon } from '../../components/icons';
import { Button, ErrorBanner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';

/** Message d'une liste des projets refusée (« Lister les projets » non accordé). */
export const LIST_REFUSED_MESSAGE = 'Votre compte ne peut pas lister les projets de cet espace.';

/** Vrai pour un refus du contrôle des droits (et non une panne ou une donnée invalide). */
export function isForbidden(error: ApiError | null | undefined): boolean {
  return error?.code === 'FORBIDDEN';
}

/** Lien vers « Membres et rôles », où le compte voit ses droits et choisit son compte. */
function MembersLink() {
  const { navigate } = useNavigation();
  return (
    <Button variant="secondary" onClick={() => navigate({ kind: 'section', key: 'access' })}>
      Ouvrir « Membres et rôles »
    </Button>
  );
}

/**
 * Erreur d'un écran qui commence par lister les projets (« Projets », « Mon travail », « Réunions ») : un refus est
 * expliqué, avec le message du noyau sous « Détails » ; toute autre erreur garde le bandeau d'erreur habituel.
 */
export function ListErrorNotice({ error }: { error: ApiError | null | undefined }) {
  if (!error) return null;
  if (!isForbidden(error)) return <ErrorBanner error={error} />;
  return (
    <div className="banner banner-info" role="status" data-testid="list-refused-notice">
      <StatusIcon kind="info" />
      <strong>{LIST_REFUSED_MESSAGE}</strong>
      <p>Les projets ne peuvent donc pas être affichés ici. Pour obtenir l’accès, adressez-vous à l’administrateur de l’espace.</p>
      <MembersLink />
      <details>
        <summary>Détails</summary>
        <p className="small">{error.message}</p>
      </details>
    </div>
  );
}
