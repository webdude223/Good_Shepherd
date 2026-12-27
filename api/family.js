'use strict';
let household;
let demoDevices = false;
let profileLoaded = false;
let resetPhoto = false;
let guardOn;
let statsRequest = 0;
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
  showPage('apps');
  byId('profilePanel').scrollIntoView({block:'nearest'});
}
byId('editProfile').onclick = openAccount;
byId('setPlan').onclick = () => { openAccount(); byId('plan').focus(); };
byId('signOut').onclick = () => location.reload();
byId('avatar').onclick = () => {
  const menu = byId('menu');
  menu.hidden = !menu.hidden;
  byId('avatar').setAttribute('aria-expanded',String(!menu.hidden));
};
document.addEventListener('click',event=>{
  if (!event.target.closest('#account')) {
    byId('menu').hidden = true;
    byId('avatar').setAttribute('aria-expanded','false');
  }
});
byId('useInitials').onclick = () => {
  resetPhoto = true;
  byId('portrait').value = '';
  set('notice','Save your account settings to use initials.');
};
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
byId('profileForm').onsubmit = async event=>{
  event.preventDefault();
  try {
    const file = byId('portrait').files[0];
    const photo = file ? await portrait(file) : resetPhoto ? '' : household.profile.photo;
    await api('profile',{name:byId('displayName').value.trim(),initials:byId('initials').value.trim().toUpperCase(),
      plan:Number(byId('plan').value),photo});
    profileLoaded = resetPhoto = false;
    byId('portrait').value = '';
    await loadHousehold();
    set('notice','Account settings saved.');
  } catch (error) { handleError(error); }
};
async function loadHousehold() {
  household = await api('household');
  const {profile,active,groups,override,sites,demo} = household;
  light('shepherd',active ? 'on' : 'off','Device activity recording');
  set('devicePower',active ? '⏻ Pause monitoring' : '⏻ Start monitoring');
  const configured = override === 'block' || (override !== 'allow' && (groups.length || sites));
  light('boundaries',configured ? 'attention' : 'off',configured ? 'Preview only · enforcement pending' : 'No active restrictions');
  if (page !== 'boundaries') verifyBlocks();
  if (!profileLoaded) {
    set('accountName',profile.name);
    set('avatar',profile.initials);
    if (profile.photo) {
      const image = new Image();
      image.src = profile.photo;
      image.alt = profile.name;
      byId('avatar').replaceChildren(image);
    }
    byId('displayName').value = profile.name;
    byId('initials').value = profile.initials;
    byId('plan').value = profile.plan || '';
    profileLoaded = true;
  }
  set('practicePeople','');
  for (const person of demo) row('practicePeople',person.name,[person.email,person.phone].filter(Boolean).join(' · '));
}
byId('devicePower').onclick = async ()=>{
  if (!household) return;
  try {
    await api('monitoring',{enabled:!household.active});
    await loadHousehold();
    set('notice',household.active ? 'Device activity recording resumed.' : 'New device records and DNS alerts paused. Existing history is still available.');
  } catch (error) { handleError(error); }
};

const guide = {
  'DNS activity':'Your phone asks where to find a website. DNS looks up the address. Apps make these requests in the background too.',
  'Blocked request':'A filter stopped an address lookup. One page can make many requests, so this isn’t a count of pages visited.',
  'IP address':'An address that helps the network find a device. It can change or be shared.',
  'VPN':'A private tunnel to a server. Only traffic sent through the tunnel gets that protection.',
  'Mbps':'How much data moves each second. Higher numbers mean faster transfers. Download is what you receive. Upload is what you send.',
  'Round trip':'The time it takes a message to reach the other end and come back. Fewer milliseconds means less delay.',
  'Internet of Things':'Connected objects like smart TVs, printers and automatic feeders.',
  'Server':'The computer running Good Shepherd and its tools. Here it’s your Mac.',
  'Simulation':'A safe way to try a setting without changing how your devices connect.',
  'Status lights':'Green means on. Yellow means a check, sign-in or setup is needed. Red means off.'
};

byId('guide').onclick = () => byId('glossary').showModal();

function terminal(on,ready,count,protectedDNS) {
  const panel = byId('terminal');
  const active = on && protectedDNS;
  panel.replaceChildren(
    element('span','> TIME LOCK ........ ' + (on ? 'ENABLED ✓' : 'OFF · EDITABLE'),on ? 'ok':'off'),
    element('span','> ACCOUNTABILITY ... ' + (!count ? 'NO CONTACTS' : !ready ? 'SETUP NEEDED' : active ? 'CONFIGURED ✓' : 'FILTER OFF'),
      !on || !count ? 'off' : active && ready ? 'ok' : 'warn'),
    element('span','> LOCATION LOCK .... MOBILE PENDING','warn'));
  byId('filterState').className = !on ? 'off' : active ? 'ok' : 'warn';
}
function confirmationBeeps(dialog) {
  if (!window.AudioContext) return;
  const audio = new AudioContext();
  dialog.addEventListener('close', () => audio.close(), {once:true});
  for (const delay of [0, .34, .68]) {
    const start = audio.currentTime + delay;
    const pulse = audio.createOscillator();
    const volume = audio.createGain();
    pulse.frequency.value = 610;
    volume.gain.setValueAtTime(0,start);
    volume.gain.linearRampToValueAtTime(.035,start+.008);
    volume.gain.linearRampToValueAtTime(0,start+.08);
    pulse.connect(volume).connect(audio.destination);
    pulse.start(start);
    pulse.stop(start+.08);
  }
}

async function celebrate(practice) {
  const dialog = byId('sequence');
  const steps = byId('steps');
  steps.replaceChildren();
  dialog.showModal();
  try { confirmationBeeps(dialog); } catch { /* Visual feedback remains available. */ }
  const lines = practice ? ['PRACTICE MODE','FILTER ON · SIMULATED','TIME LOCK · SIMULATED','NO MESSAGES SENT'] :
    ['ADGUARD CONFIRMED ✓','FILTER ON ✓','TIME WINDOW LOCKED ✓','CHECK DELIVERY STATUS BELOW'];
  for (const line of lines) {
    if (!dialog.open) return;
    steps.append(element('span','> ' + line,'ok'));
    await new Promise(resolve=>setTimeout(resolve,340));
  }
}
byId('practice').onclick = async ()=>{
  const names = household.demo.map(person=>person.name).join(', ');
  if (await promptChoice('Practice turning on the filter','In a real change, your contacts would be notified. Practice list: ' + names + '. Continue without sending anything?')) celebrate(true);
};

async function loadStats(quiet) {
  const request = ++statsRequest;
  try {
    const data = await guardRead('status',quiet);
    if (request !== statsRequest) return;
    guardOn = data.protection;
    byId('adguard').classList.toggle('guardOff',guardOn===false);
    byId('chartDemo').hidden = true;
    light('adguard',guardOn === false ? 'off' : guardOn && data.filtering ? 'on' : 'attention','AdGuard protection');
    light('adult',data.controls.adult === false ? 'off' : data.controls.adult && guardOn ? 'on' : 'attention','Adult filter');
    set('adultTitle',data.controls.adult === false ? 'Filter off' : data.controls.adult && guardOn ? 'Filter on' : 'Check protection');
    if (page === 'adguard') byId('connect').hidden = true;
    byId('guardPower').setAttribute('aria-checked',String(guardOn === true));
    set('guardLabel',guardOn === true ? 'Service enabled' : guardOn === false ? 'Service disabled' : 'Status unknown');
    byId('guardPower').disabled = typeof guardOn !== 'boolean';
    set('protection',guardOn ? 'Protection on' : guardOn === false ? 'Protection off' : 'Status unavailable');
    set('dnsTitle','Website requests');
    const count = data.stats.dns_queries?.length || 0;
    const caption = count && data.stats.time_units ? count + ' ' + data.stats.time_units + ' · AdGuard reporting period' : 'AdGuard reporting period';
    for (const id of ['homeStats','dnsStats']) dnsDisplay(id,data.stats,caption);
  } catch (error) {
    if (request !== statsRequest) return;
    light('adguard','attention','Connect AdGuard to check protection');
    byId('adguard').classList.remove('guardOff');
    set('guardLabel','Connect to check status');
    byId('guardPower').disabled = true;
    set('protection','Waiting for AdGuard');
    set('homeStats','Connect AdGuard to see your totals.');
    byId('chartDemo').hidden = false;
    const preview = element('button','Show example statistics');
    preview.onclick = ()=>previewStats('dnsStats');
    byId('dnsStats').replaceChildren(preview);
    if (!quiet) handleError(error);
  }
}
byId('guardPower').onclick = async ()=>{
  const enabled = !guardOn;
  if (!await promptChoice('Turn AdGuard ' + (enabled?'on':'off') + '?','This affects all devices using this DNS service. Turning it off pauses filtering for those devices.')) return;
  byId('guardPower').disabled = true;
  try {
    await api('adguard',{enabled},agh ? {'X-AdGuard':agh} : {});
    await loadStats(false);
  } catch (error) {
    handleError(error);
    byId('guardPower').disabled = false;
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
    'Enter your plan speed in Settings to compare downloads. ';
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
    for (let i=0;i<33;i++) {
      const status = await api('lab');
      renderSpeed(status);
      if (!status.busy) {
        const result=status.speeds[kind];
        if (!result || timestamp(result.measured)===before) throw Error('No new reading received. Check the local helper.');
        gauge(kind,result);
        meterResults(status);
        await loadHistory();
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,2000));
    }
    throw Error('Test timed out. Reopen the server helper and try again.');
  } catch (error) { set('meterStatus',error.message);handleError(error); }
  finally { testing = false; }
}
byId('internetTest').onclick = ()=>speedTest('internet');
byId('tunnelTest').onclick = ()=>speedTest('tunnel');

function wouldBlock(host,scheduled) {
  if (household.override==='allow') return false;
  if (household.override==='block') return true;
  return scheduled || household.groups.some(group=>groupSites(group).some(domain=>host === domain || host.endsWith('.'+domain)));
}
async function saveSwitches(override,groups) {
  try {
    await api('switches',{override,groups,revision:household.revision});
    await schedules();
  } catch (error) { handleError(error); }
}
for (const button of document.querySelectorAll('[data-mode]')) {
  button.onclick = () => saveSwitches(button.dataset.mode,household.groups);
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
  const button = byId('applyBlocks');
  button.disabled = true;
  try {
    const extra = agh ? {'X-AdGuard':agh} : {};
    const result = await api('blocks?revision='+household.revision,apply ? {} : undefined,extra);
    if (ticket !== blockCheck) return;
    const state = !result.matches || (result.count && !result.available) ? 'attention' : result.count ? 'on' : 'off';
    light('boundaries',state,'AdGuard manual website blocks');
    set('liveBlocks',result.count + ' manual blocks in AdGuard. ' +
      (result.matches ? 'Your choices are saved.' : 'Apply to change this to ' + result.planned + '.') +
      (!result.available ? ' AdGuard filtering is off.' : ''));
    button.disabled = result.matches;
  } catch (error) {
    if (ticket !== blockCheck) return;
    light('boundaries','attention','Connect AdGuard to check website blocks');
    set('liveBlocks','Connect through the AdGuard tab to check or apply your choices.');
    if (apply) handleError(error);
  }
}
byId('applyBlocks').onclick = async ()=>{
  if (await promptChoice('Apply these blocks to AdGuard?', 'This replaces Good Shepherd’s manual rules for all devices using AdGuard. Other rules stay in place. ' + byId('liveBlocks').textContent)) await verifyBlocks(true);
};
function renderSwitches() {
  const {catalog,groups,override} = household;
  verifyBlocks();
  for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed',button.dataset.mode === override);
  set('overrideInfo',{normal:'Using your usual times and switches.',block:'All scheduled websites and included group sites selected. Choose Follow schedule to edit switches.',allow:'All manual blocks paused in this preview. Choose Follow schedule to edit switches.'}[override]);
  set('common','');
  for (const [name,sites] of Object.entries(catalog)) {
    const selected = groups.includes(name);
    const line = row('common','Block '+name,groupSites(name).length+' of '+sites.length+' included');
    action(line,'View sites',()=>chooseSites(name,sites));
    const toggle = element('button','','slider');
    toggle.setAttribute('role','switch');
    toggle.setAttribute('aria-label','Block '+name);
    toggle.setAttribute('aria-checked',String(selected));
    toggle.disabled = override !== 'normal' || !groupSites(name).length;
    toggle.onclick = async ()=>{
      toggle.disabled = true;
      toggle.setAttribute('aria-checked',String(!selected));
      await saveSwitches('normal',selected ? groups.filter(g=>g!==name) : [...groups,name]);
      if (toggle.isConnected) {
        toggle.disabled = false;
        toggle.setAttribute('aria-checked',String(selected));
      }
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
  set('demoToggle',sample ? 'Show saved devices' : 'Show sample devices');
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
