/**
 * Texte des pièces jointes des cartes et des réunions pour la recherche plein texte (audit FUN-09, D-322, seconde tranche).
 *
 * Le texte d'une pièce jointe n'est gardé nulle part dans l'espace : il est lu **en mémoire** par la session, en tâche de fond, un
 * fichier à la fois, et retenu par empreinte (une même pièce jointe à deux cartes n'est lue qu'une fois). Tant qu'il n'est pas lu,
 * la pièce est trouvée par son nom seulement ; une fois lu, l'index relit les pièces de cette empreinte (`text-index.ts`).
 *
 * Lecture prudente : chemin **dérivé** de la ligne (jamais un chemin reçu tel quel), fichier ordinaire seulement (aucun lien suivi),
 * taille bornée, empreinte relue égale à celle de la ligne (un fichier remplacé n'est pas lu). Formats : PDF (processus séparé,
 * `util/pdf-text.ts`), formats lus par le module Documents (Word, Excel, PowerPoint, OpenDocument, RTF, courriels, Visio…), texte
 * brut (`.txt`, `.md`, `.csv`). Tout autre format, ou toute lecture qui échoue : nom seulement, jamais une erreur.
 */
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { readPdfText } from '../../util/pdf-text';
import { adapterFor } from '../documents/adapters';
import { readerFor } from '../documents/readers';

/** Taille au-delà de laquelle une pièce jointe n'est pas lue (même capacité que les lecteurs de documents). */
export const ATTACHMENT_TEXT_MAX_BYTES = 50 * 1024 * 1024;
/** Texte gardé au plus par pièce (signes) : au-delà, seul le début est cherché. */
const TEXT_MAX = 5_000_000;
const PLAIN = new Set(['.txt', '.md', '.csv']);

export interface AttachmentRef {
  kind: 'cardfile' | 'meetingfile';
  id: string;
  /** Carte ou réunion. */
  itemId: string;
  fileName: string;
  relativePath: string;
  sha256: string;
}

/** Chemin relatif attendu d'une pièce, ou `null` si la ligne n'a pas la forme de celles de l'application. */
export function derivedPath(ref: AttachmentRef): string | null {
  if (!UUID_PATTERN.test(ref.itemId) || !UUID_PATTERN.test(ref.id)) return null;
  if (ref.fileName === '' || /[\\/]|\.\./.test(ref.fileName)) return null;
  if (ref.kind === 'cardfile') {
    const expected = `files/cards/${ref.itemId}/${ref.id}-${ref.fileName}`;
    return ref.relativePath === expected ? expected : null;
  }
  const prefix = `files/meetings/${ref.itemId}/`;
  const rest = ref.relativePath.startsWith(prefix) ? ref.relativePath.slice(prefix.length) : null;
  return rest !== null && rest !== '' && !rest.split('/').some((s) => s === '' || s === '.' || s === '..') ? ref.relativePath : null;
}

/** Texte d'une pièce jointe de l'espace `directory`, `''` si rien n'est lisible. */
export async function readAttachmentText(directory: string, ref: AttachmentRef): Promise<string> {
  const relative = derivedPath(ref);
  if (!relative) return '';
  const path = join(directory, ...relative.split('/'));
  try {
    const st = lstatSync(path);
    if (!st.isFile() || st.size > ATTACHMENT_TEXT_MAX_BYTES) return '';
    const bytes = readFileSync(path);
    if (createHash('sha256').update(bytes).digest('hex') !== ref.sha256) return '';
    const ext = extname(ref.fileName).toLowerCase();
    let text: string;
    if (ext === '.pdf') text = (await readPdfText(path)).text;
    else if (PLAIN.has(ext)) text = bytes.toString('utf8');
    else {
      const reader = readerFor(ref.fileName);
      if (reader && extname(path).toLowerCase() === ext) text = reader.paragraphs(path).filter((t) => t.trim() !== '').join('\n');
      else if (extname(path).toLowerCase() === ext) text = adapterFor(ref.fileName).read(path).text;
      else text = '';
    }
    return text.length > TEXT_MAX ? text.slice(0, TEXT_MAX) : text;
  } catch {
    return '';
  }
}

/**
 * Textes lus des pièces jointes de la session, par empreinte, et file des lectures à faire (une à la fois, en tâche de fond).
 * `onRead` est appelé après chaque lecture (l'index relit alors les pièces de cette empreinte).
 */
export class AttachmentTexts {
  private readonly texts = new Map<string, string>();
  private readonly queue = new Map<string, AttachmentRef>();
  private running: Promise<void> | null = null;
  onRead: ((sha256: string) => void) | null = null;

  constructor(private readonly directory: () => string) {}

  /** Texte lu de cette empreinte, ou `null` s'il ne l'est pas encore. */
  text(sha256: string): string | null {
    return this.texts.get(sha256) ?? null;
  }

  /** Demande la lecture d'une pièce (sans effet si son empreinte est lue ou déjà demandée). */
  request(ref: AttachmentRef): void {
    if (this.texts.has(ref.sha256) || this.queue.has(ref.sha256)) return;
    this.queue.set(ref.sha256, ref);
    this.running ??= this.drain();
  }

  /** Fin des lectures demandées jusqu'ici (essais, préparation). */
  async settled(): Promise<void> {
    while (this.running) await this.running;
  }

  private async drain(): Promise<void> {
    try {
      for (;;) {
        const next = this.queue.values().next();
        if (next.done) return;
        const ref = next.value;
        let text = '';
        try {
          text = await readAttachmentText(this.directory(), ref);
        } catch {
          text = '';
        }
        this.queue.delete(ref.sha256);
        this.texts.set(ref.sha256, text);
        try {
          this.onRead?.(ref.sha256);
        } catch {
          // l'index sera relu à la recherche suivante
        }
      }
    } finally {
      this.running = null;
    }
  }
}
