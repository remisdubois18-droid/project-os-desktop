import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { runExternal } from '../../src/backend/util/external-process';

const cwd = mkdtempSync(join(tmpdir(), 'project-os-process-'));
afterAll(() => rmSync(cwd, { recursive: true, force: true }));
const bounds = { timeoutMs: 2_000, maxStdoutBytes: 1_024, maxStderrBytes: 256 };

it('transmet littéralement les arguments, le dossier et un environnement explicite', async () => {
  const literal = '$(touch impossible) & "entrée" ; %PATH%';
  const result = await runExternal({
    ...bounds, executable: process.execPath,
    args: ['-e', 'process.stdout.write(JSON.stringify([process.cwd(),process.env.PROCESS_TEST,process.env.PATH,process.argv[1]]))', literal],
    cwd, env: { PROCESS_TEST: 'privé', SystemRoot: process.env['SystemRoot'] },
  });
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([cwd, 'privé', null, literal]);
  expect(result).toMatchObject({ timedOut: false, outputExceeded: false });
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
