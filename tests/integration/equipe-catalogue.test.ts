/** D-532 : chaque table, valeur unique, protection et règle de plusieurs colonnes de la base a sa règle d'échange. Un ajout au schéma passe par ici. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FROZEN, FROZEN_COLUMNS, KEPT_HERE, UNIQUE_RULES, type Catalog } from '../../src/backend/modules/team/changes/catalog';
import { ouvrirPoste, type Poste } from '../helpers/postes';

let p: Poste;
let catalogue: Catalog;
beforeAll(async () => {
  p = await ouvrirPoste('Ana');
  catalogue = p.changes.catalog;
});
afterAll(() => p.fermer());

/** Tables échangées. Une table de plus : dire ce que deviennent deux saisies faites en même temps, puis l'ajouter. */
const ECHANGEES = [
  'analyses', 'automation_buttons', 'automation_card_repeats', 'automation_due_occurrences', 'automation_due_repeats', 'automation_rules',
  'automation_runs', 'automation_settings', 'board_archived_cards', 'board_archived_columns', 'board_card_covers', 'board_card_template_entries',
  'board_card_template_labels', 'board_card_templates', 'board_column_looks', 'board_columns', 'board_display', 'board_done', 'board_extra', 'board_intake', 'board_limits',
  'board_placements', 'board_status_choice', 'board_views', 'booking_cancel_notices', 'bookings_slots', 'bookings_things', 'card_comment_threads', 'card_comments', 'card_files', 'checklist_items', 'checklist_lists', 'communications',
  'diagram_templates', 'doc_review_circuits', 'doc_review_reviewers', 'document_charter', 'document_details', 'document_folders', 'document_shelves', 'document_template_links', 'document_template_versions', 'document_templates', 'document_versions', 'events', 'flow_due', 'flow_runs', 'flow_times', 'flows', 'form_defs', 'form_receipts',
  'import_batches', 'import_mappings', 'import_rows', 'items', 'label_assignments', 'labels', 'links', 'mailsend_phrases', 'meeting_agenda',
  'meeting_attachments', 'meeting_details', 'meeting_minutes', 'meeting_minutes_drafts', 'meeting_participants', 'meeting_proposals', 'message_templates', 'method_versions',
  'migration_resolutions', 'milestone_decisions', 'people', 'people_cited',
  'plan_studies', 'portfolio_arbitration_projects', 'portfolio_arbitrations', 'portfolio_criteria', 'portfolio_freeze_projects', 'portfolio_freezes',
  'portfolio_goal_gains', 'portfolio_goal_measures', 'portfolio_goal_projects', 'portfolio_goals', 'portfolio_programs', 'portfolio_release_types', 'portfolio_request_decisions',
  'portfolio_request_scores', 'portfolio_requests', 'portfolio_selections', 'progress_reports', 'project_baselines', 'project_migrations', 'project_phases', 'project_templates',
  'projects', 'proposals', 'provider_project_rules', 'resources_assignments', 'resources_capacities', 'rule_fired', 'rule_runs', 'rule_settings', 'runsheet_steps', 'runsheets', 'sealed_keys', 'sealed_notes', 'sealed_rates', 'suppliers_cards', 'survey_defs', 'survey_responses', 'timesheets_entries',
  'timesheets_remaining', 'timesheets_review_settings', 'timesheets_visas', 'trash_purges', 'work_templates', 'workcal_people',
  'workcal_person_days', 'workcal_person_rhythms', 'workcal_project_days', 'workcal_team', 'workcal_team_days', 'workcal_team_rhythms',
];

/** Contenu de chaque `CHECK (…)` d'une table, parenthèses comprises. */
function controles(sql: string): string[] {
  const out: string[] = [];
  for (const m of sql.replace(/--.*$/gm, '').matchAll(/CHECK\s*\(/gi)) {
    const texte = sql.replace(/--.*$/gm, '');
    let n = 1;
    let i = m.index + m[0].length;
    for (; n > 0; i++) n += texte[i] === '(' ? 1 : texte[i] === ')' ? -1 : 0;
    out.push(texte.slice(m.index + m[0].length, i - 1).replace(/\s+/g, ' ').trim());
  }
  return out;
}

describe('classement des tables échangées', () => {
  it('la liste est celle attendue', () => {
    const nouvelles = catalogue.tables.map((t) => t.name).filter((t) => !ECHANGEES.includes(t));
    const quoi = 'Ajoutez-la à ECHANGEES, avec dans `modules/team/changes/catalog.ts` ce qu’elle devient quand deux ordinateurs l’écrivent en même temps ; ou à KEPT_HERE si elle reste sur le poste.';
    expect(nouvelles, `Table de projet nouvelle, pas encore prévue pour l’équipe (D-532) : ${nouvelles.join(', ')}. ${quoi}`).toEqual([]);
    expect(catalogue.tables.map((t) => t.name).sort()).toEqual(ECHANGEES);
    for (const nom of Object.keys(KEPT_HERE)) expect(p.s.db.get('SELECT 1 AS x FROM sqlite_master WHERE name = ?', nom), nom).toBeDefined();
  });

  it('chaque valeur unique a sa règle, et chaque règle sa valeur', () => {
    const attendues: string[] = [];
    for (const t of catalogue.tables) {
      for (const i of p.s.db.all<{ name: string; origin: string }>(`SELECT name, origin FROM pragma_index_list('${t.name}') WHERE "unique" = 1`)) {
        const colonnes = p.s.db.all<{ name: string }>(`SELECT name FROM pragma_index_info('${i.name}') ORDER BY seqno`).map((c) => c.name);
        if (colonnes.join() !== t.key.join()) attendues.push(`${t.name}(${colonnes.join()})`);
      }
    }
    const regles = Object.entries(UNIQUE_RULES).flatMap(([t, l]) => l.filter((r) => r.kind !== 'apart').map((r) => `${t}(${r.columns.join()})`));
    const sansRegle = attendues.filter((v) => !regles.includes(v));
    expect(sansRegle, `Valeur unique sans règle d’échange (D-532) : ${sansRegle.join(', ')}. Dites dans UNIQUE_RULES (\`modules/team/changes/catalog.ts\`) laquelle de deux lignes la garde.`).toEqual([]);
    expect(regles.sort()).toEqual(attendues.sort());
  });

  it('chaque table protégée est connue comme figée', () => {
    const protegees = new Set(p.s.db.all<{ tbl_name: string; sql: string }>("SELECT tbl_name, sql FROM sqlite_master WHERE type = 'trigger' AND sql LIKE '%RAISE%' AND name NOT LIKE '%json_guard%' AND name NOT LIKE '%no_overlap%'").map((r) => r.tbl_name));
    // La copie d'état d'un changement de méthode ne change jamais non plus, sans que la base le dise.
    const regle = catalogue.tables.filter((t) => t.frozen.size > 0 && !(t.name in FROZEN_COLUMNS)).map((t) => t.name);
    expect(regle.sort()).toEqual(catalogue.tables.filter((t) => protegees.has(t.name)).map((t) => t.name).sort());
    expect([...FROZEN].filter((t) => !catalogue.byName.has(t))).toEqual([]);
  });

  it('chaque période qui ne peut en chevaucher une autre a sa règle', () => {
    const gardees = p.s.db.all<{ tbl_name: string }>("SELECT DISTINCT tbl_name FROM sqlite_master WHERE type = 'trigger' AND name LIKE '%no_overlap%'").map((r) => r.tbl_name);
    expect(Object.entries(UNIQUE_RULES).filter(([, l]) => l.some((r) => r.kind === 'apart')).map(([t]) => t)).toEqual(gardees);
  });

  it('les colonnes qu’un contrôle lie partent ensemble', () => {
    const seules: string[] = [];
    let vus = 0;
    for (const t of catalogue.tables) {
      const { sql } = p.s.db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", t.name)!;
      for (const c of controles(sql)) {
        const colonnes = t.columns.filter((x) => new RegExp(`\\b${x}\\b`).test(c.replace(/'[^']*'/g, "''")));
        if (colonnes.length < 2 || colonnes.every((x) => t.frozen.has(x))) continue;
        vus++;
        const groupe = t.together.get(colonnes[0]!) ?? [];
        if (!colonnes.every((x) => groupe.includes(x))) seules.push(`${t.name} : ${c}`);
      }
    }
    expect(vus).toBeGreaterThan(2);
    expect(seules).toEqual([]);
  });

  it('aucune écriture ne remplace une ligne échangée en la supprimant sans le dire', () => {
    const fichiers = (d: string): string[] => readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? fichiers(f) : f.endsWith('.ts') ? [f] : []; });
    const trouvees = fichiers('src/backend').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:INSERT\s+OR\s+REPLACE|\bREPLACE)\s+INTO\s+(\w+)/gi)].filter((m) => catalogue.byName.has(m[1]!)).map((m) => `${f} : ${m[1]}`));
    expect(trouvees).toEqual([]);
  });
});
