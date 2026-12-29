/**
 * Fichier de réglages de ChatGPT sur ce poste (D-742) : `config.toml`, dans `.codex` du dossier personnel, ou dans le dossier que `CODEX_HOME` désigne,
 * comme ChatGPT le lit lui-même. Écrit seulement sur le geste de la personne. Un dossier absent, un raccourci ou un fichier illisible : rien n'est écrit.
 */
import { existsSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { PosError } from '../../../../core/contracts/errors';
import { withCodexBlock, withNewCode, withoutCodexBlock, type ConfigRefusal } from '../../../../core/providers/reading/codex-config';
import { readBoundedFile } from '../../../util/bounded-file';
import { writePrivateFileDurable } from '../../../util/files';
import { isNetworkPath } from '../../../util/paths';

const FILE_MAX = 1024 * 1024;
const BY_HAND = 'Choisissez « Copier le texte » et ajoutez-le vous-même.';
const REFUSALS: Readonly<Record<ConfigRefusal, string>> = {
  marks: `Le passage de Project OS a été modifié dans les réglages de ChatGPT. Retirez-le vous-même, puis recommencez.`,
  taken: `Les réglages de ChatGPT parlent déjà de « project_os ». Rien n’a été écrit. Retirez ces lignes, puis recommencez.`,
  inline: `Les réglages de ChatGPT sont écrits d’une façon que Project OS ne complète pas. Rien n’a été écrit. ${BY_HAND}`,
};

function folder(): string {
  const set = process.env.CODEX_HOME;
  return set && isAbsolute(set) && !isNetworkPath(set) ? set : join(homedir(), '.codex');
}
const isPlain = (path: string, kind: 'isFile' | 'isDirectory'): boolean => {
  try {
    return lstatSync(path)[kind]();
  } catch {
    return false;
  }
};

export const chatGptFound = (): boolean => isPlain(folder(), 'isDirectory');

/** Texte du fichier ; `''` s'il n'existe pas encore. */
function current(file: string): string {
  if (!existsSync(file) && !isPlain(file, 'isFile')) {
    // Raccourci cassé : `existsSync` le dit absent, mais écrire le suivrait ou le remplacerait.
    try {
      lstatSync(file);
    } catch {
      return '';
    }
  }
  if (!isPlain(file, 'isFile')) throw new PosError('VALIDATION', `Les réglages de ChatGPT sont un raccourci. Rien n’a été écrit. ${BY_HAND}`);
  try {
    // `ignoreBOM` : la marque de début est gardée telle quelle.
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readBoundedFile(file, FILE_MAX, 'Le fichier de réglages de ChatGPT', { noFollow: true }));
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('VALIDATION', `Les réglages de ChatGPT ne se lisent pas. Rien n’a été écrit. ${BY_HAND}`);
  }
}

/** `read` : le texte sur lequel `text` est fait. ChatGPT a écrit entre-temps : son écriture n'est pas perdue. */
function write(file: string, read: string, text: string): void {
  if (current(file) !== read) throw new PosError('CONFLICT', 'ChatGPT vient de changer ses réglages. Recommencez.');
  try {
    writePrivateFileDurable(file, text);
  } catch {
    throw new PosError('CONFLICT', `Les réglages de ChatGPT n’ont pas pu être écrits. ${BY_HAND}`);
  }
}

export function addToChatGpt(port: number, code: string): string {
  if (!chatGptFound()) throw new PosError('NOT_FOUND', 'ChatGPT n’a pas encore de réglages sur ce poste. Installez son application, ouvrez-la une fois, puis recommencez.');
  const file = join(folder(), 'config.toml');
  const read = current(file);
  const next = withCodexBlock(read, port, code);
  if ('refusal' in next) throw new PosError('CONFLICT', REFUSALS[next.refusal]);
  write(file, read, next.text);
  return file;
}

/** ChatGPT peut écrire ce fichier au même moment. */
const RENEW_TRIES = 3;
/** Change le code dans le passage déjà présent. `absent` : il n'y est plus ; `failed` : le fichier n'a pas pu être lu ou écrit. */
export function renewInChatGpt(port: number, code: string): 'done' | 'absent' | 'failed' {
  for (let i = 0; i < RENEW_TRIES; i += 1) {
    try {
      if (!chatGptFound()) return 'absent';
      const file = join(folder(), 'config.toml');
      const read = current(file);
      const next = withNewCode(read, port, code);
      if (next === null) return 'absent';
      write(file, read, next);
      return 'done';
    } catch {
      // Nouvel essai.
    }
  }
  return 'failed';
}

/** Retire le passage qui mène à cette adresse, s'il y est ; celui d'un autre Espace de travail reste. Faux : il a pu rester. */
export function removeFromChatGpt(port: number): boolean {
  try {
    if (!chatGptFound()) return !existsSync(folder());
    const file = join(folder(), 'config.toml');
    const read = current(file);
    const rest = withoutCodexBlock(read);
    if ('refusal' in rest) return false;
    if (rest.port === port) write(file, read, rest.text);
    return true;
  } catch {
    return false;
  }
}
