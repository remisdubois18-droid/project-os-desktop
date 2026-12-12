/**
 * BAO-9, relance D-264/D-265, étape R-2 (UC-25, UC-32) — la phrase d'envoi réglée est une donnée gardée :
 * - export anonymisé : le texte libre de la phrase est passé au remplacement général (nom connu de l'espace, adresse) ;
 * - fichier du projet (F1A) : la ligne du projet est reprise, jamais celle de l'espace.
 * V1 individuelle (D-313) : le cas à deux postes et un point (réplication) est retiré.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  env?.cleanup();
});

const PROJET = 'Bonjour à l’équipe {{projet}},\n\nVoici le compte rendu[ « {{reunion}} »][ ({{version_compte_rendu}})].';
const ESPACE = 'Madame, Monsieur,\n\nLe compte rendu[ de « {{reunion}} »] est joint.';

describe('BAO-9 R-2 : export anonymisé et fichier du projet', () => {
  it('export anonymisé : le nom connu et l’adresse de la phrase sont remplacés ; l’export complet les garde (témoin)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await a.call('people.add', { name: 'Hugo Lambert' });
    const body = 'Bonjour,\n\nCompte rendu[ « {{reunion}} »] relu par Hugo Lambert (hugo.lambert@exemple.fr).';
    await a.call('mailsend.setProjectPhrase', { projectId: alpha.id, body, rev: 0 });
    await a.call('mailsend.setWorkspacePhrase', { body: 'Questions : Hugo Lambert, hugo.lambert@exemple.fr.', rev: 0 });
    const out = async (anonymize: boolean) => {
      const dest = join(env.root, `export-${anonymize ? 'anonyme' : 'clair'}.json`);
      await a.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const raw = readFileSync(dest, 'utf8');
      const doc = JSON.parse(raw) as { tables: { name: string; rows: Record<string, unknown>[] }[] };
      return { raw, rows: doc.tables.find((t) => t.name === 'mailsend_phrases')!.rows };
    };
    const clear = await out(false);
    expect(clear.rows.map((r) => r.body)).toEqual(expect.arrayContaining([body]));
    const anon = await out(true);
    const bodies = anon.rows.map((r) => String(r.body));
    expect(bodies).toHaveLength(2);
    for (const b of bodies) {
      expect(b).not.toContain('Hugo Lambert');
      expect(b).not.toContain('hugo.lambert@exemple.fr');
      expect(b).toMatch(/Personne \d+/);
    }
    expect(bodies.find((b) => b.startsWith('Bonjour'))).toMatch(/^Bonjour,\n\nCompte rendu\[ « \{\{reunion\}\} »\] relu par Personne \d+ \(.+\)\.$/);
    // Rien du nom ni de l'adresse ailleurs dans le fichier anonymisé (événements et leurs changements compris).
    expect(anon.raw).not.toContain('Hugo Lambert');
    expect(anon.raw).not.toContain('hugo.lambert@exemple.fr');
  });

  it('fichier du projet (F1A) : la ligne du projet est reprise, celle de l’espace jamais', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    await a.call('mailsend.setWorkspacePhrase', { body: ESPACE, rev: 0 });
    await a.call('mailsend.setProjectPhrase', { projectId: alpha.id, body: PROJET, rev: 0 });
    await a.call('mailsend.setProjectPhrase', { projectId: beta.id, body: 'Beta {{reunion}}', rev: 0 });
    const collected = collectProject(a.requireSession().db, BACKEND_MODULES, alpha.id);
    const table = collected.tables.find((t) => t.name === 'mailsend_phrases')!;
    const at = (c: string) => table.columns.indexOf(c);
    expect(table.rows.map((r) => [r[at('project_id')], r[at('body')]])).toEqual([[alpha.id, PROJET]]);
  });
});
