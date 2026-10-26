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

function headersOf(tool: string, file: string): string[] {
  const text = readFileSync(join(__dirname, '../fixtures/imports', tool, file), 'utf8');
  return readTable(text, ',').headers;
}
const profile = (key: string): ToolProfile => TOOL_PROFILES.find((p) => p.key === key)!;

describe('profils d’outils', () => {
  it('cinq profils, chacun avec ses sources marquées [N] (aucune page lue)', () => {
    expect(TOOL_PROFILES.map((p) => p.key)).toEqual(['jira', 'microsoft-project', 'smartsheet', 'asana', 'monday']);
    for (const p of TOOL_PROFILES) expect(p.sources).toBe('[N]');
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
