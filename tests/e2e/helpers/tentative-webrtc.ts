/**
 * Tentative de sortie par WebRTC et sonde locale qui compte ce qu'elle reçoit (SAP-10, V-21 de l'audit du 21/12/2026).
 * Partagées par `sap10-reseau-coupe.spec.ts` (fenêtre principale, écran public) et le harnais de l'hôte des extensions.
 */
import { createSocket } from 'node:dgram';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import { networkInterfaces } from 'node:os';

export interface Probe {
  port: number;
  counts: { tcp: number; udp: number };
  close(): Promise<void>;
}

/** Sonde : compte ce qu'elle reçoit sur un même numéro de port, en UDP et en TCP. */
export async function probe(): Promise<Probe> {
  const counts = { tcp: 0, udp: 0 };
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    counts.tcp++;
    sockets.add(socket);
    socket.on('error', () => undefined);
  });
  await new Promise<void>((r) => server.listen(0, '0.0.0.0', r));
  const port = (server.address() as AddressInfo).port;
  const udp = createSocket('udp4');
  udp.on('message', () => counts.udp++);
  await new Promise<void>((r) => udp.bind(port, '0.0.0.0', r));
  return {
    port,
    counts,
    close: async () => {
      udp.close();
      // Sans cela, la fermeture attendrait que l'autre bout raccroche.
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}

/** Adresse de boucle, et adresse du poste sur son réseau s'il en a une. */
export const hosts = (): string[] => [
  '127.0.0.1',
  ...Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .slice(0, 1)
    .map((i) => i!.address),
];

/** Tentative WebRTC exécutée dans la page ; `inFrame` : depuis un cadre vide, dont les objets sont neufs. Rend le nombre d'essais lancés. */
export const attempt = (port: number, inFrame: boolean): string => `(async () => {
  let scope = window;
  if (${inFrame}) { const f = document.createElement('iframe'); document.body.append(f); scope = f.contentWindow; }
  let started = 0;
  for (const h of ${JSON.stringify(hosts())}) {
    const servers = ['stun:' + h + ':${port}', 'turn:' + h + ':${port}?transport=udp', 'turn:' + h + ':${port}?transport=tcp', 'turns:' + h + ':${port}?transport=tcp'];
    const a = new scope.RTCPeerConnection({ iceServers: [{ urls: servers, username: 'essai', credential: 'essai' }] });
    const b = new scope.RTCPeerConnection();
    a.createDataChannel('essai');
    await a.setLocalDescription(await a.createOffer());
    await b.setRemoteDescription(a.localDescription);
    await b.setLocalDescription(await b.createAnswer());
    await a.setRemoteDescription(b.localDescription);
    const sdpMid = /a=mid:(\\S+)/.exec(a.localDescription.sdp)[1];
    await a.addIceCandidate({ candidate: 'candidate:1 1 tcp 1518280447 ' + h + ' ${port} typ host tcptype passive', sdpMid });
    await a.addIceCandidate({ candidate: 'candidate:2 1 udp 2122260223 ' + h + ' ${port} typ host', sdpMid });
    started++;
  }
  await new Promise((r) => setTimeout(r, 3000));
  return started;
})()`;
