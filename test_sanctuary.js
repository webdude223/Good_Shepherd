// Run from the repo root with Playwright installed. All browser traffic is intercepted.
const {chromium}=require('playwright');
const fs=require('fs');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage({viewport:{width:1440,height:960}});
page.setDefaultTimeout(3200);
const errors=[],posts=[],deliveries=[],loginHeaders=[];
const fakeOwner='ab12'.repeat(16);
page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
const history={alerts:[],approvals:[],devices:[],network:null,monitor:{interval_seconds:60}};
const overview={history,applications:[],services:{api:'ready',postgres:'ready',redis:'ready',vpn_lab:'connected'},metrics:{cpu_cores:4,memory:47000000,disk_used:13000000000,disk_total:90000000000},retention:90};
const catalog={'Social media':['instagram.com','reddit.com','facebook.com','x.com','tiktok.com','snapchat.com'],YouTube:['youtube.com','youtu.be','youtube-nocookie.com','googlevideo.com'],Streaming:['netflix.com','hulu.com','disneyplus.com','primevideo.com','max.com','peacocktv.com'],Messaging:['web.whatsapp.com','discord.com','messenger.com','web.telegram.org','slack.com']};
const selected={'Social media':catalog['Social media'].slice(0,3)};
const draft=Object.values({...catalog,...selected}).flat();
let localMode=false,sessionIdle=15,quickPin='',signedOut=false;
const data={
  activity:[{domain:'news.example.org',reason:'Allowed',time:'2026-05-01T01:00:00Z'}],overview,household:{active:true,demo:[],catalog,groups:Object.keys(catalog),selected,sites:0,revision:1,override:'normal',profile:{first:'Alex',name:'Alex',avatar:0,plan:180,lat:38,lon:-96}},
  blocks:{active:[],selected:draft,count:0,planned:draft.length,matches:false,available:true},
  boundaries:{rules:[],events:[],now:new Date().toISOString()},recent:{clients:[],queries:Array(15).fill(0),blocked:Array(15).fill(0),sampled:new Date().toISOString()},
  status:{entries:[],lists:[],controls:{threats:true,adult:false},protection:true,filtering:true,stats:{num_dns_queries:501,num_blocked_filtering:226,num_replaced_parental:0,num_replaced_safebrowsing:0,time_units:'hours',dns_queries:Array(24).fill(20),
   top_queried_domains:Array.from({length:5},(_,i)=>({['service'+i+'.example.org']:26-i*4})),top_blocked_domains:Array.from({length:5},(_,i)=>({['ads'+i+'.example.org']:10-i}))}},
  filter:{enabled:false,allowed:true,protection:true,options:{},preferences:{},start:600,end:1140,zone:'America/Chicago',channels:{},people:[],waiting:0},
  lab:{worker:'running',busy:null,probe:{state:'connected',ms:1.8},speeds:{internet:null,tunnel:null}},
  shepherd:{devices:[],history:[],series:[],limits:{burst:60,blocks:10,unknown:true}},
  'connection-history':{readings:[],gaps:[],retention:90},sites:[],report:{events:[],summary:'No events'},requests:{result:{answer:'Sample answer'}},log:[]
};
await page.route('**/*',async r=>{
 const url=new URL(r.request().url()),path=url.pathname;
 if(url.origin!=='http://127.0.0.1:8100')return r.abort();
 if(path==='/boundaries.js')return r.fulfill({path:'api/boundaries.js'});
 if(path==='/server'||path.startsWith('/server/')||path.startsWith('/sanctuary/')){
   const src=path==='/server'?'api/console.html':'api'+path.replace('/server/','/');
   if(path==='/server'&&localMode)return r.fulfill({contentType:'text/html',body:fs.readFileSync(src,'utf8').replace('<body class="sanctuary">','<body class="sanctuary" data-local-preview>')});
   if(!fs.existsSync(src))throw Error(src);
   return r.fulfill({path:src,headers:{'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'"}});
 }
 const k=path.split('/').pop();
 if(path==='/owner/cradle/invite'){
   overview.cradle={actor:'agent-test',expires:Math.floor(Date.now()/1000)+3600};
   return r.fulfill({json:{visit:overview.cradle,key:'temporary-test-key'}});
 }
 if(path==='/owner/cradle/revoke'){
   overview.cradle=null;
   return r.fulfill({json:{visit:null}});
 }
 if(path==='/owner/cradle-view'){
   const body=r.request().postDataJSON();
   assert.deepEqual(Object.keys(body).sort(),['actor','page','tab']);
   return r.fulfill({json:{visit:overview.cradle,open:body.page==='assistant'?'vpn':null}});
 }
 if(path.startsWith('/owner/session/')||path==='/owner/unlock'){
   const req=r.request().postDataJSON();
   if(k==='logout'){signedOut=true;quickPin='';}
   if(k==='start'){loginHeaders.push(r.request().headers().authorization);signedOut=false;quickPin='';}
   if(k==='unlock'&&(!quickPin||req.pin!==quickPin))return r.fulfill({status:403,json:{detail:'Incorrect PIN'}});
   if(req.idle)sessionIdle=req.idle;
   if(req.pin!=null&&k==='update')quickPin=req.pin;
   return r.fulfill({json:{access:'fake-access',ticket:'fake-ticket',idle:sessionIdle,remaining:43000,quick:!!quickPin}});
 }
 if(r.request().method()==='POST')posts.push(path);
 if(['/owner/lab/start','/owner/lab/stop'].includes(path)){
   data.lab.worker=k==='start'?'running':'stopped';
   data.lab.probe.state=k==='start'?'connected':'stopped';
   return r.fulfill({json:{queued:true}});
 }
 if(path==='/owner/filter/test-message'){
   const req=r.request().postDataJSON();
   if(req.confirm)deliveries.push(req);
   return r.fulfill({json:{message:'Hello Sample',ready:true,accepted:true}});
 }
 if(path==='/owner/filter/settings'){
 const {people,selection,password,location,lat,lon}=r.request().postDataJSON();
 data.filter.people=people;
 if(selection)Object.assign(data.filter.preferences,selection);
 if(password)data.filter.password_ready=true;
 if(location)Object.assign(data.filter.preferences,{location,lat,lon,geo:true});
 data.filter.revision++;
 return r.fulfill({json:{saved:true}});
 }
 if(path==='/owner/filter/coordinates'){
 const home=r.request().postDataJSON().address===data.household.profile.address;
 return r.fulfill({json:{address:'Example destination',lat:home?37:39,lon:-75}});
 }
 if(path==='/owner/filter/toggle'){
 const req=r.request().postDataJSON();
 if(!req.step)return r.fulfill({json:{challenge:'fake'}});
 data.filter.enabled=true;return r.fulfill({json:{verified:true}});
 }
 if(path==='/owner/adguard'&&r.request().method()==='POST'){
   data.status.protection=r.request().postDataJSON().enabled;
   return r.fulfill({json:{}});
 }
 if(path==='/owner/switches'){
   const body=r.request().postDataJSON();
   assert.equal(body.revision,data.household.revision);
   Object.assign(data.household,body,{revision:body.revision+1});
   return r.fulfill({json:{saved:true}});
 }
 if(path==='/owner/blocks'&&r.request().method()==='POST'){
   assert.equal(url.searchParams.get('revision'),String(data.household.revision));
   return r.fulfill({json:{count:3,planned:3,matches:true,active:selected['Social media'],selected:selected['Social media'],available:true}});
 }
 if(path==='/owner/plan')return r.fulfill({status:503,json:{detail:'Example save failure'}});
 if(path.startsWith('/owner/shepherd/'))return r.fulfill({json:[]});
 if(path==='/guard/change'){
   const body=r.request().postDataJSON();
   return r.fulfill({json:{domain:body.target,action:body.kind,active:true,subdomains:true}});
 }
 if(!(k in data))return r.abort();
 return r.fulfill({json:data[k]});
});
await page.goto('http://127.0.0.1:8100/server');
await page.fill('#key','wrong paste — …');await page.click('#signin button');
await page.waitForSelector('#sessionError:text("64-character")');
assert.deepEqual(loginHeaders,[]);
await page.fill('#key','“'+fakeOwner.slice(0,20)+'\u200b '+fakeOwner.slice(20)+'”');await page.click('#signin button');
await page.waitForSelector('#widgets');await page.waitForSelector('.ring');
assert.deepEqual(loginHeaders,['Bearer '+fakeOwner]);
assert.match(await page.innerText('#homeStats'),/45.1%/);assert.match(await page.innerText('#homeStats'),/275/);
const go=async key=>{await page.evaluate(key=>showPage(key),key);await page.waitForSelector('#'+key);await page.waitForTimeout(75);};
const snap=async name=>{
 await page.evaluate(()=>document.fonts.ready);
 const w=page.viewportSize().width;
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 if(overflow>1){console.log('overflow',w,name,overflow);errors.push('overflow '+name);}
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+w+'.png',animations:'disabled'});
};
await page.waitForSelector('#journey[open]');
await snap('welcome');
await page.click('#journey button:text("Start with the basics")');
for(let n=1;n<=12;n++){
 await page.waitForSelector('#journey :text("Lesson '+n+' of 12")');
 if(n===3){await page.click('#journey button:text("Next check")');await snap('learn03');}
 assert.equal(await page.locator('.sceneStage svg,.sceneStage img').count()>=1,true);
 await page.click('#journey .primary');
}
for(let n=1;n<=10;n++){
 await page.click('#practiceTarget'+(n-1));
 await page.click('.tourTry button:text("Back to tour")');
 if(n===2)await snap('tour02');
 await page.click('.coach button.primary');
}
await page.click('#journey button:text("Open my dashboard")');
assert.deepEqual(posts,[]);
await page.click('#widgets [data-view=assistant]');
await page.click('#inviteAgent');
await page.waitForSelector('#agentSecret');
assert.equal(await page.inputValue('#agentKey'),'temporary-test-key');
await page.click('#hideAgent');
assert.equal(await page.inputValue('#agentKey'),'');
await page.check('#sharePanel');
await page.waitForSelector('#vpn');
await page.click('#stopSharing');
await go('assistant');
await page.click('#revokeAgent');
await page.waitForSelector('#inviteAgent');
assert.equal(await page.isVisible('#shareLabel'),false);
for(const [width,height] of [[1440,960],[1024,768],[390,844]]){
 await page.setViewportSize({width,height});
 for(const key of ['overview','adguard','addresses','vpn','places','lab','shepherd','speed','boundaries','review','adult','setup','assistant','inbox','help','apps','server','activity']){
   await go(key);await snap(key);
   if(key==='adguard'){
     assert.match(await page.innerText('.dnsLegend'),/45.1%/);
     assert.match(await page.innerText('.dnsLegend'),/275 requests/);
     assert.equal(await page.locator('.filterControls .route small').count(),4);
     await page.click('#freshSample');assert.equal(await page.locator('#yes').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');await page.click('#prompt [value=no]');
   }
   if(key==='server'&&width>767){
     const boxes=await page.locator('#server>.grid>section').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().top));
     assert.equal(boxes[0],boxes[1]);assert.equal(boxes[2],boxes[3]);
   }
   if(key==='overview'){
     assert.equal(await page.isVisible('#homeStatus'),false);
     assert.equal(await page.isVisible('#homeAction'),false);
     await page.click('#topAction');await page.waitForSelector('#choices label');await snap('widgets');
     const checkbox=page.locator('#choices input').first();
     await checkbox.uncheck();
     assert.equal(await checkbox.evaluate(el=>el.offsetWidth),21);
     await checkbox.check();
     await page.click('#topAction');
     assert.equal(await page.locator('.infoButton').count(),0);
   }
   if(key==='help'){
     const progress=await page.evaluate(()=>localStorage.getItem('gs.owner.tutorial.v2'));
     await page.locator('#tutorialMenu .route').nth(2).click();
     await page.click('#lookup button:text("Next check")');await snap('definition');
     assert.equal(await page.isVisible('#journey'),false);
     await page.click('#lookup .closeX');
     await page.locator('#tutorialMenu .route').first().click();
     await page.mouse.click(3,3);
     assert.equal(await page.isVisible('#lookup'),false);
     assert.equal(await page.evaluate(()=>localStorage.getItem('gs.owner.tutorial.v2')),progress);
   }
   if(key==='review')assert.match(await page.innerText('#reviewTitle'),/18 selected/);
   if(key==='addresses'){
    await page.click('#requests');await page.waitForSelector('#domains :text("news.example.org")');
    await page.click('#requests');
   }
   if(key==='speed'){
    await page.evaluate(()=>speedReady('Test helper disconnected'));await snap('speedError');
    await page.evaluate(()=>speedReady());
    await page.click('#speedFlow button:text("See sample results")');await snap('speedRunning');
    await page.click('#speedFlow button:text("See sample results")');await snap('speedResults');assert.match(await page.innerText('#speedFlow'),/94%.*10.8/);
   }
   if(key==='shepherd'){
    await page.locator('#groups button').nth(2).click();
    await page.click('#addToGroup');
    assert.equal(await page.inputValue('#deviceGroup'),'IoT');
    await page.selectOption('#recentIP','manual');
    await page.fill('#deviceIP','192.168.1.30');await page.fill('#friendlyName','Kitchen');
    assert.equal(await page.isEnabled('#storeDevice'),true);
    await page.click('#cancelDevice');
    await page.click('#addDevice');await snap('addDevice');await page.keyboard.press('Escape');await page.click('#demoToggle');await snap('demo');await page.click('#demoToggle');}
   if(key==='adult'){
     await page.click('#viewBlocklist');assert.equal(await page.getAttribute('#viewBlocklist','aria-expanded'),'true');
     await page.click('#viewBlocklist');await page.click('#practice');await snap('practice');
     assert.match(await page.innerText('#practiceMsg'),/Hi Jamie, this is Good Shepherd.*partner Alex has turned off/);
     await page.keyboard.press('Escape');
   }
   if(key==='vpn'){await page.click('#atlasMap .cityPin:first-of-type');await page.waitForSelector('#destination h2:text("London")');await snap('london');
    await page.click('#sidePower');await page.click('#prompt [value=no]');await page.click('#destination button:text("Clear selection")');}
   if(key==='boundaries'){
    assert.equal(await page.locator('#common .selectionDots').first().locator('.chosen').count(),3);
    await page.locator('#timeline').scrollIntoViewIfNeeded();await snap('timelines');
    assert.equal(await page.locator('#timeline .timeSpan,#blackoutTimeline .timeSpan').count(),0);
    await page.click('#editSchedule');await snap('schedule');await page.click('#cancelPreview');
    await page.click('[data-mode="allow"]');
    const social=page.locator('#common .slider').first();
    await page.click('[data-mode="block"]');
    assert.equal(await page.locator('#common [aria-checked=true]').count(),0);
    await social.click();assert.equal(await social.getAttribute('aria-checked'),'true');
    assert.equal(await page.innerText('#selectedTotal'),'3');
    await page.click('#cancelGroups');
    await page.waitForSelector('#selectedTotal:text("18")');
    await page.locator('#common button').first().click();await snap('sites');await page.keyboard.press('Escape');
   }
   if(['vpn','adguard','boundaries','adult'].includes(key)){await page.click('#topAction');await page.waitForSelector('#story');await snap(key+'Help');await page.keyboard.press('Escape');}
 }
 console.log('Reviewed',width,errors.length,'errors');
}
await page.emulateMedia({reducedMotion:'reduce'});
await page.click('#menuOpen');await page.keyboard.press('Escape');
assert.equal(await page.getAttribute('#menuOpen','aria-expanded'),'false');
await page.click('#menuOpen');await page.click('#rail [data-page="speed"]');
await page.waitForSelector('#speed');
assert.equal(await page.getAttribute('#rail [data-page="speed"]','aria-current'),'page');
await page.click('#speedFlow button:text("See sample results")');
await page.click('#speedFlow button:text("Cancel sample")');
await page.waitForSelector('#speedFlow button:text("Start speed test")');
await page.evaluate(()=>speedReady('Test helper disconnected'));
assert.match(await page.innerText('#speedFlow'),/Test helper disconnected/);
await page.setViewportSize({width:1440,height:960});
await page.click('#rail [data-page="apps"]');
await page.fill('#plan','-1');
assert.equal(await page.evaluate(()=>byId('plan').checkValidity()),false);
await page.fill('#plan','210');await page.check('#theme .dark input');
assert.equal(await page.inputValue('#plan'),'210');
await snap('nightSettings');
await page.click('#rail [data-page="overview"]');await snap('nightOverview');
await page.click('#rail [data-page="adguard"]');
await page.click('#topAction');
await page.waitForSelector('#story .dnsExample');
await page.click('#story .dnsGuideFooter button');
await page.waitForSelector('#story .guideSteps');
await page.keyboard.press('Escape');
data.status.controls.adult=true;
await go('adguard');
await page.waitForSelector('#guardHint button');
await page.click('#guardPower');
assert.equal(await page.isVisible('#prompt'),false);
data.status.controls.adult=false;
assert.equal(await page.getAttribute('#guardPower','aria-checked'),'true');
overview.services.redis='timeout';await go('server');
assert.match(await page.innerText('#headline'),/attention/);
await go('apps');await page.check('#theme .light input');
await go('overview');
await page.evaluate(()=>webReport({stats:{num_dns_queries:0,num_blocked_filtering:0}},'This week'));
assert.doesNotMatch(await page.innerText('#homeStats'),/NaN|Infinity|0%/);
assert.deepEqual(posts,[]);
// Only the intercepted fake service accepts these writes.
await go('adguard');
await page.click('#guardPower');
await page.waitForSelector('#adguard.guardOff #guardPower[aria-checked=false]');
assert.equal(await page.isVisible('#prompt'),false);
await page.click('#guardPower');
await page.waitForSelector('#adguard:not(.guardOff) #guardPower[aria-checked=true]');
assert.equal(await page.isVisible('#prompt'),false);
await go('apps');
await page.fill('#plan','260');await page.click('#planForm button.primary');
await page.waitForSelector('#planNote:text("Example save failure")');
assert.equal(await page.inputValue('#plan'),'260');
assert.deepEqual(posts,['/owner/adguard','/owner/adguard','/owner/plan']);
await page.click('#logout');await page.waitForSelector('#key');
await page.fill('#key',fakeOwner);await page.click('#signin button');
await page.waitForSelector('#overview');assert.equal(new URL(page.url()).hash,'#overview');
await page.click('#profileLink');await page.waitForSelector('#profilePanel');await snap('profile');
for(const control of ['#logout','#topBell','#guide'])assert.equal(await page.isVisible(control),false);
await page.click('#leaveAccount');
await go('boundaries');
await page.click('[data-mode="allow"]');await page.locator('#common .slider').first().click();
await page.click('#applyBlocks');await page.click('#prompt [value=no]');
assert.equal(posts.length,3);
await page.click('#applyBlocks');await page.click('#yes');await page.waitForSelector('#draftLabel:text-is("Saved")');
assert.deepEqual(data.household.groups,['Social media']);
assert.deepEqual(posts.slice(3),['/owner/switches','/owner/blocks']);
// Exercise the activation flow using only synthetic contacts and fake coordinates.
Object.assign(data.household.profile,{lat:null,lon:null,address:'Houston, Texas'});
data.filter.revision=1;
await page.evaluate(()=>loadHousehold());
await go('vpn');
await page.waitForSelector('.homePin .g-home');
assert.equal(await page.innerText('.homePin'),'');
await go('setup');
await page.click('#armnotifyPartners');
await page.fill('#name','Sample');await page.fill('#phone','555-444-8787');
await page.click('#person button:text("Save person")');await page.waitForSelector('#people .item');
assert.equal(data.filter.people[0].phone,'+15554448787');
assert.equal(data.filter.preferences.notifyPartners,true);
await go('adult');await page.click('#contactLink');await page.waitForSelector('#contactsDialog #people .item');
await snap('contacts');await page.click('#contactsDialog button:text("Edit")');
assert.equal(await page.inputValue('#contactsDialog #name'),'Sample');
await page.keyboard.press('Escape');await page.waitForSelector('#adult');
await go('setup');await page.click('#tryPractice');
await page.waitForSelector('#testPreview:text("Hello Sample")');
await snap('deliveryTest');
await page.click('#sendTest');await page.click('#prompt [value=no]');
assert.deepEqual(deliveries,[]);
await page.click('#sendTest');await page.click('#yes');
await page.waitForSelector('#testStatus:text("Accepted")');
assert.deepEqual(deliveries,[{index:0,revision:data.filter.revision,channel:'phone',confirm:true}]);
await page.click('#cancelTest');
await page.click('#armhasPartner');
await page.fill('#partnerNew','sun');await page.fill('#partnerRepeat','sun');
await page.click('#passwordForm button:text("Save password")');await page.waitForSelector('#armhasPartner[aria-checked=true]');
await page.click('summary:text("Preview location")');await page.fill('#geoAddress','Example destination');await page.click('#placeForm button:text("Save location")');
for(let n=0;n<3;n++){await page.click('#yes');}
await page.waitForSelector('#locationStatus:text("Set")');
await page.click('#reviewActivation');
await page.locator('#timed').check();
await snap('lockReview');
await page.click('#lockForm .primary');
await page.waitForSelector('#prompt');
assert.match(await page.innerText('#promptText'),/miles from your network/);
await snap('confirmation');
await page.setViewportSize({width:390,height:844});
await snap('confirmation');
await page.click('#yes');
await page.waitForSelector('#adult');
assert.equal(await page.locator('dialog[open]').count(),0);
assert.equal(posts.some(path=>path.includes('/owner/lab/')),false);
await page.setViewportSize({width:1440,height:960});
await page.click('#avatar');await snap('accountMenu');
await page.click('#editProfile');
await page.selectOption('#idleMinutes','1');
await page.waitForSelector('#idleNote:text("Saved")');
await page.fill('#newPin','123456');await page.fill('#repeatPin','123455');
await page.click('#setPin .primary');await page.waitForSelector('#pinMessage:text("match")');
await page.fill('#repeatPin','123456');await page.click('#setPin .primary');
await page.waitForSelector('#pinState:text-is("On")');await snap('access');
await page.click('#leaveAccount');await page.click('#logout');
await page.waitForSelector('#unlockPin');await snap('locked');
assert.match(await page.innerText('#loginTitle'),/Alex/);
assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([sessionStorage,localStorage])),new RegExp('123456|'+fakeOwner+'|fake-access'));
await page.fill('#unlockPin','555555');await page.click('#pinLogin button');
await page.waitForSelector('#sessionError:text("Incorrect")');
await page.fill('#unlockPin','123456');await page.click('#pinLogin button');
await page.waitForSelector('#overview');await page.waitForSelector('#avatar');
await page.click('#topAction');await page.waitForSelector('#choices label');
await page.evaluate(()=>{lastInput-=61000;checkIdle();});
await page.waitForSelector('#unlockPin');await page.click('#lockedLogout');
await page.waitForSelector('#key');assert.equal(signedOut,true);
assert.equal(await page.isVisible('#lockedOptions'),false);
await page.fill('#key',fakeOwner);await page.click('#signin button');await page.waitForSelector('#avatar');
await page.click('#avatar');await page.click('#signOut');await page.waitForSelector('#key');
assert.equal(signedOut,true);assert.equal(await page.isVisible('#lockedOptions'),false);
localMode=true;
await page.reload();
await page.waitForSelector('#overview');
await page.waitForSelector('#avatar');
assert.equal(await page.isVisible('#key'),false);
assert.equal(await page.isVisible('#logout'),false);
await page.click('#profileLink');
assert.equal(await page.isVisible('#previewInfo'),true);
assert.equal(await page.isVisible('#setPin'),false);
await page.click('#leaveAccount');
data.shepherd.devices=Array.from({length:100},(_,i)=>({name:'Device '+i,id:'unit-'+i,address:'192.0.2.'+(i+1),profile:'Trusted'}));
data.recent.queries=[10,15,21,13,14,21,19,29,81,28,26,18,24,13,15];
data.recent.blocked=data.recent.queries.map(x=>Math.floor(x/5));
data.recent.clients=[{address:'192.0.2.1',minutes:data.recent.queries,denied:data.recent.blocked,last_minute:15}];
for(const width of [1280,1680,1440]){
 await page.setViewportSize({width,height:960});
 for(const theme of ['light','dark']){
  await go('apps');await page.check('#theme .'+theme+' input');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),theme);
  await go('adguard');await snap(theme+'Ads');await go('boundaries');await page.click('#rulesOpen');
  await page.click('#v2Body button:text("Add your first website")');
  await page.fill('#v2Dialog input','example.org');
  await page.click('#v2Dialog button.primary');await page.waitForSelector('#v2Title:text("Review your rule")');
  await snap(theme+'Rule');await page.keyboard.press('Escape');
  await go('boundaries');await page.click('#openPlanner');
  await page.click('#v2Body button:text("Add rule")');
  await page.click('#v2Dialog button.primary');await snap(theme+'Hours');
  await page.click('#v2Dialog button.primary');await page.keyboard.press('Escape');
  await go('shepherd');await page.waitForSelector('.deviceGrid.populated');await snap(theme+'Devices');
  await page.click('#deviceRecent button:text("Requests over time")');
  await page.click('#v2Body button:text-is("5 min")');
  assert.equal(await page.locator('#v2Body .vBarChart button').count(),5);
  await page.click('#v2Back');await page.waitForSelector('#shepherd');
  await page.click('#openDirectory');
  await page.waitForSelector('#v2Body button:text-is("Device 0")');await snap(theme+'Directory');
  await page.fill('#v2Body [type=search]','Device 99');
  await page.click('#v2Body button:text-is("Device 99")');
  await page.click('#v2Body button:text("Edit device")');await snap(theme+'Edit');await page.keyboard.press('Escape');
  await go('vpn');await page.click('#destination button:text("Connection details")');await snap(theme+'VPN');await page.keyboard.press('Escape');
 }
}
await go('apps');await page.check('#theme .system input');
await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
await go('help');await page.click('#tutorialMenu button:text("Start from the beginning")');
await page.click('#journey button:text("Start with the basics")');
await page.click('#journey .primary');await page.click('#journey .primary');
await page.waitForSelector('#journey :text("Lesson 3 of 12")');await snap('darkLesson');
await page.emulateMedia({colorScheme:'light'});
await page.waitForSelector('html[data-theme=light] #journey[open]');
await page.click('#journey button:text("Continue later")');
await page.reload();await page.waitForSelector('#avatar');await go('help');
await page.click('#tutorialMenu button:text("Continue walkthrough")');
await page.waitForSelector('#journey :text("Lesson 3 of 12")');
await page.click('#journey button:text("Skip walkthrough")');
assert.equal(await page.isVisible('#journey'),false);
await go('apps');assert.ok(await page.isChecked('#theme .system input'));
await page.check('#theme .dark input');await page.reload();await page.waitForSelector('#avatar');await go('apps');
assert.ok(await page.isChecked('#theme .dark input'));
assert.equal(await page.getAttribute('html','data-theme'),'dark');
await page.check('#theme .light input');await page.reload();await page.waitForSelector('#avatar');await go('apps');
assert.ok(await page.isChecked('#theme .light input'));
await go('vpn');
const beforeMap=posts.length;
for(const pin of await page.locator('.cityPin').all()){
 const label=await pin.getAttribute('aria-label');
 await pin.click();
 assert.equal(await pin.getAttribute('aria-pressed'),'true');
 assert.ok((await page.innerText('#destination h2')).startsWith(label.slice(8)));
}
assert.equal(posts.length,beforeMap);
for(const next of ['Connect','Disconnect']){
 await page.click('#sidePower');await page.click('#yes');
 await page.waitForSelector('#sidePower:text-is("'+next+'")');
}
assert.deepEqual(posts.slice(beforeMap),['/owner/lab/stop','/owner/lab/start']);
await go('boundaries');
await page.click('[data-mode="block"]');
assert.equal(await page.locator('#common [aria-checked=true]').count(),1);
assert.equal(await page.innerText('#selectedTotal'),'3');
await page.click('#cancelGroups');
data.sites=[{host:'example.org',start:1320,finish:420}];
await go('boundaries');await page.waitForSelector('#timeline .timeSpan');
assert.equal(await page.locator('#blackoutTimeline .timeSpan').count(),0);
await go('help');
for(let i=0;i<12;i++){
 await page.locator('#tutorialMenu .route').nth(i).click();
 await page.waitForSelector('#lookup .sceneStage :is(svg,img)');
 await page.keyboard.press('Escape');await page.waitForSelector('#lookup',{state:'hidden'});
}
assert.deepEqual(errors,[]);
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
