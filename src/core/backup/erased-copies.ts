/**
 * Phrases dites après un effacement définitif (D-412, SEC-N15) : quelles sauvegardes contiennent encore l'élément et quand
 * les sauvegardes programmées seront remplacées. Fonctions pures, en français simple ; les sauvegardes ne sont jamais
 * modifiées par Project OS.
 */
import type { BackupCopiesBefore } from '../contracts/api/backup';
import { dayFr } from '../recordings/retention';
import { plural } from '../domain/text';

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
    out.push('Aucune sauvegarde programmée n’est réglée pour cet espace sur ce poste.');
  } else if (s.before === 0) {
    out.push('Aucune sauvegarde programmée faite avant cette date n’est encore dans le dossier des sauvegardes.');
  } else {
    const which = `${plural(s.before, 'sauvegarde programmée en garde une copie', 'sauvegardes programmées en gardent une copie')}${span(s.oldest, s.newest)}`;
    const rotated = s.before - s.outside;
    if (s.keep === null) out.push(`${which} : la programmation garde toutes ses sauvegardes, elles ne seront pas remplacées ; effacez-les à la main si besoin.`);
    else if (rotated === 0) out.push(`${which} : la rotation ne les effacera pas (ancien dossier de sauvegarde, ou sauvegardes mises à l’écart) ; effacez-les à la main si besoin.`);
    else {
      const parts = [
        s.running && s.replacedBy
          ? `les sauvegardes automatiques seront remplacées d’ici le ${dayFr(s.replacedBy)} (garder les ${s.keep} dernières), si chaque sauvegarde programmée réussit d’ici là`
          : `la sauvegarde programmée est arrêtée sur ce poste ; elles ne seront remplacées qu’après sa reprise (garder les ${s.keep} dernières)`,
      ];
      if (s.outside === 1) parts.push('une d’elles ne sera pas effacée par la rotation (ancien dossier ou mise à l’écart) : effacez-la à la main si besoin');
      else if (s.outside > 1) parts.push(`${s.outside} d’entre elles ne seront pas effacées par la rotation (ancien dossier ou mise à l’écart) : effacez-les à la main si besoin`);
      out.push(`${which} : ${parts.join(' ; ')}.`);
    }
  }
  if (s && s.keep !== null && s.listFull) {
    out.push('La liste des sauvegardes programmées suivies est pleine : des sauvegardes plus anciennes, sorties de cette liste, peuvent aussi être encore dans le dossier des sauvegardes ; la rotation ne les efface plus.');
  }
  if (v.beforeUpdate.count > 0) {
    out.push(
      `${plural(v.beforeUpdate.count, 'sauvegarde de sécurité faite avant une mise à jour de l’espace en garde une copie', 'sauvegardes de sécurité faites avant une mise à jour de l’espace en gardent une copie')}${span(v.beforeUpdate.oldest, v.beforeUpdate.newest)}, dans le dossier de l’espace (« files/backup/auto ») : elles ne sont jamais remplacées.`,
    );
  }
  out.push(`Les copies faites à la main restent telles quelles${v.lastManual ? ` (la dernière notée au Journal date du ${dayFr(v.lastManual)})` : ''}.`);
  return out;
}
