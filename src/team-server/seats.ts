/**
 * Connexions ouvertes. Une machine, une personne ou une foule d'inconnus n'en prend qu'une part : au-delà, la plus ancienne des siennes est coupée.
 * Comptées dès leur arrivée, avant même la négociation TLS ; la dernière demande dit à qui est une connexion.
 */
import type { Socket } from 'node:net';
import { TEAM_SERVER_LIMITS } from '../core/contracts/team-server';

/** La même des deux côtés de TLS. */
const keyOf = (socket: Socket): string => `${socket.remoteAddress ?? ''} ${socket.remotePort ?? ''}`;

/** Une machine en IPv6 a tout un réseau /64 d'adresses à elle. */
export function machineOf(address: string): string {
  if (!address.includes(':') || address.includes('.')) return address;
  const [before = '', after] = address.split('::');
  const [head, tail] = [before.split(':').filter(Boolean), (after ?? '').split(':').filter(Boolean)];
  const groups = after === undefined ? head : [...head, ...Array.from({ length: 8 - head.length - tail.length }, () => '0'), ...tail];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

const STRANGERS = 'inconnus';

export class Seats {
  private readonly open = new Map<string, { socket: Socket; holders: string[] }>();
  /** Connexions d'une personne, de tous les inconnus, ou des inconnus d'une machine : de la plus ancienne à la plus récente. */
  private readonly held = new Map<string, Set<string>>();

  /** `isDirect` : les ordinateurs se connectent eux-mêmes. Derrière un relais, tout vient de lui : c'est à lui de compter par machine. */
  constructor(private readonly isDirect: boolean) {}

  arrive(socket: Socket): void {
    const key = keyOf(socket);
    this.open.set(key, { socket, holders: [] });
    socket.once('close', () => {
      if (this.open.get(key)?.socket !== socket) return;
      this.leave(key);
      this.open.delete(key);
    });
    this.belongsTo(socket, null);
  }
  /** `null` : personne d'admis. */
  belongsTo(socket: Socket, person: string | null): void {
    const key = keyOf(socket);
    const seat = this.open.get(key);
    // Une connexion d'inconnu garde son rang : redemander ne la rajeunit pas.
    if (seat === undefined || (person === null && seat.holders.includes(STRANGERS))) return;
    this.leave(key);
    if (person !== null) return this.sit(key, `personne ${person}`, TEAM_SERVER_LIMITS.personConnections);
    // Des collègues partagent souvent une adresse : seuls ses inconnus se comptent par machine, et un nouveau venu y trouve toujours une place.
    if (this.isDirect) this.sit(key, `machine ${machineOf(socket.remoteAddress ?? '')}`, TEAM_SERVER_LIMITS.peerConnections);
    this.sit(key, STRANGERS, TEAM_SERVER_LIMITS.strangers);
  }
  isStranger(socket: Socket): boolean {
    return this.open.get(keyOf(socket))?.holders.includes(STRANGERS) ?? true;
  }

  private sit(key: string, holder: string, most: number): void {
    const theirs = this.held.get(holder) ?? new Set<string>();
    this.held.set(holder, theirs.add(key));
    this.open.get(key)!.holders.push(holder);
    const [oldest] = theirs;
    if (theirs.size <= most) return;
    this.leave(oldest!);
    this.open.get(oldest!)!.socket.destroy();
  }
  private leave(key: string): void {
    const seat = this.open.get(key)!;
    for (const holder of seat.holders) {
      const theirs = this.held.get(holder)!;
      theirs.delete(key);
      if (theirs.size === 0) this.held.delete(holder);
    }
    seat.holders = [];
  }
}
