/** Unit tests of the comparison/IO contract, NOT native Excel or XLSB export tests. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES, ENGINE_SHA256, WORKER_SHA256, FIXTURE_BLOB, digest, gitBlob,
  expectedWorkbook, compareExcel, validateManifest, readEvidence, decodeEvidence } from '../../scripts/qualification/formats/excel-contract.mjs';
import { run } from '../../scripts/qualification/formats/verify-excel.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cli=join(root, 'scripts/qualification/formats/verify-excel.mjs');
const sourceSha='a'.repeat(40);
const clone=value=>structuredClone(value);
const payload=Buffer.from('PK\x03\x04SYNTHETIC-IO-ONLY-NOT-A-WORKBOOK', 'binary');
const manifest=()=>({ schema:'project-os-excel-input/1',sourceSha,fixtureBlob:FIXTURE_BLOB,
  engineSha256:ENGINE_SHA256,workerSha256:WORKER_SHA256,
  cases:CASES.map(({id})=>({id,file:`${id}.xlsb`,sourceSha256:'b'.repeat(64),sha256:digest(payload),bytes:payload.length})) });
const manifestBytes=m=>Buffer.from(JSON.stringify(m)+'\n');
const observation=m=>({schema:'project-os-excel-observation/1',sourceSha:m.sourceSha,manifestSha256:digest(manifestBytes(m)),
  status:'OBSERVED',reason:null,excelVersion:'16.0',excelBuild:'12345',cleanupSucceeded:true,
  policy:{macroSecurity:3,eventsEnabled:false,updateLinksArgument:0,ignoreRemoteRequests:true},
  results:m.cases.map(item=>({id:item.id,inputSha256:item.sha256,afterSha256:item.sha256,readOnly:true,
    hasVbaProject:false,connectionCount:0,linkCount:0,nameCount:0,sheetCount:2,fileFormat:50,workbook:expectedWorkbook(item.id)}))});
const compare=(m,o)=>compareExcel(m,o,digest(manifestBytes(m)));
const temp=()=>mkdtempSync(join(tmpdir(),'pos-excel-contract-'));
function withInputs(fn){const dir=temp(),m=manifest();try{writeFileSync(join(dir,'manifest.json'),manifestBytes(m));for(const c of m.cases)writeFileSync(join(dir,c.file),payload);return fn(dir,m);}finally{rmSync(dir,{recursive:true,force:true});}}

// Expected values below are authored from scripts/sheetjs/fixtures.ts, not a reader/export roundtrip.
test('oracle pins three cases and distinct 1900/1904 serials',()=>{
  assert.deepEqual(CASES.map(c=>c.id),['xlsb-1900','xlsb-1904','xltx-1900']);
  const a=expectedWorkbook('xlsb-1900'),b=expectedWorkbook('xlsb-1904');
  assert.equal(a.date1904,false);assert.equal(b.date1904,true);
  assert.equal(a.sheets[0].cells.find(c=>c.address==='B5').value,46308.5);
  assert.equal(b.sheets[0].cells.find(c=>c.address==='B5').value,44846.5);
  assert.equal(a.sheets[0].cells.find(c=>c.address==='B1').value,'=2+2');
  assert.deepEqual(a.sheets[0].merges,['C1:D1']);
  assert.equal(a.sheets[1].name,'Feuille 2 α');assert.equal(a.sheets[1].visibility,'hidden');
  assert.equal(a.sheets[0].cells.length,20);assert.equal(a.sheets[1].cells.length,3);
});
test('oracle distinguishes empty text, blank, booleans and leading zeroes',()=>{
  const cells=expectedWorkbook('xlsb-1900').sheets[0].cells;
  assert.equal(cells.find(c=>c.address==='A2').kind,'text');assert.equal(cells.find(c=>c.address==='A2').value,'');
  assert.equal(cells.find(c=>c.address==='B2').kind,'blank');assert.equal(cells.find(c=>c.address==='B2').value,null);
  assert.equal(cells.find(c=>c.address==='D3').value,false);
  assert.equal(cells.find(c=>c.address==='D5').value,'000012345678901234567890');
  assert.equal(cells[0].value,'é 漢字 🙂\nDeuxième ligne');
});
test('a matching synthetic observation never declares OS/product/standard-account qualification',()=>{
  const m=manifest(),r=compare(m,observation(m));assert.equal(r.status,'OBSERVED_MATCH');assert.equal(r.casesCompared,3);
  for(const key of ['productWindowsQualified','standardAccountQualified','applicationUiQualified','authenticityAttested'])assert.equal(r[key],false);
});
for(const [name,mutate,code] of [
  ['different value',o=>o.results[0].workbook.sheets[0].cells[0].value='wrong','WORKSHEET_CONTENT'],
  ['formula introduced',o=>o.results[0].workbook.sheets[0].cells[1].hasFormula=true,'WORKSHEET_CONTENT'],
  ['empty text lost',o=>Object.assign(o.results[0].workbook.sheets[0].cells[4],{kind:'blank',value:null}),'WORKSHEET_CONTENT'],
  ['boolean converted to number',o=>Object.assign(o.results[0].workbook.sheets[0].cells[10],{kind:'number',value:1}),'WORKSHEET_CONTENT'],
  ['leading zeroes lost',o=>o.results[0].workbook.sheets[0].cells[19].value='12345678901234567890','WORKSHEET_CONTENT'],
  ['whitespace lost',o=>o.results[0].workbook.sheets[1].cells[2].value='espaces','WORKSHEET_CONTENT'],
  ['hidden sheet visible',o=>o.results[0].workbook.sheets[1].visibility='visible','WORKSHEET_CONTENT'],
  ['merge lost',o=>o.results[0].workbook.sheets[0].merges=[],'WORKSHEET_CONTENT'],
  ['number format changed',o=>o.results[0].workbook.sheets[0].cells[17].numberFormat='General','WORKSHEET_CONTENT'],
  ['date system changed',o=>o.results[0].workbook.date1904=true,'DATE_SYSTEM'],
  ['range changed',o=>o.results[0].workbook.sheets[0].usedRange='A1:D6','WORKSHEET_CONTENT'],
  ['cell missing',o=>o.results[0].workbook.sheets[0].cells.pop(),'WORKSHEET_CONTENT'],
  ['cell moved',o=>o.results[0].workbook.sheets[0].cells[0].address='E1','WORKSHEET_CONTENT'],
  ['not readonly',o=>o.results[0].readOnly=false,'NOT_READ_ONLY'],
  ['source changed',o=>o.results[0].inputSha256='c'.repeat(64),'INPUT_CHANGED'],
  ['file changed after reading',o=>o.results[0].afterSha256='d'.repeat(64),'INPUT_CHANGED'],
  ['VBA detected',o=>o.results[0].hasVbaProject=true,'UNEXPECTED_STRUCTURE'],
  ['external connection',o=>o.results[0].connectionCount=1,'UNEXPECTED_STRUCTURE'],
  ['external link',o=>o.results[0].linkCount=1,'UNEXPECTED_STRUCTURE'],
  ['named range',o=>o.results[0].nameCount=1,'UNEXPECTED_STRUCTURE'],
  ['chart/macro sheet',o=>o.results[0].sheetCount=3,'UNEXPECTED_STRUCTURE'],
  ['XLSX instead of XLSB',o=>o.results[0].fileFormat=51,'UNEXPECTED_STRUCTURE'],
  ['cleanup failed',o=>o.cleanupSucceeded=false,'CLEANUP_FAILED'],
])test(`rejects data/structure difference: ${name}`,()=>{
  const m=manifest(),o=observation(m);mutate(o);const r=compare(m,o);
  assert.equal(r.status,'MISMATCH');assert(r.differences.some(d=>d.code===code));
  assert(!JSON.stringify(r).includes('wrong'));assert.equal(r.productWindowsQualified,false);
});
for(const reason of ['WINDOWS_REQUIRED','EXCEL_NOT_INSTALLED','DISPOSABLE_SESSION_REQUIRED','INTERACTIVE_DESKTOP_REQUIRED'])test(`absence is NOT_TESTED: ${reason}`,()=>{
  const m=manifest(),o={...observation(m),status:'UNAVAILABLE',reason,excelVersion:null,excelBuild:null,results:[],policy:null};
  assert.equal(compare(m,o).status,'NOT_TESTED');
});
for(const [name,mutate] of [
  ['source SHA mismatch',o=>o.sourceSha='e'.repeat(40)],
  ['manifest mismatch',o=>o.manifestSha256='e'.repeat(64)],
  ['missing case',o=>o.results.pop()],
  ['duplicate case',o=>o.results[1]=clone(o.results[0])],
  ['unknown result field',o=>o.results[0].secret='not-allowed'],
  ['string instead of boolean',o=>o.results[0].readOnly='true'],
  ['invalid cell number',o=>{o.results[0].workbook.sheets[0].cells[8].value=Infinity;}],
  ['duplicate cell address',o=>o.results[0].workbook.sheets[0].cells[1].address='A1'],
  ['unknown cell kind',o=>o.results[0].workbook.sheets[0].cells[0].kind='formula'],
  ['macro security not forced',o=>o.policy.macroSecurity=1],
  ['events enabled',o=>o.policy.eventsEnabled=true],
  ['links updated',o=>o.policy.updateLinksArgument=3],
  ['DDE request handling enabled',o=>o.policy.ignoreRemoteRequests=false],
  ['missing opening policy',o=>o.policy=null],
  ['false unavailable',o=>{o.status='UNAVAILABLE';o.reason='EXCEL_NOT_INSTALLED';}],
  ['unrecognised status',o=>o.status='QUALIFIED'],
  ['forged qualification flag',o=>o.productWindowsQualified=true],
])test(`rejects invalid evidence: ${name}`,()=>{const m=manifest(),o=observation(m);mutate(o);assert.throws(()=>compare(m,o));});
for(const [name,mutate] of [
  ['arbitrary file path',m=>m.cases[0].file='../secret.xlsb'],['missing case',m=>m.cases.pop()],
  ['wrong engine',m=>m.engineSha256='0'.repeat(64)],['wrong worker',m=>m.workerSha256='0'.repeat(64)],
  ['changed author fixture',m=>m.fixtureBlob='0'.repeat(40)],['huge file',m=>m.cases[0].bytes=11*1024*1024],
  ['empty file',m=>m.cases[0].bytes=0],['invalid source SHA',m=>m.sourceSha='x'],
])test(`rejects invalid manifest: ${name}`,()=>{const m=manifest();mutate(m);assert.throws(()=>validateManifest(m));});
for(const [name,bytes] of [
  ['duplicate key',Buffer.from('{"a":1,"a":2}')],['escaped duplicate key',Buffer.from('{"a":1,"\\u0061":2}')],
  ['nested duplicate',Buffer.from('{"a":[{"b":1,"b":2}]}')],['excessive nesting',Buffer.from('['.repeat(20)+'0'+']'.repeat(20))],
  ['nonfinite number',Buffer.from('{"a":1e999}')],['trailing garbage',Buffer.from('{"a":1}x')],
  ['invalid UTF8',Buffer.from([0x7b,0x22,0xff,0x22,0x3a,0x31,0x7d])],['BOM',Buffer.from('\uFEFF{}')],
  ['oversized',Buffer.alloc(131073,32)],
])test(`JSON parser rejects ${name}`,()=>assert.throws(()=>decodeEvidence(bytes)));
test('JSON parser accepts decimal JSON from PowerShell and escaped quote values',()=>{
  assert.deepEqual(decodeEvidence(Buffer.from('{"value":42.0,"v":"a\\\"b","b":[true,false,null]}')), {value:42,v:'a"b',b:[true,false,null]});
});
test('bounded file reading succeeds without modifying bytes',()=>{const dir=temp();try{const file=join(dir,'r');writeFileSync(file,'é');assert.equal(readEvidence(file).toString(),'é');assert.equal(readFileSync(file).toString(),'é');}finally{rmSync(dir,{recursive:true,force:true});}});
test('bounded reader rejects directories, empty and excessive files',()=>{const dir=temp();try{assert.throws(()=>readEvidence(dir));const p=join(dir,'p');writeFileSync(p,'');assert.throws(()=>readEvidence(p));writeFileSync(p,'123');assert.throws(()=>readEvidence(p,2));}finally{rmSync(dir,{recursive:true,force:true});}});
test('reader rejects a final symlink without reading its target',()=>{const dir=temp();try{const file=join(dir,'target'),link=join(dir,'link');writeFileSync(file,'private');symlinkSync(file,link);assert.throws(()=>readEvidence(link));}finally{rmSync(dir,{recursive:true,force:true});}});
test('test preflight checks bytes but never claims a fake PK payload is a validated workbook',()=>withInputs((dir,m)=>{
  const r=run(['--prepared',dir,'--manifest-sha',digest(manifestBytes(m))]);assert.equal(r.code,0);assert.equal(r.report.status,'INPUTS_MATCH_MANIFEST');assert.equal(r.report.authenticityAttested,false);assert.equal(r.report.productWindowsQualified,false);
}));
test('CLI comparison succeeds only for the complete matching observation',()=>withInputs((dir,m)=>{
  const file=join(dir,'observation.json');writeFileSync(file,JSON.stringify(observation(m)));
  const r=spawnSync(process.execPath,[cli,'--prepared',dir,'--manifest-sha',digest(manifestBytes(m)),'--observation',file],{encoding:'utf8',timeout:5000});
  assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).status,'OBSERVED_MATCH');assert.equal(r.stderr,'');
}));
test('CLI unavailable is exit 2, mismatch is exit 1',()=>withInputs((dir,m)=>{
  const file=join(dir,'observation.json'),o=observation(m);
  const args=['--prepared',dir,'--manifest-sha',digest(manifestBytes(m)),'--observation',file];
  o.status='UNAVAILABLE';o.reason='EXCEL_NOT_INSTALLED';o.excelVersion=null;o.excelBuild=null;o.results=[];o.policy=null;writeFileSync(file,JSON.stringify(o));
  assert.equal(run(args).code,2);
  const changed=observation(m);changed.results[0].workbook.date1904=true;writeFileSync(file,JSON.stringify(changed));assert.equal(run(args).code,1);
}));
test('manifest and workbook tampering fail before observation acceptance',()=>withInputs((dir,m)=>{
  const args=['--prepared',dir,'--manifest-sha',digest(manifestBytes(m))];
  writeFileSync(join(dir,m.cases[0].file),'changed');assert.throws(()=>run(args));
  writeFileSync(join(dir,m.cases[0].file),payload);assert.throws(()=>run(['--prepared',dir,'--manifest-sha','0'.repeat(64)]));
}));
for(const args of [[],['--prepared'],['--unknown','PRIVATE_CANARY'],['--prepared','PRIVATE_CANARY','--prepared','x'],['--pre','x'],['--prepared','x','--manifest-sha','no']])test(`invalid CLI ${JSON.stringify(args)} is closed exit 3`,()=>{
  const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:5000});assert.equal(r.status,3);assert.equal(r.stderr,'FORMAT_EVIDENCE_INVALID\n');assert.equal(r.stdout,'');
});
test('independent authored expectations are fresh; mutation cannot contaminate a later case',()=>{const a=expectedWorkbook('xlsb-1900');a.sheets[0].cells[0].value='mutated';assert.notEqual(expectedWorkbook('xlsb-1900').sheets[0].cells[0].value,'mutated');assert.throws(()=>expectedWorkbook('unknown'));});
test('git blob calculation matches the Git definition for an empty file',()=>assert.equal(gitBlob(Buffer.alloc(0)),'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391'));
