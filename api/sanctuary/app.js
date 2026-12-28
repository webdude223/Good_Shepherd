'use strict';
// Route, parent navigation item, contextual action.
const routes={
  overview:['Overview','overview','Choose widgets','pick','sliders'],
  adguard:['Ad & tracker blocking','adguard','How it works','story:guard','book'],
  addresses:['Address activity','adguard','Back to protection','adguard','back'],
  vpn:['VPN','vpn','How a VPN works','story:vpn','book'],
  places:['VPN locations','vpn','How a VPN works','story:vpn','book'],
  lab:['Local VPN test','vpn','World locations','vpn','globe'],
  shepherd:['My devices','shepherd','Manage devices','manage','devices'],
  speed:['Speed test','speed','Internet plan','apps','sliders'],
  inbox:['Notifications','inbox','Alert settings','alertPrefs','sliders'],
  boundaries:['Internet boundaries','boundaries','How pauses work','story:limits','book'],
  review:['Review a pause','boundaries','Back to schedule','boundaries','back'],
  adult:['Adult content filter','adult','How it works','story:adult','book'],
  setup:['Filter setup','adult','Back to filter','adult','back'],
  assistant:['Assistant','assistant','How it works','story:ai','book'],
  help:['Help & terms','help','Ask a question','assistant','chat'],
  apps:['Settings','apps','Activity log','activity','history'],
  server:['Server details','apps','Network overview','overview','back'],
  activity:['Activity log','apps','Settings','apps','back']
};
const q=selector=>document.querySelector(selector);
const each=(selector,fn)=>document.querySelectorAll(selector).forEach(fn);
function glyph(name){
  const mark=element('i','','glyph g-'+name);
  mark.setAttribute('aria-hidden','true');
  return mark;
}
const navIcons=['grid','globe','link','devices','speed','bell','moon','sliders','spark','book','settings'];
each('#rail>button',(button,i)=>button.prepend(glyph(navIcons[i])));
each('[data-icon]',node=>node.prepend(glyph(node.dataset.icon)));
each('[data-view]',button=>button.onclick=()=>showPage(button.dataset.view));
each('.crook',mark=>{
  const logo=glyph('brand');
  logo.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path fill="#EC9751" d="M41 24A24 24 0 1 1 88 46L80.5 30Z"/>
  <path fill="currentColor" d="M16 3C9 15 3 41 4 65Q5 82 15.5 84L28 56Q27 21 16 3Z M20.5 85.4L46.5 30L68 76L54.5 78.2V68A8 8 0 0 0 38.5 68V81Z M53 31L77 35L94 72L73.5 75Z M4 96Q50 82 96 78V96Z"/>
</svg>`;
  mark.replaceWith(logo);
});
for(const [id,iconName] of Object.entries({topBell:'bell',logout:'lock',talk:'spark',guide:'book'})){
  const button=byId(id);
  if(['talk','guide'].includes(id)){
    button.setAttribute('aria-label',button.textContent);
    button.title=button.textContent;button.replaceChildren();
  }
  button.prepend(glyph(iconName));
}
byId('logout').setAttribute('aria-label','Lock this session');
byId('topBell').onclick=()=>showPage('inbox');
byId('serverDot').onclick=()=>showPage('server');
byId('myProfile').onclick=openAccount;
byId('checkAll').onclick=()=>refresh();
byId('showCatalog').onclick=()=>byId('catalog').scrollIntoView();
byId('serverApprovals').onclick=()=>{showPage('inbox');selectInbox('approvals');};
byId('alertPrefs').onclick=()=>{demoDevices=false;showPage('shepherd');byId('limits').scrollIntoView({block:'center'});};
const mode=byId('theme');
mode.value=localStorage.getItem('gs-appearance')==='dark'?'dark':'light';
mode.onchange=()=>{
  document.body.classList.toggle('night',mode.value==='dark');
  localStorage.setItem('gs-appearance',mode.value);
};
mode.onchange();
byId('server').append(q('.tools'));
function routeScreen(name){
  if(name==='review'){pauseReview();if(household)verifyBlocks();}
  const [title,parent,label,target,iconName]=routes[name];
  for(const key of Object.keys(routes))byId(key).hidden=key!==name;
  each('[data-page]',b=>{
    if(b.dataset.page===parent)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
  set('pageTitle',title);
  document.title=title+' · Good Shepherd';
  const actionButton=byId('topAction');
  actionButton.replaceChildren(glyph(iconName),label);
  actionButton.onclick=()=>{
    if(routes[target])showPage(target);
    else if(target.startsWith('story:'))helpStory(target.slice(6));
    else if(target==='manage')q('#shepherd a').click();
    else byId(target).click();
  };
  if(name==='inbox')selectInbox(inboxTab);
  else {
    byId('notifications').append(byId('alerts'));
    byId('approvals').append(byId('queue'));
    byId('alerts').hidden=byId('queue').hidden=false;
  }
  if(name==='vpn'||name==='places')drawWorld();
  if(name==='setup')byId('reviewActivation').disabled=true;
  if(name==='shepherd'&&demoDevices)demoDevices=false;
  if(name==='assistant'&&!drawer.hidden)toggleDrawer(false);
  if(name!=='speed'&&speedTask)cancelSpeed();
  if(name!=='adult'&&name!=='setup')stopLookup();
  if(name!=='vpn'&&name!=='places')selectedCity=null;
  if(location.hash!=='#'+name)window.history.pushState(null,'','#'+name);
  byId('pageTitle').tabIndex=-1;
  byId('pageTitle').focus({preventScroll:true});
}
function startHome(){
  window.history.replaceState(null,'',location.pathname+location.search+'#overview');
  routeScreen('overview');
}
window.addEventListener('popstate',()=>{
  if(!byId('login').hidden||!toolView.hidden)return;
  const next=location.hash.slice(1);
  if(Object.hasOwn(routes,next)&&page!==next)showPage(next);
});
function showProfile(profile){
  set('greeting',profile.first||profile.name?'Welcome home, '+(profile.first||profile.name.split(' ')[0])+'.':'Welcome home.');
  each('.planDisplay',node=>node.textContent=profile.plan?profile.plan+' Mbps':'Plan not set');
}
function checkedSystem(data,failed){
  set('serverDot',failed.length?'Check server':'Local server');
  byId('serverDot').classList.toggle('fault',!!failed.length);
  set('checkedAt','Checked '+timestamp(Date.now()));

}
function checksFailed(){
  set('serverDot','Server unavailable');byId('serverDot').classList.add('fault');
  set('headline','Checks unavailable');set('health','Last readings may be out of date.');
  set('services','Unable to check services. Try again.');set('aiState','Status unavailable');
  set('inventory','Unavailable');set('alertCount','Unavailable');
  inboxState(null);set('alerts','Alerts unavailable.');set('queue','Approvals unavailable.');
}
let inboxTab='notifications',lastHistory=null;
function inboxState(history){
  lastHistory=history;
  const known=Array.isArray(history?.alerts)&&Array.isArray(history?.approvals);
  const n=known?history.alerts.length:null,m=known?history.approvals.length:null;
  set('showAlerts','Open alerts · '+(n??'—'));set('showApprovals','Approvals · '+(m??'—'));
  byId('topBell').setAttribute('aria-label',known?'Notifications, '+n+' alerts, '+m+' approvals':'Notifications unavailable');
  byId('topBell').classList.toggle('pending',!!(n||m));
  byId('railAlerts').setAttribute('aria-label',known?'Notifications, '+n+' alerts, '+m+' approvals':'Notifications unavailable');
  if(!known)set('aiSummary','Activity unavailable');
  if(page==='inbox')selectInbox(inboxTab);
}
function selectInbox(tab){
  inboxTab=tab;
  const empty=lastHistory?.alerts?.length===0&&lastHistory?.approvals?.length===0;
  byId('inboxEmpty').hidden=!empty;
  byId('records').hidden=empty;
  byId('records').append(byId('alerts'),byId('queue'));
  byId('alerts').hidden=tab!=='notifications';byId('queue').hidden=tab!=='approvals';
  byId('showAlerts').setAttribute('aria-pressed',String(tab==='notifications'));
  byId('showApprovals').setAttribute('aria-pressed',String(tab==='approvals'));
  updateContext();
}
byId('showAlerts').onclick=()=>selectInbox('notifications');
byId('showApprovals').onclick=()=>selectInbox('approvals');
byId('newChat').onclick=async()=>{
  if(byId('ask').inert)return;
  if(!byId('answer').children.length||await promptChoice('Start a new chat?','This clears the visible conversation. The AI log and pending approvals stay available.')){
    byId('answer').replaceChildren();subPage('chat');
  }
};
function sendQuick(text){
  if(!text||byId('ask').inert)return;
  if(drawer.hidden)toggleDrawer(true);
  ask(text);
}
byId('quickAsk').onsubmit=e=>{e.preventDefault();const field=q('#quickAsk input');sendQuick(field.value.trim());field.value='';};
byId('suggestion').onclick=()=>sendQuick('Is everything working?');
const asCount=n=>Number.isFinite(n)?n.toLocaleString():'—';
function webUnavailable(){
  set('homeStatus','Ad blocking status unavailable. Good Shepherd’s browsing VPN is off.');
  for(const id of ['homeStats','dnsTotals','frequent','popular','denied','threatCounts'])set(id,'Connect AdGuard to see activity.');
  set('reportPeriod','Unavailable');set('dnsPeriod','Unavailable');
  action(byId('dnsTotals'),'Retry',()=>loadStats(false));
}
function webReport(data,caption){
  const stats=data.stats;
  const total=stats.num_dns_queries,blocked=stats.num_blocked_filtering;
  const valid=Number.isFinite(total)&&Number.isFinite(blocked)&&blocked>=0&&blocked<=total;
  const allowed=valid?total-blocked:null;
  const ratio=valid&&total>0?blocked/total:null;
  const percent=ratio===null?'—':(ratio*100).toFixed(1)+'%';
  const period=stats.dns_queries?.length===24&&stats.time_units==='hours'?'Last 24 hours':caption;
  set('reportPeriod',period);set('dnsPeriod',period);
  const state=data.protection===false||data.filtering===false?'off':data.protection&&data.filtering?'on':'unconfirmed';
  set('homeStatus','Ad blocking is '+state+'. Your Good Shepherd VPN is off.');
  const ring=element('div','','ring');
  ring.append(vector('0 0 168 168',percent+' blocked by rules','<circle cx="84" cy="84" r="75" stroke="#e2e4d1" stroke-width="16"/><circle transform="rotate(-90 84 84)" cx="84" cy="84" r="75" fill="none" stroke="currentColor" stroke-width="16" pathLength="100" stroke-dasharray="'+(ratio??0)*100+' 100"/>'));
  const center=element('div','');center.append(element('b',percent),element('span','blocked by rules'));ring.append(center);
  const list=element('div','','figures');
  for(const [title,n] of [['Address requests',total],['Blocked by rules',blocked],['Allowed¹',allowed]]){
    const line=element('div',title,'line');line.append(element('b',asCount(n)));list.append(line);
  }
  byId('homeStats').replaceChildren(ring,list);
  q('[data-widget="AdGuard"] .foot span').textContent='¹ Outside rule blocks. Other filters may apply.';
  const bar=element('progress','');bar.max=total||1;bar.value=valid?blocked:0;bar.setAttribute('aria-label','Share blocked by rules');
  const main=element('div','','number');main.append(element('strong',asCount(blocked)),' of '+asCount(total)+' requests blocked by rules');
  byId('dnsTotals').replaceChildren(main,bar,element('p',percent+' blocked by rules · '+asCount(allowed)+' outside those rules'));
  set('threatCounts','Known threats  '+asCount(stats.num_replaced_safebrowsing)+'   ·   Adult-site matches  '+asCount(stats.num_replaced_parental));
  const sorted=items=>(Array.isArray(items)?items:[]).flatMap(item=>Object.entries(item||{})).filter(([,n])=>Number.isFinite(n)).sort((a,b)=>b[1]-a[1]);
  const top=sorted(stats.top_queried_domains),denied=sorted(stats.top_blocked_domains);
  const max=Math.max(1,top[0]?.[1]||0,denied[0]?.[1]||0);
  for(const [id,items] of [['popular',top],['denied',denied],['frequent',denied.slice(0,5)]]){
    set(id,items.length?'':(id==='popular'?stats.top_queried_domains:stats.top_blocked_domains)?'No addresses recorded.':'Addresses unavailable.');
    for(const [host,n] of items){
      const entry=row(id,host);entry.append(element('b',asCount(n)));
      if(id!=='frequent'){
        const scale=element('progress','');scale.max=max;scale.value=n;scale.setAttribute('aria-label',host);entry.append(scale);
      }
    }
  }
}

// Illustrative endpoints never call lab/start or change network settings.
const cities=[
 ['London','United Kingdom','london',49,27],['Tokyo','Japan','tokyo',88,38],
 ['Vancouver','Canada','vancouver',16,29],['Sydney','Australia','sydney',91,77],
 ['Cape Town','South Africa','cape-town',54,77],['Rio de Janeiro','Brazil','rio',37,71]
];
let selectedCity=null;
function picture(key){
  const img=new Image();img.src='/sanctuary/Art/'+key+'.png';img.className='picture';img.alt='';return img;
}
function previewCity(city){
  selectedCity=city;
  showPage('vpn');
}
function cityTile(city){
  const tile=element('button','','city');
  const label=element('div','');label.append(element('h2',city[0]),element('span',city[1]));
  tile.append(picture(city[2]),label,glyph('arrow'));
  tile.disabled=city===selectedCity;
  tile.onclick=()=>previewCity(city);return tile;
}
function drawWorld(){
  const profile=household?.profile;
  const map=byId('atlasMap');
  const world=new Image();world.src='/sanctuary/Art/world.svg';world.alt='World map of example locations';
  map.replaceChildren(world);
  if(profile?.lat!=null&&profile.lon!=null){
    const x=(profile.lon+180)/3.6,y=(84-profile.lat)/1.68;
    const pin=element('span','My home','homePin');pin.style.left=x+'%';pin.style.top=Math.max(3,Math.min(96,y))+'%';map.append(pin);
    if(selectedCity){
      const [,,,u,v]=selectedCity;
      map.append(vector('0 0 100 100','Example route only','<path d="M'+x+' '+y+' Q'+(x+u)/2+' '+Math.min(y,v)*.1+' '+u+' '+v+'" stroke="currentColor" stroke-width=".6" stroke-dasharray="1.2 .7"/>'));
      map.querySelector('svg').setAttribute('preserveAspectRatio','none');
    }
  }
  for(const city of cities){
    const pin=element('button','','cityPin');
    pin.setAttribute('aria-label','Preview '+city[0]);pin.style.left=city[3]+'%';pin.style.top=city[4]+'%';
    pin.setAttribute('aria-pressed',String(city===selectedCity));pin.onclick=()=>previewCity(city);map.append(pin);
  }
  const panel=byId('destination');
  set('routeTitle',selectedCity?'Example VPN route':'Choose a VPN location');
  panel.replaceChildren(picture(selectedCity?.[2]||'tunnel'),element('span',selectedCity?'Preview only · VPN off':'VPN off','chip caution'),
    element('h2',selectedCity?selectedCity[0]+', '+selectedCity[1]:'At home'),
    element('p',selectedCity?'This illustration does not change your browsing route.':'This Mac is using its regular connection. Remote locations aren’t available yet.'));
  action(panel,selectedCity?'Exit preview':'Choose a location',()=>selectedCity?previewCity(null):showPage('places'));
  panel.querySelector('button').className='primary';
  action(panel,'View local test',()=>showPage('lab'));
  set('quickTitle',selectedCity?'Other locations':'Quick connections');
  byId('quickCities').replaceChildren(...cities.filter(c=>c!==selectedCity).slice(0,3).map(cityTile));
  byId('placesGrid').replaceChildren(...cities.map(cityTile));
}
let speedTask=null,speedStatus=null,speedVersion=0;
function speedDial(reading,plan){
  const max=Math.max(1,plan||100,Math.ceil(reading||0));
  const angle=(reading||0)/max*Math.PI;
  const x=245-201*Math.cos(angle),y=231-201*Math.sin(angle);
  let ticks='';
  for(let n=0;n<=40;n++)ticks+='<path transform="rotate('+4.5*n+' 245 231)" d="M62 231h'+(n%5?6:13)+'" stroke="currentColor" opacity=".38" stroke-width="2"/>';
  const arc='M44 231 A201 201 0 0 1 446 231';
  const dial=vector('0 0 490 272','Download from 0 to '+max+' Mbps',
    '<path d="'+arc+'" stroke="#dfe6d5" stroke-width="24" stroke-linecap="round"/>'+ticks+
    '<path d="'+arc+'" stroke="currentColor" stroke-width="24" stroke-linecap="round" pathLength="100" stroke-dasharray="'+100*(reading||0)/max+' 100"/>'+
    '<circle cx="'+x+'" cy="'+y+'" r="14" fill="#fffef9" stroke="currentColor" stroke-width="3"/><circle cx="'+x+'" cy="'+y+'" r="7" fill="#ec9751"/>'+
    '<text x="44" y="265" fill="currentColor">0</text><text x="446" y="265" fill="currentColor" text-anchor="middle">'+max+'</text>');
  const number=element('div','','readout');number.append(element('b',reading==null?'—':reading.toFixed(1)),'Mbps');
  dial.className='art speedDial';dial.append(number);return dial;
}
const speedHost=byId('speedFlow');
function speedReady(error=''){
  const hero=element('section','','feature race');
  const lead=element('div','');
  if(error)lead.append(element('span','Test interrupted','chip caution'));
  lead.append(element('h2',error?'We lost the connection.':'How fast is your internet?'),
    element('p',error||'Check the connection from your home server to the internet and compare it with your plan.'));
  const run=element('button',error?'Try again':'Start speed test','primary');
  run.onclick=()=>error?loadSpeed():runSpeed(false);
  run.disabled=!error&&(!speedStatus?.worker||!!speedStatus.busy||testing);
  const sample=element('button','See sample results');sample.onclick=()=>runSpeed(true);
  lead.append(run,sample,element('p','Apple’s test sends and receives data on the server Mac. It may briefly slow other devices and use significant data.','note'));
  if(run.disabled)action(lead,'Check again',loadSpeed);
  if(run.disabled)lead.append(element('p',speedStatus?.busy?'A test is running. Check again shortly.':'Connect the Mac helper with Open Server.command to enable testing.','warn'));
  hero.append(lead,picture('hare'));
  const lower=element('div','','grid two');
  const measures=element('section','');measures.append(element('h2',error?'A few things to check':'What we’ll measure'));
  const items=error?[['wifi','Check the connection','Try opening another website.'],['server','Check the server','Verify that the local helper is running.'],['refresh','Retry','Check the helper again before testing.']]:
    [['download','Download','How fast you receive files and videos · Mbps'],['upload','Upload','How fast you send photos and files · Mbps'],['clock','Response time','Internet delay in ms isn’t reported by this helper.']];
  for(const [key,title,info] of items){
    const line=element('div','','item');const label=element('div',title);label.append(element('span',info,'tag'));line.append(glyph(key),label);measures.append(line);
  }
  const summary=element('section','','sage');
  summary.append(element('b','Your internet plan'),element('h2',household?.profile.plan?household.profile.plan+' Mbps':'Plan not set'),
    element('p','The download speed on your bill. Wi-Fi, other traffic and the time of day can change the result.'));
  action(summary,'Edit plan speed',()=>showPage('apps'));
  const last=speedStatus?.speeds?.internet;
  if(last?.down)action(summary,'View last result',()=>speedReading(last,false,false));
  lower.append(measures,summary);speedHost.replaceChildren(hero,lower);
}
async function loadSpeed(){
  if(speedTask)return;
  const version=++speedVersion;
  speedStatus=null;speedReady();
  try{
    const status=await api('lab');
    if(version!==speedVersion||page!=='speed')return;
    speedStatus=status;speedReady();
    loadHistory().catch(handleError);
  }catch(error){if(version===speedVersion)speedReady(error.message);}
}
function speedReading(result,sample,running){
  const plan=sample?180:household?.profile.plan,down=result?.down;
  const comparison=down!=null&&plan?Math.round(100*down/plan)+'% of '+(sample?'the example':'your')+' '+plan+' Mbps plan · '+Math.abs(plan-down).toFixed(1)+' Mbps '+(down>plan?'above':'below'):'';
  const top=element('div','','grid two'),card=element('section','','reading'),side=element('section','','sage');
  const head=element('div','','line');
  head.append(element('h2',running?'Testing download speed':'Download speed'),element('span',sample?(running?'Sample in progress':'Sample results'):running?'In progress':'Measured','chip'));
  card.append(head,speedDial(down,plan),element('p',running?(sample?'Simulated transfer':'Waiting for the final Mac reading. Live estimates include other traffic.'):comparison));
  if(running){
    action(card,sample?'Cancel sample':'Cancel view',cancelSpeed);
    if(sample)action(card,'See sample results',finishSample);
    else card.append(element('p','Closing this view stops updates. The server will finish and save its test.','note'));
  }else{
    action(card,sample?'Return to speed test':'Run another test',()=>loadSpeed());
    if(result.measured)card.append(element('p',timestamp(result.measured)));
  }
  side.append(picture('hare'),element('h2',running?'What’s happening?':'How does that compare?'),element('p',running?'Measuring downloads and uploads.':comparison||'Add your plan in Settings to compare speeds.'),element('p',sample?'Fictional example. Your saved plan and results are unchanged.':'Measured on the home server Mac. The local VPN test is separate.'));
  if(!running)action(side,'View internet plan',()=>showPage('apps'));
  top.append(card,side);
  const bottom=element('div','','grid three');
  for(const [name,value,explain] of [['Upload speed',result?.up!=null?result.up.toFixed(1)+' Mbps':'Waiting','Sending files and photos'],['Response time',sample?'18 ms':'Unavailable',sample?'Example internet response':'Local VPN timing is separate.'],['Tested from',sample?'Example server':'Home server','This is separate from your phone’s Wi-Fi speed.']]){
    const tile=element('section','');tile.append(element('b',name),element('h2',value),element('p',explain));bottom.append(tile);
  }
  speedHost.replaceChildren(top,bottom);
  set('speedLive',(sample?'Sample. ':'')+(running?'Testing. ':'Test complete. ')+(down!=null?down.toFixed(1)+' Mbps download. ':'')+(running?'':comparison));
}
function finishSample(){
  if(!speedTask?.sample)return;
  speedTask=null;speedReading({down:169.2,up:21.4},true,false);
}
function cancelSpeed(){
  const sample=speedTask?.sample;
  speedTask=null;speedVersion++;
  set('speedLive',sample?'Sample cancelled.':'Display cancelled. The Mac test continues.');
  if(!sample)speedStatus=null;
  speedReady();
}
async function runSpeed(sample){
  if(speedTask||(!sample&&testing))return;
  if(!sample&&!await promptChoice('Start speed test?','Apple’s network test runs on the server Mac. It can use significant data. The helper cannot stop a test once it starts.'))return;
  const task=speedTask={sample};speedVersion++;
  const before=speedStatus?.speeds?.internet?.measured;
  speedReading(sample?{down:124.8}:null,sample,true);
  if(sample){setTimeout(()=>{if(task===speedTask)finishSample();},3800);return;}
  try{
    await api('lab/internet',{});
    for(let i=0;i<160&&task===speedTask;i++){
      const status=await api('lab');
      if(task!==speedTask)return;
      if(!status.busy){
        const result=status.speeds.internet;
        if(!result?.down||result.measured===before)throw Error('No new reading. Check the Mac helper and try again.');
        speedStatus=status;speedTask=null;speedReading(result,false,false);
        loadHistory().catch(handleError);return;
      }
      if(status.sample?.kind==='internet'&&Number.isFinite(status.sample.down)){
        const dial=q('#speedFlow .speedDial');
        dial.replaceWith(speedDial(status.sample.down,household?.profile.plan));
        set('speedLive','Measuring download. '+status.sample.down.toFixed(1)+' Mbps.');
      }
      await new Promise(resolve=>setTimeout(resolve,400));
    }
    if(task===speedTask)throw Error('The test timed out. Check the Mac helper.');
  }catch(error){if(task===speedTask){speedTask=null;speedReady(error.message);set('speedLive',error.message);}}
}
byId('speed').prepend(element('div','','srOnly'));
q('#speed .srOnly').id='speedLive';byId('speedLive').setAttribute('role','status');

// Device names are presentation labels only. Keep the inventory's profile IDs.
function groupName(name){return ({Primary:'Household',Guest:'Guests','Internet of Things':'Smart home'})[name]||name;}
function groupIcon(name){return ({Primary:'home',Guest:'group','Internet of Things':'wifi',Restricted:'ban',Archived:'archive'})[name];}
function directoryState(data){
  const count=data.devices.length;
  set('deviceHeading',demoDevices?'Device examples':count?'Your saved devices':'Add your first device');
  set('deviceText',demoDevices?'Fictional profiles and activity. No changes will be saved.':'Give each device a familiar name and choose its group.');
  set('savedCount',demoDevices?'Sample only':count+' saved');
  byId('addDevice').disabled=demoDevices;
  byId('limits').closest('section').hidden=demoDevices;
  byId('devicePower').closest('section').hidden=demoDevices;
  set('monitorState',household?.active?'Monitoring is on':'Monitoring is off');
  byId('shepherd').classList.toggle('sampleMode',demoDevices);
}
const register=byId('registerDevice');
function deviceValid(){
  const ip=byId('deviceIP').value.trim();
  let valid=false;
  try{
    if(ip.includes(':'))valid=/^[a-f0-9:]+$/i.test(ip)&&!['[::]','[::1]'].includes(new URL('http://['+ip+']/').hostname)&&!/^ff/i.test(ip);
    else valid=/^\d+\.\d+\.\d+\.\d+$/.test(ip)&&new URL('http://'+ip).hostname===ip&&!/^(127\.|0\.0\.0\.0$|2[23]\d\.)/.test(ip);
  }catch{}
  byId('storeDevice').disabled=!valid||!byId('friendlyName').value.trim();
}
register.oninput=deviceValid;
byId('addDevice').onclick=()=>{
  register.reset();set('deviceError','');set('discovery','');deviceValid();byId('deviceDialog').showModal();
};
byId('cancelDevice').onclick=()=>byId('deviceDialog').close();
byId('discover').onclick=async()=>{
  if(!await promptChoice('Check recent activity?','Collect a 15-minute AdGuard sample. This can record activity and create alerts.'))return;
  try{
    const sample=await guardRead('monitor');
    const clients=sample.clients.filter(c=>c.address&&!c.name);
    set('discovery',clients.length?'Recent lookups · not live connections':'No new devices found.');
    for(const c of clients)action(byId('discovery'),c.address,()=>{byId('deviceIP').value=c.address;deviceValid();});
  }catch(error){set('discovery',error.message);}
};
register.onsubmit=async e=>{
  e.preventDefault();
  const profile=byId('deviceGroup').value;
  register.inert=true;
  try{
    const result=await fetch('/guard/devices',{method:'POST',headers:{'Content-Type':'application/json','X-DS':'dashboard',...(agh?{Authorization:agh}:{})},
      body:JSON.stringify({name:byId('friendlyName').value.trim(),address:byId('deviceIP').value.trim(),profile,internet:profile!=='Restricted',lan:profile==='Trusted'})});
    if(!result.ok)throw Error((await result.json()).detail||'Check your device details.');
    byId('deviceDialog').close();await loadDevices();
  }catch(error){set('deviceError',error.message);}
  finally{register.inert=false;}
};
let pauseReport=null, lastVerifiedCount=null;
function pauseState(result){
  pauseReport=result;
  if(result)lastVerifiedCount=result.count;
  set('activeTotal',result?.count??(lastVerifiedCount===null?'—':lastVerifiedCount+' (last checked)'));set('selectedTotal',result?.planned??'—');
  set('boundaryCount',result?result.planned+' selected':'Unavailable');
  set('draftLabel',!result?'Unavailable':result.matches?'Saved':'Draft');
  byId('reviewBtn').disabled=!result;
  if(page==='review')pauseReview();
}
function pauseReview(){
  const current=new Set(pauseReport?.active),draft=new Set(pauseReport?.selected);
  set('reviewTitle','Review '+(pauseReport?.planned??'—')+' selected sites');
  set('reviewStatus',pauseReport?pauseReport.count+' manual blocks in AdGuard. Your changes are pending until confirmed.':'Unable to verify the current rules. Return to your draft and retry.');
  set('reviewTable','');
  const remaining=new Set([...current,...draft]);
  const groups=Object.keys(household?.catalog||{}).map(name=>[name,household.catalog[name]]);
  for(const [label,domains] of [...groups,['Other websites',[...remaining]]]){
    const items=domains.filter(host=>remaining.delete(host));
    if(!items.length)continue;
    const details=element('details','');
    const count=set=>items.filter(site=>set.has(site)).length;
    details.append(element('summary',label+' · '+count(current)+' → '+count(draft)));
    for(const item of items)details.append(element('p',(current.has(item)?draft.has(item)?'Keep':'Remove':'Add')+' · '+item));
    byId('reviewTable').append(details);
  }
  byId('confirmSync').disabled=!pauseReport||pauseReport.matches;
}
byId('reviewBtn').onclick=()=>showPage('review');
byId('confirmSync').onclick=()=>byId('applyBlocks').click();
const siteForm=byId('site');
let firstSchedule;
function durationLabel(start,finish){
  const n=(finish-start+1440)%1440;
  return (Math.floor(n/60)?Math.floor(n/60)+' hr ':'')+(n%60?n%60+' min ':'')+(start>finish?'overnight':'');
}
function previewHours(items){
  firstSchedule=items.find(item=>!item.allowance);
  const {start,finish,host}=firstSchedule||{start:1320,finish:420,host:'Example'};
  const length=(finish-start+1440)%1440;
  set('scheduleText',host+' · '+clock(start)+' to '+clock(finish)+' · Preview only. Nothing changes automatically.');
  const track=element('div','','hours'),span=element('div',durationLabel(start,finish));
  span.style.width=length/14.4+'%';span.style.left=(1440-length)/28.8+'%';track.append(span);
  byId('timeline').replaceChildren(track);
}
function scheduleEditor(item=firstSchedule){
  siteForm.reset();byId('host').value=item?.host||'';
  byId('durationRule').checked=!!item?.allowance;
  if(!item?.allowance)q('#site [value=schedule]').checked=true;
  byId('from').value=clock(item?.start??1320);byId('until').value=clock(item?.finish??420);
  byId('allowMinutes').value=item?.allowance||30;
  siteForm.onchange();timelineCopy();byId('scheduleDialog').showModal();
}
function timelineCopy(){
  const start=minutes('from'),end=minutes('until');
  set('schedulePreview',byId('durationRule').checked?'Daily allowance · Preview only':start===end?'Choose two different times.':durationLabel(start,end)+' · Preview only');
}
siteForm.addEventListener('input',timelineCopy);
byId('editSchedule').onclick=()=>scheduleEditor();
function filterDisplay(state){
  set('contactCount',state.people.length+' of 12 contacts');
  set('zoneLabel',state.zone);
  set('timeLabel',clock(state.start)+' – '+clock(state.end));
  set('timeNote',state.enabled&&state.options?.timed!==false?'Time lock active '+daySummary(state.options||{}):'Saved hours only apply when the time lock is enabled.');
  byId('reviewActivation').disabled=state.enabled;
  set('reviewActivation',state.enabled?'Filter is on':'Review activation');
}
byId('contactLink').onclick=()=>{showPage('setup');byId('person').closest('section').scrollIntoView();};
byId('reviewActivation').onclick=()=>{if(filter&&!filter.enabled)setupLocks();};
function practiceOnly(){
  const host=byId('fiction');host.replaceChildren(element('h3','Sample contacts'));
  for(const name of ['Jamie','Riley','Taylor']){
    const btn=element('button',name,'route');
    btn.onclick=()=>{
      for(const sibling of host.querySelectorAll('button'))sibling.setAttribute('aria-pressed',String(sibling===btn));
      set('practiceMsg','Hi '+name+', the adult filter was turned off in this example. You’re seeing this because you’re a trusted contact.');
    };
    host.append(btn);
  }
  host.querySelector('button').click();byId('practiceDialog').showModal();
}
byId('practice').onclick=byId('tryPractice').onclick=practiceOnly;
byId('termSearch').oninput=e=>{
  const word=e.target.value.trim().toLowerCase();
  let visible=0;
  each('#terms details',d=>{d.hidden=!d.textContent.toLowerCase().includes(word);if(!d.hidden)visible++;});
  set('termCount',visible?'':'No matching terms. Try a shorter word.');
};
const tutorials=['guard','vpn','limits'];
function helpStory(key){
  if(key==='ai'){
    const example=element('div','','exampleChat');
    example.append(element('p','Why were 226 requests blocked?','question'),
      element('p','In this example, AdGuard stopped 226 of 501 address requests. One website may try to load the same tracker many times, so this doesn’t mean you visited 226 unsafe sites.','reply'),
      element('p','Where can I see what was blocked?','question'),
      element('p','Open Ads & trackers, then Address activity. Most blocked shows which addresses were stopped most often.','reply'));
    openStory('Example conversation',example,['Fictional activity. This example stays out of your chat and activity log.']);
    return;
  }
  if(key==='adult'){
    explainLocks();
    const quote=byId('verse').cloneNode(true);quote.removeAttribute('id');quote.hidden=false;
    byId('scene').append(element('h3','Personal reminder'),quote);
    return;
  }
  const [title,draw,...copy]=stories[key];
  if(!tutorials.includes(key)){openStory(title,draw(),copy);return;}
  const graphic=key==='limits'?picture('night'):draw();
  openStory(title,graphic,copy);
  const index=tutorials.indexOf(key);
  const bar=element('div','','line guideSteps');
  action(bar,'← '+['Pauses','DNS','VPN'][index],()=>helpStory(tutorials[(index+2)%3]));
  bar.append(element('span','Example '+(index+1)+' of 3'));
  action(bar,['Next · VPN','Next · Pauses','Review DNS'][index]+' →',()=>helpStory(tutorials[(index+1)%3]));
  byId('scene').append(bar);
  bar.lastChild.focus({preventScroll:true});
  byId('story').scrollTop=0;
}
each('[data-story]:not([data-story="speed"])',btn=>btn.onclick=()=>helpStory(btn.dataset.story));
each('dialog',dialog=>{
  const h=dialog.querySelector('h2');
  if(h){if(!h.id)h.id=dialog.id+'Title';dialog.setAttribute('aria-labelledby',h.id);}
});
