const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('https://fonts.googleapis.com/**',r=>r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.BASE_URL||'http://127.0.0.1:4173');
  const click=async action=>{await page.locator(`[data-action="${action}"]`).first().click();assert.equal(await page.locator('#header-actions [data-action="review"]').count(),0);};
 const openReview=async()=>{await page.locator('.brand').click();await click('review-saved');};
  const tile=page.locator('.mode[data-action="review-saved"]');
  const session=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
  const jump=async id=>{
   const index=(await session()).ids.indexOf(id);assert.ok(index>=0);
   if(await page.locator('.question-map').getAttribute('open')===null)await page.locator('.question-map > summary').click();
   await page.locator(`[data-jump="${index}"]`).click();
  };
  assert.equal(await page.locator('#header-actions [data-action="review"]').count(),0);assert.equal(await page.locator('.mode').count(),4);assert.equal(await tile.locator('p').textContent(),'0 câu');
  await tile.click();assert.equal(await page.locator('.saved-question').count(),0);assert.equal(await page.locator('[data-action="start-review"]').count(),0);
  await click('home');await click('mixed');
  const qs=await page.evaluate(()=>window.QUESTION_BANK.questions.filter(q=>q.kind==='choice').slice(0,3));
  await jump(qs[0].id);await page.locator(`[data-answer="${(qs[0].answer+1)%4}"]`).click();await click('flag');
  assert.match(await page.locator('[data-action="flag"]').textContent(),/Bỏ sao/);
  await jump(qs[1].id);await click('flag');
  await jump(qs[2].id);await page.locator(`[data-answer="${(qs[2].answer+1)%4}"]`).click();
  await click('home');assert.equal(await tile.locator('p').textContent(),'3 câu');
  await page.reload();assert.equal(await tile.locator('p').textContent(),'3 câu');await tile.click();
  assert.equal(await page.locator('[data-review="wrong-starred"]').getAttribute('class'),'filter active');
  assert.equal(await page.locator('.saved-question').count(),3);
  await page.locator('[data-review="flagged"]').click();assert.equal(await page.locator('.saved-question').count(),2);
  await page.locator('[data-review="wrong"]').click();assert.equal(await page.locator('.saved-question').count(),2);
  await click('home');await tile.click();await click('start-review');
  assert.deepEqual(new Set((await session()).ids),new Set(qs.map(q=>q.id)));
  for(const q of [qs[0],qs[2]]){await jump(q.id);await page.locator(`[data-answer="${q.answer}"]`).click();}
  await openReview();assert.equal(await page.locator('.saved-question').count(),2);
  await page.locator(`[data-toggle-flag="${qs[0].id}"]`).click();assert.equal(await page.locator('.saved-question').count(),1);
  await click('start-review');assert.deepEqual((await session()).ids,[qs[1].id]);
  assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');await click('flag');
  await click('home');assert.equal(await tile.locator('p').textContent(),'0 câu');
  // A star set in a timed exam is shared with review and new practice sessions.
  await click('exam-setup');await click('start-exam');const exam=(await session()).ids[0];await click('flag');
  await click('home');assert.equal(await tile.locator('p').textContent(),'1 câu');await tile.click();
  await click('start-review');assert.deepEqual((await session()).ids,[exam]);assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');
  await click('home');await click('resume-exam');assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');
  await click('home');await tile.click();await page.locator(`[data-toggle-flag="${exam}"]`).click();
  await click('home');await click('resume-exam');assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'false');
  await click('home');
  fs.mkdirSync(path.join(__dirname,'qa'),{recursive:true});
  await page.screenshot({path:path.join(__dirname,'qa/home-review-desktop.png'),fullPage:true});
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.equal(await page.locator('#header-actions [data-action="review"]').count(),0);assert.equal(await page.locator('.mode').count(),4);
  }
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(__dirname,'qa/home-review-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,url:process.env.BASE_URL||'local',checks:['four homepage modes','empty review','combined count and deduplication','wrong and starred filters','stars survive reload','correcting clears only unstarred questions','unstar while reviewing','exam stars shared with practice and review','no stale exam stars','320/390/768/1440 responsive','no browser errors']}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
