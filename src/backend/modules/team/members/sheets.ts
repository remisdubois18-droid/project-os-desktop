/**
 * Feuilles de secours de l'équipe (D-547) : un administrateur imprime la sienne, et peut l'annuler. Une feuille est un ordinateur de plus de sa personne, dont
 * les clés ne sont écrites que sur le papier. Son contenu fermé (`sheet-content.ts`) l'attend dans la place de l'équipe ; chaque ordinateur en garde une copie
 * et la remet si elle manque : la place peut être refaite, ou celui qui l'a imprimée être perdu.
 *
 * S'en servir : `rescue.ts`.
 */
import type { TeamSheetDraft, TeamSheetView } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import type { TeamTransport } from '../../../../core/contracts/team';
import type { WorkspaceSession } from '../../../workspace/session';
import { drawSheetWords, recoveryMark } from '../../../workspace/recovery-key';
import { deviceCard, readEnvelope } from '../keys/envelope';
import type { KeyTurn } from '../keys/scope-keys';
import { isOneDevice } from '../transport/folder/causes';
import type { Entrance } from './entrance';
import { instantOf, type Membership } from './membership';
import { teamPort } from './ports';
import { quietTx } from './quiet';
import { isSheetContent, sealSheet, sheetRef, sheetSecret, type SheetSecret } from './sheet-content';

/** Copies : relues au plus à ce rythme, et tant de feuilles des autres à chaque fois, à tour de rôle ; les essais les raccourcissent. `heldMs` : temps laissé au lot annoncé d'une feuille. */
export const SHEET_TIMES = { everyMs: 10 * 60_000, others: 4, heldMs: 3_600_000 };
const LABEL = 'Feuille de secours';

const NOT_ADMIN = 'Seul un administrateur de l’équipe peut imprimer une feuille de secours. Demandez-lui un code d’invitation si vous changez d’ordinateur.';

export class Sheets {
  /** Feuille montrée, pas encore confirmée : ses clés, jamais ses mots. */
  private pending: { teamId: string; deviceId: string; secret: SheetSecret; printedAt: string } | null = null;
  private keptAt = -Infinity;
  private from = 0;
  /** Feuilles dont un lot est annoncé sans se lire, et depuis quand. */
  private readonly heldSince = new Map<string, number>();

  /** `prove` : exige le mot de passe de l'Espace de travail, s'il en a un. */
  constructor(
    private readonly s: WorkspaceSession,
    private readonly team: Membership,
    private readonly entrance: Entrance,
    private readonly prove: (password: string | undefined) => void,
  ) {}

  /** Tire une feuille et rend ses mots, une seule fois. Rien n'est écrit avant `confirm`. */
  prepare(password: string | undefined): TeamSheetDraft {
    const { self, member, name } = this.admin();
    this.team.identity();
    this.prove(password);
    const { words, drawn } = drawSheetWords();
    const secret = sheetSecret(drawn);
    const printedAt = this.s.clockNow();
    this.pending = { teamId: self.team_id, deviceId: self.device_id, secret, printedAt };
    return { words, mark: recoveryMark(secret.signing.publicKey), printedAt, teamName: name, memberName: member.name };
  }

  /** Feuilles que ce geste annulerait : toutes celles de la personne, ou celles que cet ordinateur a inscrites. */
  cancelledBy(what: { sheetId: string } | { deviceId: string } | 'mine'): string[] {
    const sheets = this.team.sheets();
    if (typeof what === 'object' && 'deviceId' in what) return this.team.sheetsAddedBy(what.deviceId);
    const memberId = what === 'mine' ? this.team.self()?.member_id : sheets.find((d) => d.id === what.sheetId)?.memberId;
    return sheets.flatMap((d) => (d.memberId === memberId ? [d.id] : []));
  }
  /**
   * Annuler une feuille qui vient de servir déferait un retour : la place dit d'abord si l'une d'elles a écrit. Une annonce ne prouve rien, chacun peut en
   * poser une dans le dossier : seul compte un lot signé de la feuille. Annoncé mais pas encore lisible, il fait attendre `heldMs`. `urgent` : retirer un
   * ordinateur, peut-être volé, n'attend ni ce lot, ni une place muette.
   */
  async requireUnused(ids: readonly string[], urgent = false): Promise<void> {
    if (ids.length === 0) return;
    const lots = await teamPort(this.s, 'places').firstLots(ids);
    if (lots === null) {
      if (urgent) return;
      throw new PosError('CONFLICT', 'L’équipe ne répond pas : la feuille de secours a peut-être déjà servi. Réessayez quand l’échange aura repris. Rien n’a changé.', { reason: 'teamSilent' });
    }
    const now = performance.now();
    for (const id of ids) {
      const lot = lots.get(id);
      if (lot === undefined) continue;
      if (lot === null) {
        const since = this.heldSince.get(id) ?? now;
        this.heldSince.set(id, since);
        if (urgent || now - since >= SHEET_TIMES.heldMs) continue;
      } else if (!this.isUse(id, lot)) continue;
      teamPort(this.s, 'places').soon();
      if (lot === null) throw new PosError('CONFLICT', 'Quelqu’un se sert peut-être de cette feuille de secours : son envoi arrive encore. Réessayez dans une heure. Rien n’a changé.', { reason: 'teamSheet' });
      throw new PosError('CONFLICT', 'Une feuille de secours vient de servir : elle ne s’annule plus. Attendez le prochain échange, puis regardez la page « Équipe ». Rien n’a changé.', { reason: 'teamSheet' });
    }
  }
  /** Lot que cette feuille a signé pour cette équipe. */
  private isUse(id: string, lot: Uint8Array): boolean {
    const read = readEnvelope(lot);
    const header = read?.envelope.header;
    return header?.deviceId === id && header.scope.kind === 'team' && this.team.verify(read!) === 'ok';
  }

  /** La personne tient sa feuille : elle entre dans l'équipe, et remplace la précédente dans le même geste. */
  confirm(mark: string): void {
    this.s.tx(() => {
      const { self, member, name } = this.admin();
      const { pending } = this;
      if (!pending || pending.teamId !== self.team_id || pending.deviceId !== self.device_id || recoveryMark(pending.secret.signing.publicKey) !== mark) {
        throw new PosError('CONFLICT', 'Cette feuille de secours n’est plus en attente. Recommencez, puis jetez la feuille déjà imprimée.', { reason: 'teamSheet' });
      }
      const { secret, printedAt } = pending;
      const card = deviceCard({ teamId: self.team_id, ...secret }, self.member_id, `${LABEL} ${mark}`, true);
      const before = this.team.sheets().filter((d) => d.memberId === self.member_id);
      const { op } = this.team.commit('team.sheetConfirm', [...before.map((d) => ({ kind: 'device-remove' as const, deviceId: d.id, cut: {} })), { kind: 'device-add', device: card }]);
      const keys = op.acts.flatMap((act): KeyTurn[] => (act.kind === 'key-turn' && act.scope.kind === 'team' ? [{ ...act, for: act.for.filter((w) => w.deviceId === card.id) }] : [])).filter((act) => act.for.length > 0);
      if (keys.length === 0) throw new PosError('CONFLICT', 'Les clés de l’équipe ne sont pas encore arrivées sur cet ordinateur. Réessayez après le prochain échange.', { reason: 'teamKeys' });
      const content = sealSheet(secret, { v: 1, teamId: self.team_id, teamName: name, root: self.root, memberId: self.member_id, memberName: member.name, printedAt, keys });
      this.s.db.run('INSERT INTO team_sheets (device_id, content) VALUES (?, ?)', card.id, content);
      this.entrance.tell('sheet_print', { name, device: card.label });
    });
    this.pending = null;
    this.keptAt = -Infinity;
    teamPort(this.s, 'places').soon();
  }

  /** La sienne, ou celle d'un collègue pour un administrateur nommé avant lui. */
  cancel(sheetId: string, password: string | undefined): void {
    this.prove(password);
    this.s.tx(() => {
      const { name } = this.inTeam();
      const sheet = this.team.sheets().find((d) => d.id === sheetId);
      if (!sheet) throw new PosError('NOT_FOUND', 'Cette feuille de secours n’est plus valable.');
      // Deux ordinateurs ont pu en imprimer chacun une sans se voir : aucune ne reste.
      const all = this.team.sheets().filter((d) => d.memberId === sheet.memberId);
      this.team.commit('team.sheetCancel', all.map((d) => ({ kind: 'device-remove', deviceId: d.id, cut: {} })));
      this.entrance.tell('sheet_cancel', { name, device: sheet.label });
    });
    this.keptAt = -Infinity;
    teamPort(this.s, 'places').soon();
  }

  /** Feuille bonne de chaque personne. `ready` : son contenu est en place, elle peut servir. */
  views(): Map<string, TeamSheetView> {
    const added = new Map<string, string>();
    for (const op of this.team.ops()) for (const act of op.acts) if (act.kind === 'device-add' && !added.has(act.device.id)) added.set(act.device.id, op.stamp);
    const placed = new Set(this.s.db.all<{ id: string }>('SELECT device_id AS id FROM team_sheets WHERE placed_at IS NOT NULL').map((r) => r.id));
    return new Map(this.team.sheets().map((d) => [d.memberId, { id: d.id, mark: recoveryMark(d.signKey), printedAt: instantOf(added.get(d.id)!), ready: placed.has(d.id) }]));
  }

  private inTeam(): { self: NonNullable<ReturnType<Membership['self']>>; name: string } {
    const [self, state] = [this.team.self(), this.team.state()];
    if (!self || !state || this.team.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
    return { self, name: state.name };
  }
  private admin() {
    const at = this.inTeam();
    const member = this.team.state()!.listMembers().find((m) => m.id === at.self.member_id);
    if (!member?.admin || member.removed) throw new PosError('FORBIDDEN', NOT_ADMIN, { reason: 'teamActs' });
    return { ...at, member };
  }

  /* ---------------------------------------------------------------- Copies du contenu */

  /** La place a pu perdre les contenus : ils se regardent au prochain passage. */
  recheck(): void {
    this.keptAt = -Infinity;
  }

  /**
   * Garde une copie du contenu de chaque feuille encore bonne, et la remet en place si elle n'y est plus ; retire d'ici celles qui ne valent plus. `sent` :
   * dernier lot d'équipe parti d'ici. Une feuille dont l'inscription n'est pas partie attend : elle ne servirait pas, et l'écran la dirait prête.
   */
  async keep(transport: TeamTransport, signal: AbortSignal, sent: number): Promise<void> {
    if (performance.now() - this.keptAt < SHEET_TIMES.everyMs) return;
    const self = this.team.self();
    if (!self || this.team.standing() !== 'in') return;
    const unsent = new Set(this.team.ops().flatMap((op) => (op.deviceId === self.device_id && op.seq > sent ? op.acts : [])).flatMap((act) => (act.kind === 'device-add' ? [act.device.id] : [])));
    const live = this.team.sheets().filter((d) => !unsent.has(d.id));
    const known = new Set([...live.map((d) => d.id), ...unsent]);
    const kept = new Map(this.s.db.all<{ id: string; placed: string | null }>('SELECT device_id AS id, placed_at AS placed FROM team_sheets').map((r) => [r.id, r.placed]));
    for (const id of kept.keys()) {
      if (known.has(id)) continue;
      await perSheet(() => transport.removeBlob(sheetRef(id), signal));
      await quietTx(this.s, () => this.s.db.run('DELETE FROM team_sheets WHERE device_id = ?', id));
    }
    // Les siennes, et celles dont rien n'est gardé ici, à chaque fois ; les autres à tour de rôle.
    const isFirst = (d: { id: string; memberId: string }): boolean => d.memberId === self.member_id || !kept.has(d.id) || kept.get(d.id) === null;
    const others = live.filter((d) => !isFirst(d));
    const some = others.length <= SHEET_TIMES.others ? others : Array.from({ length: SHEET_TIMES.others }, (_, i) => others[(this.from + i) % others.length]!);
    this.from = others.length === 0 ? 0 : (this.from + some.length) % others.length;
    for (const { id, signKey } of [...live.filter(isFirst), ...some]) {
      await perSheet(async () => {
        const there = await transport.getBlob(sheetRef(id), signal, (bytes) => isSheetContent(bytes, { teamId: self.team_id, deviceId: id, signKey }));
        const mine = this.s.db.get<{ content: Uint8Array }>('SELECT content FROM team_sheets WHERE device_id = ?', id)?.content;
        if (there === null && mine === undefined) return;
        if (there === null) await transport.putBlob(sheetRef(id), mine!, signal);
        await quietTx(this.s, () =>
          this.s.db.run('INSERT INTO team_sheets (device_id, content, placed_at) VALUES (?, ?, ?) ON CONFLICT (device_id) DO UPDATE SET placed_at = excluded.placed_at', id, there ?? mine!, this.s.clockNow()));
      });
    }
    this.keptAt = unsent.size > 0 ? -Infinity : performance.now();
  }
}

/** Un fichier illisible ou tenu par quelqu'un n'arrête que cette feuille. */
async function perSheet(work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (e) {
    if (!isOneDevice(e)) throw e;
  }
}
