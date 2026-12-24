/**
 * Passage des changements par le petit serveur (D-541) : le même contrat que le dossier partagé, tenu par `src/team-server/`. Ce transport ne juge pas
 * les lots. Il porte en plus ce que le serveur ne peut pas lire lui-même : qui est admis, d'après l'équipe connue ici.
 */
import { z } from 'zod';
import { PosError } from '../../../../../core/contracts/errors';
import { TEAM_LIMITS, TeamTransportError, type TeamBlobRef, type TeamHead, type TeamPulse, type TeamSeen, type TeamSign, type TeamTransport } from '../../../../../core/contracts/team';
import {
  accessText, audienceOf, helloText, openFrames, packFrames, serverHeadsSchema, serverPulsesSchema, serverSignsSchema, serverWelcomeSchema, TEAM_SERVER_LIMITS,
  type AccessList, type ServerAddress, type ServerHeads, type ServerRole,
} from '../../../../../core/contracts/team-server';
import { awayFromQueue, inBackground } from '../../../../shared/call-place';
import { signBytes } from '../../keys/curves';
import type { DeviceIdentity } from '../../keys/identity';
import { cut, digest, isBlobName, isDeviceId, isScope, sealDigest } from '../folder/layout';
import { TeamServerAway } from './causes';
import { SERVER_TIMES, ServerClient, ServerRefused, type Answer, type Ask } from './client';

/** Écoute du serveur ; les essais la raccourcissent. */
export const SERVER_WATCH = { pauseMs: 500, retryMs: 10_000, retryAtMostMs: 5 * 60_000 };

/** Ce que le transport demande à l'équipe connue ici, sans l'attendre : `null`, pas maintenant. */
export interface ServerDoor {
  /** Clés de cet ordinateur ; `null` : coffre verrouillé. */
  identity(): DeviceIdentity | null;
  /** Pendant une demande d'entrée : nom de l'invitation, qui prouve au serveur que le code est connu. */
  offer(): string | null;
  /** Ordinateurs de l'équipe, et la personne d'ici ; `null` : cet ordinateur n'en fait pas (encore) partie. */
  access(): (AccessList & { memberId: string }) | null;
}
export interface TeamServerOptions {
  address: Pick<ServerAddress, 'origin' | 'pin'>;
  /** `null` : seulement lire une invitation. */
  who: { teamId: string; deviceId: string } | null;
  door: ServerDoor;
  /** Avant chaque écriture : l'Espace de travail est ouvert, et n'a pas été repris ailleurs. */
  requireOwned: () => void;
}
const nonceSchema = z.object({ nonce: z.string().min(1).max(200) });
const newsSchema = z.object({ at: z.string().max(200), news: z.boolean() });
const blobsSchema = z.array(z.object({ name: z.string().refine(isBlobName), size: z.int().min(0) }));

export class ServerTransport implements TeamTransport {
  private readonly client: ServerClient;
  private token: Promise<string> | null = null;
  private role: ServerRole = 'guest';
  /** Ordinateurs admis, tels que le serveur les connaissait à la dernière réponse. */
  private admitted: ServerHeads['access'] = null;
  /** Têtes de la dernière réponse, et son repère : le serveur ne redit que ce qui a changé. */
  private known: { at: string; heads: Map<string, TeamHead> } = { at: '', heads: new Map() };

  constructor(private readonly o: TeamServerOptions) {
    if (o.who !== null && !(isDeviceId(o.who.deviceId) && isDeviceId(o.who.teamId))) throw new PosError('VALIDATION', 'Identifiant d’équipe ou d’ordinateur invalide.');
    this.client = new ServerClient(o.address);
  }

  /* ------------------------------------------------------------------ Entrée */

  /** Se présente ; `code` : avec le code d'installation, pour ouvrir l'équipe ici ou y reprendre la main. Rend la place que le serveur donne. */
  enter(signal: AbortSignal, code?: string): Promise<ServerRole> {
    return this.call(signal, async () => {
      this.token = this.present(signal, code);
      await this.token;
      return this.role;
    });
  }
  private async present(signal: AbortSignal, code?: string): Promise<string> {
    const { who, door, address } = this.o;
    if (who === null) throw new TeamServerAway('notAdmitted');
    const identity = door.identity();
    if (identity === null || identity.deviceId !== who.deviceId) throw new TeamServerAway('locked');
    const { nonce } = await this.client.json('POST', 'defi', nonceSchema, { signal, body: '' });
    const signature = signBytes(identity.signing, Buffer.from(helloText({ audience: audienceOf(address), teamId: who.teamId, deviceId: who.deviceId, nonce })));
    const value = { teamId: who.teamId, device: { id: who.deviceId, signKey: identity.signing.publicKey }, nonce, signature, ...(code === undefined ? {} : { code }) };
    const { token, role } = await this.client.json('POST', 'entree', serverWelcomeSchema, { signal, value });
    this.role = role;
    return token;
  }

  /** Une demande au nom de cet ordinateur. Accès perdu (serveur redémarré, 24 heures passées) : il se présente de nouveau, une fois. */
  private async ask(method: string, path: string, ask: Ask): Promise<Answer> {
    for (let again = false; ; again = true) {
      this.token ??= this.present(ask.signal);
      const mine = this.token;
      const token = await mine.catch((e: unknown) => {
        if (this.token === mine) this.token = null;
        throw e;
      });
      try {
        return await this.client.send(method, path, { ...ask, headers: { ...ask.headers, authorization: `Bearer ${token}` } });
      } catch (e) {
        if (!(e instanceof ServerRefused) || e.reason !== 'session' || again) throw e;
        if (this.token === mine) this.token = null;
      }
    }
  }
  private async askJson<T>(method: string, path: string, shape: z.ZodType<T>, { value, ...ask }: Ask & { value?: unknown }): Promise<T> {
    const { body } = await this.ask(method, path, value === undefined ? ask : { ...ask, body: JSON.stringify(value) });
    try {
      return shape.parse(JSON.parse(body.toString('utf8')));
    } catch {
      throw new TeamServerAway('notServer');
    }
  }

  /* ------------------------------------------------------------------ Contrat */

  heads(signal: AbortSignal): Promise<TeamHead[]> {
    return this.call(signal, async () => {
      const heads = await this.look(signal);
      await this.publish(signal);
      if (this.role === 'guest' && this.o.door.offer() === null) throw new TeamServerAway('notAdmitted');
      return heads;
    });
  }
  private async look(signal: AbortSignal): Promise<TeamHead[]> {
    // Une autre demande peut finir pendant celle-ci : la réponse complète ce qui a servi de repère, et rien d'autre.
    const base = this.known;
    const { role, heads, access, at = '', partial = false } = await this.askJson('GET', base.at === '' ? 'lots' : `lots?depuis=${base.at}`, serverHeadsSchema, { signal });
    this.role = role;
    this.admitted = access;
    const all = partial ? new Map(base.heads) : new Map<string, TeamHead>();
    for (const h of heads) all.set(`${h.scope} ${h.deviceId}`, h);
    this.known = { at, heads: all };
    return [...all.values()];
  }

  read({ scope, deviceId, from, to }: { scope: string; deviceId: string; from: number; to: number }, signal: AbortSignal): Promise<Uint8Array[]> {
    return this.call(signal, async () => {
      requireNames(scope, deviceId);
      if (to < from) return [];
      const { body } = await this.ask('GET', `lots/${scope}/${deviceId}?de=${from}&a=${to}`, { signal });
      const envelopes = openFrames(body);
      if (envelopes === null || envelopes.length > to - from + 1 || envelopes.some((e) => sealDigest(e) === null)) throw new TeamTransportError('damaged', MESSAGES.damaged, from - 1);
      return envelopes;
    });
  }

  /** Le serveur admet-il cet autre ordinateur de la même personne ? */
  knows(deviceId: string, signal: AbortSignal): Promise<boolean> {
    return this.call(signal, async () => {
      await this.look(signal);
      return this.admitted?.mine.includes(deviceId) ?? false;
    });
  }

  /** Une feuille de secours vient de servir : le serveur connaît-il l'ordinateur qui la remplace, ou l'a-t-il elle-même écartée ? */
  relays(deviceId: string, signal: AbortSignal): Promise<boolean> {
    return this.write(signal, async () => {
      await this.look(signal);
      await this.publish(signal);
      await this.look(signal);
      return this.role === 'gone' || (this.admitted?.mine.includes(deviceId) ?? false);
    });
  }

  append(scope: string, from: number, envelopes: readonly Uint8Array[], signal: AbortSignal): Promise<void> {
    return this.write(signal, async () => {
      requireNames(scope);
      requireLots(from, envelopes);
      for (const run of cut(from, envelopes)) await this.ask('POST', `lots/${scope}?de=${run.from}`, { signal, body: packFrames(run.envelopes) });
      // Le lot qui vient de partir peut admettre ou écarter un ordinateur.
      if (scope === 'team' && envelopes.length > 0) await this.publish(signal);
    });
  }

  /** Lots d'un autre ordinateur, repris d'une autre place ; seulement par un administrateur. `signKey` : clé de leur auteur, que le serveur contrôle. */
  bring(scope: string, signKey: string, from: number, envelopes: readonly Uint8Array[], signal: AbortSignal): Promise<void> {
    return this.write(signal, async () => {
      requireNames(scope);
      requireLots(from, envelopes);
      for (const run of cut(from, envelopes)) await this.ask('POST', `reprise/${scope}?de=${run.from}`, { signal, body: packFrames(run.envelopes), headers: { 'x-cle': signKey } });
    });
  }

  acknowledge(received: Record<string, TeamSeen>, signal: AbortSignal): Promise<void> {
    return this.write(signal, async () => {
      if (!(await this.isAdmitted(signal))) return;
      try {
        await this.ask('PUT', 'recu', { signal, body: JSON.stringify(received) });
      } catch (e) {
        // Ce n'est qu'un signe de vie : faute de place pour lui, les échanges continuent. Un vrai dépôt, lui, dira que la place manque.
        if (!(e instanceof ServerRefused) || e.reason !== 'full') throw e;
      }
    });
  }

  signs(signal: AbortSignal): Promise<TeamSign[]> {
    return this.call(signal, async () => ((await this.isAdmitted(signal)) ? this.askJson('GET', 'signes', serverSignsSchema, { signal }) : []));
  }

  pulse(bytes: Uint8Array | null, signal: AbortSignal): Promise<void> {
    return this.write(signal, async () => {
      if (bytes !== null && bytes.length > TEAM_LIMITS.pulseBytes) throw new PosError('VALIDATION', 'Ce signe est trop gros pour être échangé avec l’équipe.', { reason: 'tooBig' });
      if (await this.isAdmitted(signal)) await this.ask('PUT', 'ici', { signal, body: bytes ?? new Uint8Array() });
    });
  }

  pulses(signal: AbortSignal): Promise<TeamPulse[]> {
    return this.call(signal, async () => {
      const found = (await this.isAdmitted(signal)) ? await this.askJson('GET', 'ici', serverPulsesSchema, { signal }) : [];
      return found.map(({ deviceId, at, data }) => ({ deviceId, at, bytes: Buffer.from(data, 'base64') }));
    });
  }

  retire(scope: string, upTo: number, signal: AbortSignal): Promise<void> {
    return this.write(signal, async () => {
      requireNames(scope);
      if (scope === 'team') throw new PosError('VALIDATION', 'Les envois de la portée « équipe » se gardent tous.');
      if (upTo >= 1) await this.ask('DELETE', `lots/${scope}?jusque=${upTo}`, { signal });
    });
  }

  putBlob(ref: TeamBlobRef, bytes: Uint8Array, signal: AbortSignal): Promise<void> {
    return this.write(signal, async () => {
      const path = pathOf(ref);
      if (bytes.length > TEAM_SERVER_LIMITS.blobBytes) throw new PosError('VALIDATION', 'Ce contenu est trop gros pour être échangé avec l’équipe.', { reason: 'tooBig' });
      try {
        await this.ask('PUT', path, { signal, body: bytes, headers: { 'x-empreinte': digest(bytes), ...this.door() } });
      } catch (e) {
        throw e instanceof ServerRefused && e.reason === 'denied' && this.o.door.offer() !== null ? new TeamServerAway('doorClosed') : e;
      }
    });
  }

  /** Déposé par plusieurs ordinateurs : le premier exemplaire entier que `fits` accepte. */
  getBlob(ref: TeamBlobRef, signal: AbortSignal, fits: (bytes: Uint8Array) => boolean = () => true): Promise<Uint8Array | null> {
    return this.call(signal, async () => {
      const path = pathOf(ref);
      // Le nom d'une demande d'entrée vient du code d'invitation : qui le connaît peut la lire sans être présenté.
      const isEntry = ref.kind === 'join';
      if (!isEntry && !(await this.isAdmitted(signal))) return null;
      // Un exemplaire par ordinateur au plus : un serveur qui en annonce sans fin n'est pas suivi.
      for (let rank = 0; rank < TEAM_LIMITS.devices; rank += 1) {
        const ask = { signal, maxBytes: TEAM_SERVER_LIMITS.blobBytes };
        try {
          const { body, header } = await (isEntry ? this.client.send('GET', `${path}?rang=${rank}`, ask) : this.ask('GET', `${path}?rang=${rank}`, ask));
          if (digest(body) === header('x-empreinte') && fits(body)) return body;
        } catch (e) {
          if (e instanceof ServerRefused && e.reason === 'absent') return null;
          if (!(e instanceof ServerRefused) || e.reason !== 'damaged') throw e;
        }
      }
      return null;
    });
  }

  listBlobs(scope: string, kind: TeamBlobRef['kind'], signal: AbortSignal): Promise<{ name: string; size: number }[]> {
    return this.call(signal, async () => {
      requireNames(scope);
      const isTold = (await this.isAdmitted(signal)) && (kind !== 'join' || this.role === 'admin');
      return isTold ? this.askJson('GET', `contenus/${scope}/${kind}`, blobsSchema, { signal }) : [];
    });
  }

  /** Seulement ce que **cet** ordinateur a déposé. Invité dont l'invitation est partie, ou ordinateur écarté : ce qui reste est à l'équipe. */
  removeBlob(ref: TeamBlobRef, signal: AbortSignal): Promise<void> {
    return this.write(signal, async () => {
      try {
        await this.ask('DELETE', pathOf(ref), { signal, headers: this.door() });
      } catch (e) {
        if (!(e instanceof ServerRefused) || e.reason !== 'denied') throw e;
      }
    });
  }
  private door(): Record<string, string> {
    const offer = this.o.door.offer();
    return offer === null ? {} : { 'x-porte': offer };
  }

  /** Une demande reste ouverte chez le serveur, qui répond dès qu'un autre ordinateur change quelque chose. */
  watch(onNews: () => void): () => void {
    const stopped = new AbortController();
    let since = '';
    let failures = 0;
    const listen = async (): Promise<void> => {
      let pause = SERVER_WATCH.pauseMs;
      try {
        const { body } = await this.ask('GET', `nouvelles?depuis=${encodeURIComponent(since)}`, { signal: stopped.signal, silenceMs: SERVER_TIMES.listenMs, headers: this.door() });
        const { at, news } = newsSchema.parse(JSON.parse(body.toString('utf8')));
        // La toute première réponse dit seulement où l'on en est ; après une panne, il a pu se passer quelque chose.
        if ((news && since !== '') || failures > 0) onNews();
        since = at;
        failures = 0;
      } catch {
        pause = Math.min(SERVER_WATCH.retryAtMostMs, SERVER_WATCH.retryMs * 2 ** Math.min(failures, 10)) * (0.8 + Math.random() * 0.4);
        failures += 1;
        // Le passage qui suit dit la panne sans attendre son heure.
        if (failures === 2 && !stopped.signal.aborted) onNews();
      }
      if (!stopped.signal.aborted) plan(pause);
    };
    let timer: NodeJS.Timeout | undefined;
    const plan = (ms: number): void => {
      timer = setTimeout(() => void listen(), ms);
      timer.unref();
    };
    inBackground(() => plan(0));
    return () => {
      stopped.abort();
      clearTimeout(timer);
      this.client.close();
    };
  }

  /* ------------------------------------------------------------------ Qui est admis */

  /** Dit au serveur ce que l'équipe d'ici sait de plus que lui. Une liste plus ancienne que la sienne est refusée, sans dommage : la prochaine sera à jour. */
  private async publish(signal: AbortSignal): Promise<void> {
    const known = this.o.door.access();
    if (known === null || !this.isIn) return;
    const { memberId, seen, devices, out: left } = known;
    const sha256 = digest(Buffer.from(accessText(devices)));
    try {
      if (this.role === 'admin' && devices.some((d) => d.admin)) {
        if (this.admitted?.sha256 === sha256) return;
        this.o.requireOwned();
        try {
          await this.ask('PUT', 'acces', { signal, body: JSON.stringify({ seen, devices, out: left }) });
          this.admitted = { sha256, mine: devices.filter((d) => d.memberId === memberId).map((d) => d.id), out: [] };
          // Il vient de dire son propre départ : le serveur ne lui répondra plus que sur l'équipe d'avant.
          if (!devices.some((d) => d.id === this.o.who!.deviceId)) this.role = 'gone';
          return;
        } catch (e) {
          // En retard sur un autre administrateur : ses propres ordinateurs, au moins, s'inscrivent tout de suite.
          if (!(e instanceof ServerRefused) || e.reason !== 'stale') throw e;
        }
      }
      const { mine, out } = this.admitted ?? { mine: [], out: [] };
      const fresh = devices.filter((d) => d.memberId === memberId && ![...mine, ...out].includes(d.id)).map(({ id, signKey }) => ({ id, signKey }));
      if (fresh.length === 0) return;
      this.o.requireOwned();
      await this.ask('POST', 'acces', { signal, body: JSON.stringify({ seq: seen[this.o.who!.deviceId] ?? 1, devices: fresh.slice(0, 16) }) });
      this.admitted = { sha256: '', mine: [...mine, ...fresh.map((d) => d.id)], out };
    } catch (e) {
      if (!(e instanceof ServerRefused) || !['stale', 'denied', 'bad'].includes(e.reason)) throw e;
    }
  }

  /* ------------------------------------------------------------------ Outils */

  private get isIn(): boolean {
    return this.role === 'admin' || this.role === 'member';
  }
  /** Un invité ou un ordinateur écarté n'a rien à dire ni à lire là ; cela n'arrête pas son passage. */
  private async isAdmitted(signal: AbortSignal): Promise<boolean> {
    if (this.token === null) await this.look(signal);
    return this.isIn;
  }
  private write<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    this.o.requireOwned();
    return this.call(signal, work);
  }
  /** Un geste du transport, hors de la file des opérations de l'écran. Abandonné, il rend la raison de l'abandon. */
  private call<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    return awayFromQueue(async () => {
      signal.throwIfAborted();
      try {
        return await work();
      } catch (e) {
        signal.throwIfAborted();
        // Refusé : la place de cet ordinateur a pu changer depuis la dernière réponse, et la phrase à montrer en dépend.
        if (e instanceof ServerRefused && e.reason === 'denied' && this.isIn) await this.look(signal).catch(() => undefined);
        throw e instanceof ServerRefused ? this.explained(e) : e;
      }
    });
  }
  private explained({ reason, last }: ServerRefused): Error {
    switch (reason) {
      case 'retired':
      case 'gap':
      case 'taken':
      case 'damaged':
        return new TeamTransportError(reason, MESSAGES[reason], last);
      case 'tooBig':
      case 'bad':
        return new PosError('VALIDATION', 'Le serveur de l’équipe n’accepte pas cet envoi : il est mal formé ou trop gros.', { reason: 'tooBig' });
      case 'denied':
        return new TeamServerAway(this.role === 'gone' ? 'gone' : this.role === 'guest' ? 'notAdmitted' : 'denied');
      case 'noTeam':
      case 'otherTeam':
      case 'code':
      case 'full':
        return new TeamServerAway(reason);
      // Il vient de se présenter : le serveur se connaît sous un autre nom que celui qui a été signé.
      case 'session':
        return new TeamServerAway('renamed');
      default:
        return new TeamServerAway('broken');
    }
  }
}

const MESSAGES = {
  retired: 'Ces envois ont déjà quitté le serveur de l’équipe. L’état complet doit être repris.',
  gap: 'Le serveur de l’équipe n’a pas tous les envois précédents de cet ordinateur.',
  taken: 'Un autre envoi porte déjà ce numéro : cet Espace de travail a été restauré ou copié.',
  damaged: 'Un envoi d’un ordinateur de l’équipe est abîmé sur le serveur. Les envois suivants de cet ordinateur attendent.',
};
function requireNames(scope: string, deviceId?: string): void {
  if (!isScope(scope) || (deviceId !== undefined && !isDeviceId(deviceId))) throw new PosError('VALIDATION', 'Portée ou ordinateur invalide.');
}
function requireLots(from: number, envelopes: readonly Uint8Array[]): void {
  if (!Number.isSafeInteger(from) || from < 1 || from + envelopes.length > 9_999_999_999) throw new PosError('VALIDATION', 'Numéro d’envoi invalide.');
  if (envelopes.some((e) => e.length === 0 || e.length > TEAM_SERVER_LIMITS.envelopeBytes)) throw new PosError('VALIDATION', 'Un envoi à l’équipe est vide ou trop gros.', { reason: 'tooBig' });
}
function pathOf({ scope, kind, name }: TeamBlobRef): string {
  requireNames(scope);
  if (!isBlobName(name)) throw new PosError('VALIDATION', 'Nom de contenu invalide.');
  return `contenus/${scope}/${kind}/${name}`;
}
