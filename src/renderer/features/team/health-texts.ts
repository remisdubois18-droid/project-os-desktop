/** Mots de l'état du dossier partagé (D-1042). */
import type { TeamHealthDevice, TeamHealthView } from '../../../core/contracts/api/team';
import { formatSize, plural } from '../../../core/domain/text';
import { agoText } from './team-texts';

export const needsLook = (d: TeamHealthDevice): boolean => d.state !== 'ok' || d.differs;

/** Le verdict, en une phrase ; `ok` : rien à faire. */
export function healthSummary(h: TeamHealthView): { ok: boolean; text: string } {
  const damaged = h.devices.filter((d) => d.state === 'damaged').length;
  const quiet = h.devices.filter((d) => d.state === 'silent' || d.state === 'never').length;
  const differing = h.devices.filter((d) => d.differs).length;
  const late = h.devices.filter((d) => d.update === 'there').length;
  const update = h.devices.some((d) => d.update === 'here') ? ' Project OS est à mettre à jour ici.' : late > 0 ? ` ${plural(late, 'ordinateur est à mettre à jour', 'ordinateurs sont à mettre à jour')}.` : '';
  const said = [
    ...(damaged > 0 ? [`${plural(damaged, 'ordinateur a un envoi abîmé', 'ordinateurs ont un envoi abîmé')}`] : []),
    ...(quiet > 0 ? [`${plural(quiet, 'ordinateur ne donne plus signe', 'ordinateurs ne donnent plus signe')}`] : []),
    ...(differing > 0 ? [plural(differing, 'ordinateur ne montre pas la même chose qu’ici', 'ordinateurs ne montrent pas la même chose qu’ici')] : []),
    ...(h.expected > 0 ? [plural(h.expected, 'fichier attendu ici', 'fichiers attendus ici')] : []),
  ];
  if (said.length > 0) return { ok: false, text: `À regarder : ${said.join(', ')}.${update}` };
  return { ok: true, text: `${h.place === 'folder' && h.rereadAt === null ? 'Rien à signaler au dernier échange. Les envois que cet ordinateur avait déjà reçus n’ont pas tous été relus.' : 'Tout va bien : aucun envoi abîmé, et chaque ordinateur a donné signe récemment.'}${update}` };
}

export function measureText({ place, measure, rereadAt }: TeamHealthView): string {
  if (place === 'server') return 'La taille se lit sur le serveur de l’équipe.';
  if (measure === null) return 'La taille du dossier n’est pas encore mesurée.';
  return `Le dossier fait ${formatSize(measure.bytes)}, dont ${formatSize(measure.files)} de fichiers. Mesuré ${agoText(measure.at)}.${rereadAt === null ? '' : ` Envois relus ${agoText(rereadAt)}.`}`;
}

export function deviceName(d: TeamHealthDevice): string {
  if (d.label === null) return 'Dossier d’un ordinateur inconnu';
  return d.memberName === null ? d.label : `${d.label} (${d.memberName})`;
}

/** Dernier signe, version, dernière comparaison, puis place prise. */
export function deviceFacts(d: TeamHealthDevice): string {
  const seen = d.here ? 'cet ordinateur' : d.removed ? (d.label === null ? 'pas de l’équipe' : 'retiré de l’équipe') : d.lastSeenAt === null ? 'pas encore d’échange' : `vu ${agoText(d.lastSeenAt)}`;
  return [seen, ...(d.version === null ? [] : [`version ${d.version}`]), ...(d.comparedAt === null || d.differs ? [] : [`même contenu qu’ici ${agoText(d.comparedAt)}`]), ...(d.bytes === null ? [] : [formatSize(d.bytes)])].join(' · ');
}

/** Le détail et le geste sont en haut de la page (D-1360). */
export const DIFFERS_HERE = 'Il a reçu les mêmes envois que cet ordinateur et ne montre pas la même chose : voyez en haut de cette page.';

/** Que faire ; `null` : rien. */
export function deviceAdvice(d: TeamHealthDevice, place: TeamHealthView['place']): string | null {
  if (d.state === 'damaged') {
    const said = 'Un de ses envois est abîmé. Une personne qui entre dans l’équipe, ou qui ne l’a pas encore reçu, attend.';
    if (place === 'server') return `${said} Prévenez la personne qui gère le serveur.`;
    if (d.here) return `${said} Cet ordinateur ne peut plus le remettre. Demandez à la personne qui gère le dossier de remettre une sauvegarde.`;
    if (d.removed) return `${said} Un ordinateur qui l’avait reçu le remettra tout seul, à son prochain échange.`;
    return `${said} ${d.memberName ?? 'Son propriétaire'} doit y ouvrir Project OS, ou y choisir « Échanger maintenant » : il sera remis tout seul.`;
  }
  if (d.state === 'ok')
    return d.otherVersionAt === null || d.update !== null ? null : `Son dernier envoi, ${agoText(d.otherVersionAt)}, vient d’une autre version de Project OS que la vôtre. Mettez les deux à la même version : d’ici là, certains de ses changements peuvent être refusés ici.`;
  return `${d.state === 'never' ? 'Ajouté depuis longtemps, il n’a jamais échangé.' : 'Il ne donne plus signe depuis longtemps.'} S’il ne sert plus, retirez-le dans « Membres » : les anciennes versions de documents restent au dossier tant qu’il ne les a pas reçues.`;
}

/** Qui doit mettre à jour Project OS (D-1361) ; `null` : personne, ou on ne sait pas. */
export function updateAdvice(d: TeamHealthDevice, here: string): string | null {
  if (d.update === null) return null;
  if (d.update === 'here') return `Mettez à jour Project OS sur l’ordinateur où vous lisez ceci : il a la version ${here}, celui-là la ${d.version}.`;
  const who = d.mine ? 'Mettez à jour Project OS sur cet autre ordinateur' : `${d.memberName ?? 'Son propriétaire'} doit mettre à jour Project OS`;
  return d.version === null ? `${who} : sa version est plus ancienne que la vôtre.` : `${who} : il y a la version ${d.version}, vous avez la ${here}.`;
}
