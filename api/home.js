'use strict';
let agh = '';
let filter;
const widgets = [...document.querySelectorAll('[data-widget]')];
const hiddenWidgets = new Set(JSON.parse(localStorage.getItem('hiddenWidgets') || '["VPN"]'));
for (const widget of widgets) {
  const name = widget.dataset.widget;
  const label = element('label','');
  const box = document.createElement('input');
  box.type = 'checkbox';
  widget.hidden = hiddenWidgets.has(name);
  box.checked = !widget.hidden;
  box.onchange = () => {
    widget.hidden = !box.checked;
    if (box.checked) hiddenWidgets.delete(name);
    else hiddenWidgets.add(name);
    localStorage.setItem('hiddenWidgets',JSON.stringify([...hiddenWidgets]));
  };
  label.append(box,' ' + name);
  byId('choices').append(label);
}
byId('pick').onclick = () => { byId('choices').hidden = !byId('choices').hidden; };
for (const button of document.querySelectorAll('[data-go]')) button.onclick = () => showPage(button.dataset.go);
for (const button of document.querySelectorAll('[data-sub]')) button.onclick = () => subPage(button.dataset.sub);


async function subPage(name) {
  document.body.classList.toggle('showAlerts',name==='notifications');
  byId('subHelp').hidden = name === 'chat';
  set('subHelp', {
    chat:'Ask a question in your own words. Try “Is everything working?” or “What can you do?”',
    log:'Look back at recent answers and decisions. Check here to see what the assistant found or changed.',
    notifications:'See what needs your attention. Acknowledge an alert to mark it seen, or resolve it after you’ve handled it.',
    approvals:'See exactly what would change before you say yes. Nothing here runs without your approval.'
  }[name]);
  for (const button of document.querySelectorAll('[data-sub]')) {
    button.setAttribute('aria-pressed',button.dataset.sub === name);
    byId(button.dataset.sub).hidden = button.dataset.sub !== name;
  }
  updateContext();
  if (name === 'chat') {
    if (!drawer.hidden) return;
    byId('question').focus({preventScroll:true});
  }
  if (name === 'log') {
    set('log','');
    try {
      const entries = await api('log');
      if (!entries.length) set('log','No recorded responses yet.');
      for (const entry of entries) row('log',entry.answer,entry.actor + ' · ' + entry.status + ' · ' + timestamp(entry.created));
    } catch (error) { set('notice',error.message); }
  }
}

async function guardRead(path,quiet=false) {
  const headers = {'X-DS':'dashboard'};
  if (agh) headers.Authorization = agh;
  const response = await fetch('/guard/' + path,{headers});
  if (!response.ok) {
    if (!quiet && ['adguard','addresses'].includes(page)) byId('connect').hidden = false;
    throw Error('Check your AdGuard login and connection.');
  }
  return response.json();
}

byId('aghForm').onsubmit = event => {
  event.preventDefault();
  const bytes = new TextEncoder().encode(byId('user').value + ':' + byId('pass').value);
  agh = 'Basic ' + btoa(String.fromCharCode(...bytes));
  event.target.reset();
  loadPage(page);
};

let vpnChanging=false;
async function lab() {
  if (vpnChanging) return;
  const status = await api('lab');
  const {worker,probe} = status;
  renderSpeed(status);
  light('vpn',worker === 'stopped' ? 'off' : probe.state === 'connected' ? 'on' : 'attention','WireGuard test tunnel');

  const stopped = worker === 'stopped';
  set('vpnState',stopped ? 'Test tunnel off' : 'Test tunnel · ' + probe.state);
  set('roundtrip',!stopped && probe.state === 'connected' ? probe.ms + ' ms round trip' : '');
  await renderMap(!stopped && probe.state === 'connected');
  const power=byId('vpnPower');
  power.disabled=!worker;
  power.className=stopped?'start':'stop';
  power.textContent=stopped?'Start':'Stop';
  power.setAttribute('aria-label',power.textContent+' test VPN');
  byId('vpnInfo').hidden=!!worker;
  set('vpnInfo',worker?'':'Run Open Server.command to reconnect the helper.');
  power.onclick=async()=>{
    if (!await promptChoice(stopped?'Start test VPN?':'Stop test VPN?', 'This only affects the local test on this Mac.')) return;
    vpnChanging=true;
    power.disabled=true;
    power.setAttribute('aria-busy','true');
    power.textContent=stopped?'Starting':'Stopping';
    let error='';
    try {
      await api('lab/'+(stopped?'start':'stop'),{});
      for (let i=0;i<22;i++) {
        await new Promise(resolve=>setTimeout(resolve,850));
        const next=await api('lab');
        if (stopped ? next.worker==='running' && next.probe.state==='connected' : next.worker==='stopped') return;
      }
      error='Still waiting for the VPN. Refresh page data to check again.';
    } catch(e) {error=e.message;}
    finally {
      vpnChanging=false;
      power.removeAttribute('aria-busy');
      power.disabled=false;
      await lab().catch(e=>{error=e.message;});
      if (error) {set('vpnInfo',error);byId('vpnInfo').hidden=false;}
    }
  };
}

async function loadPage(name) {
  try {
    if (name === 'apps') await loadHistory();
    if (name === 'lab') await lab();
    if(name==='speed')await loadSpeed();
    if (['adult','setup'].includes(name)) await checkFilter();
    if (name === 'shepherd') await loadDevices();
    if (name === 'boundaries') await schedules();
    if (['adguard','addresses'].includes(name)) {
      await loadStats(false);
      if (household) verifyBlocks();
    }
  } catch (error) {
    if (page === name) set('notice',error.message);
    if (['adguard','addresses'].includes(name)) set('protection','Waiting for AdGuard');
  }
}
byId('sample').onclick = async () => {
  try {
    const sample = await guardRead('monitor');
    set('dnsNote',sample.clients.length + ' DNS clients in the latest 15 minutes. Samples save at most once a minute.');
    await refresh();
  } catch (error) { set('dnsNote',error.message); }
};
byId('requests').onclick = async () => {
  const show = byId('requests').textContent !== 'Hide requests';
  set('domains','');
  set('requests', show ? 'Hide requests' : 'Show latest 25');
  if (!show) return;
  try {
    const entries = await guardRead('activity');
    if (page !== 'addresses' || byId('requests').textContent !== 'Hide requests') return;
    if (!entries.length) set('domains','No recent requests.');
    for (const item of entries) row('domains',item.domain,item.reason + ' · ' + timestamp(item.time));
  } catch (error) { set('notice',error.message); }
};

const clock = minutes => [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
const minutes = id => byId(id).valueAsNumber / 60000;
function filterAPI(path,body) {
  return api('filter' + path,body,agh ? {'X-AdGuard':agh} : {});
}
async function checkFilter() {
  byId('toggle').disabled = true;
  try {
    filter = await filterAPI('');
    const on = filter.enabled;
    adultActive=on;
    guardMessage();
    light('adult',!on ? 'off' : filter.protection ? 'on' : 'attention','Adult filter');
    const label = on ? 'Filter on' : 'Filter off';
    set('adultTitle',filter.protection === true ? label : label + ' · Check DNS protection');
    if (!['adult','setup'].includes(page)) return;
    filterDisplay(filter);
    byId('connect').hidden = true;
    byId('filterSettings').hidden = false;
    set('filterState',label);
    set('toggle',on ? 'Turn off' : 'Review setup');
    if (on) saved('windowForm','');
    byId('toggle').disabled = on && !filter.allowed;
    set('filterNote',filter.protection !== true ? 'AdGuard protection is off or unavailable. Check your DNS settings.' :
      on && !filter.allowed ? 'The unlock window is closed.' : 'Applies to DNS requests that reach AdGuard.');
    set('zone',filter.zone + ' · Edit the hours while the filter is off.');
    if (on || !byId('windowForm').dataset.dirty) {
      byId('start').value = clock(filter.start);
      byId('end').value = clock(filter.end);
    }
    for (const input of byId('windowForm').elements) if(!input.classList.contains('infoButton'))input.disabled = on;
    const people = filter.people;
    const missing = ['email','phone'].filter(key=>people.some(p=>p[key]) && !filter.channels[key]);
    const ready = people.length && !missing.length;
    terminal(on,ready,filter.options?.notify===false?0:people.length,filter.protection);
    showLocks();
    set('count',people.length + '/12');
    set('delivery',on && filter.options?.notify===false?'Notifications disabled for this activation.':(missing.length ? 'Delivery unavailable for ' + missing.join(', ') + '. ' :
      ready ? 'Notifications on both changes. ' : 'Add someone you trust. ') +
      'Queued messages expire after 24 hours. Waiting: ' + filter.waiting + '. Existing contacts lock while filtering is on.');
    set('people','');
    byId('add').disabled = people.length >= 12;
    people.forEach((person,index)=>{
      const line = row('people',person.name || 'Contact ' + (index + 1),[person.email,person.phone].filter(Boolean).join(' · '));
      if (person.photo) {
        const avatar = document.createElement('img');
        avatar.src = person.photo;
        avatar.alt = '';
        line.prepend(avatar);
      }
      if (!on) action(line,'Remove',()=>saveFilter(people.filter((_,i)=>i!==index)));
    });
  } catch (error) {
    light('adult','attention','Connect AdGuard');
    filter = null;
    set('adultTitle','Connect AdGuard');
    if (['adult','setup'].includes(page)) {
      if(page==='setup')showPage('adult');
      byId('connect').hidden = false;
      byId('filterSettings').hidden = true;
      set('filterState','Status unavailable');
      set('terminal','');
      set('filterNote',error.message);
    }
  }
}
async function saveFilter(people,start=filter.start,end=filter.end,extra={}) {
  await filterAPI('/settings',{people,start,end,revision:filter.revision,...extra});
  await checkFilter();

}
byId('windowForm').onsubmit = event => {
  event.preventDefault();
  saveWindow().then(()=>saved('windowForm','Settings saved.')).catch(error=>saved('windowForm',error.message,true));
};
byId('add').onclick = () => { byId('person').hidden = false; byId('name').focus(); };
byId('discard').onclick = () => { byId('person').reset(); byId('person').hidden = true; };
byId('person').onsubmit = async event => {
  event.preventDefault();
  const person = {name:byId('name').value.trim(),email:byId('email').value.trim(),phone:byId('phone').value.trim()};
  if (!person.phone && !person.email) return saved('person','Enter an email or mobile number.',true);
  try {
    const file = byId('photo').files[0];
    if (file) {
      if (file.size > 5000000) throw Error('Choose a photo under 5 MB.');
      const image = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const size = Math.min(image.width,image.height);
      canvas.getContext('2d').drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,96,96);
      image.close();
      person.photo = canvas.toDataURL('image/jpeg',0.8);
    }
    await saveFilter([...filter.people,person]);
    byId('discard').click();
    set('delivery','Partner saved. '+byId('delivery').textContent);
  } catch (error) { saved('person',error.message,true); }
};

function promptChoice(title,text,encourage=false,confirmText='Yes') {
  const dialog = byId('prompt');
  dialog.returnValue = 'no';
  set('promptTitle',title);
  set('promptText',text);
  set('yes',confirmText);
  byId('yes').hidden = encourage;
  dialog.querySelector('[value=no]').textContent = encourage ? 'Close' : 'No';
  return new Promise(resolve=>{
    dialog.onclose = () => resolve(dialog.returnValue === 'yes');
    dialog.showModal();
  });
}
byId('toggle').onclick = () => filter.enabled ? switchFilter() : showPage('setup');
async function switchFilter(safeguards=null,password='') {
  if (safeguards && filter.enabled) return;
  const enabled = !filter.enabled;
  const revision = filter.revision;
  const names = (safeguards || filter.options)?.notify===false?'':filter.people.map(p=>p.name || p.email || p.phone).join(', ');
  const state = enabled ? 'on' : 'off';
  const unavailable = filter.people.some(p=>(p.email && !filter.channels.email) || (p.phone && !filter.channels.phone));
  const message = (names ? 'After you confirm and the filter changes, Good Shepherd will queue a notification for your accountability partners that the filter is ' + state + '.\n\n' + names + '\n\n' :
    'No notifications will be sent. Turn ' + state + ' your adult content filter? ') +
    (names && unavailable ? 'Some channels are unavailable. Messages will queue for up to 24 hours. ' : '') +
    (enabled ? 'AdGuard uses external domain checks.' : '');
  byId('toggle').disabled = true;
  try {
    let challenge = '';
    for (let step=0;step<=2;step++) {
      if (!enabled && step===2 && filter.partner) {
        password=await partnerEntry();
        if (!password) break;
      }
      const final=step===(enabled?1:2);
      const reply = await filterAPI('/toggle',{revision,enabled,step,challenge,
        ...(final ? {safeguards,password} : {})});
      if (reply.verified) {
        if (enabled) {byId("locks").close(); showPage("adult"); celebrate(false);}
        break;
      }
      challenge = reply.challenge;
      if (!await promptChoice(step ? 'One more time — are you sure?' : 'Turn ' + state + ' filtering?',(safeguards?lockSummary(safeguards)+'\n\n':'')+message,false,names && (enabled || step) ? 'Yes, confirm and notify' : 'Yes')) {
        if (!enabled) await promptChoice('Keep fighting the fight, soldier.',
          '“Be strong and of a good courage.” — Joshua 1:9, KJV\nYou chose to keep your guard up. One decision at a time.',true);
        break;
      }
    }
  } catch (error) { set(enabled?'lockNote':'notice',error.message); }
  finally { password='';await checkFilter(); }
};

async function loadDevices() {
  const data = demoDevices?{devices:[],history:[],series:[],limits:{}}:await api('shepherd');
  directoryState(data);
  byId('deviceDetail').hidden = true;
  renderTraffic(data);
  if (demoDevices) data.devices = examples;
  if(!demoDevices)for (const id of ['burst','blocks']) byId(id).value = data.limits[id];
  if(!demoDevices)byId('unknown').checked = data.limits.unknown;
  set('groups','');
  const groups = {'Primary':[],'Guest':[],'Internet of Things':[],'Restricted':[],'Archived':[]};
  for (const device of data.devices) {
    const info = data.history.find(item=>item.device === device.id);
    const old = info?.archived;
    const group = old ? 'Archived' : ({Trusted:'Primary',IoT:'Internet of Things'})[device.profile] || device.profile;
    groups[group].push({device,info});
  }
  for (const [name,members] of Object.entries(groups)) {
    const group = element('details','');
    group.open = name !== 'Archived';
    const label = element('summary',groupName(name) + ' · ' + members.length);
    label.className = groupClass(name);
    label.prepend(glyph(groupIcon(name)));
    group.append(label);
    byId('groups').append(group);
    for (const {device,info} of members) {
      const button = element('button',device.name + ' · ' + (demoDevices ? device.status : info ? 'Last DNS activity ' + timestamp(info.last_seen) : 'No DNS sample'));
      group.append(button);
      deviceControls(group,device,demoDevices);
      button.onclick = async () => {
        try {
          if (demoDevices) {
            await promptChoice(device.name + ' · Sample',device.description,true);
            return;
          }
          const items = await api('shepherd/' + device.id);
          byId('deviceDetail').hidden = false;
          set('deviceDetail','');
          row('deviceDetail',device.name,device.address + ' · ' + (info?.samples || 0) + ' DNS samples · overlapping 15-minute windows');
          for (const item of items) row('deviceDetail',timestamp(item.happened),item.details.queries + ' requests · ' + item.details.blocked + ' blocked');
          byId('deviceDetail').scrollIntoView({block:'nearest'});
        } catch (error) { set('notice',error.message); }
      };
    }
  }
}
byId('limits').onsubmit = async event => {
  event.preventDefault();
  try {
    await api('shepherd',{burst:byId('burst').valueAsNumber,blocks:byId('blocks').valueAsNumber,unknown:byId('unknown').checked});
    set('notice','Alerts saved.');
  } catch (error) { set('notice',error.message); }
};

async function schedules() {
  const items = await api('sites');
  previewHours(items);
  await loadHousehold();
  renderSwitches();
  set('sites','');
  const date = new Date();
  const now = date.getHours()*60 + date.getMinutes();
  for (const item of items) {
    const {host,start,finish,allowance} = item;
    if(allowance){
      const line=row('sites',host,allowance+' minutes allowed per day · Preview only');
      action(line,'Edit limit',()=>scheduleEditor(item));
      action(line,'Preview limit',()=>promptChoice('Daily allowance',wouldBlock(host,false)?'Your manual rules block this site.':'After '+allowance+' minutes on '+host+', access would pause until tomorrow. No usage is tracked.',true));
      action(line,'Remove',async()=>{await api('sites',{host,start,end:finish,allowance,remove:true});await schedules();});
      continue;
    }
    const scheduled = start < finish ? now>=start && now<finish : now>=start || now<finish;
    const active = wouldBlock(host,scheduled);
    const line = row('sites',host,clock(start)+' – '+clock(finish)+(active ? ' · Would block now' : ' · Outside schedule'));
    action(line,'Edit hours',()=>scheduleEditor(item));
    action(line,'Preview notice',()=>promptChoice('Good Shepherd',active ? 'Your boundary for ' + host + ' is active. Time for a break.' : 'Your current settings allow ' + host + '.',true));
    action(line,'Remove',async()=>{ await api('sites',{host,start,end:finish,remove:true}); await schedules(); });
  }
}
byId('site').onchange=()=>{
  const duration=byId('durationRule').checked;
  for(const id of ['from','until','allowMinutes']){
    const input=byId(id);
    input.closest('label').hidden=input.disabled=id==='allowMinutes'?!duration:duration;
  }
  set('saveRule',duration?'Save limit':'Save schedule');
};
byId('site').onsubmit = async event => {
  event.preventDefault();
  try {
    const duration=byId('durationRule').checked;
    await api('sites',{host:byId('host').value,start:duration?0:minutes('from'),end:duration?1:minutes('until'),
      allowance:duration?byId('allowMinutes').valueAsNumber:null});
    await schedules();
    byId('scheduleDialog').close();
    saved('site',duration?'Daily allowance saved for preview.':'Schedule saved for preview.');
  } catch (error) { saved('site',error.message,true); }
};
