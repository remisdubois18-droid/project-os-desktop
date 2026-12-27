/**
 * Autorité de certification d'essai et certificats de serveur signés par elle (D-617). Node sait signer mais pas écrire un certificat : la forme X.509
 * est écrite ici, réduite au nécessaire. Rien d'autre que le poste de l'essai (`127.0.0.1`, `localhost`) n'y est nommé.
 */
import { generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';

const der = (tag: number, ...parts: Uint8Array[]): Buffer => {
  const body = Buffer.concat(parts);
  const size = body.length < 0x80 ? [body.length] : body.length < 0x100 ? [0x81, body.length] : [0x82, body.length >> 8, body.length & 0xff];
  return Buffer.concat([Buffer.from([tag, ...size]), body]);
};
const suite = (...parts: Uint8Array[]): Buffer => der(0x30, ...parts);
const oid = (hex: string): Buffer => der(0x06, Buffer.from(hex, 'hex'));
const nom = (texte: string): Buffer => suite(der(0x31, suite(oid('550403'), der(0x0c, Buffer.from(texte)))));
const date = (annee: number): Buffer => der(0x18, Buffer.from(`${annee}0101000000Z`));
const extension = (id: string, valeur: Uint8Array, critique = false): Buffer => suite(oid(id), ...(critique ? [der(0x01, Buffer.from([0xff]))] : []), der(0x04, valeur));
const ECDSA_SHA256 = suite(oid('2a8648ce3d040302'));
const AN = new Date().getUTCFullYear();

function certificat(p: { sujet: Buffer; emetteur: Buffer; publique: KeyObject; signature: KeyObject; de: number; a: number; extensions: Buffer[] }): string {
  const serie = randomBytes(16);
  serie[0] = (serie[0]! & 0x7f) | 0x40;
  const corps = suite(
    der(0xa0, der(0x02, Buffer.from([2]))), der(0x02, serie), ECDSA_SHA256, p.emetteur, suite(date(p.de), date(p.a)), p.sujet,
    p.publique.export({ format: 'der', type: 'spki' }), der(0xa3, suite(...p.extensions)),
  );
  const tout = suite(corps, ECDSA_SHA256, der(0x03, Buffer.from([0]), sign('sha256', corps, p.signature)));
  return `-----BEGIN CERTIFICATE-----\n${tout.toString('base64').replace(/.{1,64}/g, '$&\n')}-----END CERTIFICATE-----\n`;
}

export class AutoriteEssai {
  private readonly cles = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  private readonly nom = nom(`Autorité d’essai ${randomBytes(6).toString('hex')}`);
  /** Certificat de l'autorité, à poser dans un magasin. */
  readonly cert = certificat({
    sujet: this.nom, emetteur: this.nom, publique: this.cles.publicKey, signature: this.cles.privateKey, de: AN - 1, a: AN + 2,
    extensions: [extension('551d13', suite(der(0x01, Buffer.from([0xff]))), true), extension('551d0f', der(0x03, Buffer.from([1, 0x06])), true)],
  });

  /**
   * Clé et certificat d'un serveur ; `expire` : fini l'an dernier ; `autreNom` : fait pour un autre serveur ; `sansAdresse` : au seul nom
   * « localhost » ; `mauvaisUsage` : clé permise pour
   * chiffrer une autre clé seulement ; `extensionInconnue` : exige une règle que personne ne connaît ; `nomme` : au seul nom donné.
   */
  serveur({ expire = false, autreNom = false, sansAdresse = false, mauvaisUsage = false, extensionInconnue = false, nomme = '' } = {}): { key: string; cert: string } {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const noms = nomme ? [der(0x82, Buffer.from(nomme))] : autreNom ? [der(0x82, Buffer.from('autre.exemple.test'))] : [...(sansAdresse ? [] : [der(0x87, Buffer.from([127, 0, 0, 1]))]), der(0x82, Buffer.from('localhost'))];
    const cert = certificat({
      sujet: nom('Serveur d’essai'), emetteur: this.nom, publique: publicKey, signature: this.cles.privateKey, de: AN - 2, a: expire ? AN - 1 : AN + 2,
      extensions: [extension('551d13', suite(), true), extension('551d25', suite(oid('2b06010505070301'))), extension('551d11', suite(...noms)),
        ...(mauvaisUsage ? [extension('551d0f', der(0x03, Buffer.from([5, 0x20])), true)] : []),
        ...(extensionInconnue ? [extension('2a0304', der(0x05), true)] : [])],
    });
    return { key: privateKey.export({ format: 'pem', type: 'pkcs8' }) as string, cert };
  }
}
