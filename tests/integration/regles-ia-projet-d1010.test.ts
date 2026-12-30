/**
 * D-1010 à D-1013, sur un poste d'essai relié à une IA simulée : projet interdit aux IA en ligne, aperçu à chaque question, mots toujours
 * masqués, réponse contredite par l'élément. Ce qui est contrôlé est le corps reçu par l'IA simulée, pas l'intention de l'application.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CHANGED_SINCE_PREVIEW } from '../../src/backend/modules/providers/ask-service';
import { hybride_1_0_0 as hybride } from '../../src/core/methods/library/hybride-1.0.0';
import { EXCLUDED_ALL, EXCLUDED_NOTICE, HISTORY_LEFT_NOTICE, ONLINE_FORBIDDEN, READING_FORBIDDEN } from '../../src/core/providers/project-rules';
import { messageOf, startIaStation, type IaStation } from '../helpers/ia-en-ligne';

let st: IaStation;
let app: BackendApp;
let reply: (sent: string) => string;
const says = (answer: string, sources: string[] = []) => JSON.stringify({ answer, sources });
beforeAll(async () => {
  st = await startIaStation((t) => reply(t));
});
afterEach(() => st.close());
afterAll(() => st.stop());

const project = async (name: string, code?: string) => (await app.call('projects.create', { name, methodKey: 'builtin.simple', ...(code ? { code } : {}) })).id;
const action = (projectId: string, title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const rules = (projectId: string, patch: { onlineForbidden?: boolean; alwaysPreview?: boolean; words?: string[] }) =>
  app.call('assistantSettings.setProjectRules', { projectId, onlineForbidden: false, alwaysPreview: false, words: [], ...patch });
interface Said {
  question: string;
  answer: string;
}
const about = (configId: string, projectId: string, question = 'Où en est-on ?') => ({ configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question });
const all = (configId: string, question = 'Que surveiller ?', history: Said[] = []) => ({ configId, assistant: 'portfolio' as const, task: 'portfolio.question' as const, question, ...(history.length ? { history } : {}) });
async function ask(q: ReturnType<typeof about> | ReturnType<typeof all>) {
  st.server.requests.length = 0;
  const preview = await app.call('providers.askPreview', q);
  const r = await app.call('providers.ask', { ...q, fingerprint: preview.fingerprint });
  return { preview, r, sent: messageOf(st.bodies().at(-1)!) };
}
const admin = () => st.connect({ online: true, assistants: ['administration'] });
async function start(online = true) {
  reply = () => says('Vu.');
  app = await st.open({ clock: () => new Date('2026-03-10T09:00:00.000Z') });
  const configId = await st.connect({ online, classes: ['project.long-text', 'project.amounts'] });
  st.server.requests.length = 0;
  return configId;
}

describe('projet interdit aux IA en ligne (D-1010)', () => {
  it('question, champ rempli et propositions de réunion sont refusés avant tout envoi ; une IA de ce poste répond', async () => {
    const online = await start();
    const id = await project('Refonte');
    const item = await action(id, 'Relancer');
    await rules(id, { onlineForbidden: true });
    await expect(app.call('providers.askPreview', about(online, id))).rejects.toThrow(ONLINE_FORBIDDEN);
    await expect(app.call('assistantFill.preview', { configId: online, itemId: item.id, fieldKey: 'description', instruction: 'Résume' } as never)).rejects.toThrow();
    expect(st.bodies()).toEqual([]);
    const local = await st.connect({ online: false, classes: ['project.long-text', 'project.amounts'] });
    const { preview } = await ask(about(local, id));
    expect(preview.masked).toBeNull();
    expect(preview.mustShow).toBe(false);
  });

  it('l’interdiction posée après l’aperçu arrête l’envoi', async () => {
    const online = await start();
    const id = await project('Refonte');
    await action(id, 'Relancer');
    const q = about(online, id);
    const { fingerprint } = await app.call('providers.askPreview', q);
    await rules(id, { onlineForbidden: true });
    await expect(app.call('providers.ask', { ...q, fingerprint })).rejects.toThrow(ONLINE_FORBIDDEN);
    expect(st.bodies()).toEqual([]);
  });

  it('« Tous les projets » laisse ce projet de côté, le dit, et masque son nom et son code ailleurs', async () => {
    const online = await start();
    const secret = await project('Opération Zircon', 'ZRX');
    const open = await project('Site public');
    await action(secret, 'Négocier le rachat', { echeance: '2026-01-05' });
    await action(open, 'Attendre Opération Zircon (ZRX)', { echeance: '2026-01-06' });
    await rules(secret, { onlineForbidden: true });
    const { preview, sent } = await ask(all(online));
    for (const v of ['Zircon', 'ZRX', 'rachat']) expect(sent, v).not.toContain(v);
    expect(sent).toContain('Site public');
    expect(sent).toMatch(/Masqué \d/);
    // Dit à la personne, jamais à l'IA.
    expect(preview.notices.join(' ')).toContain(EXCLUDED_NOTICE(1));
    expect(sent).not.toContain('interdit');
    await rules(open, { onlineForbidden: true });
    await expect(app.call('providers.askPreview', all(online))).rejects.toThrow(EXCLUDED_ALL);
  });

  it('un échange qui parlait du projet n’est plus rappelé à l’IA une fois l’interdiction posée', async () => {
    const online = await start();
    const secret = await project('Zircon');
    const open = await project('Site public');
    await action(secret, 'Négocier', { echeance: '2026-01-05' });
    await action(open, 'Relancer', { echeance: '2026-01-06' });
    reply = () => says('Il faut négocier le rachat avant mars.');
    const first = await ask(all(online));
    const said = [{ question: 'Et le rachat ?', answer: first.r.answer!.text }];
    expect((await ask(all(online, 'Suite ?', said))).sent).toContain('rachat');
    await rules(secret, { onlineForbidden: true });
    const after = await ask(all(online, 'Suite ?', said));
    expect(after.sent).not.toContain('rachat');
    expect(after.preview.notices.join(' ')).toContain(HISTORY_LEFT_NOTICE(1));
    // Une réponse faite depuis, sans ce projet, reste rappelée.
    reply = () => says('Relancez le prestataire du site.');
    const next = await ask(all(online, 'Que faire du site ?'));
    expect((await ask(all(online, 'Et ensuite ?', [{ question: 'Que faire du site ?', answer: next.r.answer!.text }]))).sent).toContain('prestataire');
  });

  it('Claude et ChatGPT : le projet ne peut plus être ouvert', async () => {
    await start();
    await app.call('methods.importDefinition', { definition: hybride });
    const id = await project('Refonte');
    await rules(id, { onlineForbidden: true });
    const state = await app.call('assistantReading.state', undefined);
    expect(state.projects.find((p) => p.id === id)!.refusal).toBe(READING_FORBIDDEN);
  });
});

describe('mots toujours masqués et aperçu (D-1011, D-1012)', () => {
  it('le mot ne part dans aucune demande, quel que soit le projet, et revient dans la réponse', async () => {
    const online = await start();
    const a = await project('Refonte Hélianthe');
    const b = await project('Autre');
    await action(a, 'Voir le client HELIANTHE', { description: 'Site d’hélianthe à Exempleville-sur-Mer.' });
    await action(b, 'Suite du dossier Hélianthe');
    await rules(a, { words: ['Hélianthe', 'Exempleville-sur-Mer'] });
    reply = (t) => says(`Client : ${/Masqué \d/.exec(t)?.[0]}`);
    for (const id of [a, b]) {
      const { r, sent, preview } = await ask(about(online, id, 'Que veut Hélianthe ?'));
      expect(sent).not.toMatch(/h[ée]lianthe/i);
      expect(sent).not.toContain('Exempleville');
      expect(r.answer!.text).toContain('Hélianthe');
      expect(preview.masked!.some((m) => m.label.startsWith('mot') && m.count > 0)).toBe(true);
    }
    // Retiré de la liste, il repart : aucune trace n'en est gardée ailleurs.
    await rules(a, { words: [] });
    expect((await ask(about(online, b))).sent).toContain('Hélianthe');
  });

  it('un mot ajouté après l’aperçu : la demande est à revoir', async () => {
    const online = await start();
    const id = await project('Refonte');
    await action(id, 'Relancer Hélianthe');
    const q = about(online, id);
    const { fingerprint } = await app.call('providers.askPreview', q);
    await rules(id, { words: ['Hélianthe'] });
    await expect(app.call('providers.ask', { ...q, fingerprint })).rejects.toThrow(CHANGED_SINCE_PREVIEW);
    expect(st.bodies()).toEqual([]);
  });

  it('un mot à cheval sur la coupe d’une longue description ne part pas à moitié', async () => {
    const online = await start();
    const id = await project('Refonte');
    await rules(id, { words: ['Hélianthe'] });
    for (let n = 380; n < 400; n += 1) await action(id, `Suivi ${n}`, { description: `${'m'.repeat(9)} `.repeat(200).slice(0, n * 5 - 4) + ' Hélianthe fin' });
    expect((await ask(about(online, id))).sent).not.toMatch(/H[ée]l/i);
  });

  it('un nom ordinaire de projet interdit ne gêne pas les autres ; une liste illisible non plus, et se répare', async () => {
    const online = await start();
    const secret = await project('Action', 'SI');
    const other = await project('Autre');
    await action(other, 'Vérifier si le devis est reçu');
    await rules(secret, { onlineForbidden: true });
    const { sent } = await ask(about(online, other));
    expect(sent).toContain('Vérifier si le devis est reçu');
    expect(sent).toContain('Si les données ne suffisent pas');
    expect(sent).toMatch(/Action \|/);
    await app.call('assistantPropose.preview', { kind: 'plan', configId: await admin(), need: 'Refaire le site', methodKey: 'builtin.simple', methodVersion: (await app.call('projects.get', { id: other })).project.methodVersion });
    app.requireSession().db.run('UPDATE provider_project_rules SET online_forbidden = 0, words = ? WHERE project_id = ?', 'pas du json', secret);
    await ask(about(online, other));
    expect((await app.call('assistantSettings.projectRules', { projectId: secret })).onlineForbidden).toBe(true);
    expect((await rules(secret, {})).onlineForbidden).toBe(false);
  });

  it('l’aperçu à chaque question vaut pour le projet et pour « Tous les projets »', async () => {
    const online = await start();
    const id = await project('Refonte');
    const other = await project('Autre');
    expect((await app.call('providers.askPreview', about(online, id))).mustShow).toBe(false);
    await rules(id, { alwaysPreview: true });
    expect((await app.call('providers.askPreview', about(online, id))).mustShow).toBe(true);
    expect((await app.call('providers.askPreview', all(online))).mustShow).toBe(true);
    expect((await app.call('providers.askPreview', about(online, other))).mustShow).toBe(false);
  });

  it('la liste est nettoyée et contrôlée ; le Journal ne la recopie pas ; un projet clos ne change plus de règle', async () => {
    await start();
    const id = await project('Refonte');
    expect((await rules(id, { words: ['  Hélianthe ', 'hélianthe', '', 'Client  B'] })).words).toEqual(['Hélianthe', 'Client B']);
    for (const bad of ['x', '12', '--']) await expect(rules(id, { words: [bad] }), bad).rejects.toThrow('trop court');
    const events = JSON.stringify(app.requireSession().db.all("SELECT * FROM events WHERE action = 'providers.project_rules'"));
    expect(events).toContain('liste des mots toujours masqués modifiée');
    expect(events).not.toContain('Hélianthe');
    app.requireSession().db.run('UPDATE projects SET status = ? WHERE id = ?', 'archived', id);
    expect((await app.call('assistantSettings.projectRules', { projectId: id })).locked).not.toBeNull();
    await expect(rules(id, { words: [] })).rejects.toThrow();
  });
});

describe('réponse contredite par l’élément (D-1013)', () => {
  it('état, montant et date faux sont dits, gardés avec la réponse, et comptés sans contenu dans la trace', async () => {
    const online = await start();
    const id = await project('Refonte');
    const item = await action(id, 'Relancer le prestataire', { echeance: '2026-06-01' });
    const ref = item.ref;
    reply = () => says(`${ref} est terminée et coûte 45 000 €, échéance le 12 mai 2026.`, [ref]);
    const { r } = await ask(about(online, id));
    const source = r.answer!.sources.find((s) => s.ref === ref)!;
    expect(source.verified).toBe(true);
    expect(source.gaps).toHaveLength(3);
    expect(source.gaps!.join(' ')).toMatch(/terminée.*12 mai 2026.*45 000 €/s);
    expect(r.warnings.join(' ')).toContain('3 écarts entre la réponse et vos éléments');
    const kept = await app.call('providers.answers', { projectId: id });
    expect(kept[0]!.answer!.sources.find((s) => s.ref === ref)!.gaps).toEqual(source.gaps);
    expect(JSON.stringify(app.requireSession().db.all('SELECT * FROM provider_runs'))).not.toContain('45 000');
  });

  it('une réponse juste ne porte aucun écart', async () => {
    const online = await start();
    const id = await project('Refonte');
    const item = await action(id, 'Relancer le prestataire', { echeance: '2026-06-01' });
    reply = () => says(`${item.ref} est à faire, échéance le 1er juin 2026.`, [item.ref]);
    const { r } = await ask(about(online, id));
    expect(r.answer!.sources[0]!.gaps).toBeUndefined();
    expect(r.warnings.join(' ')).not.toContain('écart');
  });
});
