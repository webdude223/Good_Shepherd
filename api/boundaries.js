'use strict';
function evaluateBoundary(p,day,time,used){
  const today=p.days.includes(day);
  if(p.mode==='always'&&today)return [true,'All-day block on this day.'];
  if(p.mode==='scheduled'){
    const inside=p.start<p.end ? today&&time>=p.start&&time<p.end :
      (today&&time>=p.start)||(p.days.includes((day+6)%7)&&time<p.end);
    if(inside)return [true,'Inside the scheduled block.'];
  }
  if(today&&p.minutes>0){
    if(used>=p.minutes)return [true,'Daily limit reached. The budget resets at midnight.'];
    return [false,(p.minutes-used)+(p.minutes-used===1?' minute':' minutes')+' remaining today.'];
  }
  return [false,'No restriction from this rule at this time.'];
}
if(typeof module!=='undefined')module.exports=evaluateBoundary;
else if(document.getElementById('bProfile')) {
const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const base={mode:'scheduled',days:[0,1,2,3,4,5,6],start:1320,end:420,minutes:0,cooldown:0};
let data={rules:[],events:[]},current=null,offset=0,loaded=false;
const clock=m=>[Math.floor(m/60),m%60].map(x=>String(x).padStart(2,'0')).join(':');
function minutes(id){
  const v=$(id).value;
  return v?Number(v.slice(0,2))*60+Number(v.slice(3,5)):NaN;
}
const buttons=days.map((day,i)=>{
  const btn=el('button',day);
  btn.onclick=()=>{btn.setAttribute('aria-pressed',btn.getAttribute('aria-pressed')!=='true');preview();};
  $('week').append(btn);
  const option=el('option',day);option.value=i;$('testDay').append(option);
  return btn;
});
function setNow(){
  const t=new Date();$('testDay').value=t.getDay();$('testTime').value=clock(t.getHours()*60+t.getMinutes());preview();
}
function draft(){
  const mode=$('mode').value;
  const p={mode,days:buttons.flatMap((b,i)=>b.getAttribute('aria-pressed')==='true'?[i]:[]),
    start:mode==='scheduled'?minutes('fromTime'):0,end:mode==='scheduled'?minutes('toTime'):0,
    minutes:mode==='always'?0:$('limit').valueAsNumber,cooldown:Number($('delay').value)};
  if(!p.days.length)throw Error('Select at least one day.');
  if(!Number.isFinite(p.start+p.end)||mode==='scheduled'&&p.start===p.end)throw Error('Choose two different times.');
  if(!Number.isInteger(p.minutes)||p.minutes<(mode==='budget'?1:0)||p.minutes>1440)throw Error('Enter a valid daily limit up to 1,440 minutes.');
  return p;
}
function preview(){
  const scheduled=$('mode').value==='scheduled';
  $('times').hidden=!scheduled;$('limitBox').hidden=$('mode').value==='always';
  $('limit').min=$('mode').value==='budget'?1:0;
  $('overnight').textContent=scheduled?'Days mark the start of each block. Earlier end times fall the next morning. Set the daily limit to 0 for schedule only.':'';
  try{
    const p=draft(),time=minutes('testTime'),used=$('used').valueAsNumber;
    if(!Number.isFinite(time)||!Number.isInteger(used)||used<0||used>1440)throw Error('Enter a time and 0–1,440 minutes used.');
    const [blocked,why]=evaluateBoundary(p,Number($('testDay').value),time,used);
    $('decision').textContent=blocked?'Would block':'Would allow';
    $('decision').className=blocked?'warn':'on';$('reason').textContent=why;
  }catch(e){$('decision').textContent='Check settings';$('reason').textContent=e.message;}
}
function lockState(){
  const delay=current?.settings.cooldown||0,deadline=current?.unlock_at;
  const left=deadline?Math.ceil((Date.parse(deadline)-Date.now()-offset)/1000):0;
  const locked=delay>0&&(!deadline||left>0);
  $('commit').disabled=!loaded||locked;$('erase').hidden=!current||locked;
  $('unlock').hidden=!delay;$('unlock').textContent=deadline?'Cancel request':'Request change';
  $('lock').textContent=!delay?'Cooldown begins when you request a change.':!deadline?
    'Saved rule locked. Request a change to start the '+delay+' min wait.':
    left>0?'Changes available in '+Math.floor(left/60)+'m '+left%60+'s. The saved rule remains in place.':
    'Cooldown complete. Save, remove or cancel the request to relock.';
}
function selectRule(){
  current=data.rules.find(r=>r.profile===$('bProfile').value&&r.category===$('bCategory').value);
  const p=current?.settings||base;
  $('draft').textContent=current?'Editing saved rule':'New draft';
  $('mode').value=p.mode;$('fromTime').value=clock(p.mode==='scheduled'?p.start:base.start);
  $('toTime').value=clock(p.mode==='scheduled'?p.end:base.end);
  $('limit').value=p.minutes;$('delay').value=p.cooldown;
  buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',p.days.includes(i)));
  lockState();preview();
}
function drawRules(){
  $('policies').replaceChildren();$('historyRows').replaceChildren();
  if(!data.rules.length)$('policies').append(el('p','No boundaries saved yet.'));
  for(const r of data.rules){
    const p=r.settings;
    const desc=[p.days.length===7?'Every day':p.days.map(i=>days[i]).join(' '),
      p.mode==='always'?'All day':p.mode==='scheduled'?clock(p.start)+'–'+clock(p.end):'',
      p.minutes?p.minutes+' min/day':'',p.cooldown?p.cooldown+' min cooldown':''].filter(Boolean).join(' · ');
    row('policies',r.profile+' · '+r.category,desc,'Edit',()=>{
      $('bProfile').value=r.profile;$('bCategory').value=r.category;selectRule();$('bProfile').focus();
    });
  }
  for(const r of data.events){
    const line=el('div','');line.className='item';
    line.append(el('div',r.profile+' · '+r.category+' · '+({save:'Saved',request:'Change requested',cancel:'Request canceled',remove:'Removed'})[r.action]),el('small',new Date(r.happened).toLocaleString()));
    $('historyRows').append(line);
  }
  selectRule();
}
window.loadBoundaries=async function(action){
  if(busy)return;
  const body={profile:$('bProfile').value,category:$('bCategory').value,revision:current?.revision||null,action};
  if(action==='save'){
    try{body.settings=draft();}catch(e){$('notice').textContent=e.message;return;}
  }
  if(action&&!confirm(({save:'Save this preview rule',remove:'Remove this preview rule',request:'Start the cooldown',cancel:'Cancel the change request'})[action]+' for '+body.profile+' · '+body.category+'?'))return;
  busy=true;$('boundaries').inert=true;$('refresh').disabled=true;
  try{
    data=await api('boundaries',action?body:undefined);loaded=true;
    offset=Date.parse(data.now)-Date.now();$('login').hidden=true;drawRules();
    $('notice').textContent=action?'Updated on this server · Preview only':'Local simulation · No live filtering changes';
  }catch(e){
    $('notice').textContent=e.message;
    if(!$('login').hidden){loaded=false;data={rules:[],events:[]};drawRules();}
  }finally{busy=false;$('boundaries').inert=false;$('refresh').disabled=false;}
};
$('bTab').onclick=()=>{
  if(busy||!$('boundaries').hidden)return;
  leaveVPN();leaveMonitor();hideLog();$('panel').hidden=true;$('inventory').hidden=true;$('boundaries').hidden=false;
  pressed('devicesTab',false);pressed('dnsTab',false);pressed('bTab',true);
  $('heading').textContent='Digital boundaries';refresh();
};
$('bProfile').onchange=$('bCategory').onchange=selectRule;
$('boundaries').oninput=preview;
$('mode').onchange=()=>{if($('mode').value==='budget'&&!Number($('limit').value))$('limit').value=30;preview();};
$('now').onclick=setNow;
$('commit').onclick=()=>loadBoundaries('save');
$('erase').onclick=()=>loadBoundaries('remove');
$('unlock').onclick=()=>loadBoundaries(current?.unlock_at?'cancel':'request');
setInterval(()=>{if(!$('boundaries').hidden&&current?.unlock_at)lockState();},1000);
selectRule();setNow();
}
