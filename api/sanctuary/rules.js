'use strict';
const ruleUI=(()=>{
  const el=element;
  const names={allow:'Always allow',block:'Always block'};
  const badge=kind=>el('b',names[kind],'ruleBadge '+kind);
  const icon=(name,text)=>{const p=el('strong',text,'ruleIcon');p.prepend(glyph(name));return p;};
  const art=name=>{const img=new Image();img.src='/sanctuary/Art/'+name+'.png';img.alt='';return img;};
  const totals=lists=>{
    const on=lists.filter(item=>item.enabled);
    return [on.length+' of '+lists.length,on.every(item=>Number.isFinite(item.count))?on.reduce((n,item)=>n+item.count,0).toLocaleString():'Unavailable'];
  };
  function update(data){
    const safe=data?.controls?.threats,button=byId('threatsOpen');
    button.disabled=typeof safe!=='boolean';
    button.setAttribute('role','switch');
    button.setAttribute('aria-checked',String(safe===true));
    set('safeLabel',button.disabled?'Unknown':safe?'On':'Off');
    button.title=data?.protection===false?'This setting is saved independently. Resume blocking for AdGuard protection.':'Checks website addresses for known scams and harmful software.';
    const lists=data?.lists;
    set('listLabel',Array.isArray(lists)?totals(lists).join(' active · ')+' rules':'Check list status and rule counts.');
    if(!data){
      q('#adguard .blockingCard p').textContent='Couldn’t verify ad blocking. Reconnect to check its status.';
      q('#adguard .blockingCard img').src='/sanctuary/Art/swallow.png';
      return;
    }
    if(data.protection===false&&safe)set('safeLabel','Paused');
    const off=data?.protection===false||data?.filtering===false;
    const bird=q('#adguard .blockingCard img'),src='/sanctuary/Art/blocking-'+(off?'off':'on')+'.png';
    if(bird.getAttribute('src')!==src)bird.src=src;
    q('#adguard .blockingCard p').textContent=off?'AdGuard isn’t blocking ads or trackers right now. Earlier counts still appear.':'AdGuard checks website addresses on devices that use it.';
    if(off)set('dnsPeriod','Earlier activity');
    const counts=byId('threatCounts').children;
    if(counts.length&&!Number.isFinite(data?.stats?.num_replaced_safebrowsing))counts[0].hidden=true;
  }
  async function threatChange(enabled){
    if(enabled){
      const button=byId('threatsOpen');
      button.disabled=true;
      set('safeLabel','Saving…');
      try{await vGuard('change',{kind:'threats',enabled:true});}
      catch(e){
        if(page==='adguard'&&!v2Modal.open)v2Dialog('Couldn’t turn on malware & phishing checks',e.message);
      }finally{await loadStats(true);}
      return;
    }
    const host=v2Dialog('Turn off malware & phishing checks?',
      'AdGuard will stop checking website addresses against its list of known scams and harmful sites. This affects every device that uses AdGuard.');
    host.append(el('p','Your ad blocking and personal rules stay in place.'));
    vFooter(host,'Turn off checks',async b=>{
      await vGuard('change',{kind:'threats',enabled:false});
      await loadStats(true);
      if(b.isConnected)v2Close();
    },v2Close,'Keep protection on');
  }
  async function lists(){
    const host=v2Dialog('Filtering lists','AdGuard uses these lists to check website addresses against known ads and trackers.');
    const state=el('p','Checking AdGuard…');host.append(state);
    try{
      const data=await vGuard('status');
      if(!state.isConnected)return;
      const rows=data.lists;
      if(!Array.isArray(rows))throw Error('List information is unavailable.');
      const summary=el('div','','ruleSummary'),values=totals(rows);
      ['Active lists','Active rules'].forEach((name,i)=>{
        const part=el('div','');part.append(icon(i?'check':'filter',name),el('h2',values[i]));summary.append(part);
      });
      summary.append(art('workshop'));
      const table=el('table','','ruleTable');
      const head=table.createTHead().insertRow();
      for(const title of ['Filter name','Rules','Status'])head.append(el('th',title));
      const body=table.createTBody();
      for(const list of rows){
        const row=body.insertRow();
        row.insertCell().textContent=list.name;
        row.insertCell().textContent=list.count?.toLocaleString()??'—';
        row.insertCell().append(el('b',list.enabled?'On':'Off','ruleBadge '+(list.enabled?'allow':'')));
      }
      state.replaceWith(summary,table,el('p',rows.length?'You can add, remove or change filtering lists in AdGuard tools.':'No filtering lists installed.'));
    }catch(e){if(!state.isConnected)return;state.textContent=e.message;}
    vFooter(host,'Open AdGuard tools',()=>{v2Close();q('#adguard .appLink').click();},v2Close,'Close');
  }
  function protectedSite(domain,example=false){
    const host=v2Dialog('This site stays blocked',example?'Example only. The adult filter protects this address. Always allow cannot override that restriction.':'An exception could override the adult filter. No exception was saved.');
    host.append(vLine(icon('lock',domain),badge('block')));
    vFooter(host,'Back to rules',v2Close,()=>editor('allow'),'Try another site');
  }
  async function save(button,kind,target,enabled){
    try{await vGuard('change',{kind,target,enabled});}
    catch(e){
      if(e.message.startsWith('This site stays blocked')&&button.isConnected)return protectedSite(target);
      throw e;
    }
    if(button.isConnected&&v2Modal.open)await open({kind,target,enabled});
    loadStats(true);
  }
  function remove({action,domain}){
    const host=v2Dialog('Remove this rule?');
    v2Modal.classList.add('ruleCompact');
    host.append(vLine(icon('trash',domain),badge(action)),el('p',action==='block'?'Devices using AdGuard may be able to open this site and its subdomains again. Other filters and restrictions still apply.':'Ordinary filters may block this website and its subdomains again. Other restrictions stay in place.'));
    vFooter(host,'Remove rule',b=>save(b,action,domain,false),v2Close,'Keep rule');
  }
  function editor(kind='block',domain='',review=null){
    const host=v2Dialog(review?'Review your rule':'Add a website','Choose how AdGuard handles this site on devices that use it.');
    const input=vField(host,'Website address',vInput(domain));
    input.placeholder='example.org';input.maxLength=253;input.readOnly=!!review;input.autocapitalize='none';input.spellcheck=false;
    const choices=el('div','','ruleChoices'),why=el('p','');
    const options=Object.keys(names).map(k=>vBtn(names[k],()=>choose(k),k,k==='block'?'ban':'check'));
    function choose(k){
      kind=k;
      options.forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains(k))));
      why.textContent=k==='block'?'AdGuard will block this site and its subdomains, even if they aren’t on a filtering list. Some parts of other websites may also stop working.':'AdGuard will let this site and its subdomains through ordinary ad and tracker filters. This may also let ads and tracking requests through.';
    }
    choose(kind);
    choices.append(...options);
    if(review){
      const box=vLine(icon(kind==='block'?'ban':'check',names[kind]),'All devices using AdGuard');
      box.classList.add('ruleSelected',kind);host.append(box);
      if(!review.active)host.append(el('p','This rule takes effect when AdGuard blocking and filtering are both on.'));
    }else host.append(choices);
    host.append(el('h3','What changes?'),why,icon('lock','Protected adult sites stay blocked.'));
    const next=async b=>{
      if(review)return save(b,kind,domain,true);
      const target=input.value.trim();
      if(!target)throw Error('Enter a website address first.');
      const action=kind;
      try{
        const result=await vGuard('change',{kind:action,target,enabled:true,preview:true});
        if(!b.isConnected||!v2Modal.open||action!==kind||target!==input.value.trim())return;
        if(!result.subdomains||!result.domain||result.action!==action)throw Error('Could not verify the scope of this rule.');
        editor(kind,result.domain,result);
      }catch(e){
        if(e.message.startsWith('This site stays blocked')&&b.isConnected)return protectedSite(target);
        throw e;
      }
    };
    vFooter(host,review?(kind==='block'?'Block website':'Allow website'):'Review rule',next);
    if(review)host.lastChild.prepend(vBtn('Edit rule',()=>editor(kind,domain),'quiet','back'));
    else{input.focus();input.onkeydown=e=>{if(e.key==='Enter')host.querySelector('.primary').click();};}
  }
  async function open(change){
    const host=v2Panel('Rules & exceptions','boundaries','rules'),layout=el('div','','ruleLayout');
    const main=el('section',''),aside=el('section','','sage ruleAside');
    host.append(layout);layout.append(main,aside);
    main.append(el('h2','Rules & exceptions'),el('p','Set a rule for a website and its subdomains. It applies to every device that uses AdGuard.'));
    aside.append(art('gate'),el('h2','How rules work'),icon('ban','Always block'),el('p','Keep a site blocked even when it’s missing from your filtering lists.'),icon('check','Always allow'),el('p','Let a site through if an ordinary filter blocks it by mistake.'),icon('lock','Protected sites stay blocked'),el('p','You can’t use an exception to get around the adult filter.'),vBtn('See a protected example',()=>protectedSite('protected.example',true)));
    const status=el('p','Loading websites…');main.append(status);
    let entries;
    try{
      entries=(await vGuard('status')).entries;
      if(!Array.isArray(entries))throw Error('Website rules are unavailable.');
    }catch(e){status.textContent=e.message;main.append(vBtn('Retry',()=>open()));return;}
    status.remove();
    const search=vInput('','search'),results=el('div','');
    search.placeholder='Search websites';search.setAttribute('aria-label','Search websites');
    const tools=vLine(search,vBtn('Add a website',()=>editor(),'primary','plus'));
    tools.classList.add('ruleSearch');
    if(change){
      const {target,kind,enabled}=change;
      const message=vLine(icon('check','Rule '+(enabled?'saved':'removed')+' for '+target+' and its subdomains.'),vBtn('Undo',()=>enabled?remove({action:kind,domain:target}):editor(kind,target),'quiet'));
      message.classList.add('ruleSelected','allow');message.setAttribute('role','status');main.append(message);
      entries.sort((a,b)=>Number(b.domain===target)-Number(a.domain===target));
    }
    if(entries.length)main.append(tools);
    main.append(results,el('p','Removing a rule restores the usual filters for that website. Other restrictions can still apply.','ruleNote'));
    function render(){
      results.replaceChildren();
      const rows=entries.filter(entry=>entry.domain.includes(search.value.trim().toLowerCase()));
      if(!rows.length){
        results.append(el('h3',entries.length?'No matching websites':'No website rules yet'),entries.length?vBtn('Clear search',()=>{search.value='';render();search.focus();}):vBtn('Add your first website',()=>editor(),'primary','plus'));
        return;
      }
      results.append(el('p',rows.length+(rows.length===1?' website':' websites')));
      const head=vLine('Website','Rule','');head.classList.add('ruleRow');results.append(head);
      rows.forEach(entry=>{
        const {domain,action}=entry;
        const del=vBtn('Remove',()=>remove(entry),'quiet','trash');del.setAttribute('aria-label','Remove '+names[action]+' for '+domain);
        const row=vLine(icon(action==='allow'?'check':'ban',domain),badge(action),del);
        row.classList.add('ruleRow',action);results.append(row);
      });
    }
    search.oninput=render;render();
  }
  byId('threatsOpen').onclick=e=>threatChange(e.currentTarget.getAttribute('aria-checked')!=='true');
  byId('rulesOpen').onclick=()=>open();
  byId('listsOpen').onclick=lists;
  return {open,update};
})();
function openRules(){return ruleUI.open();}
function updateRuleControls(data){ruleUI.update(data);}
