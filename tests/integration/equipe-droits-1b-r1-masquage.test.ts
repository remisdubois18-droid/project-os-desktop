/**
 * EQUIPE-DROITS, étape 1b, relance 1, décision (g) de la coordination (D-274 ; D-256 du propriétaire, « on anonymise au maximum » ;
 * UC-08, UC-41) : la **liste de masquage avant un assistant** reste établie sur **tous** les éléments du projet, comme avant 1b — lue
 * directement par le service, hors du filtre des droits, et jamais rendue au compte. Depuis 1b, `items.list` ne rend que les éléments
 * lus : un nom écrit seulement dans un élément que le compte ne lit pas n'était plus masqué dans le texte qu'il envoie à un service tiers.
 * Prénoms : Wil (liste tout, ne lit que les actions). « Durand » n'est nommé que dans une décision ; « Martin » est dans la liste des
 * personnes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { knownData, maskForSend } from '../../src/backend/modules/providers/anonymize';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
const callOf = (app: BackendApp) => (m: string, p: unknown): Promise<unknown> => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  // Méthode simple, plus un champ « personne » sur la décision (le nom à masquer n'est écrit que là).
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.masquage', name: 'Masquage' });
  const def: MethodDefinition = structuredClone(draft.definition);
  def.objectTypes.find((t) => t.key === 'decision')!.fields.push({ key: 'porteur', label: 'Porteur', type: 'person' } as never);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const project = await app.call('projects.create', { name: 'Travaux', methodKey: draft.key });
  await app.call('people.add', { name: 'Martin' });
  await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { responsable: 'Carla' } });
  const dec = await app.call('items.create', { projectId: project.id, typeKey: 'decision', title: 'DEC-SECRETE', fields: { porteur: 'Durand' } as never });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { app, project, dec, owner, member };
}

/** Refus inscrits qui portent sur une lecture d'éléments (les autres lectures facultatives de la liste, `access.accounts`, sont inchangées). */
const denials = (app: BackendApp) =>
  app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'access.denied'").filter((e) => /items\.(list|get)/.test(e.data)).length;

describe('relance 1 de 1b, (g) : la liste de masquage avant un assistant porte sur tout le projet', () => {
  it('Wil écrit « voir avec Durand » : Durand, nommé seulement dans une décision qu’il ne lit pas, est masqué ; Martin, de la liste des personnes, aussi', async () => {
    const w = await world();
    await w.member('Wil', [cap('projects.get'), cap('people.list'), cap('items.list'), cap('items.get', { kind: 'type', typeKey: 'action' })]);
    // Témoins : Wil ne reçoit pas la décision, ni par la liste ni par la lecture.
    expect((await w.app.call('items.list', { projectId: w.project.id })).map((i) => i.title)).toEqual(['Relancer le fournisseur']);
    await expect(w.app.call('items.get', { id: w.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const before = denials(w.app);
    const known = await knownData(w.app.requireSession(), callOf(w.app), w.project.id);
    const sent = maskForSend('Pour la dalle, voir avec Durand puis Martin et Carla.', known);
    expect(sent.text).not.toContain('Durand');
    expect(sent.text).not.toContain('Martin');
    expect(sent.text).not.toContain('Carla');
    // La réponse se retraduit sur le poste : le texte d'origine revient.
    expect(sent.restoreText(sent.text)).toBe('Pour la dalle, voir avec Durand puis Martin et Carla.');
    // Lecture directe du service : aucun refus de lecture d'élément inscrit pour établir la liste.
    expect(denials(w.app)).toBe(before);
  });

  it('garde : le compte qui lit tout et le poste seul masquent les mêmes noms', async () => {
    const w = await world();
    const text = 'Voir avec Durand puis Martin.';
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const owner = maskForSend(text, await knownData(w.app.requireSession(), callOf(w.app), w.project.id));
    expect(owner.text).not.toMatch(/Durand|Martin/);
    await w.member('Léa', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
    const lea = maskForSend(text, await knownData(w.app.requireSession(), callOf(w.app), w.project.id));
    expect(lea.text).toBe(owner.text);
  });
});
