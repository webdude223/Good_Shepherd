'use strict';

function vector(viewBox,label,markup) {
  const host = element('div','','art');
  // Only fixed illustrations and numeric chart coordinates go into SVG.
  host.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+viewBox+'" fill="none" role="img">'+markup+'</svg>';
  host.firstChild.setAttribute('aria-label',label);
  return host;
}

function dnsDisplay(id,stats,caption) {
  const host = byId(id);
  const totals = element('div','','totals');
  const requests = stats.num_dns_queries;
  const blocked = stats.num_blocked_filtering;
  const rate = requests && blocked != null ? (100*blocked/requests).toFixed(1)+'% of all lookups' : 'Ads, trackers and other rules';
  for (const [key,label,hint] of [
    ['dns_queries','DNS requests','Website addresses your devices looked up'],
    ['blocked_filtering','Blocked by rules',rate],
    ['replaced_parental','Adult sites blocked','Adult content filter matches'],
    ['replaced_safebrowsing','Threats blocked','Known dangerous addresses']
  ]) {
    const card = element('div','');
    card.append(element('strong',label),element('b',stats['num_'+key]?.toLocaleString() ?? '—'),element('span',hint));
    const series = stats[key] || [];
    if (series.length > 1 && series.every(Number.isFinite)) {
      const peak = Math.max(...series,1);
      const points = series.map((v,i)=>[240*i/(series.length-1),52-48*v/peak].join(',')).join(' ');
      card.append(vector('0 0 240 56',label+' over time. Peak '+Math.max(...series)+' per interval.',
        '<polygon fill="currentColor" opacity=".13" points="0,56 '+points+' 240,56"/><polyline stroke="currentColor" stroke-width="2" points="'+points+'"/>'));
    } else card.append(element('span','No trend available','noTrend'));
    totals.append(card);
  }
  host.replaceChildren(element('p',caption),totals,element('p','Lines run from oldest to newest. Each has its own scale. A single page can ask for many addresses.'));
  if (id !== 'dnsStats') return;
  const columns = element('div','','columns rankings');
  for (const [label,items] of [['Most requested addresses',stats.top_queried_domains],['Most blocked addresses',stats.top_blocked_domains]]) {
    const panel = element('div','');
    panel.append(element('h2',label));
    const rows = (items || []).flatMap(x=>Object.entries(x)).filter(([,n])=>Number.isFinite(n)).sort((a,b)=>b[1]-a[1]).slice(0,5);
    if (!rows.length) panel.append(element('p','No addresses recorded.'));
    for (const [domain,count] of rows) {
      const line = element('div','','line');
      const bar = element('progress','');
      bar.max = rows[0][1] || 1;
      bar.value = count;
      bar.setAttribute('aria-label',domain);
      line.append(element('span',domain),element('b',count.toLocaleString()),bar);
      panel.append(line);
    }
    columns.append(panel);
  }
  host.append(columns);
}

const verses = [
  ['Be strong and of a good courage.','Joshua 1:9'],
  ['What time I am afraid, I will trust in thee.','Psalm 56:3'],
  ['I can do all things through Christ which strengtheneth me.','Philippians 4:13'],
  ['Create in me a clean heart, O God; and renew a right spirit within me.','Psalm 51:10'],
  ['Thy word is a lamp unto my feet, and a light unto my path.','Psalm 119:105'],
  ['The LORD is my shepherd; I shall not want.','Psalm 23:1'],
  ['Be not overcome of evil, but overcome evil with good.','Romans 12:21'],
  ['Watch ye, stand fast in the faith, quit you like men, be strong.','1 Corinthians 16:13'],
  ['Casting all your care upon him; for he careth for you.','1 Peter 5:7'],
  ['My grace is sufficient for thee.','2 Corinthians 12:9']
];
let verseIndex = 0;
function rotateVerse() {
  const [text,ref] = verses[verseIndex++ % verses.length];
  byId('verse').replaceChildren('“'+text+'” ',element('small',ref+' · KJV'));
}

const drawings = {
  pc:'M3 4h26v18H3zM16 22v5m-7 1h14',
  phone:'M10 2h12q2 0 2 2v24q0 2-2 2H10q-2 0-2-2V4q0-2 2-2M14 26h4',
  tv:'M2 7h28v18H2zM9 25l-4 4m18-4 4 4M11 2l5 5 5-5',
  router:'M3 18h26v9H3zM7 18V8m18 10V8M12 11q4-4 8 0m-6 3q2-2 4 0M7 23h1m4 0h1',
  server:'M3 3h26v11H3zM3 18h26v11H3zM8 8h1m0 15H8m9-15h7m-7 15h7',
  web:'M30 16a14 14 0 1 1-28 0 14 14 0 0 1 28 0M2 16h28M16 2q-13 14 0 28 13-14 0-28',
  bin:'M4 8h24M12 7V3h8v4M7 8l2 21h14l2-21M13 13v10m6 0V13',
  lock:'M6 14h20v15H6zM10 14V9a6 6 0 0 1 12 0v5M16 20v4',
  clock:'M30 16a14 14 0 1 1-28 0 14 14 0 0 1 28 0M16 7v9l7 3',
  pin:'M16 30Q-7 3 16 2q23 1 0 28M20 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  mail:'M2 6h28v20H2zM2 6l14 12L30 6',
  book:'M16 7Q9 3 2 5v21q7-2 14 2 7-4 14-2V5q-7-2-14 2v21',
  speed:'M3 24a14 14 0 1 1 26 0H3M16 21l7-10M6 15l2 1m8-9v3',
  shield:'M16 2L4 7v7q0 10 12 16 12-6 12-16V7zM10 15l4 4 8-8',
  chat:'M3 5h26v18H14l-8 6v-6H3zM9 12h14m-14 5h9',
  play:'M30 16a14 14 0 1 1-28 0 14 14 0 0 1 28 0M12 9l11 7-11 7z',
  stop:'M30 16a14 14 0 1 1-28 0 14 14 0 0 1 28 0M6 26L26 6',
  lights:'M9 1h14v30H9zM15 8h2m-2 8h2m-2 8h2'
};
function icon(name,x=16,y=16,size=32,color='#77e5c1') {
  return `<g transform="translate(${x-size/2} ${y-size/2}) scale(${size/32})"><path d="${drawings[name]}" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
function symbolFor(name) { return vector('0 0 32 32',name,icon(name)); }
function nodeArt(x,y,type,label,color) {
  return `<rect x="${x-36}" y="${y-36}" width="72" height="72" rx="18" fill="#112d36" stroke="#325260"/>`+icon(type,x,y,40,color)+
    `<text x="${x}" y="${y+60}" fill="#e1f0f5" text-anchor="middle" font-size="17" font-weight="600">${label}</text>`;
}
function wire(path,color='#548b92') {
  return `<path d="${path}" stroke="${color}" stroke-width="3" stroke-dasharray="5 6" stroke-linecap="round"/>`;
}
function traveler(path,mood,delay,duration=5) {
  const color = ['#77e5c1','#ff8b8b','#ffc877'][mood];
  return `<g opacity="0"><circle r="15" fill="${color}" stroke="#071721" stroke-width="2"/>
    <path stroke="#092127" stroke-width="2.4" stroke-linecap="round" d="M-5 -3v1m10-1v1M-5 5q5 ${mood?-6:6} 10 0 ${mood===1?'M-8 -8l5 2m6 0 5-2':''}"/>
    <animateMotion path="${path}" dur="${duration}s" begin="${delay}s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.06;.89;1" dur="${duration}s" begin="${delay}s" repeatCount="indefinite"/></g>`;
}
function flow(nodes) {
  const line = 'M70 64H530';
  return vector('0 0 600 150',nodes.map(n=>n[1]).join(' → '),wire(line)+
    nodes.map(([name,label],i)=>nodeArt(70+i*460/(nodes.length-1),64,name,label)).join('')+
    traveler(line,0,0,4));
}
function networkScene(vpn) {
  const outbound='M66 152H638';
  const source='M66 54H125Q146 54 146 78V135Q146 152 165 152H225';
  const lower='M66 250H125Q146 250 146 226V169Q146 152 165 152H225';
  const drop='M420 152V271';
  let art = wire(source)+wire(lower)+wire(outbound);
  if (vpn) art += '<rect x="65" y="127" width="355" height="50" rx="25" fill="#1f655e" opacity=".68" stroke="#77e5c1"/>'+icon('lock',320,98,34);
  else art += wire(drop,'#ff8b8b')+nodeArt(420,271,'bin','Blocked','#ff8b8b');
  art += nodeArt(66,54,'phone','Phone')+nodeArt(66,152,'pc','Computer')+nodeArt(66,250,'tv','Smart TV')+
    nodeArt(225,152,'router','Router')+nodeArt(420,152,'server',vpn?'VPN server':'AdGuard server').replace('y="212"','y="94"')+nodeArt(638,152,'web','Internet');
  art += traveler(outbound,0,-1,6)+traveler('M638 152H66',0,-4,6);
  if (!vpn) art += traveler(source+'H420V271',1,-2.5,6)+traveler(lower+'H420V271',2,-5,6);
  else art += traveler(source+'H638',0,1.8,6)+traveler(lower+'H638',0,4,6);
  return vector('0 0 710 350',vpn?'Traffic travels through an encrypted tunnel to a VPN server.':'The router sends address requests to AdGuard. Allowed requests continue. Blocked ones go to the bin.',art);
}

const stories = {
  guard:['What is AdGuard?',()=>networkScene(false),
    'Your computer asks for a website’s address. In this example the router sends that question to AdGuard. The green face goes on to look up the address and brings the answer back.',
    'The same page asks for an ad and a tracker. AdGuard recognizes the red and amber requests and stops them at the bin. It checks addresses, not everything inside a page.'],
  vpn:['How does a VPN protect me?',()=>networkScene(true),
    'Imagine sending a letter in a locked tube. People sharing your Wi-Fi can see the tube, but can’t read what is inside it.',
    'The VPN server opens the tube and forwards your request. Only traffic routed through it gets that protection. The demo on this Mac leaves your regular internet connection unchanged.'],
  adult:['Turning protection off',()=>flow([['clock','Time window'],['pin','Future location'],['lock','Confirm twice'],['mail','Notify']]),
    'First, you must be inside the unlock window you chose. You can edit those hours only while the filter is off.',
    'Planned for mobile • A location lock would also require you to be in your chosen place. It is not active yet.',
    'After two confirmations, AdGuard switches the filter off. Good Shepherd then tries to notify your saved contacts. Delivery needs a working message service. Practice sends nothing.'],
  limits:['A break from distractions',()=>flow([['play','Open a site'],['server','AdGuard'],['stop','Blocked']]),
    'Choose a group, then apply your choices to AdGuard. Devices using it will be refused those addresses. Scheduled hours are a preview.'],
  devices:['Where requests come from',()=>flow([['tv','Smart TV'],['router','Router'],['server','Activity log']]),
    'For example, a TV checking for updates can cause a burst of address lookups. A spike is a reason to check, not proof of a problem.'],
  ai:['Ask about a problem',()=>flow([['chat','Ask'],['server','Check'],['mail','Reply']]),
    'Try asking “Is everything working?” Your local assistant can summarize recent problems and explain what to check next.']
};
function openStory(title,graphic,paragraphs) {
  set('storyTitle',title);
  const scene = byId('scene');
  scene.replaceChildren(graphic,...paragraphs.map(p=>element('p',p)));
  const svg = graphic.querySelector('svg');
  if (svg?.querySelector('animate')) {
    const pause = element('button','Pause animation');
    const update = paused=>{
      if (paused) svg.pauseAnimations(); else svg.unpauseAnimations();
      pause.textContent = paused ? 'Play animation' : 'Pause animation';
    };
    pause.onclick = ()=>update(!svg.animationsPaused());
    scene.append(pause);
    update(matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  byId('story').showModal();
  byId('story').scrollTop = 0;
}
byId('story').onclose = ()=>byId('scene').replaceChildren();
for (const button of document.querySelectorAll('[data-story]')) {
  button.onclick = ()=>{
    if (button.dataset.story === 'speed') return speedGuide();
    const [title,draw,...copy] = stories[button.dataset.story];
    openStory(title,draw(),copy);
  };
}

const metaphors = [
  ['web','Website name','book','Address book','pin','IP address','DNS stands for Domain Name System. Think of looking up a friend’s name to find their street address.'],
  ['stop','Ad request','shield','Filter','bin','Discarded','Like a doorman turning away an uninvited guest while letting you in.'],
  ['pin','Envelope','router','Postal route','pin','Your mailbox','An IP address tells the network where to deliver a reply.'],
  ['lock','Your letter','lock','Locked tube','server','VPN server','Only the two ends can open the tube.'],
  ['speed','Data','speed','Pipe width','pc','Download','A wider pipe can carry more water every second. Mbps means megabits per second.'],
  ['clock','Send','web','Destination','clock','Reply','A stopwatch measures how long you wait for a reply, like hearing an echo.'],
  ['tv','Smart TV','router','Home Wi-Fi','web','Internet','Everyday things can ask for updates just like your phone.'],
  ['phone','Your phone','chat','Order','server','Kitchen','Like a restaurant kitchen, the server takes a request and prepares a response.'],
  ['play','Practice','shield','Safe copy','pc','Preview','Like a flight simulator, the controls work without moving the real plane.'],
  ['lights','On','lights','Attention','lights','Off','Like traffic lights, the color tells you what to do at a glance.']
];
Object.entries(guide).forEach(([term,detail],i)=>{
  const [first,a,middle,b,last,c,analogy] = metaphors[i];
  const panel = element('details','');
  const summary = element('summary','');
  const copy = element('span','');
  copy.append(element('b',term),element('p',detail));
  summary.append(symbolFor(['book','stop','pin','lock','speed','clock','tv','server','play','lights'][i]),copy);
  panel.append(summary);
  panel.ontoggle = ()=>{
    if (!panel.open) { panel.querySelector('.illustration')?.remove(); return; }
    const art = element('div','','illustration');
    const diagram = flow([[first,a],[middle,b],[last,c]]);
    if (term === 'Status lights') {
      diagram.querySelectorAll('g path').forEach((p,i)=>p.setAttribute('stroke',['#77e5c1','#ffca87','#ff8b8b'][i]));
    }
    diagram.querySelectorAll('animateMotion').forEach(m=>m.parentNode.remove());
    art.append(diagram,element('p',analogy));
    panel.append(art);
  };
  byId('terms').append(panel);
});

const servicesByDomain = {
  'tiktok.com':['TikTok','play'],'facebook.com':['Facebook','chat'],'instagram.com':['Instagram','camera'],
  'x.com':['X','chat'],'reddit.com':['Reddit','chat'],'snapchat.com':['Snapchat','camera'],
  'youtube.com':['YouTube','play'],'youtu.be':['Video links','play'],'youtube-nocookie.com':['Embedded videos','tv'],'googlevideo.com':['Video delivery','play'],
  'netflix.com':['Netflix','tv'],'hulu.com':['Hulu','tv'],'disneyplus.com':['Disney+','tv'],
  'primevideo.com':['Prime Video','play'],'max.com':['Max','tv'],'peacocktv.com':['Peacock','tv'],
  'web.whatsapp.com':['WhatsApp Web','phone'],'discord.com':['Discord','headset'],'messenger.com':['Messenger','chat'],
  'web.telegram.org':['Telegram Web','send'],'slack.com':['Slack','chat']
};
Object.assign(drawings,{
  camera:'M3 8h6l3-4h8l3 4h6v20H3zM22 17a6 6 0 1 1-12 0 6 6 0 0 1 12 0',
  headset:'M3 22v-6a13 13 0 0 1 26 0v6m-26-5h6v9H3zM23 17h6v9h-6zM27 26l-4 4h-6',
  send:'M2 14L30 3 20 29l-6-10zM14 19L30 3'
});
function showSites(name,sites) {
  const grid = element('div','','siteGrid');
  for (const domain of sites) {
    const [label,type] = servicesByDomain[domain] || [domain,'web'];
    const tile = element('div','');
    const mark = symbolFor(type);
    const marks = {'TikTok':'♪','Facebook':'f','X':'X','Reddit':'r','Netflix':'N','Hulu':'h','Disney+':'D','Max':'M','Peacock':'P','Slack':'#'};
    if (marks[label]) {
      mark.replaceChildren(element('strong',marks[label]));
    }
    tile.append(mark,element('b',label),element('span',domain));
    grid.append(tile);
  }
  openStory(name,grid,['These are the website addresses in this group. Apps may use other addresses too.']);
}

const grades = [
  [10,'Very slow','off','Basic browsing may feel sluggish.'],
  [25,'Slow','warn','Best for light use on one device.'],
  [100,'Good','ok','Video calls and everyday streaming.'],
  [500,'Fast','ok','Multiple people streaming and downloading.'],
  [1000,'Very fast','ok','Large downloads and busy households.'],
  [Infinity,'Gigabit+','ok','At least one gigabit per second.']
];
function speedGrade(speed) {
  return grades.find(([limit])=>speed<limit).slice(1);
}
function speedGuide() {
  const scale = element('div','','scale');
  let from = 0;
  const current = parseFloat(byId('internetRate').querySelector('strong')?.textContent);
  grades.forEach(([limit,label,style,hint],index)=>{
    const row = element('div','');
    const selected = current >= from && current < limit;
    const range = limit === Infinity ? '1,000+' : from+' – under '+limit;
    const bar = element('progress','');
    bar.max = grades.length;
    bar.value = index+1;
    row.append(element('b',range+' Mbps · '+label+(selected?' · Your result':''),style),bar,element('span',hint));
    scale.append(row);
    from = limit;
  });
  openStory('How fast is that?',scale,['These are rough download ranges for home use. Your plan comparison shows how much of your advertised speed reached this Mac.',
    'Mbps means megabits per second. Eight megabits make one megabyte. At 200 Mbps a file can download at about 25 megabytes per second under ideal conditions.']);
}

function speedChart(readings,days) {
  const host = byId('historyPlot');
  host.replaceChildren();
  const good = readings.filter(r=>r.down>0 && r.up>0);
  const failures = readings.length-good.length;
  set('historyNote',good.length+(good.length===1?' completed test':' completed tests')+(failures?' · '+failures+(failures===1?' failed test':' failed tests'):''));
  if (!good.length) {
    host.append(element('p','No completed internet tests in this range. Run a speed test to add a reading.'));
    return;
  }
  const end = Date.now();
  const start = days ? end-days*86400000 : Math.min(Date.parse(readings[0].measured),end-3600000);
  const max = Math.max(1,Math.ceil(good.reduce((n,r)=>Math.max(n,r.down,r.up),0)));
  const x = r=>60+675*Math.min(1,Math.max(0,(Date.parse(r.measured)-start)/(end-start)));
  const y = n=>190-160*n/max;
  const tick = (cx,cy,text,align='end')=>`<text x="${cx}" y="${cy}" fill="#adc8d3" font-size="15" text-anchor="${align}">${text}</text>`;
  let body='';
  for (let i=0;i<=4;i++) {
    const n=max*i/4;
    body+=wire('M60 '+y(n)+'H735','#2d4954')+tick(51,y(n)+5,Number(n.toFixed(2)));
  }
  for (const [field,color] of [['down','#77e5c1'],['up','#95b6ff']]) {
    let path='',points='',move=true;
    for (const row of readings) {
      if (!row.down || !row.up) {move=true;continue;}
      path+=(move?'M':'L')+x(row)+' '+y(row[field]);
      move=false;
      points+=`<circle cx="${x(row)}" cy="${y(row[field])}" r="4" fill="${color}"><title>${timestamp(row.measured)} · ${row[field].toFixed(1)} Mbps</title></circle>`;
    }
    body+='<path d="'+path+'" stroke="'+color+'" stroke-width="3"/>'+points;
  }
  const dateLabel = ms=>new Date(ms).toLocaleString(undefined,end-start<=86400000?{hour:'numeric',minute:'2-digit'}:{month:'short',day:'numeric',year:'2-digit'});
  body+=tick(60,218,dateLabel(start),'start')+tick(398,218,dateLabel((start+end)/2),'middle')+tick(735,218,'Now');
  const legend=element('div','','line rate');
  legend.append(element('b','Download · Mbps','ok'),element('b','Upload · Mbps','upload'));
  host.append(legend,vector('0 0 760 230','Internet download and upload history in megabits per second',body));
  if (good.length===1) host.append(element('p','Your first result is on the chart. A second test will start the trend line.'));
  const list = element('details','');
  list.append(element('summary','View individual tests'));
  for (const r of readings.slice().reverse()) list.append(element('p',timestamp(r.measured)+' · '+
    (r.down && r.up ? r.down.toFixed(1)+' down / '+r.up.toFixed(1)+' up (Mbps)' : 'Test failed')));
  host.append(list);
}
let historyVersion=0;
async function loadHistory() {
  const request=++historyVersion;
  const days=Number(byId('range').value);
  const data=await api('connection-history?days='+days);
  if (request!==historyVersion) return;
  speedChart(data.readings,days);
  for (const key of ['daily','watch']) {
    const button=byId(key);
    button.disabled=false;
    button.textContent=(data[key]?'Stop ':'Enable ')+(key==='daily'?'daily speed test':'internet checks');
    button.onclick=async()=>{
      const question=key==='daily'?'Run a speed test every 24 hours?':'Check internet availability?';
      const info=key==='daily'?'Apple’s test uses substantial data. The first test may run immediately if you have no recent reading.':'The server will try to connect to Cloudflare and, if needed, Google at each service check. No browsing history is sent.';
      if (!data[key] && !await promptChoice(question,info)) return;
      button.disabled=true;
      try {await api('checks/'+key,{enabled:!data[key]});await loadHistory();}
      catch(error) {handleError(error);button.disabled=false;}
    };
  }
  set('dailyNote',data.daily?'Daily testing on. This Mac and its helper must be running.':'Daily testing off. Each internet test adds a point to the graph.');
  set('watchNote',(data.watch?'Internet checks on. '+(data.checked?'Last checked '+timestamp(data.checked)+'. ':'Awaiting first check. '):'Internet checks off. ')+
    'Server and VPN incidents are kept for '+data.retention+' days. Brief interruptions between checks can be missed.');
  const labels={vpn_lab:'VPN test tunnel',api:'Server',redis:'Server cache',postgres:'Server database'};
  set('dropouts',data.gaps.length?'':'No dropouts recorded during this period.');
  for (const g of data.gaps) {
    row('dropouts',labels[g.source] || g.source,timestamp(g.started)+' — '+(g.ended?timestamp(g.ended):'No recovery recorded'));
  }
  if (data.gaps.length) byId('dropouts').append(element('p','A monitoring gap means the server missed checks. An internet failure could be Wi-Fi, the router or the provider. A failed speed test alone does not establish an outage.'+(data.truncated?' Showing the latest 50 incidents.':'')));
}
byId('range').onchange=()=>loadHistory().catch(handleError);
