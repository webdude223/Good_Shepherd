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
for (const id of ['profileForm','planForm','site','windowForm','person','adultSite','lockForm']) {
  const form=byId(id);
  let status=form.querySelector('[role=status]') || form.querySelector('#personNote');
  if (!status) {status=element('p','');form.append(status);}
  status.setAttribute('role','status');
  form.addEventListener('input',()=>dirty(id));
  form.addEventListener('reset',()=>saved(id,''));
}

function viewAccount(open) {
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
  set('accountName',p.name);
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
  if (point) {
    const canvas=document.createElement('canvas');
    canvas.width=480; canvas.height=160; canvas.className='pinMap';
    canvas.setAttribute('aria-label','Regional map centered on '+location);
    box.append(canvas);
    drawPinMap(canvas,point).catch(()=>canvas.remove());
  }
}
async function drawPinMap(canvas,[lon,lat]){
  if (!coastlines) coastlines=await (await fetch('/server/land.json')).json();
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#335361';
  const scale=12/Math.max(0.4,Math.cos(lat*Math.PI/180));
  for (const ring of coastlines){
    ctx.beginPath();
    for (const [x,y] of ring) ctx.lineTo(240+(x-lon)*12,80+(lat-y)*scale);
    ctx.fill();
  }
  ctx.fillStyle='#ffffff18';
  for(let i=0;i<480;i+=40){ctx.fillRect(i,0,1,160);ctx.fillRect(0,i,480,1);}
  for (const [radius,color] of [[19,'#5affe233'],[8,'white'],[5,'#089776']]){
    ctx.beginPath();ctx.arc(240,80,radius,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  }
}
byId('geoAddress').oninput=()=>{geoPointDraft=null;place('geoMap',byId('geoAddress').value,null);};
byId('geoPin').onclick=()=>pinHere(point=>{
  geoPointDraft=point;
  byId('geoAddress').value=point[1].toFixed(5)+', '+point[0].toFixed(5);
  place('geoMap',byId('geoAddress').value,point);dirty('lockForm');
},()=>set('geoMap','Location unavailable. Enter an address instead.'));
byId('reviewLocks').onclick=()=>setupLocks(true);
function setupLocks(preview=false) {
  const modal=byId('locks');
  modal.querySelector('h2').textContent=preview?'Preview safeguards':'Turn on adult content filtering';
  modal.querySelector('p').textContent=preview?'Practice only. Nothing here changes your active safeguards or sends messages. Use sample passwords only.':'Choose the safeguards you want. Once enabled, these choices stay locked until protection is turned off.';
  modal.querySelector('.primary').hidden=preview;
  byId('managePeople').hidden=preview;
  set('cancelLocks',preview?'Close preview':'Cancel');
  const o=filter.options||{};
  resetPasswords();
  byId('timed').checked=o.timed!==false;
  byId('lockFrom').value=byId('start').value;
  byId('lockUntil').value=byId('end').value;
  byId('repeat').value=o.days?.length<7?'weekly':'daily';
  for (const box of byId('weekdays').querySelectorAll('input')) box.checked=o.days?o.days.includes(+box.value):+box.value===0;
  showDayChoices();
  set('lockZone',filter.zone);
  byId('geo').checked=!!o.location;
  byId('geoAddress').value=o.location||'';
  geoPointDraft=o.lat!=null?[o.lon,o.lat]:null;
  place('geoMap',o.location,geoPointDraft);
  byId('notifyPartners').checked=filter.people.length>0 && o.notify!==false;
  set('recipientList',filter.people.length?'Changes in both directions notify '+filter.people.map(p=>p.name||p.email||p.phone).join(', ')+' by their configured email or text channels. See delivery availability before confirming.':'Add at least one trusted partner before choosing notifications.');
  byId('hasPartner').checked=!!o.partner;
  switches.forEach(expandLock);
  saved('lockForm',preview?'Preview only. No changes will be saved.':'Review your choices before enabling protection.');
  byId('locks').showModal();
}
byId('cancelLocks').onclick=()=>byId('locks').close();
byId('locks').onclose=resetPasswords;
byId('managePeople').onclick=()=>{byId('locks').close();byId('add').scrollIntoView({block:'center'});};
byId('lockForm').onsubmit=async e=>{
  e.preventDefault();
  if (filter.enabled || byId('locks').querySelector('.primary').hidden) return;
  const fail=message=>saved('lockForm',message,true);
  const timed=byId('timed').checked;
  const o={timed,start:timed?minutes('lockFrom'):filter.start,end:timed?minutes('lockUntil'):filter.end,
    days:!timed||byId('repeat').value==='daily'?[0,1,2,3,4,5,6]:[...byId('weekdays').querySelectorAll(':checked')].map(b=>+b.value),
    notify:byId('notifyPartners').checked,partner:byId('hasPartner').checked,
    location:byId('geo').checked?byId('geoAddress').value.trim():''};
  if(!o.days.length||o.start===o.end)return fail('Choose different times and at least one day.');
  if(byId('geo').checked&&!o.location)return fail('Enter an address for the mobile preview.');
  if(o.location && geoPointDraft) [o.lon,o.lat]=geoPointDraft;
  if(o.notify&&!filter.people.length)return fail('Add a trusted partner first.');
  if(o.partner&&byId('partnerNew').value!==byId('partnerRepeat').value)return fail('The two passwords do not match.');
  const button=e.submitter;
  button.disabled=true;
  try {await switchFilter(o,o.partner?byId('partnerNew').value:'');} finally {button.disabled=false;}
};
function showLocks(){
  byId('reviewLocks').hidden=!filter.enabled;
  const o=filter.options||{};
  set('currentLocks',filter.enabled?lockSummary({...o,timed:o.timed!==false,start:filter.start,end:filter.end,partner:filter.partner})+
    (o.notify!==false && filter.people.length?' Notifications selected.':' Notifications off.'):'Choose your safeguards when you turn on protection.');
  place('savedLocation',o.location,o.lat!=null?[o.lon,o.lat]:null);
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
    if (calm) {
      art+='<circle cy="157" r="101" fill="#194a43"><animate attributeName="r" values="95;109;95" dur="5s" repeatCount="indefinite"/></circle>';
      for (let i=-3;i<=3;i++) art+=`<path d="M0 303Q-80 231 0 189Q80 231 0 303" transform="rotate(${i*25} 0 303)" fill="${i%2?'#55bca2':'#85d6a4'}" stroke="#194a43" stroke-width="3"/>`;
    }
    art+='<path d="M-62 247 Q-50 159 0 167 Q50 159 62 247Z" fill="'+(calm?'#f9c479':'#a499f4')+'"/>'+
      '<circle cy="128" r="48" fill="'+skin+'"/><path d="M-47 135Q-66 76-22 72Q28 42 51 95L47 125L27 98Q-7 118-17 101L-44 115Z" fill="#392332"/>'+
      '<g transform="translate(0 134)">'+(calm?'<path d="M-27 0q10 12 20 0M7 0q10 12 20 0M-9 16q9 11 18 0" stroke="#392332" stroke-width="4" stroke-linecap="round"/>':eyes)+'</g>';
    if (calm) {
      art+='<path d="M-43 205L-85 248M43 205L85 248" stroke="#e7aa7c" stroke-linecap="round" stroke-width="18"/><path d="M-72 258Q0 276 72 258M-62 254Q0 234 62 254" stroke="#40527f" stroke-width="26" stroke-linecap="round"/>';
    } else {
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
  guide:'Open illustrated definitions for the terms used in Good Shepherd.',
  refresh:'Get the latest readings for this panel without reloading the browser or signing out.',
  logout:'End this session and clear the owner key from this tab. You will need it again to unlock.',
  pick:'Pick the cards that appear on Overview in this browser.',
  talk:'Open a conversation alongside the current page. Your question includes its panel name.',
  sample:'Read the last 15 minutes of AdGuard activity. At most one sample is saved per minute.',
  requests:'Show or hide up to 25 recent address lookups reported by AdGuard.',
  setPlan:'Enter your advertised download speed in server settings to compare with measured speeds.',
  locate:'Temporarily center the map on this device. This does not change your VPN or saved network pin.',
  internetTest:'Run an Apple network test on the Mac. The live gauge includes other traffic on the interface. The final result comes from the test.',
  tunnelTest:'Measure four transfers through the local WireGuard tunnel. This does not measure a remote VPN connection.',
  daily:'Run Apple’s internet test about once every 24 hours when the Mac and helper are running. This can use significant data.',
  watch:'During service checks the server tries Cloudflare, then Google if needed, to identify possible internet dropouts.',
  sampleSpeeds:'Switch between example readings and your saved test history. Your measurements are never overwritten.',
  toggle:'Choose safeguards when turning on protection. Turning off requires the selected checks and two confirmations.',
  practice:'Run the activation animation using example contacts. No changes or messages are sent.',
  add:'Enter a trusted partner’s email, phone number or both. Existing contacts are locked while filtering is on.',
  applyBlocks:'Replace Good Shepherd’s website rules in AdGuard with the current selections. This affects devices using AdGuard. Automatic scheduling is a preview.',
  readAlerts:'See active alerts. Acknowledging marks them seen. Resolving marks them handled.',
  networkPin:'Store coordinates with your account for the VPN map. Use this while at the network location. Your IP alone does not provide a precise street location.',
  clearPin:'Remove saved coordinates on the next account save. Your written address is kept.',
  geoPin:'Save this location as a proposed mobile unlock location. No location check is enforced yet.',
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
  const name=button.textContent.trim();
  info.setAttribute('aria-label','About '+name);
  info.append(vector('0 0 24 24','Information','<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v5m0-9v.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>'));
  info.onclick=()=>{
    set('helpHeading',button.textContent.trim()||name);set('helpBody',copy);
    byId('helpBox').showModal();
  };
  button.before(holder);holder.append(button,info);
}
for (const [key,text] of Object.entries(hints)) addHelp(byId(key),text);
for (const button of document.querySelectorAll('[data-mode]')) addHelp(button,{
  block:'Include every scheduled site and all sites selected in groups. Sync with AdGuard to activate.',
  allow:'Remove Good Shepherd’s manual website blocks after syncing. Adult filtering and independent rules stay in place.',
  normal:'Restore individual switches. The time windows preview what would be blocked. Sync sends the selected group blocks only.'
}[button.dataset.mode]);
for (const [id,copy] of Object.entries({adultSite:'Add a block immediately. Removal is locked until protection is off.',
  site:'Save the site and hours for previews. Insta block all includes these websites when synced.',
  planForm:'Compare the download speed on your bill to results shown under VPN.',
  profileForm:'Save your contact details, picture and network location on this server. This does not add you to any notification list.',
  windowForm:'The time window is in your server’s time zone. Recurring days are chosen when activating the filter.'}))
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
