/** Personne de l'écran et reconnaissance de son nom : une seule règle pour « Mon travail » et les rappels (D-319, D-643). */
import { sameName } from '../../core/domain/workcal-resolve';
import { call } from './client';

/** Personne de l'écran, reconnue par son nom exact ou une autre écriture de sa fiche (ancien nom, fusion). */
export interface Me {
  name: string;
  otherNames?: readonly string[];
}
export const namesOf = (me: Me | null): readonly string[] => (me && me.name !== '' ? [me.name, ...(me.otherNames ?? [])] : []);
export const isMe = (me: Me | null, name: string | null | undefined): boolean => namesOf(me).some((n) => sameName(n, name));

/**
 * Personne de l'écran : la fiche « moi » de la liste des personnes (D-319 : sa marque suit la fiche quand elle est renommée, ses champs
 * « personne » aussi) ; sans fiche « moi » ou liste illisible, le nom du profil ; `null` sans nom ou si la lecture échoue (« Mon travail »
 * reste affiché en entier).
 */
export async function currentPerson(): Promise<Me | null> {
  try {
    const list = await call('people.list', undefined).catch(() => null);
    const own = list?.people.find((p) => p.me);
    if (own) return { name: own.name, ...(own.aliases.length > 0 ? { otherNames: own.aliases.map((a) => a.name) } : {}) };
    const name = (await call('profile.get')).name.trim();
    return name ? { name } : null;
  } catch {
    return null;
  }
}
