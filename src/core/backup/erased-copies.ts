/**
 * Phrases dites après un effacement définitif (D-421, SEC-N15) : quelles sauvegardes contiennent encore l'élément et quand
 * les sauvegardes programmées seront remplacées. Fonctions pures, en français simple ; les sauvegardes ne sont jamais
 * modifiées par Project OS.
 */
import type { BackupCopiesBefore } from '../contracts/api/backup';
import { dayFr } from '../recordings/retention';
import { plural } from '../domain/text';
import { RETENTION_RULES } from '../retention/rules';

/** Jour et heure de l'effacement (heure locale du poste) : « 17/12/2026 à 14:32 ». */
const moment = (iso: string) => `${dayFr(iso)} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;

const span = (oldest: string | null, newest: string | null) => {
  if (!oldest || !newest) return '';
  const a = dayFr(oldest);
  const b = dayFr(newest);
  return a === b ? ` (du ${a})` : ` (du ${a} au ${b})`;
};

/** Phrase de repli quand l'état des sauvegardes n'a pas pu être lu : la phrase honnête minimale. */
export function erasedCopiesFallback(at: string): string[] {
  return [
    `Les sauvegardes faites avant le ${moment(at)} contiennent encore ce qui a été effacé : Project OS ne les modifie pas. Les sauvegardes programmées sont remplacées au fil de leur rotation (si un nombre à garder est réglé) ; les copies faites à la main restent telles quelles.`,
  ];
}

export function erasedCopiesSentences(v: BackupCopiesBefore): string[] {
  const out = [`Les sauvegardes faites avant le ${moment(v.at)} contiennent encore ce qui a été effacé : Project OS ne les modifie pas.`];
  const s = v.scheduled;
  if (!s) {
    out.push('Aucune sauvegarde programmée n’est réglée pour cet Espace de travail sur ce poste.');
  } else if (s.before === 0) {
    out.push('Aucune sauvegarde programmée faite avant cette date n’est encore dans le dossier des sauvegardes.');
  } else {
    const maybe = s.unreachable === s.before ? ' peut-être' : '';
    const which = `${plural(s.before, `sauvegarde programmée en garde${maybe} une copie`, `sauvegardes programmées en gardent${maybe} une copie`)}${span(s.oldest, s.newest)}`;
    const rotated = s.before - s.outside - s.unreachable - (s.held ?? 0);
    if (s.keep === null) out.push(`${which} : la programmation garde toutes ses sauvegardes, elles ne seront pas remplacées ; effacez-les à la main si besoin.`);
    else {
      const parts: string[] = [];
      if (rotated > 0) {
        parts.push(
          s.running && s.replacedBy
            ? `les sauvegardes automatiques seront remplacées d’ici le ${dayFr(s.replacedBy)} (garder les ${s.keep} dernières), si chaque sauvegarde programmée réussit d’ici là`
            : `la sauvegarde programmée est arrêtée sur ce poste ; elles ne seront remplacées qu’après sa reprise (garder les ${s.keep} dernières)`,
        );
      }
      if (s.held) {
        const which = s.held === s.before ? (s.held === 1 ? 'elle reste' : 'elles restent') : s.held === 1 ? 'une d’elles reste' : `${s.held} d’entre elles restent`;
        parts.push(`${which} pour les fichiers d’un projet que les suivantes n’ont pas ; effacez-${s.held === 1 ? 'la' : 'les'} à la main si besoin`);
      }
      if (s.outside > 0) {
        if (s.outside === s.before) parts.push('la rotation ne les effacera pas (ancien dossier de sauvegarde, sauvegardes mises à l’écart ou en lecture seule) ; effacez-les à la main si besoin');
        else if (s.outside === 1) parts.push('une d’elles ne sera pas effacée par la rotation (ancien dossier, mise à l’écart ou lecture seule) : effacez-la à la main si besoin');
        else parts.push(`${s.outside} d’entre elles ne seront pas effacées par la rotation (ancien dossier, mise à l’écart ou lecture seule) : effacez-les à la main si besoin`);
      }
      if (s.unreachable > 0) {
        if (s.unreachable === s.before) parts.push('leur dossier est injoignable maintenant (clé débranchée ou dossier absent) : elles y sont peut-être encore, sans date de remplacement');
        else if (s.unreachable === 1) parts.push('une d’elles est dans un dossier injoignable maintenant (clé débranchée ou dossier absent) : elle y est peut-être encore, sans date de remplacement');
        else parts.push(`${s.unreachable} d’entre elles sont dans un dossier injoignable maintenant (clé débranchée ou dossier absent) : elles y sont peut-être encore, sans date de remplacement`);
      }
      out.push(`${which} : ${parts.join(' ; ')}.`);
    }
  }
  if (s && s.keep !== null && s.listFull) {
    out.push('La liste des sauvegardes programmées suivies est pleine : des sauvegardes plus anciennes, sorties de cette liste, peuvent aussi être encore dans le dossier des sauvegardes ; la rotation ne les efface plus.');
  }
  if (v.beforeUpdate.count > 0) {
    out.push(
      `${plural(v.beforeUpdate.count, 'sauvegarde de sécurité faite avant une mise à jour de l’Espace de travail en garde une copie', 'sauvegardes de sécurité faites avant une mise à jour de l’Espace de travail en gardent une copie')}${span(v.beforeUpdate.oldest, v.beforeUpdate.newest)}, dans le dossier de l’Espace de travail (« files/backup/auto ») : les 3 plus récentes sont gardées, les plus anciennes sont effacées après chaque mise à jour réussie ; vous pouvez aussi les supprimer dans « Sauvegarde et restauration ».`,
    );
  }
  if (v.beforeErasure) {
    out.push(
      `${plural(v.beforeErasure.count, 'copie de sécurité faite juste avant un effacement à l’échéance en garde une copie', 'copies de sécurité faites juste avant un effacement à l’échéance en gardent une copie')}${span(v.beforeErasure.oldest, v.beforeErasure.newest)}, dans le dossier de l’Espace de travail (« files/backup/auto ») : chacune est effacée d’elle-même après ${RETENTION_RULES.safetyCopyDays} jours.`,
    );
  }
  out.push(`Les copies faites à la main restent telles quelles${v.lastManual ? ` (la dernière notée au Journal date du ${dayFr(v.lastManual)})` : ''}.`);
  return out;
}
