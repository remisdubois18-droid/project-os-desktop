/* Relecture : constats de simulation des 19 méthodes fournies (aucune écriture). */
import { BUILTIN_METHODS } from '/home/user/project-os-desktop/src/core/methods/builtin/index';
import { METHOD_LIBRARY } from '/home/user/project-os-desktop/src/core/methods/library/index';
import { simulateMethod } from '/home/user/project-os-desktop/src/core/studio/simulation';
import { validateMethodDefinition } from '/home/user/project-os-desktop/src/core/domain/method-validation';

it('constats des méthodes fournies', () => {
  const defs = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e: any) => e.definition ?? e.method ?? e)];
  console.log('nombre', defs.length);
  for (const d of defs) {
    const v = validateMethodDefinition(d);
    const r = simulateMethod(d);
    const byRule: Record<string, number> = {};
    for (const f of r.findings) byRule[`${f.rule}/${f.severity}`] = (byRule[`${f.rule}/${f.severity}`] ?? 0) + 1;
    const deep = (c: any, n = 0): number => (c && typeof c === 'object' ? Math.max(n, ...Object.values(c).map((x) => deep(x, n + 1))) : n);
    console.log(`${d.key}@${d.version} ok=${v.ok} phases=${d.phases.length} types=${d.objectTypes.length} profondeurJSON=${deep(d)} ${JSON.stringify(byRule)}`);
  }
});
