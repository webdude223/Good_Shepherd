'use strict';
const profileNames={Trusted:'Household',Guest:'Guests',IoT:'Smart home',Restricted:'Restricted',Archived:'Archived'};
let deviceData,recentSample,directoryFilter={query:'',group:'',activity:'',page:0},directoryScroll=0;
function deviceSnapshot(data){
  deviceData=data;
  if(pendingDeviceView&&page==='shepherd'){
    const destination=pendingDeviceView;pendingDeviceView='';
    queueMicrotask(()=>destination==='monitor'?networkActivity():openDirectory());
  }
  recentSample=null;
  const host=byId('deviceRecent');
  host.replaceChildren();
  byId('openDirectory').disabled=demoDevices;
  const populated=!demoDevices&&data.devices.length>0;
  const grid=q('#shepherd .deviceGrid'),intro=grid.firstElementChild;
  grid.classList.toggle('populated',populated);
  intro.querySelector('img').src='/sanctuary/Art/'+(populated?(household?.active?'room-on':'room-off'):'room')+'.png';
  if(populated){
    grid.insertBefore(host,grid.children[1]);
    intro.querySelector('.line').prepend(byId('openDirectory'));
    const n=data.devices.length;
    set('deviceHeading',n+' saved device'+(n===1?'':'s'));
    set('deviceText','Review recent activity or change a device’s name and group.');
  }else{
    grid.after(host);
    q('#trafficCard .line').append(byId('openDirectory'));
  }
  if(demoDevices)return;
  const panel=element('section','');
  panel.append(vLine(element('h2','Recent activity'),vBtn('Requests over time',()=>networkActivity())));
  host.append(panel);
  if(!household?.active){
    panel.append(element('p',household?'Monitoring is paused. Saved devices are still available.':'Monitoring status unavailable.'),vBtn(household?'Resume monitoring':'Try again',()=>household?byId('devicePower').click():loadHousehold()));
    return;
  }
  const output=element('div','Checking recent address requests…');panel.append(output);
  readRecent(output,()=>{drawRecent(output,15,false);});
}
async function readRecent(output,draw){
  const snapshot=deviceData;
  try{
    const sample=await vGuard('recent');
    if(!output.isConnected||deviceData!==snapshot)return;
    if(!Array.isArray(sample.clients))throw Error('Recent readings unavailable.');
    recentSample=sample;draw();
  }catch(e){
    if(output.isConnected)output.replaceChildren(element('p','Recent activity unavailable. '+e.message),vBtn('Retry',()=>readRecent(output,draw)));
  }
}
function vTable(host,columns,items){
  const wrap=element('div','','vTable'),table=element('table',''),head=table.createTHead().insertRow();
  for(const name of columns){const th=element('th',name);th.scope='col';head.append(th);}
  const body=table.createTBody();
  for(const cells of items){
    const tr=body.insertRow();
    for(const value of cells)tr.insertCell().append(value??'—');
  }
  wrap.append(table);host.append(wrap);
}
function deviceInfo(d){return deviceData.history.find(h=>h.device===d.id);}
function deviceLabel(d){
  const btn=vBtn(d.name,()=>{directoryScroll=scrollY;deviceProfile(d,true);});
  btn.prepend(medal(groupIcon(({Trusted:'Primary',IoT:'Internet of Things'})[d.profile]||d.profile)||'devices'));
  return btn;
}
function openDirectory(reset=true){
  if(demoDevices){demoDevices=false;return loadDevices().then(()=>openDirectory());}
  if(!deviceData)return loadDevices().then(()=>openDirectory());
  if(reset){directoryFilter={query:'',group:'',activity:'',page:0};directoryScroll=0;}
  const host=v2Panel('My devices','shepherd'),card=element('section',''),f=directoryFilter;
  const query=vInput(f.query,'search');query.placeholder='Search by name, group or IP';
  const group=vSelect({'':'All groups',...profileNames},f.group),state=vSelect({'':'Any activity',recent:'Recent · last 24 hours',quiet:'Quiet · over 24 hours',none:'No requests recorded'},f.activity);
  const filters=vLine(),out=element('div','');
  vField(filters,'Search devices',query);vField(filters,'Group',group);vField(filters,'Last recorded request',state);
  card.append(vLine(element('h2','Device directory'),element('span',deviceData.devices.length+' profiles','chip'),vBtn('Add a device',()=>byId('addDevice').click(),'primary','plus')),filters,out);
  host.append(card);
  function render(){
    const rows=deviceData.devices.filter(d=>{
      const h=deviceInfo(d),recent=h&&Date.now()-Date.parse(h.last_seen)<86400000;
      return (!f.group||(f.group==='Archived'?h?.archived:d.profile===f.group))&&
        (!f.activity||(f.activity==='recent'?recent:f.activity==='none'?!h:h&&!recent))&&
        [d.name,d.address,d.profile,profileNames[d.profile]].join(' ').toLowerCase().includes(f.query.trim().toLowerCase());
    });
    f.page=Math.min(f.page,Math.max(0,Math.ceil(rows.length/8)-1));
    out.replaceChildren();
    if(!rows.length){out.append(element('p','No matching devices.'),vBtn('Clear filters',()=>openDirectory()));return;}
    vTable(out,['Device','Group','IP address','Last request'],rows.slice(f.page*8,f.page*8+8).map(d=>{
      const h=deviceInfo(d);
      return [deviceLabel(d),(profileNames[d.profile]||d.profile)+(h?.archived?' · Archived':''),d.address,h?timestamp(h.last_seen):'No sample'];
    }));
    const prev=vBtn('Previous',()=>{f.page--;render();}),next=vBtn('Next',()=>{f.page++;render();});
    prev.disabled=!f.page;next.disabled=(f.page+1)*8>=rows.length;
    out.append(vLine(prev,element('span',(f.page*8+1)+'–'+Math.min(rows.length,(f.page+1)*8)+' of '+rows.length),next));
  }
  filters.oninput=()=>{Object.assign(f,{query:query.value,group:group.value,activity:state.value,page:0});render();};
  render();scrollTo(0,directoryScroll);
}
byId('openDirectory').onclick=()=>openDirectory();
function deviceProfile(d,fromDirectory=false){
  const host=v2Panel('My devices','shepherd'),h=deviceInfo(d);
  const back=byId('v2Back');
  if(fromDirectory){back.replaceChildren(glyph('back'),'Device directory');back.onclick=()=>openDirectory(false);}
  const hero=element('section','','vHero'),lead=element('div','','vActions');
  lead.append(element('h2',d.name),element('p',(profileNames[d.profile]||d.profile)+' · '+d.address),
    vBtn('Edit device',()=>editProfileDevice(d,false),'','edit'),vBtn('Review permissions',()=>editProfileDevice(d,true),'primary','shield'));
  hero.append(lead,picture('room-on'));
  const historyCard=element('section',''),actions=element('section','','sage'),grid=element('div','','grid two');
  historyCard.append(element('h2','Address requests'),element('p',h?'Last seen '+timestamp(h.last_seen):'No recent sample. A saved profile doesn’t tell us whether this device is online.'));
  const rows=element('div','Loading history…');historyCard.append(rows);
  actions.append(element('h2','Access controls'),element('p','Pausing, blocking and restoring access require a connected router. Group labels don’t change access.'),vBtn('Remove profile',()=>removeProfile(d),'vDanger','trash'));
  grid.append(historyCard,actions);host.append(hero,grid);
  async function historyRows(){
    try{
      const records=await api('shepherd/'+d.id);
      rows.replaceChildren();
      if(!records.length){rows.append(element('p','No recorded requests.'));return;}
      vTable(rows,['15-minute sample','Requests','Blocked'],records.map(r=>[timestamp(r.happened),r.details.queries,r.details.blocked]));
      rows.append(element('small','Samples can overlap. Counts are not cumulative.'));
    }catch{rows.replaceChildren(element('p','History unavailable.'),vBtn('Retry',historyRows));}
  }
  historyRows();
}
async function removeProfile(d){
  if(!await promptChoice('Remove '+d.name+'?', 'Remove this saved profile only. Its hardware stays connected and network rules stay in place.',false,'Remove profile'))return;
  await vGuard('devices/remove',{id:d.id,revision:d.revision});
  await loadDevices();openDirectory(false);
}
function editProfileDevice(d,permissions){
  const host=v2Dialog(permissions?d.name+' permissions':'Edit device',permissions?'Proposal only. This does not change network access.':'Changing the address keeps this profile’s history. A group label does not change router permissions.');
  const name=vInput(d.name),address=vInput(d.address),group=vSelect({Trusted:'Household',Guest:'Guests',IoT:'Smart home',Restricted:'Restricted'},d.profile);
  const internet=vInput('','checkbox'),lan=vInput('','checkbox');
  internet.checked=d.internet;lan.checked=d.lan;
  if(permissions){
    const art=element('div','','vNotice');
    art.append(vLine(medal('tv'),element('b',d.name),glyph('arrow'),medal('globe'),element('b','Internet'),medal('home'),element('b','Home devices')));
    host.append(art);
    for(const [title,box] of [['Internet access',internet],['Local network access',lan]]){
      const label=element('label',title,'vLine vNotice');label.append(box);host.append(label);
    }
    host.append(element('p','Restricting local access can interrupt casting, printing and shared devices.'));
  }else{
    name.maxLength=64;address.maxLength=64;
    vField(host,'Device name',name);vField(host,'IP address',address);vField(host,'Group',group);
  }
  vFooter(host,'Save '+(permissions?'proposal':'changes'),async()=>{
    if(!name.value.trim())throw Error('Enter a device name.');
    const other=deviceData.devices.find(x=>x.id!==d.id&&x.address===address.value.trim());
    if(other){
      host.querySelector('.vDuplicate')?.remove();
      host.append(vBtn('View '+other.name,()=>deviceProfile(other),'vDuplicate'));
      throw Error('That address belongs to '+other.name+'.');
    }
    await vGuard('devices',{id:d.id,revision:d.revision,name:name.value.trim(),address:address.value.trim(),profile:group.value,internet:internet.checked,lan:lan.checked});
    v2Close();await loadDevices();
    const saved=deviceData.devices.find(x=>x.id===d.id);
    if(saved)deviceProfile(saved,true);
  });
}
function drawRecent(host,n,groups){
  host.replaceChildren();
  const sample=recentSample;
  const sum=nums=>nums.slice(-n).reduce((a,b)=>a+b,0);
  const total=sum(sample.queries),blocked=sum(sample.blocked);
  host.append(element('p',total+' requests · '+blocked+' blocked · Last '+n+' minutes · '+timestamp(sample.sampled)));
  if(sample.capped||sample.skipped)host.append(element('p','Partial sample · latest '+sample.limit+' requests maximum · '+sample.skipped+' unreadable records.','warn'));
  const bars=element('div','','vBarChart'),readout=element('div','Select a minute for details.','tag');
  const values=sample.queries.slice(-n),peak=Math.max(...values,1);
  values.forEach((value,i)=>{
    const hit=sample.blocked.at(i-n),desc=(n-i-1)+'–'+(n-i)+' minutes ago · '+(value-hit)+' allowed · '+hit+' blocked';
    const show=()=>{readout.textContent=desc;};
    const button=vBtn(String(value),show);button.onfocus=button.onmouseenter=show;button.setAttribute('aria-label',desc);
    const bar=element('i',''),part=element('span','');
    bar.style.height=value/peak*80+'%';part.style.height=hit/(value||1)*100+'%';bar.append(part);button.append(bar);bars.append(button);
  });
  const legend=vLine(element('span','Allowed','vAllowed'),element('span','Blocked','vBlocked'));
  host.append(legend,bars,readout);
  const rows=new Map();
  for(const c of sample.clients){
    const d=deviceData.devices.find(x=>x.address===c.address),count=sum(c.minutes),hits=sum(c.denied);
    if(!count)continue;
    const label=groups?(profileNames[d?.profile]||'Unassigned'):c.address||'Unknown';
    const row=rows.get(label)||[!groups&&d?vBtn(d.name,()=>deviceProfile(d)):label,0,0];
    row[1]+=count;row[2]+=hits;rows.set(label,row);
    const limits=deviceData.limits;
    if(!groups&&((limits.volume!==false&&c.last_minute>=limits.burst)||(limits.repeated!==false&&hits>=limits.blocks))){
      const note=element('div','','vNotice'),name=d?.name||label;
      const trigger=limits.volume!==false&&c.last_minute>=limits.burst?c.last_minute+' requests in a minute · threshold '+limits.burst:hits+' blocked · threshold '+limits.blocks;
      note.append(element('b',name+' has been busy'),element('p',trigger+'. An update could explain the spike. Check recent activity.'),vBtn('Ask Good Shepherd',()=>ask('What could explain '+trigger+'?')),vBtn('Dismiss',()=>note.replaceChildren(vBtn('Undo dismissal',()=>drawRecent(host,n,groups)))));
      host.append(note);
    }
  }
  if(rows.size)vTable(host,[groups?'Group':'Device','Requests','Blocked'],[...rows.values()]);
  else host.append(element('p','No requests in this sample.'));
  host.append(element('small','Address lookups can include background updates. They don’t measure bandwidth, time watched or continuous presence.'));
}
async function networkActivity(){
  if(demoDevices||!deviceData||page!=='shepherd'){
    demoDevices=false;
    if(page!=='shepherd'){pendingDeviceView='monitor';showPage('shepherd');return;}
    await loadDevices();
  }
  const host=v2Panel('Network activity','shepherd'),card=element('section',''),bar=element('div','','vSegments'),output=element('div','Loading recent requests…');
  let n=15,groups=false;
  function update(){
    for(const b of bar.children)b.setAttribute('aria-pressed',String(b.textContent===(groups?'Groups':'Devices')||b.textContent===n+' min'));
    if(recentSample)drawRecent(output,n,groups);
  }
  for(const x of [15,5,'Devices','Groups'])bar.append(vBtn(typeof x==='number'?x+' min':x,()=>{if(typeof x==='number')n=x;else groups=x==='Groups';update();}));
  card.append(vLine(element('h2','Requests over time'),bar),output);host.append(card);
  if(!household?.active){output.textContent=household?'Monitoring is paused. Resume from My devices.':'Monitoring status unavailable.';return;}
  update();if(!recentSample)await readRecent(output,update);
}
each('.monitorLink',btn=>btn.onclick=networkActivity);
