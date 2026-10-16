import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { runExternal } from '../../src/backend/util/external-process';

const cwd = mkdtempSync(join(tmpdir(), 'project-os-process-'));
afterAll(() => rmSync(cwd, { recursive: true, force: true }));
const bounds = { timeoutMs: 2_000, maxStdoutBytes: 1_024, maxStderrBytes: 256 };

it('transmet une copie exacte des octets stdin, ferme le pipe et ne relit pas le Buffer du demandeur', async () => {
  const bytes = Buffer.from([0, 255, 13, 10, 195, 169, 0, 127]);
  const expected = bytes.toString('hex');
  const pending = runExternal({ ...bounds, executable: process.execPath,
    args: ['-e', 'const b=[];process.stdin.on("data",d=>b.push(d));process.stdin.on("end",()=>process.stdout.write(Buffer.concat(b).toString("hex")))'],
    stdinBytes: bytes, maxStdinBytes: bytes.length });
  bytes.fill(42);
  const result = await pending;
  expect(result.code).toBe(0);
  expect(result.stdout).toBe(expected);
  expect(result.stdinFailed).toBeUndefined();
});

it('refuse avant lancement une entrée sans borne ou au-delà de sa borne', () => {
  for (const maxStdinBytes of [undefined, -1, 1.5, 1]) {
    expect(() => runExternal({ ...bounds, executable: 'NE_DOIT_PAS_ETRE_LANCE', args: [],
      stdinBytes: Buffer.from([1, 2]), maxStdinBytes })).toThrow(RangeError);
  }
});

it('une entrée vide ferme aussi stdin et permet au composant de terminer', async () => {
  const result = await runExternal({ ...bounds, executable: process.execPath,
    args: ['-e', 'process.stdin.on("end",()=>process.stdout.write("EOF"));process.stdin.resume()'],
    stdinBytes: Buffer.alloc(0), maxStdinBytes: 0 });
  expect(result).toMatchObject({ code: 0, stdout: 'EOF', timedOut: false });
});

it('un composant qui ferme stdin prématurément ne provoque pas une erreur EPIPE non gérée', async () => {
  const result = await runExternal({ ...bounds, executable: process.execPath,
    args: ['-e', 'process.exit(2)'], stdinBytes: Buffer.alloc(2 * 1024 * 1024), maxStdinBytes: 2 * 1024 * 1024 });
  expect(result).toMatchObject({ code: 2, stdinFailed: true, timedOut: false, outputExceeded: false });
});

it('transmet littéralement les arguments, le dossier et un environnement explicite', async () => {
  const literal = '$(touch impossible) & "entrée" ; %PATH%';
  // Témoin : variable du parent absente de l'environnement fourni, qui ne doit jamais atteindre le fils. Le fils ne
  // rapporte que des valeurs courtes, jamais `PATH` en entier : sous Windows, libuv recopie du parent toute variable
  // « essentielle » (PATH, TEMP, USERPROFILE, SYSTEMROOT… onze noms) absente de l'environnement fourni, et un `PATH` de
  // plusieurs milliers de caractères dépasse la borne de 1 024 octets (sortie JSON tronquée, SyntaxError).
  const witness = 'PROCESS_TEST_PARENT_ONLY';
  process.env[witness] = 'fuite';
  try {
    const result = await runExternal({
      ...bounds, executable: process.execPath,
      args: ['-e', `process.stdout.write(JSON.stringify([process.cwd(),process.env.PROCESS_TEST,process.env.${witness},process.argv[1],process.env.PATH===undefined]))`, literal],
      cwd, env: { PROCESS_TEST: 'privé', SystemRoot: process.env['SystemRoot'] },
    });
    // Avant l'analyse : une sortie tronquée par la borne doit se lire comme telle, pas comme une erreur de JSON.
    expect(result).toMatchObject({ code: 0, timedOut: false, outputExceeded: false });
    const [childCwd, own, leaked, argument, pathAbsent] = JSON.parse(result.stdout) as unknown[];
    expect([childCwd, own, leaked, argument]).toEqual([cwd, 'privé', null, literal]);
    // Hors Windows, rien n'est recopié : `PATH` reste absent (sous Windows libuv l'ajoute, voir plus haut).
    if (process.platform !== 'win32') expect(pathAbsent).toBe(true);
  } finally {
    delete process.env[witness];
  }
});

it('arrête un programme trop bavard et borne les diagnostics UTF-8', async () => {
  const result = await runExternal({
    ...bounds, executable: process.execPath,
    args: ['-e', 'setInterval(()=>process.stdout.write("é".repeat(200)),1)'],
    maxStdoutBytes: 17,
  });
  expect(result.outputExceeded).toBe(true);
  expect(result.timedOut).toBe(false);
  expect(result.stdout).toBe('é'.repeat(8));
  expect(Buffer.byteLength(result.stdout)).toBeLessThanOrEqual(17);
});

it('borne aussi stderr et termine le processus au dépassement', async () => {
  const result = await runExternal({
    ...bounds, executable: process.execPath,
    args: ['-e', 'setInterval(()=>process.stderr.write("erreur".repeat(200)),1)'],
    maxStderrBytes: 19,
  });
  expect(result.outputExceeded).toBe(true);
  expect(result.timedOut).toBe(false);
  expect(Buffer.byteLength(result.stderr)).toBe(19);
});

it('interrompt un programme bloqué au délai', async () => {
  const result = await runExternal({ ...bounds, executable: process.execPath, args: ['-e', 'setInterval(()=>{},1000)'], timeoutMs: 150 });
  expect(result.timedOut).toBe(true);
  expect(result.outputExceeded).toBe(false);
});

it('rend une erreur bornée si le composant manque', async () => {
  const result = await runExternal({ ...bounds, executable: join(cwd, 'absent'), args: [] });
  expect(result.code).toBeNull();
  expect(result.stderr).not.toBe('');
  expect(Buffer.byteLength(result.stderr)).toBeLessThanOrEqual(bounds.maxStderrBytes);
  expect(result.timedOut).toBe(false);
});
