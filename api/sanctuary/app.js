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
const navIcons=['grid','shieldcheck','link','devices','speed','bell','moon','leaf','spark','book','settings'];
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
for(const [key,label] of [['light','Light'],['dark','Dark'],['system','Follow system']]){
  const tile=element('label','','themeTile '+key);
  const preview=element('span','','themePreview');
  preview.setAttribute('aria-hidden','true');
  for(const tone of (key==='system'?['light','dark']:[key])){
    const mock=element('span','','mock '+tone);
    mock.append(element('i',''),picture(tone==='light'?'cabin':'night'),element('b',''));
    preview.append(mock);
  }
  const option=element('input','');option.type='radio';option.name='appearance';option.value=key;
  option.onchange=()=>{localStorage.setItem('gs-appearance',key);applyAppearance();};
  const name=element('span',label);name.prepend(option);
  tile.append(preview,name);byId('theme').append(tile);
}
applyAppearance();
byId('server').append(q('.tools'));
function routeScreen(name){
  byId('v2Panel').hidden=true;byId('topAction').hidden=false;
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
    else if(target==='manage')openDirectory();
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
  if(name!=='shepherd')pendingDeviceView='';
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
  if(page==='vpn')drawWorld();
  set('greeting',profile.first||profile.name?'Welcome home, '+(profile.first||profile.name.split(' ')[0])+'.':'Welcome home.');
  each('.planDisplay',node=>node.textContent=profile.plan?profile.plan+' Mbps':'Plan not set');
}
const homeNotice={};
function refreshGreeting(){
  const {server,ads,alerts,approvals}=homeNotice;
  const [message,label,route]=server?['A local service needs attention.','Check services','server']:
    ads==='off'?['Ad blocking is off.','Review protection','adguard']:
    ads&&ads!=='on'?['We couldn’t confirm ad blocking.','Check protection','adguard']:
    alerts?['You have '+alerts+' open alert'+(alerts===1?'':'s')+'.','Review alerts','inbox']:
    approvals?['A change is waiting for your approval.','Review changes','inbox']:
    ['','',''];
  byId('homeStatus').hidden=byId('homeAction').hidden=!route;
  set('homeStatus',message);set('homeAction',label);
  byId('homeAction').onclick=()=>{showPage(route);if(route==='inbox')selectInbox(alerts?'notifications':'approvals');};
}
function checkedSystem(data,failed){
  homeNotice.server=failed.length>0;refreshGreeting();
  set('serverDot',failed.length?'Check server':'Local server');
  byId('serverDot').classList.toggle('fault',!!failed.length);
  set('checkedAt','Checked '+timestamp(Date.now()));

}
function checksFailed(){
  homeNotice.server=true;refreshGreeting();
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
  homeNotice.alerts=n;homeNotice.approvals=m;refreshGreeting();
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
byId('freshSample').onclick=async()=>{
  if(!await promptChoice('Collect a fresh sample?','Check the last 15 minutes of activity. This can save a sample and create alerts.',false,'Collect sample'))return;
  showPage('addresses');
  byId('sample').scrollIntoView({block:'center'});
  byId('sample').click();
};
const asCount=n=>Number.isFinite(n)?n.toLocaleString():'—';
function webUnavailable(){
  homeNotice.ads='unavailable';refreshGreeting();
  for(const id of ['homeStats','dnsTotals','frequent','popular','denied','threatCounts'])set(id,'Connect AdGuard to see activity.');
  each('.addressPeriod',label=>label.textContent='Unavailable');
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
  each('.addressPeriod',label=>label.textContent=period);
  set('reportPeriod',period);set('dnsPeriod',period);
  const state=data.protection===false||data.filtering===false?'off':data.protection&&data.filtering?'on':'unconfirmed';
  homeNotice.ads=state;refreshGreeting();
  const ring=element('div','','ring');
  ring.append(vector('0 0 168 168',percent+' blocked by rules','<circle cx="84" cy="84" r="75" stroke="#e2e4d1" stroke-width="16"/><circle transform="rotate(-90 84 84)" cx="84" cy="84" r="75" fill="none" stroke="currentColor" stroke-width="16" pathLength="100" stroke-dasharray="'+(ratio??0)*100+' 100"/>'));
  const center=element('div','');center.append(element('b',percent),element('span','blocked by rules'));ring.append(center);
  const list=element('div','','figures');
  for(const [title,n] of [['Address requests',total],['Blocked by rules',blocked],['Allowed¹',allowed]]){
    const line=element('div',title,'line');line.append(element('b',asCount(n)));list.append(line);
  }
  byId('homeStats').replaceChildren(ring,list);
  q('[data-widget="AdGuard"] .foot span').textContent='¹ Outside rule blocks. Other filters may apply.';
  const main=element('div','','number');
  main.append(element('strong',asCount(blocked)),' of '+asCount(total)+' requests blocked');
  const bar=element('div','','shareBar');
  bar.setAttribute('aria-hidden','true');
  if(ratio!==null){
    const fill=element('span','');
    fill.style.width=100*ratio+'%';
    if(ratio>0&&ratio<1)fill.className='partial';
    bar.append(fill);
  }else bar.classList.add('empty');
  const legend=element('div','','dnsLegend');
  for(const [title,value] of [['Blocked by rules',percent],['Allowed',asCount(allowed)+' requests']]){
    const key=element('div','');
    key.append(element('b',title),element('span',value));
    legend.append(key);
  }
  byId('dnsTotals').replaceChildren(main,bar,legend);
  const counts=byId('threatCounts');
  counts.replaceChildren();
  for(const [iconName,title,count] of [['shield','Known threats blocked',stats.num_replaced_safebrowsing],['leaf','Adult sites blocked',stats.num_replaced_parental]]){
    const item=element('div','');
    item.append(glyph(iconName),title,element('b',asCount(count)));
    counts.append(item);
  }
  if(stats.num_replaced_parental||stats.num_replaced_safebrowsing){
    legend.append(element('small','Allowed counts requests outside these rules. Other filters may still block them.'));
  }
  const sorted=items=>(Array.isArray(items)?items:[]).flatMap(item=>Object.entries(item||{})).filter(([,n])=>Number.isFinite(n)).sort((a,b)=>b[1]-a[1]);
  const top=sorted(stats.top_queried_domains),denied=sorted(stats.top_blocked_domains);
  const max=Math.max(1,top[0]?.[1]||0,denied[0]?.[1]||0);
  for(const [id,items] of [['popular',top],['denied',denied],['frequent',denied.slice(0,5)]]){
    set(id,items.length?'':(id==='popular'?stats.top_queried_domains:stats.top_blocked_domains)?'No addresses recorded.':'Addresses unavailable.');
    for(const [host,n] of items){
      const entry=row(id,host);
      if(id==='frequent')entry.prepend(glyph('ban'));
      entry.append(element('b',asCount(n)+(id==='frequent'?(n===1?' time':' times'):'')));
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
  if(page==='vpn')drawWorld();
  else showPage('vpn');
}
function cityTile(city){
  const tile=element('button','','city');
  const label=element('div','');label.append(element('h2',city[0]),element('span',city[1]));
  tile.append(picture(city[2]),label,glyph('arrow'));
  tile.disabled=city===selectedCity;
  tile.onclick=()=>previewCity(city);return tile;
}
// Small offline gazetteer for city-only addresses. Never transmit an address on page load.
function approximateHome(address){
  const normalized=(address||'').toLowerCase().replace(/[^a-z]+/g,' ').trim();
  const centers=[
    ['Houston','TX','Texas',-95.37,29.76],['Dallas','TX','Texas',-96.8,32.78],
    ['Austin','TX','Texas',-97.74,30.27],['San Antonio','TX','Texas',-98.49,29.42],
    ['Miami','FL','Florida',-80.19,25.76],['Winchester','VA','Virginia',-78.16,39.18],
    ['New York','NY','New York',-74.01,40.71],['Chicago','IL','Illinois',-87.63,41.88],
    ['Seattle','WA','Washington',-122.33,47.61],['San Francisco','CA','California',-122.42,37.77],
    ['Los Angeles','CA','California',-118.24,34.05],['Denver','CO','Colorado',-104.99,39.74]
  ];
  for(const [label,abbr,state,lon,lat] of centers){
    if([abbr,state].some(region=>(' '+normalized+' ').includes((' '+label+' '+region+' ').toLowerCase())))
      return {label,point:[lon,lat]};
  }
}
function drawWorld(){
  const profile=household?.profile;
  const map=byId('atlasMap');
  const world=new Image();world.src='/sanctuary/Art/world.svg';world.alt='World map of example locations';
  map.replaceChildren(world);
  const exact=homeCoordinates();
  // City-only account entries are illustrative and never used for distance checks.
  const city=approximateHome(profile?.address);
  const point=exact||city?.point;
  if(point){
    const x=(point[0]+180)/3.6,y=(84-point[1])/1.68;
    const pin=element('span','','homePin');pin.setAttribute('role','img');pin.setAttribute('aria-label',exact?'Home':'Home near '+city.label);pin.prepend(glyph('home'));pin.style.left=x+'%';pin.style.top=Math.max(3,Math.min(96,y))+'%';map.append(pin);
    if(selectedCity){
      const [,,,u,v]=selectedCity;
      map.append(vector('0 0 100 100','Example route only','<path d="M'+x+' '+y+' Q'+(x+u)/2+' '+Math.min(y,v)*.1+' '+u+' '+v+'" stroke="currentColor" stroke-width=".6" stroke-dasharray="1.2 .7"/>'));
      map.querySelector('.art svg').setAttribute('preserveAspectRatio','none');
    }
  }
  for(const city of cities){
    const pin=element('button','','cityPin');
    pin.setAttribute('aria-label','Preview '+city[0]);pin.style.left=city[3]+'%';pin.style.top=city[4]+'%';
    pin.setAttribute('aria-pressed',String(city===selectedCity));pin.onclick=()=>{previewCity(city);map.querySelector('[aria-pressed=true]').focus({preventScroll:true});};map.append(pin);
  }
  const panel=byId('destination');
  set('routeTitle',selectedCity?'Example VPN route':'Choose a VPN location');
  panel.replaceChildren(picture(selectedCity?.[2]||'tunnel'),element('span',selectedCity?'Preview only · VPN off':'VPN off','chip caution'),
    element('h2',selectedCity?selectedCity[0]+', '+selectedCity[1]:'At home'),
    element('p',selectedCity?'This illustration does not change your browsing route.':'This Mac is using its regular connection. Remote locations aren’t available yet.'));
  if(!point)action(panel,'Set home pin in Account settings',openAccount);
  if(selectedCity)action(panel,'Clear selection',()=>previewCity(null));
  const test=element('div','','vpnSide');
  const control=element('button','','primary');control.id='sidePower';
  control.onclick=()=>byId('vpnPower').click();
  const message=element('small','','tag');message.id='sideState';message.role='status';
  test.append(element('b','Local VPN test'),message,control);
  panel.append(test);
  updateSidePower();
  action(panel,'Connection details',vpnDetails);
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
    [['download','Download','How fast you receive files and videos.'],['upload','Upload','How fast you send photos and files.'],['timer','Response time','How long a signal takes to go there and back.']];
  for(const [key,title,info] of items){
    const line=element('div','','item');const label=element('div',title);label.append(element('span',info,'tag'));line.append(medal(key),label);if(!error)line.append(element('small',key==='timer'?'ms':'Mbps'));measures.append(line);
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
  side.classList.add('speedSteps');
  if(running&&sample)head.lastChild.classList.add('caution');
  side.append(picture('hare'),element('h2','What’s happening?'));
  const steps=[
    ['Checking response time',sample?'18 ms':'Unavailable'],
    ['Measuring downloads',running?'':down!=null?down.toFixed(1)+' Mbps':'Unavailable'],
    ['Measuring uploads',running?'':result?.up!=null?result.up.toFixed(1)+' Mbps':'Unavailable']
  ];
  steps.forEach(([title,value],index)=>{
    const state=value==='Unavailable'?'missing':value?'done':index===1||!sample?'current':'waiting';
    const item=element('div','','speedStep '+state);
    item.append(state==='done'?medal('check'):element('span',state==='missing'?'–':String(index+1),'medal'),element('span',title),element('small',value));
    side.append(item);
  });
  if(!sample)side.append(element('small','The Mac reports both speeds together. Internet response time isn’t available.'));
  top.append(card,side);
  const bottom=element('div','','grid three');
  for(const [name,value,explain] of [['Upload speed',result?.up!=null?result.up.toFixed(1)+' Mbps':'Waiting','Sending files and photos'],['Response time',sample?'18 ms':'Unavailable',sample?'Example internet response':'Local VPN timing is separate.'],['Tested from',sample?'Example server':'Home server','This is separate from your phone’s Wi-Fi speed.']]){
    const tile=element('section','');const label=element('b',name);label.prepend(medal(['upload','timer','server'][bottom.children.length]));tile.append(label,element('h2',value),element('p',explain));bottom.append(tile);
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
function groupIcon(name){return ({Primary:'home',Guest:'group','Internet of Things':'tv',Restricted:'ban',Archived:'archive'})[name];}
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
function medal(name){
  const badge=element('span','','medal');badge.append(glyph(name));return badge;
}
const recentIP=byId('recentIP');
recentIP.onchange=()=>{
  const manual=recentIP.value==='manual';
  byId('manualIP').hidden=!manual;
  byId('deviceIP').value=manual?'':recentIP.value;
  deviceValid();
};
byId('deviceExample').onclick=()=>{byId('deviceDialog').close();byId('demoToggle').click();};
for(const [id,icon] of [['addDevice','plus'],['discover','refresh'],['deviceExample','play']])byId(id).append(glyph(icon));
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
  register.reset();recentIP.length=2;recentIP.options[0].text='Check for devices first';recentIP.onchange();set('deviceError','');set('discovery','No devices found yet');deviceValid();byId('deviceDialog').showModal();
};
byId('cancelDevice').onclick=()=>byId('deviceDialog').close();
byId('discover').onclick=async()=>{
  if(!await promptChoice('Check recent activity?','Collect a 15-minute AdGuard sample. This can record activity and create alerts.'))return;
  try{
    const sample=await guardRead('monitor');
    const clients=sample.clients.filter(c=>c.address&&!c.name);
    set('discovery',clients.length?'Recent lookups · not live connections':'No new devices found.');
    recentIP.length=2;
    recentIP.options[0].text=clients.length?'Choose a device':'No recent devices';
    for(const c of clients)recentIP.add(new Option(c.address,c.address));
    recentIP.selectedIndex=0;recentIP.onchange();
  }catch(error){set('discovery',error.message);}
};
register.onsubmit=async e=>{
  e.preventDefault();
  const profile=byId('deviceGroup').value;
  const duplicate=deviceData?.devices.find(d=>d.address===byId('deviceIP').value.trim());
  if(duplicate){
    set('deviceError','This address is already saved. ');
    byId('deviceError').append(vBtn('View '+duplicate.name,()=>{byId('deviceDialog').close();deviceProfile(duplicate);}));
    return;
  }
  register.inert=true;
  try{
    const result=await fetch('/guard/devices',{method:'POST',headers:{'Content-Type':'application/json','X-DS':'dashboard',...(agh?{Authorization:agh}:{})},
      body:JSON.stringify({name:byId('friendlyName').value.trim(),address:byId('deviceIP').value.trim(),profile,internet:profile!=='Restricted',lan:profile==='Trusted'})});
    if(!result.ok)throw Error((await result.json()).detail||'Check your device details.');
    byId('deviceDialog').close();await loadDevices();if(!byId('v2Panel').hidden)openDirectory(false);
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
  set('reviewStatus',pauseReport?pauseReport.count+' manual blocks in AdGuard. '+(pauseReport.matches?'Settings saved.':'Your changes are pending until confirmed.'):'Unable to verify the current rules. Return to your draft and retry.');
  set('reviewTable','');
  const remaining=new Set([...current,...draft]);
  const groups=Object.entries((groupDraft||household)?.catalog||{});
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
  const {start,finish,host}=firstSchedule||{};
  set('scheduleText',!firstSchedule?'No hours set. Choose a website and preview its nightly pause.':host+' · '+friendlyTime(start)+' to '+friendlyTime(finish)+' · These hours don’t start or stop a block automatically.');
  drawHours('timeline',start,finish);
  drawHours('blackoutTimeline');
}
function drawHours(id,start,finish){
  const track=element('div','','timeTrack'),axis=element('div','','timeAxis');
  const offset=(start+360)%1440,length=(finish-start+1440)%1440;
  track.append(glyph('sun'));
  ['6 PM','Midnight','6 AM','Noon','6 PM'].forEach(t=>axis.append(element('span',t)));
  byId(id).replaceChildren(track,axis);
  if(!Number.isFinite(length)||!length){
    track.classList.add('unset');return;
  }
  const end=offset+length;
  const parts=end<=1440?[[offset,end]]:[[offset,1440],[0,end-1440]];
  const widest=parts.reduce((a,b)=>a[1]-a[0]>=b[1]-b[0]?a:b);
  for(const part of parts){
    const [a,b]=part,bar=element('div','','timeSpan');
    bar.style.left=a/14.4+'%';bar.style.width=(b-a)/14.4+'%';
    if(part===widest&&b-a>=330){
      bar.append(glyph(start>finish?'moon':'clock'),element('span',durationLabel(start,finish)));
    }
    track.append(bar);
  }
  for(const [time,mark] of [[start,offset],[finish,end>1440?end-1440:end]]){
    const dot=element('span','','timeMark');
    dot.style.left=mark/14.4+'%';
    if(length>=180&&length<=1260)dot.append(element('b',friendlyTime(time)));
    track.append(dot);
  }

}
previewHours([]);
function scheduleEditor(item=firstSchedule){
  siteForm.reset();byId('host').value=item?.host||'';
  byId('durationRule').checked=!!item?.allowance;
  if(!item?.allowance)q('#site [value=schedule]').checked=true;
  byId('from').value=item&&!item.allowance?clock(item.start):'';byId('until').value=item&&!item.allowance?clock(item.finish):'';
  byId('allowMinutes').value=item?.allowance||30;
  siteForm.onchange();timelineCopy();byId('scheduleDialog').showModal();
}
function timelineCopy(){
  const start=minutes('from'),end=minutes('until');
  const duration=byId('durationRule').checked;
  const valid=Number.isFinite(start+end)&&start!==end;
  const title=duration?'Daily allowance':valid?durationLabel(start,end):'Choose start and end times';
  byId('schedulePreview').replaceChildren(element('h2',title),element('p',duration?(byId('allowMinutes').value||'0')+' minutes per day':valid?friendlyTime(start)+' to '+friendlyTime(end):''),element('span','Preview only','chip caution'));
}
siteForm.addEventListener('input',timelineCopy);
byId('editSchedule').onclick=()=>scheduleEditor();
function filterDisplay(state){
  set('contactCount',state.people.length>5?'Existing contacts · '+state.people.length:state.people.length+' of 5 contacts');
  set('zoneLabel',state.zone.split('/').pop().replaceAll('_',' ')+' time');
  const hours=friendlyTime(state.start)+' to '+friendlyTime(state.end);
  set('timeLabel',hours);
  set('setupStatus',state.enabled?'Filter on':'Filter off');
  set('lockHours','Allow the filter to turn off only from '+hours+' ('+byId('zoneLabel').textContent+').');
  set('contactSummary',state.people.length?state.people.length+' contact'+(state.people.length===1?'':'s')+' saved':'No contacts selected');
  set('timeNote',state.enabled&&state.options?.timed!==false?'Time lock active '+daySummary(state.options||{}):'These hours only apply when you turn on the time lock.');
  set('editHours',state.enabled?'View hours':'Edit hours');
  set('contactLink','Manage contacts');
  set('contactHint',state.enabled?'You can add contacts. Existing contacts stay locked while protection is on.':state.people.length+' of 5 contacts saved.');
  byId('editSafeguards').hidden=state.enabled;
  const list=byId('domainRows'),show=byId('viewBlocklist');
  const updateList=()=>{
    show.setAttribute('aria-expanded',String(!list.hidden));
    show.textContent=(list.hidden?'View blocklist':'Hide blocklist')+' ('+(state.domains?.length||0)+')';
  };
  updateList();
  show.onclick=()=>{list.hidden=!list.hidden;updateList();};
  byId('reviewActivation').disabled=state.enabled;
  set('reviewActivation',state.enabled?'Filter is on':'Review activation →');
}
function openEditor(id){
  showPage('setup');
  const panel=byId(id).closest('details');
  panel.open=true;panel.scrollIntoView({block:'center'});
}
const contactManager=byId('contactManager'),contactParent=contactManager.parentElement;
byId('contactLink').onclick=()=>{
  if(!filter)return;
  const dialog=byId('contactsDialog');
  dialog.append(contactManager);
  dialog.showModal();
  if(!filter.people.length)byId('add').click();
};
byId('contactsDialog').onclose=()=>{
  byId('discard').click();
  contactParent.append(contactManager);
};
byId('editHours').onclick=()=>openEditor('windowForm');
byId('reviewActivation').onclick=()=>{if(filter&&!filter.enabled)setupLocks();};
function practiceOnly(){
  const modal=byId('practiceDialog'),host=byId('fiction');
  const owner=household?.profile?.name?.trim().replace(/\s+/g,' ');
  host.replaceChildren();
  for(const name of ['Jamie','Riley','Taylor']){
    const btn=element('button','');
    const badge=element('span',name[0],'contactBadge');
    badge.setAttribute('aria-hidden','true');
    btn.append(badge,name,glyph('check'));
    btn.onclick=()=>{
      for(const sibling of host.querySelectorAll('button'))sibling.setAttribute('aria-pressed',String(sibling===btn));
      set('practiceTo','To '+name);
      set('practiceTime',new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}));
      const partner=owner&&owner!=='Owner'?' '+owner:'';
      set('practiceMsg','Hi '+name+', this is Good Shepherd. This is a notification that your accountability partner'+partner+' has turned off their adult content filter.');
    };
    host.append(btn);
  }
  modal.querySelector('.closeX').onclick=()=>modal.close();
  host.querySelector('button').click();
  modal.showModal();
}
byId('practice').onclick=practiceOnly;
byId('tryPractice').onclick=()=>{
  const dialog=byId('deliveryTest'),select=byId('testRecipient'),send=byId('sendTest');
  const choices=[],revision=filter?.revision;
  select.replaceChildren();
  for(const [index,person] of (filter?.people||[]).entries()){
    for(const channel of ['email','phone']){
      if(!person[channel])continue;
      select.add(new Option([person.name,channel==='email'?'Email':'SMS',person[channel]].filter(Boolean).join(' · ')));
      choices.push({index,channel,revision});
    }
  }
  byId('cancelTest').onclick=dialog.querySelector('.closeX').onclick=()=>dialog.close();
  let version=0;
  dialog.onclose=()=>{version++;select.replaceChildren();set('testPreview','');};
  select.onchange=async()=>{
    const current=++version,choice=choices[select.selectedIndex];
    send.disabled=true;
    set('testPreview','');
    set('testStatus',choice?'Loading message…':'Add a partner in Manage contacts first.');
    if(!choice)return;
    try{
      const preview=await filterAPI('/test-message',{...choice,confirm:false});
      if(current!==version)return;
      set('testPreview',preview.message);
      set('testStatus',preview.ready?'Ready to send one message.':(choice.channel==='email'?'Email':'SMS')+' delivery isn’t configured on this server.');
      send.disabled=!preview.ready;
    }catch(e){if(current===version)set('testStatus',e.message);}
  };
  send.onclick=async()=>{
    const current=version,choice=choices[select.selectedIndex];
    if(!await promptChoice('Send a real test?',select.selectedOptions[0].text+' will receive this message now.',false,'Yes, send test'))return;
    send.disabled=select.disabled=true;
    set('testStatus','Sending…');
    try{
      await filterAPI('/test-message',{...choice,confirm:true});
      if(current===version)set('testStatus','Accepted by the provider. Ask your partner to confirm receipt.');
    }catch(e){if(current===version){set('testStatus',e.message);send.disabled=false;}}
    finally{if(current===version)select.disabled=false;}
  };
  select.disabled=!choices.length;
  dialog.showModal();select.onchange();
};
const tutorials=['guard','vpn','limits'];
function helpStory(key){
  if(key==='guard'){
    const guide=byId('dnsGuide').content.firstElementChild.cloneNode(true);
    guide.querySelectorAll('[data-icon]').forEach(node=>node.prepend(glyph(node.dataset.icon)));
    guide.querySelector('button').onclick=()=>helpStory('vpn');
    openStory('How does AdGuard filter a page?',guide,[]);
    q('#story .closeX').focus({preventScroll:true});
    return;
  }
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

function friendlyTime(minutes){
  const h=Math.floor(minutes/60),m=minutes%60;
  return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h<12?' AM':' PM');
}
for(const modal of [byId('story'),byId('lookup'),byId('contactsDialog'),byId('scheduleDialog')]){
  modal.querySelector('.closeX').onclick=()=>modal.close();
  modal.addEventListener('click',e=>{
    if(e.target!==modal||(modal.id==='story'&&!modal.querySelector('.dnsExample')))return;
    const r=modal.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
  });
}
byId('cancelPreview').onclick=()=>byId('scheduleDialog').close();
