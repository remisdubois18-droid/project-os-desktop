/** Textes et petites règles de la feuille de secours de l'équipe (D-547) : fonctions pures, essayées à part. */
import type { TeamActiveView, TeamDeviceConflictView, TeamRescueView, TeamSheetView } from '../../../core/contracts/api/team';
import type { ConfirmRequest } from '../../components/confirm-dialog';
import { formatDateTime, formatDayOf } from '../../components/dates';
import { ofPerson } from './team-texts';

export const SHEET_PURPOSE = 'Une feuille de secours imprimée vous rend votre place dans l’équipe si vous perdez cet ordinateur.';
const NOT_THE_KEY = 'Ce n’est pas la clé de secours de l’Espace de travail : elle n’ouvre ni un Espace de travail, ni une sauvegarde.';

/** À lire avant de voir la feuille. `replacing` : une feuille d'avant est encore bonne. */
export const sheetUnderstand = (replacing: boolean): string[] => [
  'Votre ordinateur est perdu, volé ou en panne ? Cette feuille fait entrer un ordinateur neuf à sa place, sans code d’invitation.',
  'Elle sert une seule fois. Qui la trouve peut prendre votre place dans l’équipe : gardez-la sous clé.',
  NOT_THE_KEY,
  ...(replacing ? ['La feuille d’avant ne servira plus : détruisez-la quand celle-ci sera prête.'] : []),
];
export const SHEET_PDF_WARNING = 'Imprimez sur du papier. Un fichier PDF donnerait votre place dans l’équipe à qui le trouve : ne le laissez pas sur cet ordinateur.';
/** Mode d'emploi imprimé, sous les mots ; l'endroit des échanges est dit à part (`SheetPlace`). Espaces insécables : un guillemet seul en fin de ligne se lit mal sur le papier. */
export const SHEET_HOW_TO = [
  'Ordinateur perdu, volé ou en panne : installez Project OS sur un ordinateur neuf. Ouvrez «\u00a0Équipe\u00a0», cliquez «\u00a0J’ai une feuille de secours…\u00a0», puis recopiez les mots dans l’ordre.',
  'Cette feuille ne sert qu’une fois. Gardez-la sous clé : qui la trouve peut prendre votre place dans l’équipe. Une fois utilisée ou annulée, détruisez-la.',
  NOT_THE_KEY,
] as const;

export const sheetLine = ({ mark, printedAt, ready }: TeamSheetView): string =>
  `Feuille de secours ${mark}, imprimée le ${formatDayOf(printedAt)}.${ready ? '' : ' Elle ne servira qu’après le prochain échange.'}`;

export const sheetSaid = (mark: string, replacing: boolean): string => `Feuille de secours ${mark} enregistrée. Gardez-la sous clé.${replacing ? ' L’ancienne ne sert plus : détruisez-la.' : ''}`;

/** L'équipe ne tient qu'à cet ordinateur (`alone`) : une feuille prête écarte ce risque, une feuille qui attend l'écartera. */
export function aloneRisk(team: Pick<TeamActiveView, 'alone' | 'members'>): 'none' | 'soon' | 'now' {
  if (!team.alone) return 'none';
  const sheet = team.members.find((m) => m.me)?.sheet ?? null;
  return sheet === null ? 'now' : sheet.ready ? 'none' : 'soon';
}

/** `colleague` : nom de la personne, quand ce n'est pas la sienne. */
export function cancelSheetText({ mark, printedAt }: TeamSheetView, colleague: string | null): { title: string; lines: string[] } {
  const which = `Feuille ${mark}, imprimée le ${formatDayOf(printedAt)}.`;
  return colleague === null
    ? { title: 'Annuler votre feuille de secours ?', lines: [`${which} Elle ne pourra plus servir : détruisez le papier. Vous pourrez en imprimer une autre.`] }
    : { title: `Annuler la feuille de secours ${ofPerson(colleague)} ?`, lines: [`${which} Elle ne pourra plus servir. Prévenez cette personne : elle doit détruire le papier, et peut en imprimer une autre.`] };
}

/* ------------------------------------------------------------------ Retour en cours */

type Spent = Extract<TeamRescueView, { step: 'spent' }>;
type Choose = Extract<TeamRescueView, { step: 'choose' }>;

/** Pourquoi la feuille ne fera plus rien, et la suite. `waits` : la réponse d'un administrateur fera entrer cet ordinateur ; recommencer la rendrait inutile. */
export function spentText(why: Spent['why']): { title: string; lines: string[]; waits: boolean } {
  const ask = 'Pour entrer, demandez un code à un administrateur.';
  const said = { title: 'Cette feuille de secours ne sert plus', waits: false };
  switch (why) {
    case 'used':
      return { ...said, title: 'Cette feuille de secours a déjà servi', lines: [`Elle ne sert qu’une fois. ${ask}`, 'Si ce n’est pas vous qui l’avez employée, prévenez tout de suite un administrateur : quelqu’un a pris votre place.'] };
    case 'cancelled':
      return { ...said, title: 'Cette feuille de secours a été annulée', lines: ['Si vous en avez imprimé une plus récente, recommencez avec elle. Sinon, demandez un code depuis un ordinateur à vous encore dans l’équipe, ou à un administrateur.'] };
    case 'removed':
      return { ...said, title: 'Vous ne faites plus partie de cette équipe', lines: ['Votre feuille de secours ne sert donc plus. Pour revenir, demandez une invitation à un administrateur.'] };
    case 'twice':
      return { ...said, title: 'Cette feuille de secours a servi sur deux ordinateurs', lines: [ask, 'Si vous ne l’avez employée qu’ici, prévenez-le tout de suite : quelqu’un d’autre s’en est servi.'] };
    case 'crossed':
      return {
        title: 'Un administrateur doit trancher',
        lines: ['L’ordinateur que vous avez dit perdu avait annulé cette feuille. Il reste dans l’équipe pour l’instant.', 'Appelez un administrateur : sa page « Équipe » lui demande lequel est perdu. Ensuite, cet ordinateur entrera tout seul.'],
        waits: true,
      };
    case 'unknown':
      return { ...said, title: 'L’équipe ne connaît pas cette feuille', lines: ['Cet endroit est peut-être une ancienne copie de l’équipe. Vérifiez-le avec un collègue, puis recommencez.'] };
  }
}

/** Ordinateurs qui ont de quoi compléter cette lecture, hors de ceux dits perdus. */
export const awaited = ({ gaps }: Choose, lost: readonly string[]): Choose['gaps'] => gaps.filter((g) => !lost.includes(g.id));

export function gapLine({ id, memberName, deviceLabel }: Choose['gaps'][number], mine: readonly { id: string }[]): string {
  const which = mine.some((d) => d.id === id) ? `Votre ordinateur « ${deviceLabel} »` : deviceLabel === '' || memberName === '' ? 'Un ordinateur de l’équipe' : `L’ordinateur « ${deviceLabel} » ${ofPerson(memberName)}`;
  return `${which} a des envois qui manquent encore ici.`;
}

/** Ce que deviennent les ordinateurs, selon les cases cochées. */
export function lostNote(devices: number, lost: number): string {
  if (lost === 0) return devices > 1 ? 'Aucun n’est coché : ils restent tous dans l’équipe.' : 'Il n’est pas coché : il reste dans l’équipe.';
  return lost === 1 ? 'L’ordinateur coché sort de l’équipe. Ce qu’il n’avait pas encore envoyé est perdu.' : 'Les ordinateurs cochés sortent de l’équipe. Ce qu’ils n’avaient pas encore envoyé est perdu.';
}

export const NO_WAIT_QUESTION: ConfirmRequest = {
  title: 'Continuer sans attendre ?',
  message: 'Un changement récent de l’équipe manque peut-être ici, par exemple une personne retirée ou votre feuille annulée. Votre retour pourrait alors être refusé, et un administrateur devrait trancher.',
  confirmLabel: 'Continuer sans attendre',
  cancelLabel: 'Attendre',
};
/** `waits` : un administrateur doit encore répondre, et la feuille a déjà servi. */
export const giveUpQuestion = (waits: boolean): ConfirmRequest => ({
  title: 'Renoncer à ce retour ?',
  message: waits ? 'Même si un administrateur répond, cet ordinateur n’entrera plus. Il faudra lui demander un code.' : 'Rien n’a changé dans l’équipe. Votre feuille de secours pourra encore servir.',
  confirmLabel: 'Renoncer',
  cancelLabel: 'Continuer',
});

/* ------------------------------------------------------------------ Après un retour */

/** Ce que les administrateurs lisent des retours récents. `own` : cet ordinateur-ci, tant que la personne n'a pas de feuille neuve. */
export function returnNotes({ returns, members, projects }: Pick<TeamActiveView, 'returns' | 'members' | 'projects'>): { own: string | null; others: { deviceId: string; text: string }[] } {
  const me = members.find((m) => m.me);
  const awaitsProjects = projects.some((p) => !p.here) ? ' Vos projets partagés arrivent dès qu’un collègue qui les a ouvre Project OS.' : '';
  return {
    own: me && me.sheet === null && returns.some((r) => r.here) ? `Cet ordinateur est entré avec votre feuille de secours.${awaitsProjects} Cette feuille ne sert plus : détruisez-la, puis imprimez-en une autre.` : null,
    others: returns.filter((r) => !r.here).map((r) => ({
      deviceId: r.deviceId,
      text: `Un ordinateur ${ofPerson(r.memberName)} est entré avec sa feuille de secours, le ${formatDateTime(r.at)} (« ${r.deviceLabel} »).${r.waiting ? ' Des envois de l’équipe manquent encore ici. Appelez la personne avant de répondre.' : ''}`,
    })),
  };
}

/** Ce qui est à départager. Une feuille annulée porte son propre nom, à la place de celui de l'ordinateur neuf. */
export function conflictText({ devices }: Pick<TeamDeviceConflictView, 'devices'>): string {
  const sheet = devices.find((d) => d.isSheet);
  return sheet
    ? `Quelqu’un s’est servi de « ${sheet.label} », déjà annulée. L’ordinateur neuf attend votre réponse. Si la personne n’y est pour rien, dites la feuille perdue.`
    : 'Ces ordinateurs se sont retirés l’un l’autre de l’équipe. Aucun n’échange plus avant votre réponse.';
}
