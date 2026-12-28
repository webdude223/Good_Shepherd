// Run from the repo root with Playwright installed. All browser traffic is intercepted.
const {chromium}=require('playwright');
const fs=require('fs');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage({viewport:{width:1440,height:960}});
page.setDefaultTimeout(3200);
const errors=[],posts=[];
page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
const history={alerts:[],approvals:[],devices:[],network:null,monitor:{interval_seconds:60}};
const overview={history,applications:[],services:{api:'ready',postgres:'ready',redis:'ready',inference:'ready',vpn_lab:'connected'},metrics:{cpu_cores:4,memory:47000000,disk_used:13000000000,disk_total:90000000000},retention:90};
const catalog={'Social media':['instagram.com','reddit.com','facebook.com','x.com','tiktok.com','snapchat.com'],YouTube:['youtube.com','youtu.be','youtube-nocookie.com','googlevideo.com'],Streaming:['netflix.com','hulu.com','disneyplus.com','primevideo.com','max.com','peacocktv.com'],Messaging:['web.whatsapp.com','discord.com','messenger.com','web.telegram.org','slack.com']};
const selected={'Social media':catalog['Social media'].slice(0,3)};
const draft=Object.values({...catalog,...selected}).flat();
const data={
  activity:[{domain:'news.example.org',reason:'Allowed',time:'2026-05-01T01:00:00Z'}],overview,household:{active:true,demo:[],catalog,groups:Object.keys(catalog),selected,sites:0,revision:1,override:'normal',profile:{first:'Alex',name:'Alex',avatar:0,plan:180,lat:38,lon:-96}},
  blocks:{active:[],selected:draft,count:0,planned:draft.length,matches:false,available:true},
  status:{controls:{adult:false},protection:true,filtering:true,stats:{num_dns_queries:501,num_blocked_filtering:226,num_replaced_parental:0,num_replaced_safebrowsing:0,time_units:'hours',dns_queries:Array(24).fill(20),
   top_queried_domains:Array.from({length:5},(_,i)=>({['service'+i+'.example.org']:26-i*4})),top_blocked_domains:Array.from({length:5},(_,i)=>({['ads'+i+'.example.org']:10-i}))}},
  filter:{enabled:false,allowed:true,protection:true,options:{},preferences:{},start:600,end:1140,zone:'America/Chicago',channels:{},people:[],waiting:0},
  lab:{worker:'running',busy:null,probe:{state:'connected',ms:1.8},speeds:{internet:null,tunnel:null}},
  shepherd:{devices:[],history:[],series:[],limits:{burst:60,blocks:10,unknown:true}},
  'connection-history':{readings:[],gaps:[],retention:90},sites:[],report:{events:[],summary:'No events'},requests:{result:{answer:'Sample answer'}},log:[]
};
await page.route('**/*',async r=>{
 const url=new URL(r.request().url()),path=url.pathname;
 if(url.origin!=='http://127.0.0.1:8100')return r.abort();
 if(path==='/server'||path.startsWith('/server/')||path.startsWith('/sanctuary/')){
   const src=path==='/server'?'api/console.html':'api'+path.replace('/server/','/');
   if(!fs.existsSync(src))throw Error(src);
   return r.fulfill({path:src,headers:{'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'"}});
 }
 const k=path.split('/').pop();
 if(r.request().method()==='POST')posts.push(path);
 if(path==='/owner/adguard'&&r.request().method()==='POST'){
   data.status.protection=r.request().postDataJSON().enabled;
   return r.fulfill({json:{}});
 }
 if(path==='/owner/plan')return r.fulfill({status:503,json:{detail:'Example save failure'}});
 if(!(k in data))return r.abort();
 return r.fulfill({json:data[k]});
});
await page.goto('http://127.0.0.1:8100/server');
await page.fill('#key','isolated');await page.click('#signin button');
await page.waitForSelector('#widgets');await page.waitForSelector('.ring');
assert.match(await page.innerText('#homeStats'),/45.1%/);assert.match(await page.innerText('#homeStats'),/275/);
const go=async key=>{await page.evaluate(key=>showPage(key),key);await page.waitForSelector('#'+key);await page.waitForTimeout(75);};
const snap=async name=>{
 await page.evaluate(()=>document.fonts.ready);
 const w=page.viewportSize().width;
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 if(overflow>1){console.log('overflow',w,name,overflow);errors.push('overflow '+name);}
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+w+'.png',animations:'disabled'});
};
for(const [width,height] of [[1440,960],[1024,768],[390,844]]){
 await page.setViewportSize({width,height});
 for(const key of ['overview','adguard','addresses','vpn','places','lab','shepherd','speed','boundaries','review','adult','setup','assistant','inbox','help','apps','server','activity']){
   await go(key);await snap(key);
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
   if(key==='shepherd'){await page.click('#addDevice');await snap('addDevice');await page.keyboard.press('Escape');await page.click('#demoToggle');await snap('demo');await page.click('#demoToggle');}
   if(key==='adult'){await page.click('#practice');await snap('practice');await page.keyboard.press('Escape');}
   if(key==='vpn'){await page.click('#quickCities button:first-child');await snap('london');await page.click('#destination button.primary');}
   if(key==='boundaries'){
    await page.click('#editSchedule');await snap('schedule');await page.keyboard.press('Escape');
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
await page.fill('#plan','210');await page.selectOption('#theme','dark');
assert.equal(await page.inputValue('#plan'),'210');
await snap('nightSettings');
await page.click('#rail [data-page="overview"]');await snap('nightOverview');
await page.click('#rail [data-page="adguard"]');
await page.click('#guardPower');await page.waitForSelector('#prompt');await page.keyboard.press('Escape');
assert.equal(await page.getAttribute('#guardPower','aria-checked'),'true');
overview.services.redis='timeout';await go('server');
assert.match(await page.innerText('#headline'),/attention/);
await go('apps');await page.selectOption('#theme','light');
await go('overview');
await page.evaluate(()=>webReport({stats:{num_dns_queries:0,num_blocked_filtering:0}},'This week'));
assert.doesNotMatch(await page.innerText('#homeStats'),/NaN|Infinity|0%/);
assert.deepEqual(posts,[]);
// Only the intercepted fake service accepts these writes.
await go('adguard');
await page.click('#guardPower');await page.click('#yes');
await page.waitForSelector('#adguard.guardOff #guardPower[aria-checked=false]');
await go('apps');
await page.fill('#plan','260');await page.click('#planForm button.primary');
await page.waitForSelector('#planNote:text("Example save failure")');
assert.equal(await page.inputValue('#plan'),'260');
assert.deepEqual(posts,['/owner/adguard','/owner/plan']);
await page.click('#logout');await page.waitForSelector('#key');
await page.fill('#key','isolated');await page.click('#signin button');
await page.waitForSelector('#overview');assert.equal(new URL(page.url()).hash,'#overview');
assert.deepEqual(errors,[]);
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
