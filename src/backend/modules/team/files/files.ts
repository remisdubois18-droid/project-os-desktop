/**
 * Fichiers des projets partagés (D-538) : versions de documents, fichiers d'origine, modèles publiés, pièces jointes. Une ligne qui cite un fichier
 * voyage dans un lot ; le fichier, lui, se dépose à côté, chiffré avec la clé de la portée, en morceaux de `PART_BYTES`.
 *
 * Rien n'est noté d'un geste : ce qui est à déposer, à prendre ou à retirer se déduit de ce que la base cite, de ce que cet ordinateur a, et de ce
 * que le transport montre. Un passage coupé n'importe où se reprend au morceau près, un dépôt perdu se refait par qui a le fichier.
 *
 * Un gros fichier ne retient ni les lots ni l'écran : les petits partent avant les lots qui les citent, le reste après, un temps borné par passage.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { TeamFilesLeft } from '../../../../core/contracts/api/team';
import { SHA256_HEX } from '../../../../core/contracts/capture';
import { PosError } from '../../../../core/contracts/errors';
import { TeamTransportError, type TeamScope, type TeamTransport } from '../../../../core/contracts/team';
import { attachmentRefusal, isAttachmentPath } from '../../../../core/domain/team-files';
import { sharedFolders, wentSilent } from '../../../shared/folders';
import type { GestureResult } from '../../../shared/gestures';
import { locationOf } from '../../../shared/location';
import { INTERNET_ZONE, writeZoneMark } from '../../../util/zone-mark';
import { relationOf } from '../../../util/folder-relation';
import { DOCUMENT_USES, originalContents } from '../../../workspace/document-contents';
import { documentsFolderOf, insideWorkspace, resolveDocumentPath } from '../../../workspace/integrity';
import { citeTaken, keepContent } from '../../../workspace/keep-content';
import { isAltered, isUnreadable, keptContentsOf, type KeptContents } from '../../../workspace/kept-contents';
import { folderFileName, projectFoldersOf } from '../../../workspace/project-folders';
import type { WorkspaceSession } from '../../../workspace/session';
import type { FilesPort } from '../../types';
import { closeContent, contentName, openContent, type ContentPlace } from '../keys/content';
import type { ScopeKey } from '../keys/scope-keys';
import { isOneDevice } from '../transport/folder/causes';
import type { InBase } from '../transport/ledger';
import { FileReceipts, RECEIPT_TIMES, receiptMark, receiptNames, type HeldByOthers } from './receipts';
import { forgetUncited, isKnown, noteKnown, noteOurs } from './provenance';
import { blocksOf, digestOf, isOnDisk, removeIfSame, removePrivate, sizeOnDisk, writePart } from './own-disk';

/** Réglages ; les essais les raccourcissent. */
export const FILE_TIMES = {
  /** Avant les lots : seulement les fichiers d'au plus cette taille, et ce temps-là. */
  smallBytes: 4 * 1024 * 1024,
  beforeMs: 8_000,
  /** Après les lots, par passage ; la suite au passage d'après. */
  afterMs: 20_000,
  /** Tout revoir, même si rien n'a bougé ici : le transport a pu perdre des fichiers. */
  againMs: 3600_000,
  /** Fichier déposé qui ne se lit pas : avant de le reprendre en entier. */
  unreadableMs: 30 * 60_000,
  /** Fichier que plus rien ne cite, sans effacement définitif : son dépôt reste ce temps-là. */
  uncitedMs: 30 * 24 * 3600_000,
};
export const PART_BYTES = 8 * 1024 * 1024;
/** 64 Go : au-delà, une taille reçue n'est pas crue. */
const PARTS_MAX = 8192;

/** Portée suivie ici, et de quoi fermer et ouvrir ses fichiers. */
export interface FileScope {
  key: string;
  scope: TeamScope;
  project: string | null;
  teamId: string;
  /** Clé en service ; `null` : pas encore remise, rien ne se dépose. */
  current: ScopeKey | null;
  /** Toutes celles que cet ordinateur tient. */
  keys: readonly ScopeKey[];
  /** Cet ordinateur, et les autres qui lisent cette portée. */
  self: string;
  others: readonly string[];
}

interface Attachment {
  rel: string;
  itemId: string;
  fileName: string;
}
interface Wanted {
  sha256: string;
  size: number;
  owners: string[];
  /** Où un poste range ce fichier en clair, quand il n'est pas dans le magasin. */
  clear: { rel: string; versionId?: string }[];
  attachments: Attachment[];
  /** Seulement d'anciennes versions de documents : une plus récente les a remplacées. */
  isOld: boolean;
}
interface Followed extends FileScope {
  files: Wanted[];
}

class OutOfTime extends Error {}

export class TeamFiles {
  /** Ce que la base citait au dernier passage mené au bout. */
  private settled = '';
  private settledAt = 0;
  /** Contenus vus dans le magasin pendant ce passage, et leur taille : entre deux, l'un d'eux peut être effacé. */
  private readonly here = new Map<string, number>();
  /** Fichiers en clair hors du magasin, et où les lire. */
  private readonly clear = new Map<string, string>();
  /** Cherchés, par projet : une ligne fausse d'un projet ne cache pas le fichier d'un autre. */
  private readonly sought = new Set<string>();
  /** Ce que la base citait au dernier `before` mené au bout. */
  private sent = '';
  /** Fichiers en clair dont le dossier ne répond pas pendant ce passage : ni absents, ni à reprendre de l'équipe. */
  private readonly away = new Set<string>();
  /** Morceaux déposés ou pris pendant ce passage. */
  private moved = 0;
  private readonly posed = new Set<string>();
  /** Fichiers déposés illisibles, par projet : quand les reprendre. */
  private readonly unreadable = new Map<string, number>();
  /** Listes de morceaux qui n'ont pas donné le fichier, par fichier et par clé. */
  private readonly badLists = new Map<string, Set<string>>();
  /** Dépôts refaits à la demande depuis l'ouverture : combien de morceaux, puis la liste, l'ont été. */
  private readonly redone = new Map<string, number>();
  private readonly receipts = new FileReceipts();
  /** Anciennes versions que chacun a, à ce passage : elles n'ont plus à rester à l'endroit des échanges. */
  private readonly idle = new Set<string>();
  /** Anciennes versions sur lesquelles rien ne se fait à ce passage : une liste ne se lit pas, ou c'est le tour d'un autre. */
  private readonly calm = new Set<string>();
  /** Anciennes versions absentes de l'endroit des échanges : depuis quand cet ordinateur le voit. */
  private readonly absentSince = new Map<string, number>();
  private left: TeamFilesLeft = { toSend: 0, toReceive: 0, expected: 0 };

  constructor(
    private readonly s: WorkspaceSession,
    private readonly port: Pick<FilesPort, 'materialize' | 'lend'>,
    private readonly scopes: () => FileScope[],
  ) {}

  /** Le transport a changé ou perdu des choses : tout est à revoir. */
  recheck(): void {
    this.settled = this.sent = '';
  }

  /** Noms des listes de ces ordinateurs (`receipts.ts`). */
  receiptNames(devices: readonly string[]): string[] {
    return this.scopes().flatMap((scope) => receiptNames(scope, devices));
  }

  /** Ce qui restait à la fin du dernier passage ; `null` : rien. */
  remaining(): TeamFilesLeft | null {
    const { toSend, toReceive, expected } = this.left;
    return toSend + toReceive + expected === 0 ? null : this.left;
  }

  /* ---------------------------------------------------------------- Ce que la base cite */

  private look(): { scopes: Followed[]; token: string } {
    const scopes = this.scopes().map((scope): Followed => ({ ...scope, files: this.citedIn(scope) }));
    const print = createHash('sha256');
    for (const { key, current, keys, others, files } of scopes) print.update(JSON.stringify([key, current?.keyId, keys.length, others, files.map((f) => [f.isOld, f.sha256, f.size, f.owners, f.attachments.map((a) => a.rel)])]));
    print.update(JSON.stringify(this.leftBehind(scopes)));
    return { scopes, token: print.digest('hex') };
  }

  private citedIn({ key, project }: FileScope): Wanted[] {
    const { db } = this.s;
    const out = new Map<string, Wanted>();
    const add = (sha256: unknown, size: unknown, owner: string, isOld = false): Wanted | null => {
      if (typeof sha256 !== 'string' || !SHA256_HEX.test(sha256) || !Number.isSafeInteger(size) || (size as number) < 0 || partsOf(size as number) > PARTS_MAX) return null;
      // Une ligne à la taille fausse ne cache pas le vrai fichier.
      const at = sizedKey({ sha256, size: size as number });
      let found = out.get(at);
      if (!found) out.set(at, (found = { sha256, size: size as number, owners: [], clear: [], attachments: [], isOld: true }));
      found.owners.push(owner);
      // Un même contenu sert parfois aussi ailleurs.
      found.isOld &&= isOld;
      return found;
    };
    type Version = { id: string; sha256: string; size: number; rel: string; old?: number };
    const OLD = 'EXISTS (SELECT 1 FROM document_versions n WHERE n.document_id = v.document_id AND n.version > v.version) AS old';
    if (project === null) {
      if (key !== 'team') return [];
      for (const v of db.all<Version>("SELECT id, sha256, size, relative_path AS rel FROM document_template_versions WHERE status = 'published' ORDER BY id")) add(v.sha256, v.size, v.id)?.clear.push({ rel: v.rel });
      return [...out.values()];
    }
    for (const v of db.all<Version>(`SELECT v.id, v.sha256, v.size, v.relative_path AS rel, ${OLD} FROM document_versions v WHERE v.project_id = ? ORDER BY v.id`, project)) add(v.sha256, v.size, v.id, v.old === 1)?.clear.push({ rel: v.rel });
    for (const o of db.all<Version>(`SELECT v.id, c.sha256, c.size, ${OLD} FROM stored_contents c JOIN document_versions v ON v.id = c.owner_id WHERE c.use = ? AND v.project_id = ? ORDER BY v.id`, DOCUMENT_USES.original, project)) add(o.sha256, o.size, o.id, o.old === 1)?.clear.push({ rel: '', versionId: o.id });
    for (const [table, owner, kind] of [['card_files', 'item_id', 'cards'], ['meeting_attachments', 'meeting_id', 'meetings']] as const) {
      for (const a of db.all<Version & { item: string; name: string }>(`SELECT id, sha256, size, relative_path AS rel, ${owner} AS item, file_name AS name FROM ${table} WHERE project_id = ? ORDER BY id`, project)) {
        const found = add(a.sha256, a.size, a.id);
        // Jamais écrite : l'écran dit pourquoi, d'après la même règle (`absentAttachment`).
        if (!found || attachmentRefusal(kind, { id: a.id, owner: a.item, name: a.name, rel: a.rel }) !== null) continue;
        found.clear.push({ rel: a.rel });
        found.attachments.push({ rel: a.rel, itemId: a.item, fileName: a.name });
      }
    }
    return [...out.values()];
  }

  private contents(): KeptContents {
    return keptContentsOf(this.s.db)!;
  }
  private isHere(file: Wanted): boolean {
    const { sha256 } = file;
    if (this.here.has(sha256)) return true;
    const found = this.contents().find(sha256);
    if (found === null) return this.clear.has(sizedKey(file));
    this.here.set(sha256, found.size);
    return true;
  }

  /** Tout ce que la base d'ici cite encore, dans un projet partagé ou non. */
  private cited(): Set<string> {
    return new Set(this.s.db.all<{ sha256: string }>('SELECT sha256 FROM stored_contents UNION SELECT sha256 FROM card_files UNION SELECT sha256 FROM meeting_attachments').map((r) => r.sha256));
  }
  /** Dépôts d'ici dans un projet qui n'est plus partagé avec cet ordinateur ; `erased` : la copie d'ici a été effacée pour de bon. */
  private leftBehind(scopes: readonly Followed[]): { scope: string; content: string; erased: boolean }[] {
    const followed = new Set(scopes.map((x) => x.key));
    const left = this.s.db
      .all<{ scope: string; content: string }>('SELECT DISTINCT f.scope, f.content FROM team_files_sent f JOIN team_scopes s ON s.scope = f.scope WHERE s.closed_at IS NOT NULL ORDER BY f.scope, f.content')
      .filter((f) => !followed.has(f.scope));
    if (left.length === 0) return [];
    const cited = this.cited();
    return left.map((f) => ({ ...f, erased: !cited.has(f.content) }));
  }

  /* ---------------------------------------------------------------- Un passage */

  /** Avant les lots : les petits fichiers qu'ils citent. Ce qui échoue ici se refait dans `after`, qui dit la panne. */
  async before(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    try {
      await this.pass(transport, signal, local, { small: true, until: Date.now() + FILE_TIMES.beforeMs });
    } catch {
      signal.throwIfAborted();
    }
  }

  /** Rend vrai s'il reste à faire tout de suite ; `later` : un fichier manque, et personne ne l'a encore déposé. */
  async after(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<{ more: boolean; later: boolean }> {
    return this.pass(transport, signal, local, { small: false, until: Date.now() + FILE_TIMES.afterMs });
  }

  private async pass(transport: TeamTransport, signal: AbortSignal, local: InBase, how: { small: boolean; until: number }): Promise<{ more: boolean; later: boolean }> {
    const DONE = { more: false, later: false };
    let seen = await local(() => this.look());
    if (seen.token === (how.small ? this.sent : '') || (seen.token === this.settled && Date.now() - this.settledAt < FILE_TIMES.againMs)) return DONE;
    this.here.clear();
    this.idle.clear();
    this.calm.clear();
    this.moved = 0;
    await this.findClear(seen.scopes, signal);
    seen = await local(() => {
      this.s.tx(() => noteOurs(this.s.db));
      return this.look();
    });
    let later = false;
    let refused: unknown = null;
    let isOver = false;
    const left: TeamFilesLeft = { toSend: 0, toReceive: 0, expected: 0 };
    for (const scope of seen.scopes) {
      if (scope.files.length === 0) continue;
      const sizes = new Map((await transport.listBlobs(scope.key, 'file', signal)).map((b) => [b.name, b.size]));
      const there = new Set(sizes.keys());
      const others = scope.files.some((f) => f.isOld) ? await this.receipts.others(transport, signal, scope, sizes) : null;
      for (const file of [...scope.files].sort((a, b) => a.size - b.size)) {
        if (how.small && file.size > FILE_TIMES.smallBytes) break;
        // Un fichier au moins par passage, même sur un réseau très lent.
        isOver ||= this.moved > 0 && Date.now() > how.until;
        let isLost = false;
        if (!isOver) {
          try {
            const isSettled = await this.settle(transport, signal, local, scope, file, there, how, others);
            if (!how.small && !(await this.poseAttachments(scope, file, signal, local))) later = true;
            if (isSettled) continue;
            later = true;
          } catch (e) {
            if (e instanceof OutOfTime) isOver = true;
            else {
              // Le dépôt d'un seul ordinateur, ou un seul fichier d'ici : les autres continuent.
              isLost = isAltered(e) || isUnreadable(e) || (e instanceof TeamTransportError && e.reason === 'damaged');
              if (!isOneDevice(e) && !isLost) throw e;
              if (isOneDevice(e)) refused ??= e;
              later = true;
            }
          }
        }
        if (how.small) {
          if (isOver) return { more: true, later: false };
          continue;
        }
        // Le temps passé, ce qui reste se compte quand même : l'écran ne dit pas « à jour » d'un fichier qu'il n'a pas regardé.
        const rest = isLost ? 'expected' : await local(() => this.restOf(scope, file, there));
        if (rest !== null) left[rest] += 1;
      }
      if (!how.small) await this.tellHeld(transport, signal, local, scope, sizes);
    }
    if (how.small) {
      this.sent = seen.token;
      return DONE;
    }
    this.left = left;
    if (isOver) return { more: true, later: false };
    await this.removeGone(local);
    await this.clean(transport, signal, local, seen.scopes);
    if (refused !== null) throw refused;
    if (!later) [this.settled, this.settledAt] = [seen.token, Date.now()];
    return { more: false, later };
  }

  /** Pour l'écran : ce qu'il reste à faire de ce fichier. `null` : rien, ou une ligne qui n'en désigne aucun. */
  private restOf(scope: Followed, file: Wanted, there: ReadonlySet<string>): keyof TeamFilesLeft | null {
    const isDeposited = whereIs(scope, file, there).length > 0;
    if (this.idle.has(`${scope.key} ${file.sha256}`) || this.calm.has(`${scope.key} ${file.sha256}`)) return null;
    const isOurs = isKnown(this.s.db, scope.project, file.sha256) && (this.isHere(file) || this.away.has(file.sha256));
    if (isOurs) return isDeposited || (this.here.get(file.sha256) ?? file.size) !== file.size ? null : 'toSend';
    return isDeposited && Date.now() >= (this.unreadable.get(inScope(scope, file)) ?? 0) ? 'toReceive' : 'expected';
  }

  /** Un fichier : le déposer, le prendre, ou rien. Faux : il manque quelque part, ou il n'est pas encore à cette place. */
  private async settle(transport: TeamTransport, signal: AbortSignal, local: InBase, scope: Followed, file: Wanted, there: Set<string>, how: { small: boolean; until: number }, others: HeldByOthers | null): Promise<boolean> {
    if (this.away.has(file.sha256)) return false;
    const places = whereIs(scope, file, there);
    const isAsked = scope.keys.some((k) => there.has(unreadableName(scope, file, k.key)));
    if (this.isHere(file) && (await local(() => isKnown(this.s.db, scope.project, file.sha256)))) {
      // La taille annoncée n'est pas la sienne : cette ligne ne désigne aucun fichier.
      if ((this.here.get(file.sha256) ?? file.size) !== file.size) return true;
      if (file.isOld && others !== null) {
        const at = `${scope.key} ${file.sha256}`;
        // Sans copie sûre ici, ou demandée par quelqu'un, elle reste ou revient.
        const state = isAsked || !this.contents().holds(file.sha256) ? 'missing' : others.state(file.sha256);
        if (state === 'all') {
          // Rien à déposer, et ce qui l'est pourra partir (`clean`).
          this.idle.add(at);
          this.absentSince.delete(inScope(scope, file));
          await local(() => this.noteIdle(scope, file, places));
          return true;
        }
        if (state === 'unsure') {
          this.calm.add(at);
          return false;
        }
        // Retirée, puis attendue par quelqu'un : un seul la redépose, les autres s'il ne le fait pas.
        if (this.absentFor(scope, file, places.length === 0) < (places.length === 0 ? others.rank(file.sha256) * RECEIPT_TIMES.turnMs : 0)) {
          this.calm.add(at);
          return false;
        }
      }
      await this.share(signal, local, scope, file);
      return this.deposit(transport, signal, local, scope, file, there, places[0] ?? null, how.until);
    }
    // Personne ne sait peut-être qu'il manque ici : les listes de ce que chacun a peuvent être fausses ou en retard.
    if (!how.small && this.absentFor(scope, file, places.length === 0) >= RECEIPT_TIMES.askMs && file.isOld && places.length === 0 && !isAsked && scope.current !== null) await this.ask(transport, signal, local, scope, file, scope.current.key);
    // Un fichier d'ici, mis dans ce projet par quelqu'un d'autre, se traite comme un fichier absent : le prendre prouve qu'il l'a.
    if (how.small || places.length === 0 || Date.now() < (this.unreadable.get(inScope(scope, file)) ?? 0)) return false;
    // Un faux déposé sous une clé, ou un dépôt qui ne répond pas, ne cache pas le vrai, resté sous une autre.
    let refused: unknown = null;
    const isTaken = async (): Promise<boolean> => {
      for (const place of places) {
        try {
          if (await this.fetch(transport, signal, local, scope, file, place, how.until)) return true;
        } catch (e) {
          if (!isOneDevice(e)) throw e;
          refused ??= e;
        }
      }
      return false;
    };
    if (await isTaken()) return true;
    if (refused === null) {
      // Dossier coupé, ou dépôt retiré, entre la liste et la lecture : rien n'est abîmé. La liste relue refuse si la place ne répond plus, ou le montre.
      const now = new Set((await transport.listBlobs(scope.key, 'file', signal)).map((b) => b.name));
      if (whereIs(scope, file, now).length < places.length) return false;
      if (await isTaken()) return true;
    }
    if (refused !== null) {
      // Il est peut-être bon, là où cet ordinateur ne lit pas : la demande part, et la lecture se refait sans attendre. Une liste écartée pour de faux
      // morceaux redeviendra bonne avec ceux d'un autre.
      this.forgetBadLists(scope, file);
      const { key } = scope.current ?? places[0]!;
      if (!there.has(unreadableName(scope, file, key))) await this.ask(transport, signal, local, scope, file, key);
      throw refused;
    }
    return this.sayUnreadable(transport, signal, local, scope, file, (scope.current ?? places[0]!).key);
  }

  /** Depuis combien de temps cette ancienne version n'est plus déposée nulle part, vu d'ici. */
  private absentFor(scope: Followed, file: Wanted, isAbsent: boolean): number {
    const at = inScope(scope, file);
    if (!file.isOld || !isAbsent) {
      this.absentSince.delete(at);
      return 0;
    }
    const since = this.absentSince.get(at) ?? Date.now();
    this.absentSince.set(at, since);
    return Date.now() - since;
  }
  /**
   * Chacun l'a : le départ de son dépôt se compte à partir de là. Un dépôt d'ici que la base ne connaît pas, porté d'une autre place ou fait avant une
   * sauvegarde remise, se note aussi : seul celui d'ici partira.
   */
  private noteIdle(scope: Followed, file: Wanted, places: readonly ScopeKey[]): void {
    if (places.length > 0 && this.s.db.get('SELECT 1 AS x FROM team_files_sent WHERE scope = ? AND content = ? LIMIT 1', scope.key, file.sha256) === undefined) {
      const of = partsOf(file.size);
      const names = places.flatMap(({ key }) => [...range(of).map((n) => contentName(placeOf(scope, file, n), key)), ...(of > 1 ? [contentName(listPlace(scope, file), key)] : [])]);
      this.s.tx(() => {
        for (const name of names) this.noteSent(scope.key, name, file);
      });
      return;
    }
    this.noteOwners(scope.key, file, true);
  }
  /** Dit aux autres quelles anciennes versions sont gardées ici. Ce mot n'arrête jamais les fichiers. */
  private async tellHeld(transport: TeamTransport, signal: AbortSignal, local: InBase, scope: Followed, there: ReadonlyMap<string, number>): Promise<void> {
    if (scope.project === null) return;
    const held = await local(() => scope.files.filter((f) => f.isOld && this.contents().find(f.sha256)?.size === f.size && isKnown(this.s.db, scope.project, f.sha256)).map((f) => f.sha256));
    try {
      await this.receipts.tell(transport, signal, scope, there, held, (name) =>
        local(() => this.s.tx(() => this.noteSent(scope.key, name, { sha256: receiptMark(scope), owners: [] }))));
    } catch (e) {
      if (!isOneDevice(e)) throw e;
    }
  }

  /**
   * Deux lignes du même contenu, en clair à la place d'une seule : le magasin le donne aux deux. De même un fichier du « Dossier des documents »
   * commun : le nom qu'il y porte suit le numéro de sa version, qui peut changer dès que l'équipe en écrit d'autres.
   */
  private async share(signal: AbortSignal, local: InBase, scope: Followed, file: Wanted): Promise<void> {
    const seen = this.clear.get(sizedKey(file));
    const common = documentsFolderOf(this.s.db);
    if (seen === undefined || this.contents().holds(file.sha256) || (file.clear.length < 2 && !(common !== null && relationOf(seen, common) === 'inside'))) return;
    const target = join(this.contents().privateDir(), `equipe-${file.sha256}`);
    try {
      if ((await this.bring(seen, target, file.size, signal)) !== 'copied' || (await digestOf(target, signal)) !== file.sha256) return;
      const taken = await this.contents().take(target, { stopped: () => this.s.isClosed });
      await local(() => citeTaken(this.s, taken, () => this.s.tx(() => this.arrived(scope, file))));
    } finally {
      await removePrivate(target);
    }
  }

  /* ---------------------------------------------------------------- Déposer */

  /** Faux : aucune clé pour le déposer. */
  private async deposit(transport: TeamTransport, signal: AbortSignal, local: InBase, scope: Followed, file: Wanted, there: Set<string>, place: ScopeKey | null, until: number): Promise<boolean> {
    // Un dépôt d'ici sert aussi une ligne neuve : l'effacer un jour attendra les deux.
    await local(() => this.noteOwners(scope.key, file));
    const key = scope.current;
    if (key === null) return place !== null;
    // Quelqu'un n'a pas pu lire ce qui est là : cet ordinateur redépose le sien, une fois, et toujours sous la clé en service.
    const isAsked = (k: ScopeKey): boolean => there.has(unreadableName(scope, file, k.key));
    const of = partsOf(file.size);
    const at = `${scope.key} ${file.sha256}`;
    const again = isAsked(key) && (this.redone.get(at) ?? 0) <= of;
    if (place !== null && !again && (place.keyId === key.keyId || !scope.keys.some(isAsked))) return true;
    const names = range(of).map((n) => contentName(placeOf(scope, file, n), key.key));
    const list = of > 1 ? contentName(listPlace(scope, file), key.key) : null;
    const missing = new Set(range(of).filter((n) => (again && n >= (this.redone.get(at) ?? 0)) || !there.has(names[n]!)));
    // Noté d'abord : coupé ensuite, ce qui est déposé se retrouve pour être retiré.
    await local(() =>
      this.s.tx(() => {
        for (const name of list === null ? names : [...names, list]) this.noteSent(scope.key, name, file);
      }),
    );
    const put: string[] = [];
    const prints: Buffer[] = [];
    try {
      for await (const { n, bytes } of this.partsHere(file, missing, prints, signal)) {
        if (this.moved > 0 && Date.now() > until) throw new OutOfTime();
        await transport.putBlob({ scope: scope.key, kind: 'file', name: names[n]! }, closeContent(placeOf(scope, file, n), key.key, bytes), signal);
        put.push(names[n]!);
        this.moved += 1;
        there.add(names[n]!);
        if (again) this.redone.set(at, n + 1);
      }
      // La liste des morceaux en dernier : elle dit que le fichier est entier, et lesquels vont ensemble.
      if (list !== null) {
        await transport.putBlob({ scope: scope.key, kind: 'file', name: list }, closeContent(listPlace(scope, file), key.key, Buffer.concat(prints)), signal);
        there.add(list);
      }
      if (again) this.redone.set(at, of + 1);
    } catch (e) {
      // Le fichier d'ici n'est pas ce qu'il devrait être : ce qui en est parti ne servirait à personne.
      if (isAltered(e) || (e instanceof TeamTransportError && e.reason === 'damaged')) for (const name of put) await transport.removeBlob({ scope: scope.key, kind: 'file', name }, signal);
      throw e;
    }
    return true;
  }

  private noteSent(scope: string, name: string, { sha256, owners }: Pick<Wanted, 'sha256' | 'owners'>): void {
    this.s.db.run('INSERT INTO team_files_sent (scope, name, content, owners) VALUES (?, ?, ?, ?) ON CONFLICT (scope, name) DO UPDATE SET owners = excluded.owners, uncited_at = NULL', scope, name, sha256, JSON.stringify(owners));
  }
  /** `isIdle` : sa date de départ court toujours. */
  private noteOwners(scope: string, file: Wanted, isIdle = false): void {
    const { db } = this.s;
    const known = db.get<{ owners: string; uncited_at: string | null }>('SELECT owners, uncited_at FROM team_files_sent WHERE scope = ? AND content = ? LIMIT 1', scope, file.sha256);
    if (!known) return;
    const owners = JSON.stringify([...new Set([...(JSON.parse(known.owners) as string[]), ...file.owners])]);
    if (owners === known.owners && (isIdle || known.uncited_at === null)) return;
    this.s.tx(() => db.run(`UPDATE team_files_sent SET owners = ?${isIdle ? '' : ', uncited_at = NULL'} WHERE scope = ? AND content = ?`, owners, scope, file.sha256));
  }

  /** Les morceaux demandés, lus dans l'ordre ; `prints` reçoit l'empreinte de tous. Le contenu entier est contrôlé avant que le dernier ne soit rendu. */
  private async *partsHere(file: Wanted, wanted: ReadonlySet<number>, prints: Buffer[], signal: AbortSignal): AsyncGenerator<{ n: number; bytes: Buffer }> {
    const last = partsOf(file.size) - 1;
    const hash = createHash('sha256');
    let pending: Buffer[] = [];
    let print = createHash('sha256');
    let held = 0;
    let n = 0;
    const blocks = this.contents().holds(file.sha256) ? this.contents().blocks(file.sha256) : this.clearBlocks(file, signal);
    let left = file.size;
    for await (const block of blocks) {
      left -= block.length;
      // La taille annoncée n'est pas la sienne : il ne servirait à personne.
      if (left < 0) break;
      hash.update(block);
      for (let rest = block; rest.length > 0; ) {
        const some = rest.subarray(0, PART_BYTES - held);
        if (wanted.has(n)) pending.push(Buffer.from(some));
        print.update(some);
        held += some.length;
        rest = rest.subarray(some.length);
        if (held < PART_BYTES || n === last) continue;
        prints.push(print.digest());
        if (wanted.has(n)) yield { n, bytes: Buffer.concat(pending) };
        [pending, held, print] = [[], 0, createHash('sha256')];
        n += 1;
      }
      await breath(signal);
    }
    if (left !== 0 || hash.digest('hex') !== file.sha256) {
      this.clear.delete(sizedKey(file));
      throw new TeamTransportError('damaged', 'Un fichier de cet ordinateur a changé pendant son envoi à l’équipe.');
    }
    prints.push(print.digest());
    if (wanted.has(last)) yield { n: last, bytes: Buffer.concat(pending) };
  }

  /**
   * Avec un « Dossier des documents » commun, des versions ne sont pas dans le magasin ; de même une pièce jointe d'une base d'avant. Leur fichier est
   * cherché une fois par ouverture, à sa taille ; son contenu se contrôle à la lecture.
   */
  private async findClear(scopes: readonly Followed[], signal: AbortSignal): Promise<void> {
    const { db } = this.s;
    this.away.clear();
    let common: boolean | null = null;
    /** Le « Dossier des documents » commun répond : ce qui n'y est pas manque vraiment. */
    const isCommonThere = async (path: string): Promise<boolean> => (common ??= (await sharedFolders.ask(locationOf(path), path, 'lookAtTarget', { path }, { signal })).folder === 'there');
    for (const { key, project, files } of scopes) {
      for (const file of files) {
        if (this.sought.has(inScope({ key }, file)) || this.isHere(file)) continue;
        this.sought.add(inScope({ key }, file));
        const rels = file.clear.flatMap(({ rel, versionId }) => (versionId === undefined ? [rel] : originalContents(db, versionId).map((o) => o.rel)));
        for (const rel of rels) {
          const own = projectFoldersOf(db)?.placeOf(rel) ?? null;
          if (own && project !== null) await projectFoldersOf(db)!.ready(project);
          if (own && projectFoldersOf(db)!.unreachable(own.projectId)) {
            this.setAway(key, file);
            continue;
          }
          for (const path of this.clearPaths(rel)) {
            try {
              const seen = await this.bring(path, join(this.contents().privateDir(), 'equipe-regard'), Math.max(0, file.size - 1), signal);
              const folder = documentsFolderOf(db);
              if (seen === 'absent' && folder !== null && relationOf(path, folder) === 'inside' && !(await isCommonThere(join(folder, 'controle')))) this.setAway(key, file);
              if (seen === 'copied' ? file.size === 0 : typeof seen === 'object' && seen.tooBig === file.size) {
                this.clear.set(sizedKey(file), path);
                this.away.delete(file.sha256);
                break;
              }
            } catch (e) {
              signal.throwIfAborted();
              // Partage coupé : à revoir plus tard, pas une absence.
              if (wentSilent(e)) this.setAway(key, file);
            }
          }
        }
      }
    }
  }
  /** Où ce fichier peut être en clair. Une ligne reçue peut porter un chemin faux : elle ne désigne alors aucun fichier. */
  private clearPaths(rel: string): Set<string> {
    const { db, info } = this.s;
    try {
      return new Set([resolveDocumentPath(db, info.directory, rel), insideWorkspace(info.directory, rel)]);
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return new Set();
    }
  }
  private setAway(key: string, file: Wanted): void {
    this.sought.delete(inScope({ key }, file));
    this.away.add(file.sha256);
  }
  private async bring(path: string, target: string, maxBytes: number, signal: AbortSignal): Promise<GestureResult<'fetchChosen'>> {
    await removePrivate(target);
    return sharedFolders.ask(locationOf(path), path, 'fetchChosen', { path, target, maxBytes }, { signal });
  }
  /** Le fichier est d'abord apporté dans le dossier privé du poste : un partage lent ne retient pas le transport. */
  private async *clearBlocks(file: Wanted, signal: AbortSignal): AsyncGenerator<Buffer> {
    const target = join(this.contents().privateDir(), `equipe-${file.sha256}`);
    try {
      const path = this.clear.get(sizedKey(file));
      if (path && (await this.bring(path, target, file.size, signal)) === 'copied') yield* blocksOf(target);
    } finally {
      await removePrivate(target);
    }
  }

  /* ---------------------------------------------------------------- Prendre */

  /** Faux : ce qui est déposé ne donne pas le fichier. */
  private async fetch(transport: TeamTransport, signal: AbortSignal, local: InBase, scope: Followed, file: Wanted, place: ScopeKey, until: number): Promise<boolean> {
    if (partsOf(file.size) > 1) return this.fetchParts(transport, signal, local, scope, file, place, until);
    const { key } = place;
    // L'empreinte se contrôle sur chaque exemplaire : le faux d'un ordinateur ne cache pas le vrai d'un autre.
    const bytes = await this.read(transport, signal, scope, placeOf(scope, file, 0), key, (b) => b.length === file.size && digest(b).toString('hex') === file.sha256);
    if (bytes === null) return false;
    this.moved += 1;
    await local(() => this.s.tx(() => (keepContent(this.s, file, { bytes }), this.arrived(scope, file))));
    await this.readable(transport, signal, local, scope, file);
    return true;
  }

  /** Chaque ordinateur dépose sa liste de morceaux. Une liste qui ne mène pas au fichier est écartée, et la suivante essayée. */
  private async fetchParts(transport: TeamTransport, signal: AbortSignal, local: InBase, scope: Followed, file: Wanted, { key, keyId }: ScopeKey, until: number): Promise<boolean> {
    const of = partsOf(file.size);
    // Gardées d'un passage à l'autre, tant qu'il reste une clé à essayer : sinon un passage trop court relirait toujours la même.
    const badAt = `${sizedKey(file)} ${keyId}`;
    const bad = this.badLists.get(badAt) ?? new Set<string>();
    this.badLists.set(badAt, bad);
    for (;;) {
      const list = await this.read(transport, signal, scope, listPlace(scope, file), key, (b) => b.length === of * PRINT_BYTES && !bad.has(digest(b).toString('hex')));
      if (list === null) return false;
      const name = digest(list).toString('hex');
      const partial = join(this.contents().privateDir(), `equipe-recu-${name}`);
      // Un morceau après l'autre : ceux d'un passage coupé sont déjà dans le fichier.
      let n = Math.min(Math.floor(sizeOnDisk(partial) / PART_BYTES), of - 1);
      for (; n < of; n++) {
        if (this.moved > 0 && Date.now() > until) throw new OutOfTime();
        const wanted = list.subarray(n * PRINT_BYTES, (n + 1) * PRINT_BYTES);
        const bytes = await this.read(transport, signal, scope, placeOf(scope, file, n), key, (b) => b.length === partSize(file.size, n) && digest(b).equals(wanted));
        if (bytes === null) break;
        await writePart(partial, n * PART_BYTES, bytes);
        this.moved += 1;
      }
      try {
        if (n < of || (await digestOf(partial, signal)) !== file.sha256) {
          bad.add(name);
          continue;
        }
        const taken = await this.contents().take(partial, { stopped: () => this.s.isClosed });
        await local(() => citeTaken(this.s, taken, () => this.s.tx(() => this.arrived(scope, file))));
      } finally {
        await removePrivate(partial);
      }
      this.forgetBadLists(scope, file);
      await this.readable(transport, signal, local, scope, file);
      return true;
    }
  }

  private forgetBadLists({ keys }: Followed, file: Wanted): void {
    for (const { keyId } of keys) this.badLists.delete(`${sizedKey(file)} ${keyId}`);
  }

  /** Le premier exemplaire qui s'ouvre et convient ; `null` : aucun. */
  private async read(transport: TeamTransport, signal: AbortSignal, scope: Followed, place: ContentPlace, key: Uint8Array, fits: (bytes: Buffer) => boolean): Promise<Buffer | null> {
    let found = null as Buffer | null;
    try {
      await transport.getBlob({ scope: scope.key, kind: 'file', name: contentName(place, key) }, signal, (closed) => {
        const bytes = openContent(place, key, closed);
        if (bytes !== null && fits(bytes)) found = bytes;
        return found !== null;
      });
    } catch (e) {
      if (!(e instanceof TeamTransportError && e.reason === 'damaged')) throw e;
    }
    return found;
  }

  /** Ce qui est déposé sous ce nom ne se lit pas, ou n'est pas ce fichier : un ordinateur qui l'a le saura et déposera le sien. */
  private async sayUnreadable(transport: TeamTransport, signal: AbortSignal, local: InBase, scope: Followed, file: Wanted, key: Uint8Array): Promise<false> {
    this.forgetBadLists(scope, file);
    this.unreadable.set(inScope(scope, file), Date.now() + FILE_TIMES.unreadableMs);
    await this.ask(transport, signal, local, scope, file, key);
    return false;
  }
  private async ask(transport: TeamTransport, signal: AbortSignal, local: InBase, scope: Followed, file: Wanted, key: Uint8Array): Promise<void> {
    const name = unreadableName(scope, file, key);
    await local(() => this.s.tx(() => this.noteSent(scope.key, name, file)));
    await transport.putBlob({ scope: scope.key, kind: 'file', name }, closeContent(askPlace(scope, file), key, Buffer.alloc(1)), signal);
  }
  /** Lu : les demandes d'ici, sous toutes les clés, n'ont plus lieu d'être. */
  private async readable(transport: TeamTransport, signal: AbortSignal, local: InBase, scope: Followed, file: Wanted): Promise<void> {
    this.unreadable.delete(inScope(scope, file));
    for (const { key } of scope.keys) {
      const name = unreadableName(scope, file, key);
      if (!(await local(() => this.s.db.get('SELECT 1 AS x FROM team_files_sent WHERE scope = ? AND name = ?', scope.key, name)))) continue;
      await transport.removeBlob({ scope: scope.key, kind: 'file', name }, signal);
      await local(() => this.s.tx(() => this.s.db.run('DELETE FROM team_files_sent WHERE scope = ? AND name = ?', scope.key, name)));
    }
  }

  private arrived({ project }: Followed, file: Wanted): void {
    noteKnown(this.s.db, project, file.sha256);
    const items = this.s.db.all<{ id: string }>(
      'SELECT document_id AS id FROM document_versions WHERE sha256 = ? UNION SELECT item_id FROM card_files WHERE sha256 = ? UNION SELECT meeting_id FROM meeting_attachments WHERE sha256 = ?',
      file.sha256, file.sha256, file.sha256,
    );
    for (const { id } of items) this.s.notify({ entityKind: 'item', entityId: id, projectId: project, action: 'updated' });
    for (const { id } of this.s.db.all<{ id: string }>('SELECT DISTINCT template_id AS id FROM document_template_versions WHERE sha256 = ?', file.sha256)) this.s.notify({ entityKind: 'document_template', entityId: id, projectId: null, action: 'updated' });
  }

  /* ---------------------------------------------------------------- Pièces jointes à leur place */

  /** Dès que leur fichier est là, sans attendre les plus gros. Faux : une pièce n'a pas pu être posée pour l'instant. */
  private async poseAttachments({ project }: Followed, file: Wanted, signal: AbortSignal, local: InBase): Promise<boolean> {
    const wanted = file.attachments.filter((at) => !this.posed.has(at.rel));
    // Le fichier d'un autre projet, cité ici par quelqu'un qui n'en connaît que l'empreinte, ne se pose pas dans un dossier partagé.
    if (wanted.length === 0 || !this.contents().holds(file.sha256) || !(await local(() => isKnown(this.s.db, project, file.sha256)))) return true;
    let all = true;
    for (const at of wanted) {
      signal.throwIfAborted();
      try {
        await this.pose(project!, file, at, local);
        this.posed.add(at.rel);
      } catch (e) {
        signal.throwIfAborted();
        if (this.s.isClosed) throw e;
        all = false;
      }
    }
    return all;
  }

  /** Retirées par quelqu'un d'autre : leur fichier part aussi, s'il n'a pas été modifié ici. */
  private async removeGone(local: InBase): Promise<void> {
    // Rien ne range `card_files` par emplacement : la liste est lue une fois (`NOT IN`), pas une fois par pièce reçue (D-1446).
    const gone = await local(() =>
      this.s.db.all<{ rel: string; sha256: string }>(
        `SELECT rel, content AS sha256 FROM team_files_posed p WHERE rel NOT IN (SELECT relative_path FROM card_files)
         AND NOT EXISTS (SELECT 1 FROM meeting_attachments WHERE relative_path = p.rel)`,
      ),
    );
    for (const { rel, sha256 } of gone) {
      // Le fichier d'abord : arrêté entre les deux, le passage suivant le retrouve encore noté.
      if (isAttachmentPath(rel)) await removeIfSame(insideWorkspace(this.s.info.directory, rel), sha256);
      await local(() => {
        this.s.tx(() => {
          if (isAttachmentPath(rel)) projectFoldersOf(this.s.db)?.discard(rel, sha256);
          this.s.db.run('DELETE FROM team_files_posed WHERE rel = ?', rel);
        });
        this.posed.delete(rel);
      });
    }
  }

  private async pose(project: string, file: Wanted, { rel, itemId, fileName }: Attachment, local: InBase): Promise<void> {
    const { db, info } = this.s;
    const folders = projectFoldersOf(db);
    const ref = { sha256: file.sha256, size: file.size, fileName: 'piece' };
    let isNew = true;
    const note = () => {
      db.run('INSERT INTO team_files_posed (rel, content) VALUES (?, ?) ON CONFLICT (rel) DO UPDATE SET content = excluded.content', rel, file.sha256);
      if (!isNew) return;
      this.moved += 1;
      // L'écran, prévenu à l'arrivée du fichier, a pu lire avant qu'il soit à sa place.
      this.s.notify({ entityKind: 'item', entityId: itemId, projectId: project, action: 'updated' });
    };
    if (folders?.hasFolder(project)) {
      await folders.ready(project);
      // Dossier tenu à plusieurs : il rattache lui-même ce qu'un autre y a rangé, et un seul ordinateur y range le reste.
      if (folders.placeOf(rel) === null && folders.together(project) === null) {
        const item = db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', itemId);
        if (!item) return;
        const wanted = folderFileName(item, fileName);
        // Un autre ordinateur l'a peut-être déjà rangée dans ce dossier.
        const own = (await folders.adopt(project, { rel, wanted, sha256: file.sha256 })) ?? (await this.port.lend(ref, (source) => folders.place(project, { rel, wanted, source, sha256: file.sha256 })));
        try {
          await local(() => this.s.tx(() => (own.commit(), note())));
        } catch (e) {
          await own.undo();
          throw e;
        }
        return;
      }
      isNew = false;
    } else {
      const path = insideWorkspace(info.directory, rel);
      isNew = !isOnDisk(path);
      if (isNew) {
        await this.port.materialize(ref, rel);
        writeZoneMark(path, INTERNET_ZONE);
      }
    }
    await local(() => this.s.tx(note));
  }

  /* ---------------------------------------------------------------- Ménage */

  /**
   * Retire du transport ce que cet ordinateur y a mis et que plus rien ne cite : tout de suite après un effacement définitif, sinon plus tard. De même,
   * plus tard, une ancienne version que chacun a reçue (D-1043) : elle reste citée, et revient dès que quelqu'un ne l'a plus.
   */
  private async clean(transport: TeamTransport, signal: AbortSignal, local: InBase, scopes: readonly Followed[]): Promise<void> {
    const { db } = this.s;
    // La liste de ce qui est gardé ici sert tant que le projet a des fichiers.
    const cited = new Map(scopes.map((x) => [x.key, { project: x.project, files: new Set([...x.files.map((f) => f.sha256), ...(x.files.length > 0 ? [receiptMark(x)] : [])]) }]));
    const now = this.s.now();
    const left = new Map((await local(() => this.leftBehind(scopes))).map((f) => [`${f.scope} ${f.content}`, f.erased]));
    const sent = await local(() => db.all<{ scope: string; name: string; sha256: string; owners: string; uncited_at: string | null }>('SELECT scope, name, content AS sha256, owners, uncited_at FROM team_files_sent'));
    for (const { scope, name, sha256, owners, uncited_at } of sent) {
      const at = cited.get(scope);
      const isIdle = this.idle.has(`${scope} ${sha256}`);
      if (at?.files.has(sha256) && !isIdle) continue;
      const stopped = left.get(`${scope} ${sha256}`);
      const erased = isIdle ? false : stopped ?? (await local(() => {
        const project = db.get<{ id: string | null }>('SELECT of_project AS id FROM team_scopes WHERE scope = ?', scope)?.id ?? '';
        return db.get(`SELECT 1 AS x FROM team_purged WHERE scope = ? AND (id = ? OR id IN (SELECT value FROM json_each(?))) LIMIT 1`, scope, project, owners) !== undefined;
      }));
      // Projet momentanément hors de portée (clé pas encore remise) : rien ne dit qu'il ne sert plus.
      if (!erased && !at && stopped === undefined) continue;
      if (!erased && uncited_at === null) await local(() => this.s.tx(() => db.run('UPDATE team_files_sent SET uncited_at = ? WHERE scope = ? AND name = ?', now, scope, name)));
      if (!erased && (uncited_at === null || Date.parse(now) - Date.parse(uncited_at) < FILE_TIMES.uncitedMs)) continue;
      try {
        await transport.removeBlob({ scope, kind: 'file', name }, signal);
      } catch (e) {
        // Un seul dépôt tenu ou refusé n'arrête pas les échanges : le ménage le reprend.
        if (!isOneDevice(e)) throw e;
        continue;
      }
      await local(() => this.s.tx(() => db.run('DELETE FROM team_files_sent WHERE scope = ? AND name = ?', scope, name)));
    }
    // L'empreinte d'un fichier effacé ne reste pas non plus.
    await local(() => {
      const forget = forgetUncited(db, new Map(scopes.map((x) => [x.project, new Set(x.files.map((f) => f.sha256))])), this.cited());
      if (forget.any) this.s.tx(() => forget.run());
    });
  }
}

const sizedKey = ({ sha256, size }: { sha256: string; size: number }): string => `${sha256}:${size}`;
const inScope = ({ key }: { key: string }, file: Wanted): string => `${key} ${sizedKey(file)}`;
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
/** Empreinte d'un morceau, dans la liste. */
const PRINT_BYTES = 32;
const digest = (bytes: Uint8Array): Buffer => createHash('sha256').update(bytes).digest();
const partsOf = (size: number): number => Math.max(1, Math.ceil(size / PART_BYTES));
const partSize = (size: number, n: number): number => Math.min(PART_BYTES, size - n * PART_BYTES);
const placeOf = ({ teamId, scope }: FileScope, { sha256, size }: Wanted, n: number): ContentPlace => ({ teamId, scope, sha256, part: { n, of: partsOf(size) } });

/** Deux noms de plus que ceux du fichier : « ce qui est déposé là ne se lit pas », et la liste de ses morceaux. */
const extraPlace = (scope: FileScope, file: Wanted, rank: number): ContentPlace => {
  const of = partsOf(file.size);
  return { ...placeOf(scope, file, 0), part: { n: of + rank, of } };
};
const askPlace = (scope: FileScope, file: Wanted): ContentPlace => extraPlace(scope, file, 0);
const listPlace = (scope: FileScope, file: Wanted): ContentPlace => extraPlace(scope, file, 1);
const unreadableName = (scope: FileScope, file: Wanted, key: Uint8Array): string => contentName(askPlace(scope, file), key);

/** Clés sous lesquelles tout le fichier est déposé, celle en service d'abord. Un nom ne prouve pas ce qu'il y a dessous. */
function whereIs(scope: Followed, file: Wanted, there: ReadonlySet<string>): ScopeKey[] {
  const of = partsOf(file.size);
  const keys = [...(scope.current ? [scope.current] : []), ...scope.keys.filter((k) => k.keyId !== scope.current?.keyId)];
  return keys.filter(({ key }) => (of === 1 || there.has(contentName(listPlace(scope, file), key))) && range(of).every((n) => there.has(contentName(placeOf(scope, file, n), key))));
}

/** Rend la main entre deux blocs. */
async function breath(signal: AbortSignal): Promise<void> {
  await new Promise<void>((done) => setImmediate(done));
  signal.throwIfAborted();
}
