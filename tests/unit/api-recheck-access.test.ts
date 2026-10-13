import { expect, it, vi } from 'vitest';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
import { PosError } from '../../src/core/contracts/errors';
import { currentCall } from '../../src/backend/workspace/call-context';

it('revalide des paramètres et tous les guards sans handler, filtre ou capture', async () => {
  const dispatcher = new ApiDispatcher();
  const handler = vi.fn(() => null);
  const first = vi.fn(() => {});
  const second = vi.fn(async () => {});
  const filter = vi.fn((_call, value) => value);
  const end = vi.fn();
  dispatcher.register({ 'backup.progress': handler });
  dispatcher.setGuards([first, second]);
  dispatcher.setResultFilters([filter]);
  dispatcher.setOperationEnd(end);
  await dispatcher.checkAccess('backup.progress', {});
  expect(first).toHaveBeenCalledOnce(); expect(second).toHaveBeenCalledOnce();
  expect(first).toHaveBeenCalledWith({ method: 'backup.progress', params: undefined });
  expect(handler).not.toHaveBeenCalled(); expect(filter).not.toHaveBeenCalled(); expect(end).not.toHaveBeenCalled();
});

it('un droit révoqué après une première autorisation refuse la revalidation', async () => {
  const dispatcher = new ApiDispatcher();
  let allowed = true;
  const handler = vi.fn(() => null);
  dispatcher.register({ 'backup.progress': handler });
  dispatcher.setGuards([() => { if (!allowed) throw new PosError('FORBIDDEN', 'Autorisation révoquée.'); }]);
  expect((await dispatcher.invoke('backup.progress', {})).ok).toBe(true);
  await Promise.resolve(); allowed = false;
  await expect(dispatcher.checkAccess('backup.progress', {})).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect(handler).toHaveBeenCalledOnce();
});

it('inconnu ou paramètres invalides : aucun guard ni handler exécuté', async () => {
  const dispatcher = new ApiDispatcher();
  const guard = vi.fn(() => {}); const handler = vi.fn(() => null);
  dispatcher.register({ 'backup.progress': handler }); dispatcher.setGuards([guard]);
  await expect(dispatcher.checkAccess('inconnue', {})).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(dispatcher.checkAccess('backup.progress', { inconnu: true })).rejects.toMatchObject({ code: 'VALIDATION' });
  expect(guard).not.toHaveBeenCalled(); expect(handler).not.toHaveBeenCalled();
});

it('une panne de guard refuse sans exposer son détail ni continuer les guards', async () => {
  const dispatcher = new ApiDispatcher();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const next = vi.fn(() => {});
  dispatcher.register({ 'backup.progress': () => null });
  dispatcher.setGuards([() => { throw new Error('SENTINELLE_PRIVEE'); }, next]);
  try {
    await expect(dispatcher.checkAccess('backup.progress', {})).rejects.toMatchObject({ code: 'INTERNAL' });
    try { await dispatcher.checkAccess('backup.progress', {}); } catch (error) { expect(JSON.stringify(error)).not.toContain('SENTINELLE_PRIVEE'); }
    expect(next).not.toHaveBeenCalled();
  } finally { log.mockRestore(); }
});

it('depuis un handler, les guards sont rejoués en phase control dans la même opération', async () => {
  const dispatcher = new ApiDispatcher();
  const seen: { phase: string | undefined; operation: string | undefined }[] = [];
  dispatcher.setGuards([() => { const frame = currentCall(); seen.push({ phase: frame?.phase, operation: frame?.operation?.id }); }]);
  dispatcher.register({ 'backup.progress': async () => {
    const parent = currentCall();
    await dispatcher.checkAccess('backup.progress', {});
    expect(currentCall()).toBe(parent);
    return null;
  } });
  expect((await dispatcher.invoke('backup.progress', {})).ok).toBe(true);
  expect(seen).toHaveLength(2);
  expect(seen[0]!.phase).toBe('control'); expect(seen[1]!.phase).toBe('control');
  expect(seen[1]!.operation).toBe(seen[0]!.operation);
  expect(seen[0]!.operation).toBeTruthy();
});
