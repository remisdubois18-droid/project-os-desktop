/** Espaces insécables du français : un guillemet, un montant ou un pourcentage ne se coupe pas en fin de ligne. */
export const NBSP = '\u00a0';

/** Un nombre déjà écrit et son unité : « 1 000,00 € », « 40 % ». */
export const withUnit = (amount: string | number, unit: string): string => `${amount}${NBSP}${unit}`;

/** Part entière en pourcentage. */
export const percentText = (value: number): string => withUnit(Math.round(value), '%');

/** Texte composé ailleurs : ses guillemets tiennent au mot, ses « € » et « % » au nombre. */
export const tied = (text: string): string => text.replace(/« /g, `«${NBSP}`).replace(/ (?=»)/g, NBSP).replace(/(\d) (?=[%€])/g, `$1${NBSP}`);
