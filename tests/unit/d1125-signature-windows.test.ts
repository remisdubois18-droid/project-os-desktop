// D-1125 — signature Windows des installateurs : empreinte du certificat, contrôle avant et après, original intact à tout échec.
import { createHash } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { certificateOf, findSigntool, signingArgs, signInstaller } from '../../scripts/signature-windows.mjs';

const CERT = 'AB'.repeat(20);
const NAME = 'Project-OS-Setup-9.9.9.exe';
const sum = (text: string) => createHash('sha256').update(text).digest('hex');
const valid = { status: 'Valid', thumbprint: CERT, dated: true };
const none = { status: 'NotSigned', thumbprint: '', dated: false };

describe('certificat', () => {
  it('accepte l’empreinte telle que Windows la montre et refuse le reste', () => {
    expect(certificateOf(undefined)).toBeNull();
    expect(certificateOf('  ')).toBeNull();
    expect(certificateOf(`\u200e${'ab '.repeat(20)}`)).toBe(CERT);
    expect(() => certificateOf('AB12')).toThrow(/40 caractères/);
    expect(() => certificateOf(`${CERT}" & calc`)).toThrow(/40 caractères/);
  });

  it('electron-builder ne signe que si un certificat est donné, et s’arrête s’il n’y arrive pas', () => {
    expect(signingArgs(null)).toEqual([]);
    expect(signingArgs(CERT)).toEqual(['-c.win.signExecutable=true', `-c.win.signtoolOptions.certificateSha1=${CERT}`, '-c.forceCodeSigning=true']);
  });

  it('prend le signtool du kit de Windows le plus récent', () => {
    const has = new Set(['C:\\Program Files (x86)\\Windows Kits\\10\\bin', ...['10.0.9000.0', '10.0.26100.0'].map((v) => `C:\\Program Files (x86)\\Windows Kits\\10\\bin\\${v}\\x64\\signtool.exe`)]);
    const fs = { exists: (p: string) => has.has(p), list: () => ['10.0.9000.0', 'x64', '10.0.26100.0', '10.0.99999.0'] };
    expect(findSigntool({}, fs as never)).toBe('C:\\Program Files (x86)\\Windows Kits\\10\\bin\\10.0.26100.0\\x64\\signtool.exe');
    expect(findSigntool({}, { exists: () => false, list: () => [] } as never)).toBeNull();
  });
});

describe('signer un installateur', () => {
  let dir: string;
  let path: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'signer-'));
    path = join(dir, NAME);
    writeFileSync(path, 'installateur');
    writeFileSync(`${path}.sha256`, `${sum('installateur')}  ${NAME}\r\n`);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const signing = (after = valid) => {
    let signed = false;
    return { sign: (p: string) => { appendFileSync(p, '+signature'); signed = true; return true; }, signature: () => (signed ? after : none) };
  };
  const untouched = () => {
    expect(readFileSync(path, 'utf8')).toBe('installateur');
    expect(readFileSync(`${path}.sha256`, 'utf8')).toContain(sum('installateur'));
    expect(readdirSync(dir).sort()).toEqual([NAME, `${NAME}.sha256`]);
  };

  it('signe, puis refait le fichier .sha256', () => {
    expect(signInstaller(path, CERT, signing())).toBe('signed');
    expect(readFileSync(path, 'utf8')).toBe('installateur+signature');
    expect(readFileSync(`${path}.sha256`, 'utf8')).toBe(`${sum('installateur+signature')}  ${NAME}\n`);
    expect(readdirSync(dir)).toHaveLength(2);
  });

  it('déjà signé par ce certificat : rien à faire', () => {
    expect(signInstaller(path, CERT, { sign: () => { throw new Error('jamais'); }, signature: () => valid })).toBe('already');
    untouched();
    // Arrêté juste après avoir remplacé l'installateur : relancer refait seulement le .sha256.
    writeFileSync(`${path}.sha256`, `${sum('avant')}  ${NAME}\n`);
    expect(signInstaller(path, CERT, { sign: () => { throw new Error('jamais'); }, signature: () => valid })).toBe('already');
    untouched();
  });

  it('signature refusée, d’un autre certificat, non reconnue ou sans date : l’original reste', () => {
    expect(() => signInstaller(path, CERT, { sign: () => false, signature: () => none })).toThrow(/a échoué/);
    untouched();
    for (const after of [{ ...valid, thumbprint: 'CD'.repeat(20) }, { ...valid, status: 'UnknownError' }, { ...valid, dated: false }]) {
      expect(() => signInstaller(path, CERT, signing(after))).toThrow(/ne reconnaît pas/);
      untouched();
    }
  });

  it('refuse un fichier changé, sans .sha256 ou d’un autre nom', () => {
    appendFileSync(path, 'x');
    expect(() => signInstaller(path, CERT, signing())).toThrow(/ne correspond pas/);
    rmSync(`${path}.sha256`);
    expect(() => signInstaller(path, CERT, signing())).toThrow(/sha256 est absent/);
    expect(() => signInstaller(join(dir, 'autre.exe'), CERT, signing())).toThrow(/n’est pas celui/);
  });
});
