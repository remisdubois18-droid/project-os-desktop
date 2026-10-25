/**
 * DOUBLE DE TEST de l'hôte isolé (tests du courtier, du journal, de la révocation et de l'installation). Il N'EXÉCUTE
 * PAS le code de l'extension : il joue un « programme » TypeScript écrit par le test, qui appelle le courtier comme le
 * ferait le code isolé. Il ne prouve rien sur l'isolation : l'hôte réel (`src/main/extension-host`) est vérifié par
 * `tests/e2e/extensions-host.spec.ts`. N'existe que dans les tests ; le produit n'a aucun repli de ce genre.
 */
import type { IsolationStatus } from '../../../src/core/contracts/api/extensions';
import type { ExtensionHost, HostCall, HostReply, HostRunOutcome, HostRunRequest, RunClock } from '../../../src/backend/modules/extensions/host-port';

export interface ProgramContext {
  request: HostRunRequest;
  /** Appel au courtier avec le jeton de l'exécution. */
  call(capability: string, params: unknown): Promise<HostReply>;
  /** Appel brut (jeton ou forme choisis par le test). */
  raw(message: HostCall | unknown): Promise<HostReply>;
  /** Vrai si l'hôte a reçu l'ordre d'arrêter cette exécution. */
  stopped(): boolean;
}

export type Program = (ctx: ProgramContext) => Promise<unknown>;

export class FakeHost implements ExtensionHost {
  /**
   * Plateforme annoncée : `linux`, seule plateforme où la règle des extensions à code (`src/core/extensions/platform.ts`)
   * admet le code ; elle échoue fermée pour toute autre valeur (reprise SEC-2d, C-1). Les essais d'une autre plateforme
   * remplacent ce statut.
   */
  isolation: IsolationStatus = { available: true, platform: 'linux', mechanism: 'double de test (aucune isolation)', reason: 'Double de test.' };
  program: Program = async () => null;
  /** Requêtes « coupées par l'isolation » rendues avec l'issue (X4-3). */
  blockedRequests = 0;
  readonly requests: HostRunRequest[] = [];
  /** Courtier de la dernière exécution, conservé pour rejouer des appels après la fin. */
  lastBroker: ((call: HostCall) => Promise<HostReply>) | null = null;
  /** Suspensions du décompte demandées par le courtier (M2-N-4) : `paused` vrai entre une pause et sa reprise. */
  readonly clockEvents: string[] = [];
  paused = 0;
  private readonly clock: RunClock = {
    pause: () => {
      this.paused++;
      this.clockEvents.push('pause');
      let done = false;
      return () => {
        if (done) return;
        done = true;
        this.paused--;
        this.clockEvents.push('reprise');
      };
    },
  };
  /** Fin du programme de la dernière exécution (il peut continuer après un arrêt, comme un code isolé sans processus). */
  programDone: Promise<unknown> = Promise.resolve();
  private readonly stops = new Map<string, string>();
  private readonly waiters = new Map<string, () => void>();

  status(): IsolationStatus {
    return this.isolation;
  }

  async run(request: HostRunRequest, withClock: (call: HostCall, clock: RunClock) => Promise<HostReply>): Promise<HostRunOutcome> {
    this.requests.push(request);
    const broker = (call: HostCall) => withClock(call, this.clock);
    this.lastBroker = broker;
    let seq = 0;
    const ctx: ProgramContext = {
      request,
      call: (capability, params) => broker({ token: request.token, seq: ++seq, capability, params }),
      raw: (message) => broker(message as HostCall),
      stopped: () => this.stops.has(request.runId),
    };
    const stoppedPromise = new Promise<HostRunOutcome>((resolve) =>
      this.waiters.set(request.runId, () => resolve({ outcome: 'stopped', message: `Exécution arrêtée : ${this.stops.get(request.runId)}.`, isolation: null })),
    );
    try {
      const running = this.program(ctx);
      this.programDone = running.catch(() => undefined);
      const result = await Promise.race([running.then((r) => ({ outcome: 'completed' as const, message: 'Terminée.', result: r, isolation: null })), stoppedPromise]);
      const out: HostRunOutcome = this.stops.has(request.runId) ? { outcome: 'stopped', message: `Exécution arrêtée : ${this.stops.get(request.runId)}.`, isolation: null } : result;
      return this.blockedRequests > 0 ? { ...out, blockedRequests: this.blockedRequests } : out;
    } catch (e) {
      return { outcome: 'failed', message: e instanceof Error ? e.message : String(e), isolation: null };
    } finally {
      this.waiters.delete(request.runId);
    }
  }

  stop(runId: string, reason: string): boolean {
    if (!this.waiters.has(runId)) return false;
    this.stops.set(runId, reason);
    this.waiters.get(runId)!();
    return true;
  }

  dispose(): void {
    for (const id of [...this.waiters.keys()]) this.stop(id, 'fermeture');
  }
}
