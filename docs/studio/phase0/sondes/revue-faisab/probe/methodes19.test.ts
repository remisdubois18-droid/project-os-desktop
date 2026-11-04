import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { BUILTIN_METHODS } from '/home/user/project-os-desktop/src/core/methods/builtin/index';
import { METHOD_LIBRARY } from '/home/user/project-os-desktop/src/core/methods/library/index';
import { simulateMethod } from '/home/user/project-os-desktop/src/core/studio/simulation';
import { validateMethodDefinition } from '/home/user/project-os-desktop/src/core/domain/method-validation';
import { MethodDefinitionSchema } from '/home/user/project-os-desktop/src/core/contracts/method';

it('19 méthodes : simulation et forme', () => {
  const defs = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)];
  const lines: string[] = [`total=${defs.length}`];
  for (const d of defs) {
    const v = validateMethodDefinition(d);
    const r = simulateMethod(d) as any;
    const f = (r.findings ?? []) as any[];
    const by: Record<string, number> = {};
    for (const x of f) by[`${x.rule}/${x.severity}`] = (by[`${x.rule}/${x.severity}`] ?? 0) + 1;
    lines.push(`${d.key}@${d.version} valid=${v.ok ?? (v as any).valid ?? JSON.stringify(Object.keys(v))} issues=${(v as any).issues?.length} types=${d.objectTypes.length} phases=${d.phases.length} closureDecider=${(d as any).closure?.deciderRole ?? '-'} sim=${JSON.stringify(by)}`);
  }
  const v2 = MethodDefinitionSchema.safeParse({ ...defs[0], formatVersion: 2 });
  lines.push(`formatVersion2 accepted by v1 schema: ${v2.success}`);
  writeFileSync('/tmp/claude-0/-home-user-project-os-desktop/e9dd576e-a829-543a-98e2-9dc0c5d3b861/scratchpad/studio-phase0/revue-faisab/methodes19.txt', lines.join('\n'));
});
