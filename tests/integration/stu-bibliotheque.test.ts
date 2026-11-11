/**
 * stu-T3a — Méthodes prêtes à l'emploi dans un espace réel : ajout sur demande (rien d'office), espace de clés `pret.`
 * réservé (écran, extension, pack), origine au Journal, projet réel avec chaque méthode (actions, risques, budget, charge,
 * réunions, documents, jalon), et partage en équipe avec un point : bibliothèque locale plus ancienne acceptée au rejeu,
 * méthode falsifiée refusée.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY, type MethodLibraryEntry } from '../../src/core/methods/library';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { checksumOf } from '../../src/backend/util/hash';
import { starterItems } from '../../src/core/studio/starter-items';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

async function workspace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return app;
}

const etapes = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.etapes')!.definition;

describe('stu-T3a : ajout sur demande et réservation de `pret.`', () => {
  it('rien d’office ; ajout tracé « méthode prête à l’emploi ajoutée » ; second ajout sans effet ; méthodes fournies inchangées', async () => {
    const app = await workspace();
    const before = (await app.call('methods.list')).map((m) => `${m.key}@${m.version}`).sort();
    expect(before.some((id) => id.startsWith('pret.'))).toBe(false);
    const added = await app.call('methods.importDefinition', { definition: etapes });
    expect(added.created).toBe(true);
    expect(added.warnings).toBeUndefined();
    expect(added.record).toMatchObject({ key: 'pret.etapes', version: '1.0.0', status: 'published', origin: 'imported' });
    const event = (await app.call('history.list', { entityId: 'pret.etapes@1.0.0' })).find((e) => e.entityKind === 'method');
    expect(event?.action).toBe('library_added');
    expect((await app.call('methods.importDefinition', { definition: etapes })).created).toBe(false);
    const after = (await app.call('methods.list')).map((m) => `${m.key}@${m.version}`).sort();
    expect(after).toEqual([...before, 'pret.etapes@1.0.0'].sort());
  });

  it('réservation : brouillon `pret.x` refusé ; copie d’une méthode prête → nouvelle clé `user.` ; définition modifiée ou inconnue refusée', async () => {
    const app = await workspace();
    await expect(app.call('methods.createDraft', { key: 'pret.maison', name: 'Maison' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('« pret. » est réservé') });
    await app.call('methods.importDefinition', { definition: etapes });
    const copy = await app.call('methods.createDraft', { from: { key: 'pret.etapes', version: '1.0.0' } });
    expect(copy.key.startsWith('user.')).toBe(true);
    expect(copy.version).toBe('1.0.0');
    await expect(app.call('methods.importDefinition', { definition: { ...etapes, version: '1.1.0' } })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('n’en fait pas partie'),
    });
    const forged = { ...etapes, name: 'Étapes contrôlées (modifiée)' };
    await expect(app.call('methods.importDefinition', { definition: forged })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne correspond pas') });
  });

  it('pack falsifié : aperçu « réservé » (une extension le refuse aussi), import refusé, clé cible `pret.` refusée', async () => {
    const app = await workspace();
    const forged = { ...etapes, description: `${etapes.description} Ajout.` };
    const file = join(env.root, 'faux.json');
    writeFileSync(file, serializePack(buildPack(forged, { author: '', exportedAt: '2026-10-24T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
    const preview = await app.call('studio.readPack', { path: file });
    expect(preview.install).toBe('reserved');
    expect(preview.suggestedKey).toBe('user.etapes');
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum, targetKey: 'pret.autre' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const ok = await app.call('studio.importPack', { path: file, checksum: preview.checksum, targetKey: 'user.etapes' });
    expect(ok.record.key).toBe('user.etapes');
  });

  it('version dépréciée puis remise en service', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: etapes });
    await app.call('methods.deprecate', { key: 'pret.etapes', version: '1.0.0', reason: 'Essai' });
    expect((await app.call('methods.importDefinition', { definition: etapes })).created).toBe(false);
    expect((await app.call('methods.get', { key: 'pret.etapes', version: '1.0.0' })).status).toBe('deprecated');
    expect((await app.call('methods.reinstate', { key: 'pret.etapes', version: '1.0.0' })).status).toBe('published');
  });
});

/** Valeur d'exemple valide pour un champ (première option, nombre, texte, date). */
function sample(def: MethodDefinition, typeKey: string): Record<string, unknown> {
  const type = def.objectTypes.find((t) => t.key === typeKey)!;
  const out: Record<string, unknown> = {};
  for (const f of type.fields) {
    if (f.formula || f.type === 'reference') continue;
    if (f.type === 'enum') out[f.key] = f.options![0]!.key;
    else if (f.type === 'number') out[f.key] = 3;
    else if (f.type === 'date') out[f.key] = f.key.includes('fin') || f.key.includes('echeance') ? '2026-11-20' : '2026-11-02';
    else if (f.type === 'person') out[f.key] = 'Alex Durand';
    else if (f.type === 'text' || f.type === 'longtext') out[f.key] = 'Exemple';
  }
  return out;
}

describe('stu-T3a : chaque méthode pilote un projet réel', () => {
  for (const entry of METHOD_LIBRARY) {
    it(`${entry.definition.name} : actions avec charge, risque coté, ligne budgétaire, réunion typée, document, jalon`, async () => {
      const app = await workspace();
      const def = entry.definition;
      await app.call('methods.importDefinition', { definition: def });
      const project = await app.call('projects.create', { name: 'Essai', methodKey: def.key, fields: { enveloppe_budgetaire: 10000 } });
      const byTrait = (trait: string) => def.objectTypes.find((t) => t.traits.includes(trait as never))!.key;
      for (const trait of ['action', 'risk', 'cost', 'document', 'decision']) {
        await app.call('items.create', { projectId: project.id, typeKey: byTrait(trait), title: `Élément ${trait}`, fields: sample(def, byTrait(trait)) as never });
      }
      const meetingTypes = (def.modules!.meetings as { meetingTypes: { key: string }[] }).meetingTypes;
      const meeting = await app.call('meetings.schedule', { projectId: project.id, title: 'Réunion', date: '2026-11-03', meetingType: meetingTypes[1]!.key });
      expect(meeting.meeting).toBeDefined();

      const risks = await app.call('risks.register', { projectId: project.id, scope: 'open' });
      expect(risks.configured).toBe(true);
      expect(risks.rows.length).toBe(1);
      const budget = await app.call('finance.budget', { projectId: project.id });
      expect(budget.configured).toBe(true);
      expect(budget.issues).toEqual([]);
      const workload = await app.call('finance.workload', { projectId: project.id });
      expect(JSON.stringify(workload)).toContain('Alex Durand');

      // Premier jalon : contrôlé ; s'il n'est pas rempli, pas de validation directe mais dérogation possible.
      const overview = await app.call('phases.overview', { projectId: project.id });
      expect(overview.current).toBe(def.phases[0]!.key);
      // Format 2 : s'ajoute le prérequis calculé « Documents obligatoires fournis » quand la première étape attend un document obligatoire (SM-17).
      const documentsAttendus = (def.deliverables ?? []).some((d) => d.phase === def.phases[0]!.key && d.obligation === 'required') ? 1 : 0;
      expect(overview.checks.length).toBe(def.phases[0]!.exit!.checks.length + documentsAttendus);
      const rev = (await app.call('projects.get', { id: project.id })).project.rev;
      // Un point de validation obligatoire de la première étape (format 2, SM-36) se décide d'abord : hors de cet essai.
      if (!overview.canApprove && (def.phases[0]!.points ?? []).every((p) => p.level !== 'required')) {
        await expect(app.call('phases.decide', { projectId: project.id, rev, phaseKey: def.phases[0]!.key, kind: 'approved' })).rejects.toMatchObject({ code: 'VALIDATION' });
        expect(overview.derogable).toBe(true);
        const after = await app.call('phases.decide', { projectId: project.id, rev, phaseKey: def.phases[0]!.key, kind: 'derogation', comment: 'Essai de dérogation' });
        expect(after.current).toBe(def.phases[1]!.key);
      }
      // Les éléments de départ de la méthode se créent tous (oracle de stu-C1 sur le contenu réel).
      for (const item of starterItems(def)) {
        if (def.objectTypes.find((t) => t.key === item.typeKey)!.traits.includes('meeting')) {
          await app.call('meetings.schedule', { projectId: project.id, typeKey: item.typeKey, title: item.title, date: '2026-11-04', meetingType: item.meetingType! });
        } else {
          await app.call('items.create', { projectId: project.id, typeKey: item.typeKey, title: item.title, fields: (item.fields ?? {}) as never, ...(item.phase !== undefined ? { phase: item.phase } : {}) });
        }
      }
    });
  }
});

/** Méthodes soumises à l'essai « projet vide » (toutes : relecture hostile de stu-T3b, M5). */
// Les méthodes au format 2 (SM-36) ont des points de validation à décider : leur essai « projet vide » est dans sm36-barre-et-reimport.
const VIDE_CONTROLE: string[] = METHOD_LIBRARY.filter((e) => e.definition.formatVersion !== 2).map((e) => e.definition.key);

const lib = (key: string) => METHOD_LIBRARY.find((e) => e.definition.key === key)!.definition;

/** Projet d'une méthode de la bibliothèque, ajoutée à l'espace. */
async function projectWith(key: string, fields: Record<string, unknown> = {}) {
  const app = await workspace();
  await app.call('methods.importDefinition', { definition: lib(key) });
  const project = await app.call('projects.create', { name: 'Essai', methodKey: key, fields: fields as never });
  const rev = async () => (await app.call('projects.get', { id: project.id })).project.rev;
  /** Passe la phase : validation si tous les prérequis sont remplis, sinon dérogation motivée. */
  const derogate = async (phaseKey: string) => {
    const { canApprove } = await app.call('phases.overview', { projectId: project.id });
    return app.call('phases.decide', { projectId: project.id, rev: await rev(), phaseKey, kind: canApprove ? 'approved' : 'derogation', comment: 'Essai' });
  };
  const move = async (id: string, to: string, comment?: string) => {
    const item = await app.call('items.get', { id });
    return app.call('items.transition', { id, rev: item.rev, to, ...(comment ? { comment } : {}) });
  };
  const check = async (message: string) => (await app.call('phases.overview', { projectId: project.id })).checks.find((c) => c.message === message);
  return { app, project, rev, derogate, move, check };
}

describe('stu-T3a : les prérequis vérifient ce qu’ils annoncent (relecture hostile)', () => {
  it('jalon refusé puis accepté : Étapes contrôlées, lancement accepté une fois justification et commanditaire renseignés', async () => {
    const { app, project, rev } = await projectWith('pret.etapes');
    await expect(app.call('phases.decide', { projectId: project.id, rev: await rev(), phaseKey: 'lancement', kind: 'approved' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('projects.update', { id: project.id, rev: await rev(), fields: { justification: 'Réduire les délais.', commanditaire: 'Alex Durand' } as never });
    const after = await app.call('phases.decide', { projectId: project.id, rev: await rev(), phaseKey: 'lancement', kind: 'approved' });
    expect(after.current).toBe('preparation');
  });

  it('Étapes contrôlées : une décision du comité à chaque fin d’étape de livraison (deux étapes d’exemple)', async () => {
    const def = lib('pret.etapes');
    const steps = def.phases.filter((p) => p.key.startsWith('etape_'));
    expect(steps.map((p) => p.label)).toEqual(['Étape de livraison 1', 'Étape de livraison 2']);
    for (const p of steps) {
      expect(p.exit?.deciderRole).toBe('comite');
      expect(p.exit?.checks.map((c) => c.message)).toContain('Tous les produits de l’étape sont approuvés ou abandonnés.');
    }
    expect(def.objectTypes.find((t) => t.key === 'probleme')!.traits).not.toContain('change');
  });

  it('Kanban : un document « Autre » validé ne vaut pas règles du flux ; la limite d’en-cours n’est pas fixée d’office', async () => {
    const { app, project, move, check } = await projectWith('pret.flux');
    const msg = 'Les règles du flux sont écrites et validées.';
    expect((await check('La limite de travail en cours est fixée.'))?.ok).toBe(false);
    const autre = await app.call('items.create', { projectId: project.id, typeKey: 'document', title: 'Note', fields: { nature: 'autre' } as never });
    await move(autre.id, 'valide');
    expect((await check(msg))?.ok).toBe(false);
    const regles = await app.call('items.create', { projectId: project.id, typeKey: 'document', title: 'Règles', fields: { nature: 'politique_flux' } as never });
    await move(regles.id, 'valide');
    expect((await check(msg))?.ok).toBe(true);
  });

  it('Cycle en V : contrôles par niveau ; un test de validation préparé aux exigences et non exécuté bloque la recette', async () => {
    const { app, project, derogate, move, check } = await projectWith('pret.cycle_v');
    // Préparé en miroir pendant les exigences.
    const validation = await app.call('items.create', { projectId: project.id, typeKey: 'cas_test', title: 'Recette de la déclaration', fields: { niveau: 'validation' } as never });
    for (const phase of ['exigences', 'conception_generale', 'conception_detaillee']) await derogate(phase);
    // Réalisation : un test de validation ouvert ne bloque pas les tests unitaires.
    expect((await check('Tous les tests unitaires sont réussis ou abandonnés.'))?.ok).toBe(true);
    const unitaire = await app.call('items.create', { projectId: project.id, typeKey: 'cas_test', title: 'Calcul', fields: { niveau: 'unitaire' } as never });
    expect((await check('Tous les tests unitaires sont réussis ou abandonnés.'))?.ok).toBe(false);
    await app.call('items.update', { id: unitaire.id, rev: unitaire.rev, fields: { resultat_obtenu: 'OK' } as never });
    await move(unitaire.id, 'reussi');
    expect((await check('Tous les tests unitaires sont réussis ou abandonnés.'))?.ok).toBe(true);
    await derogate('realisation');
    await derogate('integration');
    // Recette : le test de validation préparé aux exigences, non exécuté, bloque ; aucun test réussi non plus.
    expect((await check('Tous les tests de validation sont réussis ou abandonnés.'))?.ok).toBe(false);
    expect((await check('Au moins un test de validation est réussi.'))?.ok).toBe(false);
    const v = await app.call('items.get', { id: validation.id });
    await app.call('items.update', { id: v.id, rev: v.rev, fields: { resultat_obtenu: 'Conforme' } as never });
    await move(v.id, 'reussi');
    expect((await check('Tous les tests de validation sont réussis ou abandonnés.'))?.ok).toBe(true);
    expect((await check('Au moins un test de validation est réussi.'))?.ok).toBe(true);
    // Un document quelconque validé ne vaut pas procès-verbal de recette.
    const autre = await app.call('items.create', { projectId: project.id, typeKey: 'document', title: 'Note', fields: { nature: 'autre' } as never });
    await move(autre.id, 'valide');
    expect((await check('Le procès-verbal de recette est validé.'))?.ok).toBe(false);
  });

  it('Scrum : des éléments prêts puis commencés comptent encore pour le lancement ; « Sprint 1 » de départ sans objectif prérempli', async () => {
    const { app, project, move, check } = await projectWith('pret.iterations_courtes');
    const msg = 'Au moins trois éléments du carnet sont prêts (ou déjà commencés).';
    const ids: string[] = [];
    for (const t of ['Un', 'Deux', 'Trois']) {
      const h = await app.call('items.create', { projectId: project.id, typeKey: 'histoire', title: t, fields: { criteres_acceptation: 'OK' } as never });
      await move(h.id, 'prete');
      ids.push(h.id);
    }
    await move(ids[0]!, 'en_cours');
    expect((await check(msg))?.ok).toBe(true);
    expect(starterItems(lib('pret.iterations_courtes')).find((i) => i.key === 'premier_sprint')?.fields).toBeUndefined();
  });

  // stu-T3b : un document validé d'une autre nature ne remplit pas un prérequis qui nomme un document précis.
  for (const [key, before, message, nature] of [
    ['pret.hybride', [], 'La note de cadrage est validée.', 'note_cadrage'],
    ['pret.hybride', ['cadrage'], 'La conception générale est validée.', 'conception_generale'],
    ['pret.cinq_temps', ['initialisation'], 'Le plan de management est validé.', 'plan_management'],
    ['pret.services', ['conception', 'transition'], 'Le bilan du démarrage est validé.', 'bilan_demarrage'],
  ] as const) {
    it(`${key} : « ${message} » exige un document de cette nature`, async () => {
      const { app, project, derogate, move, check } = await projectWith(key);
      for (const phase of before) await derogate(phase);
      const autre = await app.call('items.create', { projectId: project.id, typeKey: 'document', title: 'Note', fields: { nature: 'autre' } as never });
      await move(autre.id, 'valide');
      expect((await check(message))?.ok).toBe(false);
      const bon = await app.call('items.create', { projectId: project.id, typeKey: 'document', title: 'Le bon', fields: { nature } as never });
      await move(bon.id, 'valide');
      expect((await check(message))?.ok).toBe(true);
    });
  }

  it('stu-T3b Agile : un élément prêt puis commencé compte encore pour la vision partagée', async () => {
    const { app, project, move, check } = await projectWith('pret.agile');
    const h = await app.call('items.create', { projectId: project.id, typeKey: 'histoire', title: 'Un', fields: { criteres_acceptation: 'OK' } as never });
    await move(h.id, 'prete');
    await move(h.id, 'en_cours');
    expect((await check('Au moins un élément du carnet est prêt (ou déjà commencé).'))?.ok).toBe(true);
  });

  // Projet vide : aucun jalon n'est validable directement (un prérequis vrai à zéro élément n'est pas un contrôle).
  for (const entry of METHOD_LIBRARY.filter((e) => VIDE_CONTROLE.includes(e.definition.key))) {
    it(`${entry.definition.key} : projet vide, aucun jalon validable directement`, async () => {
      const { app, project, derogate } = await projectWith(entry.definition.key);
      const passables: string[] = [];
      for (const phase of entry.definition.phases) {
        if ((await app.call('phases.overview', { projectId: project.id })).canApprove) passables.push(phase.key);
        if (phase.exit?.derogable === false || phase === entry.definition.phases.at(-1)) break;
        await derogate(phase.key);
      }
      expect(passables).toEqual([]);
    });
  }

  it('stu-T3b Services : changement autorisé avant la mise en production ; standard sans évaluation ; échec et retrait possibles', async () => {
    const { app, project, move, check, derogate } = await projectWith('pret.services');
    await derogate('conception');
    const create = (title: string, fields: Record<string, unknown>) => app.call('items.create', { projectId: project.id, typeKey: 'changement', title, fields: fields as never });
    // Mise en production sans changement : ne démarre pas.
    const mep = await app.call('items.create', { projectId: project.id, typeKey: 'mise_en_production', title: 'MEP 1' });
    await expect(move(mep.id, 'en_cours')).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    // Changement normal : pas d'autorisation sans évaluation ; standard : autorisé directement, avec un plan de retour.
    const normal = await create('Ajouter un serveur', { categorie: 'normal', plan_retour: 'Restaurer.' });
    await expect(move(normal.id, 'autorise')).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    const standard = await create('Ajouter un compte', { categorie: 'standard', plan_retour: 'Supprimer le compte.' });
    await move(standard.id, 'autorise');
    // Un changement autorisé peut être retiré ; un changement réalisé peut échouer : ni l'un ni l'autre ne compte comme clos.
    await move(standard.id, 'retire', 'Plus nécessaire');
    expect((await app.call('items.get', { id: standard.id })).state).toBe('retire');
    const msg = 'Au moins un changement est clos après revue.';
    expect((await check(msg))?.ok).toBe(false);
    const autre = await create('Mettre à jour', { categorie: 'standard', plan_retour: 'Revenir.' });
    await move(autre.id, 'autorise');
    await move(autre.id, 'realise');
    await move(autre.id, 'echoue', 'Retour arrière fait');
    expect((await check(msg))?.ok).toBe(false);
    // Mise en production d'un changement : démarre.
    const m = await app.call('items.get', { id: mep.id });
    await app.call('items.update', { id: m.id, rev: m.rev, fields: { changement: autre.id } as never });
    await move(mep.id, 'en_cours');
    expect(lib('pret.services').objectTypes.find((t) => t.key === 'changement')!.traits).not.toContain('change');
  });

  it('stu-T3b Hybride : la charge des actions est comptée avec celle des tâches', async () => {
    const { app, project } = await projectWith('pret.hybride');
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Former', fields: { responsable: 'Lou Martin', charge: 4, debut: '2026-11-02', echeance: '2026-11-06' } as never });
    expect(JSON.stringify(await app.call('finance.workload', { projectId: project.id }))).toContain('Lou Martin');
  });

  it('copie par l’API : la marque ne passe ni dans le nom ni dans la clé', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: etapes });
    const copy = await app.call('methods.createDraft', { from: { key: 'pret.etapes', version: '1.0.0' } });
    expect(copy.name).toBe('Étapes contrôlées (copie)');
    expect(copy.key).toBe('user.etapes_controlees_copie');
  });
});

describe('stu-T3a : partage en équipe par le point', () => {
  const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

  async function team() {
    env = testEnv();
    const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    // B travaille sous un autre compte (un jeton par compte) : lecture et écriture sur l'espace.
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const rw = await a.call('access.createRole', {
      name: 'Lecture et écriture',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const token = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
    const b = app('B');
    await b.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });
    return { a, b, p };
  }

  it('ajout sur A reçu par B ; projet créé sur B accepté par le point', async () => {
    const { a, b } = await team();
    await a.call('methods.importDefinition', { definition: etapes });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await b.call('sync.syncNow');
    expect((await b.call('methods.get', { key: 'pret.etapes', version: '1.0.0' })).status).toBe('published');
    await b.call('projects.create', { name: 'Sur B', methodKey: 'pret.etapes' });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
  });

  it('point et poste B à la bibliothèque plus ancienne : entrée inconnue acceptée au rejeu, projet créé ensuite sur B ; entrée connue falsifiée refusée', async () => {
    const { a, b } = await team();
    const library = METHOD_LIBRARY as MethodLibraryEntry[];
    // Poste plus récent : la bibliothèque de A a une entrée que celle du point n'a pas (même processus : on la retire avant le rejeu).
    const nouvelle: MethodDefinition = { ...structuredClone(etapes), key: 'pret.nouvelle', name: 'Nouvelle' };
    library.push({ definition: nouvelle, idea: 'Essai' });
    try {
      await a.call('methods.importDefinition', { definition: nouvelle });
    } finally {
      library.pop();
    }
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    // B (même bibliothèque ancienne) reçoit l'entrée inconnue, l'accepte, puis s'en sert ; le point accepte le projet.
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await b.call('methods.get', { key: 'pret.nouvelle', version: '1.0.0' })).status).toBe('published');
    await b.call('projects.create', { name: 'Sur B', methodKey: 'pret.nouvelle' });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });

    // Entrée connue du point avec un autre contenu : refusée au rejeu.
    const falsifiee: MethodDefinition = { ...structuredClone(etapes), description: 'Contenu différent.' };
    const index = library.findIndex((e) => e.definition.key === 'pret.etapes');
    const original = library[index]!;
    library[index] = { definition: falsifiee, idea: 'Essai' };
    try {
      await a.call('methods.importDefinition', { definition: falsifiee });
    } finally {
      library[index] = original;
    }
    expect(await a.call('sync.syncNow')).toMatchObject({ refused: 1 });
  });
});
