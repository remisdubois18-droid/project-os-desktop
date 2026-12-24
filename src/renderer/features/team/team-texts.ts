/** Textes et petites règles des écrans de l'équipe (D-536) : fonctions pures, essayées à part. */
import type { TeamActiveView, TeamCarried, TeamExchangeView, TeamFilesLeft, TeamMemberView, TeamOverview, TeamPlaceCheck, TeamProblemKind, TeamProjectRules, TeamSharedProjectView } from '../../../core/contracts/api/team';
import type { TeamAccess } from '../../../core/contracts/team';
import { TEAM_RUBRICS, TEAM_RUBRIC_LABELS, type TeamProfileCells, type TeamRight, type TeamRubric } from '../../../core/team/profiles';
import type { ConfirmRequest } from '../../components/confirm-dialog';
import { formatSize } from '../../../core/domain/text';
import { ofPerson, plural } from '../../components/text';
import { formatDateTime } from '../../components/dates';
import type { PresentPerson } from './presence-store';

export const TEAM_SECTION_KEY = 'team';
export const TEAM_SECTION_LABEL = 'Équipe';
export const ADMIN_CAN = 'Un administrateur peut inviter, retirer une personne et changer les profils.';
/** À dire à chaque retrait : les droits n'effacent pas ce qui est déjà arrivé. */
export const KEEPS_RECEIVED = 'Ce qui a déjà été reçu reste sur ses ordinateurs.';

const backText = (projects: readonly string[]): string => {
  const names = projects.map((name) => `« ${name} »`).join(', ');
  return projects.length === 1 ? `Le projet ${names} retrouve` : `Les projets ${names} retrouvent`;
};
/** Avant de rendre le travail d'un ordinateur retiré trop tôt. */
export const restoreText = (person: string, projects: readonly string[]): string =>
  `${backText(projects)} ce qui y a été fait sur cet ordinateur avant son retrait. L’ordinateur, lui, reste hors de l’équipe. Demandez d’abord de vive voix à ${person} : si l’ordinateur a été volé, ce travail peut venir du voleur.`;
/** La question d'un poste qui ne sait pas ce qui a été écrit après le retrait, et ce qu'entraîne chaque réponse. */
export const lateRestoreText = (person: string, projects: readonly string[]) => ({
  intro: `Votre ordinateur a appris ce retrait en retard : il ne distingue pas ce qui a été fait avant et après. Demandez de vive voix à ${person} avant de répondre.`,
  lost: { label: 'Oui, ou je ne sais pas', effect: 'Rien ne change. Un autre administrateur, à jour au moment du retrait, peut rendre le travail sans risque.' },
  safe: { label: 'Non, ni perdu ni volé', effect: `${backText(projects)} tout ce qui a déjà été reçu ici de cet ordinateur. Lui reste hors de l’équipe.` },
});

const MINUTE = 60_000;

/** « à l'instant », « il y a 5 minutes », « il y a 3 heures », puis la date. */
export function agoText(iso: string, now: number = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(iso)) / MINUTE);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${plural(minutes, 'minute', 'minutes')}`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `il y a ${plural(hours, 'heure', 'heures')}` : `le ${formatDateTime(iso)}`;
}

/** Une seule réponse à « Est-ce que tout est à jour ? ». */
export interface ExchangeSummary {
  tone: 'ok' | 'busy' | 'problem';
  title: string;
  detail: string;
}

const PROBLEM_TITLES: Readonly<Record<TeamProblemKind, string>> = {
  unreachable: 'Dossier de l’équipe injoignable',
  readOnly: 'Dossier de l’équipe en lecture seule',
  full: 'Dossier de l’équipe plein',
  otherTeam: 'Ce dossier est celui d’une autre équipe',
  needsUpdate: 'Project OS est à mettre à jour',
  clock: 'Heure d’un ordinateur à régler',
  damaged: 'Envois de l’équipe à vérifier',
  other: 'Échange à vérifier',
};
/** Les mêmes pannes, quand l'équipe échange par un petit serveur (D-541). */
const SERVER_PROBLEM_TITLES: Readonly<Partial<Record<TeamProblemKind, string>>> = {
  unreachable: 'Serveur de l’équipe injoignable',
  readOnly: 'Le serveur de l’équipe refuse les envois de cet ordinateur',
  full: 'Serveur de l’équipe plein',
  otherTeam: 'Ce serveur est celui d’une autre équipe',
};
export const problemTitle = (kind: TeamProblemKind, place: TeamExchangeView['place']): string => (place?.kind === 'server' ? SERVER_PROBLEM_TITLES[kind] : undefined) ?? PROBLEM_TITLES[kind];

const records = (n: number): string => plural(n, 'modification', 'modifications');

/** Fichiers qui restent, au dernier passage. Un gros fichier voyage en plusieurs fois : c'est ordinaire, et l'écran le dit. */
function filesLine({ toSend, toReceive, expected }: TeamFilesLeft): { title: string; detail: string } {
  const files = (n: number) => plural(n, 'fichier', 'fichiers');
  const awaited = `${files(expected)} ${expected > 1 ? 'attendus' : 'attendu'} d’un autre ordinateur`;
  if (toSend + toReceive === 0) {
    const detail =
      expected > 1
        ? 'Aucun ordinateur de l’équipe ne les a encore envoyés en entier. S’ils tardent, demandez aux personnes qui les ont ajoutés d’ouvrir Project OS, ou de les ajouter de nouveau.'
        : 'Aucun ordinateur de l’équipe ne l’a encore envoyé en entier. S’il tarde, demandez à la personne qui l’a ajouté d’ouvrir Project OS, ou de l’ajouter de nouveau.';
    return { title: awaited, detail };
  }
  const moving = [...(toSend > 0 ? [`${files(toSend)} à envoyer`] : []), ...(toReceive > 0 ? [`${toSend > 0 ? toReceive : files(toReceive)} à recevoir`] : [])].join(', ');
  return { title: moving, detail: `Un gros fichier voyage en plusieurs fois, sans rien à faire.${expected > 0 ? ` Aussi ${awaited}.` : ''}` };
}

export function exchangeSummary(e: TeamExchangeView, now: number = Date.now()): ExchangeSummary {
  const last = e.lastOkAt === null ? (e.problem ? 'Aucun échange réussi pour le moment.' : 'Premier échange en cours.') : `Dernier échange ${agoText(e.lastOkAt, now)}.`;
  if (e.problem) {
    const kept = e.toSend > 0 ? ` ${records(e.toSend)} à envoyer, ${e.toSend > 1 ? 'gardées' : 'gardée'} ici en attendant.` : '';
    return { tone: 'problem', title: problemTitle(e.problem.kind, e.place), detail: `${e.problem.message}${kept} ${last}` };
  }
  if (e.running && e.incoming)
    return {
      tone: 'busy',
      title: 'Réception en cours…',
      detail: `${e.incoming.done.toLocaleString('fr-FR')} modifications reçues, ${(e.incoming.total - e.incoming.done).toLocaleString('fr-FR')} encore à recevoir. Vous pouvez travailler, ou fermer Project OS : la suite reprendra là où elle en est.`,
    };
  const files = e.files ? filesLine(e.files) : null;
  const also = files ? `${files.title}. ` : '';
  if (e.running) return { tone: 'busy', title: 'Échange en cours…', detail: `${also}${last}` };
  if (e.toSend > 0) return { tone: 'busy', title: `${records(e.toSend)} à envoyer`, detail: `${also}${last}` };
  if (e.waiting > 0) return { tone: 'busy', title: `${records(e.waiting)} en attente`, detail: `Il manque l’envoi d’un autre ordinateur. ${also}${last}` };
  if (e.lastOkAt === null) return { tone: 'busy', title: 'Premier échange à venir', detail: 'Il part tout seul.' };
  if (files) return { tone: 'busy', title: files.title, detail: `${files.detail} ${last}` };
  return { tone: 'ok', title: 'Tout est à jour', detail: last };
}

/** Au-delà, la page conseille de vérifier la place qui reste sur le serveur. */
const BIG_PLACE_BYTES = 1024 ** 3;
export const isBigPlace = (e: TeamExchangeView): boolean => (e.placeBytes ?? 0) > BIG_PLACE_BYTES;
export function placeSizeText(e: TeamExchangeView): string | null {
  if (e.placeBytes === undefined) return null;
  const size = `Taille du dossier : ${formatSize(e.placeBytes)}.`;
  return isBigPlace(e) ? `${size} Rien n’est bloqué, mais vérifiez qu’il reste assez de place sur ce serveur. Le dossier garde tous les échanges de l’équipe et grandit avec eux.` : size;
}

const DAY = 24 * 60 * MINUTE;
/** Hors du bureau, une place injoignable est ordinaire : le bandeau n'en parle qu'après un jour. Le reste demande un geste. */
export const problemToAnnounce = (e: TeamExchangeView, now: number = Date.now()): boolean =>
  e.problem !== null && (e.problem.kind !== 'unreachable' || now - Date.parse(e.problem.since) >= DAY);

/** Un membre ne connaît des autres que les projets qui lui sont ouverts aussi. */
export function projectsText(team: Pick<TeamActiveView, 'admin'>, { me, projectCount: n }: Pick<TeamMemberView, 'me' | 'projectCount'>): string {
  if (team.admin || me) return n === 0 ? 'Aucun projet partagé' : plural(n, 'projet partagé', 'projets partagés');
  return n === 0 ? 'Aucun projet en commun avec vous' : `${plural(n, 'projet', 'projets')} en commun avec vous`;
}
/** Dernier signe d'une personne : celui de son ordinateur le plus récent. */
export function lastSeenOf(m: TeamMemberView): string | null {
  return m.devices.reduce<string | null>((last, d) => (d.lastSeenAt !== null && (last === null || d.lastSeenAt > last) ? d.lastSeenAt : last), null);
}

/** Vous d'abord, puis par nom. */
/** Plus aucun ordinateur dans l'équipe, sans conflit à trancher : la personne est partie. */
export const hasLeft = (team: TeamActiveView, m: TeamMemberView): boolean => m.devices.length === 0 && !team.conflicts.some((c) => c.memberId === m.id);

export const sortMembers = (members: readonly TeamMemberView[]): TeamMemberView[] =>
  [...members].sort((a, b) => Number(b.me) - Number(a.me) || a.name.localeCompare(b.name, 'fr'));

/** Ce que lit la personne dont l'ordinateur reste à relier. Les phrases suivantes disent qui peut donner un code. */
export function relinkText(team: Pick<TeamActiveView, 'relink' | 'members'>): { title: string; lines: string[] } {
  const others = team.members.some((m) => !m.me && m.admin && m.devices.length > 0);
  return {
    title: team.relink === 'damaged' ? 'Cet ordinateur n’est plus relié à l’équipe' : 'Cet ordinateur n’est pas relié à l’équipe',
    lines: [
      'Plus rien ne s’échange avec l’équipe. Vous pouvez continuer à travailler : vos modifications partiront une fois l’ordinateur relié.',
      others
        ? 'Demandez un code à un administrateur. Il ouvre les gestes de votre ligne et choisit « Ajouter un ordinateur… ». Un autre de vos ordinateurs peut aussi donner ce code.'
        : 'Un autre de vos ordinateurs peut donner un code : ouvrez-y les gestes de votre ligne et choisissez « Ajouter un ordinateur… ». Si vous n’en avez plus aucun, servez-vous de votre feuille de secours. Sans elle, gardez cette copie hors de l’équipe.',
    ],
  };
}

/** Ordinateur sorti par un autre ordinateur de la même personne : ce qu'un administrateur rend en le retirant à son tour. */
export const cutQuestion = (person: string, device: string): ConfirmRequest => ({
  title: `Retirer « ${device} » pour de bon ?`,
  message: `Il ne reviendra plus. Ce qu’il avait envoyé avant sa sortie est rendu à l’équipe, même ce que l’autre ordinateur ${ofPerson(person)} avait écarté. S’il a été volé, voyez d’abord avec cette personne.`,
  confirmLabel: 'Retirer pour de bon',
  cancelLabel: 'Annuler',
});

const REVIEW_GOES = ' Ce qui attend dans « À vérifier » disparaît aussi.';
/** Fermer une équipe où il n'y a plus que cet ordinateur : ce qui reste, ce qui ne servira plus, et ce que devient l'endroit des échanges. `toCheck` : saisies à vérifier. */
export function closeQuestion(team: Pick<TeamActiveView, 'name' | 'invitations' | 'requests'>, place: TeamExchangeView['place'], toCheck: number): ConfirmRequest {
  const kept = { folder: ' Le dossier de l’équipe garde les anciens envois : vous pourrez le supprimer.', server: ' Le serveur de l’équipe garde les anciens envois.' };
  return {
    title: `Fermer l’équipe « ${team.name} » ?`,
    message: `Vos projets restent ici, et vous pouvez toujours les modifier. Ils ne sont plus partagés.${team.invitations.length + team.requests.length > 0 ? ' Les codes déjà donnés ne serviront plus.' : ''}${toCheck > 0 ? REVIEW_GOES : ''}${place ? kept[place.kind] : ''}`,
    confirmLabel: 'Fermer l’équipe',
    cancelLabel: 'Garder l’équipe',
  };
}
/** Ordinateur à relier : sortir sa copie de l'équipe, au lieu de la relier. */
export const keepOutQuestion = (toCheck: number): ConfirmRequest => ({
  title: 'Garder cette copie hors de l’équipe ?',
  message: `Les projets partagés de cet ordinateur deviennent vos propres copies. Elles ne se mettront plus à jour avec l’équipe, même si vous y revenez plus tard.${toCheck > 0 ? REVIEW_GOES : ''} Pour retrouver les échanges, annulez, puis demandez un code.`,
  confirmLabel: 'Garder hors de l’équipe',
  cancelLabel: 'Annuler',
});

const listed = (rubrics: readonly TeamRubric[]): string => rubrics.map((r) => TEAM_RUBRIC_LABELS[r]).join(', ');

/** Ce que des droits permettent, le plus fort d'abord ; une ligne par droit. */
export function rightsLines(right: (rubric: TeamRubric) => TeamRight): string[] {
  const of = (r: TeamRight) => TEAM_RUBRICS.filter((rubric) => right(rubric) === r);
  const [remove, edit, read] = [of('delete'), of('edit'), of('read')];
  if (remove.length === TEAM_RUBRICS.length) return ['Modifier et supprimer partout'];
  if (edit.length === TEAM_RUBRICS.length) return ['Modifier partout, sans supprimer'];
  if (read.length === TEAM_RUBRICS.length) return ['Lire, sans rien modifier'];
  return [
    ...(remove.length ? [`Modifier et supprimer : ${listed(remove)}`] : []),
    ...(edit.length ? [`Modifier : ${listed(edit)}`] : []),
    ...(read.length ? [remove.length + edit.length > 0 ? 'Lire le reste' : 'Lire'] : []),
  ];
}
export const profileLines = (cells: TeamProfileCells): string[] => rightsLines((r) => cells[r] ?? 'read');

/** Valeur d'une liste de choix pour un accès, et retour. */
export const accessKey = (a: TeamAccess): string => (a.kind === 'profile' ? `profile:${a.profileId}` : a.kind);
export function accessOf(key: string): TeamAccess {
  if (key === 'owner') return { kind: 'owner' };
  return key.startsWith('profile:') ? { kind: 'profile', profileId: key.slice('profile:'.length) } : { kind: 'none' };
}

export function accessChoices(team: Pick<TeamActiveView, 'profiles'>): { value: string; label: string }[] {
  return [
    { value: 'none', label: 'Aucun accès' },
    ...team.profiles.map((p) => ({ value: `profile:${p.id}`, label: p.name })),
    { value: 'owner', label: 'Responsable (peut tout changer)' },
  ];
}

/** « Responsable : Ana · pas encore reçu sur cet ordinateur ». */
export const ownersText = (p: Pick<TeamSharedProjectView, 'ownerNames' | 'here'>): string =>
  `${p.ownerNames.length > 1 ? 'Responsables' : 'Responsable'} : ${p.ownerNames.join(', ') || 'aucun'}${p.here ? '' : ' · pas encore reçu sur cet ordinateur'}`;

export const NO_ACCESS: TeamAccess = { kind: 'none' };
export const accessIn = (project: Pick<TeamProjectRules, 'access'>, memberId: string): TeamAccess => project.access.find((a) => a.memberId === memberId)?.access ?? NO_ACCESS;
/** Sa propre ligne ne se change que par un administrateur ; celle d'un responsable, par qui peut en nommer. */
export const canChangeAccess = (project: TeamProjectRules, team: Pick<TeamActiveView, 'admin'>, m: Pick<TeamMemberView, 'id' | 'me'>): boolean =>
  project.canManage && (m.me ? team.admin : project.canNameOwners || accessIn(project, m.id).kind !== 'owner');

const OWNER_CAN = 'Un responsable peut tout changer dans le projet, et l’ouvrir à d’autres personnes de l’équipe.';

/**
 * Question posée avant un accès qui ne se reprend pas (ce qui est reçu reste reçu), qui donne la main sur le projet, ou qui le retire.
 * `null` : le changement part tout de suite.
 */
export function accessQuestion(member: Pick<TeamMemberView, 'name' | 'me'>, before: TeamAccess, after: TeamAccess): ConfirmRequest | null {
  if (after.kind === 'none') {
    return member.me
      ? { title: 'Retirer votre propre accès ?', message: 'Vous ne recevrez plus rien de ce projet. Ce que vous avez déjà reçu reste ici.', confirmLabel: 'Retirer mon accès', cancelLabel: 'Annuler' }
      : { title: `Retirer l’accès ${ofPerson(member.name)} ?`, message: `Plus rien de ce projet ne lui sera envoyé. ${KEEPS_RECEIVED}`, confirmLabel: 'Retirer l’accès', cancelLabel: 'Annuler' };
  }
  if (after.kind === 'owner') {
    return {
      title: member.me ? 'Devenir responsable du projet ?' : `Nommer ${member.name} responsable ?`,
      message: OWNER_CAN,
      confirmLabel: member.me ? 'Devenir responsable' : 'Nommer responsable',
      cancelLabel: 'Annuler',
      danger: false,
    };
  }
  if (before.kind === 'owner') {
    return member.me
      ? { title: 'Ne plus être responsable ?', message: 'Vous n’aurez plus tous les droits sur ce projet.', confirmLabel: 'Ne plus être responsable', cancelLabel: 'Annuler' }
      : { title: `${member.name} ne sera plus responsable ?`, message: 'Cette personne n’aura plus tous les droits sur ce projet.', confirmLabel: 'Retirer ce rôle', cancelLabel: 'Annuler' };
  }
  if (before.kind === 'none' && !member.me) {
    return {
      title: `Ouvrir ce projet à ${member.name} ?`,
      message: 'Cette personne recevra tout le projet. Elle gardera ce qu’elle a reçu, même si vous retirez son accès ensuite.',
      confirmLabel: 'Ouvrir le projet',
      cancelLabel: 'Annuler',
      danger: false,
    };
  }
  return null;
}

export interface AccessChange {
  /** Nom du projet. */
  name: string;
  before: TeamAccess;
  after: TeamAccess;
}
const someNames = (changes: readonly AccessChange[]): string => {
  const names = changes.map((c) => `« ${c.name} »`);
  return names.length > 4 ? `${names.slice(0, 3).join(', ')} et ${names.length - 3} autres` : names.join(', ');
};
/** Une seule question pour tous les accès d'une personne. `null` : seulement d'autres profils, ils s'enregistrent tout de suite. */
export function accessChangesQuestion(person: string, changes: readonly AccessChange[]): ConfirmRequest | null {
  const named = changes.filter((c) => c.after.kind === 'owner');
  const closed = changes.filter((c) => c.after.kind === 'none');
  const opened = changes.filter((c) => c.after.kind === 'profile' && c.before.kind === 'none');
  if (named.length + closed.length + opened.length === 0) return null;
  const onlyOpened = named.length + closed.length === 0;
  const lines = [
    ...(opened.length > 0 ? [`À ouvrir : ${someNames(opened)}.`] : []),
    ...(named.length > 0 ? [`Responsable de : ${someNames(named)}. ${OWNER_CAN}`] : []),
    ...(closed.length > 0 ? [`Accès retiré : ${someNames(closed)}. ${KEEPS_RECEIVED}`] : []),
    ...([...opened, ...named].some((c) => c.before.kind === 'none') ? ['Cette personne recevra tout le contenu des projets ouverts. Elle gardera ce qu’elle a reçu, même si vous retirez son accès ensuite.'] : []),
  ];
  return {
    title: onlyOpened ? `Ouvrir ${plural(opened.length, 'projet', 'projets')} à ${person} ?` : `Enregistrer les accès ${ofPerson(person)} ?`,
    message: lines.join('\n\n'),
    confirmLabel: !onlyOpened ? 'Enregistrer les accès' : opened.length > 1 ? 'Ouvrir les projets' : 'Ouvrir le projet',
    cancelLabel: 'Revenir',
    danger: closed.length > 0,
  };
}

/** Sous les choix d'un partage : combien de personnes le recevront. */
export const sharedWithText = (n: number): string => (n === 0 ? 'Personne d’autre ne verra ce projet pour le moment. Vous pourrez l’ouvrir plus tard.' : `Ce projet sera ouvert à ${plural(n, 'personne', 'personnes')}.`);

export const accessLabel = (a: TeamAccess, team: Pick<TeamActiveView, 'profiles'>): string =>
  accessChoices(team).find((c) => c.value === accessKey(a))?.label ?? 'Profil inconnu ici';

/** Ce que le dossier choisi permet, pour créer une équipe ou pour y entrer ; `null` : rien à dire, on peut continuer. */
export function placeRefusal(check: TeamPlaceCheck, purpose: 'create' | 'join' | 'back' | 'move'): string | null {
  if (check.state === 'unusable') return check.message ?? 'Ce dossier ne convient pas.';
  if (check.state === 'team' && purpose === 'create') return 'Une équipe se sert déjà de ce dossier. Pour y entrer, demandez un code à l’un de ses administrateurs.';
  if (check.isOther && purpose === 'move') return 'Une autre équipe échange à cet endroit. Choisissez celui de la vôtre.';
  if (check.state === 'empty' && purpose === 'move') return check.canRestart === true ? null : (check.message ?? 'L’équipe n’est pas dans ce dossier. Elle doit d’abord y être déplacée ou copiée en entier.');
  if (check.state === 'empty' && purpose === 'join') return 'Aucune équipe dans ce dossier. Vérifiez son emplacement avec la personne qui vous a invité.';
  if (check.state === 'empty' && purpose === 'back') return 'Aucune équipe dans ce dossier. Vérifiez son emplacement avec un collègue.';
  return null;
}

/** Avant de faire repartir l'équipe dans un dossier vide (D-546). `isSame` : celui où elle échangeait, vidé sur place. */
export const restartQuestion = (isSame: boolean): ConfirmRequest => ({
  title: 'Faire repartir l’équipe dans ce dossier ?',
  message: [
    'L’équipe n’est pas dans ce dossier. Continuez seulement si le sien est perdu ou vidé. S’il existe encore, branchez son lecteur, ou copiez-le ici en entier.',
    `Chaque ordinateur remettra ici ce qu’il a envoyé et ce qu’il a reçu des autres. ${isSame ? 'Les autres personnes n’ont rien à faire.' : 'Chaque personne choisira ensuite ce même dossier.'}`,
    `Un seul administrateur le fait : dans deux dossiers différents, l’équipe serait coupée en deux.${isSame ? '' : ' Une demande d’entrée en cours sera à refaire, avec un nouveau code.'}`,
  ].join('\n\n'),
  confirmLabel: 'Faire repartir l’équipe ici',
  cancelLabel: 'Annuler',
  danger: false,
});

/** À lire après un changement de place incomplet ; `null` : tout a suivi. */
export function carriedNote(carried: TeamCarried): string | null {
  if (carried === 'whole') return null;
  if (carried === 'nothing') return 'L’ancien endroit n’a pas pu être lu : rien n’en a été repris. Gardez-le tel quel. S’il répond de nouveau, revenez-y, puis refaites ce changement.';
  return 'À l’ancien endroit, des envois étaient abîmés ou mal signés. Ils n’ont pas été repris. Gardez l’ancien endroit tel quel. Chaque ordinateur renverra ce qu’il peut quand il aura changé à son tour.';
}

export { ofPerson };

/** « Ordinateur de Camille », « Ordinateur d’Inès ». Sans nom connu, rien : « Mon ordinateur » se lirait de travers chez les autres. */
export function defaultDeviceLabel(person: string): string {
  const name = person.trim();
  return name === '' ? '' : `Ordinateur ${ofPerson(name)}`;
}

/** Demande envoyée, mots pas encore reçus : quel ordinateur doit être ouvert pour que la réponse vienne. */
export function waitingText({ waitingFor, teamName }: Pick<Extract<TeamOverview, { kind: 'joining' }>, 'waitingFor' | 'teamName'>): string {
  if (!waitingFor) return `La réponse pour ${teamName === null ? 'l’équipe' : `l’équipe « ${teamName} »`} s’affichera ici. Project OS doit être ouvert chez la personne qui vous a invité, sur l’ordinateur où elle a créé le code.`;
  const { name, deviceLabel, me } = waitingFor;
  return `Nous attendons ${me ? `votre ordinateur « ${deviceLabel} »` : `l’ordinateur « ${deviceLabel} » ${ofPerson(name)}`}. Project OS doit y être ouvert.`;
}

/** Nom posé par l'application tant que la personne n'a pas dit le sien : jamais proposé à une équipe. */
const PLACEHOLDER_NAME = 'Utilisateur';
export const knownName = (name: string | undefined): string => (name === undefined || name === PLACEHOLDER_NAME ? '' : name);

/* ------------------------------------------------------------------ Présence (D-540) */

export const PRESENCE_LABEL = 'Montrer à l’équipe quand je suis là et la fiche que j’ai ouverte';
export const HIDDEN_NOTE = 'Seules les personnes qui ont accès au projet voient la fiche ouverte. Rien n’est gardé. Si vous décochez la case, vous ne voyez plus non plus qui est là. Le choix vaut pour cet ordinateur.';

export interface SheetLine {
  key: string;
  name: string;
  editing: boolean;
  text: string;
}
/** Ce que les autres font d'une fiche : ceux qui la modifient d'abord. */
export function sheetLines(people: readonly PresentPerson[], itemId: string): SheetLine[] {
  return people
    .flatMap(({ memberId, name, me, computers }): SheetLine[] => {
      const there = computers.flatMap((c) => c.opened.filter((o) => o.itemId === itemId).map((o) => ({ label: c.deviceLabel, editing: o.editing })));
      if (there.length === 0) return [];
      const editing = there.some((o) => o.editing);
      const { label } = there.find((o) => o.editing) ?? there[0]!;
      const text = me
        ? `Cette fiche est aussi ${editing ? 'en cours de modification' : 'ouverte'} sur votre ordinateur « ${label} ».`
        : `${name} ${editing ? 'modifie cette fiche en ce moment' : 'a aussi ouvert cette fiche'}.`;
      return [{ key: memberId, name, editing, text }];
    })
    .sort((a, b) => Number(b.editing) - Number(a.editing));
}

/** « Là maintenant : Bo (dans ce projet), Cléo ». */
export const withPresent = (people: readonly { name: string; here: boolean }[]): string =>
  `Là maintenant : ${[...people].sort((a, b) => Number(b.here) - Number(a.here)).map((p) => (p.here ? `${p.name} (dans ce projet)` : p.name)).join(', ')}.`;

/** Un nom entre guillemets, qui ne s'en sépare pas en fin de ligne. */
export const quoted = (name: string): string => `«\u00a0${name}\u00a0»`;

/** Où en est une personne présente, dans la liste des membres : la suite d'une ligne. */
export function presentText(person: PresentPerson, projects: readonly { id: string; name: string }[]): string {
  const names = projects.filter((p) => person.computers.some((c) => c.opened.some((o) => o.projectId === p.id))).map((p) => p.name);
  if (names.length === 0) return 'là maintenant';
  return `là maintenant, dans ${names.length > 2 ? `${names.length} projets` : names.map(quoted).join(' et ')}`;
}
