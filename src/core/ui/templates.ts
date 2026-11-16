/**
 * Modèles fournis « Personne seule », « Essentiel » et « Complet » (chantier U, lot U3 ; ADR-U1 v3 §6.1 ; A1, D-59) : dans le code, ils évoluent avec
 * l'application ; une disposition personnelle n'en garde que `base`. Libellés des rubriques inchangés : le menu ne
 * renomme rien, il range. Une rubrique absente d'un modèle reste dans « Toutes les rubriques » (rien n'est retiré de
 * l'application).
 */
import type { HomeLayout, MenuLayout, ProvidedTemplate } from './layout';

/** Entrées propres au cadre de l'espace (clés réservées, ADR-U1 §8 ; REP-20261005-1230-U, U-2). */
export const SHELL_KEYS = {
  myWork: 'shell:my-work',
  projects: 'shell:projects',
  meetings: 'shell:meetings',
  all: 'shell:all',
  help: 'shell:help',
} as const;

/** Entrées toujours en bas du menu, hors de toute personnalisation (jamais masquées, ADR-U1 §9). */
export const FIXED_BOTTOM = [SHELL_KEYS.all, SHELL_KEYS.help] as const;

/** Groupe où va toute rubrique inconnue des modèles (module nouveau, extension). */
export const OTHER_GROUP = { key: 'autres', label: 'Autres rubriques' } as const;

/**
 * Groupe replié du menu : une **convention de clé**, pas un champ du schéma (aucune migration). L'écran rend replié
 * tout groupe de cette clé ; un poste qui ne la connaît pas le lit comme un groupe ordinaire (déplié).
 */
export const PLUS_GROUP = { key: 'plus', label: 'Plus' } as const;

interface GroupDef {
  key: string;
  label: string;
  entries: string[];
}

const COMPLET: GroupDef[] = [
  { key: 'principal', label: 'Travail', entries: [SHELL_KEYS.myWork, SHELL_KEYS.projects, 'portfolio'] },
  { key: 'reunions', label: 'Réunions', entries: [SHELL_KEYS.meetings, 'recordings'] },
  { key: 'documents', label: 'Documents', entries: ['documents', 'documents-formats'] },
  { key: 'equipe', label: 'Équipe', entries: ['team-setup', 'access', 'workdays', 'sync', 'hosting'] },
  { key: 'reglages', label: 'Réglages', entries: ['studio', 'packs', 'extensions', 'connectors', 'providers', 'imports', 'backup', 'journal'] },
];

const ESSENTIEL: GroupDef[] = [
  { key: 'principal', label: 'Travail', entries: [SHELL_KEYS.myWork, SHELL_KEYS.projects] },
  { key: 'reunions', label: 'Réunions', entries: [SHELL_KEYS.meetings] },
  { key: 'documents', label: 'Documents', entries: ['documents'] },
];

const PERSONNE_SEULE: GroupDef[] = [
  { key: 'principal', label: 'Travail', entries: [SHELL_KEYS.myWork, SHELL_KEYS.projects] },
  { key: 'reunions', label: 'Réunions', entries: [SHELL_KEYS.meetings, 'recordings'] },
  { key: 'documents', label: 'Documents', entries: ['documents'] },
  { key: 'reglages', label: 'Réglages', entries: ['studio', 'backup'] },
  {
    ...PLUS_GROUP,
    entries: [
      'portfolio',
      'documents-formats',
      'documents-folder',
      'disques-montes',
      'sharing',
      'workdays',
      'team-setup',
      'access',
      'sync',
      'hosting',
      'packs',
      'extensions',
      'connectors',
      'providers',
      'imports',
      'journal',
      'vault',
    ],
  },
];

/** Groupe « Équipe » du modèle Essentiel : seulement en espace d'équipe. */
const ESSENTIEL_TEAM: GroupDef = { key: 'equipe', label: 'Équipe', entries: ['access'] };

/** Disposition du menu d'un modèle fourni. */
export function providedMenu(template: ProvidedTemplate, opts: { team: boolean }): MenuLayout {
  const groups =
    template === 'complet'
      ? COMPLET
      : template === 'personne-seule'
        ? opts.team
          ? // En équipe, « Membres et rôles » quitte « Plus » pour le groupe « Équipe » (une clé n'est jamais deux fois).
            [...PERSONNE_SEULE.slice(0, -1), ESSENTIEL_TEAM, ...PERSONNE_SEULE.slice(-1).map((g) => ({ ...g, entries: g.entries.filter((k) => k !== 'access') }))]
          : PERSONNE_SEULE
        : opts.team
          ? [...ESSENTIEL, ESSENTIEL_TEAM]
          : ESSENTIEL;
  // Rubriques connues que le modèle ne range pas : retirées du menu, toujours dans « Toutes les rubriques ». Une rubrique
  // inconnue des modèles (module nouveau, extension) va dans « Autres rubriques », jamais retirée sans action.
  const placed = new Set(groups.flatMap((g) => g.entries));
  const hidden = COMPLET.flatMap((g) => g.entries).filter((k) => !placed.has(k));
  return {
    format: 'project-os/ui-menu',
    version: 1,
    base: template,
    groups: groups.map((g) => ({ ...g, entries: [...g.entries] })),
    hidden,
    shownDespiteDenied: [],
    known: [],
    landing: SHELL_KEYS.myWork,
  };
}

/** Encarts de « Mon travail », dans l'ordre (ADR-U1 §3.4 ; R-50 Q2 : retards, réunions de la semaine, décisions, propositions). */
export const MY_WORK_ENCARTS = ['overdue', 'meetings-week', 'decisions', 'proposals'] as const;

/** Disposition de « Mon travail » d'un modèle fourni (mêmes encarts dans les trois modèles). */
export function providedHome(template: ProvidedTemplate): HomeLayout {
  return { format: 'project-os/ui-home', version: 1, base: template, encarts: MY_WORK_ENCARTS.map((key) => ({ key })) };
}
