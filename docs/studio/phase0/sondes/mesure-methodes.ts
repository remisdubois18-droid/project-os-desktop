// Mesure en lecture seule : structure des méthodes fournies (builtin + bibliothèque pret.*).
import { BUILTIN_METHODS } from '/home/user/project-os-desktop/src/core/methods/builtin/index';
import { METHOD_LIBRARY } from '/home/user/project-os-desktop/src/core/methods/library/index';
import { validateMethodDefinition } from '/home/user/project-os-desktop/src/core/domain/method-validation';

const all = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)];
const rows = all.map((d) => {
  const progressTypes = d.objectTypes.filter((t) => t.workflow && !t.traits.some((x) => x === 'risk' || x === 'cost'));
  const v = validateMethodDefinition(d);
  return {
    id: `${d.key}@${d.version}`,
    valid: v.ok,
    phases: d.phases.map((p) => p.key).join('>') || '-',
    exitMilestones: d.phases.filter((p) => p.exit).length,
    closure: d.closure ? `oui(${d.closure.checks.length} prérequis)` : 'non',
    milestoneTraitTypes: d.objectTypes.filter((t) => t.traits.includes('milestone')).map((t) => t.key).join(',') || '-',
    deliverableTraitTypes: d.objectTypes.filter((t) => t.traits.includes('deliverable')).map((t) => t.key).join(',') || '-',
    progressCounts: progressTypes.map((t) => `${t.key}[${t.traits.join('|') || '-'}]`).join(','),
    modules: Object.keys(d.modules ?? {}).join(','),
    projectRoles: (d.projectRoles ?? []).length,
  };
});
for (const r of rows) console.log(JSON.stringify(r));
