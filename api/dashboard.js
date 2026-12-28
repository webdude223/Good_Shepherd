'use strict';
const $ = id => document.getElementById(id);
const el = (tag,text) => {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
};
const count = n => typeof n === 'number' ? n.toLocaleString() : '—';
let auth='', busy=false;
async function api(path,body){
  const headers={'X-DS':'dashboard'};
  if(auth) headers.Authorization=auth;
  if(body) headers['Content-Type']='application/json';
  const response=await fetch('/guard/'+path,{headers,method:body?'POST':'GET',
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(path==='ask'?85000:20000)});
  if(response.status===401){auth=''; $('login').hidden=false;}
  if(!response.ok){
    const msg=await response.json().catch(()=>({}));
    throw Error(typeof msg.detail==='string'?msg.detail:'Unable to verify AdGuard. Refresh and try again.');
  }
  return response.json();
}
function row(parent,title,subtitle,button,fn){
  const line=el('div',''), label=el('div',title), action=el('button',button);
  line.className='item';
  label.append(el('small',subtitle));
  action.onclick=fn;
  action.setAttribute('aria-label',title+' · '+button);
  if(button==='On') action.className='on';
  line.append(label,action);
  $(parent).append(line);
}
function plot(stats){
  const c=$('chart'), ctx=c.getContext('2d'), values=stats.dns_queries||[], blocked=stats.blocked_filtering||[];
  const w=c.width=1200, h=c.height=210, peak=Math.max(1,...values,...blocked);
  for(let y=10;y<h;y+=60){ctx.fillStyle='#2a3945';ctx.fillRect(0,y,w,1);}
  for(const [data,color] of [[values,'#69e5bf'],[blocked,'#ffbe81']]){
    ctx.fillStyle=color;
    const step=w/data.length;
    data.forEach((v,i)=>ctx.fillRect(i*step,190,Math.max(1,step*.78),-180*v/peak));
  }
  $('period').textContent=values.length ? values.length+' '+(stats.time_units||'intervals')+' · oldest to newest' : 'AdGuard reporting period';
  if(stats.num_dns_queries===0) $('period').textContent='Waiting for the first DNS request';
}
function render(d){
  $('panel').hidden=false; $('login').hidden=true;
  $('state').textContent=d.protection?'● Protection on':'Protection off or unavailable';
  $('state').className=d.protection?'on':'warn';
  $('updated').textContent='Updated '+new Date().toLocaleTimeString();
  $('metrics').replaceChildren();
  for(const [title,key] of [['DNS queries','num_dns_queries'],['Filtered by rules','num_blocked_filtering'],['Adult sites blocked','num_replaced_parental'],['Threats blocked','num_replaced_safebrowsing']]){
    const metric=el('div','');
    metric.append(el('small',title),el('strong',count(d.stats[key])));
    $('metrics').append(metric);
  }
  plot(d.stats);
  for(const id of ['controls','lists','entries']) $(id).replaceChildren();
  row('controls','Adult content','Accountability and time lock','Open',()=>location.assign('/server#adult'));
  for(const [kind,title,desc] of [['threats','Malware & phishing','AdGuard safe browsing']]){
    const on=d.controls[kind];
    if(typeof on!=='boolean'){ $('controls').append(el('p',title+' unavailable'));continue; }
    row('controls',title,desc,on?'On':'Off',()=>change(kind,'',!on,'Turn '+title+' '+(on?'off':'on')+'?'+(on?'':' This uses AdGuard’s external domain checks.')));
  }
  if(!d.lists.length) $('lists').append(el('p','No blocklists installed.'));
  for(const list of d.lists) row('lists',list.name,count(list.count)+' rules',list.enabled?'On':'Off',
    ()=>change('list',list.id,!list.enabled,(list.enabled?'Disable ':'Enable ')+list.name+'?'));
  for(const item of d.entries) row('entries',item.domain,item.action==='allow'?'Allowed':'Blocked','Remove',
    ()=>change(item.action,item.domain,false,'Remove the '+item.action+' rule for '+item.domain+'?'));
}
function hideLog(){
  $('activity').replaceChildren(); $('activity').hidden=true; $('reveal').textContent='Show last 25';
}
async function refresh(change){
  if(!$('vpn').hidden) return checkTunnel();
  if(!$('monitor').hidden) return loadMonitor();
  if(!$('boundaries').hidden) return loadBoundaries();
  if(!$('inventory').hidden) return loadDevices();
  if(busy) return;
  busy=true; $('refresh').disabled=true; $('panel').inert=true;
  $('notice').textContent=change?'Applying and verifying…':'Checking AdGuard…';
  try{
    if(change) await api('change',change);
    const d=await api('status');
    render(d);
    if(!$('activity').hidden){
      const rows=await api('activity');
      $('activity').replaceChildren();
      if(!rows.length) $('activity').append(el('p','No logged requests yet.'));
      for(const r of rows){
        const line=el('div',''); line.className='item';
        line.append(el('div',r.domain||'—'),el('small',(r.reason||'Unknown')+' · '+new Date(r.time).toLocaleTimeString()));
        $('activity').append(line);
      }
    }
    $('notice').textContent=(change?'Change verified. ':'')+(d.filtering?'Local resolver · refreshes every 30 seconds':'Rule filtering is disabled in AdGuard.');
    if(change) $('rule').reset();
  }catch(e){
    hideLog(); $('panel').hidden=true; $('notice').textContent=e.message;
  }finally{busy=false; $('refresh').disabled=false; $('panel').inert=false;}
}
function change(kind,target,enabled,message){
  if(confirm(message+'\n\nThis affects all clients using this AdGuard instance.')) refresh({kind,target,enabled});
}
$('refresh').onclick=()=>refresh();
$('reveal').onclick=()=>{
  if(!$('activity').hidden) return hideLog();
  $('activity').hidden=false; $('reveal').textContent='Hide requests'; refresh();
};
$('rule').onsubmit=e=>{
  e.preventDefault();
  const f=new FormData(e.target),host=f.get('host').trim().toLowerCase(),kind=f.get('mode');
  change(kind,host,true,(kind==='allow'?'Allow ':'Block ')+host+' and its subdomains?');
};
$('signin').onsubmit=e=>{
  e.preventDefault();if(busy)return;
  const f=new FormData(e.target);
  auth='Basic '+btoa(String.fromCharCode(...new TextEncoder().encode(f.get('user')+':'+f.get('pass'))));
  e.target.reset(); refresh();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideLog();});
setInterval(()=>{if(!document.hidden&&!$('panel').hidden) refresh();},30000);
window.addEventListener('DOMContentLoaded',()=>{
  const tab = {'#boundaries':'bTab','#devices':'devicesTab','#monitor':'monitorTab'}[location.hash];
  if(tab) $(tab).click();
  else refresh();
});

function leaveVPN(){
  $('vpn').hidden=true;
  $('vpnTab').setAttribute('aria-pressed','false');
}
function showTunnel(d){
  const connected=d.state==='connected';
  $('tunnelState').textContent=connected?'Tunnel verified':'Tunnel unverified';
  $('tunnelState').className=connected?'on':'warn';
  $('tunnelPath').textContent=connected?'✓ Encrypted round trip':'Waiting for reply';
  $('tunnelDetail').textContent=({
    'connected':'The test client received its matching message back through WireGuard.',
    'no reply':'No matching response on the latest attempt. The client will retry.',
    'stale':'The probe stopped updating. Check both VPN containers in Docker.',
    'unavailable':'Waiting for a status report from the test client.'
  })[d.state];
  $('latency').textContent=connected?d.ms+' ms':'—';
  $('replies').textContent=d.attempts?d.successes+' / '+d.attempts:'—';
}
async function checkTunnel(){
  if(busy)return;
  busy=true;$('refresh').disabled=true;
  try{
    const d=await api('vpn');
    $('login').hidden=true;showTunnel(d);
    $('notice').textContent='Local test · Checked '+new Date().toLocaleTimeString();
  }catch(error){showTunnel({state:'unavailable'});$('notice').textContent=error.message;}
  finally{busy=false;$('refresh').disabled=false;}
}
$('vpnTab').onclick=()=>{
  if(busy)return;
  hideLog();leaveMonitor();
  for(const id of ['panel','inventory','boundaries'])$(id).hidden=true;
  for(const id of ['devicesTab','dnsTab','bTab'])pressed(id,false);
  pressed('vpnTab',true);$('vpn').hidden=false;$('heading').textContent='VPN lab';checkTunnel();
};
setInterval(()=>{if(!document.hidden&&!$('vpn').hidden&&$('login').hidden)checkTunnel();},5000);

if (window.self !== window.top) {
  $('backHome').hidden = true;
  document.querySelector('header a').hidden = true;
}
