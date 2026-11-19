/**
 * SCHEMAS T0 — export anonymisé : le plan textuel d'un schéma est rangé dans `content_text` (table `document_versions`, aucune
 * table nouvelle). Un schéma qui porte le nom d'un autre compte ne le laisse pas dans l'export anonymisé (remplacement
 * générique des textes libres, zone SAV inchangée) ; l'export sans l'option garde le nom.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { sampleMindmap } from '../fixtures/schemas/models';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('SCHEMAS T0 — export anonymisé d’un espace qui contient un schéma', () => {
  it('le nom d’un autre compte écrit dans un schéma ne sort pas de l’export anonymisé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: { kind: 'workspace' } });
    const model = sampleMindmap();
    model.nodes[1]!.label = 'Relance par Bernard';
    const d = await app.call('documents.createDiagram', { projectId: project.id, typeKey: 'document', title: 'Carte de Bernard', content: model });
    const text = app.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE document_id = ?', d.item.id)!.content_text;
    expect(text).toContain('Relance par Bernard');

    const sorties = join(env.root, 'sorties');
    mkdirSync(sorties, { recursive: true });
    const anonymous = join(sorties, 'anonyme.json');
    expect((await app.call('backup.exportData', { destination: anonymous, password: PW, privacy: { anonymizeOthers: true } })).anonymized).toBe(true);
    const raw = await decryptedText(anonymous);
    expect(raw).not.toContain('Bernard');
    expect(raw).not.toContain(bernard.id);
    expect(raw).toMatch(/Relance par Personne \d+/);
    expect(raw).toContain(status.currentAccount!.name);

    const complete = join(sorties, 'complet.json');
    await app.call('backup.exportData', { destination: complete, password: PW });
    expect(await decryptedText(complete)).toContain('Relance par Bernard');
  });
});
