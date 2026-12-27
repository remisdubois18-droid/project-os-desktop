/**
 * Identification de Windows auprès d'un proxy (D-749) : Windows calcule lui-même les réponses Negotiate (Kerberos, NTLM) et NTLM, comme pour Edge
 * ou Chrome, avec le compte de la session ou celui que la personne a saisi. Project OS ne voit jamais le mot de passe de la session.
 *
 * `secur32.dll` est appelée par le module natif koffi (MIT), livré dans `resources/koffi/` et contrôlé par empreinte avant d'être chargé. Aucune
 * délégation n'est demandée : le proxy apprend qui se présente, il ne peut pas agir ailleurs en son nom.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';

export type WindowsPackage = 'Negotiate' | 'NTLM';
export interface WindowsLogin {
  /** Jeton à envoyer ; `challenge` : celui du proxy, `null` pour commencer. */
  step(challenge: Uint8Array | null): Promise<Buffer>;
  /** Rend à Windows ce qui a été ouvert ; sans effet la seconde fois. */
  close(): void;
}
/** `account` : `null` pour le compte de la session Windows. Lève si Windows ne peut pas répondre. */
export type OpenWindowsLogin = (pkg: WindowsPackage, proxyHost: string, account: { username: string; password: string } | null) => WindowsLogin;

/** Partie employée du module natif. */
interface NativeCalls {
  load(path: string): { func(definition: string): ((...args: unknown[]) => number) & { async(...args: unknown[]): void } };
  address(value: Uint8Array): bigint;
}

const SEC_OK = 0;
const SEC_CONTINUE = 0x00090312;
const CREDENTIAL_OUTBOUND = 2;
const NATIVE_REPRESENTATION = 0x10;
const TOKEN_BUFFER = 2;
const UNICODE_IDENTITY = 2;
/** Un jeton Kerberos ne dépasse pas cette taille sous Windows. */
const MAX_TOKEN = 65_535;

/** Vrai pour un jeton NTLM, seul ou porté par Negotiate : il contient une empreinte du mot de passe, contrairement à un ticket Kerberos. */
export const carriesNtlm = (token: Uint8Array): boolean => Buffer.from(token.buffer, token.byteOffset, token.byteLength).includes('NTLMSSP\0', 0, 'latin1');

/** « DOMAINE\nom » : domaine à part ; « nom@domaine » et « nom » : tels quels. */
export function windowsAccount(username: string): { user: string; domain: string } {
  const at = username.indexOf('\\');
  return at < 0 ? { user: username, domain: '' } : { user: username.slice(at + 1), domain: username.slice(0, at) };
}

export class WindowsLoginError extends Error {
  constructor(readonly status: number) {
    super(`Windows : ${`0x${(status >>> 0).toString(16)}`}`);
    this.name = 'WindowsLoginError';
  }
}

/** Fonctions de Windows chargées une fois ; `modulePath` : fichier natif déjà contrôlé. */
export function windowsLogins(modulePath: string): OpenWindowsLogin {
  const native = createRequire(__filename)(modulePath) as NativeCalls;
  // Chemin entier : une bibliothèque du même nom posée ailleurs n'est jamais prise.
  const lib = native.load(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'secur32.dll'));
  const acquire = lib.func('int32_t __stdcall AcquireCredentialsHandleW(void *principal, str16 package, uint32_t use, void *logon, void *auth, void *getKey, void *arg, void *credential, void *expiry)');
  const initialize = lib.func(
    'int32_t __stdcall InitializeSecurityContextW(void *credential, void *context, str16 target, uint32_t request, uint32_t reserved1, uint32_t representation, void *input, uint32_t reserved2, void *newContext, void *output, void *attributes, void *expiry)',
  );
  const freeCredential = lib.func('int32_t __stdcall FreeCredentialsHandle(void *credential)');
  const deleteContext = lib.func('int32_t __stdcall DeleteSecurityContext(void *context)');

  const at = (b: Uint8Array): bigint => native.address(b);
  /** `SecBufferDesc` d'un seul `SecBuffer` de jeton. */
  const described = (data: Uint8Array) => {
    const buffer = Buffer.alloc(16);
    buffer.writeUInt32LE(data.byteLength, 0);
    buffer.writeUInt32LE(TOKEN_BUFFER, 4);
    buffer.writeBigUInt64LE(at(data), 8);
    const desc = Buffer.alloc(16);
    desc.writeUInt32LE(1, 4);
    desc.writeBigUInt64LE(at(buffer), 8);
    return { desc, buffer };
  };

  return (pkg, proxyHost, account) => {
    const credential = Buffer.alloc(16);
    const expiry = Buffer.alloc(8);
    const secrets: Buffer[] = [];
    let identity: Buffer | null = null;
    if (account) {
      const { user, domain } = windowsAccount(account.username);
      identity = Buffer.alloc(48);
      for (const [i, text] of [user, domain, account.password].entries()) {
        const wide = Buffer.from(`${text}\0`, 'utf16le');
        secrets.push(wide);
        identity.writeBigUInt64LE(at(wide), i * 16);
        identity.writeUInt32LE(text.length, i * 16 + 8);
      }
      identity.writeUInt32LE(UNICODE_IDENTITY, 44);
    }
    const opened = acquire(null, pkg, CREDENTIAL_OUTBOUND, null, identity && at(identity), null, null, at(credential), at(expiry));
    for (const s of secrets) s.fill(0);
    identity?.fill(0);
    if (opened !== SEC_OK) throw new WindowsLoginError(opened);

    const context = Buffer.alloc(16);
    let started = false;
    let busy = false;
    let closed = false;
    let freed = false;
    const free = () => {
      if (freed) return;
      freed = true;
      if (started) deleteContext(at(context));
      freeCredential(at(credential));
    };
    return {
      async step(challenge) {
        if (busy || closed) throw new WindowsLoginError(-1);
        busy = true;
        const token = Buffer.alloc(MAX_TOKEN);
        const output = described(token);
        const given = challenge && Buffer.from(challenge);
        const input = given && described(given);
        const attributes = Buffer.alloc(4);
        try {
          // Hors du fil principal : Windows peut chercher un serveur de l'organisation pendant plusieurs secondes.
          const status = await new Promise<number>((resolve, reject) =>
            initialize.async(at(credential), started ? at(context) : null, `HTTP/${proxyHost}`, 0, 0, NATIVE_REPRESENTATION, input && at(input.desc), 0, at(context), at(output.desc), at(attributes), at(expiry), (e: unknown, r: number) =>
              e ? reject(e instanceof Error ? e : new Error(String(e))) : resolve(r),
            ),
          );
          // Contexte ouvert : à rendre même si la réponse n'est pas employée.
          started ||= context.some((b) => b !== 0);
          if (status !== SEC_OK && status !== SEC_CONTINUE) throw new WindowsLoginError(status);
          const size = output.buffer.readUInt32LE(0);
          if (size === 0) throw new WindowsLoginError(status);
          return Buffer.from(token.subarray(0, size));
        } finally {
          // Employés encore ici, donc tenus jusqu'ici : Windows lit et écrit dans leur mémoire pendant l'appel.
          for (const b of [token, output.desc, output.buffer, given, input?.desc, input?.buffer, attributes]) b?.fill(0);
          busy = false;
          if (closed) free();
        }
      },
      close() {
        closed = true;
        if (!busy) free();
      },
    };
  };
}
