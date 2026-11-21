/**
 * BAO-9, relance D-264/D-265, étape R-2 (UC-25, UC-32) — réglages de la phrase d'envoi du compte rendu, sur une application
 * réelle en mode équipe (rôles prédéfinis, `src/core/access/presets.ts`) :
 * - lecture de la phrase effective comme la lecture des communications (`r`, groupe `communications`) ;
 * - phrase du projet réglée par un **Responsable de projet** (`w`, comme `communications.update`) ; **Contributeur** et
 *   **Observateur** refusés (B4) ; phrase de l'espace : administration seulement (`a`, comme `workspace.rename`) ;
 * - un refus ne révèle ni l'existence ni le contenu d'une phrase réglée (même refus, phrase réglée ou non ; rien du texte
 *   dans l'erreur ni au Journal) ;
 * - un compte limité à un autre projet ne lit rien ;
 * - liste fermée des variables, borne de 1 000 caractères (B5) ; règle de révision ; événement `updated` dont les
 *   changements portent la clé `body` (rejeu `update('body')`).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const SECRET = 'Phrase confidentielle de l’équipe Alpha : {{reunion}}.';
const ESPACE = 'Bonjour à tous,\n\nLe compte rendu[ « {{reunion}} »] est joint.';

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const member = async (name: string, preset: string, projectId: string) => {
    await app.call('access.selectAccount', { accountId: camille.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, fromPreset: preset });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId } });
    return acc;
  };
  const rp = await member('Rémi', 'responsable-projet', alpha.id);
  const contrib = await member('Chloé', 'contributeur', alpha.id);
  const obs = await member('Odile', 'observateur', alpha.id);
  const ailleurs = await member('Lou', 'responsable-projet', beta.id);
  const as = async (acc: { id: string }) => app.call('access.selectAccount', { accountId: acc.id });
  const denials = () => app.requireSession().db.all<{ data: string }>(`SELECT data FROM events WHERE action = 'access.denied'`);
  await as(camille);
  return { app, alpha, beta, camille, rp, contrib, obs, ailleurs, as, denials };
}

async function refused(p: Promise<unknown>): Promise<{ code: string; message: string; details?: unknown }> {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string; details?: unknown };
  }
  throw new Error('Refus attendu');
}

describe('BAO-9 R-2 — droits des réglages de la phrase d’envoi', () => {
  it('sans réglage : rien n’est réglé, révision 0 ; l’administration règle l’espace, le Responsable règle le projet', async () => {
    const w = await setup();
    expect(await w.app.call('mailsend.phrase', { projectId: w.alpha.id })).toEqual({
      project: { body: null, rev: 0, updatedAt: null, updatedBy: null },
      workspace: { body: null, rev: 0, updatedAt: null, updatedBy: null },
    });
    const ws = await w.app.call('mailsend.setWorkspacePhrase', { body: ESPACE, rev: 0 });
    // Une écriture ne renvoie que ce qu'elle a écrit (m1).
    expect(ws).toEqual({ body: ESPACE, rev: 1 });
    expect((await w.app.call('mailsend.phrase', {})).workspace).toMatchObject({ body: ESPACE, rev: 1, updatedBy: 'Camille' });

    await w.as(w.rp);
    const set = await w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: SECRET, rev: 0 });
    expect(set).toEqual({ body: SECRET, rev: 1 });
    expect(await w.app.call('mailsend.phrase', { projectId: w.alpha.id })).toMatchObject({ project: { body: SECRET, rev: 1, updatedBy: 'Rémi' }, workspace: { body: ESPACE, rev: 1 } });
    // Le Responsable de projet ne règle pas la phrase de l'espace.
    expect(await refused(w.app.call('mailsend.setWorkspacePhrase', { body: 'Autre', rev: 1 }))).toMatchObject({ code: 'FORBIDDEN' });
    await w.as(w.camille);
    expect((await w.app.call('mailsend.phrase', {})).workspace.body).toBe(ESPACE);
    // Revenir à la phrase de l'espace : la phrase du projet n'est plus réglée, sa révision continue.
    await w.as(w.rp);
    const back = await w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: null, rev: 1 });
    expect(back).toEqual({ body: null, rev: 2 });
    expect((await w.app.call('mailsend.phrase', { projectId: w.alpha.id })).project).toMatchObject({ body: null, rev: 2, updatedBy: 'Rémi' });
  });

  it('Responsable de projet attribué sur tout l’espace : règle la phrase d’un projet, jamais celle de l’espace (administration)', async () => {
    const w = await setup();
    const acc = await w.app.call('access.createAccount', { name: 'Régis' });
    const role = await w.app.call('access.createRole', { name: 'Responsable partout', fromPreset: 'responsable-projet' });
    await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
    await w.app.call('mailsend.setWorkspacePhrase', { body: ESPACE, rev: 0 });
    await w.as(acc);
    expect((await w.app.call('mailsend.phrase', {})).workspace.body).toBe(ESPACE);
    expect((await w.app.call('mailsend.setProjectPhrase', { projectId: w.beta.id, body: 'Beta : {{reunion}}', rev: 0 })).rev).toBe(1);
    const e = await refused(w.app.call('mailsend.setWorkspacePhrase', { body: 'Autre', rev: 1 }));
    expect(e.code).toBe('FORBIDDEN');
    expect(JSON.stringify(e)).not.toContain('Bonjour à tous');
    await w.as(w.camille);
    expect((await w.app.call('mailsend.phrase', {})).workspace).toMatchObject({ body: ESPACE, rev: 1 });
  });

  it('Contributeur et Observateur : lisent la phrase effective, refusés au réglage du projet, sans trace de son contenu (B4)', async () => {
    const w = await setup();
    // Refus identiques que la phrase soit réglée ou non : le refus ne révèle pas son existence.
    const before: Record<string, string> = {};
    for (const acc of [w.contrib, w.obs]) {
      await w.as(acc);
      const e = await refused(w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: 'Essai', rev: 0 }));
      expect(e.code).toBe('FORBIDDEN');
      before[acc.id] = e.message;
    }
    await w.as(w.camille);
    await w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: SECRET, rev: 0 });
    const denialsBefore = w.denials().length;
    for (const acc of [w.contrib, w.obs]) {
      await w.as(acc);
      expect((await w.app.call('mailsend.phrase', { projectId: w.alpha.id })).project?.body).toBe(SECRET);
      for (const rev of [0, 1]) {
        const e = await refused(w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: 'Essai', rev }));
        expect(e.code).toBe('FORBIDDEN');
        expect(e.message).toBe(before[acc.id]);
        expect(JSON.stringify(e)).not.toContain('confidentielle');
      }
      expect(await refused(w.app.call('mailsend.setWorkspacePhrase', { body: 'Essai', rev: 0 }))).toMatchObject({ code: 'FORBIDDEN' });
    }
    const added = w.denials().slice(denialsBefore);
    expect(added.length).toBeGreaterThan(0);
    for (const d of added) {
      expect(d.data).not.toContain('confidentielle');
      expect(d.data).not.toContain('Essai');
    }
    await w.as(w.camille);
    expect((await w.app.call('mailsend.phrase', { projectId: w.alpha.id })).project).toMatchObject({ body: SECRET, rev: 1 });
  });

  it('compte limité à un autre projet : ne lit rien (ni la phrase du projet, ni celle de l’espace) et ne règle rien', async () => {
    const w = await setup();
    await w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: SECRET, rev: 0 });
    await w.app.call('mailsend.setWorkspacePhrase', { body: ESPACE, rev: 0 });
    await w.as(w.ailleurs);
    for (const call of [
      w.app.call('mailsend.phrase', { projectId: w.alpha.id }),
      w.app.call('mailsend.phrase', {}),
      w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: 'Essai', rev: 1 }),
    ]) {
      const e = await refused(call);
      expect(e.code).toBe('FORBIDDEN');
      expect(JSON.stringify(e)).not.toContain('confidentielle');
      expect(JSON.stringify(e)).not.toContain('Bonjour à tous');
    }
    // Son propre projet : il lit la phrase de l'espace (défaut de tout projet) et règle la sienne.
    expect((await w.app.call('mailsend.phrase', { projectId: w.beta.id })).workspace.body).toBe(ESPACE);
    expect((await w.app.call('mailsend.setProjectPhrase', { projectId: w.beta.id, body: 'Beta : {{reunion}}', rev: 0 })).body).toBe('Beta : {{reunion}}');
    await w.as(w.camille);
    expect((await w.app.call('mailsend.phrase', { projectId: w.alpha.id })).project?.body).toBe(SECRET);
  });

  it('liste fermée et borne (B5) : refus avec une phrase, rien n’est écrit', async () => {
    const w = await setup();
    for (const [body, msg] of [
      ['Retards : {{retards}}', 'Variable non permise dans la phrase d’envoi : {{retards}}. Variables permises : projet, réunion, version du compte rendu, date.'],
      ['{{inconnue}}', 'Variable non permise dans la phrase d’envoi : {{inconnue}}. Variables permises : projet, réunion, version du compte rendu, date.'],
      ['x'.repeat(1001), 'La phrase d’envoi dépasse 1 000 caractères (1001 saisis).'],
    ] as const) {
      expect(await refused(w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body, rev: 0 }))).toMatchObject({ code: 'VALIDATION', message: msg });
      expect(await refused(w.app.call('mailsend.setWorkspacePhrase', { body, rev: 0 }))).toMatchObject({ code: 'VALIDATION', message: msg });
    }
    const ok = '{{projet}} {{reunion}} {{version_compte_rendu}} {{date}} ' + 'x'.repeat(940);
    expect(ok.length).toBeLessThanOrEqual(1000);
    expect((await w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: ok, rev: 0 })).rev).toBe(1);
    const rows = w.app.requireSession().db.all<{ project_id: string | null }>('SELECT project_id FROM mailsend_phrases');
    expect(rows).toEqual([{ project_id: w.alpha.id }]);
  });

  it('règle de révision ; écriture égale sans effet ; événement `updated` avec la clé `body` (rejeu)', async () => {
    const w = await setup();
    await w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: SECRET, rev: 0 });
    expect(await refused(w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: 'Autre', rev: 0 }))).toMatchObject({ code: 'CONFLICT' });
    expect(await refused(w.app.call('mailsend.setWorkspacePhrase', { body: 'Autre', rev: 3 }))).toMatchObject({ code: 'CONFLICT' });
    const events = () =>
      w.app.requireSession().db.all<{ project_id: string | null; entity_kind: string; entity_id: string; action: string; changes: string | null }>(
        `SELECT project_id, entity_kind, entity_id, action, changes FROM events WHERE entity_kind = 'mailsend_phrase' ORDER BY seq`,
      );
    const n = events().length;
    expect((await w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: SECRET, rev: 1 })).rev).toBe(1);
    expect(events()).toHaveLength(n);
    await w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: 'Nouvelle : {{projet}}', rev: 1 });
    const last = events().at(-1)!;
    expect(last).toMatchObject({ project_id: w.alpha.id, entity_kind: 'mailsend_phrase', entity_id: w.alpha.id, action: 'updated' });
    expect(JSON.parse(last.changes!)).toEqual([{ field: 'body', before: SECRET, after: 'Nouvelle : {{projet}}' }]);
    await w.app.call('mailsend.setWorkspacePhrase', { body: ESPACE, rev: 0 });
    expect(events().at(-1)).toMatchObject({ project_id: null, action: 'updated' });
  });

  it('projet clos : le réglage du projet suit la règle d’écriture du projet (rien n’est écrit)', async () => {
    const w = await setup();
    await w.app.call('projects.close', { id: w.alpha.id, rev: w.alpha.rev, kind: 'approved', comment: 'Fin de l’essai' });
    expect(await refused(w.app.call('mailsend.setProjectPhrase', { projectId: w.alpha.id, body: SECRET, rev: 0 }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(w.app.requireSession().db.all('SELECT * FROM mailsend_phrases')).toEqual([]);
  });
});
