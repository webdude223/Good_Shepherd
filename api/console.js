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

async function api(path, body) {
  const session = token;
  const response = await fetch('/owner/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {'X-DS':'dashboard', Authorization:'Bearer ' + session, 'Content-Type':'application/json'},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90000)
  });
  const data = await response.json();
  if (session !== token) throw Error('Session changed.');
  if (response.status === 401 && !byId('workspace').hidden) location.reload();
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
  page = name;
  for (const button of document.querySelectorAll('[data-page]')) {
    const selected = button.dataset.page === page;
    byId(button.dataset.page).hidden = !selected;
    if (selected) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  refresh();
}

function renderSystem(data) {
  const states = Object.entries(data.services);
  const failed = states.filter(([,state]) => !['ready','connected','disabled'].includes(state));
  set('stamp', 'Local server · ' + timestamp(Date.now()));
  set('headline', failed.length ? 'Services need attention' : 'Service checks passed');
  set('health', failed.length ? failed.map(([key]) => labels[key]).join(', ') :
    'Core services responding · WireGuard test tunnel connected');
  set('services','');
  for (const [key,state] of states) {
    const line = row('services',labels[key]);
    const normal = ['ready','connected','disabled'].includes(state);
    line.append(element('span', state, normal ? 'ok' : 'warn'));
    action(line,'Check',() => ask('Diagnose ' + key));
  }
  const m = data.metrics;
  const gib = bytes => (bytes / 1073741824).toFixed(1);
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
  row('config','History retention',data.retention + ' days · DS_RETENTION_DAYS in .env');
  row('config','Val bridge',data.bridge ? 'Credential configured · owner approval required' : 'Disabled');
  row('config','Network policies','Profiles and schedules are simulated');
}

function renderHistory(history) {
  for (const id of ['alerts','queue','devices','network','inventory','badge','sampling']) set(id,'');
  if (!history) {
    for (const id of ['alerts','queue','network']) set(id,'History unavailable. Check PostgreSQL.');
    return;
  }
  const {alerts, approvals, network, devices, monitor} = history;
  set('sampling',monitor ? 'Last recorded check · ' + timestamp(monitor.last_check) : 'Waiting for the first check');
  set('inventory',devices.length + ' saved devices');
  for (const device of devices) row('devices',device.name,device.profile + ' · ' + device.id.slice(0,8));
  if (network) {
    const d = network.details;
    const protection = d.protection === true ? 'on' : d.protection === false ? 'off' : 'unknown';
    set('network','DNS protection ' + protection + ' · ' + d.queries + ' requests · ' + d.blocked +
      ' blocked · ' + d.clients + ' clients over 15 minutes ending ' + timestamp(network.happened) +
      (d.partial ? ' · Partial sample' : ''));
  } else set('network','Waiting for an authenticated DNS sample.');
  if (!alerts.length) set('alerts','No open alerts.');
  for (const alert of alerts) {
    const line = row('alerts',alert.message,timestamp(alert.happened) + (alert.acknowledged ? ' · Acknowledged' : ''));
    for (const decision of alert.acknowledged ? ['resolve'] : ['acknowledge','resolve']) {
      action(line,decision === 'resolve' ? 'Resolve' : 'Acknowledge',async () => {
        await api('alerts/' + alert.kind + '/' + alert.id,{decision});
        await refresh();
      });
    }
  }
  set('badge',approvals.length || '');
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
      renderHistory(data.history);
      byId('login').hidden = true;
      byId('workspace').hidden = byId('logout').hidden = false;
    }
  } catch (error) {
    if (ticket === sequence) set('notice',error.message);
  }
}

async function ask(instruction) {
  if (byId('ask').inert) return;
  byId('ask').inert = true;
  set('answer','Checking…');
  try {
    const response = await api('requests',{id:crypto.randomUUID(),instruction});
    set('answer',response.result.answer);
    if (response.status === 'pending') showPage('approvals');
  } catch (error) {
    set(page === 'overview' ? 'answer' : 'notice',error.message);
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
byId('refresh').onclick = refresh;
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
  if (!document.hidden && !byId('workspace').hidden && page === 'overview' && !byId('ask').inert) refresh();
},60000);
