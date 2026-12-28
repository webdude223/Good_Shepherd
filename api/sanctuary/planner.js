'use strict';
const groupTargets={All:'All devices',Trusted:'Household',Guest:'Guests',IoT:'Smart home',Restricted:'Restricted'};
const ruleDays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const categoryDomains={Gaming:['steampowered.com','roblox.com','epicgames.com'],Gambling:['draftkings.com','fanduel.com'],Shopping:['amazon.com','ebay.com'],News:['cnn.com','bbc.com'],Entertainment:['imdb.com','twitch.tv']};
function groupCatalog(){return {...household?.catalog,...categoryDomains};}
function ruleDescription(s){
  const when=s.mode==='scheduled'?friendlyTime(s.start)+' – '+friendlyTime(s.end)+(s.end<s.start?' next day':''):s.mode==='always'?'All day':'Daily allowance';
  return (s.days.length===7?'Every day':s.days.map(i=>ruleDays[i]).join(', '))+' · '+when+
    (s.minutes?' · '+s.minutes+' min per device':'')+' · '+(s.cooldown?s.cooldown+' min wait':'No wait');
}
async function openPlanner(data){
  const host=v2Panel('Internet boundaries','boundaries');
  if(!data){
    host.textContent='Loading group rules…';
    try{data=await vGuard('boundaries');}
    catch(e){host.replaceChildren(element('section',e.message),vBtn('Retry',()=>openPlanner()));return;}
    if(byId('v2Panel').hidden||page!=='boundaries')return;
    host.replaceChildren();
  }
  const hero=element('section','','vHero'),lead=element('div','','vActions');
  lead.append(vLine(element('h2','Rules by device group'),element('span','Local preview','chip caution')),
    element('p','Try a schedule or a daily limit. These rules don’t change internet access.'),
    vBtn('Add rule',()=>editGroup(),'primary','plus'),vBtn('Test a website',()=>testGroup(data)),vBtn('Rule history',()=>{
      const modal=v2Dialog('Rule history','Last 20 changes to local previews.');
      for(const event of data.events)modal.append(element('div',event.category+' · '+groupTargets[event.profile]+' · '+event.action+' · '+timestamp(event.happened),'vNotice'));
      if(!data.events.length)modal.append(element('p','No changes yet.'));
    }));
  hero.append(lead,picture('gate'));host.append(hero,element('h2','Saved rules ('+data.rules.length+')'));
  if(!data.rules.length)host.append(element('section','Start with a group and the websites you want to pause.'));
  for(const rule of data.rules){
    const panel=element('section',''),description=element('div',''),actions=element('div','','vActions');
    description.append(element('b',rule.category+' · '+groupTargets[rule.profile]),element('span',ruleDescription(rule.settings),'tag'));
    if(rule.unlock_at){
      const remaining=Math.ceil((Date.parse(rule.unlock_at)-Date.parse(data.now))/60000);
      description.append(element('p',(rule.proposal?.settings?'Requested change · '+ruleDescription(rule.proposal.settings):'Removal requested')+' · '+(remaining>0?'Ready '+timestamp(rule.unlock_at)+' ('+remaining+' min at last check)':'Ready for confirmation')));
      actions.append(vBtn('Cancel request',()=>changeGroup(rule,'cancel')));
      if(remaining>0)actions.append(vBtn('Check again',()=>openPlanner()));
      else actions.append(vBtn('Confirm change',()=>confirmGroup(rule,rule.proposal?.settings||null,true),'primary'));
    }else{
      actions.append(vBtn('Edit rule',()=>editGroup(rule)),vBtn('Remove',()=>confirmGroup(rule,null)));
    }
    panel.append(vLine(medal('moon'),description,actions));host.append(panel);
  }
  host.append(vBtn('Manage adult safeguards',()=>showPage('adult'),'quiet','leaf'));
}
byId('openPlanner').onclick=()=>openPlanner();
async function changeGroup(rule,action,settings=null){
  const data=await vGuard('boundaries',{profile:rule.profile,category:rule.category,action,settings,revision:rule.revision||null,removal:action==='request'&&!settings});
  await openPlanner(data);
}
function confirmGroup(rule,settings,ready=false){
  const wait=!ready&&rule.settings?.cooldown;
  const host=v2Dialog((settings?'Change ':'Remove ')+rule.category+'?',groupTargets[rule.profile]+' · '+ruleDescription(rule.settings));
  if(settings)host.append(element('p','New rule · '+ruleDescription(settings)));
  if(wait)host.append(element('p','Your current rule stays in place. After '+wait+' minutes, return here to confirm or cancel.','vNotice'));
  vFooter(host,wait?'Start wait':settings?'Save changes':'Remove rule',()=>changeGroup(rule,wait?'request':settings?'save':'remove',settings));
}
function editGroup(rule){
  const draft=structuredClone(rule?.settings||{mode:'scheduled',days:[0,1,2,3,4,5,6],start:1320,end:420,minutes:0,cooldown:0});
  let target=rule?.profile||'Trusted',category=rule?.category||'Social media';
  function scope(){
    const host=v2Dialog('Who needs a break?','Step 1 of 3 · Local preview');
    const group=vField(host,'Device group',vSelect(groupTargets,target));
    const choices=Object.keys(groupCatalog()).concat('Custom');
    if(rule&&!choices.includes(category)&&!category.startsWith('Custom: '))choices.push(category);
    const type=vField(host,'Website group',vSelect(Object.fromEntries(choices.map(x=>[x,x])),category.startsWith('Custom: ')?'Custom':category));
    const name=vField(host,'Group name',vInput(category.slice(8)));
    const domains=vField(host,'Websites, separated by commas',element('textarea',''));
    type.disabled=group.disabled=name.disabled=!!rule;
    type.onchange=()=>{
      name.parentElement.hidden=type.value!=='Custom';
      domains.value=(type.value===category&&draft.domains?.length?draft.domains:groupCatalog()[type.value]||[]).join(', ');
      if(type.value==='Custom'&&category.startsWith('Custom: '))domains.value=draft.domains.join(', ');
      domains.readOnly=type.value!=='Custom';
    };type.onchange();
    vFooter(host,'Choose hours',()=>{
      target=group.value;category=type.value;
      if(category==='Custom'){
        if(!/^[a-z0-9 _-]{1,48}$/i.test(name.value.trim()))throw Error('Give this group a short name using letters or numbers.');
        category='Custom: '+name.value.trim();
      }
      draft.domains=domains.value.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
      if(type.value==='Custom'&&!draft.domains.length)throw Error('Add at least one domain, such as example.org.');
      schedule();
    });
  }
  function schedule(){
    const host=v2Dialog('When should it pause?','Step 2 of 3 · '+groupTargets[target]+' · '+category);
    const days=element('div','','vSegments');
    function paint(){[...days.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(draft.days.includes(i))));}
    ruleDays.forEach((label,i)=>days.append(vBtn(label,()=>{draft.days=draft.days.includes(i)?draft.days.filter(d=>d!==i):[...draft.days,i].sort();paint();})));
    paint();
    const presets=element('div','','vActions');
    for(const [label,values] of Object.entries({'Every day':[0,1,2,3,4,5,6],Weekdays:[1,2,3,4,5],Weekends:[0,6]}))presets.append(vBtn(label,()=>{draft.days=values;paint();},'quiet'));
    host.append(presets,days);
    const type=vField(host,'Pause type',vSelect({scheduled:'During a schedule',always:'All day',budget:'Daily allowance'},draft.mode));
    const times=vLine();host.append(times);
    const start=vField(times,'From',vInput(clock(draft.start),'time')),end=vField(times,'Until',vInput(clock(draft.end),'time'));
    const limit=vField(host,'Minutes per device, reset at midnight',vInput(draft.minutes||30,'number'));
    type.onchange=()=>{times.hidden=type.value!=='scheduled';limit.parentElement.hidden=type.value!=='budget'&&!(type.value==='scheduled'&&draft.minutes);};type.onchange();
    host.append(element('p','Household time · '+(filter?.zone||'local')+'. Overnight hours continue into the next morning. DNS cannot measure time watched.','vNotice'));
    vFooter(host,'Choose wait',()=>{
      if(!draft.days.length)throw Error('Choose a start day.');
      const a=start.valueAsNumber/60000,b=end.valueAsNumber/60000,m=limit.parentElement.hidden?0:limit.valueAsNumber;
      if(type.value==='scheduled'&&(!Number.isFinite(a+b)||a===b))throw Error('Choose different start and end times.');
      if(!Number.isInteger(m)||m<0||m>1440||(type.value==='budget'&&!m))throw Error('Choose 1–1,440 minutes.');
      Object.assign(draft,{mode:type.value,start:a||0,end:b||0,minutes:m});wait();
    },scope,'Back');
  }
  function wait(){
    const host=v2Dialog('Add a waiting period?','Step 3 of 3 · Wait before changing or removing a saved rule.');
    const delay=vField(host,'Waiting period',vSelect({0:'No wait',...(draft.cooldown===1?{1:'1 minute'}:{}),15:'15 minutes',60:'1 hour',1440:'24 hours'},draft.cooldown));
    const summary=element('p','','vNotice');host.append(summary);
    delay.onchange=()=>{draft.cooldown=Number(delay.value);summary.textContent=category+' · '+groupTargets[target]+' · '+ruleDescription(draft);};delay.onchange();
    vFooter(host,rule?'Review change':'Save preview',()=>rule?confirmGroup(rule,draft):changeGroup({profile:target,category},'save',draft),schedule,'Back');
  }
  scope();
}
function testGroup(data){
  const host=v2Dialog('Test a website','This checks saved previews without opening the website. Other filters may still apply.');
  const site=vField(host,'Website',vInput()),group=vField(host,'Group',vSelect(profileNames,'Trusted'));
  group.querySelector('[value=Archived]').remove();
  const bar=vLine();host.append(bar);
  const day=vField(bar,'Day',vSelect(ruleDays,1)),time=vField(bar,'Local time',vInput('22:00','time')),used=vField(bar,'Minutes used',vInput(0,'number'));
  const answer=element('p','','vNotice');answer.setAttribute('role','status');host.append(answer);
  vFooter(host,'Check website',()=>{
    const domain=new URL('https://'+site.value.trim().replace(/^https?:\/\//,'')).hostname;
    if(!domain.includes('.')||!time.value||!Number.isInteger(used.valueAsNumber)||used.valueAsNumber<0)throw Error('Enter a website, time and usage in minutes.');
    const matches=data.rules.filter(r=>(r.profile===group.value||r.profile==='All')&&(r.settings.domains?.length?r.settings.domains:groupCatalog()[r.category]||[]).some(x=>domain===x||domain.endsWith('.'+x)));
    answer.textContent=matches.map(r=>{const [blocked,why]=evaluateBoundary(r.settings,+day.value,time.valueAsNumber/60000,+used.value);return r.category+' · '+(blocked?'Would pause. ':'Would allow. ')+why;}).join(' ')||'No matching preview rule for this website.';
  },v2Close,'Close');
}
