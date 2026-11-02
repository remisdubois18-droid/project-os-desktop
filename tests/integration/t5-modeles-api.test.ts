/**
 * T5b, étape 6 (UC-16, UC-37, UC-42) : `board.saveTemplate`, `board.getTemplates`, `board.archiveTemplate` et `board.restoreTemplate` sur
 * l'API réelle et une base temporaire. Un modèle de carte est un repère du projet : aucune carte, aucune étape, aucun nombre ne change
 * (D-66). Les opérations forgées et le second poste sont dans `t5-modeles-forge` et `t5-modeles-deux-postes`, le fichier du projet dans
 * `t5-modeles-fichier`. Essai écrit dans la même passe que le code (écart à « essais d'abord », dit au journal de la fiche).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { copyRecipe } from '../../src/core/domain/card-copy';
import { TEMPLATE_ARCHIVED_SUMMARY, TEMPLATE_RESTORED_SUMMARY, TEMPLATE_SAVED_SUMMARY, TEMPLATES_MAX } from '../../src/core/domain/board-templates';
import { PosError } from '../../src/core/contracts/errors';
import { seedTableauLibre } from './f1a-montage';
import { call as rawCall, relayKit, type RelayKit } from './f3-montage';
import { eventsOf, montage, rejected, templateTables, WS, type Montage } from './t5-modeles-montage';

let m: Montage | null = null;
let kit: RelayKit | null = null;
afterEach(() => {
  m?.env.cleanup();
  kit?.env.cleanup();
  kit = null;
});

const draftOf = (over: Record<string, unknown> = {}) => ({ typeKey: 'action', title: 'Modèle de réunion', fields: {}, labelNames: [], entries: [], ...over });

describe('enregistrer, lire, archiver, restaurer', () => {
  it('depuis la recette d’une carte : titre, champs, noms d’étiquettes et cases dans l’ordre ; aucune carte créée, aucune carte modifiée', async () => {
    m = await montage();
    const { app, libre } = m;
    const detail = await app.call('projects.get', { id: libre.id });
    const type = (detail.method.definition as MethodDefinition).objectTypes.find((t) => t.key === 'action')!;
    const card = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Carte source', fields: { description: 'Une description' } }))!;
    for (const name of ['Urgent', 'Client']) {
      const l = (await app.call('label.create', { projectId: libre.id, name, color: 'rouge' })).labels.find((x) => x.name === name)!;
      await app.call('label.attach', { itemId: card.id, labelId: l.id });
    }
    for (const text of ['Première', 'Seconde', 'Troisième']) await app.call('checklist.add', { itemId: card.id, text });
    const recipe = copyRecipe(card, type, ['Urgent', 'Client'], ['Première', 'Seconde', 'Troisième']);
    const itemsBefore = JSON.stringify(await app.call('items.list', { projectId: libre.id }));
    const saved = await app.call('board.saveTemplate', { projectId: libre.id, typeKey: recipe.typeKey, title: recipe.title, fields: recipe.fields as never, labelNames: recipe.labelNames, entries: recipe.entries });
    expect(Object.keys(saved)).toEqual(['id']);
    const state = await app.call('board.getTemplates', { projectId: libre.id });
    expect(state.templates).toHaveLength(1);
    expect(state.templates[0]).toMatchObject({ id: saved.id, typeKey: 'action', title: 'Carte source', usable: true, fields: { description: 'Une description' }, entries: ['Première', 'Seconde', 'Troisième'], archivedAt: null });
    expect([...state.templates[0]!.labelNames].sort()).toEqual(['Client', 'Urgent']);
    expect(JSON.stringify(await app.call('items.list', { projectId: libre.id }))).toBe(itemsBefore);
  });

  it('archiver puis restaurer : idempotents, jamais supprimés, une ligne de Journal sans nom, sans titre, sans nombre', async () => {
    m = await montage();
    const { app, libre } = m;
    const { id } = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Titre-secret-du-modèle', labelNames: ['Nom-secret'], entries: ['Case-secrète'] }) });
    expect(await app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' })).toEqual({ changed: true });
    expect(await app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' })).toEqual({ changed: false });
    expect((await app.call('board.getTemplates', { projectId: libre.id })).templates[0]!.archivedAt).not.toBeNull();
    expect(await app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' })).toEqual({ changed: true });
    expect(await app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' })).toEqual({ changed: false });
    const t = (await app.call('board.getTemplates', { projectId: libre.id })).templates[0]!;
    expect(t).toMatchObject({ archivedAt: null, archivedBy: null, title: 'Titre-secret-du-modèle' });
    // Une ligne par geste réel (les appels idempotents n'écrivent rien).
    const summaries = (a: string) => eventsOf(app, a).map((e) => (JSON.parse(e.data) as { summary: string }).summary);
    expect(summaries('board.templateSaved')).toEqual([TEMPLATE_SAVED_SUMMARY]);
    expect(summaries('board.templateArchived')).toEqual([TEMPLATE_ARCHIVED_SUMMARY]);
    expect(summaries('board.templateRestored')).toEqual([TEMPLATE_RESTORED_SUMMARY]);
    const raw = JSON.stringify(app.requireSession().db.all(`SELECT data FROM events WHERE action LIKE 'board.template%'`));
    for (const secret of ['Titre-secret', 'Nom-secret', 'Case-secrète', '1 modèle']) expect(raw).not.toContain(secret);
    expect(Object.keys(JSON.parse(eventsOf(app, 'board.templateSaved')[0]!.data))).toEqual(['summary']);
    expect(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_card_templates')!.n).toBe(1);
  });

  it('un modèle archivé reste lisible (avec sa date) et n’est pas compté dans les 50 modèles actifs', async () => {
    m = await montage();
    const { app, libre } = m;
    const first = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Premier' }) });
    await app.call('board.archiveTemplate', { projectId: libre.id, id: first.id, typeKey: 'action' });
    for (let i = 0; i < TEMPLATES_MAX; i++) await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: `M ${i}` }) });
    expect((await app.call('board.getTemplates', { projectId: libre.id })).templates).toHaveLength(TEMPLATES_MAX + 1);
  });
});

describe('bornes et validation', () => {
  it('51e modèle actif, 201 cases, 11 étiquettes, titre de 501 signes, étiquette en double : refusés, rien d’écrit', async () => {
    m = await montage();
    const { app, libre } = m;
    for (let i = 0; i < TEMPLATES_MAX; i++) await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: `M ${i}` }) });
    const frozen = templateTables(app);
    expect((await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf() }), 'VALIDATION')).message).toMatch(/50 modèles/);
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ entries: Array.from({ length: 201 }, (_, i) => `c${i}`) }) }), 'VALIDATION');
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ labelNames: Array.from({ length: 11 }, (_, i) => `e${i}`) }) }), 'VALIDATION');
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'x'.repeat(501) }) }), 'VALIDATION');
    expect(templateTables(app)).toBe(frozen);
  });

  it('bornes exactes tenues : 200 cases de 500 signes, 10 étiquettes, titre de 500 signes', async () => {
    m = await montage();
    const { app, libre } = m;
    const entries = Array.from({ length: 200 }, (_, i) => `${i}`.padEnd(500, 'x'));
    await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 't'.repeat(500), entries, labelNames: Array.from({ length: 10 }, (_, i) => `e${i}`) }) });
    const t = (await app.call('board.getTemplates', { projectId: libre.id })).templates[0]!;
    expect(t.usable).toBe(true);
    expect(t.entries).toHaveLength(200);
  });

  it('texte hostile : contrôle, bidirectionnel, largeur nulle, blancs aux bouts, étiquette en double, nom réservé : refusés en entier', async () => {
    m = await montage();
    const { app, libre } = m;
    const frozen = templateTables(app);
    const bad: Record<string, unknown>[] = [
      { title: 'a\nb' },
      { title: 'a\u0000b' },
      { title: '‮abc' },
      { title: 'a​b' },
      { title: ' a' },
      { title: 'a\tb' },
      { entries: ['ok', 'b\u0007'] },
      { entries: [' début'] },
      { labelNames: ['a', 'a'] },
      { labelNames: ['ligne\nde nom'] },
      { fields: { constructor: 'x' } },
    ];
    for (const over of bad) {
      const params = { projectId: libre.id, ...draftOf(), ...over };

      await rejected(app.call('board.saveTemplate', params as never), 'VALIDATION');
    }
    expect(templateTables(app)).toBe(frozen);
  });

  it('une clé « __proto__ » dans les champs ne s’enregistre pas et ne pollue rien', async () => {
    m = await montage();
    const { app, libre } = m;
    const params = JSON.parse(`{"projectId":"${libre.id}","typeKey":"action","title":"Hostile","fields":{"__proto__":{"polluted":true}},"labelNames":[],"entries":[]}`);
    await app.call('board.saveTemplate', params).catch(() => undefined);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const stored = app.requireSession().db.all<{ fields: string }>('SELECT fields FROM board_card_templates').map((r) => r.fields);
    for (const f of stored) expect(f).not.toContain('polluted');
  });

  it('type absent de la méthode : refusé ; champs invalides refusés comme items.create les refuse, sans créer de carte', async () => {
    m = await montage();
    const { app, libre } = m;
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ typeKey: 'inexistant' }) }), 'NOT_FOUND');
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ fields: { echeance: 'pas une date' } }) }), 'VALIDATION');
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ fields: { inconnu: 'x' } }) }), 'VALIDATION');
    expect(await app.call('items.list', { projectId: libre.id })).toEqual([]);
    expect(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_card_templates')!.n).toBe(0);
  });

  it('projet clos, archivé ou supprimé : enregistrer, archiver et restaurer sont refusés, rien d’écrit', async () => {
    for (const how of ['close', 'archive', 'delete'] as const) {
      m = await montage();
      const { app, libre } = m;
      const { id } = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf() });
      const frozen = templateTables(app);
      const rev = async () => (await app.call('projects.get', { id: libre.id })).project.rev;
      await app.call('projects.close', { id: libre.id, rev: await rev(), kind: 'approved', comment: 'Projet terminé, bilan fait.' });
      if (how === 'archive') await app.call('projects.archive', { id: libre.id, rev: await rev() });
      else if (how === 'delete') await app.call('projects.delete', { id: libre.id, rev: await rev() });
      for (const run of [
        () => app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Autre' }) }),
        () => app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' }),
        () => app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' }),
      ]) await expect(run(), how).rejects.toBeDefined();
      expect(templateTables(app), how).toBe(frozen);
      m.env.cleanup();
    }
    m = null;
  });
});

describe('droits (UC-37) : table de la fiche, cellule par cellule', () => {
  async function team() {
    const x = await montage();
    const { app, libre } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [{ kind: 'project' as const, projectId: libre.id }];
      for (const scope of scopes) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    return { ...x, as: (key: string) => app.call('access.selectAccount', { accountId: accounts[key]! }), scoped, owner: status.currentAccount! };
  }

  it('enregistrer, archiver, restaurer : administrateur, Responsable, Contributeur oui ; Valideur et Observateur non ; lire : tous les comptes à lecture entière', async () => {
    m = await team();
    const { app, libre, as } = m as Awaited<ReturnType<typeof team>>;
    for (const role of ['administrateur', 'responsable-projet', 'contributeur']) {
      await as(role);
      const { id } = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: `Par ${role}` }) });
      await app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' });
      await app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' });
      expect((await app.call('board.getTemplates', { projectId: libre.id })).templates.length).toBeGreaterThan(0);
    }
    await as('administrateur');
    const { id } = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Pour les refus' }) });
    const frozen = templateTables(app);
    for (const role of ['valideur', 'observateur']) {
      await as(role);
      await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Refusé' }) }), 'FORBIDDEN');
      await rejected(app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' }), 'FORBIDDEN');
      await rejected(app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' }), 'FORBIDDEN');
    }
    await as('observateur');
    expect((await app.call('board.getTemplates', { projectId: libre.id })).templates.length).toBeGreaterThan(0);
    await as('administrateur');
    expect(templateTables(app)).toBe(frozen);
  });

  it('écriture limitée à un type : le modèle d’un autre type ne s’archive ni ne se restaure ; celui de son type, oui', async () => {
    m = await team();
    const { app, libre, scoped, owner } = m as Awaited<ReturnType<typeof team>>;
    const note = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ typeKey: 'note', title: 'Une note' }) });
    const action = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Une action' }) });
    const onlyAction = await scoped('Écrit les actions', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'action' } }]);
    await app.call('access.selectAccount', { accountId: onlyAction });
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ typeKey: 'note', title: 'Refusée' }) }), 'FORBIDDEN');
    await rejected(app.call('board.archiveTemplate', { projectId: libre.id, id: note.id, typeKey: 'note' }), 'FORBIDDEN');
    expect(await app.call('board.archiveTemplate', { projectId: libre.id, id: action.id, typeKey: 'action' })).toEqual({ changed: true });
    expect(await app.call('board.restoreTemplate', { projectId: libre.id, id: action.id, typeKey: 'action' })).toEqual({ changed: true });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('board.getTemplates', { projectId: libre.id })).templates.find((t) => t.id === note.id)!.archivedAt).toBeNull();
  });

  it('lecture partielle : le droit se lit sans appel refusé, l’appel est refusé sans rien révéler, le Journal du compte ne cite aucun modèle', async () => {
    m = await team();
    const { app, libre, scoped, owner } = m as Awaited<ReturnType<typeof team>>;
    await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'TITRE-SECRET-DU-MODÈLE', labelNames: ['NOM-SECRET'], entries: ['CASE-SECRÈTE'] }) });
    const partial = await scoped('Partiel', [
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'project', projectId: libre.id } },
      { grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'project', projectId: libre.id } },
    ]);
    await app.call('access.selectAccount', { accountId: partial });
    const caps = (await app.call('access.myPermissions', { projectId: libre.id })).capabilities;
    expect(['granted', 'always']).not.toContain(caps.find((c) => c.method === 'board.getTemplates')?.decision);
    const error = await app.call('board.getTemplates', { projectId: libre.id }).then(() => null, (e: unknown) => e);
    expect((error as { code?: string }).code).toBe('FORBIDDEN');
    expect(JSON.stringify(error)).not.toMatch(/SECRET|SECRÈTE/);
    const history = JSON.stringify(await app.call('history.list', { projectId: libre.id, limit: 300 }));
    expect(history).not.toMatch(/SECRET|SECRÈTE/);
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});

describe('projet prêté ou donné (F3B)', () => {
  it('sans accord : saveTemplate, archiveTemplate et restoreTemplate sont refusés en entier et sans trace de contenu ; avec accord (jeton du refus) ils passent', async () => {
    kit = await relayKit({ seedProject: false });
    const app = kit.paul.app;
    const seed = await seedTableauLibre(app);
    const draft = { projectId: seed.projectId, typeKey: 'carte', title: 'Titre-secret-du-modèle', fields: {}, labelNames: [], entries: ['Case-secrète'] };
    const { id } = await rawCall(app, 'board.saveTemplate', draft);
    await rawCall(app, 'projectfile.give', { projectId: seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const tables = () => JSON.stringify(['board_card_templates', 'board_card_template_labels', 'board_card_template_entries'].map((t) => app.requireSession().db.all(`SELECT * FROM "${t}" ORDER BY rowid`)));
    const before = tables();
    const lent = async (method: string, params: Record<string, unknown>) => {
      const refused = await rawCall(app, method, params).then(() => null, (e: PosError) => e);
      expect(refused?.details, method).toMatchObject({ reason: 'lent_confirmation_required' });
      expect(JSON.stringify(refused), method).not.toMatch(/Titre-secret|Case-secrète/);
      return refused as unknown as { details: { token: string } };
    };
    const refused = await lent('board.saveTemplate', { ...draft, title: 'Autre-titre-secret' });
    await lent('board.archiveTemplate', { projectId: seed.projectId, id, typeKey: 'carte' });
    await lent('board.restoreTemplate', { projectId: seed.projectId, id, typeKey: 'carte' });
    expect(tables()).toBe(before);
    await rawCall(app, 'projectfile.confirmLentWrite', { projectId: seed.projectId, token: refused.details.token });
    expect(await rawCall(app, 'board.archiveTemplate', { projectId: seed.projectId, id, typeKey: 'carte' })).toEqual({ changed: true });
    expect(await rawCall(app, 'board.restoreTemplate', { projectId: seed.projectId, id, typeKey: 'carte' })).toEqual({ changed: true });
    expect(Object.keys(await rawCall(app, 'board.saveTemplate', { ...draft, title: 'Autre-titre-secret' }))).toEqual(['id']);
  });
});
