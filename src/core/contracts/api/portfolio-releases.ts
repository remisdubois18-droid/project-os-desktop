/**
 * CONTRAT DE MODULE « portfolio », partie « mises en production » (D-1062 à D-1064). Les mises en production sont des éléments ordinaires des
 * projets : rien n'y est recopié. Le portefeuille garde seulement les périodes où l'on ne met rien en production, et les types qui comptent
 * ici. Une rencontre se signale ; elle n'interdit jamais un geste.
 */
import { z } from 'zod';
import type { Id, Timestamp } from '../entities';
import { idSchema, noParams, type ModuleApi } from './common';

export interface PortfolioFreeze {
  id: Id;
  title: string;
  reason: string;
  startsOn: string;
  endsOn: string;
  /** Projets concernés ; `null` : tous. */
  projectIds: Id[] | null;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

export interface ReleaseClash {
  itemId: Id;
  /** Les deux déroulés sont connus à l'heure près ; faux : le même jour, sans heure pour trancher. */
  hours: boolean;
}

export interface PortfolioRelease {
  itemId: Id;
  ref: string;
  title: string;
  typeLabel: string;
  projectId: Id;
  projectCode: string | null;
  projectName: string;
  start: string;
  end: string;
  /** Heures du déroulé préparé pour ces jours-là ; `null` sans déroulé. */
  from: Timestamp | null;
  to: Timestamp | null;
  /** Périodes interdites touchées. */
  freezeIds: Id[];
  /** Mises en production d'autres projets au même moment : les premières (`CLASHES_SHOWN`), et combien d'autres. */
  clashes: ReleaseClash[];
  moreClashes: number;
}

export interface ReleaseType {
  key: string;
  label: string;
  counted: boolean;
}

export interface PortfolioReleases {
  /** À venir ou en cours, de la plus proche à la plus lointaine. */
  releases: PortfolioRelease[];
  /** Mises en production ouvertes sans date : elles ne peuvent pas être comparées. */
  undated: number;
  freezes: PortfolioFreeze[];
  /** Types datés des projets actifs : ceux qui comptent, et ceux qu'on peut ajouter. */
  types: ReleaseType[];
}

/** Ce que la fiche d'une mise en production doit dire ; vide : rien à signaler. */
export interface ReleaseAlerts {
  freezes: Pick<PortfolioFreeze, 'id' | 'title' | 'startsOn' | 'endsOn' | 'reason'>[];
  clashes: (Pick<PortfolioRelease, 'itemId' | 'ref' | 'title' | 'projectId' | 'projectCode' | 'projectName'> & { hours: boolean })[];
  moreClashes: number;
}

export const FREEZES_MAX = 200;
/** Un type très courant peut être compté : les rencontres se comptent toutes, mais ne se citent pas toutes. */
export const CLASHES_SHOWN = 5;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const line = (label: string, max: number) => z.string().trim().max(max, `${label} : ${max} signes au plus.`).regex(/^[^\r\n]*$/, `${label} : sur une seule ligne.`);

export const portfolioReleaseParams = {
  'portfolio.releases': z.strictObject({ today: isoDate }),
  'portfolio.releaseAlerts': z.strictObject({ projectId: idSchema, itemId: idSchema, today: isoDate }),
  'portfolio.freezes': noParams,
  /** Crée (sans `id`) ou modifie une période ; `rev` : version lue, obligatoire pour modifier. */
  'portfolio.saveFreeze': z
    .strictObject({
      id: idSchema.optional(),
      rev: z.number().int().min(1).optional(),
      title: line('Nom', 200).pipe(z.string().min(1, 'Donnez un nom à la période.')),
      reason: line('Raison', 300),
      startsOn: isoDate,
      endsOn: isoDate,
      projectIds: z.array(idSchema).min(1, 'Choisissez au moins un projet, ou tous les projets.').max(200, 'Au plus 200 projets.').refine((ids) => new Set(ids).size === ids.length, 'Un projet est cité deux fois.').nullable(),
    })
    .refine((f) => f.startsOn <= f.endsOn, { message: 'La fin vient avant le début.', path: ['endsOn'] }),
  'portfolio.removeFreeze': z.strictObject({ id: idSchema, rev: z.number().int().min(1) }),
  /** Types comptés comme des mises en production ; un type absent garde son réglage. */
  'portfolio.setReleaseTypes': z.strictObject({ types: z.array(z.strictObject({ key: z.string().min(1).max(100), counted: z.boolean() })).min(1).max(200) }),
} as const;

export interface PortfolioReleaseResults {
  'portfolio.releases': PortfolioReleases;
  'portfolio.releaseAlerts': ReleaseAlerts;
  'portfolio.freezes': PortfolioFreeze[];
  'portfolio.saveFreeze': PortfolioFreeze;
  'portfolio.removeFreeze': null;
  'portfolio.setReleaseTypes': null;
}
export type PortfolioReleaseApi = ModuleApi<typeof portfolioReleaseParams, PortfolioReleaseResults>;
