/**
 * Certificat du serveur (D-541), fait par lui à son premier démarrage. Personne ne le garantit : l'adresse donnée à l'équipe porte son empreinte, et
 * l'application refuse tout autre certificat. Node sait signer mais pas écrire un certificat : la forme X.509 (RFC 5280) est écrite ici, réduite au
 * nécessaire.
 */
import { createHash, createPrivateKey, generateKeyPairSync, randomBytes, sign, X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { placeBytes } from './disk';

const der = (tag: number, ...parts: Uint8Array[]): Buffer => {
  const body = Buffer.concat(parts);
  const size = body.length < 0x80 ? [body.length] : body.length < 0x100 ? [0x81, body.length] : [0x82, body.length >> 8, body.length & 0xff];
  return Buffer.concat([Buffer.from([tag, ...size]), body]);
};
const sequence = (...parts: Uint8Array[]): Buffer => der(0x30, ...parts);
const oid = (hex: string): Buffer => der(0x06, Buffer.from(hex, 'hex'));
const ECDSA_SHA256 = sequence(oid('2a8648ce3d040302'));
const COMMON_NAME = oid('550403');
const BASIC_CONSTRAINTS = oid('551d13');
const time = (year: number): Buffer => der(0x18, Buffer.from(`${year}0101000000Z`));

/** Certificat autosigné P-256, valable de l'an dernier à dans trente ans : il ne sert qu'à être reconnu, jamais à prouver un nom. */
export function makeCertificate(year = new Date().getUTCFullYear()): { key: string; cert: string } {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const name = sequence(der(0x31, sequence(COMMON_NAME, der(0x0c, Buffer.from('Project OS, serveur d’équipe')))));
  const serial = randomBytes(16);
  serial[0] = (serial[0]! & 0x7f) | 0x40;
  const body = sequence(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, serial),
    ECDSA_SHA256,
    name,
    sequence(time(year - 1), time(year + 30)),
    name,
    publicKey.export({ format: 'der', type: 'spki' }),
    der(0xa3, sequence(sequence(BASIC_CONSTRAINTS, der(0x01, Buffer.from([0xff])), der(0x04, sequence())))),
  );
  const cert = sequence(body, ECDSA_SHA256, der(0x03, Buffer.from([0]), sign('sha256', body, privateKey)));
  const pem = cert.toString('base64').replace(/.{1,64}/g, '$&\n');
  return { key: privateKey.export({ format: 'pem', type: 'pkcs8' }) as string, cert: `-----BEGIN CERTIFICATE-----\n${pem}-----END CERTIFICATE-----\n` };
}

export const pinOf = (cert: string): string => createHash('sha256').update(new X509Certificate(cert).raw).digest('hex');

export interface Certificate {
  key: string;
  cert: string;
  pin: string;
}
/** Celui du dossier des données ; `null` : pas encore fait. Une moitié perdue n'est jamais refaite en silence : l'adresse donnée à l'équipe ne marcherait plus. */
export async function knownCertificate(dir: string): Promise<Certificate | null> {
  const read = (name: string) => readFile(join(dir, name), 'utf8').catch((e: unknown) => ((e as NodeJS.ErrnoException).code === 'ENOENT' ? null : Promise.reject(e as Error)));
  const [key, cert] = [await read('cle.pem'), await read('certificat.pem')];
  if (key !== null && cert !== null) {
    if (!new X509Certificate(cert).checkPrivateKey(createPrivateKey(key))) throw new Error('Le certificat du serveur et sa clé ne vont pas ensemble. Remettez les deux depuis la même sauvegarde.');
    return { key, cert, pin: pinOf(cert) };
  }
  if (cert !== null) throw new Error('La clé du serveur (cle.pem) manque. Remettez-la depuis une sauvegarde.');
  // Le certificat s'écrit en dernier : une clé seule est un premier démarrage coupé.
  return null;
}
/** Le même, ou un neuf : réservé au serveur qui démarre, seul sur ces données. */
export async function serverCertificate(dir: string): Promise<Certificate> {
  const known = await knownCertificate(dir);
  if (known !== null) return known;
  const made = makeCertificate();
  await placeBytes(dir, 'cle.pem', [made.key]);
  await placeBytes(dir, 'certificat.pem', [made.cert]);
  return { ...made, pin: pinOf(made.cert) };
}
