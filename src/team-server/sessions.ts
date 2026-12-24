/** Défis et accès du serveur, en mémoire : un redémarrage demande à chacun de se présenter de nouveau, sans geste de la personne. */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { verifyBytes } from '../backend/modules/team/keys/curves';
import { deviceIdOf } from '../backend/modules/team/keys/envelope';
import { helloText, TEAM_SERVER_LIMITS, type DeviceKey } from '../core/contracts/team-server';

/** Accès gardés par ordinateur, et accès d'inconnus en tout : quiconque peut tirer une clé et se présenter. */
const PER_DEVICE = 8;
const GUESTS = 1_000;

interface Session {
  device: DeviceKey;
  until: number;
  known: boolean;
}
const digest = (text: string): string => createHash('sha256').update(text).digest('hex');

export class Sessions {
  private readonly secret = randomBytes(32);
  private readonly open = new Map<string, Session>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Rien n'est retenu : le défi porte sa date et son sceau. */
  challenge(): string {
    const text = `${this.now().toString(36)}.${randomBytes(16).toString('hex')}`;
    return `${text}.${this.seal(text)}`;
  }
  private seal(text: string): string {
    return createHmac('sha256', this.secret).update(text).digest('hex');
  }
  private isFresh(nonce: string): boolean {
    const [at = '', drawn = '', seal = ''] = nonce.split('.');
    const expected = this.seal(`${at}.${drawn}`);
    if (seal.length !== expected.length || !timingSafeEqual(Buffer.from(seal), Buffer.from(expected))) return false;
    const age = this.now() - parseInt(at, 36);
    return age >= 0 && age <= TEAM_SERVER_LIMITS.challengeMs;
  }

  /** L'ordinateur tient-il la clé de son identifiant, et croyait-il parler à ce serveur-ci ? */
  proves({ device, nonce, signature, teamId }: { device: DeviceKey; nonce: string; signature: string; teamId: string }, audience: string): boolean {
    return this.isFresh(nonce) && deviceIdOf(device.signKey) === device.id && verifyBytes(device.signKey, Buffer.from(helloText({ audience, teamId, deviceId: device.id, nonce })), signature);
  }

  /** `known` : ordinateur admis ou écarté, à ne pas chasser pour faire place à des inconnus. */
  start(device: DeviceKey, known: boolean): string {
    for (const [key, s] of this.open) if (s.until <= this.now()) this.open.delete(key);
    const drop = (fits: (s: Session) => boolean, most: number): void => {
      const old = [...this.open].filter(([, s]) => fits(s));
      for (const [key] of old.slice(0, Math.max(0, old.length - most + 1))) this.open.delete(key);
    };
    drop((s) => s.device.id === device.id, PER_DEVICE);
    if (!known) drop((s) => !s.known, GUESTS);
    const token = randomBytes(32).toString('base64url');
    this.open.set(digest(token), { device, until: this.now() + TEAM_SERVER_LIMITS.sessionMs, known });
    return token;
  }
  deviceOf(token: string): DeviceKey | null {
    const session = this.open.get(digest(token));
    return session !== undefined && session.until > this.now() ? session.device : null;
  }
}
