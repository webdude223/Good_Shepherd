'use strict';
const v2Modal=byId('v2Dialog');
function v2Close(){v2Modal.close();}
v2Modal.querySelector('.closeX').onclick=v2Close;
v2Modal.addEventListener('click',e=>{
  const r=v2Modal.getBoundingClientRect();
  if(e.target===v2Modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))v2Close();
});
function v2Dialog(title,description=''){
  v2Modal.className='';
  set('v2Title',title);set('v2Intro',description);set('v2Content','');
  if(!v2Modal.open)v2Modal.showModal();
  v2Modal.scrollTop=0;
  v2Modal.querySelector('.closeX').focus({preventScroll:true});
  return byId('v2Content');
}
function v2Panel(title,parent,view='details'){
  v2Close();
  if(page!==parent)showPage(parent);
  byId(parent).hidden=true;
  byId('v2Panel').hidden=false;
  const back=byId('v2Back');
  back.replaceChildren(glyph('back'),routes[parent][0]);
  back.onclick=()=>{
    if(history.state?.parent===parent&&location.hash==='#'+parent+'-details')history.back();
    else showPage(parent);
  };
  set('v2Body','');
  byId('topAction').hidden=true;
  set('pageTitle',title);
  if(location.hash==='#'+parent)history.pushState({parent,view},'','#'+parent+'-details');
  scrollTo(0,0);back.focus({preventScroll:true});
  return byId('v2Body');
}
window.addEventListener('popstate',()=>{
  if(!byId('v2Panel').hidden&&location.hash==='#'+page)showPage(page);
  else if(byId('login').hidden&&location.hash==='#'+page+'-details'){
    const open=history.state?.view==='rules'?openRules:{boundaries:openPlanner,shepherd:openDirectory}[page];
    if(open)open();
  }
});
function vBtn(label,fn,cls='',icon){
  const b=element('button',label,cls);b.type='button';
  if(icon)b.prepend(glyph(icon));
  b.onclick=async()=>{
    try{
      const result=fn(b);
      if(result?.then){b.disabled=true;await result;}
    }catch(e){
      const parent=b.closest('dialog,section')||byId('v2Body');
      let error=parent.querySelector('.vError');
      if(!error){error=element('p','','vError');error.setAttribute('role','alert');parent.append(error);}
      error.textContent=e.message;error.scrollIntoView({block:'nearest'});
    }finally{b.disabled=false;}
  };return b;
}
function vLine(...items){const bar=element('div','','vLine');bar.append(...items);return bar;}
function vField(parent,title,input){
  const wrap=element('label',title,'vField');wrap.append(input);parent.append(wrap);return input;
}
function vSelect(items,value){
  const select=element('select');
  for(const [key,name] of Object.entries(items))select.add(new Option(name,key));
  select.value=value;return select;
}
function vInput(value='',type='text'){const i=element('input','');i.type=type;i.value=value;return i;}
function vFooter(host,label,save,back=v2Close,cancel='Cancel'){
  const footer=vLine(vBtn(cancel,back),vBtn(label,save,'primary'));footer.classList.add('vFooter');host.append(footer);
}
async function vGuard(path,body){
  const originPage=page;
  const response=await fetch('/guard/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-DS':'dashboard',...(agh?{Authorization:agh}:{})},body:body?JSON.stringify(body):undefined});
  if(response.status===401){
    if(originPage===page)byId('connect').hidden=false;
    throw Error('Connect to AdGuard above, then try again.');
  }
  const result=await response.json();
  if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'Check your entries and try again.');
  return result;
}
async function vpnDetails(){
  const host=v2Dialog('Connection details','Good Shepherd VPN is off. This Mac uses its regular internet connection.');
  v2Modal.classList.add('sideSheet');
  const route=new Image();route.src='/sanctuary/Art/regular-route.svg';route.alt='Your home connects directly to the internet.';route.className='vArt';
  const info=element('details','');info.append(element('summary','Show test details'));
  const status=element('p','Checking local test…');
  host.append(route,vBtn('Go to speed test',()=>{v2Close();showPage('speed');},'route','speed'),element('hr',''),element('h3','Local test'),status,element('p','Only the test client and gateway on the home server exchange messages. This does not protect household browsing.'),info);
  vFooter(host,'Done',v2Close,()=>{v2Close();showPage('lab');},'Local controls');
  try{
    const {probe,worker}=await api('lab');
    status.textContent=worker==='stopped'?'Stopped':probe.state==='connected'?'Local exchange working':'No recent reply';
    for(const [key,value] of [['Round trip',probe.ms==null?'Unavailable':probe.ms+' ms'],['Successful checks',probe.successes==null?'Unavailable':probe.successes+' of '+probe.attempts],['Endpoints','Local client → Local gateway']])info.append(vLine(element('b',key),element('span',value)));
    if(probe.state!=='connected')info.append(vBtn('Check again',vpnDetails));
  }catch{status.textContent='Local check unavailable.';status.after(vBtn('Retry',vpnDetails));}
}

const hiddenNoticeIDs=new Set(JSON.parse(localStorage.getItem('gs.dismissals')||'[]'));
const noticeId=a=>a.kind+':'+a.id+':'+a.happened;
function alertLevel(a){
  if(['Critical','Warning','Recommendation','Information'].includes(a.severity))return a.severity;
  if(a.acknowledged)return 'Information';
  if(a.kind==='service'||a.message.startsWith('Safe Browsing'))return 'Critical';
  return 'Warning';
}
function sortNotifications(history){
  if(!Array.isArray(history?.alerts))return history;
  const rank=['Critical','Warning','Recommendation','Information'];
  const alerts=Array.from(new Map(history.alerts.map(a=>[noticeId(a),a])).values())
    .filter(a=>!hiddenNoticeIDs.has(noticeId(a)))
    .sort((a,b)=>rank.indexOf(alertLevel(a))-rank.indexOf(alertLevel(b))||Date.parse(b.happened)-Date.parse(a.happened));
  byId('restoreNotices').hidden=!hiddenNoticeIDs.size;
  return {...history,alerts};
}
function dismissNotice(alert){
  hiddenNoticeIDs.add(noticeId(alert));
  localStorage.setItem('gs.dismissals',JSON.stringify([...hiddenNoticeIDs].slice(-100)));
  refresh();
}
const restoreNotices=vBtn('Undo dismissal',()=>{
  hiddenNoticeIDs.delete([...hiddenNoticeIDs].at(-1));
  localStorage.setItem('gs.dismissals',JSON.stringify([...hiddenNoticeIDs]));refresh();
});
restoreNotices.id='restoreNotices';restoreNotices.hidden=true;
byId('showApprovals').after(restoreNotices);
async function decideProposal(request,decision){
  const result=await api('review/'+request.id,{decision});
  v2Close();await refresh();set('notice',result.result.answer);
}
function reviewProposal(request){
  const host=v2Dialog('Review change','Requested by '+request.actor+' · Expires '+timestamp(request.expires));
  host.append(element('div',request.preview,'vNotice preview'),element('p','Only approve the change shown here. If the saved settings changed, refresh and request a new review.'));
  vFooter(host,'Approve & save',()=>decideProposal(request,'approve'),()=>decideProposal(request,'cancel'),'Decline');
}
function assistantEvidence(reply,response,text){
  const result=response.result;
  const source=element('small',(result.provider||'Good Shepherd')+' · '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}));
  reply.append(source);
  if(/speed|slow|freez/i.test(text)){
    const last=speedStatus?.speeds?.internet;
    if(last?.down)reply.append(element('p','Home server · '+last.down+' Mbps down · '+timestamp(last.measured)));
    reply.append(element('p','A speed test uses data and may briefly slow other devices.'),vBtn('Review speed test',()=>showPage('speed')));
  }else if(/device|tv|requests/i.test(text)){
    reply.append(vBtn('View devices',()=>showPage('shepherd')));
  }
}

let pendingDeviceView='';
function openLegacyTarget(){
  const target=new URLSearchParams(location.search).get('from');
  if(!['dns','rules','devices','boundaries','monitor','vpn'].includes(target))return false;
  history.replaceState(null,'',location.pathname+'#overview');
  tutorialMenu();
  if(target==='dns')showPage('adguard');
  else if(target==='rules')openRules();
  else if(target==='boundaries')openPlanner();
  else if(target==='vpn'){showPage('vpn');vpnDetails();}
  else{pendingDeviceView=target;showPage('shepherd');}
  return true;
}
