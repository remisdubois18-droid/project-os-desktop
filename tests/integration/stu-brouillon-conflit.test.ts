/**
 * stu-T5a — Brouillon jamais écrasé en silence (REV-ST-3 e, partie sur un poste) : `methods.updateDraft` avec `baseChecksum`
 * refuse (CONFLICT, seule l'empreinte actuelle dans `details.currentChecksum`, le contenu se relisant par `methods.get`)
 * si le brouillon a changé depuis sa lecture ; « garder la mienne » (nouvel envoi avec l'empreinte actuelle), « prendre
 * l'autre » (rien n'est écrit), « copier la mienne » (nouvelle version du brouillon) ; sans `baseChecksum`, comportement
 * inchangé. (Le cas entre deux PC par un point a été retiré avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('stu-T5a : brouillon jamais écrasé en silence sur un poste', () => {
  it('écriture concurrente refusée avec la version actuelle ; garder, prendre, copier', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Structure' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.structure', name: 'Structure' });
    const base = draft.checksum;

    // Fenêtre 1 enregistre (base à jour) ; fenêtre 2, ouverte avant, envoie l'ancienne base.
    const w1 = await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, description: 'Fenêtre 1' }, baseChecksum: base });
    expect(w1.definition.description).toBe('Fenêtre 1');
    const mine = { ...draft.definition, description: 'Fenêtre 2' };
    const refused = await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: mine, baseChecksum: base }).then(
      () => null,
      (e: { code: string; details?: Record<string, unknown> }) => e,
    );
    expect(refused?.code).toBe('CONFLICT');
    // Empreinte seule : aucun contenu du brouillon dans le refus (relecture F5).
    expect(refused?.details).toEqual({ currentChecksum: w1.checksum });
    // Rien n'a été écrasé.
    expect((await app.call('methods.get', { key: draft.key, version: draft.version })).definition.description).toBe('Fenêtre 1');

    // Même contenu que l'actuel : pas de conflit (rien à écrire).
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: w1.definition, baseChecksum: base });

    // Copier la mienne : nouvelle version du brouillon avec mon contenu ; l'original garde l'autre version.
    const copy = await app.call('methods.createDraft', { from: { key: draft.key, version: draft.version } });
    expect(copy.key).toBe(draft.key);
    expect(copy.version).not.toBe(draft.version);
    const copied = await app.call('methods.updateDraft', { key: copy.key, version: copy.version, definition: mine, baseChecksum: copy.checksum });
    expect(copied.definition.description).toBe('Fenêtre 2');
    expect(copied.definition.version).toBe(copy.version);
    expect((await app.call('methods.get', { key: draft.key, version: draft.version })).definition.description).toBe('Fenêtre 1');

    // Garder la mienne : nouvel envoi avec l'empreinte actuelle, en connaissance de cause.
    const kept = await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: mine, baseChecksum: refused!.details!.currentChecksum as string });
    expect(kept.definition.description).toBe('Fenêtre 2');

    // Sans empreinte (appel existant) : inchangé, la dernière écriture s'applique.
    const legacy = await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, description: 'Sans base' } });
    expect(legacy.definition.description).toBe('Sans base');
  });

  it('empreinte mal formée refusée par le contrat', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Structure' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.structure', name: 'Structure' });
    await expect(app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: draft.definition, baseChecksum: 'abc' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

});
