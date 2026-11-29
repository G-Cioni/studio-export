import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {authorize,readDesktopClient} from './oauth.mjs';
import {parse} from './cli.mjs';
import {SCOPES} from './catalog.mjs';
const dummy={client_id:'test.apps.googleusercontent.com',client_secret:'mock-secret'};

test('Desktop client accepts only installed config; missing filename is distinct',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'studio-oauth-test-'));
  try {
    const file=path.join(dir,'config.json');
    await assert.rejects(readDesktopClient(file),{code:'desktop_oauth_client_not_found'});
    await writeFile(file,JSON.stringify({web:dummy}));
    await assert.rejects(readDesktopClient(file),{code:'invalid_desktop_oauth_client'});
    await writeFile(file,JSON.stringify({installed:{...dummy,token_uri:'https://not-google.test'}}));
    assert.deepEqual(await readDesktopClient(file),dummy);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('host-only callback ignores mismatched state; S256 binds token POST to same launch',async()=>{
  let launch;
  const access=await authorize(dummy,{
    open:async href=>{
      launch=new URL(href);
      assert.equal(launch.origin,'https://accounts.google.com');
      assert.equal(launch.searchParams.get('client_secret'),null);
      assert.deepEqual(launch.searchParams.get('scope').split(' '),SCOPES);
      const redirect=new URL(launch.searchParams.get('redirect_uri'));
      assert.equal(redirect.hostname,'127.0.0.1');
      redirect.search=new URLSearchParams({state:'wrong',code:'bad'});
      assert.equal((await fetch(redirect)).status,400);
      redirect.search=new URLSearchParams({state:launch.searchParams.get('state'),code:'mock-code'});
      assert.equal((await fetch(redirect)).status,200);
    },
    fetchImpl:async(href,opts)=>{
      assert.equal(href,'https://oauth2.googleapis.com/token');
      assert.equal(opts.method,'POST');
      assert.equal(opts.redirect,'error');
      assert.equal(opts.body.get('code'),'mock-code');
      assert.equal(opts.body.get('redirect_uri'),launch.searchParams.get('redirect_uri'));
      assert.equal(createHash('sha256').update(opts.body.get('code_verifier')).digest('base64url'),launch.searchParams.get('code_challenge'));
      return Response.json({access_token:'mock-access-token',scope:SCOPES.join(' '),token_type:'Bearer'});
    }});
  assert.equal(access,'mock-access-token');
});

test('consent denial stops before token call; refused scope is not usable',async()=>{
  const navigate=reason=>async href=>{
    const u=new URL(href), p=new URL(u.searchParams.get('redirect_uri'));
    p.search=new URLSearchParams({state:u.searchParams.get('state'),...reason});
    await fetch(p);
  };
  await assert.rejects(authorize(dummy,{open:navigate({error:'access_denied'}),
    fetchImpl:()=>assert.fail('Should not exchange denied authorization')}),{code:'google_authorization_not_granted'});
  await assert.rejects(authorize(dummy,{open:navigate({code:'valid'}),
    fetchImpl:()=>Response.json({access_token:'mock-token',scope:SCOPES[0],token_type:'Bearer'})}),{code:'youtube_scopes_not_granted'});
});

test('defaults are 90 inclusive days; invalid/future dates fail before authorization',()=>{
  const now=Date.parse('2026-11-29T12:00:00Z');
  const args=parse([],now);
  assert.equal(args.to,'2026-11-28');
  assert.equal((Date.parse(args.to)-Date.parse(args.from))/86400000,89);
  assert.equal(args.channel,undefined);
  assert.throws(()=>parse(['--to','2026-11-31'],now),{code:'invalid_date_window'});
  assert.throws(()=>parse(['--to','2026-11-30'],now),{code:'invalid_date_window'});
});
