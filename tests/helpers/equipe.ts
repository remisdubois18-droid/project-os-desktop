/**
 * Équipe d'essai (D-533) : de vrais Espaces de travail et de vraies clés, un registre des lots et un dossier d'équipe réduits au nécessaire. Le
 * registre vit dans la base de chaque poste, pour qu'une base restaurée le ramène en arrière avec elle.
 */
import { randomUUID } from 'node:crypto';
import { MemorySecretStore, scopedSecrets } from '../../src/backend/app/secrets';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ModuleContext } from '../../src/backend/modules/types';
import { openOp, readEnvelope, sealOp } from '../../src/backend/modules/team/keys/envelope';
import { attachTeamPorts, type TeamLog, type TeamPlaces } from '../../src/backend/modules/team/members/ports';
import { TeamFolderAway } from '../../src/backend/modules/team/transport/folder/causes';
import { teamMembersOf } from '../../src/backend/modules/team/members/service';
import { instantOf } from '../../src/backend/modules/team/members/membership';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import type { TeamActiveView } from '../../src/core/contracts/api/team';
import { TEAM_ENVELOPE_FORMAT, TEAM_ENVELOPE_VERSION, TeamTransportError, teamScopeKey, type TeamCut, type TeamHeads, type TeamScope, type TeamTransport } from '../../src/core/contracts/team';
import { PosError } from '../../src/core/contracts/errors';
import { formatHlc, parseHlc } from '../../src/core/team/hlc';
import { extendHeads, isWellDated } from '../../src/core/team/merge';
import type { TestEnv } from './backend';

const TEAM: TeamScope = { kind: 'team' };

/** Dossier d'équipe en mémoire. `failAt` : le geste réseau de ce rang échoue ; `before` : ce qu'un tiers y fait juste avant un geste. */
export class SharedPlace {
  readonly lots = new Map<string, Buffer[]>();
  readonly blobs = new Map<string, Uint8Array>();
  /** Autres exemplaires déposés sous le même nom, lus avant le vrai. */
  readonly decoys = new Map<string, Uint8Array[]>();
  /** Contenus tenus par un autre logiciel. */
  readonly busy = new Set<string>();
  readonly signed = new Set<string>();
  readonly pulses = new Map<string, Uint8Array>();
  teamId: string | null = null;
  failAt: number | null = null;
  calls = 0;

  private step(): void {
    this.calls += 1;
    if (this.failAt !== null && this.calls >= this.failAt) throw new TeamTransportError('away', 'Dossier injoignable (essai).');
  }
  digest = (bytes: Uint8Array): string => readEnvelope(bytes)!.sha256;

  transport(deviceId: string | null): TeamTransport {
    const at = (scope: string, id: string) => `${scope} ${id}`;
    const nameOf = (ref: { kind: string; name: string }) => `${ref.kind}/${ref.name}`;
    return {
      heads: async () => (this.step(), [...this.lots].map(([key, list]) => ({ scope: key.split(' ')[0]!, deviceId: key.split(' ')[1]!, first: 1, seq: list.length, sha256: this.digest(list.at(-1)!) }))),
      read: async ({ scope, deviceId: id, from, to }) => (this.step(), (this.lots.get(at(scope, id)) ?? []).slice(from - 1, to)),
      append: async (scope, from, envelopes) => {
        this.step();
        const list = this.lots.get(at(scope, deviceId!)) ?? [];
        envelopes.forEach((bytes, i) => {
          const seq = from + i;
          const there = list[seq - 1];
          if (there && !there.equals(bytes)) throw new TeamTransportError('taken', 'Numéro déjà pris (essai).');
          if (seq > list.length + 1) throw new TeamTransportError('gap', 'Trou (essai).', list.length);
          if (!there) list.push(Buffer.from(bytes));
        });
        this.lots.set(at(scope, deviceId!), list);
      },
      acknowledge: async () => (this.step(), void this.signed.add(deviceId!)),
      signs: async () => (this.step(), [...this.signed].map((id) => ({ deviceId: id, at: '2026-12-24T08:00:00.000Z', received: {} }))),
      pulse: async (bytes) => (this.step(), void (bytes === null ? this.pulses.delete(deviceId!) : this.pulses.set(deviceId!, bytes))),
      pulses: async () => (this.step(), [...this.pulses].map(([id, bytes]) => ({ deviceId: id, at: '2026-12-24T08:00:00.000Z', bytes }))),
      retire: async () => undefined,
      putBlob: async (ref, bytes) => (this.step(), void this.blobs.set(nameOf(ref), bytes)),
      getBlob: async (ref, _signal, fits = () => true) => {
        this.step();
        if (this.busy.has(nameOf(ref))) throw new TeamFolderAway('busy');
        const real = this.blobs.get(nameOf(ref));
        return [...(this.decoys.get(nameOf(ref)) ?? []), ...(real ? [real] : [])].find((bytes) => fits(bytes)) ?? null;
      },
      listBlobs: async () => (this.step(), []),
      removeBlob: async (ref) => (this.step(), void this.blobs.delete(nameOf(ref))),
      watch: () => () => undefined,
    };
  }
}

class TestLog implements TeamLog {
  constructor(private readonly post: TestPost) {
    this.db.exec(`CREATE TABLE IF NOT EXISTS essai_lots (scope TEXT, device_id TEXT, seq INTEGER, sha256 TEXT, stamp TEXT, seen TEXT, bytes TEXT, sent INTEGER, PRIMARY KEY (scope, device_id, seq));
      CREATE TABLE IF NOT EXISTS essai_moi (team_id TEXT, device_id TEXT)`);
  }
  private get db() {
    return this.post.session.db;
  }
  private me = () => this.db.get<{ team_id: string; device_id: string }>('SELECT * FROM essai_moi')!;

  begin({ teamId, deviceId }: { teamId: string; deviceId: string }): void {
    if (this.db.get<{ team_id: string }>('SELECT * FROM essai_moi')?.team_id !== teamId) this.db.run('DELETE FROM essai_lots');
    this.db.run('DELETE FROM essai_moi');
    this.db.run('INSERT INTO essai_moi VALUES (?, ?)', teamId, deviceId);
  }
  end(): void {
    this.db.exec('DELETE FROM essai_lots; DELETE FROM essai_moi');
  }
  lastSeq(deviceId: string): number {
    return this.db.get<{ n: number | null }>(`SELECT max(seq) AS n FROM essai_lots WHERE scope = 'team' AND device_id = ?`, deviceId)?.n ?? 0;
  }
  draft() {
    const { device_id: deviceId } = this.me();
    const seen: TeamHeads = Object.fromEntries(this.db.all<{ device_id: string; n: number }>(`SELECT device_id, max(seq) AS n FROM essai_lots WHERE scope = 'team' AND device_id <> ? GROUP BY device_id`, deviceId).map((r) => [r.device_id, { seq: r.n, sha256: this.row(r.device_id, r.n)!.sha256 }]));
    const latest = this.db.get<{ s: string | null }>('SELECT max(stamp) AS s FROM essai_lots')?.s;
    const wall = Math.max(Date.now(), latest ? parseHlc(latest).wall + 1 : 0);
    return { seq: this.lastSeq(deviceId) + 1, stamp: formatHlc({ wall, counter: 0, node: deviceId }), seen };
  }
  takeBack(at: { teamId: string; deviceId: string }): void {
    this.begin(at);
  }
  write({ method, acts, memberId, identity, key }: Parameters<TeamLog['write']>[0]) {
    const { seq, stamp, seen } = this.draft();
    const previous = seq === 1 ? null : this.row(identity.deviceId, seq - 1)!;
    const before: TeamHeads = previous ? JSON.parse(previous.seen) : {};
    const news: TeamHeads = Object.fromEntries(Object.entries(seen).filter(([id, h]) => h.seq !== before[id]?.seq));
    const sealed = sealOp(
      identity,
      { format: TEAM_ENVELOPE_FORMAT, version: TEAM_ENVELOPE_VERSION, teamId: identity.teamId, scope: TEAM, deviceId: identity.deviceId, seq, previous: previous?.sha256 ?? null, stamp, seen: news, teamSeen: {}, keyId: key.keyId },
      { id: randomUUID(), gestureId: randomUUID(), memberId, method, at: instantOf(stamp), schema: 'c'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts: [...acts] },
      key.key,
    );
    this.keep(identity.deviceId, seq, sealed.sha256, stamp, seen, sealed.bytes, 0);
    return { deviceId: identity.deviceId, seq, sha256: sealed.sha256, stamp, seen, acts };
  }
  private keep(deviceId: string, seq: number, sha: string, stamp: string, seen: TeamHeads, bytes: Buffer, sent: 0 | 1): void {
    this.db.run(`INSERT INTO essai_lots VALUES ('team', ?, ?, ?, ?, ?, ?, ?)`, deviceId, seq, sha, stamp, JSON.stringify(seen), bytes.toString('base64'), sent);
  }
  private row = (deviceId: string, seq: number) => this.db.get<{ sha256: string; seen: string; bytes: string; stamp: string }>(`SELECT * FROM essai_lots WHERE scope = 'team' AND device_id = ? AND seq = ?`, deviceId, seq);

  heldFrom = (): TeamCut => ({});
  digestOf = (): null => null;
  ownDigest = (scope: string, seq: number): string | null => (scope === 'team' ? this.row(this.me().device_id, seq)?.sha256 ?? null : null);

  /** Lots lus que rien ne permet encore de ranger. */
  private unread: ReadonlyMap<string, readonly Uint8Array[]> = new Map();
  pending(): ReturnType<TeamLog['pending']> {
    const lots = [...this.unread.values()].flat();
    return {
      mark: String(lots.length),
      acts: (keyOf) => lots.flatMap((bytes) => {
        const { envelope } = readEnvelope(bytes)!;
        const key = keyOf(envelope.header.keyId);
        return ((key && openOp(envelope, key)?.acts) ?? []).map((act) => ({ by: envelope.header.deviceId, act }));
      }),
    };
  }
  closers = (scope: string): readonly string[] =>
    scope === 'team' ? [...new Set(this.db.all<{ bytes: string }>("SELECT bytes FROM essai_lots WHERE scope = 'team'").map((r) => readEnvelope(Buffer.from(r.bytes, 'base64'))!.envelope.header.keyId))] : [];

  readonly refusedFrom = (): [] => [];
  waiting = (): boolean => this.db.get('SELECT 1 FROM essai_lots WHERE sent = 0 AND device_id = ?', this.me().device_id) !== undefined;
  /** Les lots des projets, que ce registre réduit ne porte pas, sont posés par l'essai. */
  readonly elsewhere = new Map<string, TeamHeads>();
  received = (scope: string): TeamHeads | null =>
    scope === 'team' ? Object.fromEntries(this.db.all<{ device_id: string; n: number }>('SELECT device_id, max(seq) AS n FROM essai_lots GROUP BY device_id').map((r) => [r.device_id, { seq: r.n, sha256: this.row(r.device_id, r.n)!.sha256 }])) : this.elsewhere.has(scope) || this.follows(scope) ? this.elsewhere.get(scope) ?? {} : null;
  /** Suit une portée dont il a, ou a eu, une clé ou un droit ; ici : toutes, sauf celles que l'essai retire. */
  follows = (_scope: string): boolean => true;

  async recover(heads: Parameters<TeamLog['recover']>[0], transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const { device_id: id } = this.me();
    for (const head of heads) {
      const lots = await transport.read({ scope: head.scope, deviceId: id, from: 1, to: head.seq }, signal);
      const first = lots.findIndex((bytes, i) => this.row(id, i + 1)?.sha256 !== readEnvelope(bytes)!.sha256) + 1;
      this.db.run('DELETE FROM essai_lots WHERE device_id = ? AND seq >= ?', id, first);
      this.post.members.membership.drop(id, first);
    }
    await this.receiveAll(transport, signal);
  }
  async send(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const { device_id: id } = this.me();
    for (const r of this.db.all<{ seq: number; bytes: string }>('SELECT * FROM essai_lots WHERE device_id = ? AND sent = 0 ORDER BY seq', id)) {
      await transport.append('team', r.seq, [Buffer.from(r.bytes, 'base64')], signal);
      this.db.run('UPDATE essai_lots SET sent = 1 WHERE device_id = ? AND seq = ?', id, r.seq);
    }
  }
  /** Prend tout ce qui peut l'être, dans l'ordre des dépendances. Un lot illisible ou pas encore vérifiable attend. */
  async receiveAll(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const { membership } = this.post.members;
    const heads = (await transport.heads(signal)).filter((h) => h.scope === 'team');
    const waiting = new Map<string, Uint8Array[]>();
    for (const h of heads) waiting.set(h.deviceId, await transport.read({ scope: 'team', deviceId: h.deviceId, from: this.lastSeq(h.deviceId) + 1, to: h.seq }, signal));
    this.unread = waiting;
    for (let moved = true; moved; ) {
      moved = false;
      for (const [deviceId, lots] of waiting) {
        for (; lots.length > 0; lots.shift()) {
          const read = readEnvelope(lots[0]!);
          const header = read?.envelope.header;
          const seq = this.lastSeq(deviceId) + 1;
          if (!read || !header || header.seq !== seq || header.deviceId !== deviceId || teamScopeKey(header.scope) !== 'team' || membership.verify(read) !== 'ok') break;
          if (seq > 1 && header.previous !== this.row(deviceId, seq - 1)!.sha256) break;
          const cited = Object.entries(header.seen).map(([id, c]) => ({ row: this.row(id, c.seq), sha256: c.sha256 }));
          if (cited.some((c) => c.row?.sha256 !== c.sha256)) break;
          const key = membership.ring().get(TEAM, header.keyId);
          const op = key && openOp(read.envelope, key);
          const previous = this.row(deviceId, seq - 1);
          const seen = extendHeads(previous ? (JSON.parse(previous.seen) as TeamHeads) : {}, header.seen);
          if (!op || !seen || !isWellDated(header.stamp, previous?.stamp ?? null)) break;
          this.post.session.tx(() => {
            this.keep(deviceId, seq, read.sha256, header.stamp, seen, Buffer.from(lots[0]!), 1);
            membership.receive({ deviceId, seq, sha256: read.sha256, stamp: header.stamp, seen, acts: op.acts });
          });
          moved = true;
        }
      }
    }
  }
}

/** Un ordinateur : son application, son coffre, son Espace de travail. */
export class TestPost {
  readonly store = new MemorySecretStore();
  app!: BackendApp;
  log!: TestLog;
  private readonly secrets = scopedSecrets(this.store, 'team');

  constructor(
    readonly env: TestEnv,
    readonly place: SharedPlace,
    readonly name: string,
  ) {}
  async start(): Promise<this> {
    this.app = this.env.makeApp({ secrets: this.store, settingsDir: `${this.env.root}/${this.name}` });
    await this.app.call('workspace.create', { directory: `${this.env.root}/${this.name}-espace`, name: this.name });
    return this.attach();
  }
  attach(): this {
    this.log = new TestLog(this);
    const { place } = this;
    const places: TeamPlaces = {
      open: async (_folder, expect, { teamId, deviceId }) => {
        if ((expect === 'empty') !== (place.teamId === null) || (expect === 'team' && teamId !== null && teamId !== place.teamId)) throw new PosError('CONFLICT', 'Ce dossier ne convient pas (essai).');
        return place.transport(deviceId);
      },
      unfinished: () => null,
      firstLots: async () => new Map<string, Uint8Array | null>(),
      adopt: () => {
        place.teamId ??= this.members.membership.self()!.team_id;
      },
      forget: () => undefined,
      soon: () => undefined,
      aside: async (work) => void (await work(place.transport(this.members.membership.self()!.device_id), AbortSignal.timeout(5_000)).catch(() => undefined)),
      lastSeenAt: () => null,
    };
    // Ce registre réduit n'échange aucune fiche.
    attachTeamPorts(this.session, { log: this.log, places, cards: { cardOf: (_name, personId) => personId, share: () => undefined, rename: () => undefined } });
    return this;
  }
  get session(): WorkspaceSession {
    return this.app.currentSession!;
  }
  get ctx(): ModuleContext {
    return { app: this.app, secrets: this.secrets, requireSession: () => this.session } as unknown as ModuleContext;
  }
  get members() {
    return teamMembersOf(this.session, this.ctx);
  }
  call: BackendApp['call'] = (...args) => this.app.call(...args);
  async view(): Promise<TeamActiveView> {
    const view = await this.app.call('team.overview');
    if (view.kind !== 'active') throw new Error(`${this.name} : ${view.kind}`);
    return view;
  }
  /** Un passage d'échange, dans l'ordre décrit par `members/ports.ts`. */
  async pass(): Promise<void> {
    const signal = AbortSignal.timeout(5_000);
    const { membership, entrance, renewal } = this.members;
    const transport = () => this.place.transport(membership.self()!.device_id);
    if (!membership.self()) return;
    if (membership.self()!.status === 'joining') await entrance.pass(transport(), signal);
    if (membership.self()?.status !== 'active') return;
    await renewal.pass(transport(), signal);
    await this.log.send(transport(), signal);
    await this.log.receiveAll(transport(), signal);
    membership.settle();
    await entrance.pass(transport(), signal);
    await this.log.send(transport(), signal);
    await transport().acknowledge({}, signal);
  }
}

export async function passAll(posts: readonly TestPost[], times = 3): Promise<void> {
  for (let i = 0; i < times; i += 1) for (const post of posts) await post.pass();
}

/** Invite, demande, compare les mots et admet : le chemin ordinaire. */
export async function admit(by: TestPost, post: TestPost, who: Parameters<TestPost['members']['entrance']['invite']>[0]): Promise<void> {
  const { code } = await by.call('team.invite', { who });
  await by.pass();
  await post.call('team.join', { code, deviceLabel: `Poste de ${post.name}`, folderPath: '/equipe' });
  await passAll([post, by, post], 1);
  const shown = await post.call('team.overview');
  const [request] = (await by.view()).requests;
  if (shown.kind !== 'joining' || !request || shown.controlWord !== request.controlWord) throw new Error('Mots de contrôle différents.');
  await by.call('team.answerRequest', { requestId: request.id, accept: true });
  await passAll([by, post, by, post], 1);
}
