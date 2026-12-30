/**
 * Mandat D-288, tranche j2b (vague 4) — règles du noyau.
 *
 * (a) Visa « Favorable avec réserves » (D-291, Q14 : « l'auteur peut l'exclure ») : membre facultatif `reserves` de la preuve
 *     exigée, valable au niveau « visas » seulement ; absent = « accepté » (comportement d'avant) ; « Défavorable » ne fait jamais
 *     preuve ; un visa changé en « Favorable » fait preuve.
 * (b) Sections « à rédiger » (D-291, Q23 : « oui, en le montrant ») : une seule règle `sectionsToWrite(blocks)`, qui compte les
 *     valeurs reliées encore au marqueur « [Valeur absente : À rédiger… » (libellé nommé de doc-b3 ou ancien libellé), jamais les
 *     autres valeurs absentes ; une lecture impossible n'est jamais rendue comme 0.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { MethodDefinitionV2Schema } from '../../src/core/contracts/method-v2';
import { missingMarker } from '../../src/core/documents/wordml';
import { redactionLabel, sectionsToWrite, sectionsToWriteOf, sectionsToWriteText } from '../../src/core/documents/sources';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { carrierEvidence, evidenceOf, RESERVES_EXCLUDED_LABEL, withDeliverableEvidence, type DocumentEvidenceFacts, type EvidenceSources } from '../../src/core/domain/obligations';
import { phasesMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

type Souple = any;

/** Méthode au format 2 : une sorte « Procès-verbal » (trait document), un rôle « Sponsor », un « PV de recette » attendu au Cadrage. */
function methode(evidence?: unknown): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.j2b';
  d.formatVersion = 2;
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  d.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: d.objectTypes[0].workflow, fields: [] });
  d.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: d.phases[0].key, typeKey: 'pv', obligation: 'required', ...(evidence ? { evidence } : {}) }];
  return d as MethodDefinition;
}

const role: Pick<EvidenceSources, 'role'> = { role: (key) => ({ key, label: 'Sponsor', person: 'Marie Martin', accountId: null }) };
const facts = (verdict: string | null, version = 2): DocumentEvidenceFacts => ({
  versions: 2,
  currentVersion: 2,
  lastValidatedVersion: 2,
  circuits: [{ version, state: 'open', reviewers: [{ accountId: null, name: 'Marie Martin', verdict }] }],
});
const VISA = { level: 'visa' as const, visaRoles: ['sponsor'] };
const EXCLU = { evidence: { ...VISA, reserves: 'excluded' as const } };
const RESERVES_GAP = 'visa de Marie Martin (« Sponsor ») avec réserves sur la version 2 : la méthode demande un visa favorable sans réserve';

describe('j2b (a) — schéma et validation du membre « reserves »', () => {
  it('le schéma accepte « accepted » et « excluded » au niveau visas, refuse une autre valeur', () => {
    const ok = (evidence: unknown) => MethodDefinitionV2Schema.safeParse(methode(evidence)).success;
    expect(ok({ ...VISA, reserves: 'excluded' })).toBe(true);
    expect(ok({ ...VISA, reserves: 'accepted' })).toBe(true);
    expect(ok({ ...VISA, reserves: 'jamais' })).toBe(false);
    expect(ok(VISA)).toBe(true);
  });

  it('M6 — hors du niveau « visas », le membre est refusé à la validation, au chemin du membre', () => {
    const issues = (evidence: unknown) => validateMethodDefinition(methode(evidence)).issues.filter((i) => String(i.path).includes('evidence'));
    for (const level of ['state', 'file', 'version']) {
      const found = issues({ level, reserves: 'excluded' });
      expect(found.map((i) => i.path), level).toEqual(['deliverables[0].evidence.reserves']);
      expect(found[0]!.message).toContain('« PV de recette »');
    }
    expect(issues({ ...VISA, reserves: 'excluded' })).toEqual([]);
  });

  it('evidenceOf rend l’option ; absente, rien n’est exclu ; hors visas, jamais lue', () => {
    expect(evidenceOf(EXCLU).reserves).toBe('excluded');
    expect(evidenceOf({ evidence: VISA }).reserves).not.toBe('excluded');
    expect(evidenceOf({ evidence: { level: 'file', reserves: 'excluded' } as Souple }).reserves).not.toBe('excluded');
  });
});

describe('j2b (a) — jugement du porteur (règle unique carrierEvidence)', () => {
  it('M1 — option « excluded » : un visa avec réserves ne fait pas preuve ; le manque est dit, de sorte « reserves »', () => {
    expect(carrierEvidence(EXCLU, true, facts('favorable_with_reserves'), role)).toEqual({ gaps: [{ kind: 'reserves', text: RESERVES_GAP }], version: null });
  });

  it('M2 — par défaut (membre absent ou « accepted »), un visa avec réserves suffit, comme avant', () => {
    expect(carrierEvidence({ evidence: VISA }, true, facts('favorable_with_reserves'), role)).toEqual({ gaps: [], version: 2 });
    expect(carrierEvidence({ evidence: { ...VISA, reserves: 'accepted' } }, true, facts('favorable_with_reserves'), role)).toEqual({ gaps: [], version: 2 });
  });

  it('M3 — « Défavorable » ne fait jamais preuve, avec ou sans l’option', () => {
    for (const d of [EXCLU, { evidence: VISA }]) {
      expect(carrierEvidence(d, true, facts('unfavorable'), role).gaps.map((g) => g.kind)).toEqual(['visa']);
    }
  });

  it('visa changé en « Favorable » : la preuve est faite, la version est gardée', () => {
    expect(carrierEvidence(EXCLU, true, facts('favorable'), role)).toEqual({ gaps: [], version: 2 });
  });

  it('un visa avec réserves sur une autre version n’est pas cité comme « visé » quand l’option l’exclut', () => {
    const f: DocumentEvidenceFacts = { versions: 2, currentVersion: 2, lastValidatedVersion: 2, circuits: [{ version: 1, state: 'closed', reviewers: [{ accountId: null, name: 'Marie Martin', verdict: 'favorable_with_reserves' }] }] };
    expect(carrierEvidence(EXCLU, true, f, role).gaps.map((g) => g.text)).toEqual(['visa de Marie Martin (« Sponsor ») manquant sur la version 2']);
    expect(carrierEvidence({ evidence: VISA }, true, f, role).gaps.map((g) => g.text)).toEqual(['visa de Marie Martin (« Sponsor ») manquant sur la version 2, visé en version 1 seulement']);
  });
});

describe('j2b (a) — Studio : réglage gardé au niveau « visas » seulement ; libellé unique', () => {
  it('withDeliverableEvidence garde « excluded » au niveau visas, le retire ailleurs ; « accepted » n’écrit rien (forme minimale)', () => {
    const def = methode(VISA);
    const r1 = withDeliverableEvidence(def, 'doc_pv', { ...VISA, reserves: 'excluded' });
    expect('def' in r1 && r1.def.deliverables![0]!.evidence).toEqual({ level: 'visa', visaRoles: ['sponsor'], reserves: 'excluded' });
    const r2 = withDeliverableEvidence((r1 as { def: MethodDefinition }).def, 'doc_pv', { level: 'version', reserves: 'excluded' });
    expect('def' in r2 && r2.def.deliverables![0]!.evidence).toEqual({ level: 'version' });
    const r3 = withDeliverableEvidence(def, 'doc_pv', { ...VISA, reserves: 'accepted' });
    expect('def' in r3 && r3.def.deliverables![0]!.evidence).toEqual({ level: 'visa', visaRoles: ['sponsor'] });
  });

  it('libellé unique de la case', () => {
    expect(RESERVES_EXCLUDED_LABEL).toBe('Un visa « Favorable avec réserves » ne suffit pas');
  });

  it('comparaison des versions de méthode : « visa avec réserves : accepté → exclu » (même niveau, v4-suites B)', () => {
    const changes = diffMethods(methode(VISA), methode({ ...VISA, reserves: 'excluded' }));
    expect(JSON.stringify(changes)).toContain('visa avec réserves : accepté → exclu');
  });

  it('bibliothèque inchangée : aucune méthode fournie ne porte le membre « reserves » de la preuve', () => {
    // CH-RD-M (D-294) : le bloc `modules.quality` porte désormais un rôle `reserves` ; seul le membre de la preuve est visé ici.
    // Suite de STU-08 : un champ du type Document s'appelle aussi « reserves » ; on cherche donc le membre (`"reserves":`), pas le mot.
    for (const e of METHOD_LIBRARY) {
      const { modules, ...rest } = e.definition as MethodDefinition & { modules?: Record<string, unknown> };
      const { quality, visits: _visits, ...others } = modules ?? {}; // « Réserves et visites » (D-791) a son propre rôle « reserves »
      expect(JSON.stringify({ ...rest, modules: others }), e.definition.key).not.toContain('"reserves":');
      // Tranche atelier-exigence (2026-12-10) : Cycle en V 2.3.0 et AgilePM 1.3.0 déclarent aussi le rôle « Exigences » ; leurs suivantes le gardent.
      if (`${e.definition.key}@${e.definition.version}` === 'pret.cycle_v@2.6.0') {
        // D-870 : essais et anomalies, déjà dans la méthode, sont enfin déclarés à la recette.
        expect(Object.keys(quality as object)).toEqual(['requirements', 'tests', 'anomalies', 'reserves']);
        expect((quality as { reserves: unknown }).reserves).toEqual({ typeKey: 'reserve' });
        continue;
      }
      if (`${e.definition.key}@${e.definition.version}` === 'pret.cycle_v@2.7.0') {
        // D-1232 : campagnes et exécutions ; la réserve peut nommer sa campagne, jamais la preuve.
        expect(Object.keys(quality as object)).toEqual(['requirements', 'tests', 'campaigns', 'executions', 'anomalies', 'reserves']);
        expect((quality as { reserves: unknown }).reserves).toEqual({ typeKey: 'reserve', campaignField: 'campagne' });
        continue;
      }
      const exigences = ['pret.cycle_v@2.3.0', 'pret.agilepm@1.3.0', 'pret.cycle_v@2.4.0', 'pret.agilepm@1.4.0', 'pret.cycle_v@2.5.0', 'pret.agilepm@1.5.0', 'pret.agilepm@1.6.0'].includes(`${e.definition.key}@${e.definition.version}`);
      if (quality !== undefined) expect(quality, e.definition.key).toEqual(exigences ? { requirements: { typeKey: 'exigence' }, reserves: { typeKey: 'reserve' } } : { reserves: { typeKey: 'reserve' } });
    }
  });
});

/* ------------------------------------------------------------------ (b) Sections « à rédiger » */

const link = (text: string, missing = true) => ({ key: text, text, missing });
const MARK = (slot: string) => missingMarker(redactionLabel(slot));
const OLD = missingMarker('À rédiger dans le document');

describe('j2b (b) — sectionsToWrite : une seule règle de comptage', () => {
  const blocks: NativeBlock[] = [
    { kind: 'title', text: 'Note de cadrage', links: [] },
    { kind: 'heading', text: 'Contexte', links: [] },
    { kind: 'text', text: MARK('contexte'), links: [link(MARK('contexte'))], spans: [] },
    { kind: 'text', text: MARK('besoin'), links: [link(MARK('besoin'))], spans: [] },
    { kind: 'field', label: 'Responsable', text: missingMarker('Chef de projet'), links: [link(missingMarker('Chef de projet'))] },
    { kind: 'text', text: OLD, links: [link(OLD)], spans: [] },
    { kind: 'table', columns: ['Action'], rows: [{ cells: [MARK('actions')], links: [[link(MARK('actions'))]] }, { cells: ['Fait'], links: [[link('Fait', false)]] }] },
    { kind: 'text', text: 'Rédigé', links: [link('Rédigé', false)], spans: [] },
    { kind: 'locked', reason: 'image', preview: '[image]' },
  ];

  it('M4 — compte les sections « à rédiger » (libellé nommé, ancien libellé, cellule de tableau), jamais une autre valeur absente', () => {
    expect(sectionsToWrite(blocks)).toBe(4);
    expect(sectionsToWrite([])).toBe(0);
  });

  it('un texte rédigé (lien gardé, marqueur parti) ne compte plus', () => {
    const v2 = blocks.map((b) => (b.kind === 'text' && b.text === MARK('besoin') ? { ...b, text: 'Besoin rédigé', links: [link('Besoin rédigé', false)] } : b));
    expect(sectionsToWrite(v2)).toBe(3);
  });

  it('espaces autour du marqueur : la section compte (comme MISSING_MARKER_RE)', () => {
    const spaced = ` ${MARK('contexte')}  `;
    expect(sectionsToWrite([{ kind: 'text', text: spaced, links: [link(spaced)], spans: [] }])).toBe(1);
    const oldSpaced = `\u00a0${OLD} `;
    expect(sectionsToWrite([{ kind: 'text', text: oldSpaced, links: [link(oldSpaced)], spans: [] }])).toBe(1);
  });

  it('M9 (relance 1, B1) — un bloc verrouillé qui montre un marqueur, ou dont l’aperçu est tronqué : aucun nombre (jamais trop bas)', () => {
    // Exemple de la relecture : trois marqueurs, le deuxième dans un paragraphe centré, le troisième dans un paragraphe stylé.
    const trois: NativeBlock[] = [
      { kind: 'text', text: MARK('contexte'), links: [link(MARK('contexte'))], spans: [] },
      { kind: 'locked', reason: 'alignement', preview: MARK('besoin') },
      { kind: 'locked', reason: 'style', preview: `Objectifs : ${OLD}` },
    ];
    expect(sectionsToWriteOf({ editable: true, blocks: trois })).toBeNull();
    expect(sectionsToWriteOf({ editable: true, blocks: [trois[0]!, { kind: 'locked', reason: 'style', preview: OLD }] })).toBeNull();
    // Aperçu tronqué (300 caractères puis « … », lockedPreview) : ce qui suit n'est pas lisible.
    const long = `${'x'.repeat(300)}…`;
    expect(sectionsToWriteOf({ editable: true, blocks: [trois[0]!, { kind: 'locked', reason: 'style', preview: long }] })).toBeNull();
    expect(sectionsToWriteOf({ editable: true, blocks: [trois[0]!, { kind: 'locked', reason: 'style', preview: 'Texte stylé…' }] })).toBeNull();
    // Bloc verrouillé sans marqueur et aperçu entier : le nombre est dit.
    expect(sectionsToWriteOf({ editable: true, blocks: [trois[0]!, { kind: 'locked', reason: 'style', preview: 'Titre stylé' }] })).toBe(1);
  });

  it('M5 — une version non lisible en blocs (pas un DOCX, refus) : aucun nombre, jamais 0', () => {
    expect(sectionsToWriteOf({ editable: false, blocks: [] })).toBeNull();
    expect(sectionsToWriteOf(null)).toBeNull();
    expect(sectionsToWriteOf({ editable: true, blocks })).toBe(4);
  });

  it('texte : accord du nombre, version citée ; rien pour 0', () => {
    expect(sectionsToWriteText(13, 1)).toBe('13 sections à rédiger dans la version 1');
    expect(sectionsToWriteText(1, 2)).toBe('1 section à rédiger dans la version 2');
    expect(sectionsToWriteText(0, 2)).toBeNull();
    expect(sectionsToWriteText(null, 2)).toBeNull();
  });
});
