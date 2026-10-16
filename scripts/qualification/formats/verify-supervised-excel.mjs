/**
 * Recette Excel/XLSB (FMT.recette-excel-vm) : verdict final hors ligne. Ne lance pas Excel et n'accepte pas une
 * concordance de contenu sans le reçu du superviseur (cycle de vie suivi), lié par empreinte à l'observation.
 *   --prepared <dossier> --manifest-sha <empreinte> --observation <json> --supervision <json>
 * OBSERVED_MATCH 0, MISMATCH 1, NOT_TESTED 2, SUPERVISION_FAILED ou entrée invalide 3.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decodeEvidence, digest, readEvidence } from './excel-contract.mjs';
import { assertOrdinaryAncestors } from './export-publication.mjs';
import { validateSupervision } from './supervision-contract.mjs';
import { run as compare } from './verify-excel.mjs';
export function verifySupervised(args) {
  const options=Object.create(null);
  for(let i=0;i<args.length;i+=2) {
    const [key,value]=args.slice(i,i+2);
    if(!['--prepared','--manifest-sha','--observation','--supervision'].includes(key) || !value || value.startsWith('--') || Object.hasOwn(options,key)) throw new Error();
    options[key]=value;
  }
  if(Object.keys(options).length!==4) throw new Error();
  // Le contrôle préalable relit aussi les octets de tous les cas publiés, refuse les liens et une publication incomplète.
  compare(['--prepared',options['--prepared'],'--manifest-sha',options['--manifest-sha']]);
  const source=assertOrdinaryAncestors(resolve(options['--supervision']),true);
  const supervisionBytes=readEvidence(source,16384), supervisionHash=digest(supervisionBytes);
  const supervisor=validateSupervision(decodeEvidence(supervisionBytes),options['--manifest-sha']);
  if(supervisor.status!=='OBSERVATION_COMPLETE') return {code:3,report:{schema:'project-os-excel-supervised-comparison/1',
    status:'SUPERVISION_FAILED',reason:supervisor.reason,productWindowsQualified:false,authenticityAttested:false}};
  const observation=assertOrdinaryAncestors(resolve(options['--observation']),true);
  const bytes=readEvidence(observation);
  if(digest(bytes)!==supervisor.observationSha256) throw new Error();
  const result=compare(['--prepared',options['--prepared'],'--manifest-sha',options['--manifest-sha'],'--observation',observation]);
  // `compare` relit le même chemin : tout échange ou changement entre ces lectures est refusé avant d'accepter.
  if(digest(readEvidence(observation))!==supervisor.observationSha256) throw new Error();
  if(digest(readEvidence(source,16384))!==supervisionHash) throw new Error();
  return {code:result.code,report:{...result.report,schema:'project-os-excel-supervised-comparison/1',
    lifecycleEvidence:'TRACKED_CLEANUP_REPORTED',supervisionSha256:supervisionHash,authenticityAttested:false}};
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try {const r=verifySupervised(process.argv.slice(2));process.stdout.write(JSON.stringify(r.report)+'\n');process.exitCode=r.code;}
  catch {process.stderr.write('EXCEL_SUPERVISED_EVIDENCE_INVALID\n');process.exitCode=3;}
}
