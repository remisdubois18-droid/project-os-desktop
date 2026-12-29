export const CERT_VARIABLE: string;
export const TIMESTAMP_URL: string;
export function certificateOf(value: string | undefined): string | null;
export function signingArgs(certificate: string | null): string[];
export function findSigntool(env: NodeJS.ProcessEnv, fs?: { exists?: (path: string) => boolean; list?: (path: string) => string[] }): string | null;
export interface FileSignature {
  status: string;
  thumbprint: string;
  dated: boolean;
}
export function signInstaller(path: string, certificate: string, fx: { sign: (path: string) => boolean; signature: (path: string) => FileSignature }): 'signed' | 'already';
