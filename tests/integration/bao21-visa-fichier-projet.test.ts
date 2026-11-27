/**
 * BAO-21, étape 3, sonde R2-3 : le circuit de visa et le fichier du projet (deux espaces individuels réels, montage de `f1a-*`).
 *
 * **Constat : l'hypothèse de la fiche est infirmée.** Le fichier du projet reprend toute table de portée projet déclarée par un
 * module (`projectfile/select.ts` : aucune liste codée en dur) : les deux tables du circuit et leurs événements **sont dans le
 * fichier fabriqué**. Mais la vérification du receveur (`projectfile/verify.ts`, `ID_NOT_A_ROW`) lit toute colonne `…_id` comme
 * la référence d'une ligne du fichier : les colonnes d'acteur du circuit (`created_by_actor_id`, `ended_by_actor_id`,
 * `given_by_actor_id`, `reviewer_account_id`, noms arrêtés par la coordination) le font juger « non sûr ». **Aujourd'hui, un
 * projet qui porte un circuit de visa ne peut donc plus être reçu par son fichier** : demande D6 de la fiche, à traiter avant
 * l'intégration (`projectfile/**` n'est pas dans la zone de BAO-21). Cet essai fige le constat ; il deviendra rouge quand D6 sera
 * faite, et se remplace alors par `receiverChecks` (`tests/fixtures/bao21/visa-fichier-projet.ts`), déjà exécuté vert sous le
 * changement provisoire.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { failure, sender, visaRows } from '../fixtures/bao21/visa-fichier-projet';
import { poste, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('circuit de visa et fichier du projet (sonde R2-3)', () => {
  it('constat : le fichier fabriqué porte le circuit ; le receveur le refuse (« non sûr ») tant que la demande D6 n’est pas faite ; rien n’est écrit chez lui', async () => {
    env = testEnv();
    const a = (await poste(env, 'Paul')).app;
    const b = (await poste(env, 'Marie')).app;
    const s = await sender(env, a, b);
    // Les tables du circuit voyagent : la sélection du fichier les reprend avec leurs lignes.
    const carried = collectProject(a.requireSession().db, a.modules, s.project.id).tables;
    expect(carried.find((t) => t.name === 'doc_review_circuits')?.rows).toHaveLength(1);
    expect(carried.find((t) => t.name === 'doc_review_reviewers')?.rows).toHaveLength(2);
    // Le receveur refuse le fichier entier, sans rien écrire.
    expect(await failure(b.call('projectfile.inspect', { filePath: s.file }))).toMatchObject({ code: 'VALIDATION', details: { reason: 'hostile' } });
    expect(visaRows(b)).toEqual({ circuits: [], reviewers: [], events: [] });
    expect((await b.call('projects.list', {})).some((p) => p.id === s.project.id)).toBe(false);
    // Chez l'émetteur, rien n'a changé.
    expect(visaRows(a).circuits).toHaveLength(1);
    expect((await a.call('items.get', { id: s.doc.item.id })).state).toBe(s.stateBefore);
  }, 180_000);

  it.todo('après la demande D6 : le circuit reçu est identique, aucun visa ne s’y pose à la place d’un autre (`receiverChecks`)');
});
