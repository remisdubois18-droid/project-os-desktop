/**
 * Défaut planning-2 : importer un planning perdait la fin et les responsables, parce que « Fin », « Date de fin » ou « Noms des ressources »
 * n'étaient proposés pour aucun champ. Intitulés de Microsoft Project et des tableaux courants, en français et en anglais ; les imports qui
 * marchaient déjà (registres, listes simples) proposent toujours la même chose.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findType } from '../../src/core/domain/method-model';
import { buildPlan, importTargets, readTable, suggestMapping } from '../../src/core/imports';
import { MSPDI_TASK_HEADERS } from '../../src/core/imports/mspdi';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';

const targetsOf = (def: MethodDefinition, typeKey: string) => importTargets(def, findType(def, typeKey)!, { externalKey: true });
/** Intitulé → champ proposé, sans les colonnes laissées de côté. */
const proposed = (headers: readonly string[], def: MethodDefinition = phasesMethod, typeKey = 'action') =>
  Object.fromEntries(suggestMapping([...headers], targetsOf(def, typeKey)).flatMap((t, i) => (t ? [[headers[i]!, t]] : [])));

describe('intitulés d’un planning', () => {
  it('XML de projet : titre, début, fin et responsable sont proposés, pas le numéro de ligne', () => {
    expect(proposed(MSPDI_TASK_HEADERS)).toEqual({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance', 'Noms des ressources': 'field:responsable' });
  });

  it.each([
    [['N°', 'Mode Tâche', 'Nom de la tâche', 'Durée', 'Début', 'Fin', 'Prédécesseurs', 'Noms ressources'], ['Nom de la tâche', 'Début', 'Fin', 'Noms ressources']],
    [['ID', 'Task Mode', 'Task Name', 'Duration', 'Start', 'Finish', 'Predecessors', 'Resource Names', '% Complete'], ['Task Name', 'Start', 'Finish', 'Resource Names']],
    [['ID', 'Task_Name', 'Start_Date', 'Finish_Date', 'Resource_Names'], ['Task_Name', 'Start_Date', 'Finish_Date', 'Resource_Names']],
    [['WBS', 'Tâche', 'Début planifié', 'Fin planifiée', 'Durée', 'Ressource'], ['Tâche', 'Début planifié', 'Fin planifiée', 'Ressource']],
    [['Tâche', 'Début prévu', 'Fin prévue', 'Responsable', '% achevé'], ['Tâche', 'Début prévu', 'Fin prévue', 'Responsable']],
    [['Nom de la tâche', 'Date de début', 'Date de fin', 'Ressources'], ['Nom de la tâche', 'Date de début', 'Date de fin', 'Ressources']],
    [['Task', 'Planned start', 'Planned finish', 'Resource'], ['Task', 'Planned start', 'Planned finish', 'Resource']],
    [['Name', 'Begin date', 'End date', 'Resources'], ['Name', 'Begin date', 'End date', 'Resources']],
    [['WBS', 'Task Name', 'Start', 'End', 'Assigned To'], ['Task Name', 'Start', 'End', 'Assigned To']],
    [['Tâche', 'Date de début prévue', 'Date de fin prévue', 'Nom de la ressource'], ['Tâche', 'Date de début prévue', 'Date de fin prévue', 'Nom de la ressource']],
  ])('%j', (headers, [title, start, end, who]) => {
    expect(proposed(headers)).toEqual({ [title!]: 'title', [start!]: 'field:debut', [end!]: 'field:echeance', [who!]: 'field:responsable' });
  });

  it('accents, casse, espaces et tirets n’empêchent rien', () => {
    expect(proposed(['  NOM DE LA TACHE ', 'debut', 'date  de FIN', 'noms-des-ressources'])).toEqual({ '  NOM DE LA TACHE ': 'title', debut: 'field:debut', 'date  de FIN': 'field:echeance', 'noms-des-ressources': 'field:responsable' });
    expect(proposed(['TaskName', 'StartDate', 'FinishDate', 'ResourceNames'])).toEqual({ TaskName: 'title', StartDate: 'field:debut', FinishDate: 'field:echeance', ResourceNames: 'field:responsable' });
  });

  it('un livrable et une période (début et fin) reçoivent aussi leurs dates', () => {
    expect(proposed(['Nom', 'Début', 'Fin', 'Noms des ressources'], phasesMethod, 'livrable')).toEqual({ Nom: 'title', Fin: 'field:echeance', 'Noms des ressources': 'field:responsable' });
    expect(proposed(['Name', 'Start', 'Finish'], phasesMethod, 'campagne')).toEqual({ Name: 'title', Start: 'field:debut', Finish: 'field:fin' });
  });
});

describe('un seul champ par colonne, une seule colonne par champ', () => {
  it('l’intitulé exact garde sa place, où qu’il soit dans le tableau', () => {
    expect(proposed(['Tâche', 'Fin', 'Échéance'])).toEqual({ Tâche: 'title', Échéance: 'field:echeance' });
    expect(proposed(['Nom', 'Ressource', 'Responsable'])).toEqual({ Nom: 'title', Responsable: 'field:responsable' });
    expect(proposed(['Nom', 'Début planifié', 'Début', 'Fin planifiée', 'Fin'])).toEqual({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' });
  });

  it('les autres dates d’un planning ne prennent jamais la place du début ou de la fin', () => {
    expect(proposed(['Nom', 'Début réel', 'Fin réelle', 'Début de référence', 'Fin de référence', 'Prédécesseurs'])).toEqual({ Nom: 'title' });
    expect(proposed(['Task Name', 'Actual Finish', 'Baseline Finish', 'Deadline', 'Finish', 'Predecessors'])).toEqual({ 'Task Name': 'title', Finish: 'field:echeance' });
    // « Summary » dit oui ou non dans Microsoft Project ; c'est le titre dans d'autres outils.
    expect(proposed(['Summary', 'Name', 'Finish', 'Outline Level'])).toEqual({ Name: 'title', Finish: 'field:echeance' });
  });

  it('aucun champ n’est proposé deux fois, pour chaque type et chaque intitulé doublé', () => {
    const headers = ['Fin', 'Fin', 'Date de fin', 'Finish', 'Début', 'Start', 'Ressource', 'Noms des ressources', 'Tâche', 'Nom', 'N°', 'ID'];
    for (const def of [simpleMethod, phasesMethod]) {
      for (const type of def.objectTypes) {
        const used = suggestMapping(headers, targetsOf(def, type.key)).filter((t) => t !== '');
        expect(new Set(used).size, type.key).toBe(used.length);
      }
    }
  });
});

describe('« N° » d’un planning', () => {
  const plan = (text: string) => buildPlan({ table: readTable(text, ';'), def: simpleMethod, type: findType(simpleMethod, 'action')!, existing: [], currentPhase: null, settings: {}, fileName: 'planning.csv' });

  it('n’est pas une référence ; la référence écrite comme telle le reste', () => {
    for (const number of ['N°', 'No', 'Numéro', 'ID', 'Identifiant']) expect(proposed([number, 'Nom', 'Début', 'Fin', 'Prédécesseurs'])).not.toHaveProperty([number]);
    expect(proposed(['N°', 'Tâche', 'Début', 'Fin', 'Durée'])).not.toHaveProperty(['N°']);
    expect(proposed(['N°', 'Référence', 'Nom', 'Prédécesseurs'])).toMatchObject({ Référence: 'ref' });
  });

  it('distingue toujours deux tâches de même nom : aucune n’est écartée', () => {
    const p = plan('N°;Nom;Début;Fin;Prédécesseurs\n1;Recueil;04/01/2027;08/01/2027;\n2;Recueil;11/01/2027;15/01/2027;1');
    expect(p.rows.map((r) => r.status)).toEqual(['create', 'create']);
    expect(p.rows[1]!.warnings.join(' ')).toContain('Même titre que la ligne 2');
    expect(p.rows.map((r) => r.patch)).toEqual([{ debut: '2027-01-04', echeance: '2027-01-08' }, { debut: '2027-01-11', echeance: '2027-01-15' }]);
  });

  it('la même ligne copiée deux fois reste un doublon', () => {
    const p = plan('N°;Nom;Prédécesseurs\n1;Recueil;\n1;Recueil;');
    expect(p.rows.map((r) => r.status)).toEqual(['create', 'skip']);
  });
});

describe('les imports qui marchaient proposent toujours la même chose', () => {
  it.each<[string, string, string[], string[]]>([
    ['risque', 'registre des risques', ['N°', 'Risque', 'Description', 'Probabilité', 'Impact', 'Propriétaire', 'Échéance du traitement', 'Statut'], ['ref', '', 'field:description', 'field:probabilite', 'field:impact', 'field:proprietaire', 'field:echeance_traitement', 'state']],
    ['risque', 'registre avec durée', ['ID', 'Intitulé', 'Cause', 'Famille', 'Durée'], ['ref', 'title', 'field:cause', 'field:famille', '']],
    ['action', 'liste simple', ['N°', 'Action', 'Titre', 'Responsable', 'Échéance', 'Statut', 'Priorité'], ['ref', '', 'title', 'field:responsable', 'field:echeance', 'state', 'field:priorite']],
    ['action', 'liste datée', ['Numéro', 'Tâche', 'Début', 'Échéance', 'Responsable'], ['ref', 'title', 'field:debut', 'field:echeance', 'field:responsable']],
    ['action', 'première colonne gardée', ['Intitulé', 'Titre', 'Due date', 'Deadline'], ['title', '', 'field:echeance', '']],
    ['action', 'export de tickets', ['Issue key', 'Summary', 'Status', 'Assignee', 'Due date'], ['externalKey', 'title', 'state', 'field:responsable', 'field:echeance']],
    ['decision', 'décisions', ['Réf', 'Objet', 'Décideur', 'Date de décision'], ['ref', 'title', 'field:decideur', 'field:date_decision']],
    ['marche', 'marchés', ['Titre', 'Date de début', 'Date de fin', 'Responsable'], ['title', 'field:date_debut', 'field:date_fin', 'field:gestionnaire']],
    ['campagne', 'campagnes', ['Titre', 'Début', 'Fin'], ['title', 'field:debut', 'field:fin']],
    ['mise_en_production', 'mises en production', ['Titre', 'Date de bascule', 'Fin de la bascule'], ['title', 'field:debut', 'field:fin']],
    ['partie_prenante', 'parties prenantes', ['Nom', 'Personne', 'Influence', 'Intérêt', 'Ressources'], ['title', 'field:personne', 'field:influence', 'field:interet', '']],
  ])('%s : %s', (typeKey, _name, headers, expected) => {
    expect(suggestMapping(headers, targetsOf(phasesMethod, typeKey))).toEqual(expected);
  });
});
