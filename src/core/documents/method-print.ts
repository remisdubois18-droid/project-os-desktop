/**
 * Fiche d'une méthode (D-598, UC-07) : document imprimable commun (`PrintDocument`), tiré de la seule définition. Elle se lit sans
 * Project OS : aucun nom interne, une partie sans contenu n'est pas écrite. Noyau pur.
 */
import type { MethodVersionRecord } from '../contracts/entities';
import type { MethodDefinition, MilestoneDef } from '../contracts/method';
import { autoCreateText } from '../domain/auto-create';
import { flowText, methodFlows } from '../domain/method-flows';
import { reservationWords } from '../domain/passage-who';
import { interpretMethod } from '../domain/method-reader';
import { moduleColumns } from '../domain/view-columns';
import { plural } from '../domain/text';
import { resolveMeetingsConfig } from '../meetings/config';
import { describeConditions } from '../studio/condition-builder';
import { BUILTIN_COLUMNS, CATEGORY_LABELS, describeEffect, FIELD_TYPE_LABELS, fieldDetails, rollupDetails, stateAdvice, VIEW_KIND_LABELS, viewStartWords } from '../studio/method-words';
import { describeCheck } from '../studio/milestone-editing';
import { ruleSentence } from '../studio/rule-editing';
import { starterItems } from '../studio/starter-items';
import type { PrintDocument, PrintTable } from './print-html';

const FIELD_COLUMNS = ['Champ', 'Sorte', 'Obligatoire', 'Détails'];
const STATUS_WORDS = { draft: 'Brouillon', published: 'Publiée', deprecated: 'Archivée' } as const;

function fieldRows(def: MethodDefinition, fields: MethodDefinition['projectFields']): string[][] {
  return fields.map((f) => [f.label, FIELD_TYPE_LABELS[f.type], f.required ? 'Oui' : f.requiredWhen ? 'Sous condition' : 'Non', fieldDetails(f, def, fields)]);
}

export function methodPrintDocument(record: Pick<MethodVersionRecord, 'name' | 'version' | 'status' | 'appliesTo' | 'releaseNote' | 'definition'>, footer: string): PrintDocument {
  const def = record.definition;
  const typeLabel = (key: string) => def.objectTypes.find((t) => t.key === key)?.label ?? key;
  const typePlural = (key: string) => def.objectTypes.find((t) => t.key === key)?.pluralLabel ?? key;
  const stepLabel = (key: string | null | undefined) => (key === undefined ? 'Étape en cours' : key === null ? 'Tout le projet' : def.phases.find((p) => p.key === key)?.label ?? key);
  const roleLabel = (key: string) => def.projectRoles?.find((r) => r.key === key)?.label ?? key;
  const tables: PrintTable[] = [];
  const add = (heading: string, columns: string[], rows: string[][]) => {
    if (rows.length > 0) tables.push({ heading, columns, rows });
  };

  add(
    'Présentation',
    ['Information', 'Contenu'],
    (
      [
        ['Description', def.description],
        ['À quels projets', record.appliesTo],
        ['Version', `${record.version}, ${STATUS_WORDS[record.status].toLocaleLowerCase('fr-FR')}`],
        ['Note de version', record.releaseNote],
        ['Étapes', plural(def.phases.length, 'étape', 'étapes', 'Aucune étape imposée')],
      ] as [string, string | null | undefined][]
    ).flatMap(([k, v]) => (v?.trim() ? [[k, v.trim()]] : [])),
  );

  const decision = (m: MilestoneDef | undefined, inPhase: boolean): string => {
    if (!m || (m.checks.length === 0 && !m.deciderRole)) return 'Simple décision';
    return [
      ...m.checks.map((c) => `${c.message} (${describeCheck(def, c, inPhase)})`),
      ...(m.deciderRole ? [`Décide : ${roleLabel(m.deciderRole)}${m.strict ? ' (décision refusée aux autres personnes)' : ''}`] : []),
      ...(m.derogable ? ['Exception justifiée permise'] : []),
    ].join(' ; ');
  };
  const unit = interpretMethod(def).durationUnit === 'work' ? 'jour de travail' : 'jour';
  add(
    'Étapes',
    ['Étape', 'But', 'Durée indicative', 'Pour en sortir'],
    [
      ...def.phases.map((p, i) => [
        `${i + 1}. ${p.label}`,
        p.description ?? '',
        p.suggestedDurationDays ? plural(p.suggestedDurationDays, unit, unit === 'jour' ? 'jours' : 'jours de travail') : '',
        decision(p.exit, true),
      ]),
      ...(def.phases.length > 0 || def.closure ? [['Clôture du projet', '', '', decision(def.closure, false)]] : []),
    ],
  );
  add(
    'Points de validation',
    ['Étape', 'Point', 'Niveau', 'Ce qui est vérifié'],
    def.phases.flatMap((p) => (p.points ?? []).map((x) => [p.label, x.label, x.level === 'required' ? 'Obligatoire' : 'Pour information', decision(x, true)])),
  );
  // La colonne n'apparaît que si la méthode crée quelque chose d'office (D-767).
  const autoDocuments = (def.deliverables ?? []).some((d) => d.autoCreate);
  const autoMeetings = (def.expectedMeetings ?? []).some((m) => m.autoCreate);
  add(
    'Documents attendus',
    ['Étape', 'Document', 'Obligatoire', 'Précisions', ...(autoDocuments ? ['Création'] : [])],
    (def.deliverables ?? []).map((d) => [stepLabel(d.phase), d.label, d.obligation === 'required' ? 'Oui' : 'Non', d.description ?? '', ...(autoDocuments ? [autoCreateText(d, 'deliverable')] : [])]),
  );
  const meetingTypes = resolveMeetingsConfig(def).config.meetingTypes;
  add(
    'Réunions attendues',
    ['Étape', 'Réunion', 'Obligatoire', 'But', 'Participants', ...(autoMeetings ? ['Création'] : [])],
    (def.expectedMeetings ?? []).map((m) => [stepLabel(m.phase), m.label, m.obligation === 'required' ? 'Oui' : 'Non', m.objective ?? meetingTypes.find((t) => t.key === m.meetingType)?.label ?? '', (m.roles ?? []).map(roleLabel).join(', '), ...(autoMeetings ? [autoCreateText(m, 'meeting')] : [])]),
  );
  add('Rôles du projet', ['Rôle', 'Description'], (def.projectRoles ?? []).map((r) => [r.label, r.description ?? '']));
  add(
    'Règles de la méthode',
    ['Règle', 'En clair'],
    (def.conditionalRules ?? []).map((r) => [r.label ?? '', ruleSentence(def, r).inClear]),
  );
  add('Fiche du projet', FIELD_COLUMNS, fieldRows(def, def.projectFields));

  for (const t of def.objectTypes) {
    const flow = def.workflows.find((w) => w.key === t.workflow);
    add(`${t.pluralLabel} : champs`, FIELD_COLUMNS, fieldRows(def, t.fields));
    if (flow) {
      const told = flow.states.some((s) => stateAdvice(s, def.projectFields).length > 0);
      const states = Object.fromEntries(flow.states.map((s) => [s.key, s.label]));
      add(
        `${t.pluralLabel} : statuts`,
        ['Statut', 'Catégorie', ...(told ? ['Consigne'] : []), 'Passages permis'],
        flow.states.map((s) => [
          s.key === flow.initial ? `${s.label} (au départ)` : s.label,
          CATEGORY_LABELS[s.category],
          ...(told ? [stateAdvice(s, def.projectFields).join(' ')] : []),
          !flow.transitions
            ? 'Vers tout autre statut'
            : flow.transitions
                .filter((x) => x.to !== s.key && (x.from === '*' || x.from.includes(s.key)) && (!x.typeKeys || x.typeKeys.includes(t.key)))
                .map((x) => {
                  const notes = [
                    ...(x.conditions?.length ? [describeConditions(x.conditions, { fields: t.fields, stateLabels: states })] : []),
                    ...(x.ask?.length ? [`demande ${x.ask.map((a) => t.fields.find((f) => f.key === a.field)?.label ?? a.field).join(', ')}`] : []),
                    ...(x.set?.length ? [x.set.map((e) => describeEffect(e, t.fields)).join(', ')] : []),
                    ...reservationWords(x, def.projectRoles ?? []),
                    ...(x.commentRequired ? ['commentaire obligatoire'] : []),
                  ];
                  return `${states[x.to] ?? x.to}${notes.length ? ` (${notes.join(' ; ')})` : ''}`;
                })
                .join(' · ') || 'Aucun',
        ]),
      );
    }
    add(`${t.pluralLabel} : totaux`, ['Total', 'Calcul'], (t.rollups ?? []).map((r) => [r.label, rollupDetails(def, r)]));
    add(`${t.pluralLabel} : contrôles`, ['Contrôle', 'Effet'], (t.rules ?? []).map((r) => [r.message, r.severity === 'error' ? 'Empêche d’enregistrer' : 'Alerte']));
  }

  add('Automatismes proposés aux projets', ['Automatisme', 'En clair'], methodFlows(def).map((f) => [f.name, flowText(f.spec, def)]));

  const columnLabel = (c: string) => BUILTIN_COLUMNS[c] ?? moduleColumns(def).find((m) => m.key === c)?.label ?? def.objectTypes.flatMap((t) => t.fields).find((f) => f.key === c)?.label ?? c;
  add(
    'Vues',
    ['Vue', 'Présentation', 'Montre', 'Colonnes', 'À l’ouverture'],
    def.views.map((v) => [v.label, VIEW_KIND_LABELS[v.kind], v.typeKeys.map(typePlural).join(', '), (v.columns ?? []).map(columnLabel).join(', '), viewStartWords(def, v).join(' · ')]),
  );
  add(
    'Éléments proposés à la création d’un projet',
    ['Sorte', 'Titre', 'Étape', 'Explication'],
    starterItems(def).map((i) => [typeLabel(i.typeKey), i.title, stepLabel(i.phase), i.description ?? '']),
  );
  return { title: record.name, subtitle: `Méthode de projet, version ${record.version}`, tables, footer, orientation: 'portrait' };
}
