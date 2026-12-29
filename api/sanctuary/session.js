'use strict';
// Only a locked, PIN-gated ticket may survive a reload, never the access token.
const localPreview=document.body.hasAttribute('data-local-preview');
const lockedSlot='gs.locked',idleSlot='gs.idle';
let lockedTab=JSON.parse(sessionStorage.getItem(lockedSlot)||'null');
let accessTicket='',quickUnlock=false,closing=false;
let lastInput=0,lastPing=0,expiresAt=0,idleAlarm,trailingPing;
const timeoutSelect=byId('idleMinutes');
timeoutSelect.value=localStorage.getItem(idleSlot)||'15';
if(!timeoutSelect.value)timeoutSelect.value='15';
let idleMinutes=Number(timeoutSelect.value);

async function sessionRequest(path,body,access=''){
  const response=await fetch('/owner/'+path,{
    method:'POST',headers:{'X-DS':'dashboard','Content-Type':'application/json',
      ...(access?{Authorization:'Bearer '+access}:{})},
    body:JSON.stringify(body),signal:AbortSignal.timeout(6000),keepalive:true
  });
  const result=await response.json();
  if(!response.ok){
    const error=Error(typeof result.detail==='string'?result.detail:'Check your details and try again.');
    error.status=response.status;
    throw error;
  }
  return result;
}
function lockScreen(useKey=false){
  const pin=!!lockedTab?.ticket&&!useKey;
  set('sessionLabel',lockedTab?'Dashboard locked':'Local administration');
  set('loginTitle',lockedTab?.name?'Welcome back, '+lockedTab.name:lockedTab?'Unlock Good Shepherd':'Welcome back');
  byId('pinLogin').hidden=!pin;
  byId('signin').hidden=byId('keyHelp').hidden=pin;
  byId('lockedOptions').hidden=!lockedTab;
  byId('useKey').hidden=!pin;
  set('enterKey',lockedTab?'Unlock':'Sign in');
  byId(pin?'unlockPin':'key').focus();
}
function renderPin(enabled){
  quickUnlock=enabled;
  set('pinState',enabled?'On':'Off');
  byId('removePin').hidden=!enabled;
}
async function enterDashboard(result){
    token=result.access;
    accessTicket=result.ticket;
    renderPin(result.quick);
    idleMinutes=result.idle;
    timeoutSelect.value=String(idleMinutes);
    lastInput=lastPing=Date.now();
    expiresAt=lastInput+result.remaining*1000;
    scheduleLock();
    await refresh();
}

async function signIn(event){
  event.preventDefault();
  const form=event.currentTarget,usingPin=form.id==='pinLogin';
  const input=byId(usingPin?'unlockPin':'key');
  // Accept copy/paste formatting, but never put arbitrary clipboard text into a header.
  const value=usingPin?input.value:input.value.trim()
    .replace(/^[“‘"']|[”’"']$/gu,'')
    .replace(/[\s\u200B-\u200D\u2060\uFEFF]/gu,'').toLowerCase();
  input.value='';
  if(!usingPin&&!/^[a-f0-9]{64}$/.test(value)){
    set('sessionError','That doesn’t look like the 64-character owner key. Open Server.command, press Return, then paste the key here with ⌘V.');
    input.focus();
    return;
  }
  byId('login').inert=true;
  set('sessionError','');
  try{
    const result=usingPin?await sessionRequest('unlock',{pin:value,ticket:lockedTab.ticket}):
      await sessionRequest('session/start',{idle:idleMinutes},value);
    if(!usingPin&&lockedTab?.ticket)sessionRequest('session/logout',{ticket:lockedTab.ticket}).catch(()=>{});
    sessionStorage.removeItem(lockedSlot);
    lockedTab=null;
    await enterDashboard(result);
  }catch(e){
    if(usingPin&&e.status===401){
      lockedTab.ticket='';
      sessionStorage.setItem(lockedSlot,JSON.stringify(lockedTab));
      lockScreen(true);
    }
    set('sessionError',e.status===401&&!usingPin?'That key wasn’t accepted. Copy a fresh key with Open Server.command.':
      e.status?e.message:'Couldn’t reach Good Shepherd. Check that the local server is running and try again.');
  }finally{byId('login').inert=false;}
}
byId('signin').onsubmit=byId('pinLogin').onsubmit=signIn;
byId('useKey').onclick=()=>{set('sessionError','');byId('unlockPin').value='';lockScreen(true);};
async function lockDashboard(logout=false){
  if(closing)return;
  if(localPreview)logout=true;
  closing=true;
  clearTimeout(idleAlarm);
  clearTimeout(trailingPing);
  const ticket=accessTicket||lockedTab?.ticket;
  const name=household?.profile?.first||household?.profile?.name?.split(' ')[0]||'';
  token=agh=accessTicket='';
  document.dispatchEvent(new Event('drawer-change'));
  sequence++;
  document.body.hidden=true;
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  try{
    sessionStorage.removeItem(lockedSlot);
    if(!logout)sessionStorage.setItem(lockedSlot,JSON.stringify({name,ticket:quickUnlock?ticket:''}));
    if(ticket)await sessionRequest(logout?'session/logout':'session/lock',{ticket});
  }catch{
    // Fail closed if the local service is unreachable.
    sessionStorage.removeItem(lockedSlot);
  }finally{
    history.replaceState(null,'',location.pathname);
    location.reload();
  }
}
byId('logout').onclick=()=>lockDashboard();
for(const id of ['signOut','profileLogout','lockedLogout'])byId(id).onclick=()=>lockDashboard(true);

function scheduleLock(){
  clearTimeout(idleAlarm);
  const remaining=Math.min(expiresAt,lastInput+idleMinutes*60000)-Date.now();
  if(remaining<=0){lockDashboard();return;}
  idleAlarm=setTimeout(scheduleLock,remaining);
}
async function changeSession(settings){
  try{return await sessionRequest('session/update',settings,token);}
  catch(e){if(e.status===401)lockDashboard();throw e;}
}
function reportActivity(){
  if(!token||closing||Date.now()-lastInput>=idleMinutes*60000)return;
  lastPing=Date.now();
  changeSession({}).catch(()=>{lastPing=0;});
}
function checkIdle(event){
  if(!token||closing)return;
  const now=Date.now();
  if(now>=expiresAt||now-lastInput>=idleMinutes*60000){
    event?.stopImmediatePropagation();
    lockDashboard();
    return;
  }
  if(!event?.isTrusted)return;
  lastInput=now;
  // Background refreshes never count as activity.
  if(now-lastPing>=10000)reportActivity();
  clearTimeout(trailingPing);
  if(lastInput>lastPing)trailingPing=setTimeout(reportActivity,1500);
}
for(const type of ['pointerdown','pointermove','keydown','wheel','touchstart'])
  document.addEventListener(type,checkIdle,{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>checkIdle());
window.addEventListener('pagehide',()=>{
  if(!closing&&accessTicket){
    document.body.hidden=true;
    sessionRequest('session/logout',{ticket:accessTicket}).catch(()=>{});
  }
});
window.addEventListener('pageshow',event=>{
  if(event.persisted&&token)lockDashboard(true);
  else checkIdle();
});
timeoutSelect.onchange=async()=>{
  timeoutSelect.disabled=true;
  try{
    const result=await changeSession({idle:Number(timeoutSelect.value)});
    idleMinutes=result.idle;
    localStorage.setItem(idleSlot,String(idleMinutes));
    lastInput=lastPing=Date.now();
    scheduleLock();
    set('idleNote','Saved for this browser.');
  }catch(e){timeoutSelect.value=String(idleMinutes);set('idleNote',e.message);}
  finally{timeoutSelect.disabled=false;}
};
async function saveQuickPin(pin){
  byId('setPin').inert=true;
  try{
    const result=await changeSession({pin});
    renderPin(result.quick);
    byId('setPin').reset();
    set('pinMessage',result.quick?'PIN saved for this session.':'PIN removed. Use your owner key to unlock.');
  }catch(e){set('pinMessage',e.message);}
  finally{byId('setPin').inert=false;}
}
byId('setPin').onsubmit=event=>{
  event.preventDefault();
  if(byId('newPin').value!==byId('repeatPin').value){set('pinMessage','The PINs don’t match. Try again.');return;}
  saveQuickPin(byId('newPin').value);
};
byId('removePin').onclick=()=>saveQuickPin('');
function accountMenu(open){
  byId('menu').hidden=!open;
  byId('avatar').setAttribute('aria-expanded',String(open));
}
byId('avatar').onclick=()=>accountMenu(byId('menu').hidden);
document.addEventListener('click',e=>{
  if(!byId('avatar').contains(e.target))accountMenu(false);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!byId('menu').hidden){accountMenu(false);byId('avatar').focus();}
});
async function previewDashboard(){
  sessionStorage.removeItem(lockedSlot);
  lockedTab=null;
  set('sessionLabel','Local preview');
  set('loginTitle','Opening Good Shepherd…');
  for(const id of ['keyHelp','signin','lockedOptions','pinLogin','accessSettings','signOut'])byId(id).hidden=true;
  try{
    await enterDashboard(await sessionRequest('session/preview',{}));
    if(!byId('login').hidden)throw Error();
  }catch{
    set('loginTitle','Can’t open the dashboard');
    set('sessionError','Check that the local server is running.');
    action(byId('login'),'Try again',()=>location.reload());
  }
}
if(localPreview)previewDashboard();
else lockScreen();
