/**
 * Qui est là, et ce que chacun a ouvert (D-540). Tant que la personne est devant l'écran, cet ordinateur dépose un signe passager (`pulse.ts`) et lit
 * celui des autres, à côté des échanges : aucun geste ne l'attend, et une place lente espace les signes au lieu de les empiler. Rien n'est écrit dans
 * la base ni au Journal, et aucun passé n'est gardé.
 *
 * Un signe ne se montre pas plus de `freshMs`. Au premier signe lu d'un ordinateur, c'est son heure écrite qui compte ; ensuite, le moment où un
 * signe nouveau arrive ici : deux ordinateurs qui n'ont pas tout à fait la même heure se voient quand même. Une heure plus ancienne que la dernière
 * lue, ou trop loin de celle d'ici (`driftMs`), est celle d'un signe remis en place : ignoré.
 */
import type { TeamPresenceView, TeamPresentView, TeamOpenedView } from '../../../../core/contracts/api/team-life';
import { teamScopeKey, type TeamProjectScope, type TeamPulse, type TeamScope } from '../../../../core/contracts/team';
import { inBackground } from '../../../shared/call-place';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { idMark } from '../changes/register';
import type { DeviceIdentity } from '../keys/identity';
import type { Keyring } from '../keys/scope-keys';
import { teamMembersOf } from '../members/service';
import { linkedScope } from '../rights/gate';
import { teamHere, type TeamHere } from '../rights/port';
import { teamExchangeOf, type TeamExchange } from '../transport/exchange';
import { closePulse, openBox, readPulse, type PulseBox, type PulseOpened, type SignedPulse } from './pulse';

/** Durées ; les essais les raccourcissent. */
export const PRESENCE_TIMES = {
  /** Entre deux lectures des signes des autres ; trois fois la durée de la dernière, si la place est lente. */
  lookMs: 10_000,
  /** Après une fiche ouverte ou fermée. */
  soonMs: 1_500,
  /** Un signe est redéposé à ce rythme, même sans rien de neuf. */
  beatMs: 50_000,
  /** L'écran qui ne dit plus rien pendant ce temps est tenu pour fermé. */
  screenMs: 150_000,
  freshMs: 120_000,
  driftMs: 10 * 60_000,
  /** Avant la fermeture de l'Espace de travail, le temps de retirer son signe. */
  leaveMs: 2_000,
  /** Ensuite, l'écran qui se ferme n'est plus écouté pendant ce temps : son dernier battement ne redépose rien. */
  leftMs: 15_000,
};
const MOST_OPENED = 20;
const SCREEN = 'screen';

export type Opened = PulseOpened;
export interface OpenedByOther {
  memberId: string;
  name: string;
  kind: Opened['kind'];
  itemId: string;
  editing: boolean;
  since: string;
}

interface Heard {
  /** Heure écrite dans le dernier signe lu de cet ordinateur. */
  at: number;
  /** À l'heure d'ici. */
  until: number;
  opened: { scope: TeamProjectScope; what: Opened }[];
}
interface Self {
  here: TeamHere;
  identity: DeviceIdentity;
  ring: Keyring;
}

const TEAM: TeamScope = { kind: 'team' };

export class TeamPresence {
  private readonly sources = new Map<string, Opened[]>();
  private screenAt = 0;
  private heard = new Map<string, Heard>();
  /** Identité d'ici quand ces signes ont été lus : une autre équipe repart de rien. */
  private heardIn = '';
  /** Dernier signe déposé et pas retiré. */
  private said: { text: string; at: number; sentAt: number } | null = null;
  private lastAt = 0;
  private timer: { at: number; handle: NodeJS.Timeout } | null = null;
  private turn: Promise<void> | null = null;
  private restUntil = 0;
  private leftUntil = 0;
  private isStill = false;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly ctx: ModuleContext,
  ) {}

  private get exchange(): TeamExchange {
    return teamExchangeOf(this.s, this.ctx.app.settings);
  }
  private get shown(): boolean {
    return this.ctx.app.settings.get().teamPresence;
  }
  /** Quelqu'un est devant l'écran, ou un document reste ouvert. */
  private get wanted(): boolean {
    if (!this.shown) return false;
    return Date.now() - this.screenAt < PRESENCE_TIMES.screenMs || [...this.sources].some(([source, list]) => source !== SCREEN && list.length > 0);
  }

  /* ------------------------------------------------------------ Ce qu'on dit */

  /** L'écran, à intervalle régulier et à chaque fiche ouverte ou fermée. */
  screen(active: boolean, opened: { projectId: string; itemId: string; editing: boolean } | null): void {
    if (Date.now() < this.leftUntil) return;
    this.screenAt = active ? Date.now() : 0;
    const before = this.sources.get(SCREEN)?.find((o) => o.projectId === opened?.projectId && o.itemId === opened.itemId);
    this.setOpened(SCREEN, active && opened ? [{ ...opened, kind: 'item', since: before?.since ?? new Date().toISOString() }] : []);
    this.plan(this.said === null ? PRESENCE_TIMES.soonMs : PRESENCE_TIMES.lookMs);
  }

  /** Remplace ce que `source` a ouvert. Ne lève pas et n'attend rien ; sans effet hors d'une équipe ou pour un projet non partagé. */
  setOpened(source: string, opened: readonly Opened[]): void {
    if (Date.now() < this.leftUntil) return;
    const list = opened.slice(0, MOST_OPENED).map((o) => ({ ...o }));
    if (JSON.stringify(list) === JSON.stringify(this.sources.get(source) ?? [])) return;
    if (list.length === 0) this.sources.delete(source);
    else this.sources.set(source, list);
    this.plan(PRESENCE_TIMES.soonMs);
  }

  /** Le réglage vient de changer. */
  settingChanged(): void {
    if (!this.shown) this.heard.clear();
    this.plan(0);
  }

  /** Avant la fermeture ou le verrouillage : les autres n'ont pas à attendre deux minutes. */
  async leave(): Promise<void> {
    this.leftUntil = Date.now() + PRESENCE_TIMES.leftMs;
    this.sources.clear();
    this.screenAt = 0;
    if (this.said === null && this.turn === null) return;
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([this.turn?.then(() => this.withdraw()) ?? this.withdraw(), new Promise<void>((done) => (timer = setTimeout(done, PRESENCE_TIMES.leaveMs)))]);
    clearTimeout(timer);
  }

  /** Pendant un changement d'endroit, rien ne se redépose à l'ancien, où le signe vient d'être retiré ; au nouveau, il se dépose sans attendre. */
  async still<T>(move: () => Promise<T>): Promise<T> {
    this.isStill = true;
    try {
      await this.turn;
      const moved = await move();
      this.said = null;
      return moved;
    } finally {
      this.isStill = false;
      if (this.wanted) this.plan(PRESENCE_TIMES.soonMs);
    }
  }

  dispose(): void {
    if (this.timer !== null) clearTimeout(this.timer.handle);
    this.timer = null;
  }

  /* ----------------------------------------------------------- Ce qu'on sait */

  view(): TeamPresenceView {
    const here = teamHere(this.s);
    const { shown } = this;
    if (here === null) return { team: false, shown, present: [], ownMarks: [] };
    const devices = here.state.listDevices();
    const own = devices.filter(({ device }) => device.memberId === here.memberId).map(({ device }) => device.id);
    return { team: isIn(here), shown, present: shown && isIn(here) ? this.present(here) : [], ownMarks: own.map(idMark) };
  }

  /** Ce que les autres ordinateurs ont ouvert, d'après le dernier signe reçu de chacun. */
  openedBy(projectId: string, itemId?: string): OpenedByOther[] {
    return this.view().present.flatMap(({ memberId, name, opened }) =>
      opened.filter((o) => o.projectId === projectId && (itemId === undefined || o.itemId === itemId)).map((o) => ({ memberId, name, kind: o.kind, itemId: o.itemId, editing: o.editing, since: o.since })));
  }

  private present(here: TeamHere): TeamPresentView[] {
    const now = Date.now();
    const { state, memberId: me } = here;
    const members = new Map(state.listMembers().filter((m) => !m.removed).map((m) => [m.id, m]));
    return state.listComputers().flatMap(({ device, label, removed }) => {
      const heard = this.heardIn === here.deviceId ? this.heard.get(device.id) : undefined;
      const member = members.get(device.memberId);
      if (removed || !member || heard === undefined || heard.until <= now || device.id === here.deviceId) return [];
      const open = (scope: TeamProjectScope): boolean => [me, member.id].every((id) => state.accessOf(scope, id).kind !== 'none');
      const opened = heard.opened.filter(({ scope }) => open(scope)).map(({ what }): TeamOpenedView => ({ ...what }));
      return [{ memberId: member.id, name: member.name, me: member.id === me, deviceLabel: label, opened }];
    });
  }

  /* ----------------------------------------------------------------- Un tour */

  private plan(ms: number): void {
    const at = Math.max(Date.now() + ms, this.restUntil);
    if (this.s.isClosed || this.isStill || this.turn !== null || (this.timer !== null && this.timer.at <= at) || teamHere(this.s) === null) return;
    if (this.timer !== null) clearTimeout(this.timer.handle);
    const handle = inBackground(() => setTimeout(() => {
      this.timer = null;
      void this.round();
    }, at - Date.now()));
    handle.unref();
    this.timer = { at, handle };
  }

  /** Un tour à la fois : déposer s'il y a lieu, puis lire. Ne lève jamais. */
  round(): Promise<void> {
    if (this.isStill) return Promise.resolve();
    this.turn ??= inBackground(async () => {
      const start = Date.now();
      const text = this.openedText();
      try {
        if (!this.wanted) await this.withdraw();
        else {
          await Promise.all([this.say(), this.look()]);
        }
      } catch (e) {
        if (!this.s.isClosed) console.error('[team] présence', e);
      }
      this.turn = null;
      this.restUntil = Date.now() + Math.min(3 * (Date.now() - start), PRESENCE_TIMES.beatMs);
      // Une fiche ouverte pendant ce tour n'attend pas le suivant.
      if (this.wanted) this.plan(text === this.openedText() ? PRESENCE_TIMES.lookMs : PRESENCE_TIMES.soonMs);
      else if (this.said !== null) this.plan(PRESENCE_TIMES.lookMs);
    });
    return this.turn;
  }
  private openedText(): string {
    return JSON.stringify([...this.sources.values()].flat());
  }

  /** `null` : pas d'équipe, coffre fermé, ou base occupée par une opération en plusieurs étapes. */
  private self(): Self | null {
    const { s } = this;
    if (s.isClosed || s.inBatch || s.db.inTransaction) return null;
    return s.outsideOperation(() => {
      const here = teamHere(s);
      const { membership } = teamMembersOf(s, this.ctx);
      if (here === null || !isIn(here) || membership.standing() !== 'in') return null;
      const found = membership.identityState();
      return found.state === 'ready' && found.identity.deviceId === here.deviceId ? { here, identity: found.identity, ring: membership.ring() } : null;
    });
  }

  private async say(): Promise<void> {
    const self = this.self();
    if (self === null) return;
    const text = this.openedText();
    if (this.said?.text === text && Date.now() - this.said.at < PRESENCE_TIMES.beatMs) return;
    const boxes = this.boxes(self);
    if (boxes.length === 0) return;
    const at = (this.lastAt = Math.max(Date.now(), this.lastAt + 1));
    const { teamId, deviceId } = self.identity;
    const bytes = closePulse({ teamId, deviceId, at }, self.identity.signing, boxes);
    // Retenu avant l'envoi : une réponse perdue n'empêche pas de le retirer.
    this.said = { text, at: Date.now(), sentAt: Date.now() };
    const sent = await this.exchange.beside(async (transport, signal, who) => {
      if (who.deviceId !== deviceId || who.teamId !== teamId) return false;
      await transport.pulse(bytes, signal);
      return true;
    });
    if (sent !== true && this.said !== null) this.said = { ...this.said, text: '', at: 0 };
  }

  /** Une case pour l'équipe, puis une par projet où quelque chose est ouvert. Aucune clé d'équipe employable : rien à dire. */
  private boxes({ here, ring }: Self): { key: Uint8Array; box: PulseBox }[] {
    const team = ring.current(here.state, TEAM);
    if (team === null) return [];
    const byScope = new Map<string, { scope: TeamProjectScope; opened: Opened[] }>();
    for (const o of [...this.sources.values()].flat()) {
      const scope = linkedScope(this.s, here, o.projectId);
      if (scope === null || here.state.accessOf(scope, here.memberId).kind === 'none') continue;
      const at = teamScopeKey(scope);
      const found = byScope.get(at) ?? { scope, opened: [] };
      byScope.set(at, found);
      if (found.opened.length < MOST_OPENED) found.opened.push(o);
    }
    const projects = [...byScope].flatMap(([scope, found]) => {
      const key = ring.current(here.state, found.scope);
      return key === null ? [] : [{ key: key.key, box: { scope, opened: found.opened } }];
    });
    return [{ key: team.key, box: { scope: teamScopeKey(TEAM), opened: [] } }, ...projects];
  }

  private async withdraw(): Promise<void> {
    const { said } = this;
    if (said === null) return;
    this.said = null;
    const gone = await this.exchange.beside(async (transport, signal) => {
      await transport.pulse(null, signal);
      return true;
    });
    // Pas retiré : à refaire au tour suivant, tant que les autres peuvent encore le montrer.
    if (gone !== true && Date.now() - said.sentAt < PRESENCE_TIMES.freshMs) this.said ??= { ...said, text: '', at: 0 };
  }

  private async look(): Promise<void> {
    const pulses = await this.exchange.beside((transport, signal) => transport.pulses(signal));
    if (pulses === null) return;
    const self = this.self();
    if (self !== null && this.shown) this.take(self, pulses);
  }

  /** Signes lus à l'instant. */
  private take({ here, identity, ring }: Self, pulses: readonly TeamPulse[]): void {
    const { state } = here;
    const now = Date.now();
    if (this.heardIn !== here.deviceId) this.heard = new Map();
    this.heardIn = here.deviceId;
    const found = new Map(pulses.map((p) => [p.deviceId, p.bytes]));
    const scopes = state.listProjects().filter((scope) => state.accessOf(scope, here.memberId).kind !== 'none');
    for (const { device, removed } of state.listDevices()) {
      if (device.id === here.deviceId) continue;
      const before = this.heard.get(device.id);
      const bytes = found.get(device.id);
      const pulse = removed || bytes === undefined ? null : readPulse(bytes, { teamId: identity.teamId, deviceId: device.id, signKey: device.signKey });
      if (pulse === null) {
        // Retiré par son auteur : son heure reste connue, pour que le même signe ne revienne pas.
        if (before) before.until = 0;
        continue;
      }
      if (pulse.at === before?.at || (before !== undefined && pulse.at < before.at) || pulse.at > now + PRESENCE_TIMES.driftMs) continue;
      const boxes = { teamId: identity.teamId, deviceId: device.id, at: pulse.at };
      const open = (scope: TeamScope) => openWith(ring, state.keyIdsOf(scope), scope, pulse, boxes);
      const age = now - pulse.at;
      const until = before === undefined ? now + PRESENCE_TIMES.freshMs - Math.abs(age) : age > PRESENCE_TIMES.driftMs ? 0 : now + PRESENCE_TIMES.freshMs;
      this.exchange.heardFrom(device.id, new Date(Math.min(pulse.at, now)).toISOString());
      this.heard.set(device.id, {
        at: pulse.at,
        until: open(TEAM) === null ? 0 : until,
        opened: scopes.flatMap((scope) => (open(scope)?.opened ?? []).filter((o) => o.projectId === scope.id).map((what) => ({ scope, what }))),
      });
    }
  }
}

const isIn = (here: TeamHere): boolean => here.state.listDevices().some(({ device, removed }) => device.id === here.deviceId && !removed);

function openWith(ring: Keyring, keyIds: readonly string[], scope: TeamScope, { boxes }: SignedPulse, at: { teamId: string; deviceId: string; at: number }): PulseBox | null {
  for (const keyId of keyIds) {
    const key = ring.get(scope, keyId);
    if (key === null) continue;
    for (const closed of boxes) {
      const box = openBox(closed, at, teamScopeKey(scope), key);
      if (box !== null) return box;
    }
  }
  return null;
}

const live = new WeakMap<WorkspaceSession, TeamPresence>();
const makePresence = (session: WorkspaceSession, ctx: ModuleContext): TeamPresence =>
  session.service('team.presence', (s) => {
    const made = new TeamPresence(s, ctx);
    live.set(s, made);
    return made;
  });
/** Prête dès que l'Espace de travail l'est (`BackendModule.onWorkspaceReady`). */
export const startPresence = (session: WorkspaceSession, ctx: ModuleContext): void => void makePresence(session, ctx);

const NOBODY: Pick<TeamPresence, 'setOpened' | 'openedBy'> = { setOpened: () => undefined, openedBy: () => [] };
/** Pour les autres modules (documents, D-538) : dire ce qui est ouvert ici, et lire ce que les autres ont ouvert. */
export const teamPresenceOf = (session: WorkspaceSession): Pick<TeamPresence, 'setOpened' | 'openedBy'> => live.get(session) ?? NOBODY;
export const presenceOf = (session: WorkspaceSession, ctx: ModuleContext): TeamPresence => makePresence(session, ctx);

export const leavePresence = async (session: WorkspaceSession): Promise<void> => live.get(session)?.leave();
