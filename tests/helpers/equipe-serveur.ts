/** Petit serveur d'équipe (D-541) joué dans l'essai, avec de vrais certificats et de vraies clés, et des ordinateurs qui s'y présentent. */
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drawPair } from '../../src/backend/modules/team/keys/curves';
import { deviceIdOf, isSheetId } from '../../src/backend/modules/team/keys/envelope';
import type { DeviceIdentity } from '../../src/backend/modules/team/keys/identity';
import { ServerTransport, type ServerDoor } from '../../src/backend/modules/team/transport/server/transport';
import { serverAddressText, type AccessDevice } from '../../src/core/contracts/team-server';
import type { TeamSeen } from '../../src/core/contracts/team';
import { Access, SERVER_DIR } from '../../src/team-server/access';
import { serverCertificate } from '../../src/team-server/certificate';
import { TeamServer } from '../../src/team-server/server';
import { TeamStore } from '../../src/team-server/store';

export const jamais = new AbortController().signal;

export class ServeurEssai {
  readonly dossier = realpathSync.native(mkdtempSync(join(tmpdir(), 'pos-serveur-')));
  store!: TeamStore;
  access!: Access;
  pin!: string;
  cert!: string;
  port = 0;
  /** Heure du serveur, avancée par l'essai. */
  avance = 0;
  private server: TeamServer | null = null;

  async demarre(): Promise<this> {
    this.store = await TeamStore.open(this.dossier);
    this.access = await Access.open(this.dossier, this.store.teamId);
    const tls = await serverCertificate(join(this.dossier, SERVER_DIR));
    this.pin = tls.pin;
    this.cert = tls.cert;
    this.server = new TeamServer({ store: this.store, access: this.access, tls, origin: null, listenMs: 1_500, now: () => Date.now() + this.avance });
    if (this.store.isEmpty && (await this.access.code()) === null) await this.access.drawCode();
    this.port = await this.server.listen(this.port, '127.0.0.1');
    return this;
  }
  async arrete(): Promise<void> {
    await this.server?.close();
    this.server = null;
  }
  async redemarre(): Promise<void> {
    await this.arrete();
    await this.demarre();
  }
  get origine(): string {
    return `https://127.0.0.1:${this.port}`;
  }
  adresse = (code: string | null = null): string => serverAddressText({ origin: this.origine, pin: this.pin, code });
  adresseNeuve = async (): Promise<string> => this.adresse(await this.access.code());

  /** Tout ce que le serveur a écrit, bout à bout. */
  ecrits(): string {
    return (readdirSync(this.dossier, { recursive: true }) as string[]).map((f) => join(this.dossier, f)).filter((f) => statSync(f).isFile()).map((f) => `${f}\n${readFileSync(f, 'latin1')}`).join('\n');
  }
  async retire(): Promise<void> {
    await this.arrete();
    rmSync(this.dossier, { recursive: true, force: true });
  }
}

/** Un ordinateur et ses clés ; `equipe` : ce qu'il croit savoir de l'équipe, réglé par l'essai. */
export class PosteServeur {
  readonly identity: DeviceIdentity;
  readonly memberId: string;
  offre: string | null = null;
  equipe: { seen: TeamSeen; devices: AccessDevice[] } | null = null;
  readonly transport: ServerTransport;

  constructor(readonly serveur: ServeurEssai, readonly teamId: string, { memberId = randomUUID(), pin = serveur.pin }: { memberId?: string; pin?: string } = {}) {
    let signing = drawPair('ed25519');
    while (isSheetId(deviceIdOf(signing.publicKey))) signing = drawPair('ed25519');
    this.identity = { teamId, deviceId: deviceIdOf(signing.publicKey), signing, exchange: drawPair('x25519') };
    this.memberId = memberId;
    const door: ServerDoor = { identity: () => this.identity, offer: () => this.offre, access: () => this.equipe && { ...this.equipe, memberId } };
    this.transport = new ServerTransport({ address: { origin: serveur.origine, pin }, who: { teamId, deviceId: this.deviceId }, door, requireOwned: () => undefined });
  }
  get deviceId(): string {
    return this.identity.deviceId;
  }
  fiche = (admin = false): AccessDevice => ({ id: this.deviceId, memberId: this.memberId, signKey: this.identity.signing.publicKey, admin });
}
