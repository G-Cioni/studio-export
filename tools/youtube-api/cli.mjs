#!/usr/bin/env node
import {mkdir,mkdtemp,writeFile,rename,rm,readFile,open} from 'node:fs/promises';
import path from 'node:path';
import {homedir} from 'node:os';
import {authorize,readDesktopClient} from './oauth.mjs';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {exportChannel,ExportError} from './exporter.mjs';
import {SCOPES,REPORTS,BULK_TYPES,DOC} from './catalog.mjs';

const HELP=[
  'Studio Export CLI: read-only YouTube data',
  '  node tools/youtube-api/cli.mjs [--client FILE] [--channel UC…] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--out DIR] [--reporting] [--no-bundle]',
  '  node tools/youtube-api/cli.mjs --catalog',
  'Defaults: the sole authorized channel, last 90 days through yesterday, ~/YouTube private exports.',
  'Opens Google OAuth in your browser using a Desktop app client JSON (--client FILE).',
  'Only read-only scopes; tokens live in memory. --reporting reads files from existing bulk jobs.',
  'Output is written into a new private dated folder, with one studio-export-per-ai.json (when under the bundle size limit).',
  'The manifest lists missing and unverified data.'
].join('\n');
const outputLimit=1024*1024*1024;
const bundleLimit=25*1024*1024;
const bundleName='studio-export-per-ai.json';
const bundleInstructions='Use coverage to assess gaps. Empty is not zero. Cite source filenames. Do not add rows from overlapping reports.';
async function writeBundle(work,sources,manifest){
  // Omit the convenience copy for large exports; native files stay intact.
  let handle,bytes=0;
  const target=path.join(work,bundleName);
  const put=async bytesIn=>{
    const data=Buffer.isBuffer(bytesIn)?bytesIn:Buffer.from(bytesIn);
    bytes+=data.byteLength;
    if(bytes>bundleLimit)throw new ExportError('bundle_size_limit');
    await handle.writeFile(data);
  };
  try{
    handle=await open(target,'wx',0o600);
    await put(JSON.stringify({schema:'studio-export/ai-bundle-v1',instructions:bundleInstructions,coverage:manifest}).slice(0,-1)+',"sources":[');
    // Preserve underlying JSON numbers exactly (no JavaScript round trip).
    for(const [i,file] of sources.entries()){
      const raw=await readFile(path.join(work,file));
      await put((i?',':'')+'{"file":'+JSON.stringify(file)+',"data":');
      await put(file.endsWith('.json')?raw:JSON.stringify(raw.toString('utf8')));
      await put('}');
    }
    await put(']}\n');
    await handle.close();
    return {status:'written',file:bundleName,bytes};
  }catch(e){
    if(handle){await handle.close().catch(()=>{});await rm(target,{force:true});}
    return {status:'not_written',reason:e instanceof ExportError?e.code:'bundle_write_failed'};
  }
}
export function parse(args,now=Date.now()){
  const result={};
  const strings=new Map([['--channel','channel'],['--from','from'],['--to','to'],['--out','out'],['--max-requests','maxRequests'],['--client','client']]);
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--no-bundle'){if(result.noBundle)throw new ExportError('duplicate_option');result.noBundle=true;}
    else if(arg==='--reporting'){if(result.reporting)throw new ExportError('duplicate_option');result.reporting=true;}
    else{
      const key=strings.get(arg),val=args[++i];
      if(!key||!val||val.startsWith('--')||Object.hasOwn(result,key))throw new ExportError('invalid_arguments');
      result[key]=key==='maxRequests'?Number(val):val;
    }
  }
  const date=t=>new Date(t).toISOString().slice(0,10),day=86400000;
  if(result.channel!==undefined&&!/^UC[A-Za-z0-9_-]{22}$/.test(result.channel))throw new ExportError('invalid_channel_id');
  if(result.maxRequests!==undefined&&(!Number.isInteger(result.maxRequests)||result.maxRequests<1||result.maxRequests>20000))throw new ExportError('invalid_request_budget');
  const end=result.to??date(now-day);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(end)||!Number.isFinite(Date.parse(end))||date(Date.parse(end))!==end)throw new ExportError('invalid_date_window');
  result.to=end;result.from??=date(Date.parse(end)-89*day);
  const fromDate=Date.parse(result.from);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(result.from)||!Number.isFinite(fromDate)||date(fromDate)!==result.from||result.from>end||
    result.from<'2005-01-01'||end>date(now))throw new ExportError('invalid_date_window');
  result.out??=path.join(homedir(),'YouTube private exports');
  result.client??=path.join(homedir(),'Library','Application Support','Studio Export','oauth-client.json');
  return result;
}
export async function writeLocalExport(opts){
  const base=path.resolve(opts.out);
  if(!opts.token)throw new ExportError('missing_or_invalid_bearer_token');
  await mkdir(base,{mode:0o700,recursive:true});
  const work=await mkdtemp(path.join(base,'.youtube-working-'));
  const published=path.join(base,'youtube-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID());
  let bytes=0,complete=false;
  const sources=[];
  const sink={async put(file,buffer){
    if(!/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:csv|json)$/u.test(file)||file.split('/').some(x=>x==='.'||x==='..'))throw new ExportError('invalid_output_path');
    if(bytes+buffer.length>outputLimit)throw new ExportError('output_budget');
    const dest=path.join(work,file);
    await mkdir(path.dirname(dest),{mode:0o700,recursive:true});
    await writeFile(dest,buffer,{mode:0o600,flag:'wx'});
    bytes+=buffer.length;
    sources.push(file);
  }};
  try{
    const manifest=await exportChannel({...opts,sink});
    // Reserve space for the diagnostic manifest even if the data budget was reached.
    manifest.output={data_bytes:bytes,data_limit_bytes:outputLimit};
    manifest.bundle=opts.noBundle?{status:'not_requested'}:bytes>bundleLimit?{status:'not_written',reason:'bundle_size_limit'}:await writeBundle(work,sources,manifest);
    await writeFile(path.join(work,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
    await rename(work,published);
    complete=true;
    return {manifest,directory:published};
  }finally{if(!complete)await rm(work,{recursive:true,force:true});}
}
async function main(){
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--help'){console.log(HELP);return;}
  if(args.length===1&&args[0]==='--catalog'){console.log(JSON.stringify({scopes:SCOPES,analytics:REPORTS,existing_bulk_types:BULK_TYPES,documentation:DOC},null,2));return;}
  const opts=parse(args);
  let token=process.env.YOUTUBE_ACCESS_TOKEN;
  if(!token){
    const desktop=await readDesktopClient(opts.client);
    console.error('Opening Google in your browser. Choose the account for your YouTube channel and approve read-only access.');
    token=await authorize(desktop);
  }
  const {client,...exportOptions}=opts;
  const {manifest,directory}=await writeLocalExport({...exportOptions,token});
  console.log(JSON.stringify({status:manifest.status,directory,verified_videos:manifest.inventory.verified_owned_count,
    requests:manifest.requests.used,reporting:manifest.reporting.status,bundle:manifest.bundle,stop:manifest.stop?.reason||null},null,2));
  if(manifest.status==='partial')process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  await main().catch(e=>{
    console.error('Export not completed: '+(e instanceof ExportError?e.code:'local_io_or_runtime_error'));
    if(e.code==='desktop_oauth_client_not_found')console.error('Provide the OAuth Desktop app JSON via --client FILE. Keep it on your Mac; do not paste it into chat.');
    if(e.code==='multiple_channels_choose_channel')console.error('More than one channel is available. Run again with --channel and the channel ID from YouTube Studio settings.');
    process.exitCode=1;
  });
}
