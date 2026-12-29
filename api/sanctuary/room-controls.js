'use strict';
(() => {
  // These links are temporary. No runtime starts in the browser until the owner asks.
  const panel = byId('roomPanel'), host = byId('roomContent');
  byId('roomShortcuts').hidden = !localPreview;
  const robot = byId('agentStatus');
  const states = {
    empty:'No agent present',
    online:'Agent online · Contact within 90 seconds',
    offline:'Agent offline · No contact for over 90 seconds',
    unknown:'Agent status unavailable'
  };
  let pending = false;
  async function updatePresence() {
    if (!token || pending || document.hidden || !byId('login').hidden) return;
    pending = true;
    let state = 'unknown';
    try {
      const result = await api('agent-presence');
      if (Object.hasOwn(states,result.state)) state = result.state;
    } catch { /* Keep the dashboard usable during a connection failure. */ }
    finally { pending = false; }
    robot.dataset.state = state;
    robot.title = states[state];
    robot.setAttribute('aria-label', 'Connection status · '+states[state]);
  }
  setInterval(updatePresence,10000);
  document.addEventListener('visibilitychange',updatePresence);
  document.addEventListener('agent-presence-change',updatePresence);
  robot.onclick = () => {
    byId('roomStatus').click();
    byId('roomClose').textContent = 'Close';
  };
  let generation = 0, dispose;
  const note = text => set('roomNote', text);
  function reset() {
    generation++;
    dispose?.();
    dispose = null;
    host.replaceChildren();
  }
  function leave() {
    reset();
    panel.close();
  }
  panel.addEventListener('close', updatePresence);
  panel.addEventListener('cancel', reset);
  panel.addEventListener('close', () => { if (!panel.open) reset(); });
  byId('roomClose').onclick = leave;

  function bind(id, title, setup) {
    byId(id).onclick = async () => {
      reset();
      const current = generation;
      const alive = () => panel.open && generation === current;
      byId('roomClose').textContent = 'Back to settings';
      set('roomTitle', title);
      note('Connecting…');
      panel.showModal();
      try { await setup(alive); }
      catch (error) { if (alive()) note(error.message); }
    };
  }

  bind('roomServer', 'Cradle · Server admin', async alive => {
    const {mountAdmin} = await import('/sanctuary/kit/admin/index.js');
    if (!alive()) return;
    const box = element('div','');
    box.hidden = true;
    host.append(box);
    const shadow = box.attachShadow({mode:'open'});
    const sheet = document.createElement('link');
    sheet.rel='stylesheet';
    sheet.href='/sanctuary/kit/admin/style.css';
    const theme = document.createElement('link');
    theme.rel='stylesheet';
    theme.href='/sanctuary/room-theme.css';
    const root = element('div','');
    shadow.append(sheet, theme, root);
    const cleanup = await mountAdmin(root);
    if (!alive()) return cleanup();
    dispose = cleanup;
    box.hidden = false;
    note('Good Shepherd · /cradle/mcp · Separate from the original Guppi bridge.');
  });

  bind('roomBrowser', 'Cradle · Browser tools', async alive => {
    const {mountBrowser} = await import('/sanctuary/kit/browser/index.js');
    if (!alive()) return;
    const pages = {
      overview:'Overview shows the network summary and shortcuts.',
      shepherd:'My devices lists saved devices and recent lookup activity.',
      boundaries:'Internet boundaries contains manual pauses and scheduling previews.',
      apps:'Settings contains the development panels and server preferences.'
    };
    note('Test the browser plugin with the public page guide only. Household data, navigation and chat are excluded. Closing this panel ends the test.');
    const status = element('p',''), result = element('p','');
    const buttons = element('div','','line');
    const start = element('button','Start read-only test');
    const stop = element('button','End test');
    const read = element('button','Check page guide');
    const select = document.createElement('select');
    select.setAttribute('aria-label','Page guide');
    for (const key of Object.keys(pages)) select.add(new Option(routes[key][0],key));
    const native = !!(document.modelContext ?? navigator.modelContext)?.registerTool;
    function idle() {
      status.textContent = (native?'WebMCP detected':'WebMCP unavailable · Local checks only')+' · No active test';
      read.disabled = select.disabled = stop.disabled = true;
      start.disabled = false;
      result.textContent = '';
    }
    idle();
    let room;
    dispose = () => room?.close();
    start.onclick = async () => {
      start.disabled = true;
      try {
        room = await mountBrowser({title:'Good Shepherd', guide:'Read-only dashboard guide.', pages,
          enabled:['orientation','read_page'], lifetimeMs:300000, onEnd:idle});
        if (!alive()) return room.close();
        status.textContent = (room.registered.length?'Registered with WebMCP · '+room.registered.join(', '):
          'Local checks only · No native agent connection')+' · Ends '+timestamp(room.expires);
        read.disabled = select.disabled = stop.disabled = false;
      } catch(error) { idle(); status.textContent=error.message; }
    };
    stop.onclick = () => room?.close();
    read.onclick = async () => {
      try { result.textContent = await room.call('read_page',{page:select.value}); }
      catch (error) { result.textContent=error.message; }
    };
    buttons.append(start,select,read,stop);
    host.append(status,buttons,result);
  });

  bind('roomStatus', 'Cradle · Connection status', async alive => {
    const {roomRequest} = await import('/sanctuary/room-request.js');
    if (!alive()) return;
    const content = element('div','');
    const controls = element('div','','line');
    const refresh = element('button','Check again');
    const legacy = element('button','Open original bridge');
    legacy.onclick = () => {leave(); showPage('assistant');};
    controls.append(refresh,legacy);
    host.append(content,controls);
    let checking=false;
    async function check() {
      if(checking || !alive() || document.hidden) return;
      checking=refresh.disabled=true;
      await updatePresence();
      const [runtime,bridge] = await Promise.allSettled([
        roomRequest('/cradle/state').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}),
        api('overview')
      ]);
      checking=refresh.disabled=false;
      if(!alive())return;
      content.replaceChildren();
      content.append(element('p', robot.title));
      function info(title,detail){
        content.append(element('b',title),element('p',detail));
      }
      if(runtime.status==='fulfilled'){
        const {visits,audit}=runtime.value;
        info('Server plugin · /cradle/mcp', 'Online · '+visits.length+' active visits · '+visits.filter(v=>v.lastSeen).length+' have contacted the server');
        for(const v of visits)info(v.label+' · '+v.role,(v.lastSeen?'Last contact '+timestamp(v.lastSeen):'Waiting for agent')+' · '+v.tools.join(', '));
        info('Last five events',audit.slice(0,5).map(a=>timestamp(a.at)+' · '+a.event).join(' / ')||'No events since startup.');
      } else info('Server plugin · /cradle/mcp',runtime.reason.message);
      if(bridge.status==='fulfilled'){
        const {cradle:v,services}=bridge.value;
        info('Original Guppi bridge · /mcp',v ? (v.orientation_only?'Orientation only':'Standard visit')+' · '+(v.seen?'Last contact '+timestamp(v.seen*1000):'Waiting for agent'):'No active key');
        info('Good Shepherd',Object.entries(services).map(([k,s])=>(labels[k]||k)+' · '+s).join(' / '));
      } else info('Good Shepherd',bridge.reason.message);
      info('Browser integration',(document.modelContext ?? navigator.modelContext)?.registerTool?'WebMCP detected':'Local checks only');
      note('Checked '+timestamp(Date.now())+' · Local status only. A visit does not confirm a cloud connection.');
    }
    refresh.onclick=check;
    const timer=setInterval(check,10000);
    dispose=()=>clearInterval(timer);
    await check();
  });
})();
