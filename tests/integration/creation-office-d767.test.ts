/**
 * D-767 à D-769 — documents et réunions attendus créés d'office, au choix dans la méthode : début d'étape, élément devenu obligatoire (réponse ou
 * décision), projet neuf, copie et modèle sans doublon, corbeille respectée, droit d'équipe manquant, refus qui ne bloque pas la décision.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';
import { atelier } from '../helpers/sm22-atelier';

type Json = Record<string, any>;
type Souple = any;

let maintenant = '';
let env: TestEnv;
let app: BackendApp;
let avis: { action: string; entityId: string }[];
beforeEach(async () => {
  maintenant = '2026-11-02T08:00:00.000Z';
  env = testEnv();
  // Lundi 2 novembre 2026 ; le mercredi 11 est férié.
  app = env.makeApp({ clock: () => new Date(maintenant) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  avis = [];
  app.requireSession().onChange((n) => avis.push(...n));
});
afterEach(() => env.cleanup());

function methode(change: (d: Souple) => void = () => undefined): MethodDefinition {
  const d: Souple = atelier('user.creation_office');
  const doc = (id: string) => d.deliverables.find((x: Json) => x.id === id);
  const reu = (id: string) => d.expectedMeetings.find((x: Json) => x.id === id);
  doc('doc_demande').autoCreate = { when: 'start' };
  doc('doc_etude').autoCreate = { when: 'start' };
  doc('doc_dp').autoCreate = { when: 'required' };
  reu('reu_lancement').autoCreate = { when: 'required', after: 7 };
  d.expectedMeetings.push({ id: 'reu_etude', label: 'Revue d’étude', phase: 'etude', obligation: 'optional', autoCreate: { when: 'start', after: 5 } });
  d.deliverables.push({ id: 'doc_cloture', label: 'Dossier de clôture', phase: null, typeKey: 'livrable', obligation: 'optional', autoCreate: { when: 'start' } });
  change(d);
  return d as MethodDefinition;
}
const NON = { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' };
async function projet(def = methode(), fields: Json = NON): Promise<string> {
  await app.call('methods.importDefinition', { definition: def });
  const { id } = await app.call('projects.create', { name: 'Projet', methodKey: def.key, fields });
  await app.call('phases.createExpected', { projectId: id });
  return id;
}
const elements = async (projectId: string) => (await app.call('items.list', { projectId })) as Json[];
const crees = async (projectId: string) => (await elements(projectId)).map((i) => i.methodElement).sort();
const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev;
const vue = async (projectId: string) => (await app.call('phases.overview', { projectId })) as Json;
const passer = async (id: string, phaseKey: string, more: Json = {}) => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'approved', ...more } as never);
const repondre = async (id: string, fields: Json) => app.call('projects.update', { id, rev: await rev(id), fields });
async function fournir(projectId: string, methodElement: string) {
  const i = (await elements(projectId)).find((x) => x.methodElement === methodElement)!;
  await app.call('items.transition', { id: i.id, rev: i.rev, to: 'valide' });
}

describe('début d’une étape', () => {
  it('le projet neuf reçoit les documents de sa première étape, avec le titre et la sorte de la méthode', async () => {
    const id = await projet();
    expect((await elements(id)).map((i) => [i.methodElement, i.title, i.typeKey, i.phase])).toEqual([['doc_demande', 'Fiche de demande', 'livrable', (await elements(id))[0]!.phase]]);
    expect((await vue(id)).auto).toEqual({ missing: [], proposedDates: [] });
    // Demander encore ne crée rien de plus.
    await app.call('phases.createExpected', { projectId: id });
    expect(await crees(id)).toEqual(['doc_demande']);
  });

  it('l’étape passée, ceux de la suivante naissent dans le même geste ; la réunion a une date proposée un jour de travail', async () => {
    const id = await projet();
    await fournir(id, 'doc_demande');
    expect(await crees(id)).toEqual(['doc_demande']);
    avis.length = 0;
    await passer(id, 'demande');
    expect(await crees(id)).toEqual(['doc_demande', 'doc_etude', 'reu_etude']);
    const reunion = (await elements(id)).find((i) => i.methodElement === 'reu_etude')!;
    expect(reunion).toMatchObject({ typeKey: 'reunion', title: 'Revue d’étude', fields: { date_reunion: '2026-11-09' } });
    expect((await vue(id)).auto).toEqual({ missing: [], proposedDates: [{ itemId: reunion.id, date: '2026-11-09' }] });
    expect(avis.filter((n) => n.action === 'expected.created')).toHaveLength(2);
    const journal = app.requireSession().db.all<Json>("SELECT entity_kind, project_id FROM events WHERE action = 'expected_created'");
    expect(journal).toHaveLength(3);
    expect(journal.every((e) => e.entity_kind === 'item' && e.project_id === id)).toBe(true);
  });

  it('un passage refusé ne crée rien', async () => {
    const id = await projet();
    await passer(id, 'demande', { kind: 'rejected', comment: 'À revoir' });
    expect(await crees(id)).toEqual(['doc_demande']);
  });

  it('les éléments de la fin du projet naissent au début de la dernière étape, pas avant', async () => {
    const id = await projet();
    await fournir(id, 'doc_demande');
    await passer(id, 'demande');
    const saut = { kind: 'derogation', comment: 'Essai' };
    await passer(id, 'etude', saut);
    expect(await crees(id)).not.toContain('doc_cloture');
    await passer(id, 'realisation', saut);
    expect(await crees(id)).toContain('doc_cloture');
  });

  it('un élément mis à la corbeille ne revient pas, ni tout seul ni sur demande', async () => {
    const id = await projet();
    const [doc] = await elements(id);
    await app.call('items.delete', { id: doc!.id, rev: doc!.rev } as never);
    await app.call('phases.createExpected', { projectId: id });
    expect(await crees(id)).toEqual([]);
    expect((await vue(id)).auto.missing).toEqual([]);
  });

  it('la corbeille vidée, un passage sans rapport ne le ramène pas ; l’écran le propose', async () => {
    const id = await projet();
    const saut = { kind: 'derogation', comment: 'Essai' };
    await fournir(id, 'doc_demande');
    await passer(id, 'demande');
    for (const etape of ['etude', 'realisation']) await passer(id, etape, saut);
    const doc = (await elements(id)).find((i) => i.methodElement === 'doc_cloture')!;
    await app.call('items.delete', { id: doc.id, rev: doc.rev } as never);
    app.requireSession().db.run('DELETE FROM items WHERE id = ?', doc.id);
    expect((await vue(id)).auto.missing).toMatchObject([{ id: 'doc_cloture' }]);
    await app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'Bilan', methodElement: 'doc_bilan' });
    await fournir(id, 'doc_bilan');
    await passer(id, 'bilan');
    expect(await crees(id)).not.toContain('doc_cloture');
  });

  it('sans réglage dans la méthode, rien ne change : aucun élément, aucune ligne dans la vue', async () => {
    const id = await projet(atelier('user.sans_reglage'));
    expect(await crees(id)).toEqual([]);
    expect(await vue(id)).not.toHaveProperty('auto');
  });
});

describe('élément devenu obligatoire', () => {
  it('une réponse le crée ; la réponse retirée, il reste ; le reste de l’étape n’est pas repris en passant', async () => {
    const id = await projet();
    await repondre(id, { ...NON, fournisseur: 'oui' });
    const reunion = (await elements(id)).find((i) => i.methodElement === 'reu_lancement')!;
    expect(reunion.fields.date_reunion).toBe('2026-11-12'); // sept jours de travail, le 11 est férié
    await repondre(id, NON);
    expect(await crees(id)).toEqual(['doc_demande', 'reu_lancement']);
  });

  it('au passage d’étape, la réponse déjà donnée compte', async () => {
    const id = await projet(methode(), { ...NON, donnees_perso: 'oui' });
    expect(await crees(id)).toEqual(['doc_demande']);
    await fournir(id, 'doc_demande');
    await passer(id, 'demande');
    expect(await crees(id)).toContain('doc_dp');
  });

  it('devenu obligatoire après son étape : créé à l’étape où il est désormais contrôlé', async () => {
    const id = await projet();
    await fournir(id, 'doc_demande');
    await passer(id, 'demande');
    await passer(id, 'etude', { kind: 'derogation', comment: 'Essai' });
    expect(await crees(id)).not.toContain('doc_dp');
    maintenant = '2026-11-03T08:00:00.000Z';
    await repondre(id, { ...NON, donnees_perso: 'oui' });
    expect(await crees(id)).toContain('doc_dp');
  });

  it('une décision de point lue par une règle le crée', async () => {
    const def = methode((d) => {
      d.conditionalRules.push({ id: 'r_point', label: 'Suite du point', when: { op: 'point', point: 'pt_suivi', is: 'approved' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_dp' } }] });
    });
    const id = await projet(def);
    await fournir(id, 'doc_demande');
    await passer(id, 'demande');
    expect(await crees(id)).not.toContain('doc_dp');
    await passer(id, 'etude', { pointKey: 'pt_suivi' });
    expect(await crees(id)).toContain('doc_dp');
  });

  it('un élément qui manquait avant le geste ne revient pas avec une réponse sans rapport', async () => {
    const def = methode();
    await app.call('methods.importDefinition', { definition: def });
    const { id } = await app.call('projects.create', { name: 'Projet', methodKey: def.key, fields: NON });
    await repondre(id, { ...NON, criticite: 'elevee' });
    expect(await crees(id)).toEqual([]);
    expect((await vue(id)).auto.missing).toEqual([{ kind: 'deliverable', id: 'doc_demande', label: 'Fiche de demande', why: null, blocked: false }]);
  });
});

describe('refus', () => {
  it('droit d’équipe manquant : l’étape passe, la vue dit pourquoi, et la reprise réussit une fois le droit donné', async () => {
    const id = await projet();
    await fournir(id, 'doc_demande');
    const session = app.requireSession() as unknown as { teamRightsOf: unknown };
    const droits = (documents: string) => () => ({ owner: false, rights: { pilotage: 'edit', taches: 'edit', risques: 'edit', decisions: 'edit', budget: 'edit', temps: 'edit', reunions: 'edit', documents, autres: 'edit' } });
    session.teamRightsOf = droits('read');
    await passer(id, 'demande');
    const o = await vue(id);
    expect(o.current).toBe('etude');
    expect(await crees(id)).toEqual(['doc_demande', 'reu_etude']);
    expect(o.auto.missing).toMatchObject([{ id: 'doc_etude', why: expect.stringMatching(/\S/), blocked: true }]);
    expect(avis.filter((n) => n.action === 'expected.refused')).toHaveLength(1);
    session.teamRightsOf = droits('edit');
    await app.call('phases.createExpected', { projectId: id });
    expect(await crees(id)).toEqual(['doc_demande', 'doc_etude', 'reu_etude']);
  });

  it('un élément refusé à la création est défait seul : le geste et les autres restent', async () => {
    const id = await projet();
    await fournir(id, 'doc_demande');
    const { items } = app.requireSession();
    const create = items.create.bind(items);
    items.create = ((p: Json) => {
      const made = create(p as never);
      if (p.methodElement === 'doc_etude') throw new Error('panne');
      return made;
    }) as never;
    await passer(id, 'demande');
    expect(await crees(id)).toEqual(['doc_demande', 'reu_etude']);
    const o = await vue(id);
    expect(o.current).toBe('etude');
    expect(o.auto.missing).toMatchObject([{ id: 'doc_etude', why: 'La création a échoué.', blocked: false }]);
    items.create = create as never;
    await app.call('phases.createExpected', { projectId: id });
    expect(await crees(id)).toEqual(['doc_demande', 'doc_etude', 'reu_etude']);
  });

  it('calendrier illisible et date exigée : aucune date inventée, la raison est dite', async () => {
    const id = await projet();
    await fournir(id, 'doc_demande');
    (app.requireSession().expectedItems as unknown as { workday: unknown }).workday = () => null;
    await passer(id, 'demande');
    expect(await crees(id)).toEqual(['doc_demande', 'doc_etude']);
    expect((await vue(id)).auto.missing).toMatchObject([{ id: 'reu_etude', why: expect.stringMatching(/date/i), blocked: true }]);
  });

  it('un projet clôturé ne reçoit rien', async () => {
    const id = await projet();
    app.requireSession().db.run("UPDATE projects SET status = 'closed' WHERE id = ?", id);
    await expect(app.call('phases.createExpected', { projectId: id })).rejects.toBeDefined();
  });
});

describe('réunion', () => {
  it('prend le type de réunion de la méthode', async () => {
    const id = await projet(methode((d) => {
      d.modules = { ...d.modules, meetings: { meetingTypes: ['defaut', 'revue'].map((key) => ({ key, label: key, sections: [{ key: 'faits', kind: 'facts', title: 'Faits' }] })) } };
      d.expectedMeetings.at(-1).meetingType = 'revue';
      d.expectedMeetings.at(-1).phase = 'demande';
    }));
    const reunion = (await elements(id)).find((i) => i.methodElement === 'reu_etude')!;
    expect(app.requireSession().db.get<Json>('SELECT meeting_type FROM meeting_details WHERE meeting_id = ?', reunion.id)).toEqual({ meeting_type: 'revue' });
  });
});

describe('copie d’un projet', () => {
  const callOf = (): CopyCall => (m, p) => (app.call as (m: string, p?: unknown) => Promise<unknown>)(m, p);
  it('ce qui est copié n’est pas créé une seconde fois ; ce que la copie laisse de côté l’est', async () => {
    const sourceId = await projet(methode(), { ...NON, fournisseur: 'oui' });
    expect(await crees(sourceId)).toEqual(['doc_demande', 'reu_lancement']);
    const { refusal, result } = await performProjectCopy(callOf(), { sourceId, name: 'Copie', typeKeys: ['livrable'], dates: { mode: 'keep' } } as never, await lotOf(app));
    expect(refusal).toBeNull();
    expect(result).toMatchObject({ complete: true });
    expect(await crees(result!.project!.id)).toEqual(['doc_demande', 'reu_lancement']);
  });
});

describe('ce que l’écran en dit', () => {
  afterEach(() => void vi.unstubAllGlobals());
  it('une seule phrase pour plusieurs éléments, et une autre pour ce qui a été refusé', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    vi.stubGlobal('window', { projectOs: { invoke: (method: string, params: unknown) => app.invoke(method, params), on: () => () => undefined } });
    // Chemin calculé : ce fichier de l'écran tire les types du DOM, absents du projet node.
    const chemin = '../../src/renderer/features/projects/ExpectedNews';
    const { expectedNews } = await import(chemin);
    const dits: string[] = [];
    const routes: Json[] = [];
    const news = expectedNews(
      () => ({ info: (t: string, o: Json) => { dits.push(t); o.actions[0].run(); }, error: (t: string, l: string[]) => void dits.push(t, ...l) }),
      (r: Json) => void routes.push(r),
    );
    const id = await projet();
    const avisDe = (action: string, entityId: string) => ({ action, entityId, projectId: id, entityKind: 'item' });
    news.hear([avisDe('expected.created', 'a'), avisDe('created', 'z')]);
    news.hear([avisDe('expected.created', 'b'), avisDe('expected.refused', id)]);
    await vi.waitFor(() => expect(dits).toHaveLength(3), { timeout: 5000 });
    expect(dits).toEqual(['La méthode a créé d’office 2 éléments dans « Projet ».', 'Des éléments prévus par la méthode n’ont pas pu être créés dans « Projet »', 'La raison est dans « Étapes et jalons ».']);
    expect(routes).toEqual([{ kind: 'project', projectId: id, tab: 'phases' }]);
    news.stop();
  });
});

describe('jour de travail (VIT-10)', () => {
  const lancement = async (jour: string) => {
    maintenant = `${jour}T08:00:00.000Z`;
    const id = await projet(methode((d) => (d.expectedMeetings.find((x: Json) => x.id === 'reu_etude').autoCreate = { when: 'start', after: 0 })));
    await fournir(id, 'doc_demande');
    await passer(id, 'demande');
    return (await vue(id)).auto.proposedDates.map((p: Json) => p.date);
  };
  it('une réunion créée le jour même garde ce jour s’il est travaillé', async () => expect(await lancement('2026-11-10')).toEqual(['2026-11-10']));
  it('un jour férié, elle passe au jour de travail suivant', async () => expect(await lancement('2026-11-11')).toEqual(['2026-11-12']));
});
