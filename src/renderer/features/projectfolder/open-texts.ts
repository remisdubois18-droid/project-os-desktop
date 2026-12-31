/**
 * Textes de « Ouvrir le projet d'un dossier » : une idée par phrase, 25 mots au plus. Ni « clé », ni « chiffrement », ni « signature » : dire
 * ce que la personne a en main, ce qu'elle retrouvera et ce qu'elle ne retrouvera pas.
 */
import type { FolderContinuation, FolderOpened, FolderProject, FolderStranger, FolderTaken } from '../../../core/contracts/project-copy';
import { PROJECT_FOLDER_MARKER } from '../../../core/contracts/project-folder';
import { MOTIVE_LENGTH, RELAY_LIMITS } from '../../../core/contracts/project-relay';
import { plural } from '../../../core/domain/text';

type DateText = (iso: string) => string;

export const OPEN_TITLE = 'Ouvrir le projet d’un dossier';
export const CHOOSE_LINES = [
  `Montrez le dossier du projet : celui qui contient ses documents et un fichier « ${PROJECT_FOLDER_MARKER} ».`,
  'Project OS y cherchera la dernière copie du projet : tâches, réunions, décisions.',
  'Vos fichiers restent où ils sont : aucun n’est copié ni déplacé.',
];

export const holderSeen = (h: NonNullable<FolderProject['holder']>, date: DateText): string =>
  h.sameAccount ? `Dernier passage dans ce dossier : votre nom de session, le ${date(h.at)}.` : `Dernier passage dans ce dossier : « ${h.account} », le ${date(h.at)}.`;

/** Où en est ce projet ici, avant toute ouverture. */
export function hereLine(p: FolderProject): string {
  if (p.here === 'trash') return 'Ce projet est dans la corbeille de cet Espace de travail. Restaurez-le d’abord, puis recommencez.';
  if (p.here === 'erased') return 'Ce projet a été supprimé pour de bon de cet Espace de travail : il ne peut pas y revenir. Ouvrez-le depuis un autre Espace de travail.';
  if (p.here === 'present') return 'Ce projet existe déjà dans cet Espace de travail. Vous verrez les différences avant de choisir.';
  return 'Ce projet n’est pas encore dans cet Espace de travail.';
}

/** Espace de travail revenu à un état d'avant un changement de clé : pourquoi une preuve est demandée pour son propre dossier. */
export const KEY_CHANGED = 'La clé de ce dossier a changé depuis l’état où est revenu cet Espace de travail. Repris, il recevra une clé neuve et n’aura plus de mot de passe.';
/** Clé des projets d'avant une restauration : une autre personne a pu la garder, et s'en servir pour changer ce dossier. */
export const OPENS_FROM_BEFORE = 'Ce dossier s’ouvre avec une clé d’avant la restauration. Si une autre personne a pu garder une sauvegarde, renouvelez ensuite la clé des données.';
export const OPENS_ALONE = 'Cet Espace de travail peut l’ouvrir : rien d’autre n’est demandé.';
export const PROOF_LEAD = 'Avoir accès au dossier ne suffit pas pour ouvrir le projet.';
export const PASSWORD_LABEL = 'Mot de passe du projet';
export const PASSWORD_HINT = 'Celui choisi pour ce projet, pas celui de votre Espace de travail.';
export const RECOVERY_HINT = 'Prenez la feuille de secours de l’Espace de travail qui tenait le projet : c’est elle qui l’ouvre.';
export const USE_SHEET = 'J’ai la feuille de secours';
export const USE_PASSWORD = 'J’ai le mot de passe du projet';
export const NO_PROOF = [
  'Ce projet n’a ni mot de passe, ni feuille de secours. Seul l’Espace de travail qui le tient peut l’ouvrir.',
  'Ouvrez cet Espace de travail sur l’autre ordinateur, puis créez sa clé de secours dans « Paramètres », « Protection et mots de passe ».',
  'S’il est perdu, restaurez une de ses sauvegardes. Les documents du dossier se lisent toujours.',
];

/** Projet déjà ici : sans preuve, la carte « Dossier du projet » garde la main. `gesture` : le bouton qu'elle montre alors. */
export const noProofHere = (gesture: string): string => `Sans rien pour l’ouvrir, le projet reste ici. Fermez cette fenêtre, puis cliquez « ${gesture} » dans la carte « Dossier du projet ».`;

export const strangerLines = (s: FolderStranger, date: DateText): string[] => [
  `Une copie de ce projet a été faite le ${date(s.at)} par ${s.name}, sur un ordinateur que cet Espace de travail ne connaît pas.`,
  'Si c’est votre ancien ordinateur, vous pouvez le reconnaître. Sinon, demandez à cette personne le repère de son ordinateur et comparez.',
  'Son repère se lit chez elle dans « Partage de projets ».',
];
export const RECOGNIZE = 'C’est bien cette personne';

/** Ce qui ne revient jamais, dit avant la reprise. */
export const NEVER_BACK = [
  'le son des réunions et les transcriptions',
  'les notes privées',
  'les temps passés, les affectations et les taux',
  'les anciennes versions des documents que l’autre ordinateur n’a pas encore copiées dans ce dossier',
  'les fiches de personnes et leurs jours de travail',
  'les modèles, les connexions à d’autres outils et les extensions : ils se règlent sur chaque ordinateur',
];
/** Attaché à ce que la copie n'a pas : rien n'en est effacé. */
export const STAYS_HERE = 'Resteront sur cet ordinateur, hors du projet :';
export const neverBackLead = (known: boolean): string => (known ? 'Cette copie n’apporte pas :' : 'Ne reviendront pas, parce que ce dossier ne les contient pas :');

export const continuationTitle = (c: FolderContinuation, date: DateText): string => (c.setAside ? `Copie mise de côté, du ${date(c.at)}, par ${c.by}` : `Copie du ${date(c.at)}, par ${c.by}`);
export const HERE_TITLE = 'Ce qui est sur cet ordinateur';
export const hereTitle = (at: string | null, date: DateText): string => (at === null ? HERE_TITLE : `${HERE_TITLE}, dernier changement le ${date(at)}`);
export const TAKE_HERE = 'Continuer avec ce qui est sur cet ordinateur';
export const TAKE_COPY = 'Continuer avec cette copie';

export const SPLIT_LINES = [
  'Ce projet a continué des deux côtés. Project OS ne mélange pas deux suites : choisissez celle qui continue.',
  'L’autre n’est pas perdue : une copie en reste dans le dossier, et vous pourrez la reprendre par ce même geste.',
];

/** Phrase de tête, selon ce que le dossier contient par rapport à ici. */
export function openedLines(o: FolderOpened): string[] {
  if (o.settled) return [`Ce dossier est déjà celui du projet${o.otherKey > 0 ? '. Tout ce qui s’y ouvre est déjà ici.' : ', et il ne contient rien de plus : tout est à jour.'}`];
  const usable = o.continuations.filter((c) => c.problems.length === 0);
  if (o.continuations.some((c) => c.relation === 'split')) return SPLIT_LINES;
  const next = usable.filter((c) => c.relation === 'next');
  if (next.some((c) => c.warnings.length + c.staysHere.length > 0)) return ['Le dossier contient la suite de votre projet. Lisez ce qu’elle change ici avant de la reprendre.'];
  if (next.length > 0) return ['Le dossier contient la suite de votre projet. Elle part de tout ce que vous avez ici.'];
  if (usable.length > 1) return ['Ce dossier contient plusieurs suites différentes du projet. Choisissez celle qui continue : les autres restent dans le dossier.'];
  if (usable.length === 1) return ['Le projet sera créé dans cet Espace de travail, à partir de cette copie.'];
  if (o.hereAt !== null && o.continuations.length > 0) return ['Le dossier contient une copie qui ne peut pas être reprise. En voici la raison.'];
  if (o.strangers.length > 0) return [];
  if (o.hereAt !== null) return [`${o.otherKey > 0 ? 'Tout ce qui s’ouvre dans ce dossier est déjà ici.' : 'Ce dossier ne contient rien de plus que ce que vous avez ici.'} Le projet continuera tel quel, dans ce dossier.`];
  return ['Aucune copie du projet ne peut être reprise dans ce dossier. Ses documents se lisent toujours.'];
}
/** Ce qui peut continuer. Une seule réponse et aucun inconnu : elle est déjà choisie. Sinon la personne coche, même une copie seule. */
export function sidesOf(o: FolderOpened): { sides: number; toChoose: boolean; choosesHere: boolean } {
  const next = o.continuations.some((c) => c.relation === 'next' && c.problems.length === 0);
  const offerHere = o.hereAt !== null && !next && !o.settled;
  const sides = o.continuations.length + (offerHere ? 1 : 0);
  const toChoose = sides > 1 || o.strangers.length > 0;
  return { sides, toChoose, choosesHere: offerHere && toChoose };
}
export const unreadableLine = (n: number): string => `${plural(n, 'copie est abîmée, ou vient', 'copies sont abîmées, ou viennent')} d’une personne que vous ne reconnaissez plus : laissée${n > 1 ? 's' : ''} de côté.`;
/** Celles d'ici peuvent être plus anciennes : le dire avant que la personne choisisse. */
export const newerLine = (n: number): string => `${plural(n, 'copie de ce dossier vient', 'copies de ce dossier viennent')} d’une version plus récente de Project OS. Mettez Project OS à jour avant de reprendre le projet : sinon, des changements récents manqueront.`;
/** Un ancien fichier de clé a pu être remis à la place du bon : la reprise le garderait. `settled` : le projet est déjà tenu ici. */
export const otherKeyLines = (n: number, settled: boolean): string[] => [
  `${plural(n, 'copie de ce dossier ne s’ouvre', 'copies de ce dossier ne s’ouvrent')} pas : ${n > 1 ? 'elles ont été faites' : 'elle a été faite'} avec une autre clé.`,
  ...(settled
    ? ['Personne ne peut dire d’ici ce qu’elles contiennent. Au besoin, demandez à la personne qui tenait le projet avant vous.']
    : ['L’ancienne clé du projet a pu être remise dans ce dossier, et des changements récents peuvent manquer. Demandez à la personne qui tenait le projet.', 'Si vous le reprenez, changez ensuite sa clé avec « Partager ce projet… ».']),
];
export const MORE = 'Ce dossier contient beaucoup de copies. Elles n’ont pas toutes été regardées : il peut y en avoir de plus récentes.';

export const MOTIVE_LEAD = 'Ce dossier sert à un autre Espace de travail. Si vous le reprenez, l’autre cessera d’y déposer ses copies et en sera prévenu. Il ne perdra rien.';
/** La fiche du dossier est déjà passée à cet Espace de travail, et la suite a été coupée. */
export const BEGUN_LEAD = 'Une reprise de ce dossier a commencé ici et n’est pas allée au bout. Dites de nouveau pourquoi : la première réponse n’a pas été gardée.';
export const MOTIVE_LABEL = 'Pourquoi reprenez-vous ce projet ?';
export const MOTIVE_HINT = `De ${MOTIVE_LENGTH}. Votre réponse est écrite dans le Journal du projet.`;
/** Le bouton attend la longueur que la reprise accepte (`judgeMotive`), comptée comme elle. */
export const motiveLongEnough = (motive: string): boolean => [...motive.trim()].length >= RELAY_LIMITS.motiveMin;
export const TAKE = 'Reprendre ce projet';
export const TAKING = 'Reprise en cours… Ne débranchez pas le dossier.';

/** Ce qui vient de se passer. */
export function takenLines(t: FolderTaken): string[] {
  const lines = [
    t.mode === 'created'
      ? `« ${t.projectName} » est dans votre Espace de travail, et rangé dans ce dossier.`
      : t.mode === 'updated'
        ? `« ${t.projectName} » est à jour, et rangé dans ce dossier.`
        : `« ${t.projectName} » continue tel qu’il était ici, et il est rangé dans ce dossier.`,
  ];
  if (t.keptApart) lines.push('Une copie de ce que vous aviez ici est gardée dans le dossier. Pour la revoir, ouvrez de nouveau le projet de ce dossier.');
  if (t.versionsLeft > 0) lines.push(`${plural(t.versionsLeft, 'ancienne version de document est restée', 'anciennes versions de documents sont restées')} sur l’autre ordinateur.`);
  if (t.versionsComing > 0) lines.push(`${plural(t.versionsComing, 'ancienne version de document sera reprise', 'anciennes versions de documents seront reprises')} du dossier dans les minutes qui viennent.`);
  if (t.versionsUnseen > 0) lines.push(`${plural(t.versionsUnseen, 'ancienne version de document n’a pas pu être cherchée', 'anciennes versions de documents n’ont pas pu être cherchées')} dans le dossier. Project OS essaiera de nouveau.`);
  if (t.missing.length > 0) lines.push(`${plural(t.missing.length, 'fichier est introuvable', 'fichiers sont introuvables')} dans le dossier. La Fiche projet vous aide à les retrouver.`);
  if (t.unsettled !== null) lines.push(t.unsettled);
  return lines;
}
export const OPEN_PROJECT = 'Ouvrir le projet';

/** Accueil : le geste demande d'abord un Espace de travail. */
export const FROM_WELCOME_CREATE = 'Créez d’abord votre Espace de travail : il gardera vos projets sur cet ordinateur. Le dossier du projet vous sera demandé juste après.';
export const FROM_WELCOME_OPEN = 'Ouvrez d’abord votre Espace de travail, ou créez-en un. Le dossier du projet vous sera demandé juste après.';
