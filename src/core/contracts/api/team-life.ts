/**
 * CONTRAT « vie d'équipe » (D-540) : qui est là, qui a ouvert quoi, et ce qu'un collègue a confié à la personne de cet ordinateur. Répond :
 * `modules/team/life/`. La présence ne se garde nulle part : ni dans la base, ni au Journal ; elle s'efface seule en deux minutes.
 */
import { z } from 'zod';
import { idSchema, noParams, type ModuleApi } from './common';

export const teamLifeParams = {
  /** L'écran dit, de temps en temps, qu'une personne est devant lui et ce qu'elle a ouvert. Rien n'attend le réseau. */
  'team.here': z.strictObject({
    /** Faux : personne n'a touché l'ordinateur depuis un moment. */
    active: z.boolean(),
    opened: z.strictObject({ projectId: idSchema, itemId: idSchema, editing: z.boolean() }).nullable(),
  }),
  /** D'après les derniers signes reçus : lecture locale, qui ne touche jamais au réseau. */
  'team.presence': noParams,
  /** Réglage de cet ordinateur. Masquée, la personne ne voit plus non plus qui est là. */
  'team.setPresence': z.strictObject({ shown: z.boolean() }),
  /** Parmi ces éléments, ceux que quelqu'un d'autre a confiés à `name`, la personne de l'écran. Vide sans équipe. */
  'team.handedOver': z.strictObject({ name: z.string().trim().min(1).max(200), itemIds: z.array(idSchema).max(500) }),
};

export interface TeamOpenedView {
  projectId: string;
  itemId: string;
  kind: 'item' | 'document';
  /** Des changements sont en cours ; sinon, seulement ouvert. */
  editing: boolean;
  since: string;
}
/** Un autre ordinateur de l'équipe où quelqu'un est là. */
export interface TeamPresentView {
  memberId: string;
  name: string;
  /** Un autre ordinateur de la personne d'ici. */
  me: boolean;
  deviceLabel: string;
  /** Seulement dans les projets ouverts aussi à la personne d'ici. */
  opened: TeamOpenedView[];
}
export interface TeamPresenceView {
  /** Cet Espace de travail échange avec une équipe. */
  team: boolean;
  shown: boolean;
  present: TeamPresentView[];
  /** Fin des identifiants faits par les ordinateurs de la personne d'ici : un geste ainsi marqué est le sien, où qu'il ait été fait. */
  ownMarks: string[];
}
export interface TeamHandedOver {
  itemId: string;
  by: string | null;
  at: string;
}

export interface TeamLifeResults {
  'team.here': TeamPresenceView;
  'team.presence': TeamPresenceView;
  'team.setPresence': TeamPresenceView;
  'team.handedOver': TeamHandedOver[];
}

export type TeamLifeApi = ModuleApi<typeof teamLifeParams, TeamLifeResults>;
