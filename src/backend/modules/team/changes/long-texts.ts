/** Textes longs déposés à côté des lots qui les citent (D-532) : ceux d'ici, ceux qu'on attend, et ceux que la place a perdus. */
import type { TeamCell, TeamHeader, TeamTransport } from '../../../../core/contracts/team';
import type { WorkspaceSession } from '../../../workspace/session';
import { closeContent, contentName, openContent } from '../keys/content';
import type { Keyring } from '../keys/scope-keys';
import { eachApart } from '../transport/folder/causes';
import type { InBase } from '../transport/ledger';
import type { TeamChanges } from './engine';
import { ifThere, isLocal } from './relay';

const TEAM = 'team';
/** Textes relus à chaque contrôle. */
const TEXTS_REREAD = 5;
/** « équipe » d'abord : ses lots disent les droits et portent les clés des autres. */
export const teamFirst = (scopes: Iterable<string>): string[] => [...scopes].sort((a, b) => Number(b === TEAM) - Number(a === TEAM));

/** Ce que le registre de l'équipe (`book.ts`) sait de cet ordinateur. */
export interface LongTextsPlace {
  deviceId(): string;
  ring(): Keyring | null;
  role(scope: string): 'read' | 'check' | null;
  headerOf(scope: string, deviceId: string, seq: number): TeamHeader | null;
  sent(scope: string): number;
  isRenewing(): boolean;
  /** Dans l'équipe, avec ses clés. */
  mayPlace(): boolean;
  /** Dernier lot dont tous les contenus à part sont déposés, par portée. */
  readonly ready: Map<string, number>;
  /** Entre deux contrôles des textes déposés. */
  everyMs(): number;
}

export class LongTexts {
  /** Contenus déjà déposés depuis l'ouverture. */
  private readonly placed = new Set<string>();
  /** Dernier contrôle, et où reprendre la relecture. */
  private lastAt = -Infinity;
  private from = 0;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly changes: TeamChanges,
    private readonly at: LongTextsPlace,
  ) {}

  /** Tout se redépose, ou se contrôle, au passage suivant. */
  forget(): void {
    this.placed.clear();
  }
  recheck(): void {
    this.lastAt = -Infinity;
  }

  /** Dépose, à côté des lots fermés, les contenus qu'ils citent ; un lot n'est prêt qu'ensuite. Un contenu tenu ne retient que sa portée. */
  async place(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    const own = await local(() => {
      const made = this.s.db.all<{ scope: string; seq: number }>('SELECT scope, max(seq) AS seq FROM team_ops WHERE device_id = ? AND sha256 IS NOT NULL GROUP BY scope', this.at.deviceId());
      // Pendant un changement d'identité, seule la portée « équipe » part : le contenu d'un projet ne le retient pas.
      return new Map(made.filter(({ scope }) => scope === TEAM || !this.at.isRenewing()).map(({ scope, seq }) => [scope, seq]));
    });
    await eachApart(teamFirst(own.keys()).map((scope) => async () => {
      const seq = own.get(scope)!;
      const from = await local(() => Math.max(this.at.sent(scope), this.at.ready.get(scope) ?? 0));
      const cited = await local(() => this.s.db.all<{ seq: number; cells: string }>("SELECT seq, cells FROM team_rows WHERE scope = ? AND device_id = ? AND seq > ? AND seq <= ? AND cells LIKE '%\"large\"%' ORDER BY seq", scope, this.at.deviceId(), from, seq));
      for (const { seq: at, cells } of cited) {
        for (const cell of JSON.parse(cells) as TeamCell[]) {
          if (!('large' in cell)) continue;
          const content = await local(() => {
            const header = this.at.headerOf(scope, this.at.deviceId(), at);
            const key = header && this.at.ring()?.get(header.scope, header.keyId);
            if (!header || !key) return null;
            const place = { teamId: header.teamId, scope: header.scope, sha256: cell.large };
            const name = contentName(place, key);
            return this.placed.has(name) ? { name, bytes: null } : { name, bytes: closeContent(place, key, Buffer.from(this.changes.register.text(cell.large), 'utf8')) };
          });
          if (!content) throw new Error('Un lot d’ici ne se relit pas.');
          if (content.bytes) await transport.putBlob({ scope, kind: 'file', name: content.name }, content.bytes, signal);
          this.placed.add(content.name);
        }
      }
      this.at.ready.set(scope, Math.max(seq, from));
    }));
  }

  /** Textes longs que des lots reçus citent. Absent ou abîmé : au passage suivant. */
  async fetch(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    for (const missing of await local(() => this.changes.missingTexts())) {
      const { scope, deviceId, seq } = missing;
      const wanted = await local(() => {
        const header = this.at.headerOf(scope, deviceId, seq);
        const key = header && this.at.ring()?.get(header.scope, header.keyId);
        return header && key ? { place: { teamId: header.teamId, scope: header.scope, sha256: missing.sha256 }, key } : null;
      });
      if (!wanted) continue;
      const { place, key } = wanted;
      let bytes: Buffer | null = null;
      try {
        await transport.getBlob({ scope, kind: 'file', name: contentName(place, key) }, signal, (closed) => (bytes = openContent(place, key, closed)) !== null);
      } catch (e) {
        if (!isLocal(e)) throw e;
      }
      const text = (bytes as Buffer | null)?.toString('utf8');
      if (text !== undefined) await local(() => this.changes.putText(text));
    }
  }

  /**
   * Redépose les textes longs cités et tenus ici, les siens compris. Leur auteur a pu ne les remettre qu'à un seul poste, ou les retirer : les lots
   * qui les citent, et ceux qui viennent après, attendraient sinon pour toujours chez les autres. Un texte effacé pour de bon n'est plus ici, et ne repart pas.
   */
  async keep(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    if (performance.now() - this.lastAt < this.at.everyMs() || !(await local(() => this.at.mayPlace()))) return;
    const held = await local(() => {
      const texts = new Map<string, { scope: string; place: Parameters<typeof closeContent>[0]; key: Buffer }>();
      for (const { scope, deviceId, seq, sha256 } of this.changes.citedTexts()) {
        const header = this.at.role(scope) === 'read' || deviceId === this.at.deviceId() ? this.at.headerOf(scope, deviceId, seq) : null;
        const key = header && this.at.ring()?.get(header.scope, header.keyId);
        if (!header || !key) continue;
        const place = { teamId: header.teamId, scope: header.scope, sha256 };
        texts.set(contentName(place, key), { scope, place, key });
      }
      return texts;
    });
    const there = new Map<string, ReadonlySet<string>>();
    for (const scope of new Set([...held.values()].map((t) => t.scope))) there.set(scope, new Set((await transport.listBlobs(scope, 'file', signal)).map((b) => b.name)));
    // Un faux exemplaire peut porter le bon nom : quelques-uns se relisent à chaque fois, à tour de rôle.
    const names = [...held.keys()].sort();
    const reread = new Set(Array.from({ length: Math.min(TEXTS_REREAD, names.length) }, (_, i) => names[(this.from + i) % names.length]!));
    this.from = names.length === 0 ? 0 : (this.from + TEXTS_REREAD) % names.length;
    for (const [name, { scope, place, key }] of held) {
      const ref = { scope, kind: 'file' as const, name };
      if (there.get(scope)!.has(name) && (!reread.has(name) || (await ifThere(transport.getBlob(ref, signal, (closed) => openContent(place, key, closed) !== null))) !== null)) continue;
      const bytes = await local(() => (this.changes.register.hasText(place.sha256) ? closeContent(place, key, Buffer.from(this.changes.register.text(place.sha256), 'utf8')) : null));
      if (bytes) await ifThere(transport.putBlob(ref, bytes, signal));
    }
    this.lastAt = performance.now();
  }
}
