/**
 * Joue `recette.spec.ts` à blanc sous Linux : deux applications (`npm run build` d'abord), un dossier ordinaire à la place du partage,
 * « câble débranché » = dossier déplacé, pas de vraie veille. Quatre minutes, pour mettre l'essai au point avant l'heure sur deux Windows.
 * Ne prouve rien sur Windows ni sur le réseau. `node tests/deux-ordinateurs/a-blanc.mjs`
 */
import { createServer } from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync } from 'node:fs';
import { join } from 'node:path';
const R=join(import.meta.dirname,'..','..'); const D=mkdtempSync('/tmp/a-blanc-'); const eq=join(D,'equipe'); mkdirSync(eq);
const v=new Map(); const t0=Date.now();
const lire=async q=>{const t=[];for await(const c of q)t.push(c);return Buffer.concat(t).toString()};
createServer(async(q,s)=>{const [,a,k]=decodeURIComponent(new URL(q.url,'http://x').pathname).split('/');const r=(c,x)=>{s.writeHead(c);s.end(JSON.stringify(x??null))};
 if(a==='valeur'&&q.method==='PUT'){v.set(k,JSON.parse(await lire(q)));return r(200)}
 if(a==='valeur')return v.has(k)?r(200,v.get(k)):r(404);
 if(a==='resultat'){console.log(Math.round((Date.now()-t0)/1000),await lire(q));return r(200)}
 if(a==='taille')return r(200,Number(execFileSync('du',['-sb',eq],{encoding:'utf8'}).split('\t')[0]));
 if(a==='fichiers')return r(200,JSON.parse(execFileSync('node',[R+'/tests/deux-ordinateurs/chercher.mjs',eq],{input:await lire(q),encoding:'utf8'})));
 if(a==='cable'){const {branche}=JSON.parse(await lire(q)); execFileSync('mv',branche?[eq+'-off',eq]:[eq,eq+'-off']); return r(200)}
 await lire(q); r(200)}).listen(7009);
execFileSync('npx',['esbuild','tests/deux-ordinateurs/recette.spec.ts','--bundle','--platform=node','--format=cjs','--external:@playwright/test','--outfile='+R+'/build/ablanc/recette.spec.js','--log-level=error'],{cwd:R});
cpSync(R+'/tests/deux-ordinateurs/playwright.config.js',R+'/build/ablanc/playwright.config.js');
let n=2;
for(const [i,role] of ['a','b'].entries()){const h=join(D,role);mkdirSync(join(h,'Documents'),{recursive:true});mkdirSync(join(h,'tmp'));
 const p=spawn('xvfb-run',['-a','--server-args=-screen 0 1440x900x24','npx','playwright','test','--output',join(D,'res-'+role)],{cwd:R+'/build/ablanc',env:{...process.env,HOME:h,TMPDIR:join(h,'tmp'),PROJECT_OS_USER_DATA:join(h,'ud'),PROJECT_OS_WORKSPACES_DIR:join(h,'ws'),PROJECT_OS_REMEMBER_UNPROTECTED:'1',PROJECT_OS_E2E_CHEMINS_CHOISIS:h+':'+eq,ROLE:role,EQUIPE_PORT:String(9333+i),EQUIPE_CHEF:'http://127.0.0.1:7009',EQUIPE_DOSSIER:eq,EQUIPE_PRINCIPAL:R+'/dist/main/main.js',PROJECT_OS_E2E_EXECUTABLE:R+'/node_modules/electron/dist/electron'}});
 const f=d=>process.stdout.write(d.toString().split('\n').filter(l=>l.trim()&&!l.includes('>>')).map(l=>role+': '+l+'\n').join(''));p.stdout.on('data',f);p.stderr.on('data',f);p.on('exit',c=>{console.log(role,'exit',c);if(--n===0)process.exit()})}
