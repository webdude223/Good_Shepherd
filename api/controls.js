'use strict';
function cleanDomain(raw) {
  try {
    const url=new URL('https://'+raw.trim().replace(/^https?:\/\//i,''));
    return !url.username && !url.password && url.hostname.includes('.') ? url.hostname : '';
  } catch {return '';}
}

function guardMessage() {
  const host=byId('guardHint');
  host.replaceChildren();
  if (adultActive && guardOn) {
    host.append('AdGuard stays on while your adult filter is active. ');
    action(host,'Review adult filter',()=>showPage('adult'));
  }
}

function siteBrand(domain,type) {
  const slug=({'web.whatsapp.com':'whatsapp','web.telegram.org':'telegram','youtu.be':'youtube','youtube-nocookie.com':'youtube','googlevideo.com':'youtube'})[domain]||domain.split('.')[0];
  const colors={facebook:'#1877f2',instagram:'#ef377d',reddit:'#ff4500',snapchat:'#fffc00',x:'#050505',tiktok:'#08080d',
    youtube:'#ff0033',netflix:'#e50914',primevideo:'#1465bc',max:'#3234ff',whatsapp:'#0aa75b',discord:'#5865f2',messenger:'#147bff',telegram:'#229ed9',slack:'#621658'};
  const d=brandPaths[slug];
  if (!d) return symbolFor(type);
  const path=fill=>'<path d="'+d+'" fill="'+fill+'"/>';
  const echo=slug==='tiktok'?'<g transform="translate(-1 -1)">'+path('#25f4ee')+'</g><g transform="translate(1 1)">'+path('#fe2c55')+'</g>':'';
  return vector('0 0 32 32',slug,'<rect width="32" height="32" rx="8" fill="'+colors[slug]+'"/><g transform="translate(5 5) scale(.92)">'+echo+path(slug==='snapchat'?'black':'white')+'</g>');
}

function saved(id,text,error=false) {
  const form=byId(id);
  if (!error) delete form.dataset.dirty;
  const status=form.querySelector('[role=status]');
  status.className=error?'warn':'ok';
  status.textContent=text;
}
function dirty(id) {
  byId(id).dataset.dirty='true';
  saved(id,'Unsaved changes. Save to keep them.',true);
}
for (const id of ['profileForm','planForm','site','windowForm','person','adultSite','placeForm','passwordForm']) {
  const form=byId(id);
  let status=form.querySelector('[role=status]') || form.querySelector('#personNote');
  if (!status) {status=element('p','');form.append(status);}
  status.setAttribute('role','status');
  form.addEventListener('input',event=>{if(event.target.id!=='liveMap')dirty(id);});
  form.addEventListener('reset',()=>saved(id,''));
}

function viewAccount(open) {
  closeRail();
  byId('menu').hidden=true;
  byId('avatar').setAttribute('aria-expanded','false');
  byId('profilePanel').hidden=!open;
  byId('workspace').hidden=open;
  if (open) toggleDrawer(false);
  updateContext();
  scrollTo(0,0);
}
byId('leaveAccount').onclick=()=>viewAccount(false);
byId('accountName').onclick=openAccount;
let selectedFace=0;
let networkPoint=null;

const faces=['Initials','Sunflower','Sprout','Daisy','Tulip','Cactus','Tree','Mushroom','Sun','Moon','Star','Peak','Rainbow','Cat','Bear','Bunny','Panda'];
function face(n,initials) {
  if (!n) return element('span',initials,'monogram');
  const palette=['#1e5754','#493f74','#713f59','#214e73','#694330'];
  const cream='#fff1cf',pink='#ffa2ba',gold='#ffcd54',green='#6de2a4';
  const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const path=(d,c)=>`<path d="${d}" fill="${c}"/>`;
  const smile=(y)=>dot(26,y,2,'#142236')+dot(38,y,2,'#142236')+`<path d="M29 ${y+4}q3 4 6 0" stroke="#142236" stroke-width="2" stroke-linecap="round"/>`;
  const petals=(y,c)=>Array.from({length:8},(_,i)=>`<ellipse rx="6" ry="12" cx="32" cy="${y-11}" transform="rotate(${45*i} 32 ${y})" fill="${c}"/>`).join('');
  const leaf=path('M30 56V36Q9 35 10 17Q28 16 32 33Q34 13 54 12Q55 34 34 36V56Z',green);
  const cat=n===13?gold:n===14?'#bf9066':cream;
  const ears=n===13?path('M13 32V10L30 22H34L51 10V32Z',cat):n===15?path('M18 30Q9 -6 24 6L31 30M33 30L40 6Q55 -6 46 30',cream):dot(16,22,10,n===16?'#101e2a':cat)+dot(48,22,10,n===16?'#101e2a':cat);
  const subjects=['',leaf+petals(26,gold)+dot(32,26,11,cream)+smile(25),leaf+path('M17 36H47L43 55H21Z','#ff996c')+smile(43),
    leaf+petals(26,cream)+dot(32,26,11,gold)+smile(25),leaf+path('M15 12L26 21L32 10L40 21L49 12Q53 42 32 42Q11 42 15 12',pink)+smile(30),
    path('M23 55V43Q7 44 9 27Q13 20 17 27V34H23V18Q32 2 41 18V29H46V23Q55 16 55 27Q55 39 41 39V55Z',green)+smile(24),
    path('M28 56V30H36V56Z','#b78058')+dot(22,32,14,green)+dot(42,32,14,green)+dot(32,21,15,green)+smile(30),
    path('M24 27H40L44 53Q32 60 20 53Z',cream)+path('M7 32Q14 -9 50 16L57 32Z','#ff756c')+dot(26,19,5,cream)+dot(43,24,4,cream)+smile(41),
    petals(32,gold)+dot(32,32,17,gold)+smile(32),path('M42 9A23 23 0 1 0 54 41Q23 42 42 9Z',cream)+dot(49,19,3,gold),
    path('M32 5L40 23L60 25L45 39L49 58L32 48L15 58L19 39L4 25L24 23Z',gold)+smile(32),
    dot(45,16,8,gold)+path('M3 52L28 12L58 52Z',green)+path('M17 30L28 12L41 29L29 26Z',cream),
    [pink,gold,green,'#81bcff'].map((c,i)=>`<path d="M${7+i*5} 43a${25-i*5} ${25-i*5} 0 0 1 ${50-i*10} 0" stroke="${c}" stroke-width="5"/>`).join('')];
  return vector('0 0 64 64',faces[n],dot(32,32,32,palette[n%5])+(subjects[n]||ears+dot(32,36,21,cat)+(n===16?dot(23,34,6,'#9ba8b1')+dot(41,34,6,'#9ba8b1'):'')+smile(35)));
}
function initials() {return [byId('first'),byId('last')].map(el=>el.value.trim().slice(0,1)).join('').toUpperCase()||'?';}
function selectFace(n) {
  selectedFace=n;
  [...byId('faces').children].forEach((button,i)=>button.setAttribute('aria-pressed',String(n===i)));
}
function initializeProfile(p) {
  const [first,...rest]=p.name.split(' ');
  for (const [id,value] of Object.entries({first:p.first||first,last:p.last??rest.join(' '),accountEmail:p.email,
    accountPhone:p.phone,networkAddress:p.address,networkIP:p.network})) byId(id).value=value||'';
  networkPoint=p.lat!=null && p.lon!=null?[p.lon,p.lat]:null;
  set('pinNote',networkPoint?'Network pin saved.':'No network pin set.');
  set('accountName',p.name);set('railName',p.name);
  if (p.photo) {
    const image=new Image();image.src=p.photo;image.alt=p.name;
    byId('avatar').replaceChildren(image);
  } else byId('avatar').replaceChildren(face(p.avatar||0,initials()));
  byId('faces').replaceChildren();
  faces.forEach((name,n)=>{
    const button=element('button','');button.type='button';button.title=name;button.setAttribute('aria-label',name);
    button.append(face(n,initials()));button.onclick=()=>{byId('portrait').value='';selectFace(n);dirty('profileForm');};
    byId('faces').append(button);
  });
  selectFace(p.photo?-1:p.avatar||0);
  if (!byId('planForm').dataset.dirty) byId('plan').value=p.plan||'';
  profileLoaded=true;
}
for (const id of ['first','last']) byId(id).oninput=()=>byId('faces').firstChild.replaceChildren(face(0,initials()));
byId('portrait').onchange=()=>{if(byId('portrait').files.length)selectFace(-1);};
function pinHere(success,failure) {
  if (!navigator.geolocation) return failure();
  navigator.geolocation.getCurrentPosition(p=>success([p.coords.longitude,p.coords.latitude]),failure,{timeout:12000});
}
byId('networkPin').onclick=()=>pinHere(point=>{
  networkPoint=point;set('pinNote','Location captured. Save to put the pin on the VPN map.');dirty('profileForm');
},()=>set('pinNote','Location unavailable. Check the browser’s location permission.'));
byId('clearPin').onclick=()=>{networkPoint=null;set('pinNote','Pin cleared.');dirty('profileForm');};
byId('profileForm').onsubmit=async event=>{
  event.preventDefault();
  const first=byId('first').value.trim(),last=byId('last').value.trim();
  const file=byId('portrait').files[0];
  try {
    const photo=file?await portrait(file):selectedFace<0?household.profile.photo:'';
    await api('profile',{name:[first,last].filter(Boolean).join(' '),first,last,photo,avatar:Math.max(selectedFace,0),
      email:byId('accountEmail').value.trim(),phone:byId('accountPhone').value.trim(),address:byId('networkAddress').value.trim(),
      network:byId('networkIP').value.trim(),lon:networkPoint?.[0],lat:networkPoint?.[1]});
    byId('portrait').value='';
    profileLoaded=false;await loadHousehold();saved('profileForm','Account settings saved.');
  } catch(e){saved('profileForm',e.message,true);}
};
byId('planForm').onsubmit=async e=>{
  e.preventDefault();
  try {
    const plan=Number(byId('plan').value);
    await api('plan',{plan});household.profile.plan=plan;saved('planForm','Plan speed saved.');
  }catch(e){saved('planForm',e.message,true);}
};

const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
days.forEach((day,i)=>{
  const label=element('label',day.slice(0,3));
  const box=element('input','');box.type='checkbox';box.value=i;label.prepend(box);
  byId('weekdays').append(label);
});
function showDayChoices(){byId('weekdays').hidden=byId('repeat').value==='daily';}
byId('repeat').onchange=showDayChoices;
function expandLock(box) {
  const area=box.closest('fieldset').querySelector('div');
  area.hidden=!box.checked;
  for(const field of area.querySelectorAll('input,select'))field.disabled=!box.checked;
}
const switches=[...document.querySelectorAll('#locks [role=switch]')];
for(const box of switches) box.onchange=()=>expandLock(box);
let geoPointDraft;
function reveal(button,ids) {
  byId(button).onclick=()=>{
    const show=byId(ids[0]).type==='password';
    for(const id of ids)byId(id).type=show?'text':'password';
    byId(button).textContent=(show?'Hide':'Show')+' password'+(ids.length>1?'s':'');
  };
}
reveal('revealNew',['partnerNew','partnerRepeat']);
reveal('revealKey',['partnerKey']);
function resetPasswords() {
  for (const id of ['partnerKey','partnerRepeat','partnerNew']) {
    byId(id).type='password';byId(id).value='';
  }
  set('revealKey','Show password');set('revealNew','Show passwords');
}
function partnerEntry() {
  const dialog=byId('unlockPartner');
  dialog.returnValue='cancel';
  return new Promise(resolve=>{
    dialog.onclose=()=>{
      const password=dialog.returnValue==='unlock'?byId('partnerKey').value:'';
      resetPasswords();resolve(password);
    };
    dialog.showModal();
  });
}
function daySummary(o) {
  const list=o.days||[0,1,2,3,4,5,6];
  return list.length===7?'every day':'on '+list.map(d=>days[d]).join(', ');
}
function lockSummary(o) {
  const time=o.timed?' between '+clock(o.start)+' and '+clock(o.end)+' '+daySummary(o)+' ('+filter.zone+')':' at any time';
  return 'To turn off protection, you must confirm twice'+time+(o.partner?' and have your partner enter their password':'')+'.'+
    (o.location?' Location preview only. Visiting '+o.location+' with your phone is not required until mobile verification is available.':'');
}
function place(host,address,point) {
  const box=byId(host);box.replaceChildren();
  if (!address && !point) return;
  const location=point?point[1].toFixed(5)+','+point[0].toFixed(5):address;
  const link=element('a','View in Apple Maps ↗');
  link.href='https://maps.apple.com/?q='+encodeURIComponent(location);
  link.target='_blank';link.rel='noreferrer';
  box.append(symbolFor('pin'),element('span',address||location),link);
  if (point && byId('liveMap').checked) {
    const [lon,lat]=point;
    const half=.0035/Math.max(.25,Math.cos(lat*Math.PI/180));
    const frame=document.createElement('iframe');
    frame.id='streetMap';
    frame.title='Street map of the proposed unlock location';
    frame.referrerPolicy='no-referrer';
    frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups');
    frame.src='https://www.openstreetmap.org/export/embed.html?'+new URLSearchParams({
      bbox:[lon-half,lat-.0035,lon+half,lat+.0035].join(','),layer:'mapnik',marker:lat+','+lon
    });
    box.append(frame);
  }
}
let lookupVersion=0,lookupDelay,matchedAddress;
function stopLookup(){
  clearTimeout(lookupDelay);
  lookupVersion++;
  set('mapResult','');
}
function previewAddress(){
  stopLookup();
  const version=lookupVersion,address=byId('geoAddress').value.trim();
  place('geoMap',address,geoPointDraft);
  if(!byId('liveMap').checked||geoPointDraft||address.length<8||filter?.enabled)return;
  set('mapResult','Waiting for a complete address…');
  lookupDelay=setTimeout(async()=>{
    try {
      const match=await filterAPI('/coordinates',{address});
      if(version!==lookupVersion||page!=='adult')return;
      matchedAddress=match.address;
      geoPointDraft=[match.lon,match.lat];
      place('geoMap',match.address,geoPointDraft);
      set('mapResult','Matched '+match.address);
      set('distance',distanceLabel(geoPointDraft));
      byId('distance').className=milesFromNetwork(geoPointDraft)>20?'warn':'';
    }catch(error){if(version===lookupVersion)set('mapResult',error.message);}
  },850);
}
byId('liveMap').onchange=previewAddress;
function readPreferences(){
  return filter.preferences || filter.options || {};
}
async function saveWindow(){
  const days=byId('repeat').value==='daily'?[0,1,2,3,4,5,6]:[...byId('weekdays').querySelectorAll(':checked')].map(b=>+b.value);
  if(!days.length) throw Error('Select at least one day.');
  await saveFilter(filter.people,minutes('start'),minutes('end'),{days});
}
byId('passwordForm').onsubmit=async e=>{
  e.preventDefault();
  const password=byId('partnerNew').value;
  if(password!==byId('partnerRepeat').value)return saved('passwordForm','The passwords do not match.',true);
  try{
    await saveFilter(filter.people,filter.start,filter.end,{password});
    resetPasswords();
    saved('passwordForm','Partner password saved.');
  } catch(error){saved('passwordForm',error.message,true);}
};
function milesFromNetwork(point){
  const home=household?.profile;
  if (!point || home?.lat==null || home.lon==null) return null;
  const rad=Math.PI/180;
  const a=Math.sin((point[1]-home.lat)*rad/2)**2+Math.cos(home.lat*rad)*Math.cos(point[1]*rad)*Math.sin((point[0]-home.lon)*rad/2)**2;
  return 7917.6*Math.asin(Math.sqrt(Math.min(1,a)));
}
function distanceLabel(point){
  const miles=milesFromNetwork(point);
  return miles==null?'Distance unknown. Set your network pin and confirm the unlock location.':miles.toFixed(1)+' miles from the network in a straight line.';
}
function showPlace(address,point){
  if(byId('geoAddress').value===address&&geoPointDraft?.join()===point?.join()&&byId('streetMap'))return;
  stopLookup();
  matchedAddress=null;
  geoPointDraft=point;
  byId('geoAddress').value=address||'';
  place('geoMap',address,point);
  set('distance',address?distanceLabel(point):'');
  byId('distance').className=milesFromNetwork(point)>20?'warn':'';
}
byId('geoAddress').oninput=()=>{geoPointDraft=null;matchedAddress=null;set('distance','');previewAddress();};
byId('geoPin').onclick=()=>pinHere(point=>{
  showPlace(point[1].toFixed(5)+', '+point[0].toFixed(5),point);dirty('placeForm');
},()=>saved('placeForm','Location unavailable. Enter an address instead.',true));
byId('clearLocation').onclick=()=>{showPlace('',null);dirty('placeForm');};
byId('placeForm').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const revision=filter.revision;
  stopLookup();
  let address=matchedAddress||byId('geoAddress').value.trim();
  let point=geoPointDraft;
  form.inert=true;
  try {
    if(address && !point){
      if(!await promptChoice('Check this address?','Send only the proposed unlock address to the US Census Bureau to find its coordinates? Your network pin stays here. You can also use your current location without a lookup.',false,'Check address'))return;
      const match=await filterAPI('/coordinates',{address});
      point=[match.lon,match.lat];
      address=match.address;
      showPlace(address,point);
    }
    if(address){
      const far=milesFromNetwork(point)>20;
      if(!await promptChoice(far?'That’s more than 20 miles away':'Save this location?',address+' · '+distanceLabel(point)+(far?' That’s a long trip to unlock. Are you sure?':''),false,'Save location'))return;
    }
    if(revision!==filter.revision)throw Error('Settings changed. Review and save again.');
    showPlace(address,point);
    await saveFilter(filter.people,filter.start,filter.end,{location:address,lon:point?.[0],lat:point?.[1]});
    saved('placeForm',address?'Location saved for preview.':'Location cleared.');
  } catch(error){saved('placeForm',error.message,true);}
  finally {form.inert=false;}
};
function renderPreferences(){
  const o=readPreferences(), on=filter.enabled;
  if(on||!byId('windowForm').dataset.dirty){
    byId('repeat').value=o.days?.length<7?'weekly':'daily';
    for (const b of byId('weekdays').querySelectorAll('input')) b.checked=o.days?o.days.includes(+b.value):+b.value===0;
    showDayChoices();
  }
  if(on||!byId('placeForm').dataset.dirty) showPlace(o.location,o.lat!=null?[o.lon,o.lat]:null);
  for(const field of byId('placeForm').elements)field.disabled=on&&field.id!=='liveMap';
  byId('passwordForm').hidden=on;
  if(on)resetPasswords();
  set('passwordState',on?(filter.partner?'Partner password required to unlock.':'Password lock off for this activation.'):
    (filter.password_ready?'Partner password set. Saving a replacement overwrites it.':'Have your partner set a password of at least 10 characters. They’ll need it to unlock. There is no reset while active.'));
}
byId('reviewLocks').onclick=()=>setupLocks(true);
let activation;
function setupLocks(preview=false) {
  const o=readPreferences();
  activation={preview,revision:filter.revision,options:o};
  const modal=byId('locks');
  modal.querySelector('h2').textContent=preview?'Active safeguards':'Turn on adult content filtering';
  modal.querySelector('p').textContent=preview?'Your choices stay locked until protection is turned off.':'Choose which saved safeguards to use. Change their settings on the Adult Filter page before enabling.';
  modal.querySelector('.primary').hidden=preview;
  set('cancelLocks',preview?'Close':'Cancel');
  const contacts=filter.people.map(p=>p.name||p.email||p.phone).join(', ');
  const summaries={
    timed:clock(filter.start)+' – '+clock(filter.end)+' '+daySummary(o)+' · '+filter.zone,
    geo:o.location?o.location+' · '+distanceLabel(o.lat!=null?[o.lon,o.lat]:null)+' Mobile verification is pending.':'',
    notifyPartners:contacts?'Notify on and off · '+contacts:'',
    hasPartner:(preview?filter.partner:filter.password_ready)?'Partner password has been set.':''
  };
  const defaults=safeguardChoices();
  for(const box of switches){
    const area=box.closest('fieldset').querySelector('div');
    area.textContent=summaries[box.id];
    box.disabled=preview;
    box.checked=!!(summaries[box.id]&&defaults[box.id]);
    expandLock(box);
    box.onchange=()=>{
      const unavailable=box.checked&&!summaries[box.id];
      if(unavailable){
        box.checked=false;
        box.animate([0,-7,7,-5,5,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:320});
      }
      set('lockNote',unavailable?'Set up '+box.closest('label').textContent.trim()+' on the Adult Filter dashboard first.':'');
      expandLock(box);
    };
  }
  set('lockNote',['placeForm','windowForm','person','passwordForm'].some(id=>byId(id).dataset.dirty)?'Only saved settings will be used. Cancel to save your edits.':'');
  modal.showModal();
}
byId('cancelLocks').onclick=()=>byId('locks').close();
byId('lockForm').onsubmit=async e=>{
  e.preventDefault();
  if (!filter || filter.enabled || activation.preview) return;
  if (filter.revision!==activation.revision)return set('lockNote','Settings changed. Close this window and review them again.');
  const {days,location,lat,lon}=activation.options;
  const options={timed:byId('timed').checked,start:filter.start,end:filter.end,days:days||[0,1,2,3,4,5,6],
    notify:byId('notifyPartners').checked,partner:byId('hasPartner').checked};
  if(byId('geo').checked)Object.assign(options,{location,lat,lon});
  e.submitter.disabled=true;
  try {await switchFilter(options);} finally {e.submitter.disabled=false;}
};
function showLocks(){
  byId('reviewLocks').hidden=!filter.enabled;
  const o=filter.options||{};
  set('currentLocks',filter.enabled?lockSummary({...o,timed:o.timed!==false,start:filter.start,end:filter.end,partner:filter.partner})+
    (o.notify!==false && filter.people.length?' Notifications selected.':' Notifications off.'):'Choose your safeguards when you turn on protection.');
  renderPreferences();
  drawSafeguards();
  set('domainRows','');
  for (const domain of filter.domains||[]) {
    const item=row('domainRows',domain,filter.enabled?'Removal locked':'Custom block');
    if (!filter.enabled) action(item,'Remove',async()=>{
      if(await promptChoice('Remove this block?',domain)) await editDomain(domain,true);
    });
  }
}
async function editDomain(domain,remove=false) {
  try {
    if (!domain) throw Error('Enter a website like example.org.');
    await filterAPI('/domain',{domain,remove});
    if (!remove) byId('adultSite').reset();
    saved('adultSite',remove?'Removed from AdGuard.':'Added to AdGuard.');
    await checkFilter();
  } catch(e){saved('adultSite',e.message,true);}
}
byId('adultSite').onsubmit=e=>{e.preventDefault();editDomain(cleanDomain(byId('adultDomain').value));};

function explainLocks() {
  const grid=element('div','','lockGrid');
  const data=[
    ['1 · Time lock',panel(15,38,270,22,'#613444')+panel(122,38,91,22,'#229b76')+caption(122,81,'10 AM')+caption(214,81,'6 PM'),
      'Choose hours when you’re less likely to act on an impulse. For example, allow changes during the day and keep the filter locked at bedtime.'],
    ['2 · Location lock · preview',wire('M10 12L290 95')+wire('M70 105L220 5')+'<circle cx="145" cy="55" r="48" fill="#246a65" stroke="#77e5c1" stroke-dasharray="6 4"/>'+icon('pin',145,55,44),
      'Plan a place such as a café. The future phone app would verify you are there during your chosen hours. Today the address is a reminder only.'],
    ['3 · Accountability',icon('mail',89,56,56)+wire('M130 55H183')+icon('phone',213,56,56),
      'Choose people you trust. When the filter changes, Good Shepherd queues an email or text to each saved contact. Delivery requires a configured service.'],
    ['4 · Partner password',panel(33,25,235,58)+icon('lock',66,54,33)+caption(173,63,'• • • • • •', '#77e5c1',26),
      'Your partner sets a password beside you. They must enter it again before you can turn the filter off. Keep it somewhere safe.']
  ];
  for(const [title,art,copy] of data){
    const card=element('article','');
    card.append(vector('0 0 300 110',title,art),element('h3',title),element('p',copy));grid.append(card);
  }
  openStory('Four ways to pause before acting',grid,['Choose the layers that help you most. A decision made in a calm moment can give you time to reconsider later.']);
}

function boundaryArt() {
  const mint='#77e5c1',skin='#e7aa7c';
  const eyes=[-16,16].map(x=>`<g transform="translate(${x} 0)"><circle r="13" fill="#fff3c7"/><path d="M0 0c2 -4 5 1 2 3c-7 4 -11 -7 -3 -10c11 -4 18 12 3 16" stroke="#65334e" stroke-width="3"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="1.7s" repeatCount="indefinite"/></path></g>`).join('');
  let art='';
  for (const calm of [false,true]) {
    art+=`<g transform="translate(${calm?508:168} 0)">`+panel(-163,4,326,325,calm?'#0f3535':'#2a2036')+
      caption(0,38,calm?'Boundary on':'Endless scroll',calm?mint:'#ffadad',20);
    if (calm) { art+=peacefulScene()+'</g>';continue; }
    art+='<path d="M-62 247 Q-50 159 0 167 Q50 159 62 247Z" fill="#a499f4"/>'+
      '<circle cy="128" r="48" fill="'+skin+'"/><path d="M-47 135Q-66 76-22 72Q28 42 51 95L47 125L27 98Q-7 118-17 101L-44 115Z" fill="#392332"/>'+
      '<g transform="translate(0 134)">'+eyes+'</g>';
    {
      art+=panel(-26,177,52,89,'#0b1524')+panel(-20,184,40,69,'#36475e')+
        '<g><animateTransform attributeName="transform" type="translate" values="0 8;0 -7;0 8" dur="1.4s" repeatCount="indefinite"/>'+
        panel(-16,195,32,16,mint)+panel(-16,218,32,23,'#f69990')+'</g>'+
        '<path d="M-54 223L-24 236M54 223L24 236" stroke="#e7aa7c" stroke-width="18" stroke-linecap="round"/>';
      [[-103,87,'99+'],[103,102,'+5'],[-109,181,'…'],[104,177,'12'],[-90,277,'LIVE'],[92,273,'+8']].forEach(([x,y,t],i)=>{
        art+='<g><animateTransform attributeName="transform" type="translate" values="0 6;0 -6;0 6" dur="'+(1.8+i*.2)+'s" repeatCount="indefinite"/>'+panel(x-30,y-19,60,38,i%2?'#9e4777':'#c35455')+caption(x,y+6,t)+'</g>';
      });
    }
    art+='</g>';
  }
  return vector('0 0 676 334','A child transfixed by a phone and notifications, then resting with closed eyes on a lotus.',art);
}

const hints={
  refresh:'Get the latest readings for this panel without reloading the browser or signing out.',
  logout:'End this session and clear the owner key from this tab. You will need it again to unlock.',
  pick:'Pick the cards that appear on Overview in this browser.',
  sample:'Read the last 15 minutes of AdGuard activity. At most one sample is saved per minute.',
  requests:'Show or hide up to 25 recent address lookups reported by AdGuard.',
  locate:'Temporarily center the map on this device. This does not change your VPN or saved network pin.',
  internetTest:'Run an Apple network test on the Mac. The live gauge includes other traffic on the interface. The final result comes from the test.',
  tunnelTest:'Measure four transfers through the local WireGuard tunnel. This does not measure a remote VPN connection.',
  daily:'Run Apple’s internet test about once every 24 hours when the Mac and helper are running. This can use significant data.',
  watch:'During service checks the server tries Cloudflare, then Google if needed, to identify possible internet dropouts.',
  sampleSpeeds:'Switch between example readings and your saved test history. Your measurements are never overwritten.',
  practice:'Run the activation animation using example contacts. No changes or messages are sent.',
  add:'Enter a trusted partner’s email, phone number or both. Existing contacts are locked while filtering is on.',
  applyBlocks:'Replace Good Shepherd’s website rules in AdGuard with the current selections. This affects devices using AdGuard. Automatic scheduling is a preview.',
  readAlerts:'See active alerts. Acknowledging marks them seen. Resolving marks them handled.',
  networkPin:'Store coordinates with your account for the VPN map. Use this while at the network location. Your IP alone does not provide a precise street location.',
  clearPin:'Remove saved coordinates on the next account save. Your written address is kept.',
  explainPage:'Ask your assistant to explain the current panel.',
  devicePower:'Pause or resume recording new device activity and alerts. Existing records remain.',
  demoToggle:'Preview example devices and traffic without changing your router.',
  chartDemo:'Display sample totals when AdGuard has not provided a reading.'
};
hints.syncTop=hints.applyBlocks;
function addHelp(button,copy) {
  if(!button) return;
  const holder=element('span','','split');
  const info=element('button','','infoButton');
  info.type='button';
  const name=button.getAttribute('aria-label')||button.textContent.trim();
  info.setAttribute('aria-label','About '+name);
  info.append(vector('0 0 24 24','Information','<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v5m0-9v.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>'));
  const bubble=byId('helpBox');
  info.setAttribute('aria-controls','helpBox');
  info.onclick=()=>{
    const same=bubble.matches(':popover-open') && helpAnchor===info;
    dismissHelp();
    if(same)return;
    helpAnchor=info;
    if(Array.isArray(copy)){
      const list=element('ul','');
      for(const text of copy)list.append(element('li',text));
      bubble.replaceChildren(list);
    }else bubble.textContent=copy;
    bubble.showPopover();
    const rect=info.getBoundingClientRect();
    const left=Math.max(10,Math.min(innerWidth-bubble.offsetWidth-10,rect.right-bubble.offsetWidth));
    const top=rect.bottom+9+bubble.offsetHeight<innerHeight ? rect.bottom+9 : Math.max(8,rect.top-bubble.offsetHeight-9);
    bubble.style.left=left+'px';
    bubble.style.top=top+'px';
    info.setAttribute('aria-expanded','true');
  };
  button.before(holder);holder.append(button,info);
}
let helpAnchor;
const helpBubble=byId('helpBox');
helpBubble.addEventListener('beforetoggle',e=>{
  if(e.newState==='closed')helpAnchor?.setAttribute('aria-expanded','false');
});
function dismissHelp(){if(helpBubble.matches(':popover-open'))helpBubble.hidePopover();}
window.addEventListener('resize',dismissHelp);
document.addEventListener('keydown',e=>{if(e.key==='Escape')dismissHelp();});
document.addEventListener('scroll',dismissHelp,true);
document.addEventListener('click',e=>{if(!e.target.closest('.infoButton'))dismissHelp();});
for (const [key,text] of Object.entries(hints)) addHelp(byId(key),text);
addHelp(byId('override'),[
  'Block all blocks listed websites and selected group sites.',
  'Allow all pauses these rules. Adult filtering stays in place.',
  'Follow rules uses individual switches and previews saved time rules.'
]);
for (const [id,copy] of Object.entries({adultSite:'Add a block immediately. Removal is locked until protection is off.',
  planForm:'Compare the download speed on your bill to results shown under VPN.',
  profileForm:'Save your contact details, picture and network location on this server. This does not add you to any notification list.'}))
  addHelp(byId(id).querySelector('button:not([type=button])'),copy);

const syncTop=byId('syncTop');
function mirrorSync() {
  syncTop.disabled=byId('applyBlocks').disabled;
  set('scheduleSync',byId('liveBlocks').textContent);
}
syncTop.onclick=()=>byId('applyBlocks').click();
const syncObserver=new MutationObserver(mirrorSync);
syncObserver.observe(byId('applyBlocks'),{attributes:true,attributeFilter:['disabled']});
syncObserver.observe(byId('liveBlocks'),{childList:true});
byId('openAdmin').append(vector('0 0 32 32','Settings','<path d="M13 3h6l1 4 3 1 4-1 3 5-4 3v3l4 3-3 5-4-2-3 2-1 4h-6l-1-4-3-2-4 2-3-5 4-3v-3l-4-3 3-5 4 1 3-1Z" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="16" r="5" stroke="currentColor" stroke-width="2"/>'));
byId('closeChat').append(vector('0 0 32 32','Close','<circle cx="16" cy="16" r="13" stroke="currentColor" stroke-width="2"/><path d="M11 11l10 10M21 11L11 21" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>'));

byId('goblet').append(vector('0 0 150 155','A blocked website drops into a flaming chalice',`
<defs><linearGradient id="brass"><stop stop-color="#b56623"/><stop offset=".34" stop-color="#ffe9a4"/><stop offset=".65" stop-color="#f9a94a"/><stop offset="1" stop-color="#a75027"/></linearGradient>
<linearGradient id="fire" x2="0" y2="1"><stop stop-color="#ff5059"/><stop offset="1" stop-color="#ffc554"/></linearGradient></defs>
<ellipse cx="75" cy="145" rx="49" ry="6" fill="#07131d"/>
<path d="M44 79Q10 65 25 91Q35 106 57 102M106 79Q140 65 125 91Q115 106 93 102" stroke="url(#brass)" stroke-width="6"/>
<path d="M47 87Q28 72 49 45Q47 60 60 63Q80 45 68 24Q97 40 91 64Q105 57 105 48Q122 78 98 89Z" fill="url(#fire)"><animateTransform attributeName="transform" type="translate" values="0 0;0 -4;0 0" dur=".8s" repeatCount="indefinite"/></path>
<g><animateTransform attributeName="transform" type="translate" values="65 19;75 30;75 98;75 98" dur="3s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.12;.55;.64;1" dur="3s" repeatCount="indefinite"/>
<g transform="rotate(-12)"><rect x="-23" y="-16" width="46" height="34" rx="5" fill="#e1f9fc"/><path d="M-22 -8H22" stroke="#638295" stroke-width="2"/><path d="M-6 0L6 12M6 0L-6 12" stroke="#d03c50" stroke-width="4"/></g></g>
<path d="M57 85Q66 78 66 60L77 73L88 54L95 85" fill="#fff39c"/>
<path d="M38 80H112Q108 111 80 115V130L101 140V145H49V140L70 130V115Q42 110 38 80" fill="url(#brass)"/><path d="M38 82H112M52 141H98" stroke="#ffefaf" stroke-width="5" stroke-linecap="round"/><path d="M75 89l7 8-7 9-7-9Z" fill="#0a796c"/>`));

function networkArt(){
  let spokes='',nodes='';
  const devices=[[100,79,'pc','Computer'],[320,56,'phone','Phone'],[540,79,'tv','Smart TV'],[100,294,'printer','Printer'],[320,326,'tablet','Tablet'],[540,294,'speaker','Speaker']];
  devices.forEach(([x,y,key,label],i)=>{
    const d='M320 191L'+x+' '+y;
    spokes+='<path d="'+d+'" stroke="#42787d" stroke-width="3"/><circle r="4" fill="#94f5ce"><animateMotion path="'+d+'" dur="2.5s" begin="-'+i*.31+'s" repeatCount="indefinite"/></circle>';
    nodes+=nodeArt(x,y,key,label);
  });
  return vector('0 0 640 405','Six devices share one wireless router on the main network',
    '<rect width="640" height="405" rx="22" fill="#0b1c28"/><circle cx="320" cy="191" r="116" stroke="#23424b" stroke-dasharray="3 7"/>'+spokes+nodes+
    '<circle cx="320" cy="191" r="72" fill="#133c39" stroke="#52a88d"/>'+icon('router',320,176,66)+caption(320,228,'Home router'));
}

function peacefulScene(){
  const mirrored=path=>'<g>'+path+'</g><g transform="scale(-1 1)">'+path+'</g>';
  let petals='';
  for(const angle of [-74,74,-52,52,-30,30,0])petals+='<path transform="rotate('+angle+' 0 290)" d="M0 290Q-50 242 0 181Q50 242 0 290" fill="url(#petal)" stroke="#a5e7c9" stroke-width="1.2"/>';
  return `<defs>
  <radialGradient id="aurora"><stop stop-color="#fce4a5"/><stop offset=".67" stop-color="#58bdac"/><stop offset="1" stop-color="#105054"/></radialGradient>
  <linearGradient id="petal" x2="0" y2="1"><stop stop-color="#beefd6"/><stop offset=".57" stop-color="#5cb99c"/><stop offset="1" stop-color="#237279"/></linearGradient>
  <linearGradient id="robe" x2=".8" y2=".8"><stop stop-color="#ffeba5"/><stop offset="1" stop-color="#ee8c45"/></linearGradient>
  <linearGradient id="peach" x2=".2" y2="1"><stop stop-color="#ffdfaf"/><stop offset="1" stop-color="#eea177"/></linearGradient></defs>
  <circle cy="173" r="117" fill="url(#aurora)"><animate attributeName="r" values="110;119;110" dur="6s" repeatCount="indefinite"/></circle>
  <circle cy="173" r="104" stroke="#fff4c2" opacity=".55"/>
  <ellipse cy="299" rx="110" ry="11" fill="#092d33"/>
  ${mirrored('<path d="M116 104l3 9 9 3-9 3-3 9-3-9-9-3 9-3zM86 62l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#ffedbd"/>')}
  ${petals}
  <g><animateTransform attributeName="transform" type="translate" values="0 1;0 -4;0 1" dur="6s" repeatCount="indefinite"/>
  <path d="M-35 221Q-39 159 -13 158H13Q39 159 35 221Z" fill="url(#robe)"/>
  <path d="M-11 145V163Q0 178 11 163V145" fill="#d58865"/>
  <circle cy="120" r="43" fill="#32263c"/>
  <path d="M-37 125Q-40 91 0 93Q40 91 37 125Q37 159 0 160Q-37 159-37 125" fill="url(#peach)"/>
  <path d="M-40 132Q-53 91-27 89Q1 65 28 91Q48 94 39 133L29 112Q0 116-16 104Q-29 117-36 117Z" fill="#35253b"/>
  ${mirrored('<circle cx="36" cy="133" r="6" fill="#f4b385"/><ellipse cx="24" cy="139" rx="7" ry="4" fill="#ef8d78"/><path d="M9 128q8 7 15 0" stroke="#41273b" stroke-width="3" stroke-linecap="round"/><path d="M11 121q7-3 13 0" stroke="#7b4c47" stroke-width="2" stroke-linecap="round"/>')}
  <path d="M-6 144q6 5 12 0" stroke="#964c46" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M-42 252Q-77 247-65 221Q-57 206-31 214L48 241Q54 264-42 252" fill="#293259"/>
  <path d="M-54 247Q-36 228 37 213Q73 205 66 237Q59 259-54 247" fill="#45507e"/>
  ${mirrored('<path d="M25 178Q40 207 58 211" stroke="#efa373" stroke-width="13" stroke-linecap="round"/><path d="M15 161Q32 155 44 189L26 199Z" fill="url(#robe)"/><path d="M54 212q15 5 21-4M62 207q-4-9-8-1" stroke="#ffd09a" stroke-width="6" stroke-linecap="round"/>')}
  </g>${mirrored('<path d="M0 296Q26 255 103 251Q75 300 0 296" fill="url(#petal)" stroke="#a1e5c6"/>')}
  <path d="M0 302Q-32 285 0 255Q32 285 0 302" fill="url(#petal)"/>`;
}

function closeRail(){
  document.body.classList.remove('railOpen');
  byId('menuOpen').setAttribute('aria-expanded','false');
  byId('railShade').hidden=true;
}
byId('menuOpen').onclick=()=>{
  document.body.classList.add('railOpen');
  byId('railShade').hidden=false;
  byId('menuOpen').setAttribute('aria-expanded','true');
  byId('rail').querySelector('button').focus();
};
byId('railShade').onclick=closeRail;
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeRail();});
byId('railAlerts').onclick=()=>byId('readAlerts').click();
byId('profileLink').onclick=()=>byId('avatar').click();
Object.assign(drawings,{
  home:'M4 4h9v9H4zM19 4h9v9h-9zM4 19h9v9H4zM19 19h9v9h-9z',
  bell:'M4 24h24l-3-5v-6a9 9 0 0 0-18 0v6zM13 28q3 4 6 0M16 2v2',
  stars:'M13 5Q13 16 2 18Q13 18 13 30Q14 18 25 18Q13 16 13 5M25 2v10m-5-5h10',
  moon:'M26 22A13 13 0 0 1 10 4a13 13 0 1 0 16 18Z',
  devices:'M16 24H3V5h24v5M8 28h8M11 24v4M20 13h10v16H20zM24 26h2',
  sliders:'M3 8h9m7 0h10M3 23h15m7 0h4M19 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M25 23a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  friends:'M15 10a5 5 0 1 1-10 0 5 5 0 1 1 10 0M2 27v-3a8 7 0 0 1 16 0v3zM20 6a5 5 0 1 1 0 9M22 18q8 0 8 9h-7',
  gps:'M28 16a12 12 0 1 1-24 0 12 12 0 1 1 24 0M16 1v7m0 16v7M1 16h7m16 0h7M20 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
});
for(const button of document.querySelectorAll('#rail>button')){
  const key=({overview:'home',adguard:'shield',vpn:'web',shepherd:'devices',adult:'lock',assistant:'stars',boundaries:'moon',apps:'sliders'})[button.dataset.page]||'bell';
  const art=vector('0 0 32 32','',icon(key,16,16,30,'currentColor'));
  art.setAttribute('aria-hidden','true');
  button.prepend(art);
}
const lockTypes={timed:['Time lock','clock'],geo:['Location lock','gps'],hasPartner:['Partner password','lock'],notifyPartners:['Accountability','friends']};
function safeguardChoices(){
  const active=filter.options||{}, prefs=readPreferences();
  if(filter.enabled)return {timed:active.timed!==false,geo:!!active.location,notifyPartners:active.notify!==false&&!!filter.people.length,hasPartner:filter.partner};
  return {timed:prefs.timed??(active.timed!==false),geo:!!prefs.location&&!!prefs.geo,
    notifyPartners:!!filter.people.length&&(prefs.notifyPartners??true),hasPartner:filter.password_ready&&(prefs.hasPartner??true)};
}
function drawSafeguards(){
  const selected=safeguardChoices();
  const host=byId('safetyTiles');
  host.replaceChildren();
  for(const [key,[label,art]] of Object.entries(lockTypes)){
    const on=!!selected[key],toggle=byId('arm'+key);
    toggle.setAttribute('aria-checked',String(on));
    toggle.disabled=filter.enabled;
    const tile=element('div','','safetyTile');
    tile.dataset.active=String(on);
    tile.append(vector('0 0 32 32',label,icon(art,16,16,29,'currentColor')),element('strong',label),
      element('span',!on?'Off':key==='geo'?'Preview':!filter.enabled?'Selected':key==='notifyPartners'&&filter.people.some(p=>p.email&&!filter.channels.email||p.phone&&!filter.channels.phone)?'Check delivery':'On'));
    host.append(tile);
    toggle.onclick=async()=>{
      if(filter.enabled)return;
      const missing=!on&&({geo:!readPreferences().location,notifyPartners:!filter.people.length,hasPartner:!filter.password_ready})[key];
      if(missing){
        toggle.animate([0,-6,6,-5,5,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:290});
        const note=toggle.closest('section').querySelector('[role=status],#delivery');
        note.textContent=({geo:'Save an unlock location first.',notifyPartners:'Add a partner first.',hasPartner:'Save a partner password first.'})[key];
        note.className='warn';return;
      }
      toggle.disabled=true;
      try{await saveFilter(filter.people,filter.start,filter.end,{selection:{[key]:!on}});
        set('switchFeedback',label+(!on?' selected for activation.':' off for the next activation.'));
      }catch(error){handleError(error);}
      finally{toggle.disabled=!!filter?.enabled;}
    };
  }
}
