/** Condition « objets liés » dans un pack (fiche SCR-A1c, UC-10, UC-14) : acceptée seule, citations vérifiées à l'insertion. */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Condition, MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { simpleMethod_1_2_0 } from '../../src/core/methods/builtin';
import { buildElementPack, contentFromMethod, insertWorkflow, parseElementPack, serializeElementPack, workflowElementIssues } from '../../src/core/packs';

const checksumOf = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex');
const META = { key: 'liens', version: '1.0.0', name: 'Liens', description: '', author: '', createdAt: '2026-10-25T10:00:00.000Z', software: { name: 'Project OS', version: '0.6.0' } };

function sourceWith(condition: Condition): MethodDefinition {
  const def: MethodDefinition = structuredClone(simpleMethod_1_2_0);
  def.workflows.find((w) => w.key === 'reunion')!.transitions = [{ from: ['planifiee'], to: 'tenue', conditions: [condition] }, { from: '*', to: 'annulee' }];
  return def;
}
const GOOD: Condition = { op: 'linked', typeKey: 'action', via: { link: 'meetings.agenda_item' }, states: ['a_faire'], require: 'none' };
const BAD: Condition = { ...GOOD, typeKey: 'fantome' } as Condition;

describe('SCR-A1c : pack avec condition « objets liés »', () => {
  it('est accepté à l’export, à la sérialisation et à l’import', () => {
    const content = contentFromMethod(sourceWith(GOOD), { workflows: ['reunion'], forms: [] }, []);
    expect(workflowElementIssues(content.workflows[0]!)).toEqual([]);
    const pack = buildElementPack(META, content, checksumOf);
    expect(parseElementPack(serializeElementPack(pack), checksumOf)).toEqual(pack);
  });

  it('une citation fausse n’est pas bloquée dans le pack mais refusée à l’insertion dans un brouillon réel', () => {
    const content = contentFromMethod(sourceWith(BAD), { workflows: ['reunion'], forms: [] }, []);
    expect(workflowElementIssues(content.workflows[0]!)).toEqual([]);
    const draft: MethodDefinition = structuredClone(simpleMethod_1_2_0);
    const r = insertWorkflow(draft, content.workflows[0]!, { label: 'Réunion importée' });
    expect(r.definition).toBeNull();
    expect(r.issues.map((i) => i.message).join(' ')).toContain('type inconnu : fantome');
  });
});
