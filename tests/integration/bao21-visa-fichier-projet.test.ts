/**
 * BAO-21, étape 3, sonde R2-3, puis demande D6 faite par la coordination (D-274, réponse 9 du propriétaire : « Oui, les visas partent ») :
 * le fichier du projet emporte le circuit de visa et ses événements ; chez le receveur, les lignes et l'historique sont identiques et
 * aucun visa ne s'y pose, ne s'y inscrit ni ne s'y change à la place d'un autre (`receiverChecks`, `tests/fixtures/bao21/visa-fichier-projet.ts`).
 * Les quatre colonnes d'acteur du circuit sont exemptées de la règle « toute colonne `…_id` désigne une ligne du fichier »
 * (`projectfile/verify.ts`, `ID_NOT_A_ROW`), comme `actor_id` et `account_id`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { receiverChecks, sender, visaRows } from '../fixtures/bao21/visa-fichier-projet';
import { poste, signerOf, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('circuit de visa et fichier du projet (demande D6)', () => {
  it('le fichier porte le circuit ; le receveur le reçoit à l\u2019identique et ne peut poser, inscrire ni changer aucun visa reçu', async () => {
    env = testEnv();
    const a = (await poste(env, 'Paul')).app;
    const b = (await poste(env, 'Marie')).app;
    const s = await sender(env, a, b);
    const carried = collectProject(a.requireSession().db, a.modules, s.project.id).tables;
    expect(carried.find((t) => t.name === 'doc_review_circuits')?.rows).toHaveLength(1);
    expect(carried.find((t) => t.name === 'doc_review_reviewers')?.rows).toHaveLength(2);
    expect(visaRows(b)).toEqual({ circuits: [], reviewers: [], events: [] });
    const sha = (await b.call('projectfile.inspect', { filePath: s.file })).bodySha256;
    await b.call('projectfile.apply', { filePath: s.file, expected: { bodySha256: sha, signerFingerprint: await signerOf(b, s.file) } });
    await receiverChecks(a, b, s);
  }, 180_000);
});
