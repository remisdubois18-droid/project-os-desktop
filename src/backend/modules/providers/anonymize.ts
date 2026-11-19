/**
 * Masquage avant l'envoi à une IA en ligne — côté serveur (chantier IA-ANON, étape 1 ; UC-41 ; D-255, D-256).
 *
 * `knownData` rassemble, **à chaque demande**, ce que le poste sait devoir masquer ; `maskForSend` applique le masquage
 * pur du cœur (`core/providers/anonymize.ts`) et rend le texte masqué, les mentions de l'aperçu et une fonction de
 * retraduction. **La table de correspondance ne vit que dans cette fermeture**, le temps de la demande : elle n'est
 * gardée dans aucun service, aucune table, aucun fichier, aucune trace ni aucun journal ; l'aperçu et l'envoi la
 * recalculent chacun (étiquettes déterministes).
 *
 * Noms connus, par les seules lectures permises :
 * - la liste des personnes de l'espace, par l'API (`people.list`) : un alias reçoit l'étiquette de sa personne
 *   (`personResolver`, seule règle de regroupement) ;
 * - le nom du profil de ce poste, le compte courant et les comptes de l'équipe, par l'API (`access.status`,
 *   `access.accounts`) : un refus de droit vaut « aucun compte de plus », jamais une erreur ;
 * - les valeurs des champs « personne » du projet et de ses éléments, et les noms de leurs auteurs, lus par le
 *   dispatcher (`projects.get`, `items.list` par type) : seuls les éléments que le compte appelant lit comptent ;
 * - les montants connus : les champs de montant que la méthode désigne (`classValuesOf`, liste blanche d'AP-T15).
 * Aucune table d'un autre module n'est lue, aucun autre module n'est importé.
 *
 * Le masquage **s'ajoute** aux classes de données d'AP-T15 : une classe non cochée ne part toujours pas ; ce qui part
 * est masqué. Il ne s'applique qu'à une connexion hors du poste (`sendsOutside`).
 */
import type { Item, ProjectDetail } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { PeopleState } from '../../../core/contracts/api/people';
import { personResolver, type PeopleDirectory } from '../../../core/people';
import { maskNotices, maskText, unmaskReply, unmaskText, type KnownData, type TextMask } from '../../../core/providers/anonymize';
import type { WorkspaceSession } from '../../workspace/session';
import { classValuesOf } from './contexts/classes';

/** Appel imbriqué par le dispatcher (contrôles et filtres du compte appelant compris). */
export type AnonymizeCall = (method: string, params: unknown) => Promise<unknown>;

const isForbidden = (e: unknown) => PosError.is(e) && e.code === 'FORBIDDEN';

/** Lecture facultative : un refus de droit (ou un objet disparu) vaut « rien de plus à masquer ». */
async function optional<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (e) {
    if (isForbidden(e) || (PosError.is(e) && e.code === 'NOT_FOUND')) return null;
    throw e;
  }
}

/** Ce que le poste sait devoir masquer pour une demande sur ce projet (`null` : aucun projet). */
export async function knownData(session: WorkspaceSession, call: AnonymizeCall, projectId: string | null): Promise<KnownData> {
  // Liste des personnes lue par l'API (`people.list`, ouverte à tout compte qui lit un projet) : ce module ne nomme pas
  // le registre de la session hors de son service propriétaire (règle de confinement des secrets).
  const listed = await optional(() => call('people.list', undefined) as Promise<PeopleState>);
  const directory: PeopleDirectory = { people: (listed?.people ?? []).map((p) => ({ id: p.id, name: p.name, accountId: p.accountId, aliases: p.aliases.map((a) => a.name) })) };
  const resolver = personResolver(directory);
  /** Nom de la personne → ses écritures (le nom d'abord), dans l'ordre de découverte. */
  const groups = new Map<string, string[]>();
  const add = (raw: unknown) => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    const names = resolver.namesOf(raw);
    const key = names[0]!;
    const group = groups.get(key) ?? [];
    for (const n of names) if (n && !group.includes(n)) group.push(n);
    groups.set(key, group);
  };
  const amounts = new Set<number>();

  for (const p of directory.people) {
    add(p.name);
    for (const a of p.aliases) add(a);
  }
  add(session.actor.name);
  const status = await optional(() => call('access.status', undefined) as Promise<{ currentAccount: { name: string } | null }>);
  add(status?.currentAccount?.name);
  for (const account of (await optional(() => call('access.accounts', undefined) as Promise<{ name: string }[]>)) ?? []) add(account.name);

  if (projectId) {
    const detail = await optional(() => call('projects.get', { id: projectId }) as Promise<ProjectDetail>);
    if (detail) {
      const method = detail.method.definition;
      for (const f of method.projectFields) if (f.type === 'person') add(detail.project.fields[f.key]);
      for (const type of method.objectTypes) {
        const items = await optional(() => call('items.list', { projectId, typeKeys: [type.key] }) as Promise<Item[]>);
        for (const it of items ?? []) {
          add(it.createdBy);
          add(it.updatedBy);
          for (const v of classValuesOf(method, type.key, it.fields)) {
            if (v.key === 'project.people') add(v.value);
            else if (v.key === 'project.amounts') {
              const n = Number.parseFloat(v.value);
              if (Number.isFinite(n)) amounts.add(n);
            }
          }
        }
      }
    }
  }
  return { people: [...groups.values()], amounts: [...amounts] };
}

/** Texte prêt à partir, et de quoi retraduire la réponse — à ne garder que le temps de la demande. */
export interface MaskedForSend {
  /** Texte exact qui part (étiquettes comprises). */
  text: string;
  /** Mentions de l'aperçu (nombres seulement). */
  notices: string[];
  /** Retraduit la réponse brute de l'assistant (JSON ou texte simple), mention d'étiquette inconnue comprise. */
  restore(reply: string): string;
  /** Retraduit un texte simple (partie du texte envoyé, par exemple). */
  restoreText(text: string): string;
}

/** Balises du délimiteur d'un texte de contexte (`<donnees-…>`), à ne jamais masquer. */
const delimiterTags = (text: string): string[] => [...new Set(text.match(/<\/?donnees-[0-9A-Za-z]+>/g) ?? [])];

export function maskForSend(text: string, known: KnownData, protect: readonly string[] = []): MaskedForSend {
  const mask: TextMask = maskText(text, known, { protect: [...protect, ...delimiterTags(text)] });
  return {
    text: mask.text,
    notices: maskNotices(mask),
    restore: (reply) => unmaskReply(reply, mask),
    restoreText: (t) => unmaskText(t, mask).text,
  };
}

/** Masquage d'une demande : fait pour une connexion hors du poste seulement ; sinon `null` (texte inchangé). */
export async function maskIfOutside(
  session: WorkspaceSession,
  call: AnonymizeCall,
  target: { sendsOutside: boolean; projectId: string | null },
  text: string,
  protect: readonly string[] = [],
): Promise<MaskedForSend | null> {
  if (!target.sendsOutside) return null;
  return maskForSend(text, await knownData(session, call, target.projectId), protect);
}
