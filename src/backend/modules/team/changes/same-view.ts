/**
 * Deux ordinateurs montrent-ils la même chose ? (D-1360) Chacun dépose, à côté des envois, une fiche : la version de Project OS qui y tourne, et l'empreinte de
 * ce que chaque projet partagé y montre. Deux empreintes ne se comparent que si les deux ordinateurs ont reçu exactement les mêmes envois, avec la même version :
 * elles doivent alors être égales. Sinon, l'écran le dit, et la personne peut tout relire.
 *
 * Une fiche ne contient que des empreintes. Elle est signée par son ordinateur, et la part d'un projet est fermée avec la clé de ce projet.
 */
import { z } from 'zod';
import { teamScopeKey, type TeamScope, type TeamTransport } from '../../../../core/contracts/team';
import type { TeamState } from '../../../../core/team/acts';
import { canonicalJson } from '../../../../core/domain/canonical';
import { quoteIdent as q } from '../../../db/sqlite';
import { sha256 } from '../../../util/hash';
import { readJson } from '../../../util/json';
import type { WorkspaceSession } from '../../../workspace/session';
import { closeContent, contentName, notePlace, openNote, type ContentPlace } from '../keys/content';
import { signBytes, verifyBytes } from '../keys/curves';
import type { DeviceIdentity } from '../keys/identity';
import type { Keyring, ScopeKey } from '../keys/scope-keys';
import type { InBase } from '../transport/ledger';
import type { ExchangedTable, Row } from './catalog';
import { schemaOf, type TeamChanges } from './engine';
import { foldRow } from './fold';
import { keyValues } from './register';
import { ifThere } from './relay';
import { erasuresOf, projectOf } from './time-scope';

/** Rythmes ; les essais les raccourcissent. */
export const SAME_TIMES = { everyMs: 10 * 60_000, repeatMs: 12 * 3600_000 };
/** Lignes lues d'un trait. */
const SLICE = 200;
/** Fiches d'autres ordinateurs lues à chaque fois, à tour de rôle. */
const READ_AT_ONCE = 20;
/** Empreintes d'ici gardées par portée : un collègue compare souvent avec un moment un peu plus ancien. */
const KEPT = 12;
const NOTE = 'montre';
const NOTE_BYTES = 2 * 1024 * 1024;
const PARTS_BYTES = 1024 * 1024;
/** Écarts constatés et pas encore démentis. */
export const DIFFERENCES_META = 'equipe_ecarts';

/** `mark` : ce qui a été reçu, et la version ; deux empreintes ne se comparent qu'à `mark` égal. `tables` : une empreinte par table. */
interface Print {
  mark: string;
  tables: Record<string, string>;
}
const short = z.string().regex(/^[0-9a-f]{16}$/);
const printSchema = z.strictObject({ mark: short, tables: z.record(z.string().max(80), short) });
const noteSchema = z.object({ at: z.iso.datetime(), app: z.string().max(40), parts: z.record(z.string().max(80), z.base64()), signature: z.string().max(200) });
type Note = z.infer<typeof noteSchema>;

const differencesSchema = z.array(z.object({ deviceId: z.string(), scope: z.string(), tables: z.array(z.string()), at: z.string(), step: z.enum(['found', 'reread', 'still']) }));
/** Ce qui n'est pas pareil entre cet ordinateur et un autre. `scope` : le projet, ou l'équipe. `step` : `reread`, relu ici et pas encore comparé depuis ; `still`, comparé depuis, et toujours là. */
export type Difference = z.infer<typeof differencesSchema>[number];

/** Ce que les fiches des autres disent, pour l'écran. */
export interface SameSeen {
  /** Version de chaque ordinateur, depuis l'ouverture. `null` : cherchée, et il n'a rien déposé : sa version est d'avant la 0.10.12, ou il n'a pas échangé depuis. */
  versions: ReadonlyMap<string, string | null>;
  /** Depuis quand chaque ordinateur a été trouvé pareil, partout où il peut se comparer à celui-ci. Absent : pas encore, ou pas partout. */
  compared: ReadonlyMap<string, string>;
  differences: readonly Difference[];
}

const trim = (text: string): string => sha256(text).slice(0, 16);
/** Place de la part d'un projet, dans la fiche d'un ordinateur : son nom ne dit pas de quel projet il s'agit. */
const partPlace = (teamId: string, scope: TeamScope, deviceId: string): ContentPlace => ({ teamId, scope, sha256: sha256(`project-os/team-view-part/1\n${deviceId}`) });
const signedText = (teamId: string, deviceId: string, { at, app, parts }: Omit<Note, 'signature'>): Buffer => Buffer.from(`project-os/team-view/1\n${canonicalJson({ teamId, deviceId, at, app, parts })}`, 'utf8');

/** Noms des fiches de ces ordinateurs. */
export const noteNames = (teamId: string, devices: readonly string[], key: Buffer): string[] => devices.map((id) => contentName(notePlace(teamId, NOTE, id), key));

/* ------------------------------------------------------------------ Empreinte */

/** Ce qui a été reçu et jugé d'une portée, sans ce qu'un ordinateur écarté a écrit après sa limite : certains l'ont reçu, d'autres non. */
const receivedIn = (changes: TeamChanges, state: TeamState, scope: string): Record<string, number> =>
  Object.fromEntries(Object.entries(changes.register.received(scope)).map(([id, seq]) => [id, Math.min(seq, state.lastCounted(scope, id) ?? seq)]).filter(([, seq]) => seq !== 0));

/** Deux ordinateurs de même marque ont reçu les mêmes envois et les jugent de la même façon. Les droits, les personnes et les méthodes viennent de l'équipe ; les temps tiennent aux fiches du projet. */
export function markOf(s: WorkspaceSession, changes: TeamChanges, state: TeamState, scope: string): string {
  const received = [...new Set(['team', erasuresOf(scope), scope])].map((x) => receivedIn(changes, state, x));
  return trim(canonicalJson({ app: s.appVersion, schema: schemaOf(s.db), received }));
}

/**
 * Empreinte de chaque table d'une portée, telle que cet ordinateur la montre. Reste hors du calcul ce qui dépend d'un ordinateur : une ligne mise de côté
 * faute de place ou de référence ici compte pour ce qu'elle disait, et un modèle encore utilisé ici après son retrait ne compte pas. S'interrompt
 * régulièrement (`yield`) : l'appelant rend la main, puis vérifie que rien n'a changé.
 */
export function* printOf({ s, changes, scope }: { s: WorkspaceSession; changes: TeamChanges; scope: TeamScope }): Generator<void, Record<string, string>> {
  const { catalog, register } = changes;
  const { db } = s;
  const at = teamScopeKey(scope);
  const out: Record<string, string> = {};
  // Effacé pour de bon : il n'en reste que des traces au Journal, qui ne sont pas les mêmes chez qui l'a effacé.
  const project = projectOf(scope);
  if (project !== null && !db.get('SELECT 1 AS x FROM projects WHERE id = ?', project)) return out;
  for (const table of catalog.tables) {
    if (table.scope !== scope.kind) continue;
    const known = db.all<{ key: string; gone: number }>(
      `SELECT r.key, max(r.kind IN ('delete', 'purge')) AS gone FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
       WHERE r.tbl = ? AND r.scope = ? AND o.state = 'accepted' GROUP BY r.key ORDER BY r.key`,
      table.name,
      at,
    );
    if (known.length === 0) continue;
    const aside = new Map(db.all<{ key: string; reason: string; hidden: number }>('SELECT key, reason, hidden FROM team_aside WHERE scope = ? AND tbl = ?', at, table.name).map((a) => [a.key, a]));
    const lines: string[] = [];
    let tell: ReturnType<TeamChanges['arranger']['teller']> | null = null;
    const where = table.key.map((c) => `${q(c)} = ?`).join(' AND ');
    for (const [i, { key, gone }] of known.entries()) {
      if (i % SLICE === SLICE - 1) {
        yield;
        tell = null;
      }
      const row = db.get<Row>(`SELECT * FROM ${q(table.name)} WHERE ${where}`, ...keyValues(key));
      const put = aside.get(key);
      if (put?.hidden === 1) {
        const told = (tell ??= changes.arranger.teller())(table, at, key);
        if (told) lines.push(`${key} ${shownText(table, told)}`);
        continue;
      }
      if (!row || !table.travels(row) || row.origin === 'builtin') continue;
      if (gone === 1 && (table.scope === 'team' || table.scope === 'admins') && foldRow(table, register.counted(at, table.name, key, register.writes(at, table.name, key)), register.text).presence !== 'present') continue;
      // Un numéro disputé se règle dans le projet, de la même façon partout : c'est celui qui est montré qui compte.
      const isShared = put === undefined || (put.reason === 'number' && table.scope === 'project');
      const told = isShared ? null : (tell ??= changes.arranger.teller())(table, at, key);
      lines.push(`${key} ${told ? shownText(table, told) : shownText(table, row, s)}`);
    }
    if (lines.length > 0) out[table.name] = trim(lines.join('\n'));
    yield;
  }
  return out;
}

/** Les colonnes échangées d'une ligne. `s` : la ligne vient de la base, où un numéro d'événement est celui d'ici. */
function shownText(table: ExchangedTable, row: Row, s?: WorkspaceSession): string {
  return canonicalJson(
    Object.fromEntries(
      table.columns.map((c): [string, unknown] => {
        const value = row[c] ?? null;
        if (value === null) return [c, null];
        if (table.split.has(c)) return [c, readJson(String(value)) ?? value];
        return [c, c === table.eventNumber && s !== undefined ? (s.db.get<{ id: string }>('SELECT id FROM events WHERE seq = ?', value)?.id ?? null) : value];
      }),
    ),
  );
}

/* ------------------------------------------------------------------ Fiches */

/** Ce que cet ordinateur est dans l'équipe ; `null` : il n'y est pas, ou son coffre est fermé. */
export interface SameSelf {
  identity: DeviceIdentity;
  state: TeamState;
  ring: Keyring;
  /** Clé qui ferme sa fiche. */
  team: ScopeKey;
  /** Portées qu'il montre. */
  scopes: readonly TeamScope[];
}

const TEAM_SCOPE: TeamScope = { kind: 'team' };

export class SameView {
  private at = -Infinity;
  /** Dernières empreintes d'ici, par portée, la plus récente à la fin. */
  private readonly prints = new Map<string, Print[]>();
  private said: { text: string; name: string; at: number } | null = null;
  private readonly versions = new Map<string, string | null>();
  /** Par ordinateur, puis par portée qu'il montre aussi : dernière fois où elle était pareille ; `null` : pas encore vu. */
  private readonly compared = new Map<string, ReadonlyMap<string, string | null>>();
  /** Relectures demandées : elles changent ce qui se montre sans changer la marque. */
  private reads = 0;
  /** Où reprendre la lecture des fiches, dans une grande équipe. */
  private from = 0;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly changes: TeamChanges,
    private readonly self: () => SameSelf | null,
  ) {}

  /** Au prochain passage, sans attendre l'heure. */
  soon(): void {
    this.at = -Infinity;
  }

  seen(): SameSeen {
    const compared = new Map<string, string>();
    for (const [id, times] of this.compared) {
      const [oldest] = [...times.values()].map((at) => at ?? '').sort();
      if (oldest) compared.set(id, oldest);
    }
    return { versions: this.versions, compared, differences: this.differences() };
  }

  /** Après un passage : refait les empreintes de ce qui a changé, dépose la fiche d'ici et lit celles des autres. */
  async tend(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    if (performance.now() - this.at < SAME_TIMES.everyMs) return;
    const self = await local(() => this.self());
    if (self === null) return;
    const there = new Set((await transport.listBlobs('team', 'file', signal)).map((b) => b.name));
    // La version d'abord : une longue empreinte ne la retient pas.
    if (this.said === null) await this.tell(self, transport, signal, there);
    let isWhole = true;
    for (const scope of self.scopes) isWhole = (await this.print(self, scope, local)) && isWhole;
    await this.tell(self, transport, signal, there);
    await this.read(self, transport, signal, there, local);
    // Une saisie faite pendant le calcul : le passage suivant le reprend.
    if (isWhole) this.at = performance.now();
  }

  /** Faux : quelque chose a changé pendant le calcul. */
  private async print({ state }: SameSelf, scope: TeamScope, local: InBase): Promise<boolean> {
    const at = teamScopeKey(scope);
    const { reads } = this;
    const mark = await local(() => markOf(this.s, this.changes, state, at));
    const known = this.prints.get(at) ?? [];
    if (known.at(-1)?.mark === mark) return true;
    const work = printOf({ s: this.s, changes: this.changes, scope });
    let step = await local(() => work.next());
    while (step.done !== true) step = await local(() => work.next());
    if ((await local(() => markOf(this.s, this.changes, state, at))) !== mark || reads !== this.reads) return false;
    this.prints.set(at, [...known.filter((p) => p.mark !== mark), { mark, tables: step.value }].slice(-KEPT));
    return true;
  }

  private async tell({ identity, state, ring, team, scopes }: SameSelf, transport: TeamTransport, signal: AbortSignal, there: ReadonlySet<string>): Promise<void> {
    const { teamId, deviceId } = identity;
    const place = notePlace(teamId, NOTE, deviceId);
    const name = contentName(place, team.key);
    const now = scopes.flatMap((scope) => {
      const print = this.prints.get(teamScopeKey(scope))?.at(-1);
      const key = scope.kind === 'team' ? team : ring.current(state, scope);
      return print && key ? [{ scope, key: key.key, print }] : [];
    });
    const text = canonicalJson(now.map(({ scope, print }) => [teamScopeKey(scope), print]));
    if (this.said?.text === text && this.said.name === name && there.has(name) && performance.now() - this.said.at < SAME_TIMES.repeatMs) return;
    const parts: Record<string, string> = {};
    let bytes = 0;
    for (const { scope, key, print } of now) {
      const at = partPlace(teamId, scope, deviceId);
      const part = closeContent(at, key, Buffer.from(JSON.stringify(print), 'utf8')).toString('base64');
      if ((bytes += part.length) > PARTS_BYTES) break;
      parts[contentName(at, key)] = part;
    }
    const note = { at: new Date().toISOString(), app: this.s.appVersion, parts };
    const signed: Note = { ...note, signature: signBytes(identity.signing, signedText(teamId, deviceId, note)) };
    await ifThere(transport.putBlob({ scope: 'team', kind: 'file', name }, closeContent(place, team.key, Buffer.from(JSON.stringify(signed), 'utf8')), signal).then(() => (this.said = { text, name, at: performance.now() })));
  }

  private async read(self: SameSelf, transport: TeamTransport, signal: AbortSignal, there: ReadonlySet<string>, local: InBase): Promise<void> {
    const { identity: { teamId, deviceId: own }, state, ring } = self;
    const others = state.listDevices().filter((d) => !d.removed && d.device.id !== own).map((d) => d.device).sort((a, b) => (a.id < b.id ? -1 : 1));
    const turn = Array.from({ length: Math.min(READ_AT_ONCE, others.length) }, (_, i) => others[(this.from + i) % others.length]!);
    this.from = others.length === 0 ? 0 : (this.from + turn.length) % others.length;
    const keys = ring.keysOf(TEAM_SCOPE);
    const found = new Map<string, Note>();
    for (const { id, signKey } of turn) {
      const place = notePlace(teamId, NOTE, id);
      for (const key of keys) {
        const name = contentName(place, key);
        if (!there.has(name)) continue;
        // Une ancienne clé a pu laisser une fiche d'avant, et un autre ordinateur en remettre une vieille : toutes se lisent, la plus récente compte.
        await ifThere(transport.getBlob({ scope: 'team', kind: 'file', name }, signal, (closed) => {
          const note = readNote(openNote(place, key, closed), teamId, id, signKey);
          if (note !== null && !((found.get(id)?.at ?? '') > note.at)) found.set(id, note);
          return false;
        }));
      }
    }
    for (const { id } of turn) this.versions.set(id, found.get(id)?.app ?? this.versions.get(id) ?? null);
    const present = new Set(others.map((d) => d.id));
    for (const seen of [this.versions, this.compared]) for (const id of seen.keys()) if (!present.has(id)) seen.delete(id);
    await local(() => this.compare(self, found, present));
  }

  /** Seul ce qui se compare change la liste : un écart reste dit tant qu'une comparaison ne l'a pas démenti. */
  private compare({ identity: { teamId }, scopes, ring }: SameSelf, notes: ReadonlyMap<string, Note>, present: ReadonlySet<string>): void {
    const before = this.differences();
    const shown = new Set(scopes.map(teamScopeKey));
    const next = new Map(before.filter((d) => present.has(d.deviceId) && shown.has(d.scope)).map((d) => [`${d.deviceId} ${d.scope}`, d]));
    for (const [deviceId, { app, parts }] of notes) {
      // Une autre version juge et range autrement : rien ne se compare plus, et c'est la mise à jour que l'écran demande.
      const isSameApp = app === this.s.appVersion;
      const times = new Map<string, string | null>();
      for (const scope of scopes) {
        const at = teamScopeKey(scope);
        const id = `${deviceId} ${at}`;
        if (!isSameApp) next.delete(id);
        const place = partPlace(teamId, scope, deviceId);
        // Un nom que cette version ne connaît pas ne vient pas de Project OS.
        const known = this.changes.catalog.tables.filter((t) => t.scope === scope.kind).map((t) => t.name);
        for (const key of ring.keysOf(scope)) {
          const part = parts[contentName(place, key)];
          const theirs = part === undefined ? null : readPrint(openNote(place, key, Buffer.from(part, 'base64')));
          if (!theirs) continue;
          times.set(at, times.get(at) ?? (isSameApp ? (this.compared.get(deviceId)?.get(at) ?? null) : null));
          const mine = this.prints.get(at)?.find((p) => p.mark === theirs.mark);
          if (!mine) continue;
          const tables = known.filter((t) => mine.tables[t] !== theirs.tables[t]).sort();
          times.set(at, tables.length === 0 ? new Date().toISOString() : null);
          const was = next.get(id);
          if (tables.length === 0) next.delete(id);
          else next.set(id, { deviceId, scope: at, tables, at: was?.at ?? this.s.now(), step: was === undefined || was.step === 'found' ? 'found' : 'still' });
        }
      }
      this.compared.set(deviceId, times);
    }
    this.keep([...next.values()], before);
  }

  private differences(): Difference[] {
    const text = this.s.db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', DIFFERENCES_META)?.value;
    return differencesSchema.safeParse(text === undefined ? [] : readJson(text)).data ?? [];
  }
  private keep(now: readonly Difference[], before: readonly Difference[]): void {
    if (JSON.stringify(now) === JSON.stringify(before)) return;
    if (now.length === 0) this.s.db.run('DELETE FROM workspace_meta WHERE key = ?', DIFFERENCES_META);
    else this.s.db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', DIFFERENCES_META, JSON.stringify(now));
  }

  /** Tout ce qui a été reçu dans ces portées se juge et se montre de nouveau ; la comparaison se refait au prochain passage. */
  readAgain(scopes: ReadonlySet<string>): void {
    const { db } = this.s;
    const places = [...scopes].flatMap((scope) => db.all<{ tbl: string; key: string }>('SELECT DISTINCT tbl, key FROM team_rows WHERE scope = ?', scope).map(({ tbl, key }) => ({ scope, table: tbl, key })));
    this.changes.judgeAgain(null, places, scopes);
    this.reads += 1;
    for (const scope of scopes) this.prints.delete(scope);
    const before = this.differences();
    this.keep(before.map((d) => (scopes.has(d.scope) ? { ...d, step: 'reread' } : d)), before);
    this.soon();
  }
}

/** `null` : illisible, ou pas signée par cet ordinateur. */
function readNote(bytes: Buffer | null, teamId: string, deviceId: string, signKey: string): Note | null {
  if (bytes === null || bytes.byteLength > NOTE_BYTES) return null;
  const { data } = noteSchema.safeParse(readJson(bytes.toString('utf8')));
  return data !== undefined && verifyBytes(signKey, signedText(teamId, deviceId, data), data.signature) ? data : null;
}
const readPrint = (bytes: Buffer | null): Print | null => (bytes === null ? null : (printSchema.safeParse(readJson(bytes.toString('utf8'))).data ?? null));
