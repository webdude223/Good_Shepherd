'use strict';
const byId = id => document.getElementById(id);
const set = (id, value) => { byId(id).textContent = value; };
const timestamp = value => new Date(value).toLocaleString();
const labels = {api:'Server API', postgres:'PostgreSQL', redis:'Redis', adviser:'Adviser',
  inference:'Local AI', vpn_lab:'WireGuard lab'};
let token = '';
let page = 'overview';
let offset = 0;
let sequence = 0;

function element(tag, text, style) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (style) item.className = style;
  return item;
}

async function api(path, body, extra = {}) {
  const session = token;
  const response = await fetch('/owner/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {'X-DS':'dashboard', Authorization:'Bearer ' + session, ...extra, 'Content-Type':'application/json'},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90000)
  });
  const data = await response.json();
  if (session !== token) throw Error('Session changed.');
  if (response.status === 401 && path !== 'adguard' && !path.startsWith('blocks') && !path.startsWith('filter') && !byId('workspace').hidden) location.reload();
  if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Check the request and retry.');
  return data;
}

function row(parent, name, detail) {
  const line = element('div', '', 'item');
  const title = element('div', name);
  if (detail) title.append(element('span', detail, 'tag'));
  line.append(title);
  byId(parent).append(line);
  return line;
}

function action(parent, label, callback) {
  const button = element('button', label);
  button.onclick = async () => {
    button.disabled = true;
    try {
      await callback();
    } catch (error) {
      set('notice', error.message);
    } finally {
      button.disabled = false;
    }
  };
  parent.append(button);
}

function showPage(name) {
  closeRail();
  window.scrollTo(0,0);
  if (!byId('profilePanel').hidden) viewAccount(false);
  if (name === 'adult') rotateVerse();
  page = name;
  updateContext();
  byId('menu').hidden = true;
  byId('avatar').setAttribute('aria-expanded','false');
  set('domains','');
  byId('requests').textContent = 'Show latest 25';
  byId('connect').hidden = true;
  routeScreen(name);
  refresh();
  loadPage(name);
}

function renderSystem(data) {
  const states = Object.entries(data.services);
  const failed = states.filter(([,state]) => !['ready','connected','disabled'].includes(state));
  checkedSystem(data,failed);
  set('stamp', 'Local server · ' + timestamp(Date.now()));
  set('headline', failed.length ? 'Services need attention' : 'Service checks passed');
  set('health', failed.length ? failed.map(([key]) => labels[key]).join(', ') :
    'Core services responding');
  set('services','');
  for (const [key,state] of states) {
    const line = row('services',labels[key]);
    const normal = ['ready','connected','disabled'].includes(state);
    line.append(element('span', state, normal ? 'ok' : 'warn'));
    action(line,'Check',() => ask('Diagnose ' + key));
  }
  const m = data.metrics || {};
  const gib = bytes => Number.isFinite(bytes) ? (bytes / 1073741824).toFixed(1) : '—';
  const metrics = [
    ['CPU', m.cpu_cores == null ? '—' : m.cpu_cores + ' cores','API container · 250 ms sample'],
    ['Memory', m.memory == null ? '—' : Math.round(m.memory / 1048576) + ' MiB','API container'],
    ['Storage', gib(m.disk_used) + ' GiB',gib(m.disk_total) + ' GiB Docker filesystem']
  ];
  set('metrics','');
  for (const [title,value,detail] of metrics) {
    const metric = element('div','','metric');
    metric.append(element('small',title),element('b',value),element('span',detail,'tag'));
    byId('metrics').append(metric);
  }
  set('catalog','');
  for (const app of data.applications) {
    const link = element('a','Open ↗');
    link.href = app.url;
    row('catalog',app.name).append(link);
  }
  set('config','');
  const seconds = data.history?.monitor?.interval_seconds;
  const controls = row('config','Service checks',seconds ? 'Every ' + seconds + ' seconds' : 'Unavailable');
  if (seconds) {
    for (const value of [60,90,120]) {
      if (seconds !== value) action(controls,'Propose ' + value + 's',() => ask('Set service checks to ' + value + ' seconds'));
    }
  }
  byId('checkOptions').replaceChildren(controls);
  row('config','History retention',data.retention + ' days · DS_RETENTION_DAYS in .env');
  row('config','Val bridge',data.bridge ? 'Credential configured · owner approval required' : 'Disabled');
  row('config','Network policies','Profiles and schedules are simulated');
}

function renderHistory(history) {
  for (const id of ['alerts','queue','network','inventory','badge','sampling']) set(id,'');
  inboxState(history);
  if (!Array.isArray(history?.alerts) || !Array.isArray(history?.approvals) || !Array.isArray(history?.devices)) {
    set('alertCount','Alerts unavailable');
    set('firstAlert','Check your server connection.');
    set('dnsTitle','DNS activity unavailable');
    for (const id of ['alerts','queue','network']) set(id,'History unavailable. Check PostgreSQL.');
    return;
  }
  const {alerts, approvals, network, devices, monitor} = history;
  const overdue = monitor?.interval_seconds && Date.now()-Date.parse(monitor.last_check)>monitor.interval_seconds*2000;
  set('sampling',monitor?.last_check ? (overdue?'Check overdue':'Last recorded check')+' · '+timestamp(monitor.last_check) : 'Waiting for the first check');
  set('inventory',devices.length + ' saved devices');
  set('alertCount',alerts.length + ' open alerts');
  set('firstAlert',alerts[0]?.message || 'Nothing needs your attention right now.');
  set('dnsTitle',network ? network.details.blocked + ' requests blocked' : 'DNS activity');
  if (network) {
    const d = network.details;
    const protection = d.protection === true ? 'on' : d.protection === false ? 'off' : 'unknown';
    set('network','DNS protection ' + protection + ' · ' + d.queries + ' requests · ' + d.blocked +
      ' blocked · ' + d.clients + ' clients over 15 minutes ending ' + timestamp(network.happened) +
      (d.partial ? ' · Partial sample' : ''));
  } else set('network','');
  if (!alerts.length) set('alerts','No open alerts.');
  for (const alert of alerts) {
    const line = row('alerts',alert.message,timestamp(alert.happened) + (alert.acknowledged ? ' · Acknowledged' : ''));
    action(line,'View details',()=>showPage(alert.kind==='service'?'server':'activity'));
    for (const decision of alert.acknowledged ? ['resolve'] : ['acknowledge','resolve']) {
      action(line,decision === 'resolve' ? 'Resolve' : 'Acknowledge',async () => {
        await api('alerts/' + alert.kind + '/' + alert.id,{decision});
        await refresh();
      });
    }
  }
  set('badge',approvals.length || '');
  byId('aiSummary').replaceChildren(element('b',byId('aiState').textContent),
    element('span',alerts.length+' open alerts'),element('span',approvals.length+' awaiting approval'));
  if (!approvals.length) set('queue','No pending changes.');
  for (const request of approvals) {
    const panel = element('section','');
    panel.append(element('small',request.actor + ' · Expires ' + timestamp(request.expires)),
      element('div',request.preview,'preview'));
    const buttons = element('div','','line');
    for (const decision of ['cancel','approve']) {
      action(buttons,decision === 'approve' ? 'Approve & save' : 'Cancel',async () => {
        const result = await api('review/' + request.id,{decision});
        await refresh();
        set('notice',result.result.answer);
      });
    }
    panel.append(buttons);
    byId('queue').append(panel);
  }
}

async function refresh() {
  const ticket = ++sequence;
  set('notice','');
  try {
    if (page === 'activity') {
      const query = new URLSearchParams({day:byId('day').value,search:byId('search').value,offset});
      const report = await api('report?' + query);
      if (ticket !== sequence) return;
      set('summary',report.summary);
      set('events','');
      for (const event of report.events) row('events',event.message,event.category + ' · ' + new Date(event.happened).toUTCString());
      byId('prev').disabled = offset === 0;
      byId('next').disabled = !report.more;
    } else {
      const data = await api('overview');
      if (ticket !== sequence) return;
      renderSystem(data);
      serviceLights(data.services);

      set('aiState',data.services.inference === 'ready' ? 'Your local AI is ready.' : 'Local AI · ' + data.services.inference);
      if(page!=='lab')set('vpnState','Test tunnel · ' + data.services.vpn_lab);
      set('vpnSummary','Test tunnel ' + data.services.vpn_lab + '. Your device is outside the tunnel.');
      renderHistory(data.history);
      byId('account').hidden = false;
      byId('talk').hidden = false;
      const first = !byId('login').hidden;
      byId('login').hidden = true;
      byId('workspace').hidden = !byId('profilePanel').hidden;
      byId('logout').hidden=false;
      if (first) {
        startHome();
        await loadHousehold();
        if(ticket !== sequence)return;
        loadStats(true);
      }
      if (page === 'overview') {
        checkFilter();
        if (!first) loadStats(true);
      }
    }
  } catch (error) {
    if (ticket === sequence) {set('notice',error.message);if(page!=='activity')checksFailed();}
  }
}

async function ask(instruction) {
  if (byId('ask').inert) return;
  if (page !== 'assistant' && drawer.hidden) toggleDrawer(true);
  byId('ask').inert = true;
  const context = activeContext();
  const log = byId('answer');
  const reply = element('div','Checking…','reply');
  log.append(element('div',instruction,'question'),reply);
  log.scrollTop = log.scrollHeight;
  byId('question').value = '';
  try {
    const response = await api('requests',{id:crypto.randomUUID(),instruction,page:context});
    reply.textContent = response.result.answer;
    if (response.result.explanation) reply.append(element('p',response.result.explanation));
    log.scrollTop = log.scrollHeight;
    if (response.status === 'pending') {
      await refresh();
      if (drawer.hidden && page === 'assistant') subPage('approvals');
      else action(reply,'Review approval',()=>{
        byId('openAdmin').click();
        subPage('approvals');
      });
    }
  } catch (error) {
    reply.textContent = error.message;
    action(reply,'Try again',()=>ask(instruction));
  } finally {
    byId('ask').inert = false;
  }
}

byId('signin').onsubmit = event => {
  event.preventDefault();
  token = byId('key').value.trim();
  byId('key').value = '';
  refresh();
};
byId('logout').onclick = () => location.reload();
byId('day').value = new Date().toISOString().slice(0,10);
byId('filters').onsubmit = event => { event.preventDefault(); offset = 0; refresh(); };
byId('prev').onclick = () => { offset = Math.max(0,offset-50); refresh(); };
byId('next').onclick = () => { offset += 50; refresh(); };
byId('refresh').onclick = () => { refresh(); loadPage(page); };
for (const button of document.querySelectorAll('[data-page]')) button.onclick = () => showPage(button.dataset.page);
byId('ask').onsubmit = event => { event.preventDefault(); ask(byId('question').value.trim()); };
for (const button of document.querySelectorAll('.chips button')) button.onclick = () => ask(button.textContent);
byId('sample').onclick = async () => {
  try {
    const response = await fetch('/guard/monitor',{headers:{'X-DS':'dashboard'}});
    if (!response.ok) throw Error('Open the network dashboard and sign in to AdGuard to collect a sample.');
    set('dnsNote','Samples are saved at most once per minute.');
    await refresh();
  } catch (error) {
    set('dnsNote',error.message);
  }
};
setInterval(() => {
  if (document.hidden || byId('workspace').hidden || byId('ask').inert || document.querySelector('dialog[open]')) return;
  if (['overview','assistant','inbox','server','apps'].includes(page)) refresh();
  if (['adguard','addresses'].includes(page)) loadStats(false);
  if (page === 'lab' && !testing) lab().catch(handleError);
  if (page === 'adult' && filter?.enabled && !byId('prompt').open && byId('person').hidden) checkFilter();
},60000);
