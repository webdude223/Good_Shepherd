'use strict';

// Keep the owner session in the parent. AdGuard handles its own login.
const drawer = byId('drawer');
const toolView = byId('external');
const frame = byId('toolFrame');
let previousFocus;
function activeContext() {
  if (!byId('profilePanel').hidden) return 'account';
  if (!toolView.hidden) return toolView.dataset.context;
  if (page==='assistant') {
    const tab=document.querySelector('[data-sub][aria-pressed=true]')?.dataset.sub;
    if (tab && tab!=='chat') return tab;
  }
  return ({inbox:inboxTab,setup:"adult",server:"apps",addresses:"adguard",places:"vpn",lab:"vpn",review:"boundaries"})[page]||page;
}
function updateContext() {
  const key=activeContext();
  const title=document.querySelector('[data-page="'+key+'"],[data-sub="'+key+'"]')?.textContent ||
    {activity:'Activity',advanced:'Advanced tools',adguardApp:'AdGuard Home'}[key];
  set('contextLabel','Viewing '+(!byId('profilePanel').hidden?'Account settings':title)+' · Only the panel name goes with your question.');
}
function toggleDrawer(open) {
  drawer.hidden=!open;
  document.dispatchEvent(new Event('drawer-change'));
  document.body.classList.toggle('withChat',open);
  byId(open?'chatSlot':'chat').append(byId('conversation'));
  if (page==='assistant' && activeContext()==='assistant') byId('chat').hidden=false;
  byId('talk').setAttribute('aria-expanded',String(open));
  updateContext();
  if (open) byId('closeChat').focus({preventScroll:true});
}
for (const button of document.querySelectorAll('[data-go="assistant"],#toolChat')) {
  button.onclick=()=>toggleDrawer(drawer.hidden);
}
byId('closeChat').onclick=()=>toggleDrawer(false);
byId('explainPage').onclick=()=>ask('Explain this page');
byId('openAdmin').onclick=()=>{
  if (!toolView.hidden) closeTool();
  if (matchMedia('(max-width: 859px)').matches) toggleDrawer(false);
  showPage('assistant');
};
function closeTool() {
  toolView.hidden=true;
  frame.removeAttribute('src');
  document.body.classList.remove('usingTool');
  byId('workspace').inert=false;
  document.querySelector('header').inert=false;
  previousFocus?.focus({preventScroll:true});
  updateContext();
  loadStats(page!=='adguard').then(()=>{ if(household) verifyBlocks(); });
  if (page==='adult') checkFilter();
}
byId('backHome').onclick=closeTool;
for (const link of document.querySelectorAll('#workspace a')) {
  if (!(link.classList.contains('appLink') || link.pathname==='/')) continue;
  link.onclick=event=>{
    event.preventDefault();
    previousFocus=link;
    const isApp=link.classList.contains('appLink');
    toolView.dataset.context=isApp?'adguardApp':'advanced';
    frame.title=isApp?'AdGuard Home':'Advanced tools';
    set('externalTitle',frame.title);
    frame.src=link.href;
    toolView.hidden=false;
    document.body.classList.add('usingTool');
    byId('workspace').inert=true;
    document.querySelector('header').inert=true;
    byId('backHome').focus();
    updateContext();
  };
}
document.addEventListener('keydown',event=>{
  if (event.key!=='Escape'||document.querySelector('dialog[open]')) return;
  if (!drawer.hidden) toggleDrawer(false);
  else if (!toolView.hidden) closeTool();
});

function groupSites(name) {
  const source=groupDraft||household;
  return source.selected?.[name] ?? source.catalog[name];
}
function chooseSites(name,sites,enable=false) {
  const chosen=new Set(groupSites(name));
  const source=groupDraft||household;
  const custom=[...(source.custom||[])];
  sites=sites.slice();

  const grid=element('div','','siteGrid');
  const save=element('button','Save choices','primary');
  const message=element('p','');
  const render=()=>{
    grid.replaceChildren();
    for (const included of [false,true]) {
      const column=element('div','');
      column.append(element('b',included?'Included in block':'No group restriction'));
      for (const domain of sites.filter(site=>chosen.has(site)===included)) {
        const [label,type]=servicesByDomain[domain] || [domain,'web'];
        const tile=element('button','','siteChoice');
        tile.title=included?'Remove from this block':'Include in this block';
        tile.setAttribute('aria-label',label+' · '+tile.title);
        const mark=siteBrand(domain,type);
        const copy=element('span',label);
        copy.append(element('small',domain));
        if(included)tile.append(element('b','←'),mark,copy);
        else tile.append(mark,copy,element('b','→'));
        tile.onclick=()=>{
          if (included) chosen.delete(domain); else chosen.add(domain);
          render();
          message.prepend('Unsaved choices. ');
          [...grid.querySelectorAll('button')].find(b=>b.getAttribute('aria-label').startsWith(label+' ·'))?.focus();
        };
        column.append(tile);
      }
      if (column.children.length===1) column.append(element('p','No sites here'));
      grid.append(column);
    }
    message.textContent=chosen.size+' of '+sites.length+' included. '+(!chosen.size?'Saving will turn this group off.':'Use Save settings on Website groups to apply your choices.');
  };
  render();
  openStory(name,grid,['Select a site to move it between columns. Other rules may still block it.']);
  if (name==='Social media') {
    const form=element('form','','line');
    const field=element('input','');
    field.placeholder='Another site, e.g. example.org';
    field.setAttribute('aria-label','Another social website');
    field.required=true;
    form.append(field,element('button','Add site'));
    form.onsubmit=e=>{
      e.preventDefault();
      const domain=cleanDomain(field.value);
      if (!domain || sites.includes(domain)) {message.textContent='Enter a new website address.';return;}
      sites.push(domain);custom.push(domain);chosen.add(domain);field.value='';
      render();message.prepend('Unsaved choices. ');
    };
    byId('scene').append(form);
  }
  byId('scene').append(message);
  const buttons=element('div','','actions');
  const close=element('button','Close');
  close.onclick=()=>byId('story').close();
  buttons.append(close,save);
  byId('scene').append(buttons);
  save.onclick=()=>{
    if(source!==(groupDraft||household)){message.textContent='Settings changed. Close and reopen this list.';return;}
    const override=enable?'normal':source.override;
    const groups=source.groups.filter(group=>group!==name || chosen.size);
    if(enable&&chosen.size&&!groups.includes(name))groups.push(name);
    editGroups({override,groups,custom,catalog:{...source.catalog,[name]:sites},selected:{...source.selected,[name]:[...chosen]}});
    byId('story').close();focusGroup(name);
  };
}

let sampleHistory=false;
function plotInternet(data,days) {
  const count=days===1?24:(days||460);
  const readings=sampleHistory?Array.from({length:count},(_,i)=>({
    measured:new Date(Date.now()-(count-i-1)*(days===1?3600000:86400000)).toISOString(),
    down:Math.round(166+12*Math.sin(i*1.3)+6*Math.cos(i*2.9)-(i%19===3?112:0)),
    up:Math.round(22+5*Math.sin(i*2))
  })):data.readings;
  set('sampleCaption',sampleHistory?'Simulation · Fictional speeds. Dropouts below remain your real records.':'');
  set('sampleSpeeds',sampleHistory?'Return to real history':'Show sample history');
  speedChart(readings,days);
}
byId('sampleSpeeds').onclick=()=>{sampleHistory=!sampleHistory;loadHistory().catch(handleError);};

let needle=-135;
function gauge(kind,result,live=false) {
  const name=kind==='internet'?'Internet':'Local VPN';
  set('meterTitle',name+' speed test');
  const color=kind==='internet'?'#62f3d4':'#c5b6ff';
  const marks=[0,5,10,25,50,100,250,500,1000];
  const angle=i=>-135+270*i/8;
  const value=result?.down;
  if (!result) needle=-135;
  const idx=marks.findIndex(n=>n>=value);
  const step=!value?0:idx<0?8:idx-1+(value-marks[idx-1])/(marks[idx]-marks[idx-1]);
  const ring='M58.58 341.42A200 200 0 1 1 341.42 341.42';
  const ticks=marks.map((n,i)=>{
    const a=angle(i)*Math.PI/180;
    return `<text x="${220+139*Math.sin(a)}" y="${222-139*Math.cos(a)}" text-anchor="middle" fill="#c1d1da" font-size="14">${n}</text>`;
  }).join('');
  const svg=vector('0 0 440 390',name+' download in Mbps',
    `<defs><linearGradient id="aqua" x2="1" y2=".3"><stop stop-color="#00baff"/><stop offset="1" stop-color="${color}"/></linearGradient></defs>
    <g transform="translate(20 16) translate(200 200) scale(.88) translate(-200 -200)">
    <path d="${ring}" stroke="#273346" stroke-width="24" stroke-linecap="round"/>
    <path d="${ring}" stroke="url(#aqua)" stroke-width="24" stroke-linecap="round" pathLength="100" stroke-dasharray="${value?step*12.5:0} 100" /></g>${ticks}
    <g transform="translate(220 216)"><g transform="rotate(${angle(step)})">
    <path d="M-5 0L0 -119 5 0Z" fill="#eef6fa"/><circle r="9" fill="${color}"/>
    ${value?'<animateTransform attributeName="transform" type="rotate" from="'+needle+'" to="'+angle(step)+'" dur=".34s"/>':''}</g></g>
    <text x="220" y="297" text-anchor="middle" fill="white" font-size="38">${value?value.toFixed(1):'—'}</text>
    <text x="220" y="325" text-anchor="middle" fill="${color}" font-size="16">Download · Mbps</text>`);
  needle=angle(step);
  byId('dial').replaceChildren(svg);
  set('meterStatus',live?(kind==='internet'?'Live Mac traffic · ':'Live tunnel sample · ')+'Upload '+result.up.toFixed(1)+' Mbps':result?(value?'Upload · '+result.up.toFixed(1)+' Mbps':'Test failed. Try again.'):'Starting test… Waiting for the first reading.');
  if (!result) {
    set('meterResults','');
    byId('meter').showModal();
  }
}
function meterResults(status) {
  set('meterResults','');
  for (const kind of ['internet','tunnel']) {
    const r=status.speeds[kind];
    row('meterResults',kind==='internet'?'Internet from your provider':'Local VPN · this Mac',
      r?.down?r.down.toFixed(1)+' down / '+r.up.toFixed(1)+' up · Mbps · '+timestamp(r.measured):'No completed reading');
  }
}

function caption(x,y,text,color='#e8f5fa',size=17) {
  return `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="550" fill="${color}">${text}</text>`;
}
function panel(x,y,w,h,fill='#13313a') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${fill}"/>`;
}
function observer(x,y) {
  return `<g transform="translate(${x} ${y})"><path d="M-25 0Q0-28 25 0Q0 28-25 0Z" fill="#ffc487"/>
    <circle r="9" fill="#102733"><animate attributeName="cx" values="-6;6;-6" dur="4s" repeatCount="indefinite"/></circle>
    <circle cy="-3" r="2.5" fill="white"/></g>`;
}
function vpnComparison() {
  let body='';
  for (const secure of [false,true]) {
    const x=secure?365:5;
    body+=`<g transform="translate(${x} 0)">`+panel(0,0,350,425,'#0f212e')+
      caption(175,34,secure?'Router VPN on':'Without a VPN',secure?'#77e5c1':'#ffc487',21)+
      wire('M66 70V370')+icon('pc',66,75,38)+caption(192,81,'Your computer')+
      icon('router',66,145,40)+caption(177,152,'Home router')+
      icon('web',66,370,42)+caption(184,376,'Website')+
      observer(248,202)+caption(248,238,'Your provider sees', '#acc4d1',15)+
      caption(248,261,secure?'VPN server IP':'Website IP',secure?'#77e5c1':'#ffc487')+
      wire('M220 202H100','#bf996d')+traveler('M66 88V360',0,-.6,5)+traveler('M66 360V88',0,-3,5);
    if (secure) {
      body+=panel(38,158,56,144,'#1e726a')+
        '<path d="M38 174H94M38 288H94" stroke="#76f0ce" stroke-width="4"/>'+
        icon('lock',66,230,32,'white')+icon('server',66,300,38)+caption(175,308,'VPN server');
    }
    body+='</g>';
  }
  return vector('0 0 720 426','From the provider’s view a router VPN hides the destination inside the tunnel. The face reappears at the VPN server.',body);
}

function sampleScene(key) {
  if (key==='limits') return boundaryArt();
  if (key==='ai') return vector('0 0 600 180','Sample conversation',panel(221,13,363,55,'#235c52')+
    caption(403,47,'What does this page do?')+panel(15,86,450,78)+caption(240,118,'You’re looking at Internet Boundaries.')+caption(240,144,'Choose a site group to take a break.'));
  if (key==='devices') return networkArt();
  return vector('0 0 600 210','Unlock requirements',panel(15,10,570,190)+
    caption(300,43,'Example unlock window')+panel(59,67,482,28,'#593140')+panel(260,67,180,28,'#20806b')+
    caption(260,122,'10 AM')+caption(440,122,'7 PM')+icon('lock',108,81,21,'#ffc487')+
    caption(300,159,'Confirm twice to turn off • Notify saved partners')+caption(300,186,'Location check planned for mobile','#ffc487',15));
}
