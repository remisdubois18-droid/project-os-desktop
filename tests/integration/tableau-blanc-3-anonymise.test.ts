/**
 * TABLEAU-BLANC TB-3 — export anonymisé (sur le modèle de `schemas-t0-anonymise`) : le plan textuel d'un tableau blanc est
 * rangé dans `content_text` (table `document_versions`, aucune table nouvelle). Une note, un texte et un libellé de flèche qui
 * portent le nom d'un autre compte ne le laissent pas dans l'export anonymisé (remplacement générique des textes libres,
 * zone SAV inchangée) ; l'export sans l'option garde le nom.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('TB-3 — export anonymisé d’un espace qui contient un tableau blanc', () => {
  it('le nom d’un autre compte écrit dans une note, un texte ou une flèche ne sort pas de l’export anonymisé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: { kind: 'workspace' } });
    const model = sampleWhiteboard();
    model.nodes[3]!.label = 'À faire lundi\nrelance par Bernard\nrelire le devis';
    model.nodes[4]!.label = 'Atelier de Bernard';
    model.edges[1]!.label = 'vu avec Bernard';
    const d = await app.call('documents.createDiagram', { projectId: project.id, typeKey: 'document', title: 'Tableau de Bernard', content: model });
    const text = app.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE document_id = ?', d.item.id)!.content_text;
    // Le plan du tableau blanc (et non celui d'une procédure) est le texte rangé : note en retrait, flèche « A → B ».
    expect(text).toContain('Texte : Atelier de Bernard');
    expect(text).toContain('  relance par Bernard');
    expect(text).toContain('(vu avec Bernard)');
    expect(text).not.toContain('tache-secrete-0001');

    const sorties = join(env.root, 'sorties');
    mkdirSync(sorties, { recursive: true });
    const anonymous = join(sorties, 'anonyme.json');
    expect((await app.call('backup.exportData', { destination: anonymous, password: PW, privacy: { anonymizeOthers: true } })).anonymized).toBe(true);
    const raw = await decryptedText(anonymous);
    expect(raw).not.toContain('Bernard');
    expect(raw).not.toContain(bernard.id);
    expect(raw).toMatch(/relance par Personne \d+/);
    expect(raw).toMatch(/Atelier de Personne \d+/);
    expect(raw).toMatch(/vu avec Personne \d+/);
    expect(raw).toContain(status.currentAccount!.name);

    const complete = join(sorties, 'complet.json');
    await app.call('backup.exportData', { destination: complete, password: PW });
    const full = await decryptedText(complete);
    expect(full).toContain('relance par Bernard');
    expect(full).toContain('Atelier de Bernard');
  });
});
