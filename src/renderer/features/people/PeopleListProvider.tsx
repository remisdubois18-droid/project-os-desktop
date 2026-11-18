/**
 * RES-PERS : complète la liste proposée dans les champs « personne » par le cadre de l'espace (contexte parent : comptes actifs de
 * l'équipe, ou le nom du profil) avec la liste des personnes (`people.list`) : personnes sans compte et autres écritures. Posé par
 * `WorkspaceLayout` **à l'intérieur** du contexte d'avant, donc autour des seuls écrans des projets, de « Mon travail » et des réunions :
 * le Studio ne reçoit rien, comme avant (D-PIL-13). Une seule lecture pour tout l'écran, jamais une par champ.
 */
import { useMemo, type ReactNode } from 'react';
import { useQuery } from '../../api/hooks';
import { PeopleContext, usePeople, usePeopleChanged, withPeopleList } from '../../components/people-context';
import { callIfAllowed } from '../../components/permissions';

export function PeopleListProvider({ children }: { children: ReactNode }) {
  const base = usePeople();
  // I1 (relance 1) : lue seulement avec le droit — un compte sans droit n'inscrit aucun refus à chaque ouverture d'écran (`null` : liste d'avant).
  const list = useQuery(() => callIfAllowed('people.list', undefined), [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  usePeopleChanged(list.reload);
  const people = useMemo(() => withPeopleList(base, list.error ? null : list.data), [base, list.data, list.error]);
  return <PeopleContext.Provider value={people}>{children}</PeopleContext.Provider>;
}
