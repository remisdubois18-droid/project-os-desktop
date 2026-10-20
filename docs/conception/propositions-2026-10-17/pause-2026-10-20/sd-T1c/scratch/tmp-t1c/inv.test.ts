import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { API_MODULE_PARAMS } from '../../../src/core/contracts/api';
import { buildRules } from '../../../src/core/access/catalog';
import { BACKEND_MODULES } from '../../../src/backend/modules/registry';
import { matchesMethodPattern, SECRET_METHOD_PATTERNS, STATION_METHOD_PATTERNS } from '../../../src/core/contracts/capture';

const RULES = buildRules(API_MODULE_PARAMS);
const OUT = '/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/t1c';
it('inv', () => {
  const out: string[] = [];
  const mods = new Map(BACKEND_MODULES.map((m) => [m.id, m]));
  for (const [mod, schemas] of Object.entries(API_MODULE_PARAMS)) {
    for (const [method, schema] of Object.entries(schemas)) {
      const rule = RULES.get(method)!;
      if (rule.nature === 'read') continue;
      const m = mods.get(mod);
      let reason = 'captured';
      if (matchesMethodPattern(method, SECRET_METHOD_PATTERNS)) reason = 'secret';
      else if (matchesMethodPattern(method, STATION_METHOD_PATTERNS)) reason = 'station';
      else if (BACKEND_MODULES.some((x) => matchesMethodPattern(method, x.replication?.uncapturedMethods ?? []))) reason = 'declared';
      else if (BACKEND_MODULES.some((x) => matchesMethodPattern(method, x.replication?.externalMethods ?? []))) reason = 'external';
      else if (!m?.replication) reason = 'undeclared';
      let keys = '';
      const s = schema as { shape?: Record<string, unknown>; _zod?: { def?: { type?: string; shape?: Record<string, unknown> } } };
      keys = Object.keys(s.shape ?? s._zod?.def?.shape ?? {}).join(',');
      if (!keys) keys = String(s._zod?.def?.type ?? '?');
      out.push(`${mod}\t${method}\t${rule.nature}\t${rule.status}\t${reason}\t${keys}`);
    }
  }
  writeFileSync(`${OUT}/inventory.tsv`, out.join('\n'));
  const rep = BACKEND_MODULES.map(
    (m) =>
      `${m.id}\trepl=${String(!!m.replication)}\treplicated=${(m.replication?.replicatedTables ?? []).join(',')}\tstation=${(m.replication?.stationTables ?? []).join(',')}\tuncapt=${(m.replication?.uncapturedMethods ?? []).join(',')}\text=${(m.replication?.externalMethods ?? []).join(',')}`,
  );
  writeFileSync(`${OUT}/modules.tsv`, rep.join('\n'));
});
