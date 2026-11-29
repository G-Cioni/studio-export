import {createServer} from 'node:http';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {SCOPES} from './catalog.mjs';
import {ExportError} from './exporter.mjs';

const authEndpoint='https://accounts.google.com/o/oauth2/v2/auth';
const tokenEndpoint='https://oauth2.googleapis.com/token';
const launch=promisify(execFile);
const fail=code=>{throw new ExportError(code);};
export async function readDesktopClient(file){
  try{
    if((await stat(file)).size>32*1024)fail('invalid_desktop_oauth_client');
    const {installed}=JSON.parse(await readFile(file,'utf8'));
    if(!installed||!/^[\w-]+\.apps\.googleusercontent\.com$/.test(installed.client_id)||typeof installed.client_secret!=='string'||
      !installed.client_secret||installed.client_secret.length>250)fail('invalid_desktop_oauth_client');
    return {client_id:installed.client_id,client_secret:installed.client_secret};
  }catch(e){
    if(e instanceof ExportError)throw e;
    fail(e.code==='ENOENT'?'desktop_oauth_client_not_found':'invalid_desktop_oauth_client');
  }
}
const sameSecret=(a,b)=>typeof a==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const page=(code,res,text)=>{
  res.writeHead(code,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer',
    'content-security-policy':"default-src 'none'","connection":"close"});
  res.end(text);
};
async function browserOpen(url){
  const app=process.platform==='darwin'?'/usr/bin/open':process.platform==='linux'?'xdg-open':null;
  if(!app)fail('browser_launch_unavailable');
  try{await launch(app,[url],{timeout:10000});}catch{fail('browser_launch_failed');}
}
export async function authorize(client,{open=browserOpen,fetchImpl=fetch,timeoutMs=180000}={}){
  const state=randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url');
  const challenge=createHash('sha256').update(verifier).digest('base64url');
  let callback,resolveCode;
  const received=new Promise(resolve=>resolveCode=resolve);
  const server=createServer((req,res)=>{
    if(!callback||req.method!=='GET'||req.headers.host!==callback.host||typeof req.url!=='string'||!req.url.startsWith('/oauth/callback?')||req.url.length>8200){
      page(404,res,'Not found.');return;
    }
    const u=new URL(req.url,callback);
    let valid=false;
    try{valid=u.searchParams.getAll('state').length===1&&sameSecret(u.searchParams.get('state'),state);}catch{/* invalid signature */}
    if(!valid){page(400,res,'This request does not match the active session.');return;}
    const code=u.searchParams.get('code');
    if(u.searchParams.has('error')||u.searchParams.getAll('code').length!==1||!code||code.length>4096){
      page(400,res,'Authorization was not completed. Return to Studio Export.');
      resolveCode({error:'google_authorization_not_granted'});return;
    }
    page(200,res,'Authorization response received. You can close this tab and return to Studio Export.');
    resolveCode({code});
  });
  let timer;
  try{
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    callback=new URL('http://127.0.0.1:'+server.address().port+'/oauth/callback');
    const url=new URL(authEndpoint);
    url.search=new URLSearchParams({client_id:client.client_id,redirect_uri:callback.href,scope:SCOPES.join(' '),
      response_type:'code',code_challenge:challenge,code_challenge_method:'S256',state,access_type:'online',prompt:'select_account'});
    timer=setTimeout(()=>resolveCode({error:'google_authorization_timed_out'}),timeoutMs);
    await open(url.href);
    const result=await received;
    if(result.error)fail(result.error);
    let response;
    try{
      response=await fetchImpl(tokenEndpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
        body:new URLSearchParams({code:result.code,client_id:client.client_id,client_secret:client.client_secret,
          redirect_uri:callback.href,code_verifier:verifier,grant_type:'authorization_code'})});
    }catch{fail('google_token_exchange_failed');}
    if(!response.ok)fail('google_token_exchange_failed');
    let tokens;
    try{tokens=await response.json();}catch{fail('google_token_exchange_failed');}
    if(typeof tokens.access_token!=='string'||!tokens.access_token||tokens.token_type?.toLowerCase()!=='bearer')fail('google_token_exchange_failed');
    const granted=new Set(String(tokens.scope||'').split(/\s+/));
    if(!SCOPES.every(scope=>granted.has(scope)))fail('youtube_scopes_not_granted');
    return tokens.access_token;
  }finally{
    clearTimeout(timer);
    server.close();
  }
}
