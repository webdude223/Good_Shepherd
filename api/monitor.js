'use strict';
function alertsFor(clients){
  const alerts=[];
  for(const c of clients){
    const who=c.name||c.address||'Unidentified client';
    const add=(kind,title,description)=>alerts.push({id:kind+':'+c.address,title,description:who+' · '+description});
    if(c.threats)add('threat','Safe Browsing flagged a domain',c.threats+' blocked requests. Check the AdGuard log before acting.');
    if(c.last_minute>=60)add('burst','High DNS activity',c.last_minute+' requests in the last minute. Background apps can cause this.');
    if(c.blocked>=10)add('blocks','Repeated blocks',c.blocked+' blocked requests in the last 15 minutes.');
    if(c.address&&!c.name)add('unknown','Address outside inventory','Check whether this IP belongs to a known device or a shared gateway.');
  }
  return alerts;
}
if(typeof module!=='undefined') module.exports=alertsFor;
else {
let exampleMode=false,snapshot=null;
const dismissed=new Set();
const sum=values=>values.reduce((a,b)=>a+b,0);
function exampleData(){
  const now=Math.floor(Date.now()/1000);
  return {queries:[8,10,6,12,9,7,14,8,6,10,12,11,15,14,72],
    blocked:[0,2,0,1,0,0,2,0,0,1,2,1,3,2,5],
    clients:[['MacBook Air',1,100,4,0,62,1],['iPhone',2,70,14,1,8,12],
      [null,42,30,1,0,2,31],['Litter-Robot',3,14,0,0,0,192]].map(
        ([name,n,queries,blocked,threats,last_minute,age])=>({name,address:'192.0.2.'+n,queries,blocked,threats,last_minute,last_seen:now-age}))};
}
function chart(d){
  const canvas=$('trend'),ctx=canvas.getContext('2d');
  const width=canvas.width=1200,height=canvas.height=190,max=Math.max(1,...d.queries);
  ctx.fillStyle='#2a3945';
  for(let y=8;y<height;y+=60)ctx.fillRect(0,y,width,2);
  for(const [values,color] of [[d.queries,'#69e5bf'],[d.blocked,'#ffbe81']]){
    ctx.fillStyle=color;
    values.forEach((n,i)=>{if(n)ctx.fillRect(i*80+6,188,68,-Math.max(3,180*n/max));});
  }
}
function drawAlerts(){
  const alerts=alertsFor(snapshot.clients);
  for(const key of dismissed)if(!alerts.some(a=>a.id===key))dismissed.delete(key);
  $('restore').hidden=!dismissed.size;
  $('alerts').replaceChildren();
  for(const a of alerts){
    if(dismissed.has(a.id))continue;
    row('alerts',a.title,a.description,'Dismiss',()=>{dismissed.add(a.id);drawAlerts();});
  }
  if(!$('alerts').children.length)$('alerts').append(el('p',dismissed.size?'Current alerts dismissed.':
    snapshot.clients.length?'No alert thresholds reached.':'Waiting for logged DNS activity.'));
}
function renderMonitor(d){
  snapshot=d;
  const total=sum(d.queries),blocked=sum(d.blocked);
  $('fresh').textContent=(exampleMode?'SIMULATED · ':'Updated ')+new Date().toLocaleTimeString();
  $('coverage').textContent=exampleMode?'Sample activity only. All addresses and alerts below are simulated.':
    (d.capped?'Showing up to the latest 500 requests. Counts may be incomplete.':'Last 15 minutes · Up to 500 logged requests')+
    (d.skipped?' Some log timestamps could not be read.':'');
  $('numbers').replaceChildren();
  for(const [label,value] of [['DNS requests',total],['Blocked',blocked],['Clients',d.clients.length],['Outside inventory',d.clients.filter(c=>c.address&&!c.name).length]]){
    const box=el('div','');box.append(el('small',label),el('strong',count(value)));$('numbers').append(box);
  }
  chart(d);drawAlerts();
  $('sources').replaceChildren();
  if(!total)$('sources').append(el('p','No recent requests. Try Simulation to explore sample traffic.'));
  for(const c of d.clients){
    const line=el('div',''),name=el('div',c.name||(c.address?'Outside inventory':'Unknown source'));
    line.className='item';name.append(el('small',c.address||'No client address'));
    const detail=el('div',count(c.queries)+' requests · '+count(c.blocked)+' blocked');
    detail.append(el('small','Last seen '+new Date(c.last_seen*1000).toLocaleTimeString()));
    line.append(name,detail);$('sources').append(line);
  }
}
function clearMonitor(){
  snapshot=null;
  for(const id of ['numbers','alerts','sources','fresh','coverage'])$(id).replaceChildren();
  $('trend').width=1200;$('restore').hidden=true;
}
window.leaveMonitor=()=>{
  $('monitor').hidden=true;pressed('monitorTab',false);clearMonitor();dismissed.clear();
};
window.loadMonitor=async()=>{
  if(busy)return;
  busy=true;$('refresh').disabled=true;$('monitor').inert=true;
  try{
    const data=exampleMode?exampleData():await api('monitor');
    if(!exampleMode)$('login').hidden=true;
    renderMonitor(data);
    $('notice').textContent=exampleMode?'Simulation · No live data or network changes':'Live DNS · Refreshes every 30 seconds while visible';
  }catch(e){
    clearMonitor();$('notice').textContent='Monitor unavailable · '+e.message;
  }finally{busy=false;$('refresh').disabled=false;$('monitor').inert=false;}
};
function showMonitor(sample){
  if(busy)return;
  leaveVPN();hideLog();$('panel').hidden=true;$('inventory').hidden=true;$('boundaries').hidden=true;
  for(const id of ['dnsTab','devicesTab','bTab'])pressed(id,false);
  $('monitor').hidden=false;pressed('monitorTab',true);$('heading').textContent='Network monitor';
  if(exampleMode!==sample){dismissed.clear();clearMonitor();}
  exampleMode=sample;pressed('actual',!sample);pressed('example',sample);refresh();
}
$('monitorTab').onclick=()=>showMonitor(false);
$('example').onclick=()=>showMonitor(true);
$('actual').onclick=()=>showMonitor(false);
$('restore').onclick=()=>{dismissed.clear();drawAlerts();};
setInterval(()=>{if(!document.hidden&&!$('monitor').hidden&&!exampleMode&&$('login').hidden)loadMonitor();},30000);
}
