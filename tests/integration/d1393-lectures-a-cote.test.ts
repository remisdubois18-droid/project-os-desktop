/** D-1393 : la fenêtre « à côté » ne demande que des lectures ; toute écriture, tout fichier et tout service en ligne lui sont fermés. */
import { describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { BESIDE_METHODS } from '../../src/core/ui/beside';
import { READ_METHODS } from './f3b-lectures';

/** Lues sans projet : l'inventaire F3B les range à part, leur service ne fait que des lectures. */
const ALSO_READS = ['bookings.list', 'bookings.conflicts', 'bookings.things', 'suppliers.list', 'survey.responses', 'projectfile.relays'];
/** Seuls appels permis de familles fermées par ailleurs : des noms et des réglages, sans clé ni fichier. */
const NAMED = [
  ...['channels', 'list', 'syncs', 'mailAccounts', 'mailSends', 'm365Accounts', 'm365Sends'].map((m) => `connectors.${m}`),
  ...['providers.list', 'providers.localEngine', 'projectfile.relays', 'shell.getShortcutSettings', 'imports.get', 'imports.list', 'extensions.origins'],
];

describe('fenêtre « à côté » : lectures permises', () => {
  it('chaque appel permis existe et est classé comme une lecture', () => {
    const reads: ReadonlySet<string> = new Set([...READ_METHODS, ...ALSO_READS]);
    expect([...BESIDE_METHODS].filter((m) => !(m in API_PARAM_SCHEMAS))).toEqual([]);
    expect([...BESIDE_METHODS].filter((m) => !reads.has(m))).toEqual([]);
  });
  it('rien de ce qui touche au poste, aux secrets ou à un service en ligne', () => {
    const closed = /^(shell|backup|vault|secrets|providers|connectors|batch|updates|publicScreen|extensions|imports|export|projectfile|projectfolder|projectcopy|files)\./;
    expect([...BESIDE_METHODS].filter((m) => closed.test(m)).sort()).toEqual([...NAMED].sort());
  });
});
