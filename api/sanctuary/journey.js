'use strict';
const lessons=[
  [
    "What is a home network?",
    "Your home network connects the devices in your house. They can use Wi-Fi or a cable to talk to each other and share an internet connection.",
    "Your phone can turn on a smart lamp across the room. Both devices use your home network to pass the message along.",
    "iot"
  ],
  [
    "What does a router do?",
    "Your router directs messages between your home and the internet. When a reply comes back, it helps that reply reach the right device.",
    "You open a recipe on your laptop while someone streams a movie. The recipe comes back to your laptop and the movie keeps playing on the TV.",
    "static"
  ],
  [
    "What is Good Shepherd?",
    "Think of Good Shepherd as an airlock between your home and the internet. In this example, the server checks a request on its way out and the reply on its way back.",
    "Your router asks for a recipe site’s address. The server checks that the reply matches the request. A separate request for an ad stops at the server.",
    "airlock"
  ],
  [
    "What is DNS?",
    "DNS is the internet’s address book. Your device looks up the name you entered to find the number it needs to reach the site. Apps look up addresses, too.",
    "Imagine typing example.org into your browser. In this illustration, the address book returns 192.0.2.10, so the browser knows where to go.",
    "dns"
  ],
  [
    "How do you block ads and trackers?",
    "One page can ask for several addresses. A filter can stop requests for known ads and trackers while letting the rest of the page load. Some ads may still appear.",
    "An article and its banner ad come from different addresses. The filter can stop the banner while you keep reading the article.",
    "blocked"
  ],
  [
    "What is a VPN?",
    "A VPN makes a private tunnel to a VPN server. It encrypts traffic that takes that route. The tunnel ends at the server, and your request continues to the website.",
    "A hotel’s Wi-Fi can see a connection to the VPN. The site you visit can still recognize you if you sign in. A local test alone won’t put you on this route.",
    "vpn"
  ],
  [
    "What is an IP address?",
    "An IP address tells a network where to send information, like a number on a mailbox. It can change, and several devices can share one public address.",
    "Your laptop and phone can have different addresses at home. A website may see the same public address when either device visits.",
    "ip"
  ],
  [
    "What are internet boundaries?",
    "Boundaries give you a way to pause selected sites. You review the list before applying a manual pause. Trying a schedule in preview leaves your network unchanged.",
    "For a quiet dinner, you could pause social media and leave your recipe site available. You decide when to lift the pause.",
    "pauses"
  ],
  [
    "What does the Adult filter do?",
    "The Adult filter can block known adult sites on devices using your home filter. You can add safeguards to help you stick with your choice. No filter catches everything.",
    "With a time lock, you can choose daytime hours for turning the filter off. Outside those hours, the filter stays on.",
    "static"
  ],
  [
    "How can the AI assistant help?",
    "Ask Good Shepherd a question in your own words. It can explain what it sees and suggest a next step. You review proposed changes and decide whether to approve them.",
    "If a video keeps freezing, the assistant can help you check your speed before you decide whether anything needs to change.",
    "static"
  ],
  [
    "What can monitoring tell me?",
    "Good Shepherd can count requests for website addresses and show which ones were blocked. These counts can’t tell you what someone read or how much data a device used.",
    "A burst of requests from your TV might be a software update. Check the time and the addresses before deciding whether it needs attention.",
    "static"
  ],
  [
    "What do internet speeds mean?",
    "Download speed tells you how fast you receive data. Upload speed tells you how fast you send it. Both are measured in megabits per second, or Mbps.",
    "Watching a movie uses your download speed. Sending a video to a friend uses your upload speed. Here, 50 Mbps carries five times as much data as 10 Mbps.",
    "mbps"
  ]
];
const practiceSteps=[
  [
    "Start with what needs you",
    "Your dashboard flags changes worth a look. Here, a TV made more requests than usual. Open the alert to see what happened."
  ],
  [
    "Make this space yours",
    "Choose widgets to keep your favorite tools on the dashboard. Hiding a widget leaves the service running."
  ],
  [
    "Check your protection",
    "A flying swallow means blocking is on. Pausing it affects devices using AdGuard. You can review exceptions below the bird."
  ],
  [
    "Check where traffic goes",
    "The map shows future locations. Open Connection details to check the local test. This test leaves your internet route alone."
  ],
  [
    "Recognize a device",
    "Open the living room TV to see its recent address requests. An address lookup can come from a background update."
  ],
  [
    "Try a speed test",
    "Start speed test checks your home server’s internet connection. See sample results shows what to expect without running a test."
  ],
  [
    "Try a bedtime rule",
    "Choose a group and set quiet hours. Try a time after midnight to see how an overnight rule would work. Group rules are previews."
  ],
  [
    "Explore your safeguards",
    "Review setup explains the filter, your options and any waiting period before changes. Opening setup leaves protection unchanged."
  ],
  [
    "Ask about a device",
    "Try asking why the TV is busy. Good Shepherd can explain the activity and suggest a change. You decide whether to approve it."
  ],
  [
    "Choose your alerts",
    "Alert settings lets you choose which changes you hear about. Find your appearance and walkthrough preferences under Settings."
  ]
];

const journey=byId('journey'),journeyKey='gs.owner.tutorial.v2';
let lessonCleanup=()=>{};
function freshGuide(){return {version:2,stage:'welcome',position:0,completed:[],skipped:[],invited:false};}
let guideProgress=freshGuide();
try{
  const saved=JSON.parse(localStorage.getItem(journeyKey));
  if(saved&&typeof saved==='object')guideProgress={...guideProgress,...saved};
}catch{ /* Private browsing can disable local storage. */ }
function saveGuide(){
  try{localStorage.setItem(journeyKey,JSON.stringify(guideProgress));}
  catch{set('notice','Walkthrough progress is available only until this page closes.');}
}
function dog(pose){
  const img=new Image();img.src='/sanctuary/Sheepdog/'+pose+'.png';img.alt='';img.className='sheepdog';return img;
}
function leaveGuide(){
  lessonCleanup();lessonCleanup=()=>{};
  journey.close();journey.replaceChildren();tutorialMenu();
}
journey.oncancel=e=>{e.preventDefault();leaveGuide();};
function guideScreen(stage,position=0){
  lessonCleanup();lessonCleanup=()=>{};
  Object.assign(guideProgress,{stage,position,invited:true});saveGuide();
  journey.className=stage==='welcome'?'firstWelcome':stage;
  const frame=element('div','','guideFrame'),head=vLine(document.querySelector('header .brand').cloneNode(true));
  head.append(vBtn(stage==='complete'?'Review lessons':'Skip walkthrough',()=>{
    if(stage==='complete'){leaveGuide();showPage('help');return;}
    leaveGuide();
  },'quiet'));
  if(stage==='lesson')head.append(vBtn('Continue later',leaveGuide));
  frame.append(head);
  journey.replaceChildren(frame);
  if(!journey.open)journey.showModal();
  journey.scrollTop=0;
  if(stage==='lesson')lessonScreen(frame,position);
  else if(stage==='practice')practiceScreen(frame,position);
  else{
    const done=stage==='complete',card=element('section','','welcomeCard'),text=element('div','');
    text.append(element('b',done?'Walkthrough complete':'Your first visit','guideKicker'),
      element('h1',done?'You’re all set.':'Welcome to Good Shepherd.'),
      element('p',done?'Your dashboard is ready. You can check your connection, see your devices or ask Good Shepherd a question whenever you like.':'Get to know your home network, then take a guided tour. You can pause at any time.'));
    if(!done)text.querySelector('h1').replaceChildren('Welcome to',element('br',''),'Good Shepherd.');
    if(done)text.append(element('p','Your home settings stayed just as you left them during the tour.','vNotice'),vBtn('Open my dashboard',()=>{leaveGuide();showPage('overview');},'primary'));
    else{
      for(const [n,title,description] of [[1,'Learn the basics','12 short, illustrated lessons'],[2,'Try the controls','10 steps with no changes to your settings']]){
        const row=element('div','','guideOption'),label=element('div',title);
        label.append(element('span',description,'tag'));row.append(element('span',n,'medal'),label);text.append(row);
      }
      text.append(vLine(vBtn('Start with the basics',()=>guideScreen('lesson'),'primary'),vBtn('Jump to the tour',()=>guideScreen('practice'),'quiet')));
    }
    card.append(text,byId(stage+'Art').content.cloneNode(true));
    frame.append(card,element('p','You can return to these lessons from Settings or Help & terms.','guideNote'));
  }
  const heading=frame.querySelector('h1,h2');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
}
function markGuide(id,skip){
  for(const field of ['completed','skipped'])guideProgress[field]=guideProgress[field].filter(x=>x!==id);
  guideProgress[skip?'skipped':'completed'].push(id);saveGuide();
}
const lookup=byId('lookup');
let stopLookupScene=()=>{};
lookup.onclose=()=>{
  stopLookupScene();stopLookupScene=()=>{};
  byId('lookupContent').replaceChildren();
};
function quickTopic(index){
  lookup.showModal();
  lessonScreen(byId('lookupContent'),index,true);
  lookup.scrollTop=0;
}
function lessonScreen(frame,index,quick=false){
  const [title,body,example,key]=lessons[index],n=index+1;
  const card=element('section','','lessonCard'),meter=element('div','','lessonMeter');
  for(let i=0;i<12;i++)meter.append(element('span','',i<=index?'past':''));
  if(quick){
    const heading=element('h2',title);heading.id='lookupTitle';
    card.append(element('b','Network basics','guideKicker'),heading);
  }else card.append(vLine(element('b','Part 1 of 2   /   Network basics','guideKicker'),element('b','Lesson '+n+' of 12')),meter,element('h1',title));
  const stage=element('div','','sceneStage');card.append(stage);
  if(key==='static'){
    const img=new Image();img.src='/sanctuary/Motion/learn'+String(n).padStart(2,'0')+'.svg';img.alt=example;stage.append(img);
  }else{
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),button=element('button','Play animation'),nextCheck=element('button','Next check'),caption=element('span','','tag'),tools=vLine(caption);
    if(key==='airlock')tools.append(nextCheck);
    tools.append(button);stage.append(svg,tools);
    try{const cleanup=playSanctuaryScene({svg,button,nextCheck,caption,key,artRoot:new URL('/sanctuary/',location.href).href,label:example});if(quick)stopLookupScene=cleanup;else lessonCleanup=cleanup;}
    catch{stage.replaceChildren();if(key==='airlock'){const img=new Image();img.src='/sanctuary/Motion/learn03.svg';img.alt=example;stage.append(img);}}
  }
  const tip=element('div','','lessonExample');tip.append(glyph('book'),element('b','Example'),element('span',example));
  if(quick){card.append(element('p',body),tip);frame.append(card);return;}
  const advance=skip=>{markGuide('lesson'+index,skip);if(n===12)guideScreen('practice');else guideScreen('lesson',n);};
  const nav=vLine(vBtn('Previous',()=>index?guideScreen('lesson',index-1):guideScreen('welcome'),'','back'),vBtn('Skip this lesson',()=>advance(true),'quiet'),vBtn(n===12?'Start the tour':'Next lesson',()=>advance(false),'primary'));
  card.append(element('p',body),tip,nav);
  frame.append(card,vBtn('Skip lessons and start the tour',()=>guideScreen('practice'),'quiet guideNote'));
}
// The tour uses only the following examples. No live nodes, fetches or service handlers.
const practiceData=[
  ['Overview','Review alert','Living room TV has been busy','81 requests · 24 blocked. A background update could explain the activity.','cabin'],
  ['Overview','Choose widgets','Choose widgets','Hide or show cards without turning off any protection.','cabin'],
  ['Ads & trackers','Pause blocking','Ad blocking is on','Pause and resume blocking in this example.','blocking-on'],
  ['VPN','Connection details','Your regular route','Local test connected · Internet VPN off. Your browsing still uses the ordinary connection.','tunnel'],
  ['My devices','Living room TV','Living room TV','Smart home · 192.0.2.8 · 81 requests · 24 blocked.','room'],
  ['Speed test','See sample results','Sample results','169.2 Mbps download · 21.4 Mbps upload · 18 ms response time.','hare'],
  ['Internet boundaries','Explore group rules','Bedtime preview','Friday 10 PM to Saturday 7 AM. Choose a time on Saturday to test this example.','gate'],
  ['Adult filter','Review setup','Choose your safeguards','Try a time lock and a partner password. No filter or messages will be activated.','gate-on'],
  ['Ask Good Shepherd','Why is the TV busy?','A background update is possible.','The TV made 81 address requests. A request doesn’t tell us what anyone watched.','assistant-on'],
  ['Notifications','Alert settings','Choose your alerts','Pick the changes you would like to hear about.','night']
];
function practiceScreen(frame,index){
  const [title,copy]=practiceSteps[index],[pageName,label,detail,message,art]=practiceData[index];
  frame.replaceChildren();
  const sample=element('div','','sampleHouse'),rail=element('aside',''),body=element('div','');
  rail.append(document.querySelector('header .brand').cloneNode(true));
  for(const [item,icon] of [['Overview','grid'],['Ads & trackers','shield'],['VPN','link'],['My devices','devices'],['Speed test','speed'],['Notifications','bell'],['Internet boundaries','moon'],['Adult filter','leaf'],['Ask Good Shepherd','spark'],['Help & terms','book'],['Settings','settings']]){
    const link=element('div',item,item===pageName?'chosen':'');link.prepend(glyph(icon));rail.append(link);
  }
  const top=vLine(element('h1',pageName),element('span','Sample household','chip'));
  const hero=element('section','','vHero'),lead=element('div',''),blocks=element('div','','grid two');
  lead.append(element('h2',index<2?'Welcome home, Jamie.':detail),element('p',index<2?'Your living room TV made more requests than usual.':copy));
  const target=vBtn(label,openSample,'primary');
  target.id='practiceTarget'+index;(index===1?top:lead).append(target);hero.append(lead,picture(art));
  const stats=element('section','');stats.append(element('h2','DNS activity'),element('h1','45.1% blocked'),element('p','501 requests · 226 blocked · 275 allowed'));
  const ai=element('section','','sage');ai.append(element('h2','How can I help?'),dog('listening'));
  blocks.append(stats,ai);body.append(top,hero,blocks);sample.append(rail,body);
  const coach=element('section','','coach'),skip=vBtn('Skip tour',leaveGuide,'quiet');
  const nav=vLine(vBtn('Back',()=>index?guideScreen('practice',index-1):guideScreen('lesson',11)),vBtn('Continue later',leaveGuide,'quiet'),vBtn(index===9?'Finish tour':'Next step',()=>{
    markGuide('practice'+index,false);if(index===9)guideScreen('complete');else guideScreen('practice',index+1);
  },'primary'));
  coach.append(vLine(element('b','Practice tour','chip'),element('span','Step '+(index+1)+' of 10'),skip),element('h2',title),element('p',copy),nav);
  frame.append(sample,coach);
  function place(){
    const r=target.getBoundingClientRect(),height=coach.offsetHeight;
    const beside=r.right+coach.offsetWidth+42<innerWidth;
    coach.style.left=(beside?r.right+28:Math.max(10,Math.min(innerWidth-coach.offsetWidth-16,r.left-32)))+'px';
    coach.style.top=Math.max(8,Math.min(innerHeight-height-10,beside?r.top-36:r.bottom+height+20<innerHeight?r.bottom+20:r.top-height-20))+'px';
  }
  const observer=new ResizeObserver(place);observer.observe(sample);observer.observe(coach);
  window.addEventListener('resize',place);journey.addEventListener('scroll',place);place();
  lessonCleanup=()=>{observer.disconnect();window.removeEventListener('resize',place);journey.removeEventListener('scroll',place);};
  function openSample(){
    const modal=element('dialog','','tourTry');
    modal.append(element('b','Practice only','chip'),element('h2',detail),element('p',message));
    const options={1:['DNS activity','VPN','My devices'],2:['Block ads and trackers'],7:['Time lock','Partner password'],9:['New devices','Repeated blocks']};
    for(const name of options[index]||[]){
      const line=element('label',name,'vLine vNotice'),box=vInput('','checkbox');box.checked=index!==7;line.append(box);modal.append(line);
    }
    if(index===6){
      const input=vField(modal,'Saturday',vInput('02:00','time')),out=element('p','');
      input.oninput=()=>{out.textContent=input.value<'07:00'?'Inside the Friday pause.':'Outside the Friday pause.';};input.oninput();modal.append(out);
    }
    modal.append(vBtn('Back to tour',()=>modal.close(),'primary'));
    modal.onclose=()=>{modal.remove();target.focus();};journey.append(modal);modal.showModal();
  }
}
function tutorialMenu(){
  byId('tutorialMenu')?.remove();
  const menu=element('div','','vStack');menu.id='tutorialMenu';
  const head=element('section','','sage'),lead=vLine(dog('explaining'),element('h2','A little refresher'));
  if(['lesson','practice'].includes(guideProgress.stage))lead.append(vBtn('Continue walkthrough',()=>guideScreen(guideProgress.stage,guideProgress.position),'primary'));
  lead.append(vBtn('Start from the beginning',()=>guideScreen('welcome')));
  head.append(lead);
  const lists=element('div','','grid two');
  for(const [name,data,stage] of [['Network basics',lessons,'lesson'],['Try the controls',practiceSteps,'practice']]){
    const card=element('section','');card.append(element('h2',name));
    data.forEach(([label],i)=>{
      const button=vBtn(String(i+1).padStart(2,'0')+'   '+label,()=>stage==='lesson'?quickTopic(i):guideScreen(stage,i),'route');
      button.append(glyph(guideProgress.completed.includes(stage+i)?'check':'chevron'));card.append(button);
    });lists.append(card);
  }
  menu.append(head,lists);byId('help').prepend(menu);
}
function firstVisit(){
  tutorialMenu();
  if(!guideProgress.invited)guideScreen('welcome');
}
byId('resumeTour').onclick=()=>{
  if(['lesson','practice'].includes(guideProgress.stage))guideScreen(guideProgress.stage,guideProgress.position);
  else guideScreen('welcome');
};
byId('resetTour').onclick=async()=>{
  if(await promptChoice('Restart your walkthrough?','Only lesson and practice progress will be cleared.',false,'Restart')){
    guideProgress=freshGuide();tutorialMenu();guideScreen('welcome');
  }
};
