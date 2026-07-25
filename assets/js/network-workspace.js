(() => {
  const CHANNEL_NAME='prooflab-lexical-session-v1', SNAPSHOT_KEY='prooflab.lexical.snapshot.v1';
  const channel='BroadcastChannel' in window?new BroadcastChannel(CHANNEL_NAME):null;
  const canvas=document.getElementById('workspaceCanvas'), ctx=canvas.getContext('2d');
  const empty=document.getElementById('emptyState'), legend=document.getElementById('legendPanel'), inspector=document.getElementById('floatingInspector'), status=document.getElementById('statusText');
  const labelMode=document.getElementById('labelMode'), focusCountry=document.getElementById('focusCountry'), communityFocus=document.getElementById('communityFocus');
  let snap=null, selectedKey=null, hoveredKey=null, view={scale:1,tx:0,ty:0}, pointer={down:false,pan:false,lastX:0,lastY:0,pointerId:null};
  let receiveTimer=null;
  const countryNames=new Intl.DisplayNames(['en'],{type:'region'});
  const cname=c=>{try{return countryNames.of(c)||c}catch{return c}};
  const esc=s=>String(s??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function setWorkspaceState(mode,message=''){
    if(mode==='loaded'){
      clearTimeout(receiveTimer);
      empty.hidden=true;
      empty.style.display='none';
      empty.setAttribute('aria-hidden','true');
      empty.textContent='';
      return;
    }
    empty.hidden=false;
    empty.style.display='flex';
    empty.setAttribute('aria-hidden','false');
    empty.textContent=message;
  }
  function loadCached(){try{const x=JSON.parse(localStorage.getItem(SNAPSHOT_KEY)||'null');if(x) applySnapshot(x)}catch{}}
  function applySnapshot(x){
    if(!x?.nodes?.length)return;
    snap=x;
    selectedKey=x.selectedKey||selectedKey;
    setWorkspaceState('loaded');
    legend.hidden=false;
    populateControls();
    renderLegend();
    fit();
    updateInspector();
    status.textContent=x.statusText||`${x.nodes.length} languages · ${x.edges.length} lexical edges`;
  }
  function populateControls(){
    labelMode.value=snap.settings?.labelMode||'smart';
    const countries=[...new Set(snap.nodes.flatMap(n=>n.countries||[]))].sort((a,b)=>cname(a).localeCompare(cname(b))); focusCountry.innerHTML='<option value="all">All selected countries</option>'+countries.map(c=>`<option value="${esc(c)}">${esc(cname(c))}</option>`).join(''); if(countries.includes(snap.settings?.focusCountry))focusCountry.value=snap.settings.focusCountry;
    const counts=new Map(); snap.nodes.forEach(n=>counts.set(n.community,(counts.get(n.community)||0)+1)); const comms=[...counts.keys()].sort((a,b)=>Number(a)-Number(b)); communityFocus.innerHTML='<option value="all">All communities</option>'+comms.map(c=>`<option value="${c}">Community ${c} (${counts.get(c)})</option>`).join(''); if(comms.map(String).includes(String(snap.settings?.communityFocus)))communityFocus.value=String(snap.settings.communityFocus);
  }
  function renderLegend(){ const countries=[...new Set(snap.nodes.flatMap(n=>(n.countries||[]).filter(c=>snap.selectedCountries?.includes(c))))].sort((a,b)=>cname(a).localeCompare(cname(b))); legend.innerHTML='<h3>World lexical language network</h3><div>● Node = language.</div><div>— Edge = lexical similarity (1 − LDND).</div><div>Node fill = current network encoding.</div><div>Outer ring = selected-country membership.</div><hr style="border:0;border-top:1px solid #eadcc8;margin:9px 0">'+countries.map(c=>`<div class="legendRow"><span class="legendSwatch" style="--swatch:${snap.countryColors?.[c]||'#777'}"></span>${esc(cname(c))}</div>`).join(''); }
  function resize(){ const r=canvas.getBoundingClientRect(),d=window.devicePixelRatio||1; canvas.width=Math.max(1,Math.round(r.width*d)); canvas.height=Math.max(1,Math.round(r.height*d)); ctx.setTransform(d,0,0,d,0,0); draw(); }
  function nodeMap(){return new Map((snap?.nodes||[]).map(n=>[n.key,n]));}
  function fit(){ if(!snap?.nodes?.length)return; const xs=snap.nodes.map(n=>n.x),ys=snap.nodes.map(n=>n.y); const minX=Math.min(...xs)-55,maxX=Math.max(...xs)+55,minY=Math.min(...ys)-55,maxY=Math.max(...ys)+55; const w=canvas.clientWidth,h=canvas.clientHeight; view.scale=Math.max(.08,Math.min(4,Math.min(w/Math.max(1,maxX-minX),h/Math.max(1,maxY-minY))*.9)); view.tx=w/2-((minX+maxX)/2)*view.scale; view.ty=h/2-((minY+maxY)/2)*view.scale; draw(); }
  function nodeDim(n){ const cf=communityFocus.value,fc=focusCountry.value; return (cf!=='all'&&String(n.community)!==cf)||(fc!=='all'&&!(n.countries||[]).includes(fc)); }
  function ringCodes(n){return (n.countries||[]).filter(c=>snap.selectedCountries?.includes(c));}
  function drawRing(n,r){ const cs=ringCodes(n);if(!cs.length)return;const rr=r+3/view.scale,lw=3.6/view.scale;if(cs.length===1){ctx.beginPath();ctx.arc(n.x,n.y,rr,0,Math.PI*2);ctx.strokeStyle=snap.countryColors?.[cs[0]]||'#777';ctx.lineWidth=lw;ctx.stroke();return;} const seg=Math.PI*2/cs.length;cs.forEach((c,i)=>{ctx.beginPath();ctx.arc(n.x,n.y,rr,-Math.PI/2+i*seg,-Math.PI/2+(i+1)*seg);ctx.strokeStyle=snap.countryColors?.[c]||'#777';ctx.lineWidth=lw;ctx.stroke();}); }
  function draw(){ const w=canvas.clientWidth,h=canvas.clientHeight;ctx.clearRect(0,0,w,h);if(!snap)return;ctx.save();ctx.translate(view.tx,view.ty);ctx.scale(view.scale,view.scale);const map=nodeMap();const sel=map.get(selectedKey);const neighborSet=new Set((sel?.metric?.neighbors||[]).map(n=>n.key));
    for(const e of snap.edges){const a=map.get(e.a),b=map.get(e.b);if(!a||!b)continue;const selected=e.a===selectedKey||e.b===selectedKey;const dim=nodeDim(a)&&nodeDim(b);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=selected?'rgba(225,112,20,.9)':`rgba(91,76,64,${dim?.015:(.08+e.similarity*.28)})`;ctx.lineWidth=(selected?2.4:.5+e.similarity*1.9)/view.scale;ctx.stroke();}
    const labels=[];for(const n of snap.nodes){const r=n.radius||7,dim=nodeDim(n),selected=n.key===selectedKey,hover=n.key===hoveredKey,neighbor=neighborSet.has(n.key);ctx.globalAlpha=dim?.12:1;drawRing(n,r);ctx.beginPath();ctx.arc(n.x,n.y,r,0,Math.PI*2);ctx.fillStyle=n.fillColor||'#3d88ad';ctx.fill();ctx.strokeStyle=selected?'#1d1712':hover?'#fff':neighbor?'rgba(229,119,24,.95)':'rgba(255,255,255,.92)';ctx.lineWidth=(selected?3:hover?2.5:neighbor?2:1.1)/view.scale;ctx.stroke();ctx.globalAlpha=1;const lm=labelMode.value,smart=lm==='smart'&&(snap.nodes.length<=80||selected||hover||neighbor);if(lm==='all'||smart||(lm==='selected'&&(selected||hover)))labels.push(n);}
    ctx.font=`${12/view.scale}px Segoe UI,Arial`;ctx.textBaseline='middle';for(const n of labels){const x=n.x+(n.radius+5)/view.scale;ctx.lineWidth=3.5/view.scale;ctx.strokeStyle='rgba(255,255,255,.95)';ctx.strokeText(n.name,x,n.y);ctx.fillStyle='#2a211a';ctx.fillText(n.name,x,n.y);}ctx.restore(); }
  function pick(cx,cy){if(!snap)return null;const r=canvas.getBoundingClientRect(),x=(cx-r.left-view.tx)/view.scale,y=(cy-r.top-view.ty)/view.scale;let best=null,bd=Infinity;for(const n of snap.nodes){const d=(n.x-x)**2+(n.y-y)**2,rr=(n.radius+5/view.scale)**2;if(d<=rr&&d<bd){best=n;bd=d}}return best;}
  function updateInspector(){const n=snap?.nodes?.find(x=>x.key===selectedKey);if(!n){inspector.hidden=true;return}inspector.hidden=false;const m=n.metric||{};const map=nodeMap();const neigh=(m.neighbors||[]).slice().sort((a,b)=>b.w-a.w).slice(0,10);inspector.innerHTML=`<h2>${esc(n.name)}</h2><div class="sub">${esc((n.countries||[]).map(cname).join(', '))}</div><div class="kv"><div>Community</div><b>${n.community||'—'}</b><div>Degree</div><b>${m.degree||0}</b><div>Strength</div><b>${Number(m.strength||0).toFixed(4)}</b><div>Betweenness</div><b>${Number(m.betweenness||0).toFixed(5)}</b><div>Closeness</div><b>${Number(m.closeness||0).toFixed(5)}</b><div>Eigenvector</div><b>${Number(m.eigenvector||0).toFixed(5)}</b><div>Clustering</div><b>${Number(m.clustering||0).toFixed(4)}</b></div><div class="neighbors"><b>Strongest lexical neighbors</b>${neigh.map(v=>{const x=map.get(v.key);return `<div class="neighbor"><span>${esc(x?.name||v.key)}</span><b>${Number(v.w||0).toFixed(3)}</b></div>`}).join('')||'<div>No surviving edges.</div>'}</div>`;}
  function select(key,broadcast=true){selectedKey=key;updateInspector();draw();if(broadcast)channel?.postMessage({type:'selection',key});}
  function zoom(f){const cx=canvas.clientWidth/2,cy=canvas.clientHeight/2,wx=(cx-view.tx)/view.scale,wy=(cy-view.ty)/view.scale;view.scale=Math.max(.08,Math.min(6,view.scale*f));view.tx=cx-wx*view.scale;view.ty=cy-wy*view.scale;draw();}
  function csvEscape(v){const s=String(v??'');return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s} function download(name,text){const a=document.createElement('a'),blob=new Blob([text],{type:'text/csv;charset=utf-8'});a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
  function exportNodes(){if(!snap)return;const h=['id','language','countries','family','community','degree','strength','betweenness','closeness','eigenvector','clustering'],lines=[h.join(',')];snap.nodes.forEach(n=>lines.push([n.key,n.name,(n.countries||[]).map(cname).join('; '),n.family,n.community,n.metric.degree,n.metric.strength,n.metric.betweenness,n.metric.closeness,n.metric.eigenvector,n.metric.clustering].map(csvEscape).join(',')));download('world_lexical_language_nodes_workspace.csv',lines.join('\n'));}
  function exportEdges(){if(!snap)return;const lines=[['source','target','similarity_1_minus_ldnd','ldnd','shared_concepts'].join(',')];snap.edges.forEach(e=>lines.push([e.a,e.b,e.similarity,e.ldnd,e.sharedCount??''].map(csvEscape).join(',')));download('world_lexical_language_edges_workspace.csv',lines.join('\n'));}
  function endPointer(e){
    pointer.down=false;
    pointer.pan=false;
    canvas.classList.remove('isPanning');
    if(pointer.pointerId!==null){try{canvas.releasePointerCapture(pointer.pointerId)}catch{}}
    pointer.pointerId=null;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!snap)return;
    const n=pick(e.clientX,e.clientY);
    pointer.down=true;
    pointer.pan=!n;
    pointer.pointerId=e.pointerId;
    pointer.lastX=e.clientX;
    pointer.lastY=e.clientY;
    if(n)select(n.key);
    else canvas.classList.add('isPanning');
    try{canvas.setPointerCapture(e.pointerId)}catch{}
    e.preventDefault();
  });
  canvas.addEventListener('pointermove',e=>{
    if(pointer.down&&pointer.pan){
      view.tx+=e.clientX-pointer.lastX;
      view.ty+=e.clientY-pointer.lastY;
      pointer.lastX=e.clientX;
      pointer.lastY=e.clientY;
      draw();
      e.preventDefault();
      return;
    }
    const n=pick(e.clientX,e.clientY);
    hoveredKey=n?.key||null;
    draw();
  });
  canvas.addEventListener('pointerup',endPointer);
  canvas.addEventListener('pointercancel',endPointer);
  canvas.addEventListener('lostpointercapture',()=>{pointer.down=false;pointer.pan=false;pointer.pointerId=null;canvas.classList.remove('isPanning')});
  canvas.addEventListener('wheel',e=>{if(!snap)return;e.preventDefault();zoom(e.deltaY<0?1.12:.89)},{passive:false});
  document.getElementById('zoomInBtn').onclick=()=>zoom(1.2);document.getElementById('zoomOutBtn').onclick=()=>zoom(.83);document.getElementById('fitBtn').onclick=fit;document.getElementById('resetBtn').onclick=()=>{view={scale:1,tx:0,ty:0};draw()};document.getElementById('nodesCsvBtn').onclick=exportNodes;document.getElementById('edgesCsvBtn').onclick=exportEdges;document.getElementById('fullscreenBtn').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();[labelMode,focusCountry,communityFocus].forEach(x=>x.addEventListener('change',draw));window.addEventListener('resize',resize);
  channel?.addEventListener('message',e=>{const m=e.data||{};if(m.type==='snapshot')applySnapshot(m.snapshot);else if(m.type==='selection'&&m.key)select(m.key,false)});
  resize();
  setWorkspaceState('waiting','Waiting for the current lexical network from the main ProofLab window…');
  loadCached();
  channel?.postMessage({type:'request-state',workspace:'network'});
  setTimeout(()=>channel?.postMessage({type:'request-state',workspace:'network'}),400);
  receiveTimer=setTimeout(()=>{
    if(!snap){
      setWorkspaceState('failed','Unable to receive the current lexical network. Return to the main ProofLab window, build a lexical network, and reopen this workspace.');
      status.textContent='Network snapshot was not received.';
    }
  },5000);
})();
