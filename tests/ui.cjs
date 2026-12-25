const {chromium,firefox}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const port=process.argv[2]||'18087';
 assert.match(port,/^18\d{3}$/);
 const channel=process.argv[3]||'chrome';
 console.log('Browser',channel);
 const browser=await (channel==='firefox'?firefox.launch({headless:true}):chromium.launch({headless:true,channel}));
 const errors=[];
 try{
  async function visit(id){
    const page=await browser.newPage({viewport:{width:1366,height:900},locale:'vi-VN'});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>{console.log('JS ERROR',e.message);errors.push(e.message)});
    page.on('response',r=>{if(r.status()>=400){console.log('HTTP ERROR',r.url(),r.status());errors.push(r.url())}});
    await page.goto('http://127.0.0.1:'+port,{waitUntil:'networkidle'});
    const click=selector=>page.locator(selector).first().click();
    const act=(k)=>click('[data-act="'+k+'"]:visible');
    const snap=async name=>page.screenshot({path:'target/'+name+'.png'});
    await act('login');await click('summary');await click('[data-act=demo][data-id='+id+']');await click('dialog button[type=submit]');
    await page.waitForSelector('[data-act=profile]');
    const overflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+page.url());
    return {p:page,click,act,snap,overflow}
  }
  const {p,click,act,snap,overflow}=await visit('khach');
  await click('.hero a[href="#suggest"]');
  await p.fill('[name=people]','5');await click('form button[type=submit]');
  await p.waitForSelector('.kit');await snap('kits');await act('kit');
  await p.waitForSelector('#rows');await overflow();await snap('cart');
  await click('a[href="#checkout"]');await click('[value=VNPAY]');await click('form button[type=submit]');
  await act('demoOK');await p.waitForSelector('.receipt .PAID');await snap('invoice');await act('cancel');await act('okcancel');await p.waitForSelector('.receipt .CANCELED');
  console.log('Customer order and cancellation OK');await p.close();
  for(const [id,sel,shot] of [['banhang','#posCards','pos'],['quanly','.metrics','dashboard'],['kho','#stockRows','stock'],['admin','.work table','admin']]){
    const {p,act,snap,click,overflow}=await visit(id);
    await p.waitForSelector(sel);await overflow();
    if(id==='banhang'){
      await act('posAdd');await p.waitForSelector('#posRows .itemline');await snap(shot);
      await click('.posgrid button[type=submit]');await p.waitForSelector('.receipt .DONE');
      await act('close');await click('a[href="#customers"]');await act('customer');await act('close');
    }else if(id==='quanly'){
      await snap(shot);await click('a[href="#inventory"]');await act('editProduct');await p.waitForSelector('#extra');
      await act('close');await click('a[href="#reports"]');await p.waitForSelector('#report');
      await snap('reports');const download=p.waitForEvent('download');await act('excel');await (await download).saveAs('target/check.xlsx');
      for(const type of ['sales','top','stock','movements']){
        await p.selectOption('[name=type]',type);
        await Promise.all([p.waitForResponse(r=>r.url().includes('/api/reports?')),click('.reportsForm button[type=submit]')]);
        const xlsx=p.waitForEvent('download');await act('excel');await (await xlsx).saveAs('target/'+type+'.xlsx');
        const pdf=p.waitForEvent('download');await act('pdf');await (await pdf).saveAs('target/'+type+'.pdf');
      }
    }else if(id==='kho'){
      await snap(shot);await act('stock');await click('dialog button[type=submit]');await p.waitForSelector('dialog:not([open])',{state:'attached'});
      await click('a[href="#movements"]');await p.waitForSelector('.scroll tbody');
    }else{
      await snap(shot);await act('account');await act('close');await click('a[href="#audit"]');await p.waitForSelector('.work table');await click('a[href="#notices"]');await p.waitForSelector('.work table');
    }
    await p.setViewportSize({width:390,height:844});await overflow();console.log(id,'OK');await p.close();
  }
  assert.deepEqual(errors,[]);
 }catch(e){
  for(const context of browser.contexts())for(const p of context.pages()){
    console.log(p.url(),(await p.locator('body').innerText()).slice(-550));await p.screenshot({path:'target/error.png'});
  }
  throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
