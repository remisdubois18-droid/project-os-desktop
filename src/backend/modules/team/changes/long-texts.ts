/** Contrôle des textes longs déposés à la place de l'équipe : ceux qui y manquent y sont remis (D-532). */
import type { TeamHeader, TeamTransport } from '../../../../core/contracts/team';
import { closeContent, contentName, openContent } from '../keys/content';
import type { InBase } from '../transport/ledger';
import type { TeamChanges } from './engine';
import { ifThere } from './relay';

/** Textes relus à chaque contrôle. */
const TEXTS_REREAD = 5;

export interface LongTextsPort {
  changes: TeamChanges;
  /** En-tête d'un lot déposé, d'une portée que la personne lit ; `null` : aucun. */
  headerOf(scope: string, deviceId: string, seq: number): TeamHeader | null;
  keyOf(header: TeamHeader): Buffer | null | undefined;
}

export class LongTexts {
  private at = -Infinity;
  /** Où reprendre leur relecture. */
  private from = 0;

  recheck(): void {
    this.at = -Infinity;
  }
  isDue(every: number): boolean {
    return performance.now() - this.at >= every;
  }

  /**
   * Redépose les textes longs que cet ordinateur a écrits ou lus. Leur auteur a pu ne les remettre qu'à un seul poste, ou les retirer : les lots
   * qui les citent, et ceux qui viennent après, attendraient sinon pour toujours chez les autres. Un texte
   * effacé pour de bon repart aussi tant que le registre l'a encore (`tidy`) : un nouveau venu l'attendrait sinon, avec tout ce qui suit.
   */
  async keep(p: LongTextsPort, transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    const held = await local(() => {
      const texts = new Map<string, { scope: string; place: Parameters<typeof closeContent>[0]; key: Buffer }>();
      for (const { scope, deviceId, seq, sha256 } of p.changes.heldTexts()) {
        const header = p.headerOf(scope, deviceId, seq);
        const key = header && p.keyOf(header);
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
      const bytes = await local(() => (p.changes.register.hasText(place.sha256) ? closeContent(place, key, Buffer.from(p.changes.register.text(place.sha256), 'utf8')) : null));
      if (bytes) await ifThere(transport.putBlob(ref, bytes, signal));
    }
    this.at = performance.now();
  }
}
