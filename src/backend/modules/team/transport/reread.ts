/**
 * Ce qui est déposé dans le dossier partagé se relit-il encore ? (D-1213) Un fichier abîmé après coup ne se voit pas chez qui l'a déjà reçu : seule une
 * personne qui entre, ou un ordinateur en retard, s'y heurterait. Chaque ordinateur relit donc de temps en temps ses propres envois, et celui
 * d'un administrateur ceux des ordinateurs partis ; il remet ceux qui ne se lisent plus, tels que leur auteur les a signés. Ceux des autres se disent
 * seulement.
 *
 * Travail de fond, à côté des échanges : rien ne l'attend, et une panne le reporte à la fois suivante.
 */
import { TeamTransportError, type TeamHead } from '../../../../core/contracts/team';
import { isOneDevice } from './folder/causes';
import type { FolderTransport } from './folder/transport';
import type { InBase, MendableLots, TeamLedger } from './ledger';

/** Rythmes ; les essais les changent. */
export const REREAD_TIMES = {
  /** Ses envois « équipe », peu nombreux et sans lesquels personne n'entre. D'une ouverture à l'autre aussi. */
  ownTeamMs: 3600_000,
  againMs: 24 * 3600_000,
  /** À la demande : pas deux fois de suite. */
  askedMs: 60_000,
  /** « Échanger maintenant » attend cette relecture un court moment, puis rend la main. */
  waitMs: 2_000,
};

interface Stretch {
  from: number;
  to: number;
}
type Which = 'due' | 'mine' | 'all';
const keyOf = ({ deviceId, scope }: Pick<TeamHead, 'deviceId' | 'scope'>): string => `${deviceId} ${scope}`;

export class Reread {
  /** Dernière relecture entière, par ordinateur et portée. */
  private readonly readAt = new Map<string, number>();
  /** Ce qui ne se lisait pas, et n'a pas pu être remis d'ici. */
  private readonly spoiled = new Map<string, { deviceId: string; parts: Stretch[]; isGone: boolean }>();
  private last: Promise<void> = Promise.resolve();
  private planned = 0;

  /** `isKnown` : ordinateur de l'équipe, même parti ; n'importe qui peut poser un dossier. */
  constructor(
    private readonly transport: FolderTransport,
    private readonly ledger: TeamLedger,
    private readonly team: { isKnown: (deviceId: string) => boolean; isAdmin: () => boolean },
    private readonly local: InBase,
    private readonly signal: AbortSignal,
    private readonly dates: { kept: Readonly<Record<string, number>>; keep: (dates: Record<string, number>) => void },
  ) {
    const now = Date.now();
    for (const [key, at] of Object.entries(dates.kept)) if (at <= now) this.readAt.set(key, at);
  }

  /** Ordinateurs dont un envoi ne se lit pas. */
  damaged(): ReadonlySet<string> {
    return new Set([...this.spoiled.values()].map((s) => s.deviceId));
  }
  /** Cet ordinateur devrait remettre des envois à lui, et ne les a plus. */
  isStuck(deviceId: string): boolean {
    return [...this.spoiled.values()].some((s) => s.deviceId === deviceId && s.isGone);
  }
  /** Quand tous ces envois ont été relus ; `null` : certains ne l'ont jamais été d'ici. */
  since(heads: readonly TeamHead[]): string | null {
    const dates = heads.filter((h) => this.team.isKnown(h.deviceId)).map((h) => this.readAt.get(keyOf(h)) ?? 0);
    const oldest = Math.min(...dates);
    return dates.length === 0 || oldest === 0 ? null : new Date(oldest).toISOString();
  }

  /** `due` : ce dont c'est l'heure ; `mine` : ce que cet ordinateur peut remettre ; `all` : tout. L'un après l'autre. Ne lève jamais. */
  run(heads: readonly TeamHead[], which: Which): Promise<void> {
    // Un passage toutes les cinq minutes : une longue relecture n'en laisse pas s'empiler d'autres.
    if (which === 'due' && this.planned > 0) return this.last;
    this.planned += 1;
    this.last = this.last.then(async () => {
      try {
        await this.round(heads, which);
      } catch {
        /* place injoignable, Espace de travail fermé : la prochaine fois */
      } finally {
        this.planned -= 1;
      }
    });
    return this.last;
  }

  private async round(heads: readonly TeamHead[], which: Which): Promise<void> {
    const mendable = new Map((await this.local(() => this.ledger.mendable?.() ?? [])).map((m) => [keyOf(m), m]));
    const isAdmin = this.team.isAdmin();
    const known = new Set(heads.map(keyOf));
    /** Relu d'office : les siens ; chez un administrateur, ceux d'un ordinateur parti et tout envoi « équipe ». Les autres ne multiplient pas ces lectures. */
    const isOurs = (h: TeamHead): boolean => mendable.get(keyOf(h))?.isOwn === true || (isAdmin && (h.scope === 'team' || mendable.has(keyOf(h))));
    let hasRead = false;
    for (const key of this.spoiled.keys()) if (!known.has(key)) this.spoiled.delete(key);
    for (const head of heads) {
      const lots = mendable.get(keyOf(head));
      const before = this.spoiled.get(keyOf(head))?.parts;
      const age = Date.now() - (this.readAt.get(keyOf(head)) ?? -Infinity);
      const isTurn = which === 'due' ? isOurs(head) && age >= (lots?.isOwn && head.scope === 'team' ? REREAD_TIMES.ownTeamMs : REREAD_TIMES.againMs) : (which === 'all' || lots !== undefined) && age >= REREAD_TIMES.askedMs;
      if (!this.team.isKnown(head.deviceId) || (!isTurn && before === undefined)) continue;
      // Pas encore son tour : seulement ce qui ne se lisait pas, pour savoir si c'est réparé.
      const range = isTurn ? { from: head.first, to: Math.min(head.seq, lots?.to ?? head.seq) } : { from: before![0]!.from, to: before!.at(-1)!.to };
      const left = await this.check(head, range, lots, which !== 'due');
      if (left.parts.length === 0) this.spoiled.delete(keyOf(head));
      else this.spoiled.set(keyOf(head), { deviceId: head.deviceId, ...left });
      if (isTurn) this.readAt.set(keyOf(head), Date.now());
      hasRead ||= isTurn;
    }
    // Ce qui ne se lisait pas ne se note pas : la prochaine ouverture le relit.
    if (hasRead) await this.local(() => this.dates.keep(Object.fromEntries(heads.filter((h) => isOurs(h) && !this.spoiled.has(keyOf(h))).flatMap((h) => (this.readAt.has(keyOf(h)) ? [[keyOf(h), this.readAt.get(keyOf(h))!]] : [])))));
  }

  /** Relit, remet ce qui peut l'être, et rend le reste. */
  private async check({ deviceId, scope }: TeamHead, range: Stretch, lots: MendableLots | undefined, isAsked: boolean): Promise<{ parts: Stretch[]; isGone: boolean }> {
    // Autant de repos que de lecture : le partage et la liaison servent d'abord aux échanges.
    const breathe = (ms: number): Promise<void> => (isAsked ? Promise.resolve() : new Promise((done) => setTimeout(done, ms).unref()));
    const parts = await this.transport.reread({ deviceId, scope, ...range }, this.signal, breathe);
    if (lots === undefined) return { parts, isGone: false };
    const left: { parts: Stretch[]; isGone: boolean } = { parts: [], isGone: false };
    for (const part of parts) {
      const { next, isGone } = await this.mend(lots, part);
      if (next <= part.to) left.parts.push({ from: next, to: part.to });
      left.isGone ||= isGone;
    }
    return left;
  }

  /** `next` : premier lot qui n'a pas pu être remis, après `to` si tout l'est ; `isGone` : cet ordinateur ne l'a plus. */
  private async mend(lots: MendableLots, { from, to }: Stretch): Promise<{ next: number; isGone: boolean }> {
    let next = from;
    try {
      while (next <= to) {
        const envelopes = (await this.local(() => this.ledger.resend?.({ ...lots, from: next }) ?? [])).slice(0, to - next + 1);
        if (envelopes.length === 0) return { next, isGone: true };
        await (lots.isOwn ? this.transport.append(lots.scope, next, envelopes, this.signal) : this.transport.bring(lots.scope, lots.signKey, next, envelopes, this.signal));
        next += envelopes.length;
      }
    } catch (e) {
      // Un fichier tenu, ou autre chose sous ce numéro : la boucle d'échange le dit si cela gêne.
      if (!isOneDevice(e) && !(e instanceof TeamTransportError && e.reason !== 'away')) throw e;
    }
    return { next, isGone: false };
  }
}
