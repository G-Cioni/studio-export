#!/usr/bin/env node
import {mkdir,mkdtemp,writeFile,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {exportChannel,ExportError} from './exporter.mjs';
import {SCOPES,REPORTS,BULK_TYPES,DOC} from './catalog.mjs';

const HELP=[
  'Studio Export: local, owner-authorized YouTube API prototype',
  '  node tools/youtube-api/cli.mjs --catalog',
  '  node tools/youtube-api/cli.mjs --channel UC… --from YYYY-MM-DD --to YYYY-MM-DD --out DIR [--reporting] [--max-requests N]',
  'Dates are inclusive for targeted Analytics. --reporting downloads only files from existing supported bulk jobs.',
  'Provide a short-lived OAuth bearer token with only the documented read-only scopes in YOUTUBE_ACCESS_TOKEN.',
  'Data is stored in a new private subdirectory under DIR. No credentials are stored.'
].join('\n');
const outputLimit=1024*1024*1024;
function parse(args){
  const result={};
  const strings=new Map([['--channel','channel'],['--from','from'],['--to','to'],['--out','out'],['--max-requests','maxRequests']]);
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--reporting'){if(result.reporting)throw new ExportError('duplicate_option');result.reporting=true;}
    else{
      const key=strings.get(arg),val=args[++i];
      if(!key||!val||val.startsWith('--')||Object.hasOwn(result,key))throw new ExportError('invalid_arguments');
      result[key]=key==='maxRequests'?Number(val):val;
    }
  }
  if(!['channel','from','to','out'].every(key=>result[key]))throw new ExportError('missing_required_options');
  return result;
}
export async function writeLocalExport(opts){
  const base=path.resolve(opts.out);
  if(!opts.token)throw new ExportError('missing_or_invalid_bearer_token');
  await mkdir(base,{mode:0o700,recursive:true});
  const work=await mkdtemp(path.join(base,'.youtube-working-'));
  const published=path.join(base,'youtube-'+new Date().toISOString().slice(0,10)+'-'+randomUUID());
  let bytes=0,complete=false;
  const sink={async put(file,buffer){
    if(!/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:csv|json)$/u.test(file)||file.split('/').some(x=>x==='.'||x==='..'))throw new ExportError('invalid_output_path');
    if(bytes+buffer.length>outputLimit)throw new ExportError('output_budget');
    const dest=path.join(work,file);
    await mkdir(path.dirname(dest),{mode:0o700,recursive:true});
    await writeFile(dest,buffer,{mode:0o600,flag:'wx'});
    bytes+=buffer.length;
  }};
  try{
    const manifest=await exportChannel({...opts,sink});
    // Reserve space for the diagnostic manifest even if the data budget was reached.
    manifest.output={data_bytes:bytes,data_limit_bytes:outputLimit};
    await writeFile(path.join(work,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
    await rename(work,published);
    complete=true;
    return {manifest,directory:published};
  }finally{if(!complete)await rm(work,{recursive:true,force:true});}
}
async function main(){
  const args=process.argv.slice(2);
  if(args.length===0||args.length===1&&args[0]==='--help'){console.log(HELP);return;}
  if(args.length===1&&args[0]==='--catalog'){console.log(JSON.stringify({scopes:SCOPES,analytics:REPORTS,existing_bulk_types:BULK_TYPES,documentation:DOC},null,2));return;}
  const opts=parse(args);
  const {manifest,directory}=await writeLocalExport({...opts,token:process.env.YOUTUBE_ACCESS_TOKEN});
  console.log(JSON.stringify({status:manifest.status,directory,verified_videos:manifest.inventory.verified_owned_count,
    requests:manifest.requests.used,reporting:manifest.reporting.status,stop:manifest.stop?.reason||null},null,2));
  if(manifest.status==='partial')process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  await main().catch(e=>{
    console.error('Export not completed: '+(e instanceof ExportError?e.code:'local_io_or_runtime_error'));
    process.exitCode=1;
  });
}
