/**
 * Profils d'export des outils de gestion de projet (UC-06, CONN-S1a) : en-têtes d'une fixture fabriquée → mapping
 * attendu ; colonne inconnue ignorée ; statuts de l'outil → états de la méthode ; synonymes élargis sans régression.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findType } from '../../src/core/domain/method-model';
import { importTargets, readTable, suggestMapping } from '../../src/core/imports';
import { simpleMethod } from '../../src/core/methods/builtin';
import { applyToolProfile, TOOL_PROFILES, type ToolProfile } from '../../src/core/imports/profiles';

const def = simpleMethod;
const targets = importTargets(def, findType(def, 'action')!, { externalKey: true });

function headersOf(tool: string, file: string, delimiter: ',' | ';' = ','): string[] {
  const text = readFileSync(join(__dirname, '../fixtures/imports', tool, file), 'utf8');
  return readTable(text, delimiter).headers;
}
const profile = (key: string): ToolProfile => TOOL_PROFILES.find((p) => p.key === key)!;

describe('profils d’outils', () => {
  it('neuf profils ; les cinq premiers gardent leurs sources marquées [N] (aucune page lue)', () => {
    expect(TOOL_PROFILES.map((p) => p.key)).toEqual(['jira', 'microsoft-project', 'smartsheet', 'asana', 'monday', 'redmine', 'openproject', 'gitlab', 'azure-devops']);
    for (const p of TOOL_PROFILES.slice(0, 5)) expect(p.sources).toBe('[N]');
  });

  it('Jira : en-têtes de la fixture → mapping ; la clé de ticket alimente la clé externe, jamais la référence ; le type n’est pas deviné', () => {
    const h = headersOf('jira', 'export-1.csv');
    const r = applyToolProfile(profile('jira'), h, targets);
    expect(r.mapping).toEqual(['title', 'externalKey', '', 'state', 'field:responsable', 'field:echeance', 'field:description']);
    expect(r.unrecognized).toEqual(['Issue Type']);
    expect(r.source).toBe('jira');
  });

  it('Jira : la colonne « Référence ProjectOS » alimente la référence de rapprochement', () => {
    const r = applyToolProfile(profile('jira'), headersOf('jira', 'export-2.csv'), targets);
    expect(r.mapping[7]).toBe('ref');
    expect(r.mapping[1]).toBe('externalKey');
  });

  it('Jira : statuts de l’outil → états de la méthode ; valeur hors liste non devinée', () => {
    const r = applyToolProfile(profile('jira'), headersOf('jira', 'export-1.csv'), targets);
    expect(r.valueMappings.state).toMatchObject({ 'To Do': 'a_faire', 'In Progress': 'en_cours', Done: 'terminee', Blocked: 'bloquee' });
    expect(r.valueMappings.state).not.toHaveProperty('Waiting for customer');
  });

  it('Jira en français', () => {
    const r = applyToolProfile(profile('jira'), ['Résumé', 'Clé de ticket', 'Statut', 'Responsable', 'Date d’échéance'], targets);
    expect(r.mapping).toEqual(['title', 'externalKey', 'state', 'field:responsable', 'field:echeance']);
  });

  it('Microsoft Project : nom, dates, ressources ; pas de statut ; durée (calculée) et % non importés', () => {
    const r = applyToolProfile(profile('microsoft-project'), headersOf('microsoft-project', 'export.csv'), targets);
    expect(r.mapping).toEqual(['', 'title', '', 'field:debut', 'field:echeance', '', '', 'field:responsable', 'field:description']);
    expect(r.unrecognized).toEqual(['ID', 'Duration', '% Complete', 'Predecessors']);
    expect(r.valueMappings).toEqual({});
  });

  it('Smartsheet', () => {
    const r = applyToolProfile(profile('smartsheet'), headersOf('smartsheet', 'export.csv'), targets);
    expect(r.mapping).toEqual(['title', 'field:responsable', 'state', 'field:debut', 'field:echeance', '', '', '', 'field:description']);
    expect(r.valueMappings.state).toMatchObject({ Complete: 'terminee', 'In Progress': 'en_cours', 'On Hold': 'bloquee' });
  });

  it('Asana : la section tient lieu de statut', () => {
    const r = applyToolProfile(profile('asana'), headersOf('asana', 'export-1.csv'), targets);
    expect(r.mapping[4]).toBe('title');
    expect(r.mapping[5]).toBe('state');
    expect(r.mapping[6]).toBe('field:responsable');
    expect(r.mapping[8]).toBe('field:debut');
    expect(r.mapping[9]).toBe('field:echeance');
    expect(r.mapping[11]).toBe('field:description');
    expect(r.mapping[0]).toBe('externalKey');
    expect(r.valueMappings.state).toMatchObject({ 'To do': 'a_faire', Doing: 'en_cours', Done: 'terminee' });
  });

  it('monday.com', () => {
    const r = applyToolProfile(profile('monday'), headersOf('monday', 'export.csv'), targets);
    expect(r.mapping).toEqual(['title', 'field:responsable', 'state', 'field:echeance', 'field:description']);
    expect(r.valueMappings.state).toMatchObject({ 'Working on it': 'en_cours', Done: 'terminee', Stuck: 'bloquee' });
  });

  it('colonne inconnue ignorée, jamais devinée ; une cible n’est alimentée que par une colonne', () => {
    const r = applyToolProfile(profile('jira'), ['Summary', 'Colonne maison', 'Name', 'Status'], targets);
    expect(r.mapping).toEqual(['title', '', '', 'state']);
    expect(r.unrecognized).toEqual(['Colonne maison', 'Name']);
  });

  it('une cible absente de la méthode (champ inexistant) n’est pas proposée', () => {
    const noFields = targets.filter((t) => !t.key.startsWith('field:'));
    const r = applyToolProfile(profile('jira'), ['Summary', 'Assignee', 'Due date'], noFields);
    expect(r.mapping).toEqual(['title', '', '']);
    expect(r.unrecognized).toEqual(['Assignee', 'Due date']);
  });

  it('méthode sans état correspondant : aucune correspondance de valeur inventée', () => {
    const noMatch = targets.map((t) => (t.key === 'state' ? { ...t, values: [{ key: 'x', label: 'Quelque chose' }] } : t));
    expect(applyToolProfile(profile('jira'), ['Summary', 'Status'], noMatch).valueMappings).toEqual({});
  });
});

describe('synonymes élargis', () => {
  it('reconnaissent des en-têtes courants sans profil', () => {
    const m = suggestMapping(['Summary', 'Assignee', 'Due date', 'Task Name'], targets);
    expect(m).toEqual(['title', 'field:responsable', 'field:echeance', '']);
  });
  it('ne changent pas les correspondances existantes', () => {
    expect(suggestMapping(['Titre', 'Statut', 'Référence', 'Échéance'], targets)).toEqual(['title', 'state', 'ref', 'field:echeance']);
  });
});

describe('clé externe des profils (CONN-S1b)', () => {
  it('Microsoft Project : « Unique ID » est une clé ; « ID » (numéro de ligne, instable) ne l’est pas', () => {
    const r = applyToolProfile(profile('microsoft-project'), ['ID', 'Unique ID', 'Name'], targets);
    expect(r.mapping).toEqual(['', 'externalKey', 'title']);
    expect(r.unrecognized).toEqual(['ID']);
  });
  it('monday.com et Smartsheet', () => {
    expect(applyToolProfile(profile('monday'), ['ID', 'Name'], targets).mapping).toEqual(['externalKey', 'title']);
    expect(applyToolProfile(profile('smartsheet'), ['Row ID', 'Task Name'], targets).mapping).toEqual(['externalKey', 'title']);
  });
});

describe('profils des outils sur site (CONN-S1a2)', () => {
  const onSite = ['redmine', 'openproject', 'gitlab', 'azure-devops'];

  it('« lu dans le code » exige la citation (chemin, branche, date) ; sinon [N] sans citation inventée', () => {
    for (const key of onSite) {
      const p = profile(key);
      if (p.sources === 'lu dans le code') {
        expect(p.read?.length ?? 0).toBeGreaterThan(0);
        for (const r of p.read!) expect(r).toMatch(/^[\w.-]+\/[\w.-]+ @ [\w.-]+ : \S+ \(lu le 2026-10-26\)$/);
      } else {
        expect(p.sources).toBe('[N]');
        expect(p.read ?? []).toEqual([]);
      }
    }
    expect(profile('redmine').sources).toBe('lu dans le code');
    expect(profile('openproject').sources).toBe('lu dans le code');
    expect(profile('gitlab').sources).toBe('lu dans le code');
    expect(profile('azure-devops').sources).toBe('[N]');
  });

  it('le numéro de ticket (#, ID, Issue ID) va à la clé externe, jamais à la référence, pour les quatre outils', () => {
    for (const [key, header] of [['redmine', '#'], ['openproject', 'id'], ['openproject', 'ID'], ['gitlab', 'Issue ID'], ['azure-devops', 'ID']] as const) {
      const r = applyToolProfile(profile(key), [header], targets);
      expect(r.mapping, `${key} ${header}`).toEqual(['externalKey']);
      expect(r.source).toBe(key);
    }
  });

  it('Redmine en français (point-virgule, BOM) : colonnes lues dans fr.yml', () => {
    const r = applyToolProfile(profile('redmine'), headersOf('redmine', 'export-1.csv', ';'), targets);
    expect(r.mapping).toEqual(['externalKey', '', '', 'state', '', 'title', '', 'field:responsable', '', 'field:debut', 'field:echeance', '']);
    expect(r.unrecognized).toEqual(['Projet', 'Tracker', 'Priorité', 'Auteur', 'Mis-à-jour', '% réalisé']);
    expect(r.valueMappings.state).toMatchObject({ Nouveau: 'a_faire', 'En cours': 'en_cours', Fermé: 'terminee', Rejeté: 'annulee' });
    expect(r.valueMappings.state).not.toHaveProperty('Commentaire');
  });

  it('Redmine en anglais', () => {
    const r = applyToolProfile(profile('redmine'), headersOf('redmine', 'export-en.csv'), targets);
    expect(r.mapping).toEqual(['externalKey', '', '', 'state', '', 'title', '', 'field:responsable', '', 'field:debut', 'field:echeance', '']);
    expect(r.valueMappings.state).toMatchObject({ New: 'a_faire', 'In Progress': 'en_cours', Closed: 'terminee', Rejected: 'annulee' });
  });

  it('OpenProject en anglais (premier en-tête « id » en minuscules, lu dans le code) et en français', () => {
    const en = applyToolProfile(profile('openproject'), headersOf('openproject', 'export-en.csv'), targets);
    expect(en.mapping).toEqual(['externalKey', '', '', 'title', 'state', 'field:responsable', '', 'field:debut', 'field:echeance', '', 'field:description']);
    expect(en.unrecognized).toEqual(['Project', 'Type', 'Accountable', '% Complete']);
    const fr = applyToolProfile(profile('openproject'), headersOf('openproject', 'export-fr.csv'), targets);
    expect(fr.mapping).toEqual(['externalKey', '', '', 'title', 'state', 'field:responsable', '', 'field:debut', 'field:echeance', '', 'field:description']);
    expect(fr.unrecognized).toEqual(['Projet', 'Type', 'Responsable', '% réalisé']);
  });

  it('OpenProject : le responsable (« Accountable ») n’est pas pris pour la personne assignée', () => {
    const r = applyToolProfile(profile('openproject'), ['Subject', 'Accountable', 'Responsable'], targets);
    expect(r.mapping).toEqual(['title', '', '']);
  });

  it('GitLab : titre, numéro (Issue ID), état Open/Closed, assigné, échéance ; URL et auteur non importés', () => {
    const r = applyToolProfile(profile('gitlab'), headersOf('gitlab', 'export.csv'), targets);
    expect(r.mapping.slice(0, 9)).toEqual(['title', 'field:description', 'externalKey', '', 'state', '', '', 'field:responsable', '']);
    expect(r.mapping[11]).toBe('field:echeance');
    expect(r.unrecognized).toContain('URL');
    expect(r.unrecognized).toContain('Author');
    expect(r.valueMappings.state).toMatchObject({ Open: 'a_faire', Closed: 'terminee' });
  });

  it('Azure DevOps Server : colonnes et états [N], mêmes règles de clé', () => {
    const r = applyToolProfile(profile('azure-devops'), headersOf('azure-devops', 'export.csv'), targets);
    expect(r.mapping).toEqual(['externalKey', '', 'title', 'state', 'field:responsable', '', '', '', 'field:debut', 'field:echeance']);
    expect(r.unrecognized).toEqual(['Work Item Type', 'Area Path', 'Iteration Path', 'Tags']);
    expect(r.valueMappings.state).toMatchObject({ New: 'a_faire', Active: 'en_cours', Closed: 'terminee', Removed: 'annulee' });
  });

  it('statut renommé par l’administrateur : valeur non reconnue, jamais devinée', () => {
    for (const key of onSite) {
      const r = applyToolProfile(profile(key), ['Title', 'Subject', 'Sujet', 'State', 'Status', 'Statut'], targets);
      expect(r.valueMappings.state ?? {}).not.toHaveProperty('Validé par le comité');
    }
  });

  it('colonne inconnue ignorée ; un profil sur site ne touche pas aux cinq autres', () => {
    const r = applyToolProfile(profile('redmine'), ['Sujet', 'Colonne maison', '#'], targets);
    expect(r.mapping).toEqual(['title', '', 'externalKey']);
    expect(r.unrecognized).toEqual(['Colonne maison']);
    expect(applyToolProfile(profile('jira'), ['#', 'Issue key'], targets).mapping).toEqual(['', 'externalKey']);
  });
});
