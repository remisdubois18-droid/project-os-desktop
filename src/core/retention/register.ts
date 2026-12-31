/**
 * Fiche du registre des traitements, remplie d'après l'Espace de travail ouvert et les réglages de cet ordinateur (D-1433). Noyau pur : les
 * faits entrent, les blocs d'un document Word sortent. Ce que Project OS ne sait pas (responsable, base légale…) reste entre crochets : il ne
 * devine rien et ne donne aucun avis juridique. Même plan que le modèle de l'Aide (`docs/guide/MODELES-RGPD.md`).
 */
import type { ScheduleRhythmView } from '../contracts/api/backup';
import type { RecordingSettings } from '../contracts/api/recordings';
import type { OldDataState, RetentionState } from '../contracts/api/retention';
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';
import { PROCESSING_CAVEAT, processingLines, type ProcessingInfo } from '../providers/catalog';
import type { ReaderApp } from '../providers/reading/tools';
import { retentionChoicePending, retentionSpan } from '../recordings/retention';
import { RETENTION_RULES } from './rules';
import { monthsText, OLD_DATA_WORDS, type OldDataKind } from './old-data';

/** Ce que l'Espace de travail garde vraiment : une ligne de la fiche n'y est que si la donnée existe. */
export const REGISTER_DATA = ['times', 'skills', 'rates', 'absences', 'participants', 'recordings', 'stakeholders', 'suppliers', 'guests', 'trainees', 'siteLog', 'requesters', 'answers', 'sends', 'assistant'] as const;
export type RegisterData = (typeof REGISTER_DATA)[number];

export interface RegisterFacts {
  workspaceName: string;
  /** Jour de la fiche. */
  on: string;
  /** Responsable écrit dans la notice aux participants ; `null` : pas de notice. */
  controller: string | null;
  data: Record<RegisterData, boolean>;
  /** `remembered` : retenu sur cet ordinateur, l'Espace de travail s'ouvre sans le demander et ne se verrouille pas. */
  password: 'none' | 'asked' | 'remembered';
  lockAfterMinutes: number | null;
  recoverySheet: boolean;
  /** `place` : où l'équipe échange ; `null` : pas connu ici. */
  team: { members: number; projects: number; place: 'folder' | 'server' | null } | null;
  /** Projets rangés dans leur propre dossier. */
  projectFolders: number;
  /** Services d'IA et de transcription activés. */
  services: { label: string; transcription: boolean; place: ProcessingInfo }[];
  readers: { app: ReaderApp; projects: number }[];
  /** Genres d'outils reliés, sans leur nom : il peut citer une personne. */
  connections: { what: string; count: number }[];
  recordings: RecordingSettings['retention'];
  closed: RetentionState['rule'];
  old: OldDataState['kinds'];
  /** Nature du lieu, jamais son chemin : il peut porter le nom d'une personne. `synced` : service qui synchronise le dossier. */
  backups: { rhythm: ScheduleRhythmView; keep: number | null; synced: string | null; network: boolean } | null;
  keepPhotoPlace: boolean;
}

export type RegisterBlock =
  | { kind: 'title' | 'heading' | 'text' | 'bullet'; text: string }
  | { kind: 'field'; label: string; text: string }
  | { kind: 'table'; columns: string[]; rows: string[][] };

const READERS: Record<ReaderApp, { name: string; place: ProcessingInfo }> = {
  claude: { name: 'Claude (Anthropic)', place: { zone: 'us', country: 'États-Unis', contract: 'personal' } },
  chatgpt: { name: 'ChatGPT (OpenAI)', place: { zone: 'us', country: 'États-Unis', contract: 'personal' } },
};
const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const UNSET = (where: string) => `[aucune durée choisie : à décider, puis à régler dans « ${where} »]`;
const joined = (parts: readonly (string | false)[]) => parts.filter((p) => p !== false).join(', ');

function people(f: RegisterFacts): string[][] {
  const d = f.data;
  const rows: (string[] | false)[] = [
    ['Membres du projet et collègues cités', joined(['Nom et autres écritures du nom', 'tâches confiées', 'commentaires', d.times && 'temps passés', d.skills && 'compétences', d.rates && 'taux', d.absences && 'jours d’absence'])],
    (d.participants || d.recordings) && ['Participants à une réunion', joined(['Nom', 'rôle', 'courriel s’il est saisi', 'notes et compte rendu', d.recordings && 'son et transcription de leurs paroles'])],
    d.stakeholders && ['Parties prenantes', 'Nom, organisation, influence et intérêt estimés pour le projet'],
    d.suppliers && ['Contacts des fournisseurs', 'Nom, téléphone, courriel, adresse, notes'],
    d.guests && ['Invités à un événement', 'Nom, organisation, courriel, accompagnants, réponse et venue'],
    d.trainees && ['Personnes inscrites à une formation', 'Nom, session, présence, courriel de convocation s’il est saisi'],
    d.siteLog && ['Personnes citées dans un journal de chantier', 'Incidents notés, dont les accidents et les vols, et photos'],
    d.requesters && ['Demandeurs et commanditaires du portefeuille', 'Nom, service, demande et suite donnée'],
    d.answers && ['Personnes qui ont répondu à un formulaire ou à un sondage', 'Nom s’il est demandé, réponses, fichiers joints'],
    d.sends && ['Personnes à qui un courriel ou une invitation a été envoyé', 'Adresse, objet et date de l’envoi'],
    ['Personnes qui utilisent Project OS', joined(['Nom', 'ce qu’elles ont fait et quand, dans le Journal', d.assistant && 'questions posées à l’assistant et réponses'])],
  ];
  return rows.filter((r) => r !== false);
}

function soundRule(f: RegisterFacts, kind: 'audio' | 'transcript'): string {
  const rule = f.recordings[kind];
  if (rule.days === null) return retentionChoicePending(f.recordings) ? UNSET('Enregistrements') : 'Sans limite [à justifier]';
  const without = rule.from === 'minutes' ? ', ou après l’ajout de l’enregistrement s’il n’y a pas de compte rendu' : ' après l’ajout';
  return `${retentionSpan(rule.days, rule.from)}${without}. ${rule.auto ? 'Effacement automatique, à l’ouverture de l’Espace de travail' : 'Effacement à lancer à la main'}`;
}

function backupPlace(b: NonNullable<RegisterFacts['backups']>): string {
  if (b.synced !== null) return `dans un dossier synchronisé par ${b.synced}`;
  return b.network ? 'dans un dossier en réseau [lequel, et qui l’administre]' : '[où : disque de l’ordinateur, disque externe, dossier en réseau]';
}

function durations(f: RegisterFacts): string[][] {
  const rows: string[][] = [];
  if (f.data.recordings || !retentionChoicePending(f.recordings)) rows.push(['Son des réunions', soundRule(f, 'audio')], ['Transcriptions', soundRule(f, 'transcript')]);
  const closed = f.closed;
  rows.push([
    'Projets clos',
    closed === null
      ? UNSET('Durées de conservation')
      : `${plural(closed.years, 'an', 'ans')} après la clôture. ${closed.mode === 'erase' ? `Effacement à l’échéance, annoncé ${RETENTION_RULES.noticeDays} jours avant` : 'Les projets concernés sont signalés, puis effacés à la main'}`,
  ]);
  const held: Record<OldDataKind, boolean> = { guests: f.data.guests, answers: f.data.answers, sends: f.data.sends, assistant: f.data.assistant };
  for (const k of f.old) {
    if (k.months === null && !held[k.kind]) continue;
    const words = OLD_DATA_WORDS[k.kind];
    rows.push([`${words.label}, dans un projet en cours`, k.months === null ? UNSET('Durées de conservation') : `${monthsText(k.months)} ${words.since}. Signalé, puis effacé à la main`]);
  }
  if (closed?.mode === 'erase') rows.push(['Copie de sécurité faite avant un effacement à l’échéance', `${RETENTION_RULES.safetyCopyDays} jours`]);
  const b = f.backups;
  rows.push([
    'Sauvegardes',
    b === null
      ? '[aucune sauvegarde programmée sur cet ordinateur : dire où elles sont faites, et combien sont gardées]'
      : `${b.rhythm.kind === 'daily' ? 'Chaque jour' : `Chaque ${DAYS[b.rhythm.day - 1]}`}, ${backupPlace(b)}. ${b.keep === null ? 'Toutes sont gardées [nombre à décider]' : plural(b.keep, 'dernière gardée', 'dernières gardées')}`,
  ]);
  rows.push(['Fichiers remis à la main', '[règle de votre organisation : Project OS ne peut pas les effacer]']);
  return rows;
}

export function registerBlocks(f: RegisterFacts): RegisterBlock[] {
  const d = f.data;
  const [text, heading, bullet] = (['text', 'heading', 'bullet'] as const).map((kind) => (t: string): RegisterBlock => ({ kind, text: t })) as [(t: string) => RegisterBlock, (t: string) => RegisterBlock, (t: string) => RegisterBlock];
  const field = (label: string, t: string): RegisterBlock => ({ kind: 'field', label, text: t });
  const asks = f.services.filter((s) => !s.transcription);
  const purposes = joined([
    'suivre des projets',
    'préparer des réunions et en rendre compte',
    d.recordings && 'enregistrer et transcrire des réunions',
    (d.assistant || asks.length > 0 || f.readers.length > 0) && 'interroger un assistant IA sur un projet',
    d.guests && 'organiser un événement',
    d.trainees && 'organiser des formations',
    d.answers && 'recueillir des réponses par un formulaire ou un sondage',
  ]);
  const outside = [
    ...f.services.filter((s) => s.place.zone !== 'station').map((s) => ({ name: s.label, place: s.place })),
    ...f.readers.map((r) => READERS[r.app]),
  ];
  const outsideEu = outside.filter((o) => o.place.zone !== 'eu');
  // Leur pays n'est pas connu de Project OS : toujours à vérifier, même quand un service d'IA est déjà nommé.
  const toCheck = [
    f.connections.length > 0 && 'les outils reliés',
    f.team !== null && 'le lieu d’échange de l’équipe',
    f.backups !== null && f.backups.synced !== null && `${f.backups.synced}, pour les sauvegardes`,
  ].filter((x) => x !== false);
  const unused = [
    f.services.length === 0 && 'service d’IA ou de transcription',
    f.readers.length === 0 && 'lecture par l’application Claude ou ChatGPT',
    f.team === null && 'travail en équipe',
    f.connections.length === 0 && 'outil relié (messagerie, agenda, discussion)',
    !d.recordings && 'enregistrement de réunion',
  ].filter((x) => x !== false);
  return [
    { kind: 'title', text: 'Fiche du registre : gestion des projets avec Project OS' },
    text(`Préparée par Project OS le ${formatDateFr(f.on)}, d’après l’Espace de travail « ${f.workspaceName} » et les réglages de cet ordinateur.`),
    text('Les passages surlignés, entre crochets, sont à compléter : Project OS ne les connaît pas. Faites relire la fiche par votre délégué à la protection des données. Elle ne remplace pas son avis.'),

    heading('Qui et pourquoi'),
    field('Responsable du traitement', f.controller === null ? '[organisation, adresse]' : `${f.controller} [à vérifier : repris de votre notice aux participants ; ajouter l’adresse]`),
    field('Délégué à la protection des données', '[nom, contact]'),
    field('Nom du traitement', 'gestion des projets de [service] avec Project OS'),
    field('Buts', `${purposes}.`),
    field('Base légale', '[mission d’intérêt public, intérêt légitime, contrat ou accord de la personne : une par but, à confirmer par le délégué]'),

    heading('Personnes et données'),
    { kind: 'table', columns: ['Personnes', 'Données'], rows: people(f) },
    field(
      'Données sensibles',
      d.siteLog
        ? 'le journal de chantier demande les incidents. Un accident touche à la santé, un vol à une infraction [consigne donnée : ni nom, ni blessure]. Un autre texte libre peut aussi en contenir [consigne donnée aux personnes qui écrivent].'
        : 'aucune n’est demandée. Un texte libre peut en contenir, sur la santé par exemple [consigne donnée aux personnes qui écrivent].',
    ),

    heading('Qui peut lire les données'),
    bullet('Les personnes qui ouvrent l’Espace de travail sur leur ordinateur.'),
    ...(f.team ? [bullet(`Les ${plural(f.team.members, 'membre', 'membres')} de l’équipe, selon l’accès donné dans chaque projet (${plural(f.team.projects, 'projet partagé', 'projets partagés')}). Les administrateurs voient aussi les demandes et les arbitrages du portefeuille.`), bullet(`Le lieu d’échange de l’équipe${f.team.place === null ? '' : f.team.place === 'server' ? ', un petit serveur' : ', un dossier partagé'} [où, et qui l’administre]. Ce qui y passe est chiffré.`)] : []),
    ...(f.projectFolders > 0 ? [bullet(`Toute personne qui a accès au dossier d’un projet (${plural(f.projectFolders, 'projet a son dossier', 'projets ont leur dossier')}). Elle y lit les documents, les pièces jointes et les comptes rendus validés sans Project OS.`)] : []),
    ...f.services.map((s) => bullet(`${s.label}, ${s.transcription ? 'transcription' : 'assistant'}. ${processingLines(s.place).join(' ')}`)),
    ...f.readers.map((r) => bullet(`L’application ${READERS[r.app].name}, pour ${plural(r.projects, 'projet choisi', 'projets choisis')}. ${processingLines(READERS[r.app].place).join(' ')}`)),
    ...(f.connections.length > 0 ? [bullet(`Les outils reliés : ${f.connections.map((c) => (c.count > 1 ? `${c.what} (${c.count})` : c.what)).join(', ')}. [Pour chacun : fournisseur, pays et contrat.]`)] : []),
    bullet('Les personnes à qui un fichier est remis : export, rapport, partage de projet, page pour téléphone. [Lesquelles.]'),
    ...(outside.length > 0 ? [text(`Pays et contrats des services ci-dessus. ${PROCESSING_CAVEAT}`)] : []),

    heading('Envoi hors de l’Union européenne'),
    ...(outsideEu.length > 0
      ? outsideEu.map((o) => bullet(`${o.name} : ${o.place.zone === 'us' || o.place.zone === 'china' ? o.place.country : 'selon l’adresse ou la région choisie'}. [Garantie prévue par le contrat.]`))
      : [text(`Aucun par un service d’IA${f.connections.length > 0 ? '' : ' ni par un outil relié'} sur cet ordinateur.`)]),
    ...(toCheck.length > 0 ? [text(`À vérifier aussi : ${toCheck.join(' ; ')}. [Pays, et garantie prévue par le contrat.]`)] : []),

    heading('Combien de temps'),
    { kind: 'table', columns: ['Données', 'Durée'], rows: durations(f) },
    text('Pour répondre à une demande d’effacement :'),
    bullet('un texte d’un autre projet qui cite la personne n’est pas effacé avec sa fiche ;'),
    ...(f.team ? [bullet('chaque membre de l’équipe garde ce qu’il a déjà reçu ;')] : []),
    bullet('les sauvegardes déjà faites gardent une copie.'),

    heading('Comment les données sont protégées'),
    bullet('La base, le son, les transcriptions, les anciennes versions et les fichiers importés sont chiffrés sur l’ordinateur. Les sauvegardes aussi.'),
    bullet({
      none: '[L’Espace de travail n’a pas de mot de passe : toute personne qui ouvre la session Windows peut le lire. À décider.]',
      asked: 'L’Espace de travail demande son mot de passe à l’ouverture.',
      remembered: '[Cet ordinateur retient le mot de passe de l’Espace de travail : toute personne qui ouvre la session Windows peut le lire. À décider.]',
    }[f.password]),
    ...(f.password === 'asked' ? [bullet(f.lockAfterMinutes === null ? '[Il ne se verrouille pas tout seul. À décider.]' : `Il se verrouille après ${plural(f.lockAfterMinutes, 'minute', 'minutes')} sans activité.`)] : []),
    ...(f.recoverySheet ? [bullet('Une clé de secours imprimée ouvre tout l’Espace de travail. [Où elle est rangée, et qui peut la prendre.]')] : []),
    ...(outside.length > 0 ? [bullet('Avant l’envoi d’un texte à une IA en ligne, les noms, coordonnées, mentions de santé et mots de passe reconnus sont masqués. Une voix ne peut pas l’être.')] : []),
    ...(f.readers.length > 0 ? [bullet('La lecture par l’application Claude ou ChatGPT est masquée aussi, mais sans aperçu.')] : []),
    ...(d.recordings ? [bullet('Un enregistrement demande un accord, gardé avec sa date.')] : []),
    bullet(f.keepPhotoPlace ? 'Le lieu de la prise de vue reste dans les photos jointes [à justifier].' : 'Le lieu de la prise de vue est retiré des photos jointes.'),
    bullet('Chaque changement est inscrit au Journal.'),
    text('Ne sont pas chiffrés, pour que les autres logiciels puissent les ouvrir : les documents en cours, les pièces jointes, les pages pour téléphone et les fichiers exportés sans mot de passe.'),
    field('Ajouté par votre organisation', '[chiffrement du disque, verrouillage de la session, droits sur les dossiers des projets]'),

    ...(unused.length > 0 ? [heading('À relire plus tard'), text(`Pas utilisé dans cet Espace de travail, sur cet ordinateur, le ${formatDateFr(f.on)} : ${unused.join(' ; ')}. Refaites la fiche si vous vous en servez.`)] : []),
  ];
}

/** Passage laissé à la personne. */
const BLANK = /\[[^[\]]*\]/g;
export const blanksOf = (text: string): { text: string; blank: boolean }[] => {
  const out: { text: string; blank: boolean }[] = [];
  let at = 0;
  for (const m of text.matchAll(BLANK)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), blank: false });
    out.push({ text: m[0], blank: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), blank: false });
  return out;
};
export const countBlanks = (blocks: readonly RegisterBlock[]): number =>
  blocks.reduce((n, b) => n + (b.kind === 'table' ? b.rows.flat() : [b.text]).reduce((m, t) => m + blanksOf(t).filter((x) => x.blank).length, 0), 0);
