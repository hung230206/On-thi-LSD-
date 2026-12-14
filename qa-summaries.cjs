const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('https://fonts.googleapis.com/**',r=>r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.BASE_URL||'http://127.0.0.1:4173');
  const click=action=>page.locator(`[data-action="${action}"]`).first().click();
  const snapshot=()=>page.evaluate(()=>[localStorage.getItem('lsd-study-v1'),localStorage.getItem('lsd-learning-v1')]);
  assert.equal(await page.locator('[data-action="timeline"]').count(),0);
  assert.match(await page.locator('[data-action="summary"]').textContent(),/Tóm tắt/);
  // Reading notes preserves an in-progress answer and star.
  await click('mixed');const info=await page.evaluate(()=>{
   const s=JSON.parse(localStorage.getItem('lsd-study-v1')),q=window.QUESTION_BANK.questions.find(q=>q.kind==='choice');
   return {index:s.ids.indexOf(q.id),answer:q.answer};
  });
  await page.locator(`[data-jump="${info.index}"]`).click();await page.locator(`[data-answer="${info.answer}"]`).click();await click('flag');
  const before=await snapshot();await click('summary');
  assert.equal(await page.locator('.summary-card').count(),11);
  assert.equal(await page.locator('.summary-details[open]').count(),11);
  const firstDetail=page.locator('.summary-details').first();
  await firstDetail.locator('summary').focus();await page.keyboard.press('Enter');
  assert.equal(await firstDetail.getAttribute('open'),null);
  await page.waitForFunction(()=>document.querySelector('[data-action="summary-expand"]').getAttribute('aria-expanded')==='false');
  await click('summary-expand');assert.equal(await page.locator('.summary-details[open]').count(),11);
  await click('summary-expand');assert.equal(await page.locator('.summary-details[open]').count(),0);
  await click('summary-expand');assert.equal(await page.locator('.summary-details[open]').count(),11);
  assert.equal(await page.locator('[data-summary-tab="stages"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-summary-tab="congresses"]').focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('.summary-card').count(),14);
  assert.match(await page.locator('[data-summary-id="XIV"]').textContent(),/Mục tiêu.*10%/s);
  assert.match(await page.locator('[data-summary-id="III"]').textContent(),/quyết định nhất.*quyết định trực tiếp/s);
  assert.deepEqual(await snapshot(),before);
  for(const tab of ['stages','congresses']){
   await page.locator(`[data-summary-tab="${tab}"]`).click();
   const items=await page.evaluate(tab=>window.STUDY_SUMMARIES[tab],tab);
   for(const item of items){
    assert.ok(item.details.length>=4,item.id);
    const detail=page.locator(`[data-summary-detail="${tab}:${item.id}"]`);
    assert.equal(await detail.locator('.summary-detail-body section').count(),item.details.length);
    await page.locator(`[data-summary-practice="${item.id}"]`).click();
    const pool=await page.evaluate(()=>{
     const s=JSON.parse(localStorage.getItem('lsd-study-v1'));
     return s.ids.map(id=>{const q=window.QUESTION_BANK.questions.find(q=>q.id===id);return {topic:q.topic,congresses:q.congresses};});
    });
    assert.ok(pool.length>0,item.id);assert.ok(pool.every(q=>q.topic===item.topic&&(!item.congress||q.congresses.includes(item.congress))),item.id);
    await click('summary');
   }
  }
  fs.mkdirSync(path.join(__dirname,'qa'),{recursive:true});
  await page.screenshot({path:path.join(__dirname,'qa/summaries-congresses-desktop.png'),fullPage:true});
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:1000});
   for(const tab of ['stages','congresses']){
    await page.locator(`[data-summary-tab="${tab}"]`).click();
    await page.locator('.summary-sources > summary').first().click();
    await click('summary-expand');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await click('summary-expand');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.equal(await page.locator('.summary-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),width<=800?1:2);
    const links=await page.locator('.summary-sources a').evaluateAll(els=>els.every(el=>el.href.startsWith('https://')&&el.target==='_blank'&&el.rel.includes('noopener')));
    assert.ok(links);
   }
  }
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(__dirname,'qa/summaries-congresses-mobile.png'),fullPage:true});
  await page.locator('[data-summary-tab="stages"]').click();
  await page.screenshot({path:path.join(__dirname,'qa/summaries-stages-mobile.png'),fullPage:true});
  await click('home');await click('exam-setup');await click('start-exam');
  const exam=await page.evaluate(()=>localStorage.getItem('lsd-exam-v1'));await click('summary');
  await page.locator('[data-summary-tab="congresses"]').click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('lsd-exam-v1')),exam);
  await click('home');await click('resume-exam');
  assert.equal(await page.locator('.number-button').count(),50);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,url:process.env.BASE_URL||'local',checks:['timeline removed','11 stage summaries','all 14 congresses','keyboard tab switch','reading keeps progress and stars','all 25 practice links','sources available','104 detailed sections','individual keyboard collapse','expand and collapse all','expanded and collapsed responsive','goals labeled as goals','320/390/768/1440 responsive','active exam preserved','no browser errors']}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
