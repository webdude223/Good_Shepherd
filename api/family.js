'use strict';
let household;
let demoDevices = false;
let profileLoaded = false;
let adultActive = false;
let guardOn;
let statsRequest = 0, changingGuard=false;
let testing = false;

function light(pageName,state,description) {
  const tab = document.querySelector('[data-page="' + pageName + '"]');
  const label = {on:'On',off:'Off',attention:'Needs attention'}[state];
  tab.dataset.state = state;
  tab.title = label + ' · ' + description;
  tab.setAttribute('aria-description',tab.title);
}
for (const id of ['adguard','vpn','adult','assistant','boundaries','shepherd']) light(id,'attention','Waiting for status');
function serviceLights(services) {
  const vpn = services.vpn_lab;
  light('vpn',vpn === 'disabled' ? 'off' : vpn === 'connected' ? 'on' : 'attention','WireGuard test tunnel');
  light('assistant',services.inference === 'ready' ? 'on' : services.inference === 'disabled' ? 'off' : 'attention','Local AI');
}
function handleError(error) { set('notice',error.message); }
function openAccount() {
  viewAccount(true);
}
byId('editProfile').onclick = openAccount;

async function portrait(file) {
  if (file.size > 5000000) throw Error('Choose a photo under 5 MB.');
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 100;
  const size = Math.min(image.width,image.height);
  canvas.getContext('2d').drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,100,100);
  image.close();
  return canvas.toDataURL('image/jpeg',0.8);
}
async function loadHousehold() {
  household = await api('household');
  const {profile,active,groups,override,sites} = household;
  light('shepherd',active ? 'on' : 'off','Device activity recording');
  byId('devicePower').replaceChildren(active?'Pause monitoring':'Start monitoring',glyph(active?'pause':'play'));
  const configured = override !== 'allow' && (groups.length || (override === 'normal' && sites));
  light('boundaries',configured ? 'attention' : 'off',configured ? 'Preview only · enforcement pending' : 'No active restrictions');
  if (page !== 'boundaries') verifyBlocks();
  if (!profileLoaded) initializeProfile(profile);
  showProfile(profile);
}
byId('devicePower').onclick = async ()=>{
  if (!household) return;
  try {
    await api('monitoring',{enabled:!household.active});
    await loadHousehold();
    set('notice',household.active ? 'Device activity recording resumed.' : 'New device records and DNS alerts paused. Existing history is still available.');
  } catch (error) { handleError(error); }
};

byId('guide').onclick = () => showPage('help');

function terminal(on,ready,count,protectedDNS) {
  const panel = byId('terminal');
  const active = on && protectedDNS;
  panel.replaceChildren(
    element('span','> TIME LOCK ........ ' + (on && filter.options?.timed!==false ? 'ENABLED ✓' : 'OFF'),on && filter.options?.timed!==false ? 'ok':'off'),
    element('span','> PARTNER PASSWORD . ' + (on && filter.partner?'REQUIRED':'OFF'),on && filter.partner?'ok':'off'),
    element('span','> ACCOUNTABILITY ... ' + (!count ? 'NO CONTACTS' : !ready ? 'SETUP NEEDED' : active ? 'CONFIGURED ✓' : 'FILTER OFF'),
      !on || !count ? 'off' : active && ready ? 'ok' : 'warn'),
    element('span','> LOCATION LOCK .... '+(filter.preferences?.location?'SET · PREVIEW ONLY':'NOT SET'),'warn'));
  byId('filterState').className = !on ? 'off' : active ? 'ok' : 'warn';
}
function protectionButton(){
  const button=byId('guardPower');
  button.disabled=changingGuard||typeof guardOn!=='boolean';
  button.setAttribute('aria-busy',String(changingGuard));
  button.replaceChildren(changingGuard?'Saving…':guardOn==null?'Unavailable':guardOn?'Pause blocking':'Resume blocking',glyph(guardOn?'pause':'play'));
}
async function loadStats(quiet,confirmChange=false) {
  if(changingGuard&&!confirmChange)return;
  const request = ++statsRequest;
  try {
    const data = await guardRead('status',quiet);
    if (request !== statsRequest) return;
    data.stats ||= {};
    data.controls ||= {};
    guardOn = data.protection;
    adultActive=data.controls.adult===true;
    guardMessage();
    byId('adguard').classList.toggle('guardOff',guardOn===false);
    byId('chartDemo').hidden = true;
    light('adguard',guardOn === false ? 'off' : guardOn && data.filtering ? 'on' : 'attention','AdGuard protection');
    light('adult',data.controls.adult === false ? 'off' : data.controls.adult && guardOn ? 'on' : 'attention','Adult filter');
    set('adultTitle',data.controls.adult === false ? 'Filter off' : data.controls.adult && guardOn ? 'Filter on' : 'Check protection');
    if (['adguard','addresses'].includes(page)) byId('connect').hidden = true;
    byId('guardPower').setAttribute('aria-checked',String(guardOn === true));
    set('guardLabel',guardOn === true ? (data.filtering===false?'Rules are off':'Blocking is on') : guardOn === false ? 'Blocking is off' : 'Status unknown');
    protectionButton();
    set('protection',guardOn ? 'Protection on' : guardOn === false ? 'Protection off' : 'Status unavailable');
    set('dnsTitle','Website requests');
    const count = data.stats.dns_queries?.length || 0;
    const caption = count && data.stats.time_units ? count + ' ' + data.stats.time_units + ' · AdGuard reporting period' : 'AdGuard reporting period';
    dnsDisplay('dnsStats',data.stats,caption);
    webReport(data,caption);
    updateRuleControls(data);
  } catch (error) {
    if (request !== statsRequest) return;
    light('adguard','attention','Connect AdGuard to check protection');
    guardOn = null;
    byId('adguard').classList.remove('guardOff');
    webUnavailable();
    updateRuleControls(null);
    set('guardHint','');
    set('guardLabel','Connect to check status');
    protectionButton();
    set('protection','Waiting for AdGuard');

    byId('chartDemo').hidden = false;
    const preview = element('button','Show example statistics');
    preview.onclick = ()=>previewStats('dnsStats');
    byId('dnsStats').replaceChildren(preview);
    if (!quiet) handleError(error);
  }
}
byId('guardPower').onclick = async ()=>{
  if(changingGuard||typeof guardOn!=='boolean')return;
  if(adultActive&&guardOn){
    guardMessage();
    byId('guardHint').querySelector('button')?.focus();
    return;
  }
  const enabled = !guardOn;
  changingGuard=true;statsRequest++;protectionButton();
  try {
    set('guardHint','Waiting for AdGuard…');
    await api('adguard',{enabled},agh ? {'X-AdGuard':agh} : {});
    await loadStats(false,true);
  } catch (error) {
    set('guardHint',error.message);action(byId('guardHint'),'Retry',()=>byId('guardPower').click());
  } finally {
    changingGuard=false;protectionButton();
  }
};

function renderSpeed(status) {
  const plan = household?.profile.plan;
  const internet = status.speeds.internet;
  for (const kind of ['internet','tunnel']) {
    const result = status.speeds[kind];
    const host = byId(kind+'Rate');
    host.replaceChildren();
    if (result?.down && result.up) {
      const reading = element('div','','line rate');
      reading.append(element('strong',result.down.toFixed(1) + ' Mbps'));
      if (kind === 'internet') {
        const [grade,style] = speedGrade(result.down);
        reading.append(element('b',grade,style));
      }
      host.append(element('span','Download'),reading,
        element('b','Upload · ' + result.up.toFixed(1) + ' Mbps'),element('small',timestamp(result.measured)));
    } else host.append(element('p',result ? 'Test failed. Please try again.' : 'No test yet.'));
    byId(kind+'Test').disabled = !!status.busy || !status.worker || (kind === 'tunnel' && (status.worker !== 'running' || status.probe.state !== 'connected'));
  }
  const comparison = plan && internet?.down ? 'You measured ' + Math.round(100*internet.down/plan) + '% of your ' + plan + ' Mbps download plan. ' :
    '';
  set('comparison','Your internet result includes Wi-Fi and other traffic. '+comparison+'The VPN test moves data between two programs on this Mac. Internet speed through a remote VPN needs a remote server.');
  set('testing',status.busy ? 'Testing ' + status.busy + ' speed…' : '');
}

async function speedTest(kind) {
  if (testing) return;
  if (kind === 'internet' && !await promptChoice('Test internet speed?','This uses Apple’s network test for about 15 seconds. It can use significant data.')) return;
  testing = true;
  try {
    sampleHistory=false;
    gauge(kind,null);
    const before=byId(kind+'Rate').querySelector('small')?.textContent;
    await api('lab/'+kind,{});
    for (let i=0;i<160;i++) {
      const status = await api('lab');
      renderSpeed(status);
      if (status.busy && status.sample?.kind===kind) gauge(kind,status.sample,true);
      if (!status.busy) {
        const result=status.speeds[kind];
        if (!result || timestamp(result.measured)===before) throw Error('No new reading received. Check the local helper.');
        gauge(kind,result);
        meterResults(status);
        await loadHistory();
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,400));
    }
    throw Error('Test timed out. Reopen the server helper and try again.');
  } catch (error) { set('meterStatus',error.message);handleError(error); }
  finally { testing = false; }
}
byId('internetTest').onclick = ()=>speedTest('internet');
byId('tunnelTest').onclick = ()=>speedTest('tunnel');

function wouldBlock(host,scheduled) {
  if (household.override==='allow') return false;
  return (household.override==='normal' && scheduled) || household.groups.some(group=>groupSites(group).some(domain=>host === domain || host.endsWith('.'+domain)));
}
let groupDraft=null, savingGroups=false;
const groupSnapshot=({override,groups,custom,selected})=>JSON.stringify([override,groups,custom,selected]);
function editGroups(changes){
  if(!groupDraft){
    const {groups,override,custom,selected,catalog,revision}=household;
    groupDraft={groups,override,custom,selected,catalog,revision,base:groupSnapshot(household)};
  }
  groupDraft={...groupDraft,...changes};
  renderSwitches();
  updateDraft();
}
function focusGroup(name){
  [...byId('common').querySelectorAll('.slider')].find(btn=>btn.dataset.group===name)?.focus();
}
function updateDraft(){
  if(!groupDraft){
    byId('cancelGroups').disabled=true;
    return;
  }
  const {override,groups}=groupDraft;
  const domains=new Set();
  if(override!=='allow'){
    for(const group of groups)
      for(const site of groupSites(group))domains.add(site);
  }
  const selected=[...domains].sort();
  if(pauseReport)pauseState({...pauseReport,selected,planned:selected.length,matches:false});
  set('selectedTotal',selected.length);
  set('draftLabel','Unsaved');
  set('liveBlocks',pauseReport?'Unsaved changes · '+selected.length+' websites selected. Save settings to review and confirm.':'Unsaved changes. Connect AdGuard to save these choices.');
  byId('cancelGroups').disabled=savingGroups;
  byId('applyBlocks').disabled=savingGroups||!pauseReport;
}
byId('cancelGroups').onclick=()=>{
  groupDraft=null;
  renderSwitches();
  verifyBlocks();
};
for(const button of document.querySelectorAll('[data-mode]')){
  button.onclick=()=>{
    const mode=button.dataset.mode;
    const source=groupDraft||household;
    if(!source)return;
    editGroups({override:mode,...(mode==='block'&&source.override==='allow'?{groups:[]}: {})});
  };
}
byId('chartDemo').onclick = ()=>previewStats('homeStats');
function previewStats(id) {
  dnsDisplay(id,{num_dns_queries:2486,num_blocked_filtering:408,num_replaced_parental:5,num_replaced_safebrowsing:13,
    top_queried_domains:[{'example.org':92},{'example.net':43}],
    top_blocked_domains:[{'ads.example.org':32},{'tracker.example.net':18}],
    replaced_parental:[0,0,1,0,1,0,2,0,1,0,0,0,0,0],
    replaced_safebrowsing:[0,1,1,0,2,0,1,0,3,0,1,0,4,0],
    dns_queries:[130,185,175,142,75,52,117,202,310,227,203,124,301,243],
    blocked_filtering:[12,34,22,32,11,10,21,33,55,45,44,29,39,21]},'Example only · Connect AdGuard for your own activity.');
  if (id === 'homeStats') byId('chartDemo').hidden = true;
}

let blockCheck = 0;
async function verifyBlocks(apply=false) {
  const ticket = ++blockCheck;
  byId('reviewBtn').disabled=true;
  byId('confirmSync').disabled = true;
  const button = byId('applyBlocks');
  button.disabled = true;
  try {
    const extra = agh ? {'X-AdGuard':agh} : {};
    const result = await api('blocks?revision='+household.revision,apply ? {} : undefined,extra);
    if (ticket !== blockCheck) return;
    pauseState(result);
    const state = !result.matches || (result.count && !result.available) ? 'attention' : result.count ? 'on' : 'off';
    light('boundaries',state,'AdGuard manual website blocks');
    set('liveBlocks',result.count + ' manual blocks in AdGuard. ' +
      (result.matches ? 'Your choices are saved.' : 'Save settings to change this to ' + result.planned + '.') +
      (!result.available ? ' AdGuard filtering is off.' : ''));
    button.disabled = result.matches;
    updateDraft();
  } catch (error) {
    if (ticket !== blockCheck) return;
    pauseState(null);
    light('boundaries','attention','Connect AdGuard to check website blocks');
    set('liveBlocks',apply?'Could not verify the live rules. '+error.message:'Connect through Ads & trackers to check or apply your choices.');
    if (apply) handleError(error);
    byId('cancelGroups').disabled=!groupDraft;
  }
}
byId('applyBlocks').onclick=async()=>{
  if(savingGroups||!pauseReport)return;
  const draft=groupDraft, planned=pauseReport.planned;
  if(!await promptChoice('Save website settings?', 'This will replace your manual pause with '+planned+' blocked websites for all devices using AdGuard. Other filters stay in place. Scheduled hours are a preview.',false,'Save settings'))return;
  if(draft!==groupDraft||!pauseReport||planned!==pauseReport.planned)return;
  savingGroups=true;
  byId('boundaries').inert=byId('review').inert=true;
  try{
    if(draft){
      const {revision,groups,override,selected,custom}=draft;
      await api('switches',{revision,groups,override,selected,custom});
      household={...household,groups,override,selected,custom,catalog:draft.catalog,revision:revision+1};
      groupDraft=null;
    }
    await verifyBlocks(true);
  }catch(error){
    set('liveBlocks',error.message);
    set('reviewStatus',error.message);
  }finally{
    savingGroups=false;
    byId('boundaries').inert=byId('review').inert=false;
  }
};
function renderSwitches(){
  // A saved schedule also advances the household revision. Only carry a draft
  // forward when the stored website selections are otherwise unchanged.
  if(groupDraft&&groupDraft.base===groupSnapshot(household))groupDraft.revision=household.revision;
  const {catalog,groups,override}=groupDraft||household;
  for(const button of document.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',button.dataset.mode===override);
  set('overrideInfo',{
    normal:'Individual switches control manual pauses. Schedule hours are a preview only.',
    block:'Only the groups switched on below will pause. Scheduled websites are separate.',
    allow:'Manual pauses are off. Editing a switch returns to individual rules. Other filters stay on.'
  }[override]);
  set('common','');
  for(const [name,sites] of Object.entries(catalog)){
    const count=groupSites(name).length;
    const selected=count>0&&override!=='allow'&&groups.includes(name);
    const line=row('common',name,count+' of '+sites.length+' selected');
    const dots=element('span','','selectionDots');
    dots.setAttribute('aria-hidden','true');
    for(let i=0;i<sites.length;i++)dots.append(element('i','',i<count?'chosen':''));
    line.querySelector('.tag').prepend(dots);
    line.prepend(glyph(({'Social media':'group',YouTube:'play',Streaming:'tv',Messaging:'message'})[name]||'globe'));
    action(line,'View sites',()=>chooseSites(name,sites));
    const toggle=element('button','','slider');
    toggle.dataset.group=name;
    toggle.setAttribute('role','switch');
    toggle.setAttribute('aria-label','Block '+name);
    toggle.setAttribute('aria-checked',String(selected));
    toggle.onclick=()=>{
      if(!count){chooseSites(name,sites,true);return;}
      const current=override==='allow'?[]:groups;
      editGroups({override:override==='block'?'block':'normal',groups:selected?current.filter(n=>n!==name):[...current,name]});
      focusGroup(name);
    };
    line.append(toggle);
  }
}

const examples = [
  {name:'My iPhone',profile:'Trusted',status:'Connected',description:'Usually active in the morning. 28 requests in the last sample.'},
  {name:'Kitchen laptop',profile:'Trusted',status:'Connected',description:'12 requests in the last sample.'},
  {name:'Visitor tablet',profile:'Guest',status:'Disconnected',description:'Last connected yesterday.'},
  {name:'Office printer',profile:'IoT',status:'Connected',description:'At 2 PM, this printer jumped from 5 to 182 requests. Check whether it was updating.'},
  {name:'Living room TV',profile:'IoT',status:'Connected',description:'3 requests in the last sample.'},
  {name:'Game console',profile:'Restricted',status:'Disconnected',description:'Paused after dinner.'},
  {name:'Old tablet',profile:'Archived',status:'Archived',description:'Last seen 34 days ago.'}
];
const palette = {Trusted:'#77e5c1',Guest:'#8abaff',IoT:'#ffd15d',Restricted:'#ff8c96',Archived:'#b9a3e8'};
const names = {Trusted:'Primary',Guest:'Guest',IoT:'Internet of Things',Restricted:'Restricted',Archived:'Archived'};
function groupClass(name) {
  return 'group-' + Object.keys(names).find(key=>names[key]===name);
}
const simulated = new Map();
function deviceControls(group,device,demo) {
  const line = element('div','','deviceActions');
  group.append(line);
  const id = device.id || device.name;
  function draw() {
    const until = simulated.get(id);
    const paused = until && until > Date.now();
    line.replaceChildren(element('small',paused ? until === Infinity ? 'Blocked · simulation' : 'Frozen until '+timestamp(until)+' · simulation' : 'Simulation'));
    if (paused) action(line,'Restore',()=>{simulated.delete(id);draw();});
    else {
      action(line,'Freeze 2 hours',()=>{simulated.set(id,Date.now()+7200000);draw();});
      action(line,'Block from network',()=>{simulated.set(id,Infinity);draw();});
    }
    if (!demo) line.append(element('span','Router access needed to enforce this.','tag'));
  }
  draw();
}
let trafficData;
byId('demoToggle').onclick = ()=>{
  demoDevices = !demoDevices;
  loadDevices().catch(handleError);
};
function renderTraffic(data) {
  trafficData = data;
  const canvas = byId('trafficPlot');
  const width = canvas.clientWidth;
  if (!width) return;
  const ctx = canvas.getContext('2d');
  canvas.width = width*2;
  canvas.height = 470;
  ctx.scale(2,2);
  const sample = demoDevices;
  byId('demoToggle').replaceChildren(sample?'Show saved devices':'See an example',glyph(sample?'back':'play'));
  set('seriesNote',sample ? 'Simulation · Example activity and controls. No devices will be affected.' :
    'Saved devices · Each point shows requests in a 15-minute window. Samples may overlap.');
  set('legend','');
  const times = [...new Set(data.series.map(r=>r.stamp))].sort().slice(-60);
  const labels = sample ? ['8 AM','9 AM','10 AM','11 AM','Noon','1 PM','2 PM','3 PM','4 PM','5 PM','6 PM','7 PM'] :
    times.map(t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}));
  const series = sample ? {
    Trusted:[34,39,29,43,35,47,40,28,45,37,44,40],Guest:[9,15,17,22,13,16,17,12,10,9,8,4],
    IoT:[4,7,2,8,4,5,182,8,3,7,4,5],Restricted:[1,3,4,3,1,2,4,2,2,3,2,1]
  } : {};
  if (!sample) for (const key of ['Trusted','Guest','IoT','Restricted']) {
    series[key] = times.map(t=>Number(data.series.find(r=>r.stamp===t && r.profile===key)?.requests || 0));
  }
  set('chartValues','');
  labels.forEach((label,i)=>row('chartValues',label,Object.keys(series).map(key=>groupName(names[key]||key)+' '+series[key][i]).join(' · ')));
  set('insight','');
  if (!labels.length) {
    ctx.fillStyle = '#bdd0da';
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Waiting for device activity',width/2,110);
    set('insight','Save devices and collect a DNS sample in AdGuard, or try the sample devices.');
    return;
  }
  const max = Math.max(4,...Object.values(series).flat());
  const peak = Math.ceil(max/4)*4;
  const x = i=>labels.length === 1 ? width/2 : 42 + (width-80)*i/(labels.length-1);
  const y = v=>197-155*v/peak;
  ctx.font = '12px system-ui';
  ctx.fillStyle = '#a5bac6';
  for (let i=0;i<=4;i++) {
    ctx.strokeStyle = '#293e4a';
    ctx.beginPath();
    ctx.moveTo(35,y(i*peak/4));
    ctx.lineTo(width-12,y(i*peak/4));
    ctx.stroke();
    ctx.fillText(String(i*peak/4),0,y(i*peak/4)+4);
  }
  ctx.textAlign = 'center';
  const tickStep = Math.max(1,Math.ceil(labels.length*70/width));
  labels.forEach((label,i)=>{if(i%tickStep===0)ctx.fillText(label,x(i),222);});
  for (const [key,values] of Object.entries(series)) {
    byId('legend').append(element('span','● '+names[key],'group-'+key));
    ctx.strokeStyle = ctx.fillStyle = palette[key];
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    values.forEach((v,i)=>ctx.lineTo(x(i),y(v)));
    ctx.stroke();
    values.forEach((v,i)=>{
      const spike = i>=3 && v>=30 && v>3*Math.max(...values.slice(i-3,i));
      ctx.beginPath();
      ctx.arc(x(i),y(v),spike ? 6 : 2.5,0,Math.PI*2);
      ctx.fill();
      if (spike) {
        ctx.fillText(String(v),x(i),y(v)-13);
        set('insight',(sample?'Sample alert · Office printer':'Activity alert · '+names[key])+' jumped to '+v+' requests at '+labels[i]+'. That’s over three times the previous three readings. Check for updates or unexpected activity.');
      }
    });
  }
}
new ResizeObserver(()=>{if (trafficData) renderTraffic(trafficData);}).observe(byId('trafficPlot'));
