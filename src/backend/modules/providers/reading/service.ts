/**
 * Accès en lecture de Claude et de ChatGPT aux projets choisis (D-740 à D-743 ; UC-41).
 *
 * Où est quoi : le réglage du poste garde le numéro de l'adresse et l'empreinte de chaque code ; l'Espace de travail chiffré garde les projets et les
 * données ouverts, et la trace. Il faut les deux : un Espace de travail copié sur un autre poste y est coupé. Le code n'est gardé nulle part.
 *
 * L'adresse n'est ouverte que si l'Espace de travail l'est et qu'une application a un accès et un code ; `dispose()` la ferme avec lui. Une lecture ne
 * rend rien si l'accès, ou une donnée, a changé pendant qu'elle se faisait, ni si sa trace n'a pas pu être écrite.
 */
import { randomBytes, randomInt } from 'node:crypto';
import type { ApiParsedParams } from '../../../../core/contracts/api';
import type { ReadingState, ReadOutcome, ReadRecord } from '../../../../core/contracts/api/assistantReading';
import type { Project, ProjectDetail, ProjectSummary } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import { newId } from '../../../../core/domain/ids';
import { classNouns, readClasses, type DataClassKey } from '../../../../core/providers/data-classes';
import { codexBlock } from '../../../../core/providers/reading/codex-config';
import type { ReadAnswer } from '../../../../core/providers/reading/protocol';
import { listedWordIn } from '../../../../core/providers/anonymize';
import { plainText, StableMask } from '../../../../core/providers/reading/stable-mask';
import { READER_APPS, READER_LABELS, type ReaderApp, type ReadToolName } from '../../../../core/providers/reading/tools';
import type { BackendApp } from '../../../app/backend-app';
import { prepareExportTarget, writeExportFile } from '../../../util/export-target';
import { dbStamp } from '../../../db/sqlite';
import { parseJson } from '../../../util/json';
import type { WorkspaceSession } from '../../../workspace/session';
import type { PeopleState } from '../../../../core/contracts/api/people';
import { knownData, type KnownForSend } from '../anonymize';
import { classValuesOf } from '../contexts/classes';
import { addToChatGpt, chatGptFound, removeFromChatGpt, renewInChatGpt } from './chatgpt-file';
import { claudeFile } from './claude-file';
import { hashOfCode, ReadingDoor } from './door';
import type { AppProposals } from './app-proposals';
import { depositChanges, proposeArgs, type ProposeArgs } from './propose';
import { openingRefusal, ProjectReading, readableItems, ReadRefusal, UNKNOWN_PROJECT, type ReadCall } from './read';

const ENTITY = 'provider';
/** Identifiant des avis et des lignes du Journal de cette lecture. */
export const READING_ENTITY = 'lecture';
/** Refus et lectures sont bornés à part : une suite de refus n'efface pas la trace de ce qui a été lu. */
const LOG_MAX = { read: 20_000, refused: 1_000 } as const;
/** Lectures par minute, toutes applications ensemble. */
const PER_MINUTE = 120;
const LOG_SHOWN = 200;
const PORTS = { from: 20_000, to: 40_000 };
const PORT_TRIES = 20;
/** Une donnée change pendant la lecture : elle est refaite, ce nombre de fois au plus. */
const READ_TRIES = 3;
const BATCH_WAIT_MS = 5_000;
const RETRY_DOOR_MS = 30_000;

const CUT = 'L’accès a été coupé ou modifié dans Project OS pendant la lecture. Rien n’est rendu.';
const BUSY = 'Project OS enregistre des changements. Recommencez dans un instant.';
const TOO_MANY = 'Trop de lectures en une minute. Attendez un instant, puis demandez moins de choses à la fois.';
const NOT_ALLOWED = 'La personne n’a pas permis à cette application de proposer des changements. Elle peut le faire dans Project OS, partie « Paramètres », rubrique « Lecture par une IA ».';
const NOT_ACTIVE = 'Ce projet ne peut pas recevoir de changement pour l’instant.';
/** Accord dont le texte annonce la lecture des noms et des choix de champs (D-1356). */
const PROPOSE_FIELDS = 2;
/** Changements reçus par projet en 24 heures. */
const PER_DAY = 50;
const DAY_FULL = `Trop de changements pour ce projet : ${PER_DAY} au plus par jour. Réessayez demain, ou avec moins de changements.`;
const READ_AGAIN = 'Ce repère n’est plus bon : Project OS a été rouvert depuis votre lecture. Relisez l’élément ou le projet, puis recommencez avec le nouveau repère.';
const FAILED = 'Project OS n’a pas pu faire cette lecture. Recommencez, puis regardez Project OS si cela continue.';

interface AccessRow {
  app: ReaderApp;
  projects: string;
  classes: string;
  at: string;
  by_name: string;
  /** 0 : lecture seule. 1 : accord d'avant D-1356, sans les autres champs. 2 : accord en vigueur. */
  propose: number;
}
interface LogRow {
  id: string;
  at: string;
  app: ReaderApp;
  tool: ReadToolName;
  projects: string;
  items: number;
  chars: number;
  outcome: ReadOutcome;
}

const idsIn = (json: string): string[] => {
  const v = parseJson<unknown>(json, []);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms).unref());

export class ReadingService {
  readonly #door: ReadingDoor;
  #mask = new StableMask();
  /** Étiquettes montrées à une application en lisant un projet : elles seules peuvent revenir dans une proposition pour ce projet (D-1142). */
  readonly #seen = new Map<string, Set<string>>();
  /** Dit quelles étiquettes l'application a sous les yeux : elles repartent de 1 à chaque ouverture (D-1142). */
  readonly #mark = randomBytes(4).toString('hex');
  #known: { stamp: string; key: string; data: KnownForSend } | null = null;
  #recent: number[] = [];
  /** Avance à chaque changement d'accès : une lecture commencée avant ne rend rien. */
  #accessTurn = 0;
  /** Accès coupés, même si l'écriture du réglage a échoué. */
  readonly #cut = new Set<ReaderApp>();
  #blocked = false;
  /** Le code écrit dans les réglages de ChatGPT date d'une ouverture passée : il est à renouveler (D-849). */
  #oldCode = true;
  #disposed = false;
  readonly #retry: NodeJS.Timeout;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly app: BackendApp,
    private readonly proposals: AppProposals,
    private readonly call: ReadCall,
  ) {
    this.#door = new ReadingDoor({ hashOf: (a) => this.#hashOf(a) }, (a, tool, args) => this.#read(a, tool, args), app.opts.appVersion);
    this.#retry = setInterval(() => {
      if (this.#blocked || (this.#oldCode && this.#door.isOpen)) void this.settle().catch(() => undefined);
    }, RETRY_DOOR_MS);
    this.#retry.unref();
  }

  dispose(): void {
    this.#disposed = true;
    this.#accessTurn += 1;
    clearInterval(this.#retry);
    this.#door.close();
    this.#known = null;
    this.#mask = new StableMask();
    this.#seen.clear();
  }

  /* ------------------------------------------------------------ Réglage */

  get #station() {
    return this.app.settings.get().assistantReading[this.s.info.id];
  }
  #row(app: ReaderApp): AccessRow | undefined {
    return this.s.db.get<AccessRow>('SELECT app, projects, classes, at, by_name, propose FROM provider_reading_access WHERE app = ?', app);
  }
  /** Accès en vigueur : le réglage du poste et le choix de l'Espace de travail, du même geste. Une ancienne copie restaurée ne rouvre rien. */
  #access(app: ReaderApp): AccessRow | null {
    const own = this.#station?.apps[app];
    const row = this.#cut.has(app) || !own ? undefined : this.#row(app);
    return row && row.at === own!.at ? row : null;
  }
  /** Code qui ouvre une lecture maintenant. */
  #hashOf(app: ReaderApp): string | null {
    return app === 'chatgpt' && this.#oldCode ? null : this.#givenHash(app);
  }
  /** Code donné à l'application, encore bon ou à renouveler. */
  #givenHash(app: ReaderApp): string | null {
    if (this.#gone() || !this.#access(app)) return null;
    return this.#station?.apps[app]?.hash ?? null;
  }
  #gone(): boolean {
    return this.#disposed || this.s.isClosed || this.app.currentSession !== this.s;
  }

  /** Ouvre ou ferme l'adresse d'après les accès en vigueur. */
  async settle(): Promise<void> {
    const station = this.#station;
    if (this.#gone() || !station || !this.#hasReader()) {
      this.#blocked = false;
      this.#door.close();
      return;
    }
    if (!this.#door.isOpen) this.#oldCode = true;
    this.#blocked = !(await this.#door.open(station.port));
    if (!this.#blocked && this.#oldCode && !this.#gone()) this.#renewCode(station.port);
    // Coupé ou fermé pendant l'ouverture.
    if (this.#gone() || !this.#hasReader()) this.#door.close();
  }
  #hasReader(): boolean {
    return READER_APPS.some((a) => this.#givenHash(a) !== null);
  }

  /**
   * Le code de ChatGPT est renouvelé à chaque ouverture de l'adresse, dans son fichier de réglages (D-849). Passage absent : plus aucun code, l'écran
   * propose de l'ajouter de nouveau. Fichier occupé : un nouvel essai suit.
   */
  #renewCode(port: number): void {
    const access = this.#givenHash('chatgpt') === null ? null : this.#access('chatgpt');
    if (access) {
      const code = randomBytes(32).toString('base64url');
      const written = renewInChatGpt(port, code);
      if (written === 'failed') return;
      this.#setApp('chatgpt', { hash: written === 'done' ? hashOfCode(code) : null, at: access.at });
    }
    this.#oldCode = false;
  }

  async state(): Promise<ReadingState> {
    if (this.#blocked) await this.settle();
    const projects = (await this.call('projects.list', {})) as ProjectSummary[];
    const lastOf = (app: ReaderApp) => this.s.db.get<{ at: string }>('SELECT at FROM provider_reading_log WHERE app = ? ORDER BY at DESC, id DESC LIMIT 1', app)?.at ?? null;
    return {
      access: READER_APPS.map((app) => {
        const row = this.#access(app);
        return {
          app,
          on: row !== null,
          projectIds: row ? idsIn(row.projects) : [],
          classes: row ? readClasses(row.classes) : [],
          propose: row !== null && row.propose !== 0,
          fields: row !== null && row.propose >= PROPOSE_FIELDS,
          at: row?.at ?? null,
          by: row?.by_name ?? null,
          hasCode: row !== null && (this.#door.isOpen ? this.#hashOf(app) : this.#givenHash(app)) !== null,
          lastReadAt: lastOf(app),
        };
      }),
      projects: projects.filter((p) => p.status !== 'archived').map((p) => ({ id: p.id, name: p.name, code: p.code, refusal: openingRefusal(this.s, p) })),
      door: this.#blocked ? 'blocked' : this.#door.isOpen ? 'on' : 'off',
      chatGptFound: chatGptFound(),
      waiting: this.proposals.waitingByProject(),
    };
  }

  /** Projets demandés qui peuvent être ouverts ; un seul refus arrête tout. */
  #checked(projectIds: readonly string[]): string[] {
    return [...new Set(projectIds)].map((id) => {
      const project: Project = this.s.projects.get(id);
      const refusal = openingRefusal(this.s, project);
      if (refusal) throw new PosError('FORBIDDEN', `« ${project.name} » ne peut pas être ouvert. ${refusal}`);
      return id;
    });
  }

  #store(app: ReaderApp, projectIds: readonly string[], classes: readonly DataClassKey[], propose: boolean, action: 'providers.reading_opened' | 'providers.reading_changed'): string {
    const at = this.s.now();
    this.s.db.run(
      `INSERT INTO provider_reading_access (app, projects, classes, at, by_name, propose) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (app) DO UPDATE SET projects = excluded.projects, classes = excluded.classes, at = excluded.at, by_name = excluded.by_name, propose = excluded.propose`,
      app,
      JSON.stringify(projectIds),
      JSON.stringify(classes),
      at,
      this.s.actor.name,
      propose ? PROPOSE_FIELDS : 0,
    );
    const what = `${projectIds.length} projet${projectIds.length > 1 ? 's' : ''}, ${classes.length ? `avec ${classNouns(classes)}` : 'sans texte long, personne ni montant'}${propose ? ' ; peut proposer des changements' : ''}`;
    this.#journal(action, app, `Lecture par ${READER_LABELS[app]} : ${what}`);
    return at;
  }
  #journal(action: string, app: ReaderApp, summary: string): void {
    this.s.record({ projectId: null, entityKind: ENTITY, entityId: READING_ENTITY, action, data: { ref: `Lecture par ${READER_LABELS[app]}`, summary } });
  }

  async open(p: ApiParsedParams<'assistantReading.open'>): Promise<ReadingState> {
    if (this.#access(p.app)) throw new PosError('CONFLICT', `L’accès de ${READER_LABELS[p.app]} est déjà ouvert.`);
    const ids = this.#checked(p.projectIds);
    const port = this.#station?.port ?? (await this.#freePort());
    this.#accessTurn += 1;
    const at = this.s.tx(() => this.#store(p.app, ids, readClasses(JSON.stringify(p.classes)), p.propose === true, 'providers.reading_opened'));
    // Sans code : personne ne peut encore entrer.
    this.app.settings.update((d) => {
      const own = (d.assistantReading[this.s.info.id] ??= { port, apps: {} });
      own.apps[p.app] = { hash: null, at };
    });
    this.#cut.delete(p.app);
    await this.settle();
    return this.state();
  }

  async change(p: ApiParsedParams<'assistantReading.change'>): Promise<ReadingState> {
    this.#requireOpen(p.app);
    const ids = this.#checked(p.projectIds);
    this.#accessTurn += 1;
    const hash = this.#givenHash(p.app);
    const at = this.s.tx(() => this.#store(p.app, ids, readClasses(JSON.stringify(p.classes)), p.propose === true, 'providers.reading_changed'));
    this.#setApp(p.app, { hash, at });
    return this.state();
  }

  #requireOpen(app: ReaderApp): void {
    if (!this.#access(app)) throw new PosError('CONFLICT', `L’accès de ${READER_LABELS[app]} est coupé. Ouvrez-le d’abord.`);
  }

  async #freePort(): Promise<number> {
    for (let i = 0; i < PORT_TRIES; i += 1) {
      const port = randomInt(PORTS.from, PORTS.to);
      const probe = new ReadingDoor({ hashOf: () => null }, async () => ({ text: '', isError: true }), '0');
      const free = await probe.open(port);
      probe.close();
      if (free) return port;
    }
    throw new PosError('CONFLICT', 'Aucune adresse libre n’a été trouvée sur ce poste. Recommencez dans un instant.');
  }

  /** Code neuf : 32 octets tirés au hasard. Seule son empreinte est gardée. */
  async #issue(app: ReaderApp, use: (code: string, port: number) => void = () => undefined): Promise<string> {
    this.#requireOpen(app);
    const code = randomBytes(32).toString('base64url');
    const port = this.#station!.port;
    // L'adresse d'abord, le code ensuite (D-849).
    if (app === 'chatgpt' && !(await this.#door.open(port))) {
      this.#blocked = true;
      throw new PosError('CONFLICT', 'L’adresse de lecture est prise par un autre programme de ce poste. Fermez-le ou redémarrez l’ordinateur, puis recommencez.');
    }
    this.#requireOpen(app);
    // L'ancien code tombe d'abord : si la suite échoue, plus aucun ne vaut.
    this.#accessTurn += 1;
    const { at } = this.#access(app)!;
    this.#setApp(app, { hash: null, at });
    try {
      use(code, port);
      this.#setApp(app, { hash: hashOfCode(code), at });
      if (app === 'chatgpt') this.#oldCode = false;
    } catch (e) {
      await this.settle();
      throw e;
    }
    this.s.tx(() => this.#journal('providers.reading_code', app, `Nouveau code donné à ${READER_LABELS[app]}`));
    await this.settle();
    return code;
  }
  #setApp(app: ReaderApp, value: { hash: string | null; at: string }): void {
    this.app.settings.update((d) => {
      const own = d.assistantReading[this.s.info.id];
      if (own?.apps[app]) own.apps[app] = value;
    });
  }

  async newCode(): Promise<{ code: string }> {
    return { code: await this.#issue('claude') };
  }

  saveClaudeFile(p: ApiParsedParams<'assistantReading.saveClaudeFile'>): { path: string; replaced: boolean } {
    this.#requireOpen('claude');
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'Le fichier pour Claude', example: 'C:\\Users\\vous\\Documents\\Project OS.mcpb', extension: '.mcpb' });
    const written = writeExportFile(target, claudeFile(this.#station!.port, this.app.opts.appVersion), 'Le fichier pour Claude n’a pas pu être écrit à cet emplacement.');
    return { path: written.path, replaced: written.replaced };
  }

  async connectChatGpt(): Promise<{ file: string }> {
    let file = '';
    await this.#issue('chatgpt', (code, port) => {
      file = addToChatGpt(port, code);
    });
    return { file };
  }

  async chatGptText(): Promise<{ text: string }> {
    let text = '';
    await this.#issue('chatgpt', (code, port) => {
      text = codexBlock(port, code);
    });
    return { text };
  }

  /** Coupe d'abord, en mémoire ; les écritures suivent. */
  async close(app: ReaderApp | undefined): Promise<{ state: ReadingState; leftInChatGpt: boolean }> {
    const apps = (app ? [app] : READER_APPS).filter((a) => this.#row(a) || this.#station?.apps[a]);
    const port = this.#station?.port;
    this.#accessTurn += 1;
    for (const a of apps) this.#cut.add(a);
    const leftInChatGpt = apps.includes('chatgpt') && port !== undefined && !removeFromChatGpt(port);
    try {
      // L'un ou l'autre suffit à couper : l'échec du premier n'empêche pas le second.
      try {
        this.app.settings.update((d) => {
          const own = d.assistantReading[this.s.info.id];
          if (!own) return;
          for (const a of apps) delete own.apps[a];
          // Un accès rouvert plus tard aura une autre adresse.
          if (Object.keys(own.apps).length === 0) delete d.assistantReading[this.s.info.id];
        });
      } finally {
        this.s.tx(() => {
          for (const a of apps) {
            this.s.db.run('DELETE FROM provider_reading_access WHERE app = ?', a);
            this.#journal('providers.reading_closed', a, `Lecture par ${READER_LABELS[a]} coupée`);
          }
        });
      }
    } finally {
      await this.settle();
    }
    return { state: await this.state(), leftInChatGpt };
  }

  /* ------------------------------------------------------------ Lecture */

  async #read(app: ReaderApp, tool: ReadToolName, args: unknown): Promise<ReadAnswer> {
    try {
      return await this.#readOnce(app, tool, args);
    } catch (e) {
      // Jamais le message d'une erreur : il peut nommer un projet qui n'est pas ouvert.
      console.error('[lecture] échec', PosError.is(e) ? e.code : e instanceof Error ? e.name : 'inconnu');
      return { text: FAILED, isError: true };
    }
  }

  async #readOnce(app: ReaderApp, tool: ReadToolName, args: unknown): Promise<ReadAnswer> {
    const now = performance.now();
    this.#recent = this.#recent.filter((t) => now - t < 60_000);
    if (this.#recent.length >= PER_MINUTE) return { text: TOO_MANY, isError: true };
    this.#recent.push(now);
    if (tool === 'proposer') return this.#propose(app, args);
    for (let i = 0; i < READ_TRIES; i += 1) {
      if (!(await this.#calm())) return { text: BUSY, isError: true };
      const turn = this.#accessTurn;
      // Toute écriture de la base change la marque, annoncée ou non : une personne ajoutée à la liste, par exemple.
      const stamp = this.#stamp();
      const row = this.#access(app);
      if (this.#gone() || !row) return { text: CUT, isError: true };
      const scope = { app, projectIds: idsIn(row.projects), classes: readClasses(row.classes), propose: row.propose !== 0, fields: row.propose >= PROPOSE_FIELDS };
      let answer: ReadAnswer;
      let trace: { projectIds: string[]; items: number };
      let labels: string[] = [];
      try {
        const known = await this.#knownFor(scope.projectIds, stamp);
        const r = await new ProjectReading(this.s, this.call, scope, known, this.#mask).run(tool, args);
        answer = { text: scope.propose ? `${r.text}\nRepère pour « proposer » : ${this.#mark}` : r.text, isError: false };
        trace = { projectIds: r.projectIds, items: r.items };
        // Une réponse sur plusieurs projets ne dit pas de quel projet vient une étiquette.
        if (r.projectIds.length === 1) labels = r.labels;
      } catch (e) {
        if (!(e instanceof ReadRefusal)) throw e;
        answer = { text: e.message, isError: true };
        trace = { projectIds: [], items: 0 };
      }
      if (this.#gone() || turn !== this.#accessTurn) return { text: CUT, isError: true };
      if (this.s.inBatch || stamp !== this.#stamp()) continue;
      // La trace d'abord : sans elle, rien n'est rendu.
      this.#log(app, tool, trace, answer);
      if (labels.length) {
        const key = `${app}|${trace.projectIds[0]}`;
        this.#seen.set(key, new Set([...(this.#seen.get(key) ?? []), ...labels]));
      }
      // Sa propre trace ne change aucune donnée lue.
      if (this.#known?.stamp === stamp) this.#known.stamp = this.#stamp();
      return answer;
    }
    return { text: BUSY, isError: true };
  }

  /** Dépôt de propositions (D-1140) : lectures d'abord, puis contrôle de l'accès, écriture et trace d'un seul tenant. */
  async #propose(app: ReaderApp, raw: unknown): Promise<ReadAnswer> {
    const refused = (text: string): ReadAnswer => {
      const answer = { text, isError: true };
      this.#log(app, 'proposer', { projectIds: [], items: 0 }, answer);
      return answer;
    };
    let args: ProposeArgs;
    try {
      args = proposeArgs(raw);
    } catch (e) {
      if (!(e instanceof ReadRefusal)) throw e;
      return refused(e.message);
    }
    for (let i = 0; i < READ_TRIES; i += 1) {
      if (!(await this.#calm())) return { text: BUSY, isError: true };
      const turn = this.#accessTurn;
      const row = this.#access(app);
      if (!row) return { text: CUT, isError: true };
      if (row.propose === 0) return refused(NOT_ALLOWED);
      if (!idsIn(row.projects).includes(args.projet)) return refused(UNKNOWN_PROJECT);
      if (args.repere !== this.#mark) return refused(READ_AGAIN);
      const classes = readClasses(row.classes);
      const known = await this.#knownFor(idsIn(row.projects), this.#stamp());
      let detail: ProjectDetail;
      try {
        detail = (await this.call('projects.get', { id: args.projet })) as ProjectDetail;
      } catch (e) {
        if (PosError.is(e) && e.code === 'NOT_FOUND') return refused(UNKNOWN_PROJECT);
        throw e;
      }
      const listed = classes.includes('project.people') ? ((await this.call('people.list', undefined)) as PeopleState).people : [];
      if (this.#gone() || turn !== this.#accessTurn) return { text: CUT, isError: true };
      if (this.s.inBatch) continue;
      // Plus aucune attente d'ici à l'écriture.
      const project = this.s.projects.get(args.projet);
      if (openingRefusal(this.s, project) !== null) return refused(UNKNOWN_PROJECT);
      const method = this.s.projects.methodOf(project);
      if (project.methodVersion !== detail.project.methodVersion || project.methodKey !== detail.project.methodKey) continue;
      // Clôturé, prêté ou rendu : une seule réponse, avant tout changement.
      try {
        this.s.projects.assertWritable(project);
      } catch (e) {
        if (!PosError.is(e)) throw e;
        return refused(NOT_ACTIVE);
      }
      // Jugé avant de regarder les changements, et sur le nombre reçu, jamais sur ce qui attend : une demande sans effet n'attend pas, et le refus la trahirait.
      if (this.#receivedToday(project.id) + args.changements.length > PER_DAY) return refused(DAY_FULL);
      // Les noms tels qu'ils sont écrits et lus dans ce projet : un autre nom de la même personne n'est pas confirmé.
      const listedNames = new Set(listed.flatMap((p) => [p.name, ...p.aliases.map((x) => x.name)].map((n) => n.trim())));
      const named = new Set(readableItems(this.s, method, project.id).flatMap((x) => classValuesOf(method, x.typeKey, x.fields).filter((v) => v.key === 'project.people').map((v) => v.value.trim())));
      const people = [...named].filter((n) => listedNames.has(n)).map((name) => ({ name, hidden: listedWordIn(plainText(name), known.words ?? []) !== null }));
      const seen = this.#seen.get(`${app}|${project.id}`);
      const shown = { people: classes.includes('project.people'), amounts: classes.includes('project.amounts') };
      const shownAs = (values: readonly string[]) => this.#mask.apply(values, known, shown).map((v) => v.replace(/\|/g, '/'));
      return this.s.tx(() => {
        const r = depositChanges({ s: this.s, store: this.proposals, app, project, method, classes, people, mask: this.#mask, fields: row.propose >= PROPOSE_FIELDS, shownAs, seen: (label) => seen?.has(label) === true }, args.changements);
        const answer = { text: r.text, isError: r.received === 0 };
        this.#log(app, 'proposer', { projectIds: [project.id], items: r.received }, answer);
        return answer;
      });
    }
    return { text: BUSY, isError: true };
  }

  /** Changements reçus pour ce projet depuis 24 heures, d'après la trace. */
  #receivedToday(projectId: string): number {
    const since = new Date(Date.parse(this.s.now()) - 86_400_000).toISOString();
    return Number(this.s.db.get<{ n: number | null }>("SELECT SUM(items) AS n FROM provider_reading_log WHERE tool = 'proposer' AND projects = ? AND at > ?", JSON.stringify([projectId]), since)!.n ?? 0);
  }

  /** Attend la fin d'un lot de l'écran : ses écritures peuvent encore être annulées. */
  async #calm(): Promise<boolean> {
    for (const end = Date.now() + BATCH_WAIT_MS; this.s.inBatch; await pause(50)) if (this.#gone() || Date.now() >= end) return false;
    return !this.#gone();
  }

  #stamp(): string {
    return `${dbStamp(this.s.db)}|${this.s.actor.name}`;
  }
  async #knownFor(projectIds: readonly string[], stamp: string): Promise<KnownForSend> {
    const key = projectIds.join();
    if (this.#known?.stamp === stamp && this.#known.key === key) return this.#known.data;
    // Une liste, même d'un seul projet : les noms de tous les projets de l'Espace de travail sont reconnus.
    const data = await knownData(this.s, this.call, projectIds);
    // Mêmes signes que dans le texte où ils sont cherchés.
    const plain = (names: Iterable<string>) => [...new Set([...names].map(plainText))].filter(Boolean);
    const full = { ...data, people: data.people.map(plain).filter((g) => g.length > 0), wholeNames: plain(data.wholeNames ?? []), nameWords: plain(data.nameWords ?? []), words: plain(data.words ?? []), hidden: { names: plain(data.hidden?.names ?? []), codes: plain(data.hidden?.codes ?? []) } };
    this.#known = { stamp, key, data: full };
    return full;
  }

  #log(app: ReaderApp, tool: ReadToolName, trace: { projectIds: string[]; items: number }, answer: ReadAnswer): void {
    this.s.tx(() => {
      const id = newId();
      this.s.db.run(
        'INSERT INTO provider_reading_log (id, at, app, tool, projects, items, chars, outcome) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        this.s.now(),
        app,
        tool,
        JSON.stringify(trace.projectIds),
        trace.items,
        answer.text.length,
        answer.isError ? 'refused' : 'read',
      );
      const outcome: ReadOutcome = answer.isError ? 'refused' : 'read';
      this.s.db.run('DELETE FROM provider_reading_log WHERE id IN (SELECT id FROM provider_reading_log WHERE outcome = ? ORDER BY at DESC, id DESC LIMIT -1 OFFSET ?)', outcome, LOG_MAX[outcome]);
      this.s.notify({ entityKind: ENTITY, entityId: READING_ENTITY, projectId: null, action: 'providers.reading_read' });
    });
  }

  reads(): ReadRecord[] {
    const names = new Map(this.s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects').map((p) => [p.id, p.name]));
    return this.s.db.all<LogRow>('SELECT * FROM provider_reading_log ORDER BY at DESC, id DESC LIMIT ?', LOG_SHOWN).map((r) => {
      const ids = idsIn(r.projects);
      const projects = ids.flatMap((id) => (names.has(id) ? [{ id, name: names.get(id)! }] : []));
      return { id: r.id, at: r.at, app: r.app, tool: r.tool, projects, gone: ids.length - projects.length, items: Number(r.items), chars: Number(r.chars), outcome: r.outcome };
    });
  }
}

/** Effacement définitif d'un projet : il quitte les accès et la trace, dans la transaction de l'effacement. */
export function purgeProjectReading(session: WorkspaceSession, projectId: string): number {
  let touched = Number(session.db.run('DELETE FROM provider_reading_proposals WHERE project_id = ?', projectId).changes);
  for (const [table, key] of [['provider_reading_access', 'app'], ['provider_reading_log', 'id']] as const) {
    for (const row of session.db.all<{ k: string; projects: string }>(`SELECT ${key} AS k, projects FROM ${table} WHERE instr(projects, ?) > 0`, projectId)) {
      session.db.run(`UPDATE ${table} SET projects = ? WHERE ${key} = ?`, JSON.stringify(idsIn(row.projects).filter((id) => id !== projectId)), row.k);
      touched += 1;
    }
  }
  return touched;
}
