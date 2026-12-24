/**
 * Ce qu'un dossier montré contient d'un projet : ses copies, relues et comparées entre elles et à ce qui est ici. Une copie dont l'état est
 * contenu dans une autre, ou dans l'historique d'ici, n'apprend rien et n'est pas montrée. Aucune écriture.
 */
import type { FolderStranger } from '../../../core/contracts/project-copy';
import { PROJECT_COPY_LIMITS, parseProjectCopyName } from '../../../core/contracts/project-copy';
import type { ProjectFileHeader } from '../../../core/contracts/project-file';
import { signatureMemberSchema, type SignerJudgement } from '../../../core/contracts/project-signature';
import { displayText } from '../../../core/domain/project-file';
import { shortFingerprint } from '../../../core/domain/project-signature';
import type { ReadFile } from '../projectfile/read';
import { openProjectCopy, type CopyJudge } from './copy';
import type { ProjectKeyring } from './key-file';
import { isTooNew, isUnbelievable, rereadCopy, sealedHeaderOf } from './reread';
import { sealedMaxBytes } from './sealed-file';
import type { AppDir } from './store';

/** En-têtes lus au plus, puis copies lues en entier : quelqu'un peut en avoir déposé des milliers. */
const HEADERS_MAX = 200;
const WHOLE_MAX = 6;

export interface SeenCopy {
  fileId: string;
  name: string;
  header: ProjectFileHeader;
  signer: SignerJudgement;
}

export interface Survey<T> {
  strangers: FolderStranger[];
  /** Copies qui portent un état inconnu ici, de la plus récente à la plus ancienne, avec ce que `use` en a tiré. */
  found: { copy: SeenCopy; result: T }[];
  /** Copies qui s'arrêtent au dernier événement d'ici. */
  current: SeenCopy[];
  /** Postes qui ont posé une copie de ce dossier. */
  tags: string[];
  unreadable: number;
  /** Copies faites avec une version plus récente de Project OS. */
  newer: number;
  /** Copies de ce dossier fermées avec une clé que ce trousseau n'a pas. */
  otherKey: number;
  more: boolean;
}

export interface SurveyInput<T> {
  dir: AppDir;
  ring: ProjectKeyring;
  judge: CopyJudge;
  accepted: ReadonlySet<string>;
  /** Historique d'ici. */
  local: ReadonlySet<string>;
  /** Dernier événement d'ici ; `null` : projet inconnu ici. */
  head: string | null;
  /** Suites qui ne se reprennent plus : leurs copies n'ont pas encore quitté le dossier. */
  dropped: ReadonlySet<string>;
  /** Travail sur une copie lue en entier ; le contenu n'est pas gardé après lui. */
  use: (read: ReadFile, copy: SeenCopy) => Promise<T>;
}

/** Clé publique du signataire d'une copie, dont la signature a déjà été contrôlée. */
export const publicKeyOf = (copy: SeenCopy): string | null => signatureMemberSchema.safeParse(copy.header.signature).data?.publicKey ?? null;

/** `null` : la copie ne peut pas être crue. Un dossier muet reste une erreur. */
async function believed<T>(work: () => Promise<T | null>, onTooNew: () => void = () => undefined): Promise<T | null> {
  try {
    return await work();
  } catch (e) {
    if (!isUnbelievable(e)) throw e;
    if (isTooNew(e)) onTooNew();
    return null;
  }
}

/** Copie entière, déchiffrée et lue ; `null` : abîmée ou partie entre-temps. */
export function readWhole(dir: AppDir, ring: ProjectKeyring, judge: CopyJudge, copy: SeenCopy): Promise<ReadFile | null> {
  return believed(async () => {
    const bytes = await dir.read(copy.name, sealedMaxBytes(PROJECT_COPY_LIMITS.fileBytes), async (parts) => {
      const chunks: Buffer[] = [];
      for await (const part of parts) chunks.push(part);
      return Buffer.concat(chunks);
    });
    return bytes === null ? null : openProjectCopy(bytes, ring, judge, copy.signer.fingerprint ?? undefined);
  });
}

export const eventsOf = (read: ReadFile): Set<string> => {
  const tables = (read.bodyValue as { tables?: { name?: unknown; columns?: unknown[]; rows?: unknown[][] }[] } | null)?.tables;
  const events = Array.isArray(tables) ? tables.find((t) => t.name === 'events') : undefined;
  const at = events?.columns?.indexOf('id') ?? -1;
  return new Set(at < 0 ? [] : (events?.rows ?? []).map((r) => String(r[at])));
};

export async function surveyCopies<T>(input: SurveyInput<T>): Promise<Survey<T>> {
  const { dir, ring, judge, accepted, local, head } = input;
  const listed = await dir.list();
  const names = listed.names.flatMap((name) => {
    const parsed = parseProjectCopyName(name);
    return parsed ? [{ name, ...parsed }] : [];
  });
  const out: Survey<T> = { strangers: [], found: [], current: [], tags: [], unreadable: 0, newer: 0, otherKey: 0, more: listed.more || names.length > HEADERS_MAX };
  const tags = new Set<string>();
  const heads: SeenCopy[] = [];
  for (const { name, fileId, stationTag } of names.slice(0, HEADERS_MAX)) {
    let tooNew = false;
    const read = await believed(() => rereadCopy(dir, name, ring, false), () => (tooNew = true));
    if (tooNew) {
      out.newer += 1;
      continue;
    }
    if (read === null) {
      // Laissée par un ancien rattachement de ce dossier, sous une autre clé : elle n'est pas abîmée.
      const line = await believed(() => sealedHeaderOf(dir, name));
      if (line?.folderId === ring.folderId && !ring.has(line.keyId)) out.otherKey += 1;
      else if (line === null || line.folderId === ring.folderId) out.unreadable += 1;
      continue;
    }
    if (read.sealed.id !== fileId) {
      out.unreadable += 1;
      continue;
    }
    tags.add(stationTag);
    heads.push({ fileId, name, header: read.header, signer: judge(read.header) });
  }
  out.tags = [...tags];

  const headOf = (c: SeenCopy): string => c.header.history.head?.eventId ?? '';
  const contents: { fileId: string; events: ReadonlySet<string> }[] = [];
  let whole = 0;
  for (const copy of heads.sort((a, b) => b.header.createdAt.localeCompare(a.header.createdAt))) {
    const id = headOf(copy);
    if (id === head) out.current.push(copy);
    if (id === '' || local.has(id) || input.dropped.has(id) || contents.some((c) => c.events.has(id))) continue;
    const { state, fingerprint } = copy.signer;
    if (state === 'unknown' && fingerprint !== null && !accepted.has(fingerprint)) {
      if (!out.strangers.some((s) => s.fingerprint === fingerprint)) out.strangers.push({ fingerprint, short: shortFingerprint(fingerprint), name: displayText(copy.header.createdBy.name), at: copy.header.createdAt });
      continue;
    }
    if (state !== 'mine' && state !== 'recognized' && state !== 'unknown') {
      out.unreadable += 1;
      continue;
    }
    if (whole === WHOLE_MAX) {
      out.more = true;
      break;
    }
    whole += 1;
    const read = await readWhole(dir, ring, judge, copy);
    if (read === null) {
      out.unreadable += 1;
      continue;
    }
    contents.push({ fileId: copy.fileId, events: eventsOf(read) });
    out.found.push({ copy, result: await input.use(read, copy) });
  }
  // Une horloge en retard fait passer une copie avant celle qui la contient.
  out.found = out.found.filter(({ copy }) => !contents.some((c) => c.fileId !== copy.fileId && c.events.has(headOf(copy))));
  return out;
}
