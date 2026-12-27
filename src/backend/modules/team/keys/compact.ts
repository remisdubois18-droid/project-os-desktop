/**
 * Corps d'un lot, réduit avant d'être fermé (D-683) : une fois chiffré, il ne se réduit plus.
 *
 * Un lot perdu se refait d'après son contenu, et doit retrouver les octets signés (`closeAgain`, D-546) : le même texte rend donc partout les mêmes octets.
 * La compression de Node ne le promet ni d'une version à l'autre, ni d'un processeur à l'autre. Celle-ci est écrite en JavaScript, à version fixée.
 * `VOCABULARY`, le niveau et la version de `fflate` font partie du format : les changer demande une nouvelle version d'enveloppe (`equipe-compact.test.ts`).
 */
import { inflateRawSync } from 'node:zlib';
import { deflateSync } from 'fflate';
import { TEAM_LIMITS } from '../../../../core/contracts/team';

const cells = (...columns: string[]): string => columns.map((c) => `{"column":"${c}","value":"`).join('"},');
/** Ce que presque tout lot répète : sans lui, un petit lot n'a pas de quoi se réduire. Le plus fréquent à la fin, où il se cite à moindre coût. */
const VOCABULARY = Buffer.from(
  [
    cells('minutes', 'work_date', 'person_id', 'meeting_id', 'document_id', 'version', 'sha256', 'size', 'position', 'label', 'name', 'description', 'kind', 'status', 'source_id', 'target_id', 'link_type', 'item_id', 'body', 'author_id', 'author_name'),
    '"kind":"delete","cells":[]},{"table":"links","key":["","kind":"insert"},{"table":"comments","key":["","kind":"purge","cells":[]},',
    '{"id":"","gestureId":"","memberId":"","method":"items.create","at":"2026-","schema":"","part":{"n":1,"of":1},"rows":[{"table":"items","key":[""],"kind":"insert","cells":[',
    cells('id', 'project_id', 'type_key', 'ref'),
    '"},{"column":"seq","value":2},{"column":"title","value":""},{"column":"state","value":"a_faire"},{"column":"fields","key":"priorite","value":"\\"normale\\""},',
    '{"column":"origin","value":"{\\"kind\\":\\"manual\\"}"},{"column":"created_at","value":"2026-"},{"column":"created_by","value":""},{"column":"updated_at","value":"2026-"},{"column":"updated_by","value":""},',
    ['deleted_at', 'phase', 'rank', 'method_element', 'parent_id', 'percent_complete', 'actual_start', 'actual_end', 'constraint_type', 'constraint_date', 'deadline'].map((c) => `{"column":"${c}","value":null}`).join(','),
    ']},{"table":"events","key":[""],"kind":"insert","cells":[{"column":"changes","value":"[]"},{"column":"data","value":"{\\"ref\\":\\"A-\\",\\"typeKey\\":\\"action\\",\\"title\\":\\"\\",\\"state\\":\\"a_faire\\",\\"fields\\":{\\"priorite\\":\\"normale\\"},\\"phase\\":null,\\"origin\\":{\\"kind\\":\\"manual\\"}}"},',
    '{"id":"","gestureId":"","memberId":"","method":"items.update","at":"2026-","schema":"","part":{"n":1,"of":1},"rows":[{"table":"items","key":[""],"kind":"update","cells":[{"column":"title","value":""},{"column":"updated_at","value":"2026-"},{"column":"updated_by","value":""}]},',
    '{"table":"events","key":[""],"kind":"insert","cells":[',
    cells('id', 'at', 'actor_id', 'actor_name', 'project_id'),
    '"},{"column":"entity_kind","value":"item"},{"column":"entity_id","value":""},{"column":"action","value":"updated"},{"column":"changes","value":"[{\\"field\\":\\"\\",\\"before\\":\\"\\",\\"after\\":\\"\\"}]"},{"column":"data","value":"{\\"ref\\":\\"A-\\"}"},{"column":"correlation_id","value":null}]}],"files":[],"acts":[]}',
  ].join(''),
  'utf8',
);

export const compact = (text: Uint8Array): Uint8Array => deflateSync(text, { level: 9, dictionary: VOCABULARY });

/** Lève : contenu abîmé, ou qui se développerait au-delà de ce qu'un lot peut contenir. */
export const expand = (bytes: Uint8Array): Buffer => inflateRawSync(bytes, { dictionary: VOCABULARY, maxOutputLength: TEAM_LIMITS.opBytes });
