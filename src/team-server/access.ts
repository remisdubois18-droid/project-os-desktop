/**
 * Qui entre (D-541). Le serveur ne sait pas lire les lots : il tient la liste des ordinateurs admis que lui donnent ceux des administrateurs, avec
 * les lots d'équipe dont elle tient compte. Une liste ne remplace l'autre que si elle en a vu au moins autant : un administrateur en retard ne fait
 * ni revenir un ordinateur écarté, ni sortir un nouveau. Seuls des administrateurs comptent là : un membre ne peut pas retenir la liste suivante.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { deviceIdOf } from '../backend/modules/team/keys/envelope';
import type { TeamSeen } from '../core/contracts/team';
import { accessDeviceSchema, accessSeenSchema, accessText, TEAM_SERVER_LIMITS, type AccessDevice, type AccessList, type DeviceKey, type ServerHeads, type ServerRole } from '../core/contracts/team-server';
import { MEMBER_DEVICES } from '../core/team/devices';
import { covers } from '../core/team/merge';
import { placeBytes, Turns } from './disk';
import { Refusal } from './refusal';

export const SERVER_DIR = 'serveur';
const ACCESS_FILE = 'acces.json';
export const CODE_FILE = 'code-installation.txt';
const TAKE_BACK = 'reprise';

/**
 * `until` : lots d'équipe qu'un ordinateur écarté peut encore lire, pour apprendre son retrait. Écrit par différence avec l'écarté d'avant dans la liste
 * (0 : n'y est plus) : mille départs ne recopient pas mille fois l'équipe. `by` : inscrit par cet ordinateur, et jamais admis par une liste.
 */
const goneSchema = z.strictObject({ ...accessDeviceSchema.shape, until: z.record(z.uuid(), z.int().min(0)), by: z.uuid().optional() });
type Gone = z.infer<typeof goneSchema>;
/** Ordinateur inscrit par un autre de la même personne ; `seq` : lot d'équipe de `by` qui le dit. Gardé tant qu'une liste ne l'a pas vu. */
const addedSchema = z.strictObject({ id: z.uuid(), by: z.uuid(), seq: z.int().min(0) });
/** `from` : ordinateur qui a donné la liste en place, ou repris la main. */
const fileSchema = z.strictObject({ version: z.literal(1), teamId: z.string(), from: z.uuid().optional(), seen: accessSeenSchema, active: z.array(accessDeviceSchema), added: z.array(addedSchema), gone: z.array(goneSchema) });
type Kept = z.infer<typeof fileSchema>;

const SIGNS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const drawCode = (): string => Array.from({ length: 7 }, () => Array.from({ length: 4 }, () => SIGNS[randomInt(SIGNS.length)]!).join('')).join('-');
const sha256 = (text: string): Buffer => createHash('sha256').update(text).digest();
export const accessDigest = (devices: readonly AccessDevice[]): string => sha256(accessText(devices)).toString('hex');

/** Ce qu'une liste dit avoir vu, sans dépasser ce qui est déposé ici : un nombre démesuré ne bloque pas les suivantes. */
const within = (seen: TeamSeen, deposited: TeamSeen): TeamSeen =>
  Object.fromEntries(Object.entries(seen).flatMap(([id, n]) => (deposited[id] === undefined ? [] : [[id, Math.min(n, deposited[id])]])));

const changes = (before: TeamSeen, after: TeamSeen): TeamSeen => ({
  ...Object.fromEntries(Object.keys(before).filter((id) => after[id] === undefined).map((id) => [id, 0])),
  ...Object.fromEntries(Object.entries(after).filter(([id, n]) => before[id] !== n)),
});
/** Écartés qui restent ; ce que disait un écarté qui sort de la liste passe au suivant. */
function remaining(gone: readonly Gone[], stays: (d: Gone) => boolean): Gone[] {
  const out: Gone[] = [];
  let left: TeamSeen = {};
  for (const d of gone) {
    const until = { ...left, ...d.until };
    if (stays(d)) out.push({ ...d, until });
    left = stays(d) ? {} : until;
  }
  return out;
}
const wholeOf = (gone: readonly Gone[]): TeamSeen => Object.fromEntries(Object.entries(Object.assign({}, ...gone.map((d) => d.until)) as TeamSeen).filter(([, n]) => n > 0));

export class Access {
  private kept: Kept | null = null;
  /** Personne de chaque ordinateur, admis ou écarté. */
  private persons: ReadonlyMap<string, string> = new Map();
  /** Empreinte de la liste des admis, faite une fois par liste. */
  private sha256 = '';
  private readonly turns = new Turns();

  private constructor(private readonly dir: string) {}

  static async open(dataDir: string, teamId: string | null): Promise<Access> {
    const access = new Access(join(dataDir, SERVER_DIR));
    await mkdir(access.dir, { recursive: true, mode: 0o700 });
    const text = await readFile(join(access.dir, ACCESS_FILE), 'utf8').catch((e: unknown) => ((e as NodeJS.ErrnoException).code === 'ENOENT' ? null : Promise.reject(e as Error)));
    if (text !== null) {
      let kept: Kept;
      try {
        kept = fileSchema.parse(JSON.parse(text));
      } catch {
        throw new Error(`Le fichier ${join(access.dir, ACCESS_FILE)} est illisible. Remettez-le depuis une sauvegarde, ou effacez-le et lancez « nouveau-code » : un administrateur de l’équipe reprendra la main.`);
      }
      if (kept.teamId === teamId) access.hold(kept);
    }
    return access;
  }

  /** Aucun ordinateur admis : il faut le code d'installation. */
  get isEmpty(): boolean {
    return this.kept === null || this.kept.active.length === 0;
  }
  isActive(deviceId: string): boolean {
    return this.kept?.active.some((d) => d.id === deviceId) ?? false;
  }

  isAdmin(deviceId: string): boolean {
    return this.kept?.active.some((d) => d.id === deviceId && d.admin) ?? false;
  }

  roleOf(device: DeviceKey): ServerRole {
    const same = (d: AccessDevice): boolean => d.id === device.id && d.signKey === device.signKey;
    const active = this.kept?.active.find(same);
    if (active) return active.admin ? 'admin' : 'member';
    return this.kept?.gone.some(same) ? 'gone' : 'guest';
  }
  /** Derniers lots de la portée « équipe » lisibles par un ordinateur écarté. */
  untilOf(deviceId: string): TeamSeen {
    const at = this.kept?.gone.findIndex((d) => d.id === deviceId) ?? -1;
    return wholeOf(this.kept?.gone.slice(0, at + 1) ?? []);
  }
  /**
   * Les ordinateurs admis de la même personne, et ceux qu'ils ont inscrits sans qu'aucune liste ne les admette : ce qu'elle prend se compte ensemble.
   * Un ordinateur volé, puis écarté, ne compte plus contre elle, ni ce qu'il a inscrit.
   */
  devicesWith(deviceId: string): string[] {
    const me = this.kept?.active.find((d) => d.id === deviceId);
    if (me === undefined) return [deviceId];
    const mine = new Set(this.kept!.active.filter((d) => d.memberId === me.memberId).map((d) => d.id));
    // Chacun vient après celui qui l'a inscrit : l'ensemble s'allonge pendant qu'il se parcourt.
    for (const id of mine) for (const d of this.kept!.gone) if (d.by === id) mine.add(d.id);
    return [...mine];
  }
  /** Tous les ordinateurs que cette personne a eus, écartés compris. */
  everWith(deviceId: string): string[] {
    const person = this.personOf(deviceId);
    return [...new Set([deviceId, ...[...this.persons].filter(([, member]) => member === person).map(([id]) => id)])];
  }
  personOf(deviceId: string): string {
    return this.persons.get(deviceId) ?? deviceId;
  }
  /** Un de chaque personne, puis un deuxième, et ainsi de suite : qui a beaucoup d'ordinateurs ne passe pas devant tout le monde. */
  inTurn(deviceIds: readonly string[]): string[] {
    const ranks = new Map<string, number>();
    const ranked = deviceIds.map((id) => {
      const person = this.personOf(id);
      const rank = ranks.get(person) ?? 0;
      ranks.set(person, rank + 1);
      return { id, rank };
    });
    return ranked.sort((a, b) => a.rank - b.rank).map(({ id }) => id);
  }
  viewFor(deviceId: string): ServerHeads['access'] {
    const me = this.kept?.active.find((d) => d.id === deviceId);
    if (!this.kept || !me) return null;
    const mineIn = (devices: readonly AccessDevice[]): string[] => devices.filter((d) => d.memberId === me.memberId).map((d) => d.id);
    return { sha256: this.sha256, mine: mineIn(this.kept.active), out: mineIn(this.kept.gone) };
  }

  /** Liste donnée par `by`. `deposited` : lots de la portée « équipe » que le serveur a. Rend vrai si quelqu'un entre, sort ou change. */
  replace(by: string, { seen, devices, out = [] }: AccessList, deposited: TeamSeen): Promise<boolean> {
    return this.turns.take('', async () => {
      const kept = this.kept!;
      // Relu ici : l'envoi de la liste a pu durer, et son auteur être écarté entre-temps.
      if (!kept.active.some((d) => d.id === by && d.admin)) throw new Refusal('denied');
      const ids = new Set(devices.map((d) => d.id));
      if (ids.size !== devices.length || [...devices, ...out].some((d) => deviceIdOf(d.signKey) !== d.id) || !devices.some((d) => d.admin)) throw new Refusal('bad');
      // Pas encore déposé ici, son dernier lot peut ne jamais l'être : sa liste suivra le dépôt.
      if ((seen[by] ?? 0) > (deposited[by] ?? 0)) throw new Refusal('stale');
      // Les lots d'un ordinateur qui sort ne retiennent pas sa sortie : il a pu en déposer que personne n'accepte.
      const leaving = new Set(kept.active.filter((d) => !ids.has(d.id)).map((d) => d.id));
      // Donnée par quelqu'un que celle-ci n'a plus pour administrateur, la liste en place ne retient pas sa sortie : seuls comptent les lots des
      // administrateurs gardés. Qui ne le connaît pas encore n'a pas reçu, de l'un d'eux, le lot qui l'a nommé : sa liste attend toujours.
      const admins = new Set(devices.filter((d) => d.admin).map((d) => d.id));
      const isDoubted = kept.from !== undefined && !admins.has(kept.from);
      const weighed = (of: TeamSeen): TeamSeen => Object.fromEntries(Object.entries(within(of, deposited)).filter(([id]) => (isDoubted ? admins.has(id) : !leaving.has(id))));
      if (!covers(weighed(seen), weighed(kept.seen))) throw new Refusal('stale');
      const active = [...devices];
      const added = kept.added.filter(({ id, by: author, seq }) => {
        const [device, owner] = [kept.active.find((d) => d.id === id), active.find((d) => d.id === author)];
        if (ids.has(id) || !device || !owner || (seen[author] ?? 0) >= seq) return false;
        active.push({ ...device, memberId: owner.memberId, admin: owner.admin });
        return true;
      });
      const isIn = (id: string): boolean => active.some((d) => d.id === id);
      // Un identifiant dont le serveur ne sait rien ne s'y garde pas.
      const isKnown = (id: string): boolean => deposited[id] !== undefined || ids.has(id) || this.persons.has(id);
      const told: TeamSeen = Object.fromEntries(Object.entries(seen).filter(([id]) => isKnown(id)));
      const before = remaining(kept.gone, (d) => !isIn(d.id));
      const known = new Set([...kept.gone, ...kept.active].map((d) => d.id));
      const leavers = [
        ...kept.active.filter((d) => !isIn(d.id)),
        // Sortis avant que l'équipe n'arrive ici : ils s'y présenteront peut-être, et doivent pouvoir y lire leur retrait.
        ...[...new Map(out.map((d) => [d.id, d])).values()].filter((d) => !known.has(d.id) && !isIn(d.id)),
      ];
      const gone = leavers.map((d, i): Gone => {
        const author = kept.added.find((a) => a.id === d.id)?.by;
        return { ...d, admin: false, until: i === 0 ? changes(wholeOf(before), told) : {}, ...(author === undefined ? {} : { by: author }) };
      });
      await this.write({ ...kept, from: by, seen: told, active, added, gone: [...before, ...gone] });
      return accessDigest(active) !== accessDigest(kept.active);
    });
  }

  /** Un membre inscrit un autre de ses ordinateurs, sans attendre un administrateur. Jamais un ordinateur écarté. */
  add(by: string, { seq, devices }: { seq: number; devices: readonly DeviceKey[] }, deposited: TeamSeen): Promise<void> {
    return this.turns.take('', async () => {
      const kept = this.kept!;
      const me = kept.active.find((d) => d.id === by);
      if (!me) throw new Refusal('denied');
      if (devices.some((d) => deviceIdOf(d.signKey) !== d.id)) throw new Refusal('bad');
      const fresh = [...new Map(devices.map((d) => [d.id, d])).values()].filter((d) => ![...kept.active, ...kept.gone].some((k) => k.id === d.id));
      if (fresh.length === 0) return;
      // Ceux qu'une liste a admis ne se comptent plus : seuls comptent ceux qu'elle n'a pas encore vus, et ceux qu'elle a laissés de côté.
      const unlisted = new Set([...kept.added.map((a) => a.id), ...kept.gone.filter((d) => d.by !== undefined).map((d) => d.id)]);
      if (this.devicesWith(by).filter((id) => unlisted.has(id)).length + fresh.length > MEMBER_DEVICES) throw new Refusal('denied');
      if (kept.active.length + fresh.length > TEAM_SERVER_LIMITS.listed) throw new Refusal('denied');
      // Inscrit avant que le lot qui l'annonce soit là, il serait écarté par la première liste venue.
      if (seq > (deposited[by] ?? 0)) throw new Refusal('stale');
      const active = [...kept.active, ...fresh.map((d) => ({ ...d, memberId: me.memberId, admin: me.admin }))];
      await this.write({ ...kept, active, added: [...kept.added, ...fresh.map(({ id }) => ({ id, by, seq }))] });
    });
  }

  /** Avec le code d'installation : ouvre l'équipe, ou rend la main à quelqu'un qui n'est plus reconnu. `spent` : le code a servi. */
  claim(teamId: string, device: DeviceKey, code: string, spent: boolean, before: () => Promise<void>): Promise<void> {
    return this.turns.take('', async () => {
      const [expected = null, use] = (await this.codeLines()) ?? [];
      if (expected === null || !timingSafeEqual(sha256(expected), sha256(code))) throw new Refusal('code');
      // Celui du premier démarrage a déjà servi, puisqu'on reconnaît quelqu'un : son effacement a manqué.
      if (spent && use !== TAKE_BACK && !this.isEmpty) throw new Refusal('code');
      await before();
      const kept: Kept = this.kept?.teamId === teamId ? this.kept : { version: 1, teamId, seen: {}, active: [], added: [], gone: [] };
      // Son membre se saura avec sa première liste.
      const me = kept.active.find((d) => d.id === device.id) ?? { ...device, memberId: device.id };
      // Qui a le code fait foi : ni ce que disait la liste d'avant, ni un autre administrateur, ne passe avant sa première liste.
      const others = kept.active.filter((d) => d.id !== device.id).map((d) => ({ ...d, admin: false }));
      await this.write({ ...kept, from: device.id, seen: {}, active: [...others, { ...me, admin: true }], gone: remaining(kept.gone, (d) => d.id !== device.id) });
      if (spent) await this.spend();
    });
  }

  /** Relu à chaque fois : la commande « nouveau-code » l'écrit pendant que le serveur tourne. */
  async code(): Promise<string | null> {
    return (await this.codeLines())?.[0] ?? null;
  }
  private async codeLines(): Promise<string[] | null> {
    const text = await readFile(join(this.dir, CODE_FILE), 'utf8').catch((e: unknown) => ((e as NodeJS.ErrnoException).code === 'ENOENT' ? null : Promise.reject(e as Error)));
    return text === null || text.trim() === '' ? null : text.trim().split(/\s+/);
  }
  /** `isFirst` : tiré au premier démarrage, il n'ouvre qu'un serveur où rien n'est déposé. Sinon, il sert aussi à reprendre la main. */
  async drawCode(isFirst = false): Promise<string> {
    const code = drawCode();
    await placeBytes(this.dir, CODE_FILE, [`${code}\n${isFirst ? '' : `${TAKE_BACK}\n`}`]);
    return code;
  }
  spend(): Promise<void> {
    return rm(join(this.dir, CODE_FILE), { force: true });
  }

  private async write(kept: Kept): Promise<void> {
    await placeBytes(this.dir, ACCESS_FILE, [`${JSON.stringify(kept)}\n`]);
    this.hold(kept);
  }
  private hold(kept: Kept): void {
    this.kept = kept;
    this.sha256 = accessDigest(kept.active);
    this.persons = new Map([...kept.gone, ...kept.active].map((d) => [d.id, d.memberId]));
  }
}
