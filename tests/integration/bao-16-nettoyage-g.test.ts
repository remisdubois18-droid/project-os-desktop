/**
 * BAO-16, lot G du nettoyage des textes (D-274, CH-246) : un panneau qui porte U+00AD n'est pas montré ; message de fin
 * d'une exécution (`safeRunMessage`). Mise en place reprise de `tests/integration/extensions-panel.test.ts` (chantier N,
 * non modifié) ; l'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import type { ExtensionScope } from '../../src/core/contracts/api/extensions';
import type { ExtensionPanelView } from '../../src/core/contracts/api/extensions';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
  host = new FakeHost();
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

const ID = 'exemple.lecture';
const WS: ExtensionScope = { kind: 'workspace' };
type Reply = { ok: boolean; data?: unknown; error?: { code: string; message: string } };
type Grant = { permission: string; scope: ExtensionScope };

async function install(grants: Grant[], permissions: string[]) {
  const path = buildCodeExtension(join(env.root, `p${Math.random().toString(36).slice(2)}.posext`), 'return 1;', { permissions });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  return app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants });
}
const render = (description: unknown) => {
  const replies: Reply[] = [];
  host.program = async (ctx) => {
    replies.push((await ctx.call('ui.render', description)) as Reply);
    return replies;
  };
  return replies;
};
const show = () => app.call('extensions.panelAction', { id: ID, placement: 'workspace', projectId: null });
const only = async (): Promise<ExtensionPanelView> => {
  const list = await app.call('extensions.panels', { placement: 'workspace', projectId: null });
  expect(list).toHaveLength(1);
  return list[0]!;
};

/** Lot G du nettoyage des textes (BAO-16, D-274, CH-246) : liste unique des caractères invisibles (CH-12). */
describe('lot G : textes du panneau et message de fin (CH-246)', () => {
  const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';

  it('panneau qui porte U+00AD : refusé au rendu avec le motif, rien n’est montré ; famille montrée entière', async () => {
    await install([{ permission: 'ui.panel', scope: WS }], ['ui.panel']);
    const replies = render({ blocks: [{ kind: 'heading', text: 'a\u00adb' }] });
    await show();
    expect(replies[0]).toMatchObject({ ok: false, error: { code: 'malformed', message: expect.stringContaining('caractère interdit (U+00AD)') } });
    expect((await only()).description).toBeNull();
    const family = { blocks: [{ kind: 'heading', text: FAMILY }, { kind: 'paragraph', text: `${FAMILY}\n${FAMILY}` }] };
    render(family);
    await show();
    expect((await only()).description).toEqual(family);
  });

  it('message de fin (`safeRunMessage`) : signe refusé remplacé par « ? », saut de ligne par une espace, emoji composé gardé', async () => {
    await install([{ permission: 'ui.panel', scope: WS }], ['ui.panel']);
    host.program = async () => {
      throw new Error(`${FAMILY} a\u202eb\nc\u00add\re`);
    };
    await show();
    const issue = (await only()).lastIssue!;
    expect(issue.outcome).toBe('failed');
    expect(issue.message).toContain(`${FAMILY} a?b c?d?e`);
    expect(issue.message).not.toMatch(/[\u202e\u00ad\r\n]/);
  });
});
