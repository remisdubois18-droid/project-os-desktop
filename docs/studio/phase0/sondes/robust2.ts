/** Seuils de profondeur, texte hostile direct, et clé __proto__ (lecture seule du dépôt). */
import { validateMethodDefinition } from '../../../../../../home/user/project-os-desktop/src/core/domain/method-validation';
import { evaluateCondition } from '../../../../../../home/user/project-os-desktop/src/core/domain/conditions';
import { simulateMethod } from '../../../../../../home/user/project-os-desktop/src/core/studio/simulation';
import { impossibleReasons } from '../../../../../../home/user/project-os-desktop/src/core/studio/condition-analysis';
import { checksumOf } from '../../../../../../home/user/project-os-desktop/src/backend/util/hash';
import { canonicalJson } from '../../../../../../home/user/project-os-desktop/src/core/domain/canonical';
import { parsePack } from '../../../../../../home/user/project-os-desktop/src/core/studio/pack';
import { jsonByteLength } from '../../../../../../home/user/project-os-desktop/src/core/contracts/api/common';
import type { Condition, MethodDefinition } from '../../../../../../home/user/project-os-desktop/src/core/contracts/method';

const base = (cond: string): string =>
  `{"format":"project-os/method","formatVersion":1,"key":"user.p","version":"1.0.0","name":"P","description":"","projectFields":[],` +
  `"objectTypes":[{"key":"action","label":"Action","pluralLabel":"Actions","refPrefix":"A","traits":[],"fields":[{"key":"r","label":"R","type":"text"}],"workflow":"wf",` +
  `"rules":[{"key":"x","condition":${cond},"severity":"warning","message":"m"}]}],` +
  `"workflows":[{"key":"wf","label":"W","initial":"a","states":[{"key":"a","label":"A","category":"todo"},{"key":"b","label":"B","category":"done"}],"transitions":[{"from":["a"],"to":"b","conditions":[${cond}]}]}],` +
  `"phases":[],"views":[{"key":"l","label":"L","kind":"list","typeKeys":["action"],"columns":["title"]}]}`;
const deep = (d: number) => '{"op":"not","condition":'.repeat(d) + '{"op":"filled","field":"r"}' + '}'.repeat(d);

const tryIt = (f: () => unknown): string => {
  try { const r = f(); return typeof r === 'boolean' ? String(r) : 'ok'; } catch (e) { return `LÈVE ${(e as Error).name}`; }
};
console.log('profondeur | JSON.parse | taille transport | validation | empreinte | simulation | analyse | évaluation | parsePack');
for (const d of [500, 1000, 1500, 2000, 2500, 3000, 5000, 20000, 200000]) {
  const text = base(deep(d));
  let raw: unknown = null;
  const p = tryIt(() => { raw = JSON.parse(text); });
  const size = raw ? jsonByteLength(raw) : null;
  const v = raw ? tryIt(() => validateMethodDefinition(raw).ok) : '-';
  const c = raw ? tryIt(() => checksumOf(raw)) : '-';
  const s = raw ? tryIt(() => simulateMethod(raw as MethodDefinition)) : '-';
  const cond = raw ? ((raw as MethodDefinition).objectTypes[0]!.rules![0]!.condition as Condition) : null;
  const a = cond ? tryIt(() => impossibleReasons([cond], { fields: [{ key: 'r', label: 'R', type: 'text' }] } as never)) : '-';
  const e = cond ? tryIt(() => evaluateCondition(cond, { title: 't', state: null, fields: { r: 'x' } })) : '-';
  let pk = '-';
  if (raw) {
    try {
      const pack = { format: 'project-os/method-pack', formatVersion: 1, exportedAt: 'x', author: '', software: { name: 'P', version: '0' }, checksum: checksumOf(raw), method: raw, dependencies: [] };
      const packText = '{"format":"project-os/method-pack","formatVersion":1,"exportedAt":"x","author":"","software":{"name":"P","version":"0"},"checksum":"' + pack.checksum + '","method":' + text + ',"dependencies":[]}';
      pk = tryIt(() => parsePack(packText, checksumOf));
    } catch (er) { pk = `(empreinte impossible : ${(er as Error).name})`; }
  }
  console.log(`${String(d).padStart(7)} | ${p} | ${size === null ? 'null (refus 4xx)' : size} | ${v} | ${c} | ${s} | ${a} | ${e} | ${pk} | ${(text.length / 1024).toFixed(0)} Kio`);
}

// __proto__ dans un élément de départ : stocké ? couvert par l'empreinte ?
const m = JSON.parse(base('{"op":"filled","field":"r"}'));
m.modules = JSON.parse('{"starter":{"items":[{"key":"d","typeKey":"action","title":"T","__proto__":{"phase":"inexistante","fields":{"r":"injecte"}}}]}}');
const v = validateMethodDefinition(m);
const stored = JSON.stringify(v.definition);
const item = (v.definition!.modules!.starter as { items: Record<string, unknown>[] }).items[0]!;
console.log(`\n__proto__ dans un élément de départ : validation ok=${v.ok} ; texte stocké contient __proto__ = ${stored.includes('__proto__')} ; item.phase lu (hérité ?) = ${JSON.stringify((item as { phase?: unknown }).phase)} ; Object.keys = ${JSON.stringify(Object.keys(item))}`);
const m2 = JSON.parse(JSON.stringify(m));
(m2.modules.starter.items[0] as Record<string, unknown>)['__proto__'] = undefined;
const without = JSON.parse(stored.replace(/,"__proto__":\{[^}]*\{[^}]*\}\}/, ''));
console.log(`empreinte avec __proto__ = empreinte sans : ${checksumOf(JSON.parse(stored)) === checksumOf(without)} ; canonicalJson contient __proto__ = ${canonicalJson(JSON.parse(stored)).includes('__proto__')}`);
const rt = JSON.parse(stored);
const back = Object.assign({}, ...[rt.modules.starter.items[0]]);
console.log(`après relecture JSON.parse : Object.getPrototypeOf(item) === Object.prototype : ${Object.getPrototypeOf(rt.modules.starter.items[0]) === Object.prototype} ; copie par Object.assign → phase héritée = ${JSON.stringify((back as { phase?: unknown }).phase)}`);
