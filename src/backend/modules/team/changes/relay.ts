/**
 * Redonner un lot (D-533). Un ordinateur cite ce qu'il a lu ; les autres doivent alors pouvoir le lire aussi, même si le dossier ne l'a plus. L'enveloppe
 * fermée se garde donc ici, et se redépose quand un ordinateur a reçu un lot qui la cite sans l'avoir. Elle reste signée de son auteur : qui la prend la
 * contrôle comme si elle venait de lui.
 */
import { createHash } from 'node:crypto';
import { TEAM_LIMITS, TeamTransportError, teamScopeKey, type TeamHeads, type TeamSeal, type TeamSeen, type TeamTransport } from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';
import type { Db } from '../../../db/sqlite';
import { readEnvelope, type ReadEnvelope } from '../keys/envelope';
import { isOneDevice } from '../transport/folder/causes';
import type { InBase } from '../transport/ledger';
import type { Chain, Link } from './chain';

const TEAM = 'team';
/** Lots relus d'un coup chez leur auteur : une longue suite se remonterait sinon un par un. */
const RUN = 64;
/** Lus ou déposés par passage : le reste vient au suivant. `path` : longueur d'une suite absente que l'on remonte. */
export const RELAY_LIMITS = { lots: 1_000, bytes: 64 * 1024 * 1024, path: 100_000 };
/** Ce qui reste à lire dans ce passage. */
export interface Budget {
  lots: number;
  bytes: number;
}
export const fullBudget = (): Budget => ({ lots: RELAY_LIMITS.lots, bytes: RELAY_LIMITS.bytes });
const isSpent = (b: Budget): boolean => b.lots <= 0 || b.bytes <= 0;
const spend = (b: Budget, bytes: number): void => {
  b.lots -= 1;
  b.bytes -= bytes;
};

/** L'erreur ne dit rien des autres ordinateurs, ni du dossier entier. */
export const isLocal = (e: unknown): boolean => (e instanceof TeamTransportError && e.reason !== 'away') || isOneDevice(e);
/** Un fichier illisible ou tenu par quelqu'un n'arrête que lui, jamais le reste du passage. */
export const ifThere = <T>(asked: Promise<T>): Promise<T | null> =>
  asked.catch((e: unknown) => {
    if (!isLocal(e)) throw e;
    return null;
  });

/** Même nom chez tous. L'en-tête d'un lot se lit déjà dans le dossier : son nom n'apprend rien de plus. */
export const relayName = (teamId: string, scope: string, deviceId: string, { seq, sha256 }: Link): string =>
  createHash('sha256').update(`project-os/team-relay/1\n${canonicalJson({ teamId, scope, deviceId, seq, sha256 })}`).digest('hex');

const at = (scope: string, deviceId: string): string => `${scope} ${deviceId}`;

/** Lots de chaque ordinateur que chaque autre cite, du plus ancien au dernier, d'après les en-têtes reçus. Lus une fois : la suite s'ajoute. */
export class Citations {
  private readonly byTarget = new Map<string, { scope: string; deviceId: string; by: Map<string, Link[]> }>();
  private last: { row: number; sha256: string } | null = null;
  private drops = 0;

  constructor(
    private readonly db: Db,
    private readonly chain: Chain,
  ) {}

  /** Par ordinateur qui cite. */
  of(scope: string, deviceId: string): ReadonlyMap<string, readonly Link[]> {
    this.read();
    return this.byTarget.get(at(scope, deviceId))?.by ?? new Map();
  }
  all(): { scope: string; deviceId: string; by: ReadonlyMap<string, readonly Link[]> }[] {
    this.read();
    return [...this.byTarget.values()];
  }

  private read(): void {
    // Des lots retirés, ou un ajout annulé : on relit tout.
    const { last } = this;
    if (this.drops !== this.chain.drops || (last && this.db.get<{ sha256: string }>('SELECT sha256 FROM team_links WHERE rowid = ?', last.row)?.sha256 !== last.sha256)) {
      this.byTarget.clear();
      this.last = null;
      this.drops = this.chain.drops;
    }
    const rows = this.db.all<{ row: number; sha256: string; scope: string; by: string; seen: string; team: string }>(
      `SELECT rowid AS row, sha256, scope, device_id AS by, json_extract(seal, '$.header.seen') AS seen, json_extract(seal, '$.header.teamSeen') AS team
       FROM team_links WHERE rowid > ? ORDER BY rowid`,
      this.last?.row ?? 0,
    );
    for (const { row, sha256, scope, by, seen, team } of rows) {
      this.note(scope, by, JSON.parse(seen) as TeamHeads);
      this.note(TEAM, by, JSON.parse(team) as TeamHeads);
      this.last = { row, sha256 };
    }
  }
  private note(scope: string, by: string, heads: TeamHeads): void {
    for (const [deviceId, head] of Object.entries(heads)) {
      if (deviceId === by) continue;
      const key = at(scope, deviceId);
      const target = this.byTarget.get(key) ?? { scope, deviceId, by: new Map<string, Link[]>() };
      const known = target.by.get(by);
      if (!known) target.by.set(by, [head]);
      else if (head.seq > known.at(-1)!.seq) known.push(head);
      this.byTarget.set(key, target);
    }
  }
}

/** Un lot cité et absent d'ici. */
export interface MissingLot {
  scope: string;
  deviceId: string;
  head: Link;
}
/** Ce que l'on sait ici de l'ordinateur cherché. */
export interface Known {
  digest(seq: number): string | null;
  verify(read: ReadEnvelope): 'ok' | 'bad' | 'unknown';
  /** Ses deux versions sont prouvées : celle qui est citée peut remplacer celle d'ici. */
  replaces(seq: number, path: readonly Link[]): boolean;
  /** Au-delà de ce qui se lit d'un ordinateur écarté : son dossier, que la lecture ordinaire ne suit plus, se remonte aussi. */
  beyond: boolean;
}
/** `lots` : début d'une suite qui se tient, à partir de `from`. `path` : cette suite entière, du lot cité au premier. `double` : scellé d'une autre version d'un lot tenu ici. */
export type Taken = { from: number; lots: Uint8Array[]; path: readonly Link[] } | { double: TeamSeal } | null;

/** Remontée en cours, du lot cité vers les plus anciens : chaque lot nomme l'empreinte du précédent. */
interface Walk {
  path: Link[];
  want: Link | null;
  /** Un lot de cette suite est faux : son empreinte le fixe, il le restera. */
  dead: boolean;
  /** Dernier exemplaire illisible rencontré, ou lot que son auteur n'a pas. */
  failedAt: number;
}

/** Reprend, chez qui les a gardés, les lots cités que leur auteur n'a plus dans le dossier. Une remontée ne se refait pas : elle reprend où elle s'est arrêtée. */
export class Taker {
  private readonly walks = new Map<string, Walk>();

  /** Oublie ce que plus rien ne cite. */
  keepOnly(missing: readonly MissingLot[]): void {
    const wanted = new Set(missing.map((m) => this.keyOf(m)));
    for (const key of this.walks.keys()) if (!wanted.has(key)) this.walks.delete(key);
  }
  private keyOf = ({ scope, deviceId, head }: MissingLot): string => `${at(scope, deviceId)} ${head.seq} ${head.sha256}`;

  async take(teamId: string, missing: MissingLot, known: Known, names: ReadonlySet<string>, retryMs: number, budget: Budget, transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<Taken> {
    const { scope, deviceId, head } = missing;
    const walk = this.walks.get(this.keyOf(missing)) ?? { path: [], want: head, dead: false, failedAt: -Infinity };
    this.walks.set(this.keyOf(missing), walk);
    if (walk.dead || performance.now() - walk.failedAt < retryMs) return null;
    // Ce que les passages précédents ont rangé n'est plus à prendre.
    await local(() => {
      for (let last = walk.path.at(-1); last && known.digest(last.seq) === last.sha256; last = walk.path.at(-1)) walk.want = walk.path.pop()!;
    });
    /** Lots lus à l'instant : les plus anciens, donc les premiers à ranger. */
    const near = new Map<string, Uint8Array>();
    const fromAuthor = async ({ seq, sha256 }: Link, isRising: boolean): Promise<Uint8Array | null> => {
      for (const [from, to] of [isRising ? [seq, Math.min(head.seq, seq + RUN - 1)] : [Math.max(1, seq - RUN + 1), seq], [seq, seq]] as const) {
        for (const bytes of (await ifThere(transport.read({ scope, deviceId, from, to }, signal))) ?? []) {
          spend(budget, bytes.length);
          const read = readEnvelope(bytes);
          if (read) near.set(read.sha256, bytes);
        }
        const found = near.get(sha256);
        if (found) return found;
      }
      walk.failedAt = performance.now();
      return null;
    };
    const fromOthers = async (link: Link): Promise<Uint8Array | null> => {
      const name = relayName(teamId, scope, deviceId, link);
      if (!names.has(name)) return null;
      let size = 0;
      try {
        const bytes = await ifThere(transport.getBlob({ scope, kind: 'file', name }, signal, (b) => ((size += b.length), readEnvelope(b)?.sha256 === link.sha256)));
        if (bytes === null) walk.failedAt = performance.now();
        return bytes;
      } finally {
        spend(budget, size);
      }
    };
    const fetch = async (link: Link, isRising = false): Promise<Uint8Array | null> => {
      const held = near.get(link.sha256);
      if (held || isSpent(budget)) return held ?? null;
      return (await fromOthers(link)) ?? (known.beyond ? fromAuthor(link, isRising) : null);
    };
    for (; walk.want; ) {
      const { want } = walk;
      const here = await local(() => known.digest(want.seq));
      if (here === want.sha256) break;
      const bytes = await fetch(want);
      const read = bytes && readEnvelope(bytes);
      if (!bytes || !read) return null;
      const { header } = read.envelope;
      const verdict = header.deviceId !== deviceId || header.seq !== want.seq || teamScopeKey(header.scope) !== scope || (header.previous === null) !== (want.seq === 1) ? 'bad' : await local(() => known.verify(read));
      // L'inscription de son auteur est peut-être encore à lire.
      if (verdict === 'unknown') return null;
      if (verdict === 'bad' || walk.path.length >= RELAY_LIMITS.path) {
        walk.dead = true;
        walk.path = [];
        return null;
      }
      if (here !== null && !(await local(() => known.replaces(want.seq, [...walk.path, want])))) return { double: read.seal };
      walk.path.push(want);
      near.set(want.sha256, bytes);
      walk.want = header.previous === null ? null : { seq: want.seq - 1, sha256: header.previous };
    }
    const lots: Uint8Array[] = [];
    let size = 0;
    for (const link of [...walk.path].reverse()) {
      const bytes = await fetch(link, true);
      if (!bytes) break;
      lots.push(bytes);
      size += bytes.length;
      if (lots.length >= RELAY_LIMITS.lots || size >= RELAY_LIMITS.bytes) break;
    }
    return lots.length === 0 ? null : { from: (walk.want?.seq ?? 0) + 1, lots, path: [...walk.path] };
  }
}

export interface Span {
  scope: string;
  deviceId: string;
  from: number;
  to: number;
}

/** En combien de contrôles chaque exemplaire déposé ici est relu. */
const CHECK_TURNS = 20;

/** Rend aux autres les lots gardés ici qu'ils ont vus cités et n'ont pas reçus. */
export class Relay {
  /** Lots qui manquaient déjà au contrôle précédent : un dossier synchronisé a eu le temps de les apporter. */
  private before = new Set<string>();
  private from = 0;
  /** Prochain exemplaire d'ici à relire. */
  private check = 0;

  constructor(private readonly db: Db) {}

  async give(teamId: string, present: ReadonlySet<string>, scopes: ReadonlySet<string>, pins: readonly Span[], transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    const signs = (await transport.signs(signal)).filter((s) => present.has(s.deviceId));
    const lacking = (await local(() => this.lacking(signs, scopes, pins))).map((l) => ({ ...l, name: relayName(teamId, l.scope, l.deviceId, l) }));
    const now = new Set(lacking.map((l) => l.name));
    // Dépôts d'ici, à retirer quand plus personne ne les attend : notés avant de partir, un arrêt les laisserait sinon dans le dossier pour toujours.
    const mine = new Map((await local(() => this.db.all<{ name: string; scope: string }>('SELECT name, scope FROM team_given'))).map((g) => [g.name, g.scope]));
    const names = new Map<string, ReadonlySet<string>>();
    const budget = fullBudget();
    // Quelqu'un peut dire à tort n'avoir rien reçu : relire compte aussi, et chaque lot vient à son tour.
    const due = lacking.filter((l) => this.before.has(l.name));
    // Les siens se relisent aussi, quelques-uns à chaque fois : un seul fichier abîmé retiendrait sinon tout ce qui le cite.
    const own = due.filter((l) => mine.has(l.name));
    const checks = Math.min(own.length, Math.max(2, Math.ceil(own.length / CHECK_TURNS)));
    const checked = new Set(Array.from({ length: checks }, (_, i) => own[(this.check + i) % own.length]!.name));
    this.check = own.length === 0 ? 0 : (this.check + checks) % own.length;
    let done = 0;
    for (; done < due.length && !isSpent(budget); done++) {
      const { scope, deviceId, seq, sha256, name } = due[(this.from + done) % due.length]!;
      if (!names.has(scope)) names.set(scope, new Set((await transport.listBlobs(scope, 'file', signal)).map((b) => b.name)));
      const ref = { scope, kind: 'file' as const, name };
      const listed = names.get(scope)!.has(name);
      if (listed && mine.has(name) && !checked.has(name)) continue;
      // Un faux exemplaire peut porter le bon nom.
      if (listed) {
        const there = await ifThere(transport.getBlob(ref, signal, (b) => readEnvelope(b)?.sha256 === sha256));
        spend(budget, there?.length ?? 0);
        if (there !== null) continue;
        // Le sien, abîmé depuis : un dépôt ne remplace pas ce qui porte déjà ce nom.
        if (mine.has(name)) await ifThere(transport.removeBlob(ref, signal));
      }
      const envelope = await local(() => this.envelope(scope, deviceId, seq, sha256));
      if (envelope === null) continue;
      spend(budget, envelope.length);
      await local(() => void this.db.run('INSERT OR REPLACE INTO team_given (name, scope) VALUES (?, ?)', name, scope));
      await ifThere(transport.putBlob(ref, envelope, signal));
    }
    this.from = due.length === 0 ? 0 : (this.from + done) % due.length;
    for (const [name, scope] of mine) {
      if (now.has(name) || this.before.has(name)) continue;
      if ((await ifThere(transport.removeBlob({ scope, kind: 'file', name }, signal).then(() => true))) !== null) await local(() => void this.db.run('DELETE FROM team_given WHERE name = ?', name));
    }
    this.before = now;
  }

  private envelope(scope: string, deviceId: string, seq: number, sha256: string): Buffer | null {
    const found = this.db.get<{ envelope: string }>(
      `SELECT envelope FROM team_kept WHERE scope = ?1 AND device_id = ?2 AND seq = ?3 AND sha256 = ?4
       UNION ALL SELECT envelope FROM team_links WHERE scope = ?1 AND device_id = ?2 AND seq = ?3 AND sha256 = ?4 AND envelope IS NOT NULL LIMIT 1`,
      scope, deviceId, seq, sha256,
    );
    return found ? Buffer.from(found.envelope, 'utf8') : null;
  }

  private lacking(signs: readonly { deviceId: string; received: Record<string, TeamSeen> }[], scopes: ReadonlySet<string>, pins: readonly Span[]): (Link & { scope: string; deviceId: string })[] {
    const spans = new Map<string, Span>(pins.map((p) => [at(p.scope, p.deviceId), p]));
    for (const { deviceId: reader, received } of signs) {
      for (const [target, need] of this.needs(received, scopes)) {
        const [scope, deviceId] = target.split(' ') as [string, string];
        const heads = received[scope] ?? {};
        const has = heads[deviceId] ?? 0;
        // Une liste pleine ne nomme pas tout le monde.
        if (deviceId === reader || has >= need || (has === 0 && Object.keys(heads).length >= TEAM_LIMITS.devices)) continue;
        const known = spans.get(target);
        // Avec le dernier qu'il a : s'il en tient une autre version, il en a la preuve. `pins` : double prouvé, il doit remplacer la sienne.
        spans.set(target, { scope, deviceId, from: known && known.from < has ? known.from : Math.max(1, has), to: Math.max(known?.to ?? 0, need) });
      }
    }
    return [...spans.values()].flatMap(({ scope, deviceId, from, to }) =>
      this.db.all<Link>('SELECT seq, sha256 FROM team_links WHERE scope = ? AND device_id = ? AND seq BETWEEN ? AND ? ORDER BY seq', scope, deviceId, from, to).map((l) => ({ scope, deviceId, ...l })),
    );
  }
  /** Ce que citent les lots qu'un ordinateur dit avoir reçus. */
  private needs(received: Record<string, TeamSeen>, scopes: ReadonlySet<string>): Map<string, number> {
    const needs = new Map<string, number>();
    const note = (scope: string, seen: string): void => {
      for (const [deviceId, seq] of Object.entries(JSON.parse(seen) as TeamSeen)) needs.set(at(scope, deviceId), Math.max(needs.get(at(scope, deviceId)) ?? 0, seq));
    };
    for (const [scope, heads] of Object.entries(received)) {
      if (!scopes.has(scope)) continue;
      for (const [deviceId, seq] of Object.entries(heads)) {
        const op = this.db.get<{ seen: string; team: string }>(
          `SELECT s.seen AS seen, t.seen AS team FROM team_ops o JOIN team_seens s ON s.id = o.seen_id JOIN team_seens t ON t.id = o.team_seen_id
           WHERE o.scope = ? AND o.device_id = ? AND o.seq <= ? ORDER BY o.seq DESC LIMIT 1`,
          scope, deviceId, seq,
        );
        if (!op) continue;
        note(scope, op.seen);
        note(TEAM, op.team);
      }
    }
    return needs;
  }
}
