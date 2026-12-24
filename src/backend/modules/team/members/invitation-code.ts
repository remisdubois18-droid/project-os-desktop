/**
 * Code d'invitation (D-533) : 130 bits au hasard et deux signes de contrôle, à donner par un autre canal que le dossier de l'équipe. Le code
 * entier n'est jamais écrit dans le transport : on n'y voit que des noms et des clés qui en sont tirés (HKDF-SHA-256). 130 bits au hasard ne se
 * devinent pas par essais : pas de calcul volontairement lent.
 */
import { createHash, hkdfSync, randomInt } from 'node:crypto';
import { PosError } from '../../../../core/contracts/errors';
import { RECOVERY_WORDS } from '../../../workspace/recovery-words';

/** Trente-deux signes qui ne se confondent pas à la lecture : ni I, ni L, ni O, ni U. */
const SIGNS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const DRAWN = 26;
const CHECK = 2;
const GROUP = 4;

const checkOf = (drawn: string): string => {
  const digest = createHash('sha256').update(`project-os/equipe/code/1:${drawn}`).digest();
  return [...digest.subarray(0, CHECK)].map((b) => SIGNS[b % SIGNS.length]!).join('');
};
const grouped = (text: string): string => text.match(new RegExp(`.{1,${GROUP}}`, 'g'))!.join('-');

/** Un code neuf, tel qu'on le montre : sept groupes de quatre signes. */
export function drawInvitationCode(): string {
  const drawn = Array.from({ length: DRAWN }, () => SIGNS[randomInt(SIGNS.length)]!).join('');
  return grouped(drawn + checkOf(drawn));
}

/**
 * Code recopié ou collé, remis sous sa forme exacte : casse, espaces et tirets ne comptent pas ; O se lit 0, I et L se lisent 1. Une faute de frappe
 * est dite ici, avant toute recherche.
 */
export function readInvitationCode(typed: string): string {
  const text = typed.toUpperCase().replace(/[\s\-‐-―]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  const drawn = text.slice(0, DRAWN);
  if (text.length !== DRAWN + CHECK || [...text].some((c) => !SIGNS.includes(c)) || checkOf(drawn) !== text.slice(DRAWN)) {
    throw new PosError('VALIDATION', 'Ce code d’invitation n’est pas complet ou contient une faute de frappe. Recopiez-le en entier, ou collez-le depuis le message reçu.', { reason: 'teamCode' });
  }
  return grouped(text);
}

/** Valeur de `bytes` octets tirée du code pour un seul usage. `code` : forme exacte (`readInvitationCode`). */
export const fromCode = (code: string, use: string, bytes = 32): Buffer => Buffer.from(hkdfSync('sha256', Buffer.from(code, 'utf8'), Buffer.alloc(0), `project-os/equipe/invitation/${use}/1`, bytes));

/** Mots à comparer de vive voix, tirés de l'échange entier : trois parmi 2 048. */
export function controlWords(transcript: Uint8Array): string {
  const digest = createHash('sha256').update('project-os/equipe/mot-de-controle/1').update(transcript).digest();
  return [0, 2, 4].map((at) => RECOVERY_WORDS[digest.readUInt16BE(at) % RECOVERY_WORDS.length]!).join(' · ');
}
