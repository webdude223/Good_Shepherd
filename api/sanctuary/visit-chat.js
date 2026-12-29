import {roomRequest} from './room-request.js';

const panel = byId('visitChat'), log = byId('visitLog'), field = byId('visitText');
const toggle = byId('returnChat'), form = byId('visitForm');
let visit, revision = 0, timer, last = 0;
const summon = byId('summonAgent'), copy = byId('copyVisit');
const invitation = 'Guppi, please join Good Shepherd Cradle now. Check the inbox for new messages every 30 seconds for five minutes and reply there. Stop if the visit ends or I dismiss you.';
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(invitation);
    set('summonResult','Copied. Paste the invitation into Guppi’s ChatGPT conversation.');
  } catch {
    set('summonResult',invitation);
  }
};
summon.onclick = async () => {
  if (summon.disabled) return;
  summon.disabled = true;
  copy.hidden = true;
  set('summonResult','Checking the server connection…');
  try {
    const {status} = await api('guppi/summon',{});
    const messages = {
      unpaired:'Open Start Guppi Chat.command on your Mac to pair the server, then try again.',
      setup:'No automatic connection yet. Guppi hasn’t been notified. Copy the invitation and send it in ChatGPT.',
      sent:'Invitation delivered. Waiting for Guppi to check in…',
      failed:'Delivery failed. Check the tunnel or invite Guppi manually.'
    };
    set('summonResult',messages[status] || 'Unable to confirm delivery.');
    copy.hidden = !['setup','failed'].includes(status);
    await refreshChat();
  } catch (error) {
    set('summonResult',error.message);
  } finally {
    summon.disabled = false;
  }
};
function presence(state, at) {
  const badge = byId('visitPresence');
  badge.dataset.state = state;
  const when = at && new Date(at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  const label = {online:'Guppi is active', offline:'Guppi is idle', empty:'Guppi hasn’t joined', unknown:'Status unavailable'};
  const text = label[state]+(when ? ' · Last active '+when : '');
  if (badge.textContent !== text) badge.textContent = text;
  badge.title = 'Active means Guppi checked this inbox or replied in the past 90 seconds.';
  byId('visitInvite').hidden = state === 'online' || state === 'unknown';
  if (state === 'online') {
    set('summonResult','');
    copy.hidden = true;
  }
}
function display(chat) {
  panel.hidden = !chat;
  for (const id of ['contextLabel','explainPage','chatSlot']) byId(id).hidden = chat;
  const title = chat ? 'Guppi' : 'Quick checks';
  drawer.querySelector('h2').textContent = title;
  drawer.setAttribute('aria-label', title);
  toggle.hidden = chat;
}
function reset() {
  revision++;
  clearTimeout(timer);
  visit = null;
  last = 0;
  log.replaceChildren();
  field.value = '';
  form.inert = true;
  set('summonResult','');
  copy.hidden = true;
  set('visitNote','Checking for a chat visit…');
  presence('unknown');
  display(true);
}
async function request(path, text) {
  const response = await roomRequest('/cradle/'+path, text === undefined ? {} : {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text})
  });
  if (!response.ok) throw Error('Visit unavailable');
  return response.json();
}
function render(messages) {
  if (!messages.length || messages.at(-1).id === last) return;
  last = messages.at(-1).id;
  log.replaceChildren(...messages.map(m => {
    const mine = m.from === 'human';
    const row = element('div','',mine?'visitRow mine':'visitRow');
    const bubble = element('div',m.text,'visitBubble');
    const stamp = element('time',new Date(m.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}));
    stamp.dateTime = new Date(m.at).toISOString();
    row.append(element('span',mine?'You':'Guppi','srOnly'),bubble,stamp);
    return row;
  }));
  log.scrollTop = log.scrollHeight;
  set('visitNote',messages.at(-1).from === 'human' ? 'In Guppi’s inbox. Waiting for a reply.' : 'Only messages in this visit are shared.');
}
async function refreshChat() {
  clearTimeout(timer);
  const ticket = ++revision;
  if (!token || drawer.hidden) return;
  try {
    const {visits, audit} = await request('state');
    if (ticket !== revision) return;
    const matches = visits.filter(v => v.own && v.label === 'Guppi' && v.tools.includes('inbox') && v.tools.includes('reply'));
    const current = matches.length === 1 ? matches[0] : null;
    if (visit && current?.id !== visit.id) {
      log.replaceChildren();
      field.value = '';
      last = 0;
      visit = null;
      set('summonResult','');
      copy.hidden = true;
    }
    if (!current) {
      form.inert = true;
      presence('empty');
      set('visitNote',matches.length ? 'Select a specific visit in Cradle.' : 'Summon Guppi to start a private chat.');
    } else {
      if (!visit) {
        visit = current;
        form.inert = false;
        set('visitNote','Only messages in this visit are shared.');
      }
      const contact = audit.find(a => a.visit === visit.id && ['inbox','reply'].includes(a.event));
      presence(!contact ? 'empty' : Date.now()-contact.at <= 90000 ? 'online' : 'offline',contact?.at);
    }
    if (visit && !panel.hidden) {
      const messages = await request('visits/'+visit.id+'/messages');
      if (ticket === revision) render(messages);
    }
  } catch {
    if (ticket === revision) {
      presence('unknown');
      set('visitNote','Unable to refresh Guppi’s inbox. Retrying…');
    }
  } finally {
    if (ticket === revision) timer = setTimeout(refreshChat, panel.hidden ? 6000 : 2000);
  }
}
form.onsubmit = async event => {
  event.preventDefault();
  const target = visit, text = field.value.trim();
  if (!target || !text || form.inert) return;
  form.inert = true;
  try {
    await request('visits/'+target.id+'/messages',text);
    if (target !== visit) return;
    field.value = '';
    await refreshChat();
  } catch {
    if (target === visit) set('visitNote','Could not confirm delivery. Check the conversation before retrying.');
  } finally {
    if (target === visit) { form.inert = false; field.focus(); }
  }
};
toggle.onclick = () => {
  display(true);
  if (!form.inert) field.focus();
  refreshChat();
};
document.addEventListener('drawer-change', () => {
  reset();
  if (!drawer.hidden && token) refreshChat();
});
document.addEventListener('quick-command', () => display(false));
