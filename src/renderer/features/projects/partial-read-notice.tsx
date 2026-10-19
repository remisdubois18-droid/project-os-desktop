/**
 * Lecture limitée expliquée (fiche `uc08-visibilite`, tranche T0 ; UC-08, UC-36 « aucun échec silencieux ») : un écran
 * dont la lecture de base s'est abstenue ou a été refusée le dit, au lieu de charger sans fin ou d'afficher un refus
 * brut.
 *
 * Règle de la tranche : **aucun appel contrôlé n'est ajouté, retiré ni conditionné**. Seul le rendu change. Le message
 * de la page d'un projet est choisi par l'aperçu des droits (`permissionFor`, qui ne lit que `access.status` et
 * `access.myPermissions`, toujours permises et sans trace) ; le refus d'une liste est rendu à partir de l'erreur déjà
 * reçue, sans nouvel appel.
 *
 * Limites (écrites dans la fiche) : l'aperçu ne connaît que l'espace ou un projet ; la vue partielle (ce que le compte
 * lit réellement du projet) n'est pas encore construite (tranches T1a et T1b). Un compte sans « Lister les projets »
 * a encore un refus inscrit au Journal à l'ouverture de « Projets », de « Mon travail » ou de « Réunions » : l'appel est
 * celui d'avant, seul son rendu change.
 */
import type { ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { StatusIcon } from '../../components/icons';
import { permissionFor, type Permission } from '../../components/permissions';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';

/** Message de la page d'un projet que le compte ne lit pas en entier. */
export const PARTIAL_PROJECT_MESSAGE = 'Votre compte ne lit qu’une partie de ce projet. La vue partielle n’est pas encore disponible sur ce poste.';
/** Message de la page d'un projet que le compte ne lit pas du tout. */
export const NO_PROJECT_MESSAGE = 'Votre compte ne lit pas ce projet.';
/** Message d'une liste des projets refusée (« Lister les projets » non accordé). */
export const LIST_REFUSED_MESSAGE = 'Votre compte ne peut pas lister les projets de cet espace.';

/**
 * Message choisi par le droit de lire le projet (`projects.get`) : `no` → le compte ne le lit pas ; `partial` → il en
 * lit une partie. `yes` (lecture du projet accordée, mais la liste de ses éléments s'est abstenue) : le compte ne lit
 * pas tout le projet non plus, d'où le même message que `partial`.
 */
export function partialReadMessage(permission: Permission): string {
  return permission === 'no' ? NO_PROJECT_MESSAGE : PARTIAL_PROJECT_MESSAGE;
}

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
 * Page d'un projet dont la lecture de base s'est abstenue : message selon l'aperçu des droits, relu à chaque
 * changement de compte ou d'espace (lecture sans trace).
 */
export function PartialReadNotice({ projectId }: { projectId: string }) {
  const permission = useQuery(
    () => permissionFor('projects.get', projectId),
    [projectId],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (permission.error) return <ErrorBanner error={permission.error} />;
  if (permission.data === undefined) return <Spinner />;
  return (
    <div className="banner banner-info" role="status" data-testid="partial-read-notice" data-permission={permission.data}>
      <StatusIcon kind="info" />
      <strong>{partialReadMessage(permission.data)}</strong>
      <p>Pour obtenir l’accès, adressez-vous à l’administrateur de l’espace. Vos droits sont affichés dans « Membres et rôles ».</p>
      <MembersLink />
    </div>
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
