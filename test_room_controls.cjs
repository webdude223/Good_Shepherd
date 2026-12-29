// Local development smoke test against the running dashboard. No changes to policies or agent keys.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--enable-features=WebMCPTesting,WebMCP','--enable-blink-features=WebMCP,WebMCPTesting']});
  try{
    const page=await browser.newPage({viewport:{width:1340,height:880}});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.stack));
    await page.addInitScript(()=>localStorage.setItem('gs.owner.tutorial.v2','{"invited":true}'));
    await page.goto('http://127.0.0.1:8100/server');
    await page.click('[data-page="apps"]');
    await page.waitForSelector('#roomShortcuts');
    for(const width of [1340,390]){
      await page.setViewportSize({width,height:870});
      const icon=page.locator('#agentStatus');
      const bell=page.locator('#topBell');
      assert.equal((await icon.boundingBox()).y,(await bell.boundingBox()).y);
      await page.click('#agentStatus');
      await page.locator('#roomContent').getByText(/Online ·/).waitFor();
      await page.click('#roomClose');
      await page.click('#roomServer');
      await page.waitForSelector('#roomContent #invite');
      await page.selectOption('#roomContent #role','owner');
      await page.waitForSelector('#roomContent input[value=server_health]');
      await page.click('#roomContent #invite');
      await page.waitForSelector('#roomContent #issue');
      await page.click('#roomContent #close');
      assert.ok(await page.locator('#roomPanel').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      await page.click('#roomClose');
      await page.click('#roomBrowser');
      await page.getByText('Start read-only test').click();
      await page.getByText('Check page guide').click();
      await page.getByText('Overview shows the network summary and shortcuts.').waitFor();
      const registered=()=>page.evaluate(async()=>document.modelContext?.getTools?
        (await document.modelContext.getTools()).map(t=>t.name).sort():null);
      const names=await registered();
      if(names)assert.deepEqual(names,['cradle_orientation','cradle_read_page']);
      await page.click('#roomClose');
      if(names)assert.deepEqual(await registered(),[]);
      await page.click('#roomStatus');
      await page.locator('#roomContent').getByText(/Online ·/).waitFor();
      await page.click('#roomClose');
      assert.equal(await page.isVisible('#apps'),true);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      console.log('Settings panels passed',width,names?'native WebMCP':'local simulation');
    }
    for(const [state,color] of Object.entries({empty:'rgb(146, 155, 153)',online:'rgb(33, 171, 105)',offline:'rgb(223, 81, 69)'})){
      await page.route('**/owner/agent-presence',route=>route.fulfill({json:{state}}),{times:1});
      await page.evaluate(()=>document.dispatchEvent(new Event('agent-presence-change')));
      const icon=page.locator('#agentStatus[data-state='+state+']');
      await icon.waitFor();
      assert.equal(await icon.evaluate(el=>getComputedStyle(el,'::after').backgroundColor),color);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
