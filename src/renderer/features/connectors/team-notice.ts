/**
 * Bandeau d'équipe des connecteurs (fiche `connecteurs-familles` v11, tranche CF-E0 ; D-CF-6 = B du 18 octobre 2026 :
 * « avant la sortie, les écritures des connecteurs sont répliquées par le point comme les autres données ; d'ici là,
 * limite affichée et rapprochement sûr »). Affichage factuel seulement : ce module ne décide rien et n'écrit rien.
 *
 * Constats que les textes disent (essai témoin `tests/integration/connectors-equipe-constat.test.ts`) : les écritures
 * des connecteurs restent sur le poste (E1 à E3, M1, M2) ; un objet créé ici peut recevoir une référence que le point
 * donne aussi à un autre objet (X) ; un réalignement retire ces objets et rétablit les valeurs du point (R3, M3) ; une
 * référence écrite dans un fichier partagé depuis un autre poste peut désigner ici un autre objet, ou aucun (sondes P,
 * U7, PP6 de la fiche). Les textes sont vrais avant et après CF-E1a et CF-E1b ; CF8 retire ceux qu'elle rend faux.
 */
import type { SyncNode, SyncStatus } from '../../../core/contracts/api/sync';

/** `point` : poste inscrit auprès d'un point ; `equipe` : espace d'équipe dont le point est inconnu ou absent ici. */
export type TeamNoticeKind = 'point' | 'equipe';

/** Genre de l'écran qui affiche le bandeau : synchronisation de tableur, d'agenda, ou messagerie. */
export type TeamNoticeGenre = 'spreadsheet' | 'calendar' | 'mail';

/**
 * Condition du bandeau. `node` vient de `sync.node` (toujours permis) ; `status` de `sync.status` lu seulement si le
 * droit est acquis (`callIfAllowed`), donc `null` pour un rôle sans le groupe `sync` ni la nature « lecture ».
 * - espace individuel → aucun bandeau ;
 * - `status` lisible et aucun point configuré → aucun bandeau ;
 * - poste inscrit → `point` ;
 * - tout autre cas (`not-registered`, `unavailable`, `unreadable`, point configuré ou `status` illisible) → `equipe`.
 *   Dans ces états, les écritures des connecteurs restent locales de même ; un rôle sans le groupe `sync` ne peut pas
 *   savoir s'il y a un point : le texte `equipe` est conditionnel, donc vrai sans point.
 */
export function teamNotice(node: Pick<SyncNode, 'state'>, status: Pick<SyncStatus, 'point'> | null): TeamNoticeKind | null {
  if (node.state === 'individual') return null;
  if (status && status.point === null) return null;
  if (node.state === 'registered') return 'point';
  return 'equipe';
}

/** Textes du bandeau (fiche v11, §2.11, « Textes du bandeau ») ; aucun ne cite un objet, une ligne ou un compte. */
export const TEAM_NOTICE_TEXTS = {
  sync: {
    point:
      'Ce poste se synchronise avec un point. Ce que cette synchronisation crée ou modifie reste sur ce poste : rien n’est envoyé au point. Un objet créé ici peut recevoir une référence que le point donne aussi à un autre objet. Un réalignement de ce poste peut retirer ces objets et rétablir les valeurs du point.',
    equipe:
      'Espace d’équipe. Ce que cette synchronisation crée ou modifie reste sur ce poste : rien n’est envoyé au point de l’équipe. Si ce poste se synchronise avec un point, un objet créé ici peut recevoir une référence que le point donne aussi à un autre objet, et un réalignement peut retirer ces objets et rétablir les valeurs du point.',
  },
  /** Tableur seulement, en plus du texte de synchronisation (`point` et `equipe`). */
  spreadsheet:
    'Un fichier relié depuis plusieurs postes peut porter des références écrites ailleurs. Une telle référence peut désigner ici un autre objet, ou aucun. Vérifiez chaque ligne rapprochée par sa référence ou dont la référence est inconnue ici : créer son objet remplace sa référence dans le fichier, et l’autre poste reliera ensuite la ligne à un autre de ses objets.',
  mail: {
    point:
      'Ce poste se synchronise avec un point. Les comptes de messagerie et les propositions créés ici restent sur ce poste : rien n’est envoyé au point. Un réalignement de ce poste peut les retirer.',
    equipe:
      'Espace d’équipe. Les comptes de messagerie et les propositions créés ici restent sur ce poste : rien n’est envoyé au point de l’équipe. Si ce poste se synchronise avec un point, un réalignement peut les retirer.',
  },
} as const;

/** Paragraphes du bandeau pour un genre d'écran : la phrase du tableur n'est ajoutée que pour un tableur. */
export function teamNoticeParagraphs(kind: TeamNoticeKind, genre: TeamNoticeGenre): string[] {
  if (genre === 'mail') return [TEAM_NOTICE_TEXTS.mail[kind]];
  return genre === 'spreadsheet' ? [TEAM_NOTICE_TEXTS.sync[kind], TEAM_NOTICE_TEXTS.spreadsheet] : [TEAM_NOTICE_TEXTS.sync[kind]];
}
