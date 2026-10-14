import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'tests/fixtures/windows-qualification');
const collectorFile = path.join(dir, 'collect-startup.cjs');
const probeSource = fs.readFileSync(path.join(dir,'startup-probe.cjs'),'utf8');
const {parseLaunch,parseMarker,readMarker,inspect} = require(collectorFile);
const src = 'a'.repeat(40), runtime = 'b'.repeat(64);
const marker = (kind='Node') => ({schema:'project-os-runtime-startup/1',kind,pid:42,platform:'win32',arch:'x64',stage:'COMPLETE',status:'PASSED',code:'STARTUP_COMPLETE',node:'22.16.0',electron:kind==='Electron'?'44.7.0':null,unexpectedEnvironmentCount:0,productWindowsQualified:false});
const launch = (kind='Node') => ({schema:'project-os-startup-launch/1',kind,sourceSha:src,runtimeSha256:runtime,expectedVersion:kind==='Node'?'22.16.0':'44.7.0',pid:42,exitCode:0,timedOut:false,jobClosed:true});
function workspace(t) { const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pos-startup-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true})); return dir; }
function write(dir,value=marker(),raw) { const file=path.join(dir,'startup-'+value.kind.toLowerCase()+'.json'); fs.writeFileSync(file,raw ?? JSON.stringify(value)+'\n'); return file; }
function cli(dir,input,args=[dir]) { return spawnSync(process.execPath,[collectorFile,...args],{input,encoding:'utf8',timeout:10000,maxBuffer:100000}); }
for (const kind of ['Node','Electron']) test(`Contrat ${kind}: demarrage seul, jamais qualification`,t=>{
 const work=workspace(t);write(work,marker(kind));const result=inspect(work,launch(kind));
 assert.equal(result.status,'STARTED_UNQUALIFIED'); assert.equal(result.productWindowsQualified,false); assert.equal(result.standardAccountQualified,false);
});
for (const [key,value] of [['schema','unknown'],['kind','Other'],['sourceSha','bad'],['runtimeSha256','a'],['expectedVersion','1.0.0\nSECRET'],['pid',0],['pid',true],['pid',2**32],['exitCode',-1],['exitCode',2**32],['timedOut','false'],['jobClosed',1]]) test(`Lanceur refuse ${key}=${JSON.stringify(value)}`,()=>assert.throws(()=>parseLaunch({...launch(),[key]:value})));
test('Lanceur refuse champs absents et additionnels',()=>{const x=launch();delete x.pid; assert.throws(()=>parseLaunch(x));assert.throws(()=>parseLaunch({...launch(),secret:'TEST_SECRET'}));});
for (const [key,value] of [['schema','unknown'],['kind','Other'],['pid',0],['platform','linux'],['arch','arm64'],['stage','Unknown'],['status','UNKNOWN'],['node','22.16.0\nSECRET'],['electron','SECRET'],['unexpectedEnvironmentCount',1025],['unexpectedEnvironmentCount',-1],['unexpectedEnvironmentCount',true],['productWindowsQualified',true],['stage','ENTRY'],['code','SECRET'],['platform','other'],['unexpectedEnvironmentCount',1],['node',null],['electron','44.7.0']]) test(`Marqueur refuse contradiction ${key}=${JSON.stringify(value)}`,()=>assert.throws(()=>parseMarker({...marker(),[key]:value})));
test('Marqueur refuse champ supplementaire et tableaux',()=>{assert.throws(()=>parseMarker({...marker(),rawStack:'TEST_SECRET'}));assert.throws(()=>parseMarker([]));});
test('Marqueur electron exige un moteur Electron',()=>assert.throws(()=>parseMarker({...marker('Electron'),electron:null})));
test('Node ne peut pas declarer APP_READY',()=>assert.throws(()=>parseMarker({...marker(),stage:'APP_READY',status:'ENTERED',code:'STAGE_ENTERED'})));
for (const [change,reason] of [[{pid:43},'IDENTITY_MISMATCH'],[{expectedVersion:'24.19.0'},'VERSION_MISMATCH'],[{exitCode:1},'NONZERO_EXIT'],[{timedOut:true},'TIMED_OUT'],[{jobClosed:false},'JOB_NOT_CLOSED']]) test(`Collecte bloque ${reason}`,t=>{const w=workspace(t);write(w);assert.equal(inspect(w,{...launch(),...change}).reason,reason);});
test('Collecte ne confond pas absence et succes',t=>assert.equal(inspect(workspace(t),launch()).reason,'NO_MARKER'));
test('Collecte conserve une etape intermediaire, meme avec exit 0',t=>{const w=workspace(t);write(w,{...marker(),stage:'ENVIRONMENT',status:'ENTERED',code:'STAGE_ENTERED'});assert.equal(inspect(w,launch()).reason,'STARTUP_INCOMPLETE');});
test('Refus runtime incoherent a une autre etape',()=>assert.throws(()=>parseMarker({...marker(),stage:'ENVIRONMENT',status:'FAILED',code:'UNEXPECTED_RUNTIME'})));
test('Refus erreur environnement sans variable inattendue',()=>assert.throws(()=>parseMarker({...marker(),stage:'ENVIRONMENT',status:'FAILED',code:'ENVIRONMENT_NOT_CLOSED'})));
for (const raw of ['not-json','{"password":"TEST_SECRET"}','[[]]','\ufeff'+JSON.stringify(marker())+'\n',JSON.stringify(marker())+'\n\n',JSON.stringify(marker()).replace('"pid":42','"pid":41,"pid":42')+'\n',' '.repeat(4097)]) test(`Lecture bornee refuse entree malformee ${crypto.createHash('sha256').update(raw).digest('hex').slice(0,8)}`,t=>{const w=workspace(t);write(w,marker(),raw);const v=inspect(w,launch());assert.equal(v.reason,'INVALID_MARKER');assert.equal(v.marker,null);assert(!JSON.stringify(v).includes('TEST_SECRET'));});
test('UTF-8 invalide refuse sans echo',t=>{const w=workspace(t);fs.writeFileSync(path.join(w,'startup-node.json'),Buffer.from([255]));assert.equal(inspect(w,launch()).reason,'INVALID_MARKER');});
test('Lien symbolique refuse',t=>{const w=workspace(t);const target=path.join(w,'target');fs.writeFileSync(target,JSON.stringify(marker())+'\n');fs.symlinkSync(target,path.join(w,'startup-node.json'));assert.equal(inspect(w,launch()).reason,'INVALID_MARKER');});
test('Lien dur refuse',t=>{const w=workspace(t);const target=path.join(w,'target');fs.writeFileSync(target,JSON.stringify(marker())+'\n');fs.linkSync(target,path.join(w,'startup-node.json'));assert.equal(inspect(w,launch()).reason,'INVALID_MARKER');});
test('Repertoire refuse',t=>{const w=workspace(t);fs.mkdirSync(path.join(w,'startup-node.json'));assert.equal(inspect(w,launch()).reason,'INVALID_MARKER');});
test('FIFO refuse avant ouverture bloquante (Linux reel)',t=>{const w=workspace(t);const r=spawnSync('mkfifo',[path.join(w,'startup-node.json')]);assert.equal(r.status,0);assert.equal(inspect(w,launch()).reason,'INVALID_MARKER');});
test('CLI reelle accepte un recu synthetique sans qualifier Windows',t=>{const w=workspace(t);write(w);const r=cli(w,JSON.stringify(launch()));assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');const m=/^WIN_X4_STARTUP sha256=([a-f0-9]{64}) (.+)\n$/.exec(r.stdout);assert(m);assert.equal(m[1],crypto.createHash('sha256').update(m[2]).digest('hex'));assert.equal(JSON.parse(m[2]).productWindowsQualified,false);});
test('CLI reelle renvoie 2 si recu absent',t=>{const w=workspace(t);const r=cli(w,JSON.stringify(launch()));assert.equal(r.status,2);assert(r.stdout.includes('NO_MARKER'));});
for (const input of ['not-json',JSON.stringify({...launch(),sourceSha:'TEST_SECRET'}),' '.repeat(5000)]) test(`CLI rejette sans afficher entree ${input.length}`,t=>{const r=cli(workspace(t),input);assert.equal(r.status,3);assert.equal(r.stdout,'');assert.equal(r.stderr,'WIN_X4_STARTUP_COLLECTION_FAILED\n');});
test('CLI arguments non divulgues',t=>{const r=cli(workspace(t),'',['--TEST_SECRET','EXTRA']);assert.equal(r.status,3);assert(!r.stderr.includes('TEST_SECRET'));});
const envNames = ['APPDATA','COMSPEC','LOCALAPPDATA','PATH','PATHEXT','SystemDrive','SystemRoot','TEMP','TMP','USERDOMAIN','USERNAME','USERPROFILE','WINDIR'];
async function simulate(t,overrides={},options={}) {
 const root=workspace(t),input=path.join(root,'input'),work=path.join(root,'work');fs.mkdirSync(input);fs.mkdirSync(work);
 const exits=[],events=new Map(),calls=[],timers=new Map(); let count=0;
 const processMock={argv:['runtime','entry',options.kind||'Node'],pid:42,platform:'win32',arch:'x64',versions:{node:'22.16.0'},env:Object.fromEntries(envNames.map(n=>[n,'FAKE_PRIVATE_VALUE'])),prependListener:(n,f)=>events.set(n,f),exit:c=>exits.push(c),stderr:{write:x=>calls.push(x)},...overrides};
 const fakeApp={exit:c=>exits.push(c),setPath:(k,v)=>calls.push([k,v]),whenReady:()=>options.ready?options.ready():Promise.resolve()};
 if(options.preexisting)fs.writeFileSync(path.join(work,'startup-'+processMock.argv[2].toLowerCase()+'.json'),'ORIGINAL');
 const context=vm.createContext({require:n=>{if(n==='node:fs')return fs;if(n==='node:path')return path;if(n==='electron'){if(options.importFails)throw Error('TEST_SECRET');return {app:options.invalidApp ? {} : fakeApp};}throw Error('UNEXPECTED_IMPORT');},__dirname:input,process:processMock,Buffer,Set,setTimeout:(f,ms)=>{timers.set(++count,{f,ms});return count;},clearTimeout:n=>timers.delete(n)});
 vm.runInContext(probeSource,context,{timeout:2000});await new Promise(r=>setImmediate(r));
 return {root,work,exits,events,calls,timers,marker:()=>JSON.parse(fs.readFileSync(path.join(work,'startup-'+processMock.argv[2].toLowerCase()+'.json'),'utf8'))};
}
test('Sonde Node, OS simule: succes sans API Electron',async t=>{const r=await simulate(t);assert.deepEqual(r.exits,[0]);assert.equal(r.marker().status,'PASSED');assert.equal(r.calls.length,0);});
test('Sonde Electron, API simulee: app ready et profil dedie',async t=>{const r=await simulate(t,{versions:{node:'22.16.0',electron:'44.7.0'}},{kind:'Electron'});assert.deepEqual(r.exits,[0]);assert.equal(r.marker().stage,'COMPLETE');assert.equal(r.timers.size,0);assert.equal(r.calls.length,2);assert(r.calls[0][1].startsWith(r.work));});
test('Sonde refuse architecture non x64',async t=>{const r=await simulate(t,{arch:'arm64'});assert.deepEqual(r.exits,[3]);assert.equal(r.marker().code,'PLATFORM_REQUIRED');});
test('Sonde refuse OS Linux simule',async t=>{const r=await simulate(t,{platform:'linux'});assert.equal(r.marker().code,'PLATFORM_REQUIRED');});
test('Sonde Electron refuse Node deguise',async t=>{const r=await simulate(t,{}, {kind:'Electron'});assert.equal(r.marker().code,'UNEXPECTED_RUNTIME');});
test('Sonde refuse environnement non ferme sans exposer valeur ni nom',async t=>{const r=await simulate(t,{env:{TOKEN_SECRET:'VALUE_SECRET'}});assert.equal(r.marker().code,'ENVIRONMENT_NOT_CLOSED');assert.equal(r.marker().unexpectedEnvironmentCount,1);assert(!JSON.stringify(r.marker()).includes('SECRET'));});
test('Sonde supporte casse Windows des noms deja autorises',async t=>{const r=await simulate(t,{env:{pAtH:'FAKE',systemROOT:'FAKE'}});assert.equal(r.marker().status,'PASSED');});
test('Sonde refuse ELECTRON_RUN_AS_NODE sans le modifier',async t=>{const r=await simulate(t,{env:{ELECTRON_RUN_AS_NODE:'1'}});assert.equal(r.marker().code,'ENVIRONMENT_NOT_CLOSED');});
test('Echec import Electron capture sans stack',async t=>{const r=await simulate(t,{versions:{node:'22.16.0',electron:'44.7.0'}},{kind:'Electron',importFails:true});assert.deepEqual(r.exits,[3]);assert.equal(r.marker().stage,'ELECTRON_IMPORT');assert(!JSON.stringify(r.marker()).includes('SECRET'));});
test('Expiration app ready simulee ne peut plus devenir succes',async t=>{let resolve;const p=new Promise(r=>resolve=r);const r=await simulate(t,{versions:{node:'22.16.0',electron:'44.7.0'}},{kind:'Electron',ready:()=>p});assert.equal(r.timers.size,1);const timer=[...r.timers.values()][0];assert.equal(timer.ms,10000);timer.f();resolve();await new Promise(r=>setImmediate(r));assert.deepEqual(r.exits,[3]);assert.equal(r.marker().code,'STARTUP_TIMEOUT');});
test('Sonde n ecrase jamais un recu preexistant',async t=>{const r=await simulate(t,{}, {preexisting:true});assert.deepEqual(r.exits,[3]);assert.equal(fs.readFileSync(path.join(r.work,'startup-node.json'),'utf8'),'ORIGINAL');});
test('Sonde reelle sous Linux refuse au lieu de simuler une qualification Windows',t=>{const r=workspace(t);fs.mkdirSync(path.join(r,'input'));fs.mkdirSync(path.join(r,'work'));const p=path.join(r,'input/startup-probe.cjs');fs.writeFileSync(p,probeSource);const run=spawnSync(process.execPath,[p,'Node'],{encoding:'utf8',timeout:3000});assert.equal(run.status,3);const evidence=JSON.parse(fs.readFileSync(path.join(r,'work/startup-node.json'),'utf8'));assert.equal(evidence.code,'PLATFORM_REQUIRED');assert.equal(evidence.productWindowsQualified,false);});
// These guards inspect source text; they are NOT execution or parsing of PowerShell/C#.
const script=()=>fs.readFileSync(path.join(root,'scripts/windows/standard-recipe.psm1'),'utf8');
test('Garde structurelle: Node et Electron controles avant le harnais',()=>{const s=script();assert(s.includes("foreach ($probeKind in @('Node','Electron'))"));assert(s.indexOf('collect-startup.cjs')<s.indexOf('$child = [X4DisposableProcess]::Run'));assert(s.includes('if (-not $startupOk)'));});
test('Garde structurelle: code WAIT_FAILED capture avant nettoyage',()=>{const s=script();assert(s.includes('if(wait==0xffffffff) throw Failure("CHILD_WAIT_FAILED");'));});
test('Garde structurelle: budgets et Job de nettoyage inchanges',()=>{const s=script();assert(s.includes('$closedEnv,20000)'));assert(s.includes('$closedEnv,900000)'));assert(s.includes('limits.basic.flags=0x2000'));assert(!s.includes('--no-sandbox'));assert(!s.includes('ELECTRON_RUN_AS_NODE'));});
test('Garde structurelle: aucun elargissement de l environnement enfant',()=>{const names=[...script().matchAll(/\$closedEnv\['([^']+)'\]=/g)].map(x=>x[1]);assert.deepEqual(names.sort(),envNames.sort());});

test('API Electron simulee invalide: sortie fermee sans exception brute',async t=>{const r=await simulate(t,{versions:{node:'22.16.0',electron:'44.7.0'}},{kind:'Electron',invalidApp:true});assert.deepEqual(r.exits,[3]);assert.equal(r.marker().stage,'ELECTRON_IMPORT');assert.equal(r.marker().code,'STAGE_FAILED');});
test('Rejet app ready simule: jamais de succes',async t=>{const r=await simulate(t,{versions:{node:'22.16.0',electron:'44.7.0'}},{kind:'Electron',ready:()=>Promise.reject(Error('TEST_SECRET'))});assert.deepEqual(r.exits,[3]);assert.equal(r.marker().code,'STAGE_FAILED');assert.equal(r.timers.size,0);});
test('Exception pendant app ready simulee: aucune transition tardive vers succes',async t=>{let resolve;const p=new Promise(r=>resolve=r);const r=await simulate(t,{versions:{node:'22.16.0',electron:'44.7.0'}},{kind:'Electron',ready:()=>p});r.events.get('uncaughtException')(Error('TEST_SECRET'));resolve();await new Promise(r=>setImmediate(r));assert.deepEqual(r.exits,[3]);assert.equal(r.marker().code,'UNCAUGHT');});
test('Sonde Node ne produit pas de recu du harnais ni de token',async t=>{const r=await simulate(t);assert(!fs.existsSync(path.join(r.work,'report.json')));assert(!fs.existsSync(path.join(r.work,'identity.json')));assert.deepEqual(fs.readdirSync(r.work),['startup-node.json']);});
test('CLI avec chemin espace et unicode sans divulgation',t=>{const w=path.join(workspace(t),'espace été');fs.mkdirSync(w);write(w);const r=cli(w,JSON.stringify(launch()));assert.equal(r.status,0);assert(!r.stdout.includes(w));});
