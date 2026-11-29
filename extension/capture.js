function captureStudio(allowComments, guided=false) {
  try { return collect(); } catch(e) { return {error:e.message || 'Impossibile leggere la vista.',reason:e.reason||'unavailable'}; }
  function collect() {
    const origin = 'https://studio.youtube.com';
    if (location.origin !== origin) throw Error('Apri una scheda di YouTube Studio.');
    function refuse(reason,message) {const error=Error(message);error.reason=reason;throw error;}
    const supportedGuided = /^(?:\/channel\/UC[\w-]{22}(?:\/(?:dashboard|analytics|videos|content|comments|community)(?:\/[^/]+)*)?|\/video\/[\w-]{11}\/(?:analytics|edit|comments|community)(?:\/[^/]+)*|\/(?:analytics|content|comments)(?:\/[^/]+)*)\/?$/i.test(location.pathname);
    const allowed = /^\/(channel\/UC[\w-]{22}|video\/[\w-]{11})(?:\/|$)/.test(location.pathname)
      || /^\/(?:analytics|content|comments)(?:\/|$)/.test(location.pathname);
    if (!allowed || (guided&&!supportedGuided) || /(?:^|\/)(?:account|settings|permissions|invite|billing|monetization|copyright|customization|translations|subtitle|subtitles)(?:\/|$)/i.test(location.pathname)) {
      refuse('unsupported','Apri Dashboard, Contenuti, Analytics o il dettaglio di un video.');
    }
    const language = document.documentElement.lang || null;
    const c = location.pathname.match(/\/channel\/(UC[\w-]{22})(?:\/|$)/);
    const v = location.pathname.match(/\/video\/([\w-]{11})(?:\/|$)/);
    const cap = { characters: 180000, nodes: 13500, cells: 2600 };
    const omit = 'script,style,template,noscript,iframe,svg,canvas,dialog,[role=dialog],nav,[role=navigation],footer,[contenteditable=true],[inert],[aria-hidden=true],input,textarea,select,#account-menu,[id*=avatar],ytcp-signin-dialog';
    const commentSurface = /(?:^|\/)(?:comments|community)(?:\/|$)/i.test(location.pathname)
      || !!document.querySelector('ytcp-comments-section,ytcp-comment-thread,ytcp-comments-app');
    if (commentSurface && !allowComments) refuse('comments_excluded','La vista include commenti. Spunta il consenso solo se vuoi includerli nel file.');
    const commentSelector = 'ytcp-comments-section,ytcp-comment-thread,ytcp-comments-app,[id=comments]';
    const root = document.querySelector('main,[role=main]') || document.querySelector('ytcp-app') || document.body;
    const tables = [], text = [], headings = [], active_labels = [], chart_descriptions = [];
    const seenNodes = new Set(), seenLine = new Set(), containers = new Map();
    let chars = 0, cells = 0, truncated = false;
    function string(x,max=1000) {
      return String(x || '').replace(/\s+/gu,' ').trim()
        .replace(/[\p{L}0-9._%+\-]+@[\p{L}0-9.\-]+\.[\p{L}]{2,}/giu,'[email omessa]')
        .slice(0,max);
    }
    function push(target,value) {
      const s = string(value);
      if (!s) return;
      if (chars + s.length > cap.characters) { truncated = true; return; }
      chars += s.length; target.push(s);
    }
    function shown(el) {
      if (el.hidden || el.matches(omit) || (!allowComments && el.matches(commentSelector))) return false;
      const style = getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse' && style.contentVisibility !== 'hidden';
    }
    function name(el) {
      return el.getAttribute('aria-label') || el.getAttribute('title') || '';
    }
    const tableSelector = 'table,[role=table],[role=grid],ytcp-video-section,ytcp-analytics-table,ytcp-table';
    const rowSelector = 'tr,[role=row],ytcp-video-row,ytcp-table-row';
    const cellSelector = 'td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader],ytcp-table-cell';
    function children(el) {
      if (el.tagName === 'SLOT') {
        const nodes = el.assignedNodes({flatten:true});
        if (nodes.length) return nodes;
      }
      return el.shadowRoot ? el.shadowRoot.childNodes : el.childNodes;
    }
    function walk(node, table, row, cell, label) {
      if (seenNodes.size >= cap.nodes) { truncated = true; return; }
      if (seenNodes.has(node)) return;
      seenNodes.add(node);
      if (node.nodeType === Node.TEXT_NODE) {
        const value = string(node.nodeValue);
        if (cell) push(cell,value);
        else if (row) push(row.loose,value);
        else if (value && !seenLine.has(value) && text.length < 2400) { seenLine.add(value); push(text,value); }
        else if (text.length >= 2400) truncated = true;
        if (label) push(label,value);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || !shown(node)) return;
      const el = node;
      if (el.matches(tableSelector)) {
        const caption = el.querySelector('caption')?.innerText;
        const title = string(name(el) || caption);
        table = {label:title || null, rows:[]}; tables.push(table); row = null; cell = null;
        containers.set(el,table);
      }
      if (el.matches(rowSelector)) {
        if (!table) {
          const parent = el.parentElement || el.getRootNode().host;
          if (!containers.has(parent)) {const t={label:null,rows:[]};containers.set(parent,t);tables.push(t);}
          table = containers.get(parent);
        }
        row = {fields:[], loose:[], kind: el.closest('thead') ? 'header' : 'data'};
        table.rows.push(row); cell = null;
      }
      if (row && el.matches(cellSelector) && !cell) {
        if (cells >= cap.cells) { truncated = true; return; }
        if (el.matches('th,[role=columnheader]') && !el.matches('[scope=row]')) row.kind = 'header';
        cells++; cell = []; row.fields.push(cell);
      }
      const isHeading = el.matches('h1,h2,h3,h4,[role=heading]');
      const isActive = el.matches('[aria-selected=true],[aria-pressed=true],ytcp-date-range-selector,ytcp-analytics-date-range-picker,ytcp-filter-bar');
      const newLabel = isHeading || isActive ? [] : null;
      if (el.matches('[role=img],img,ytcp-analytics-chart,ytcp-analytics-line-chart')) push(chart_descriptions,name(el) || el.alt);
      for (const child of children(el)) walk(child,table,row,cell,newLabel || label);
      if (newLabel) {
        const named = name(el) || newLabel.join(' ');
        if (isHeading) push(headings,named);
        if (isActive) push(active_labels,named);
      }
    }
    // Only these two public-facing video fields, in the video editor. No
    // arbitrary form values are read, even on a permitted Studio route.
    const video_details = {};
    if (!guided && v && /\/edit\/?$/.test(location.pathname)) {
      for (const [id,field] of [['title-textarea','title'],['description-textarea','description']]) {
        const host = document.querySelector('#'+id);
        const editor = (host?.shadowRoot || host)?.querySelector('#textbox,[contenteditable="true"],textarea');
        if (!editor || !getVisibleField(host,editor)) continue;
        const value = String(editor.value ?? editor.innerText ?? '').trim();
        video_details[field] = value.slice(0,6000);
      }
    }
    function getVisibleField(host,editor) {
      if (host.hidden || editor.hidden || !editor.getClientRects().length) return false;
      return getComputedStyle(editor).visibility === 'visible';
    }
    if (!root || (guided && (root.getAttribute('aria-busy')==='true' || document.readyState==='loading'))) throw Error('Questa vista non è ancora pronta.');
    walk(root,null,null,null,null);
    const structured = tables.map(t => ({
      label:t.label,
      rows:t.rows.map(r => ({kind:r.kind,values:(r.fields.length ? r.fields : r.loose.map(x=>[x])).map(f=>f.join(' '))})).filter(r=>r.values.length)
    })).filter(t=>t.rows.length);
    if (!structured.length && !text.length && !Object.keys(video_details).length) throw Error('Nessun dato leggibile. Attendi il caricamento o importa un CSV.');
    return {
      kind:'snapshot', captured_at:new Date().toISOString(), channel_id:c?.[1] || null, video_id:v?.[1] || null,
      url:origin+location.pathname, language,
      title:string(document.title,140), headings:[...new Set(headings)], selected_labels:[...new Set(active_labels)],
      tables:structured, visible_text:text,
      video_details: Object.keys(video_details).length ? {...video_details, potentially_unsaved: true} : null, accessible_visual_labels:[...new Set(chart_descriptions)],
      coverage:{ scope:'currently_rendered_dom', truncated, comments_enabled:!!allowComments,
        excludes:['unloaded rows','chart-only series','hidden API responses','navigation and authentication controls',guided?'all form values':'form values other than video title and description'] }
    };
  }
}
