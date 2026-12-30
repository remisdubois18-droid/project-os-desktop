/**
 * La partie locale vue du processus principal (US-017, D-331) : elle vit dans un processus séparé
 * (`src/backend/process/service.ts`), le principal n'en garde qu'un **miroir** de ce qu'il doit savoir sans attendre
 * (réglages du poste, espace ouvert, ouverture en cours, armement du micro, dossier des documents) et relaie le reste.
 * Ainsi une requête longue (recherche, import, génération) ne fige plus la fenêtre : la boucle du principal reste libre.
 *
 * En retour, le principal sert à la partie locale ce qui n'existe que chez lui : méthodes du shell (dialogues,
 * presse-papiers, rappels), impression en PDF, hôte des extensions à code, lancement des processus Node séparés.
 * Sans Electron ici : `backend-host.ts` y branche le `utilityProcess`.
 */
import type { ApiResponse } from '../core/contracts/api';
import type { PackedResponse } from '../core/contracts/bridge-pack';
import type { ChangeNotice, WorkspaceInfo, WorkspaceOpening } from '../core/contracts/entities';
import { PosError, type PosErrorData } from '../core/contracts/errors';
import type { ScanKind, ScanResult } from '../core/documents/scan-text';
import type { OnePageInput, SealedOutcome, XlsbPageInput } from '../core/documents/sealed-readers';
import type { OdbReadInput } from '../core/imports/odb-reader';
import { MicrophoneGate } from '../backend/app/media-gate';
import type { HtmlPrinter, PrintOptions } from '../backend/app/print-gate';
import type { AppSettings } from '../backend/app/settings';
import type { LockOutcome, LockReadiness, LockReason } from '../backend/app/workspace-lock';
import type { ExtensionHost, HostCall, HostReply, HostRunRequest, RunClock } from '../backend/modules/extensions/host-port';
import type { HandlerTable } from '../backend/modules/types';
import type { NodeChild, NodeProcessHost } from '../backend/util/node-process';
import type { BackendInit, BackendMirror, InvokeRequest, NodeForkRequest, NodeMessage, NodeOut, SettingsPatch } from '../backend/process/protocol';
import { RpcClosedError, type RpcPeer } from '../backend/process/rpc';

export interface BackendClientDeps {
  /** Méthodes servies ici (shell, communications) : leurs noms sont remis à la partie locale. */
  hostHandlers: HandlerTable;
  printer: HtmlPrinter;
  extensionHost: ExtensionHost;
  nodeHost: NodeProcessHost;
  /** SAP-06 : lecteur du texte des PDF en bac à sable (`pdf-text-host.ts`) ; absent : la partie locale lit par son processus séparé. */
  pdfTextReader?: { read(bytes: Uint8Array): Promise<unknown>; readXml(bytes: Uint8Array): Promise<unknown> };
  /** D-652 : proxy réglé dans Windows pour une origine (`proxy-finder.ts`) ; absent : liaison directe. */
  findProxy?: (origin: unknown) => Promise<string>;
  /** SAP-06 : sections OneNote et export XLSB en bac à sable (`received-file-hosts.ts`) ; absents : la lecture est refusée. */
  /** D-1084 : texte reconnu sur une image ou un PDF scanné (`scan-text-host.ts`). */
  readScan?: (input: { kind: ScanKind; bytes: Uint8Array }) => Promise<ScanResult>;
  readOne?: (input: OnePageInput, limits: { timeoutMs: number }) => Promise<SealedOutcome>;
  convertXlsb?: (input: XlsbPageInput) => Promise<SealedOutcome>;
  /** D-751 : bases LibreOffice, de même. */
  readOdb?: (input: OdbReadInput) => Promise<SealedOutcome>;
}

/** Réponse rendue quand la partie locale ne répond plus (processus arrêté). */
const GONE: PosErrorData = { code: 'INTERNAL', message: 'La partie locale de l’application s’est arrêtée : relancez Project OS.' };

export class BackendClient {
  private m: BackendMirror | null = null;
  private patchSeq = 0;
  /** Armement du micro recopié de la partie locale : les permissions du navigateur se décident ici, sans attendre. */
  readonly microphone = new MicrophoneGate();
  private readonly changeListeners = new Set<(n: ChangeNotice[]) => void>();
  private readonly workspaceListeners = new Set<(w: WorkspaceInfo | null) => void>();
  private readonly openingListeners = new Set<(o: WorkspaceOpening | null) => void>();
  /** Écritures de réglages envoyées et pas encore confirmées par la partie locale. */
  private readonly patches = new Set<Promise<unknown>>();
  private readonly stopNodeChildren: () => void;

  constructor(
    private readonly peer: RpcPeer,
    deps: BackendClientDeps,
  ) {
    peer.on<BackendMirror>('mirror', (m) => this.adopt(m));
    peer.on<ChangeNotice[]>('data.changed', (n) => {
      for (const l of this.changeListeners) l(n);
    });
    peer.on<WorkspaceInfo | null>('workspace.changed', (w) => {
      for (const l of this.workspaceListeners) l(w);
    });
    peer.on<WorkspaceOpening | null>('workspace.opening', (o) => {
      for (const l of this.openingListeners) l(o);
    });
    peer.handle<{ method: string; params: unknown }>('host', async ({ method, params }) => {
      const fn = Object.prototype.hasOwnProperty.call(deps.hostHandlers, method) ? deps.hostHandlers[method] : undefined;
      if (!fn) throw new PosError('UNSUPPORTED', `Méthode non servie par le processus principal : ${method}.`);
      const result = await (fn as (p: unknown) => unknown)(params);
      // Réglage du poste écrit par la méthode (rappels, raccourcis) : sa réussite est attendue, son refus rendu à l'écran.
      await this.settledSettings();
      return result;
    });
    peer.handle<{ html: string; options: PrintOptions }>('print', ({ html, options }) => deps.printer.htmlToPdf(html, options));
    const { findProxy } = deps;
    peer.handle<{ origin: unknown }>('proxy.find', ({ origin }) => (findProxy ? findProxy(origin) : 'DIRECT'));
    // SAP-06 : sans lecteur ici, la partie locale reçoit « illisible » plutôt qu'une lecture hors bac à sable cachée.
    const pdfTextReader = deps.pdfTextReader;
    peer.handle<{ bytes: Uint8Array }>('pdf.text', ({ bytes }) => (pdfTextReader ? pdfTextReader.read(Uint8Array.from(bytes)) : { ok: false, error: 'unreadable' }));
    peer.handle<{ bytes: Uint8Array }>('pdf.xml', ({ bytes }) => (pdfTextReader ? pdfTextReader.readXml(Uint8Array.from(bytes)) : { ok: false, error: 'unreadable' }));
    const { readOne, convertXlsb, readOdb, readScan } = deps;
    const unavailable: SealedOutcome = { ok: false, reason: 'stopped' };
    peer.handle<{ input: OnePageInput; timeoutMs: number }>('one.read', ({ input, timeoutMs }) => (readOne ? readOne({ mode: input.mode, module: Uint8Array.from(input.module), input: Uint8Array.from(input.input) }, { timeoutMs }) : unavailable));
    peer.handle<{ input: XlsbPageInput }>('xlsb.convert', ({ input }) => (convertXlsb ? convertXlsb({ engine: Uint8Array.from(input.engine), worker: Uint8Array.from(input.worker), source: Uint8Array.from(input.source) }) : unavailable));
    peer.handle<{ input: OdbReadInput }>('odb.read', ({ input }) => (readOdb ? readOdb(input) : unavailable));
    peer.handle<{ input: { kind: ScanKind; bytes: Uint8Array } }>('scan.read', ({ input }) => (readScan ? readScan({ kind: input.kind, bytes: Uint8Array.from(input.bytes) }) : { ok: false, error: 'stopped' }));
    serveExtensionHost(peer, deps.extensionHost);
    this.stopNodeChildren = serveNodeHost(peer, deps.nodeHost);
  }

  /** Partie locale arrêtée : les processus Node lancés pour elle sont arrêtés aussi (aucun orphelin). */
  closed(): void {
    this.stopNodeChildren();
  }

  /** Attend les écritures de réglages en cours ; lève la première refusée. */
  private async settledSettings(): Promise<void> {
    const waiting = [...this.patches];
    if (waiting.length > 0) await Promise.all(waiting);
  }

  /** Construit la partie locale (réglages, coffre, modules) ; rend quand elle est prête. */
  async start(init: Omit<BackendInit, 'hostMethods'>, hostMethods: readonly string[]): Promise<void> {
    this.adopt(await this.peer.request<BackendMirror>('init', { ...init, hostMethods: [...hostMethods] } satisfies BackendInit));
  }

  private adopt(m: BackendMirror): void {
    // Réglage changé ici et pas encore appliqué là-bas : la valeur d'ici est gardée jusqu'à l'accusé.
    const settings = this.m && m.settingsAck < this.patchSeq ? this.m.settings : m.settings;
    this.m = { ...m, settings };
    this.microphone.adopt(m.microphone);
  }

  private mirror(): BackendMirror {
    if (!this.m) throw new Error('Partie locale pas encore démarrée.');
    return this.m;
  }

  /** Réglages du poste : lus sur le miroir ; écrits ici aussitôt, puis par la partie locale (seule à écrire le fichier). */
  readonly settings = {
    get: (): AppSettings => structuredClone(this.mirror().settings),
    update: (fn: (draft: AppSettings) => void): AppSettings => {
      const before = this.mirror().settings;
      const draft = structuredClone(before);
      fn(draft);
      const patch: Partial<AppSettings> = {};
      for (const key of Object.keys(draft) as (keyof AppSettings)[]) {
        if (JSON.stringify(draft[key]) !== JSON.stringify(before[key])) (patch as Record<string, unknown>)[key] = draft[key];
      }
      if (Object.keys(patch).length === 0) return structuredClone(draft);
      const seq = ++this.patchSeq;
      this.m = { ...this.mirror(), settings: draft };
      const sent = this.peer.request('settings.patch', { seq, patch } satisfies SettingsPatch);
      this.patches.add(sent);
      // Écriture sans appel de l'écran pour l'attendre (minuterie, icône) : un refus est dit sur la console.
      sent
        .catch((e: unknown) => console.warn(`[partie-locale] réglage du poste non enregistré : ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => this.patches.delete(sent));
      return structuredClone(draft);
    },
  };

  get currentInfo(): WorkspaceInfo | null {
    return this.m?.workspace ?? null;
  }

  get documentsDir(): string | null {
    return this.m?.documentsDir ?? null;
  }

  get projectFolders(): readonly string[] {
    return this.m?.projectFolders ?? [];
  }

  get isOpening(): boolean {
    return this.m?.opening ?? false;
  }

  get alive(): boolean {
    return !this.peer.isClosed;
  }

  /**
   * Appel de l'écran, relayé ; ne lève jamais (comme `BackendApp.invoke`). Une grande réponse arrive emballée en texte et
   * repart telle quelle vers l'écran, qui la déballe (`bridge-pack.ts`) : ce processus ne la parcourt jamais.
   */
  async invoke(method: string, params: unknown, options?: { batch: string }): Promise<ApiResponse | PackedResponse> {
    try {
      return await this.peer.request<ApiResponse | PackedResponse>('invoke', { method, params, ...(options ? { batch: options.batch } : {}) } satisfies InvokeRequest);
    } catch (e) {
      if (e instanceof RpcClosedError) return { ok: false, error: GONE };
      return { ok: false, error: { code: 'INTERNAL', message: e instanceof Error ? e.message : String(e) } };
    }
  }

  abortOpenBatch(): void {
    this.peer.emit('abortBatch');
  }

  onChange(listener: (n: ChangeNotice[]) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  onWorkspaceChanged(listener: (w: WorkspaceInfo | null) => void): () => void {
    this.workspaceListeners.add(listener);
    return () => this.workspaceListeners.delete(listener);
  }

  onWorkspaceOpening(listener: (o: WorkspaceOpening | null) => void): () => void {
    this.openingListeners.add(listener);
    return () => this.openingListeners.delete(listener);
  }

  prepareReopen(): Promise<string | null> {
    return this.peer.request<string | null>('prepareReopen');
  }

  reopenLast(): Promise<{ info: WorkspaceInfo | null; error: PosErrorData | null }> {
    return this.peer.request<{ info: WorkspaceInfo | null; error: PosErrorData | null }>('reopenLast').catch(() => ({ info: null, error: GONE }));
  }

  /** L'espace ouvert peut-il se verrouiller maintenant (FDP-04) ? */
  lockReadiness(): Promise<LockReadiness> {
    return this.peer.request<LockReadiness>('lockReadiness');
  }

  /** Verrouille l'espace ouvert : fermé, clé oubliée ; à n'appeler qu'une fois les saisies de l'écran à l'abri. */
  lockWorkspace(reason: LockReason): Promise<LockOutcome> {
    return this.peer.request<LockOutcome>('lockWorkspace', { reason });
  }

  /** Fermeture : ouverture en cours annulée puis attendue, espace fermé (verrou et base libérés). */
  async shutdown(): Promise<void> {
    await this.peer.request('shutdown');
  }

  /** Fin de session du système : l'espace est fermé sans attendre de réponse, puis la partie locale s'arrête. */
  dispose(): void {
    this.peer.emit('dispose');
  }
}

/* ------------------------------------------------------------------ hôte des extensions, servi ici */

function serveExtensionHost(peer: RpcPeer, host: ExtensionHost): void {
  const clocks = new Map<string, RunClock>();
  const resumes = new Map<number, () => void>();
  peer.handle<HostRunRequest>('ext.run', async (request) => {
    try {
      return await host.run(request, (call: HostCall, clock: RunClock) => {
        clocks.set(request.runId, clock);
        return peer.request<HostReply>('ext.broker', { runId: request.runId, call });
      });
    } finally {
      clocks.delete(request.runId);
    }
  });
  peer.on<{ runId: string; reason: string }>('ext.stop', ({ runId, reason }) => void host.stop(runId, reason));
  peer.on<{ runId: string; pauseId: number }>('ext.pause', ({ runId, pauseId }) => {
    const clock = clocks.get(runId);
    if (clock) resumes.set(pauseId, clock.pause());
  });
  peer.on<{ pauseId: number }>('ext.resume', ({ pauseId }) => {
    const resume = resumes.get(pauseId);
    resumes.delete(pauseId);
    resume?.();
  });
}

/* ------------------------------------------------------------------ processus Node séparés, lancés ici */

function serveNodeHost(peer: RpcPeer, host: NodeProcessHost): () => void {
  const children = new Map<number, NodeChild>();
  peer.on<NodeForkRequest>('node.fork', ({ id, modulePath, args, options }) => {
    let child: NodeChild;
    try {
      child = host.fork(modulePath, args, options);
    } catch (e) {
      peer.emit('node.error', { id, message: e instanceof Error ? e.message : String(e) });
      return;
    }
    children.set(id, child);
    const out = (stream: NodeOut['stream']) => (chunk: Buffer | string) =>
      peer.emit('node.out', { id, stream, chunk: typeof chunk === 'string' ? Buffer.from(chunk) : chunk } satisfies NodeOut);
    child.stdout.on('data', out('stdout'));
    child.stderr.on('data', out('stderr'));
    child.on('message', (message) => peer.emit('node.message', { id, message } satisfies NodeMessage));
    child.on('exit', (code) => {
      children.delete(id);
      peer.emit('node.exit', { id, code });
    });
    child.on('error', (e) => {
      children.delete(id);
      peer.emit('node.error', { id, message: e.message });
    });
  });
  peer.on<{ id: number }>('node.kill', ({ id }) => children.get(id)?.kill());
  peer.on<NodeMessage>('node.send', ({ id, message }) => children.get(id)?.send(message));
  return () => {
    for (const child of children.values()) child.kill();
    children.clear();
  };
}
