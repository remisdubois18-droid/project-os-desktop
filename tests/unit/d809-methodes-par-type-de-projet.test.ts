/**
 * D-809 à D-811 (ajout 9 de la revue par type de projet) : cinq méthodes écrites pour un type de projet, avec leurs rubriques, et le
 * registre des enseignements dans les cinq méthodes prêtes à l'emploi qui ne l'avaient pas.
 */
import { describe, expect, it } from 'vitest';
import { validateBookingsBlock } from '../../src/core/bookings';
import { validateChangesBlock } from '../../src/core/changes/config';
import { validateComplianceBlock } from '../../src/core/compliance/config';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { validateDeliverablesBlock } from '../../src/core/deliverables/config';
import { validateFinanceBlock } from '../../src/core/finance/config';
import { validateFollowupsBlock } from '../../src/core/followups/config';
import { validateGuestsConfig } from '../../src/core/guests/config';
import { validateIncomeBlock } from '../../src/core/income/config';
import { validateMeetingsConfig } from '../../src/core/meetings/config';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { validateProcurementBlock } from '../../src/core/procurement/config';
import { validateQualityBlock } from '../../src/core/quality/config';
import { validateRaidBlock } from '../../src/core/raid/config';
import { validateRisksBlock } from '../../src/core/risks/config';
import { validateRolloutBlock } from '../../src/core/rollout/config';
import { validateRunsheetsBlock } from '../../src/core/runsheets/model';
import { validateSitelogBlock } from '../../src/core/sitelog/config';
import { validateStakeholdersConfig } from '../../src/core/stakeholders/config';
import { libraryChoices } from '../../src/core/studio/library';
import { simulateMethod } from '../../src/core/studio/simulation';
import { starterBlockIssues } from '../../src/core/studio/starter-items';
import { validateTrainingBlock } from '../../src/core/training/config';
import { validateVisitsBlock } from '../../src/core/visits/config';

const find = (key: string, version: string): MethodDefinition => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version)!.definition;

/** Rubriques propres au type de projet, en plus du socle (risques, budget, réunions, réserves, suites). */
const RUBRIQUES: Record<string, string[]> = {
  'pret.achat_materiel': ['procurement'],
  'pret.deploiement': ['procurement', 'rollout', 'training', 'runsheets'],
  'pret.travaux': ['procurement', 'visits', 'compliance', 'changes'],
  'pret.evenement': ['procurement', 'income', 'runsheets', 'bookings', 'stakeholders'],
  'pret.accompagnement': ['rollout', 'training', 'stakeholders'],
};
/** Toutes leurs versions : la 1.0.0 et, depuis l'audit du 2026-12-29 (D-873), la 1.1.0. */
const METIERS = METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key in RUBRIQUES);

const CHECKS: Record<string, (block: unknown, def: MethodDefinition) => unknown[]> = {
  risks: validateRisksBlock,
  raid: validateRaidBlock,
  finance: validateFinanceBlock,
  deliverables: validateDeliverablesBlock,
  quality: validateQualityBlock,
  changes: validateChangesBlock,
  stakeholders: (b, d) => validateStakeholdersConfig(b, d).issues,
  meetings: (b) => validateMeetingsConfig(b).issues,
  procurement: validateProcurementBlock,
  rollout: validateRolloutBlock,
  training: validateTrainingBlock,
  guests: (b, d) => validateGuestsConfig(b, d).issues,
  compliance: validateComplianceBlock,
  visits: validateVisitsBlock,
  sitelog: validateSitelogBlock,
  income: validateIncomeBlock,
  followups: validateFollowupsBlock,
  runsheets: validateRunsheetsBlock,
  bookings: validateBookingsBlock,
  starter: (_b, d) => starterBlockIssues(d),
};

/** Tous les textes d'une définition. */
const texts = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []);

describe('D-809 — méthodes par type de projet', () => {
  it.each(METIERS.map((d) => [`${d.name} ${d.version}`, d] as const))('%s : définition, réglages de chaque rubrique et éléments de départ valables, aucune alerte à l’essai', (_n, d) => {
    expect(validateMethodDefinition(d).issues).toEqual([]);
    for (const [key, block] of Object.entries(d.modules ?? {})) {
      expect(CHECKS[key], `réglage « ${key} » sans contrôle dans cet essai`).toBeDefined();
      expect(CHECKS[key]!(block, d), key).toEqual([]);
    }
    expect(simulateMethod(d).warnings).toBe(0);
  });

  it.each(METIERS.map((d) => [`${d.name} ${d.version}`, d] as const))('%s : porte ses rubriques, les suites du projet et les enseignements', (_n, d) => {
    expect(Object.keys(d.modules ?? {})).toEqual(expect.arrayContaining(['risks', 'finance', 'meetings', 'quality', 'followups', ...RUBRIQUES[d.key]!]));
    // D-1343 : le journal de chantier est entré avec la 1.3.0.
    if (d.key === 'pret.travaux') expect(d.modules?.sitelog !== undefined).toBe(d.version >= '1.3.0');
    expect(d.phases.at(-1)!.deliverableTypes).toContain('enseignement');
  });

  it('aucun point d’une étape ne demande un élément que la méthode ne connaît pas', () => {
    for (const d of METIERS) {
      const types = new Set(d.objectTypes.map((t) => t.key));
      for (const p of d.phases) {
        for (const t of p.deliverableTypes ?? []) expect(types.has(t), `${d.key} ${p.key} ${t}`).toBe(true);
        for (const m of [...(p.points ?? []), ...(p.exit ? [p.exit] : [])]) for (const c of m.checks) if ('typeKeys' in c) for (const t of c.typeKeys ?? []) expect(types.has(t), `${d.key} ${m.label} ${t}`).toBe(true);
      }
    }
  });

  it('phrases de 25 mots au plus', () => {
    for (const d of METIERS)
      for (const text of texts(d)) for (const sentence of text.split(/(?<=[.!?])\s+/)) expect(sentence.split(/\s+/).filter((w) => /\p{L}|\d/u.test(w)).length, sentence).toBeLessThanOrEqual(25);
  });
});

describe('D-810 — types de projet et façons de gérer séparés', () => {
  it('seules les cinq méthodes par type de projet sont marquées, chacune avec son idée', () => {
    expect(libraryChoices([]).filter((e) => e.projectType).map((e) => e.definition.key)).toEqual(Object.keys(RUBRIQUES));
    expect(libraryChoices([]).filter((e) => !e.projectType)).toHaveLength(10);
  });
});

describe('D-811 — registre des enseignements des autres méthodes prêtes à l’emploi', () => {
  const PAIRES = [['pret.cycle_v', '2.4.0', '2.5.0'], ['pret.flux', '2.4.0', '2.5.0'], ['pret.services', '2.4.0', '2.5.0'], ['pret.agilepm', '1.4.0', '1.5.0'], ['pret.safe', '1.4.0', '1.5.0']] as const;

  it.each(PAIRES)('%s %s → %s : seulement le registre en plus', (key, before, after) => {
    const next = structuredClone(find(key, after));
    expect(validateMethodDefinition(next).issues).toEqual([]);
    expect(next.objectTypes.pop()!.key).toBe('enseignement');
    expect(next.workflows.pop()!.key).toBe('enseignement');
    expect(next.views.pop()!.key).toBe('enseignements');
    expect(next.phases.at(-1)!.deliverableTypes!.pop()).toBe('enseignement');
    next.version = before;
    expect(canonicalJson(next)).toBe(canonicalJson(find(key, before)));
  });

  it('toute méthode prête à l’emploi, dans sa dernière version, a le registre', () => {
    for (const e of libraryChoices([])) expect(e.definition.objectTypes.some((t) => t.key === 'enseignement'), e.definition.key).toBe(true);
  });
});
