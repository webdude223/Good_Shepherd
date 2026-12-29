'use strict';
const sharedTab=crypto.randomUUID();
let currentVisit=null, sharing=false, polling=false;
const stopSharing=element('button','Stop sharing with agent');
stopSharing.id='stopSharing';
stopSharing.hidden=true;
document.body.append(stopSharing);

function clearAgentKey(){
  byId('agentKey').value='';
  byId('agentSecret').hidden=true;
  set('visitNotice','');
}
function sharingState(on){
  sharing=byId('sharePanel').checked=on;
  stopSharing.hidden=!on;
}
function renderVisit(visit){
  if(currentVisit?.actor!==visit?.actor){
    clearAgentKey();
    sharingState(false);
  }
  currentVisit=visit;
  light('assistant',visit?'on':'off','Agent access');
  set('aiState',visit?(visit.seen?'Agent key used':'Waiting for agent'):'No active visit');
  set('visitInfo',visit?'Expires '+timestamp(visit.expires*1000)+(visit.seen?' · Last contact '+timestamp(visit.seen*1000):''):'');
  byId('inviteAgent').hidden=!!visit;
  byId('revokeAgent').hidden=!visit;
  byId('shareLabel').hidden=!visit||visit.orientation_only;
  if(visit?.orientation_only)set('aiState','Guppi · Read-only orientation');
}
async function manageVisit(command,button){
  button.disabled=true;
  try{
    const result=await api('cradle/'+command,{});
    renderVisit(result.visit);
    document.dispatchEvent(new Event('agent-presence-change'));
    if(result.key){
      byId('agentKey').value=result.key;
      byId('agentSecret').hidden=false;
    }
    refresh();
  }catch(e){set('visitNotice',e.message);}
  finally{button.disabled=false;}
}
byId('inviteAgent').onclick=e=>manageVisit('invite',e.currentTarget);
byId('revokeAgent').onclick=e=>manageVisit('revoke',e.currentTarget);
byId('hideAgent').onclick=clearAgentKey;
byId('copyAgent').onclick=async()=>{
  try{
    await navigator.clipboard.writeText(byId('agentKey').value);
    clearAgentKey();
    set('visitNotice','Key copied. Replace your clipboard contents after setup.');
  }catch{set('visitNotice','Clipboard unavailable. Check browser permissions.');}
};
async function syncPanel(stop=false){
  if(!currentVisit||(!stop&&(!sharing||polling||document.hidden||byId('workspace').hidden||
      !toolView.hidden||document.querySelector('dialog[open]'))))return;
  const actor=currentVisit.actor;
  polling=true;
  try{
    const result=await api('cradle-view',{actor,tab:sharedTab,page:stop?null:activeContext()});
    if(actor!==currentVisit?.actor||stop||!sharing)return;
    renderVisit(result.visit);
    if(result.open&&Object.hasOwn(routes,result.open)&&!document.hidden&&!byId('workspace').hidden&&
        toolView.hidden&&!document.querySelector('dialog[open]'))showPage(result.open);
  }catch(e){
    sharingState(false);
    set('visitNotice',e.message);
  }finally{polling=false;}
}
byId('sharePanel').onchange=e=>{
  sharingState(e.target.checked);
  syncPanel(!sharing);
};
stopSharing.onclick=()=>{sharingState(false);syncPanel(true);};
setInterval(()=>{
  if(currentVisit&&currentVisit.expires*1000<=Date.now())renderVisit(null);
  if(sharing)syncPanel();
},2000);
