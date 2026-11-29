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
  const excludedScopes=Object.freeze([
    'all_video_inventory_and_per_video_reports','underlying_chart_data','unloaded_unavailable_or_paginated_rows',
    'other_dates_filters_or_dimensions','comments_account_and_settings','unexposed_or_private_api_data'
  ]);
  const iso=value=>Number.isFinite(value)?new Date(value).toISOString():null;
  const knownStatus=new Set(['waiting','loading','saved','truncated','redirected','unavailable','cancelled','limit','not_run']);
  const isSaved=s=>s.status==='saved'||s.status==='truncated';
  function readableCounts(snapshot){
    const tables=Array.isArray(snapshot?.tables)?snapshot.tables:[];
    return {
      visible_text_lines:Array.isArray(snapshot?.visible_text)?snapshot.visible_text.length:0,
      visible_structured_tables:tables.length,
      visible_table_rows:tables.reduce((count,t)=>count+(Array.isArray(t.rows)?t.rows.length:0),0),
      accessible_visual_labels:Array.isArray(snapshot?.accessible_visual_labels)?snapshot.accessible_visual_labels.length:0
    };
  }
  function describeCoverage(job,entries){
    const captured=Array.isArray(entries)?entries.filter(e=>e.batch_id===job.id):null;
    const routes=(job.steps||[]).map(s=>{
      const status=knownStatus.has(s.status)?s.status:'unavailable';
      const saved=isSaved({status});
      const entry=captured?.find(e=>s.snapshot_id?e.id===s.snapshot_id:e.batch_route===s.name||same(e.url,s.url));
      const included=saved&&captured?!!entry:null;
      const readable=saved?(s.readable||(entry?readableCounts(entry):null)):null;
      const recordedGap=s.reason==='unstable_visible_content'?s.reason:['redirected','unavailable','cancelled','limit','not_run','truncated'].includes(status)?s.reason||status:null;
      const gap=recordedGap||(included===false?'saved_snapshot_not_in_collection':null);
      let path=null;
      try{if(new URL(s.url).origin===origin)path=new URL(s.url).pathname;}catch{/* No valid route. */}
      return {
        route:s.name,planned_path:path,planned_at:iso(s.planned_at??job.started),navigation_requested_at:iso(s.navigation_requested_at),
        visited_at:iso(s.visited_at),capture_completed_at:iso(s.capture_completed_at),saved_at:iso(s.saved_at),finished_at:iso(s.finished_at),
        status,reason:recordedGap,truncated:status==='truncated',included_in_export:included,snapshot_id:s.snapshot_id||entry?.id||null,
        readable,known_gap:gap,...(s.redirect_path?{redirect_path:s.redirect_path}:{})
      };
    });
    const counts={
      planned:routes.length,
      attempted:routes.filter(r=>r.navigation_requested_at).length,
      visited:routes.filter(r=>r.visited_at).length,
      saved:routes.filter(isSaved).length,
      included:captured?routes.filter(r=>r.included_in_export===true).length:null,
      truncated:routes.filter(r=>r.truncated).length,
      skipped:routes.filter(r=>['redirected','unavailable','cancelled','limit','not_run'].includes(r.status)).length
    };
    const known_gaps=routes.flatMap(r=>[...new Set([r.known_gap,...(r.included_in_export===false?['saved_snapshot_not_in_collection']:[])].filter(Boolean))]
      .map(reason=>({route:r.route,reason})));
    const manuallyStopped=job.status==='cancelled'&&(!job.reason||job.reason==='user_cancelled');
    const outcome=job.status==='running'?'running':manuallyStopped?'stopped':
      !counts.saved?'no_views_saved':known_gaps.length?'finished_with_gaps':'visible_routes_saved';
    return {
      schema:'studio-export/channel-coverage-v1',mode:'channel_analytics_visible_views',
      channel_id:job.entity,run_id:job.id,started_at:iso(job.started),finished_at:iso(job.finished),
      outcome,interruption_reason:job.reason||null,channel_data_completeness:'unknown',filter_scope:'as_displayed_per_background_view',
      excluded_scopes:[...excludedScopes],counts,known_gaps,routes
    };
  }
  const api={key,permission,scope,plan,same,describeCoverage,readableCounts};
  if(typeof module==='object')module.exports=api;else globalThis.StudioBatch=api;
})();
