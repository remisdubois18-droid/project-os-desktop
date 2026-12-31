/** D-1483 : qui a créé, archivé, retiré ou décidé porte le nom de la personne qui l'a fait ; aucune colonne de nom n'est laissée de côté sans qu'on le dise. */
import { afterEach, describe, expect, it } from 'vitest';
import { JUDGED_BY_META } from '../../src/backend/modules/team/changes/catch-up';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { RULES } from '../../src/core/team/editions';
import { authoredColumns, PROJECT_TABLE_RULES } from '../../src/core/team/rights/tables';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { regles } from '../helpers/postes';

const COURANTE = RULES.edition;
afterEach(() => {
  RULES.edition = COURANTE;
});

/** Colonnes qui désignent une personne et que la règle ne tient pas, avec la raison. « Modifié par » (`updated_by`) n'y est jamais, exprès : D-858. */
const LAISSEES: Readonly<Record<string, string>> = {
  'project_migrations.reverted_by': 'au responsable du projet seulement',
  'migration_resolutions.decided_by': 'au responsable du projet seulement',
  'migration_resolutions.decided_by_account_id': 'au responsable du projet seulement',
  'links.created_by': 'un lien défait puis remis garde le nom de qui l’avait posé',
  // La personne dont on parle, pas l'auteur du geste.
  'survey_responses.respondent_name': 'qui a répondu',
  'survey_responses.respondent_account_id': 'qui a répondu',
  'form_receipts.respondent_name': 'qui a répondu',
  'people_cited.person_id': 'personne citée',
  'resources_assignments.person_id': 'personne affectée',
  'sealed_rates.person_id': 'personne au taux',
  'timesheets_visas.person_id': 'personne visée',
  // Identifiants, jugés à part.
  'card_comments.author_id': 'identifiant, jugé avec `created_by`',
  'doc_review_circuits.created_by_actor_id': 'identifiant, jugé avec le circuit',
  'doc_review_circuits.ended_by_actor_id': 'identifiant, jugé avec le circuit',
  'doc_review_reviewers.reviewer_name': 'relecteur demandé',
  'doc_review_reviewers.given_by_actor_id': 'identifiant, jugé avec le visa',
  'events.actor_id': 'identifiant, jugé avec `actor_name`',
};

async function trois() {
  const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cleo')];
  await admet(ana, bo);
  await admet(ana, cleo);
  const projectId = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  const access = { kind: 'profile' as const, profileId: (await profil('Suppression')).id };
  await ana.call('team.shareProject', { projectId, access: [{ memberId: (await membre(bo)).id, access }, { memberId: (await membre(cleo)).id, access }] });
  await tour(ana, bo, cleo, ana, bo, cleo);
  return { bo, cleo, projectId };
}
/** L'application est mise à jour, puis rouverte. */
async function metAJour(o: Ordinateur): Promise<void> {
  o.s.db.run('UPDATE workspace_meta SET value = ? WHERE key = ?', '0.0.1', JUDGED_BY_META);
  await o.call('workspace.close');
  await o.demarre(false);
}
/** Un programme modifié n'écoute pas la règle avant d'envoyer. */
const force = (o: Ordinateur, sql: string, ...values: (string | null)[]) => {
  o.triche = true;
  o.marque();
  teamChangesOf(o.s).useLaw(regles());
  o.s.tx(() => o.s.db.run(sql, ...values));
};
const refuses = (o: Ordinateur) => o.s.db.all<{ reason: string }>("SELECT reason FROM team_ops WHERE state = 'refused'").map((r) => r.reason);

describe('à plusieurs', () => {
  equipeAssemblee();

  it('chaque colonne qui nomme une personne est tenue, ou sa raison est écrite', () => {
    const laissees = Object.entries(PROJECT_TABLE_RULES).flatMap(([table, rule]) => {
      const tenues = new Set([rule.signer, rule.signs, rule.person, ...authoredColumns(table, COURANTE)]);
      const noms = ana.s.db.all<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name);
      return noms.filter((c) => /_by(_|$)|author|actor|signed|person|respondent|reviewer_name/.test(c) && c !== 'updated_by' && !tenues.has(c)).map((c) => `${table}.${c}`);
    });
    expect(laissees.sort()).toEqual(Object.keys(LAISSEES).sort());
    // Et chaque colonne tenue existe.
    for (const table of Object.keys(PROJECT_TABLE_RULES)) {
      const noms = new Set(ana.s.db.all<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name));
      expect(authoredColumns(table, COURANTE).filter((c) => !noms.has(c)), table).toEqual([]);
    }
  });

  it('créer, archiver et changer ce qu’un autre a créé restent permis ; poser le nom d’un autre est refusé partout', async () => {
    const { bo, cleo, projectId } = await trois();
    const label = (await ana.call('label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels.find((l) => l.name === 'Urgent')!.id;
    const analyse = await ana.call('analysis.create', { projectId, kind: 'swot', title: 'Forces et faiblesses' } as never) as { id: string; rev: number };
    await tour(ana, bo, cleo);
    // Bo change, puis archive, ce qu'Ana a créé : le nom d'Ana y reste, celui de Bo dit qui a archivé.
    await bo.call('label.update', { projectId, id: label, name: 'Très urgent' });
    await bo.call('analysis.archive', { projectId, id: analyse.id, rev: analyse.rev });
    await tour(bo, ana, cleo);
    for (const o of [ana, bo, cleo]) {
      expect(o.s.db.get('SELECT name, created_by FROM labels WHERE id = ?', label)).toEqual({ name: 'Très urgent', created_by: 'Ana' });
      expect(o.s.db.get('SELECT created_by, archived_by FROM analyses WHERE id = ?', analyse.id)).toEqual({ created_by: 'Ana', archived_by: 'Bo' });
      expect(refuses(o)).toEqual([]);
    }
    force(cleo, 'UPDATE analyses SET archived_by = ? WHERE id = ?', 'Ana', analyse.id);
    await tour(cleo, ana, bo);
    force(cleo, 'UPDATE projects SET created_by = ? WHERE id = ?', 'Bo', projectId);
    await tour(cleo, ana, bo);
    for (const o of [ana, bo]) {
      expect(o.s.db.get('SELECT archived_by FROM analyses WHERE id = ?', analyse.id)).toEqual({ archived_by: 'Bo' });
      expect(o.s.db.get('SELECT created_by FROM projects WHERE id = ?', projectId)).toEqual({ created_by: 'Ana' });
      expect(refuses(o)).toHaveLength(2);
    }
  }, 120_000);

  it('deux réponses à la même proposition : reprendre celle d’un autre la signe du nom de qui la reprend', async () => {
    const { bo, cleo, projectId } = await trois();
    const p = await ana.call('proposals.create', { projectId, kind: 'create', targetTypeKey: 'action', payload: { title: 'Refaire la page d’accueil', fields: {} }, sourceKind: 'manual' } as never) as { id: string };
    await tour(ana, bo, cleo);
    await bo.call('proposals.reject', { id: p.id, note: 'Trop tôt' });
    await cleo.call('proposals.reject', { id: p.id, note: 'Trop cher' });
    await tour(bo, cleo, ana, bo, cleo);
    const lue = (o: Ordinateur) => o.s.db.get<{ decided_by: string; decision_note: string }>('SELECT decided_by, decision_note FROM proposals WHERE id = ?', p.id)!;
    const montree = lue(bo);
    const qui = montree.decided_by === 'Cleo' ? bo : cleo;
    const entry = (await qui.call('team.review', {})).entries.find((e) => e.kind === 'value')!;
    // La personne dont la réponse n'est pas montrée reprend la sienne : son nom. Puis l'autre reprend celle-là : son nom à elle.
    await qui.call('team.settleReview', { id: entry.id, mark: entry.mark, choice: { kind: 'other', key: entry.others[0]!.key } });
    await tour(qui, ana, bo, cleo);
    for (const o of [ana, bo, cleo]) expect(lue(o)).toMatchObject({ decided_by: qui.nom });
  }, 120_000);
});

describe('avec une équipe d’avant', () => {
  equipeAssemblee(() => {
    RULES.edition = 3;
  });

  it('un envoi d’avant cette règle garde ce qu’il avait écrit ; la suite suit la nouvelle règle', async () => {
    const { bo, cleo, projectId } = await trois();
    const label = (await bo.call('label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels.find((l) => l.name === 'Urgent')!.id;
    await tour(bo, ana, cleo);
    force(bo, 'UPDATE labels SET created_by = ? WHERE id = ?', 'Ana', label);
    await tour(bo, ana, cleo);
    RULES.edition = COURANTE;
    for (const o of [ana, bo, cleo]) await metAJour(o);
    await tour(ana, bo, cleo, ana, bo, cleo);
    for (const o of [ana, bo, cleo]) expect(o.s.db.get('SELECT created_by FROM labels WHERE id = ?', label)).toEqual({ created_by: 'Ana' });
    force(cleo, 'UPDATE labels SET created_by = ? WHERE id = ?', 'Bo', label);
    await tour(cleo, ana, bo);
    for (const o of [ana, bo]) expect(o.s.db.get('SELECT created_by FROM labels WHERE id = ?', label)).toEqual({ created_by: 'Ana' });
  }, 150_000);
});
