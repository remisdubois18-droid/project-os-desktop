/**
 * RES-PERS : complète la liste proposée dans les champs « personne » par le cadre de l'espace (contexte parent : le nom du profil)
 * avec la liste des personnes (`people.list`) : personnes et autres écritures. Posé par
 * `WorkspaceLayout` **à l'intérieur** du contexte d'avant, donc autour des seuls écrans des projets, de « Mon travail », des réunions et de `PEOPLE_SECTIONS` :
 * le Studio ne reçoit rien, comme avant (D-PIL-13). Une seule lecture pour tout l'écran, jamais une par champ.
 */
import { useMemo, type ReactNode } from 'react';
import { useQuery } from '../../api/hooks';
import { PeopleContext, usePeople, usePeopleChanged, withPeopleList } from '../../components/people-context';
import { call } from '../../api/client';

export function PeopleListProvider({ children }: { children: ReactNode }) {
  const base = usePeople();
  const list = useQuery(() => call('people.list', undefined), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  usePeopleChanged(list.reload);
  const people = useMemo(() => withPeopleList(base, list.failed ? null : list.data), [base, list.data, list.failed]);
  return <PeopleContext.Provider value={people}>{children}</PeopleContext.Provider>;
}
