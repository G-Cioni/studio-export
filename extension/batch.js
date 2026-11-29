/* Only known, read-only Analytics routes. No page-provided URL or API calls. */
(() => {
  'use strict';
  const origin='https://studio.youtube.com', permission={origins:[origin+'/*']};
  const key='studio-export-batch-v1';
  const routes={video:['overview','reach','engagement','audience'],channel:['overview','content','audience']};
  function scope(url){
    try {
      const u=new URL(url);
      if(u.origin!==origin||u.username||u.password)return null;
      const parts=u.pathname.match(/^\/(video|channel)\/([^/]+)(?:\/|$)/);
      if(!parts)return null;
      const [,kind,id]=parts;
      if(!(kind==='video'?/^[\w-]{11}$/:/^UC[\w-]{22}$/).test(id))return null;
      return {kind,id};
    }catch{return null;}
  }
  const plan=({kind,id})=>(routes[kind]||[]).map(name=>({name,url:origin+'/'+kind+'/'+id+'/analytics/hub_'+name}));
  function same(url,want){
    try{const a=new URL(url),b=new URL(want);return a.origin===b.origin&&a.pathname.replace(/\/$/,'')===b.pathname.replace(/\/$/,'');}catch{return false;}
  }
  const api={key,permission,scope,plan,same};
  if(typeof module==='object')module.exports=api;else globalThis.StudioBatch=api;
})();
