/**
 * SEC-N11 (D-425) — côté écran : un chemin refusé parce qu'il n'a pas été choisi dans une fenêtre du système est proposé à la
 * confirmation du processus principal (`shell.confirmPath`), puis l'appel est rejoué une fois ; « Annuler » : rien n'est fait.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, PATH_DECLINED_MESSAGE } from '../../src/renderer/api/client';

type Call = { method: string; params: unknown; options: unknown };

function bridgeWith(answers: ((c: Call) => unknown)[]) {
  const calls: Call[] = [];
  const invoke = async (method: string, params: unknown, options: unknown) => {
    const c = { method, params, options };
    calls.push(c);
    const next = answers.shift();
    if (!next) throw new Error(`appel inattendu : ${method}`);
    return next(c);
  };
  vi.stubGlobal('window', { projectOs: { invoke, on: () => () => undefined, platform: 'linux' } });
  return calls;
}

const refused = (path: string, access = 'read') => ({ ok: false, error: { code: 'FORBIDDEN', message: 'non choisi', details: { reason: 'path_not_chosen', key: 'sourcePath', path, access } } });

describe('SEC-N11 — confirmation d’un chemin non choisi, côté écran', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('« Autoriser » : l’appel est rejoué une fois et rend son résultat', async () => {
    const calls = bridgeWith([() => refused('/home/moi/note.docx'), () => ({ ok: true, data: { confirmed: true, path: '/home/moi/note.docx' } }), () => ({ ok: true, data: { item: { id: 'd1' } } })]);
    const r = await call('documents.inspectFile', { sourcePath: '/home/moi/note.docx' });
    expect(r).toEqual({ item: { id: 'd1' } });
    expect(calls.map((c) => c.method)).toEqual(['documents.inspectFile', 'shell.confirmPath', 'documents.inspectFile']);
    expect(calls[1]!.params).toEqual({ path: '/home/moi/note.docx', access: 'read' });
  });

  it('« Annuler » : refus dit, sans rejeu', async () => {
    const calls = bridgeWith([() => refused('/x/a.pdf', 'write'), () => ({ ok: true, data: { confirmed: false, path: '/x/a.pdf' } })]);
    await expect(call('documents.inspectFile', { sourcePath: '/x/a.pdf' })).rejects.toMatchObject({ code: 'FORBIDDEN', message: PATH_DECLINED_MESSAGE });
    expect(calls).toHaveLength(2);
  });

  it('jamais de boucle : au plus trois confirmations pour un même geste ; une méthode shell.* n’en demande pas', async () => {
    const answers: ((c: Call) => unknown)[] = [];
    for (let i = 0; i < 4; i++) answers.push(() => refused(`/x/${i}`), () => ({ ok: true, data: { confirmed: true, path: `/x/${i}` } }));
    const calls = bridgeWith(answers);
    await expect(call('documents.inspectFile', { sourcePath: '/x/0' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(calls.filter((c) => c.method === 'shell.confirmPath')).toHaveLength(3);
    const shellCalls = bridgeWith([() => refused('/x/y')]);
    await expect(call('shell.chooseFile', {})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(shellCalls).toHaveLength(1);
  });

  it('dans un lot : la confirmation et le rejeu portent le même lot', async () => {
    const { withBatch } = await import('../../src/renderer/api/client');
    const calls = bridgeWith([
      () => ({ ok: true, data: { id: 'lot-1' } }),
      () => refused('/x/b.docx'),
      () => ({ ok: true, data: { confirmed: true, path: '/x/b.docx' } }),
      () => ({ ok: true, data: { done: true } }),
      () => ({ ok: true, data: null }),
    ]);
    await withBatch((c) => c('documents.inspectFile', { sourcePath: '/x/b.docx' }));
    expect(calls.slice(1, 4).map((c) => c.options)).toEqual([{ batch: 'lot-1' }, { batch: 'lot-1' }, { batch: 'lot-1' }]);
  });
});
