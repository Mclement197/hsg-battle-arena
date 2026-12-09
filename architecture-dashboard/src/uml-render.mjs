// One bounded scene drives SVG and native draw.io cells: no screenshot export.
const ink = '#17312d', stroke = '#29786c', fill = '#edf4f3';
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function lines(value, width = 42) {
  const out = []; let line = '';
  for (const word of value.split(/\s+/)) {
    if (line && line.length + word.length + 1 > width) { out.push(line); line = ''; }
    line += (line ? ' ' : '') + word;
  }
  return [...out, line];
}
export function umlScene(model, view) {
  const scene = { width:view.uml.width || 900, height:view.uml.height || 300, shapes:[] };
  const nodes = model.nodes.filter(n => view.nodes.includes(n.id)), byId = new Map(nodes.map(n=>[n.id,n]));
  const edges = model.edges.filter(e => view.edges.includes(e.id));
  const put = (id, type, data, source) => { const shape = {id,type,...data,...(source ? { modelId:source.id, provenance:source.provenance } : {})}; scene.shapes.push(shape); return shape; };
  const rect = (id,x,y,w,h,source,extra={}) => put(id,'rect',{x,y,width:w,height:h,fill,stroke,...extra},source);
  const text = (id,value,x,y,w,source,extra={}) => put(id,'text',{text:value,x,y,width:w,height:20,size:13,fill:ink,...extra},source);
  const line = (id,points,source,extra={}) => put(id,'line',{points,stroke,arrow:'none',...extra},source);
  const label = (id,value,x,y,w,source,extra={}) => text(id,value,x,y,w,source,{background:'#ffffff',...extra});
  if (!nodes.length) { text(view.id+'-empty','No supported source definitions found.',35,40,650); return scene; }
  if (view.type === 'component') {
    for (const n of nodes) {
      const [x,y] = view.uml.positions[n.id];
      rect(n.id,x,y,n.width,n.height,n);
      text(n.id+'-stereotype','«component»',x+10,y+10,n.width-55,n,{size:12});
      const title = lines(n.label,28);
      title.forEach((t,i)=>text(n.id+'-title-'+i,t,x+10,y+33+i*19,n.width-20,n,{bold:true}));
      // UML component icon: body and its two small tabs.
      rect(n.id+'-icon',x+n.width-27,y+9,17,23,n,{fill:'#ffffff'});
      rect(n.id+'-tab1',x+n.width-32,y+13,10,6,n,{fill:'#ffffff'});
      rect(n.id+'-tab2',x+n.width-32,y+23,10,6,n,{fill:'#ffffff'});
    }
    for (const i of view.uml.interfaces) {
      const e=edges.find(e=>e.id===i.edge), p=byId.get(i.provider), c=byId.get(i.consumer);
      const [px]=view.uml.positions[p.id], [cx]=view.uml.positions[c.id];
      // Assembled UML interface: the provided circle sits inside the required
      // socket. Separated centers misleadingly looked like two unconnected ports.
      const ball=i.x+10, socket=ball;
      const portId = e.id+'-required-port', ballId=e.id+'-provided';
      rect(portId,socket-11,i.y-11,22,22,e,{fill:'none',stroke:'none',parentId:c.id});
      line(e.id+'-required-stem',[[cx+c.width,i.y],[socket-11,i.y]],e,{parentId:c.id,sourceId:c.id,targetId:portId});
      // Open socket faces the provided lollipop, not a data-flow arrow.
      const arc=Array.from({length:17},(_,j)=>{const a=Math.PI/2+j*Math.PI/16;return [socket+11*Math.cos(a),i.y+11*Math.sin(a)];});
      line(e.id+'-socket',arc,e,{parentId:portId});
      put(ballId,'ellipse',{x:ball-8,y:i.y-8,width:16,height:16,stroke,fill:'#ffffff',parentId:p.id},e);
      line(e.id+'-provided-stem',[[ball+8,i.y],[px,i.y]],e,{parentId:p.id,sourceId:ballId,targetId:p.id});
      label(e.id+'-label',i.label,cx+c.width+3,i.y-31,px-cx-c.width-6,e,{size:11,align:'center',height:27});
    }
    const routes = {
      'component-bot-use':[[965,205],[965,390]],
      'component-stats-use':[[1080,165],[1120,165],[1120,670],[1080,670]],
      'component-policy-stats':[[1045,480],[1045,625]],
      'component-roster-use':[[35,180],[15,180],[15,590],[965,590],[965,625]],
      'component-present-use':[[115,205],[115,390]],
      'component-world-use':[[220,205],[220,300],[535,300],[535,390]],
      'component-local-callback':[[420,445],[265,445]]
    };
    const labels = {
      'component-bot-use':[980,280,120], 'component-stats-use':[966,556,150],
      'component-policy-stats':[850,510,170],
      'component-roster-use':[470,565,160], 'component-present-use':[40,275,180],
      'component-world-use':[325,275,175], 'component-local-callback':[268,400,145]
    };
    for(const e of edges.filter(e=>e.kind!=='interface')) {
      line(e.id,routes[e.id],e,{dashed:true,arrow:'open'});
      const [x,y,w]=labels[e.id]; lines(e.label,Math.floor(w/6.2)).forEach((t,i)=>label(e.id+'-label-'+i,t,x,y+i*17,w,e,{size:12,height:17}));
    }
    text('component-legend','○ provided interface   ⊂ required socket   - - > dependency (not inheritance)',35,745,1070,null,{size:13});
    view.modes.forEach((m,i)=>text('component-mode-'+m.id,m.label+' — '+m.detail,35,780+i*28,1080,null,{size:12}));
  } else if (view.type === 'sequence') {
    const xs = new Map(view.uml.lifelines.map((id,i)=>[id,130+i*300]));
    for(const n of nodes) {
      const x=xs.get(n.id);
      rect(n.id,x-100,35,200,50,n);
      text(n.id+'-title',n.label,x-95,51,190,n,{bold:true,align:'center'});
      line(n.id+'-lifeline',[[x,85],[x,view.uml.lifelineEnd]],n,{dashed:true});
    }
    for(const [i,a] of view.uml.activations.entries()) rect('sequence-activation-'+i,xs.get(a.lifeline)-6,a.y,12,a.height,byId.get(a.lifeline),{fill:'#ffffff'});
    for(const f of view.uml.fragments) {
      rect(f.id,f.x,f.y,f.width,f.height,null,{fill:'none'});
      rect(f.id+'-tab',f.x,f.y,52,28,null,{fill:'#ffffff',parentId:f.id});
      text(f.id+'-operator',f.label,f.x+8,f.y+5,40,null,{bold:true,parentId:f.id+'-tab'});
      text(f.id+'-guard',f.guard,f.x+65,f.y+7,250,null,{parentId:f.id});
      line(f.id+'-divider',[[f.x,f.divider],[f.x+f.width,f.divider]],null,{dashed:true,parentId:f.id});
      text(f.id+'-valid',f.secondGuard,f.x+65,f.divider+9,250,null,{parentId:f.id});
    }
    for(const e of edges) {
      const x1=xs.get(e.source),x2=xs.get(e.target),self=x1===x2;
      const points=self?[[x1+6,e.y],[x1+80,e.y],[x1+80,e.y+25],[x1+6,e.y+25]]:[[x1,e.y],[x2,e.y]];
      line(e.id,points,e,{dashed:e.kind==='return',arrow:e.kind==='call'?'block':'open'});
      const x=self?x1+15:Math.min(x1,x2)+12;
      const width=self?Math.min(670,scene.width-x-25):Math.abs(x2-x1)-24;
      const content=lines(e.label,Math.floor(width/7.5));
      content.forEach((t,i)=>label(e.id+'-label-'+i,t,x,e.y-23-(content.length-1-i)*18,width,e,{size:14,height:18}));
    }
    lines(view.uml.note,125).forEach((t,i)=>text('sequence-note-'+i,t,35,view.uml.noteY+i*22,1150,null,{size:13}));
  } else if (view.type === 'class') {
    const routes = {
      'class-rooms':[[320,150],[435,150]],
      'class-teams':[[765,105],[925,105]],
      'class-players':[[765,140],[900,140],[900,310],[925,310]],
      'class-credentials':[[765,180],[850,180],[850,355],[925,355]],
      'class-turn-relation':[[600,255],[600,430]],
      'class-history':[[765,220],[800,220],[800,610],[925,610]],
      'class-prebattle-relation':[[460,255],[460,375],[175,375],[175,430]],
      'class-presentation-events':[[765,805],[925,870]],
      'class-world-events':[[765,1140],[845,1140],[845,905],[925,905]],
      'class-client-view':[[320,805],[435,805]]
    };
    const placements = {
      'class-rooms':[330,80,100], 'class-teams':[780,45,140],
      'class-players':[925,185,220], 'class-credentials':[925,405,260],
      'class-turn-relation':[610,345,150], 'class-history':[825,445,95],
      'class-prebattle-relation':[250,345,150], 'class-presentation-events':[780,750,150],
      'class-world-events':[860,1020,245], 'class-client-view':[322,750,110]
    };
    // Relationships first so compartments remain unobscured.
    for(const e of edges) {
      const points=routes[e.id];
      line(e.id,points,e,{startArrow:e.kind==='composition'?'diamond':'none',arrow:e.kind==='dependency'?'open':'none',dashed:e.kind==='dependency'});
      const [x,y,w]=placements[e.id];
      lines(e.label,Math.floor(w/6.5)).forEach((t,i)=>label(e.id+'-label-'+i,t,x,y+i*17,w,e,{size:12,height:17}));
      if(e.fromMultiplicity) {
        const p=points[0],q=points.at(-1);
        const vertical=points[1][0]===p[0];
        label(e.id+'-from',e.fromMultiplicity,p[0]+8,p[1]+(vertical?8:-23),30,e,{size:12});
        const targetLabel = e.id === 'class-presentation-events' ? [q[0]-55,q[1]+8] : e.id === 'class-world-events' ? [q[0]-75,q[1]+8] : [q[0]-(e.id === 'class-credentials'?65:75),q[1]-23];
        label(e.id+'-to',e.toMultiplicity,...targetLabel,45,e,{size:12,align:'right'});
      }
    }
    for(const n of nodes) {
      rect(n.id,n.x,n.y,n.width,n.height,n);
      text(n.id+'-name',(n.stereotype==='record'?'«record» ':'')+n.label,n.x+8,n.y+13,n.width-16,n,{size:15,bold:true,align:'center'});
      line(n.id+'-compartment-attributes',[[n.x,n.y+43],[n.x+n.width,n.y+43]],n);
      n.attributes.forEach((t,i)=>text(n.id+'-attribute-'+i,t,n.x+10,n.y+50+i*21,n.width-20,n,{size:14}));
      const split=n.y+47+n.attributes.length*21;
      line(n.id+'-compartment-operations',[[n.x,split],[n.x+n.width,split]],n);
      (n.operations.length?n.operations:[n.stereotype==='record'?'— no methods (record)':'— no listed methods found']).forEach((t,i)=>text(n.id+'-operation-'+i,t,n.x+10,split+7+i*21,n.width-20,n,{size:14,height:18}));
    }
    text('class-legend','◆ ownership / composition     — association     - - > dependency     «record» = conceptual JS shape, not an implementation class',30,1255,1220,null,{size:12});
    text('class-owner-constraint',view.uml.ownershipConstraint,30,1310,1220,null,{size:13});
    text('class-bounds','Default capacity bounds shown. Friend has 2 seats; Bot has 2 internal players; group rooms have up to 200. No inheritance is implied.',30,1280,1220,null,{size:12});
  }
  return scene;
}
export function sceneSvg(scene, view) {
  const marker=(name,body)=>'<marker id="'+name+'" markerWidth="12" markerHeight="12" refX="10" refY="5" orient="auto-start-reverse" markerUnits="userSpaceOnUse">'+body+'</marker>';
  const defs=marker('open','<path d="M 1 1 L 10 5 L 1 9" fill="none" stroke="'+stroke+'"/>')+marker('block','<path d="M 1 1 L 10 5 L 1 9 Z" fill="'+stroke+'"/>')+marker('diamond','<path d="M 0 5 L 6 1 L 12 5 L 6 9 Z" fill="'+stroke+'"/>');
  const shapes=scene.shapes.map(s=>{
    const meta=' id="'+esc(s.id)+'"'+(s.modelId?' data-model-id="'+esc(s.modelId)+'"':'');
    if(s.type==='line') return '<polyline'+meta+' points="'+s.points.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="'+stroke+'" stroke-width="1.5"'+(s.dashed?' stroke-dasharray="6 5"':'')+(s.arrow&&s.arrow!=='none'?' marker-end="url(#'+s.arrow+')"':'')+(s.startArrow&&s.startArrow!=='none'?' marker-start="url(#'+s.startArrow+')"':'')+'/>';
    if(s.type==='rect'||s.type==='ellipse') return '<'+s.type+meta+(s.type==='rect'?' x="'+s.x+'" y="'+s.y+'" width="'+s.width+'" height="'+s.height+'"':' cx="'+(s.x+s.width/2)+'" cy="'+(s.y+s.height/2)+'" rx="'+s.width/2+'" ry="'+s.height/2+'"')+' fill="'+s.fill+'" stroke="'+s.stroke+'"/>';
    const anchor=s.align==='center'?'middle':s.align==='right'?'end':'start';
    const x=s.x+(s.align==='center'?s.width/2:s.align==='right'?s.width:0);
    return (s.background?'<rect x="'+s.x+'" y="'+s.y+'" width="'+s.width+'" height="'+s.height+'" fill="'+s.background+'"/>':'')+'<text'+meta+' x="'+x+'" y="'+(s.y+s.size)+'" font-family="Arial, sans-serif" font-size="'+s.size+'"'+(s.bold?' font-weight="bold"':'')+' fill="'+s.fill+'" text-anchor="'+anchor+'">'+esc(s.text)+'</text>';
  }).join('\n');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+scene.width+'" height="'+scene.height+'" viewBox="0 0 '+scene.width+' '+scene.height+'" role="img" aria-labelledby="uml-title uml-description"><title id="uml-title">'+esc(view.name)+'</title><desc id="uml-description">'+esc(view.summary+' '+view.explanation.map(p=>p.title+': '+p.text).join(' '))+'</desc><defs>'+defs+'</defs>'+shapes+'</svg>';
}
