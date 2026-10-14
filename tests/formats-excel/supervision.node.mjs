// Receipt and publication tests. Windows/Excel are NOT emulated as successful native executions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync,symlinkSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateSupervision,SUPERVISION_FIELDS} from '../../scripts/qualification/formats/supervision-contract.mjs';
import {attestSource,assertOrdinaryAncestors,outsideOutput,publishPreparedCases} from '../../scripts/qualification/formats/export-publication.mjs';
import {ENGINE_SHA256,WORKER_SHA256,FIXTURE_BLOB,CASES,digest,expectedWorkbook} from '../../scripts/qualification/formats/excel-contract.mjs';
import {run as preflight} from '../../scripts/qualification/formats/verify-excel.mjs';
import {verifySupervised} from '../../scripts/qualification/formats/verify-supervised-excel.mjs';
const hash='b'.repeat(64), clone=x=>structuredClone(x);
// This is a SYNTHETIC receipt for validator tests, not an observed Windows process.
const receipt=()=>({schema:'project-os-excel-supervision/1',manifestSha256:hash,status:'OBSERVATION_COMPLETE',reason:null,excelExecutableSha256:'e'.repeat(64),
  timeoutSeconds:120,timedOut:false,workerExitCode:0,activationAttempted:true,excelIdentityVerified:true,excelAssignedToJob:true,
  excelPid:54321,excelCreationTime:'133700000000000000',workerExited:true,excelExited:true,jobEmpty:true,jobClosed:true,
  untrackedActivationPossible:false,unexpectedExcelPresent:false,cleanupSucceeded:true,observationSha256:'c'.repeat(64),
  windowsExecuted:true,productWindowsQualified:false});
const withRoot=fn=>{const p=mkdtempSync(join(tmpdir(),'pos-excel-supervision-'));try{return fn(p)}finally{rmSync(p,{recursive:true,force:true})}};
test('strict supervision contract accepts a complete synthetic receipt without conferring authenticity',()=>{
  const r=receipt();assert.equal(Object.keys(r).length,SUPERVISION_FIELDS.length);assert.equal(validateSupervision(r,hash),r);assert.equal(r.productWindowsQualified,false);
});
for(const [name,mutation] of [
  ['missing field',r=>delete r.jobClosed],['extra field',r=>r.secret='CANARY'],['unknown status',r=>r.status='QUALIFIED'],
  ['false qualification',r=>r.productWindowsQualified=true],['cleanup absent',r=>r.cleanupSucceeded=false],
  ['job not empty',r=>r.jobEmpty=false],['job not closed',r=>r.jobClosed=false],['worker still running',r=>r.workerExited=false],
  ['Excel still running',r=>r.excelExited=false],['wrong identity',r=>r.excelIdentityVerified=false],
  ['not assigned',r=>r.excelAssignedToJob=false],['missing creation',r=>r.excelCreationTime=null],
  ['PID zero',r=>r.excelPid=0],['PID string',r=>r.excelPid='54321'],['creation overflow',r=>r.excelCreationTime='9999999999999999999'],
  ['PID without creation',r=>r.excelCreationTime=null],['supervisor timed out',r=>r.timedOut=true],
  ['worker failed',r=>r.workerExitCode=3],['untracked activation',r=>r.untrackedActivationPossible=true],
  ['unknown Excel still present',r=>r.unexpectedExcelPresent=true],['Windows not executed',r=>r.windowsExecuted=false],
  ['activation absent',r=>r.activationAttempted=false],['missing observation hash',r=>r.observationSha256=null],
  ['wrong manifest',r=>r.manifestSha256='d'.repeat(64)],['excessive timeout',r=>r.timeoutSeconds=301],
  ['boolean type wrong',r=>r.jobClosed='true'],
  ['executable pin missing',r=>r.excelExecutableSha256=null],
])test('rejects inconsistent synthetic supervision: '+name,()=>{const r=receipt();mutation(r);assert.throws(()=>validateSupervision(r,hash));});
test('a timed out COM activation without an identified Excel cannot claim cleanup',()=>{
  const r={...receipt(),status:'FAILED',reason:'CLEANUP_UNPROVEN',timedOut:true,workerExitCode:3,
    excelPid:null,excelCreationTime:null,excelIdentityVerified:false,excelAssignedToJob:false,excelExited:false,
    untrackedActivationPossible:true,cleanupSucceeded:false,observationSha256:null};
  assert.equal(validateSupervision(r,hash).status,'FAILED');r.cleanupSucceeded=true;assert.throws(()=>validateSupervision(r,hash));
});
test('timeout after a verified instance can preserve true cleanup but never become success',()=>{
  const r={...receipt(),status:'FAILED',reason:'TIMEOUT',timedOut:true,workerExitCode:3,observationSha256:null};
  assert.equal(validateSupervision(r,hash).status,'FAILED');r.status='OBSERVATION_COMPLETE';assert.throws(()=>validateSupervision(r,hash));
});
const fake=Buffer.from('PK\x03\x04SYNTHETIC_VALIDATOR_TEST_NOT_A_WORKBOOK');
const manifest=()=>({schema:'project-os-excel-input/1',sourceSha:'a'.repeat(40),fixtureBlob:FIXTURE_BLOB,
  engineSha256:ENGINE_SHA256,workerSha256:WORKER_SHA256,cases:CASES.map(c=>({id:c.id,file:c.id+'.xlsb',sourceSha256:'d'.repeat(64),sha256:digest(fake),bytes:fake.length}))});
function stage(p){const dir=join(p,'stage');mkdirSync(dir);const m=manifest();for(const c of m.cases)writeFileSync(join(dir,c.file),fake);return [dir,m]}
test('publication reserves a fresh directory and commits manifest only after source recheck',()=>withRoot(p=>{
  const [dir,m]=stage(p),out=join(p,'out');let checks=0;
  const v=publishPreparedCases(dir,out,m,()=>checks++);
  assert.equal(checks,2);assert(!existsSync(join(out,'INCOMPLETE.json')));assert.equal(v.manifestSha256,digest(readFileSync(join(out,'manifest.json'))));
  assert.equal(preflight(['--prepared',out,'--manifest-sha',v.manifestSha256]).code,0);
}));
test('a failed final source recheck never publishes a usable manifest',()=>withRoot(p=>{
  const [dir,m]=stage(p),out=join(p,'out');let checks=0;
  assert.throws(()=>publishPreparedCases(dir,out,m,()=>{if(++checks===2)throw new Error('source changed')}));
  assert(existsSync(join(out,'INCOMPLETE.json')));assert(!existsSync(join(out,'manifest.json')));
  writeFileSync(join(out,'manifest.json'),JSON.stringify(m));
  assert.throws(()=>preflight(['--prepared',out,'--manifest-sha',digest(readFileSync(join(out,'manifest.json')))]));
}));
test('publication never overwrites an earlier attempt',()=>withRoot(p=>{
  const [dir,m]=stage(p),out=join(p,'out');mkdirSync(out);writeFileSync(join(out,'keep'),'DO_NOT_TOUCH');
  assert.throws(()=>publishPreparedCases(dir,out,m));assert.equal(readFileSync(join(out,'keep'),'utf8'),'DO_NOT_TOUCH');assert(!existsSync(join(out,'manifest.json')));
}));
test('tampered case is rejected before reserving output',()=>withRoot(p=>{
  const [dir,m]=stage(p),out=join(p,'out');writeFileSync(join(dir,m.cases[0].file),'wrong');
  assert.throws(()=>publishPreparedCases(dir,out,m));assert(!existsSync(out));
}));
test('unexpected staging files prevent publication',()=>withRoot(p=>{
  const [dir,m]=stage(p);writeFileSync(join(dir,'extra'),'x');assert.throws(()=>publishPreparedCases(dir,join(p,'out'),m));
}));
test('parent directory symlink and final symlink are rejected',()=>withRoot(p=>{
  mkdirSync(join(p,'actual'));writeFileSync(join(p,'actual','case'),'x');symlinkSync(join(p,'actual'),join(p,'alias'));
  assert.throws(()=>assertOrdinaryAncestors(join(p,'alias','case'),true));symlinkSync(join(p,'actual','case'),join(p,'link'));
  assert.throws(()=>assertOrdinaryAncestors(join(p,'link'),true));
}));
test('output inside repository is rejected and sibling is permitted',()=>withRoot(p=>{
  mkdirSync(join(p,'repo'));assert.throws(()=>outsideOutput(join(p,'repo'),join(p,'repo','out')));
  assert.equal(outsideOutput(join(p,'repo'),join(p,'outside')),join(p,'outside'));
}));
function git(root,...args){return execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()}
function repository(p){const root=join(p,'repo');mkdirSync(root);mkdirSync(join(root,'src'));mkdirSync(join(root,'scripts'));
  writeFileSync(join(root,'src','one.ts'),'export const x=1;\n');writeFileSync(join(root,'package-lock.json'),'{}\n');
  git(root,'init','-q');git(root,'config','user.email','synthetic@example.invalid');git(root,'config','user.name','Synthetic test');
  git(root,'add','.');git(root,'commit','-qm','fixture');return [root,git(root,'rev-parse','HEAD')];}
test('real Git source attestation accepts a clean committed fixture',()=>withRoot(p=>{const [root,head]=repository(p);assert.equal(attestSource(root,head).sourceSha,head);}));
test('real Git source attestation rejects tracked changes',()=>withRoot(p=>{const [root,head]=repository(p);writeFileSync(join(root,'src','one.ts'),'changed');assert.throws(()=>attestSource(root,head));}));
test('real Git source attestation rejects untracked import shadowing',()=>withRoot(p=>{const [root,head]=repository(p);writeFileSync(join(root,'src','one.js'),'shadow');assert.throws(()=>attestSource(root,head));}));
test('real Git source attestation also rejects ignored import shadowing',()=>withRoot(p=>{
  const [root]=repository(p);writeFileSync(join(root,'.gitignore'),'*.js\n');git(root,'add','.gitignore');git(root,'commit','-qm','ignore');
  writeFileSync(join(root,'src','one.js'),'shadow');assert.throws(()=>attestSource(root,git(root,'rev-parse','HEAD')));
}));
test('real Git source attestation rejects tracked source symlinks',()=>withRoot(p=>{
  const [root]=repository(p);writeFileSync(join(p,'outside'),'external');symlinkSync(join(p,'outside'),join(root,'src','shadow.ts'));
  git(root,'add','src/shadow.ts');git(root,'commit','-qm','link');assert.throws(()=>attestSource(root,git(root,'rev-parse','HEAD')));
}));
test('another Git directory from the environment cannot select a different checkout',()=>withRoot(p=>{
  const [root,head]=repository(p),prior=process.env.GIT_DIR;process.env.GIT_DIR=join(p,'nonexistent');
  try{assert.equal(attestSource(root,head).sourceSha,head)}finally{if(prior===undefined)delete process.env.GIT_DIR;else process.env.GIT_DIR=prior;}
}));
function observation(m,h){return {schema:'project-os-excel-observation/1',sourceSha:m.sourceSha,manifestSha256:h,
  status:'OBSERVED',reason:null,excelVersion:'16.0',excelBuild:'1',cleanupSucceeded:true,
  policy:{macroSecurity:3,eventsEnabled:false,updateLinksArgument:0,ignoreRemoteRequests:true},results:m.cases.map(c=>({id:c.id,
    inputSha256:c.sha256,afterSha256:c.sha256,readOnly:true,hasVbaProject:false,connectionCount:0,linkCount:0,nameCount:0,sheetCount:2,fileFormat:50,workbook:expectedWorkbook(c.id)}))};}
function finalInputs(p){const [dir,m]=stage(p),out=join(p,'out'),{manifestSha256:h}=publishPreparedCases(dir,out,m);
  const o=join(p,'observation.json'),s=join(p,'supervision.json');writeFileSync(o,JSON.stringify(observation(m,h)));
  const r={...receipt(),manifestSha256:h,observationSha256:digest(readFileSync(o))};writeFileSync(s,JSON.stringify(r));
  return {o,s,r,args:['--prepared',out,'--manifest-sha',h,'--observation',o,'--supervision',s]};}
test('final gate links complete synthetic lifecycle receipt to exact observation bytes',()=>withRoot(p=>{
  const {args}=finalInputs(p),r=verifySupervised(args);assert.equal(r.code,0);assert.equal(r.report.status,'OBSERVED_MATCH');
  assert.equal(r.report.productWindowsQualified,false);assert.equal(r.report.authenticityAttested,false);
}));
test('a successful content observation cannot hide a timeout',()=>withRoot(p=>{
  const {args,s,r}=finalInputs(p);Object.assign(r,{status:'FAILED',reason:'TIMEOUT',timedOut:true,workerExitCode:3});writeFileSync(s,JSON.stringify(r));
  const result=verifySupervised(args);assert.equal(result.code,3);assert.equal(result.report.status,'SUPERVISION_FAILED');
}));
test('observation replacement is rejected even with otherwise successful lifecycle',()=>withRoot(p=>{
  const {args,o}=finalInputs(p);writeFileSync(o,readFileSync(o,'utf8')+' ');assert.throws(()=>verifySupervised(args));
}));
test('missing supervisor receipt cannot be replaced by the old content comparator',()=>withRoot(p=>{
  const {args,s}=finalInputs(p);rmSync(s);assert.throws(()=>verifySupervised(args));
}));
test('valid lifecycle does not conceal a content mismatch',()=>withRoot(p=>{
  const {args,s,o,r}=finalInputs(p);const v=JSON.parse(readFileSync(o));v.results[0].workbook.sheets[0].cells[0].value='wrong';
  writeFileSync(o,JSON.stringify(v));r.observationSha256=digest(readFileSync(o));writeFileSync(s,JSON.stringify(r));
  assert.equal(verifySupervised(args).code,1);
}));
const cli=fileURLToPath(new URL('../../scripts/qualification/formats/verify-supervised-excel.mjs',import.meta.url));
test('CLI errors do not reflect arbitrary supplied text',()=>{
  const r=spawnSync(process.execPath,[cli,'--unknown','PRIVATE_SENTINEL'],{encoding:'utf8',timeout:5000});
  assert.equal(r.status,3);assert.equal(r.stderr,'EXCEL_SUPERVISED_EVIDENCE_INVALID\n');assert.equal(r.stdout,'');
});
// These are source-structure guards, NOT PowerShell parsing, C# compilation or Win32 execution.
const folder=resolve('scripts/qualification/formats');
test('source guard: identity gate precedes first workbook open',()=>{
  const s=readFileSync(join(folder,'observe-excel.ps1'),'utf8');
  assert(s.indexOf('Wait-ExcelSupervisor')<s.indexOf('New-Object -ComObject'));
  assert(s.indexOf('Register-ExcelInstance $SupervisorDirectory')<s.indexOf('$workbooks.Open'));
});
test('source guard: supervisor adds worker to job before releasing start gate',()=>{
  const s=readFileSync(join(folder,'supervise-excel.ps1'),'utf8');
  assert(s.indexOf('$lifetime.AddWorker($worker)')<s.indexOf("Write-NewJson (Join-Path $control 'start.json')"));
  assert(s.includes('$info.Environment.Clear()'));assert(s.includes('$TimeoutSeconds*1000'));
});
test('source guard: no process-name termination or global Office settings mutation',()=>{
  const s=['supervise-excel.ps1','excel-lifetime.cs','excel-worker-gate.ps1','observe-excel.ps1'].map(n=>readFileSync(join(folder,n),'utf8')).join('\n');
  const code=s.replace(/^\s*(?:#|\/\/).*$/mg,'');
  assert(!/Stop-Process|taskkill|GetActiveObject|Set-ItemProperty|BREAKAWAY_OK/.test(code));
  assert(s.includes('GetProcessTimes'));assert(s.includes('QueryFullProcessImageNameW'));assert(s.includes('StandardIdentity'));
});
test('source guard: an untracked activation remains explicitly unproven',()=>{
  const s=readFileSync(join(folder,'supervise-excel.ps1'),'utf8');assert(s.includes('$uncertain=$activationAttempted -and -not $tracked'));
  assert(s.includes("$result.reason='CLEANUP_UNPROVEN'"));
});

test('source guard: an instance rejected by native identity verification is not sent Quit',()=>{
  const s=readFileSync(join(folder,'observe-excel.ps1'),'utf8');
  assert(s.includes('if($instanceApproved){try{$excel.Quit()}'));
  assert(s.indexOf('Register-ExcelInstance $SupervisorDirectory')<s.indexOf('$instanceApproved=$true'));
});

test('source guard: nonempty Excel is rejected before registration or settings changes',()=>{
  const s=readFileSync(join(folder,'observe-excel.ps1'),'utf8');
  assert(s.indexOf('EXCEL_INSTANCE_NOT_EMPTY')<s.indexOf('Register-ExcelInstance $SupervisorDirectory'));
  assert(s.indexOf('Register-ExcelInstance $SupervisorDirectory')<s.indexOf('$excel.Visible=$false'));
});
test('source guard: native handle closure result is not replaced with a hardcoded true',()=>{
  const s=readFileSync(join(folder,'excel-lifetime.cs'),'utf8');
  assert(s.includes('NativeCloseSucceeded=Native.CloseHandle(handle)'));
  assert(s.includes('Closed=job.NativeCloseSucceeded'));assert(!s.includes('Closed=true'));
});
