const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const base=process.env.BASE_URL||'http://127.0.0.1:4173/';
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('https://fonts.googleapis.com/**',r=>r.abort());
  const errors=[],main=await context.newPage();main.on('pageerror',e=>errors.push(e.message));
  const click=(p,action)=>p.locator(`[data-action="${action}"]`).first().click();
  const keys=['lsd-study-v1','lsd-exam-v1','lsd-learning-v1','lsd-ui-v1'];
  const original=()=>main.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),keys);
  await main.goto(base);await click(main,'mixed');
  const answer=await main.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));return window.QUESTION_BANK.questions.find(q=>q.id===s.ids[0]).answer;});
  await main.locator(`[data-answer="${(answer+1)%4}"]`).click();await click(main,'flag');
  await click(main,'home');await click(main,'exam-setup');await click(main,'start-exam');
  await main.locator('[data-answer="0"]').click();await click(main,'flag');await click(main,'home');
  // Apply the full site's existing saved-session normalization before comparing.
  await main.reload();await click(main,'resume-exam');await click(main,'home');
  const before=await original(),originalExam=JSON.parse(before['lsd-exam-v1']);
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  const shared=new URL(base);shared.searchParams.set('share','truoc1930');
  const study='lsd-study-v1:share:truoc1930',exam='lsd-exam-v1:share:truoc1930',history='lsd-learning-v1:share:truoc1930';
  const session=key=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key||study);
  const inTopic=ids=>page.evaluate(ids=>ids.every(id=>window.QUESTION_BANK.questions.find(q=>q.id===id)?.topic==='truoc1930'),ids);
  await page.goto(shared.href);
  assert.equal(await page.locator('h1').textContent(),'Việt Nam trước năm 1930');
  assert.equal(await page.locator('.mode').count(),3);assert.equal(await page.locator('[data-action="topics"]').count(),0);
  assert.match(await page.locator('[data-action="review-saved"]').textContent(),/0 câu/);
  const total=await page.evaluate(()=>window.QUESTION_BANK.questions.filter(q=>q.topic==='truoc1930').length);assert.equal(total,61);
  await click(page,'progress');assert.equal(await page.locator('.progress-row').count(),1);assert.equal(await page.locator('.congress-progress').count(),0);
  assert.match(await page.locator('.stats-grid').textContent(),/0 \/ 61/);
  await click(page,'summary');assert.equal(await page.locator('.summary-card').count(),1);assert.equal(await page.locator('[data-summary-tab]').count(),0);
  assert.equal(await page.locator('[data-summary-id="truoc1930"]').count(),1);
  await page.locator('[data-summary-practice="truoc1930"]').click();
  let saved=await session();assert.equal(saved.ids.length,total);assert.ok(await inTopic(saved.ids));
  const first=await page.evaluate(id=>window.QUESTION_BANK.questions.find(q=>q.id===id),saved.ids[0]);
  await page.locator(`[data-answer="${(first.answer+1)%4}"]`).click();await click(page,'flag');
  await page.reload();await click(page,'resume');assert.equal(await page.locator('.option.wrong').count(),1);
  assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');
  await click(page,'home');await click(page,'review-saved');assert.equal(await page.locator('.saved-question').count(),1);
  await click(page,'start-review');assert.deepEqual((await session()).ids,[first.id]);
  await click(page,'home');await click(page,'exam-setup');await click(page,'start-exam');
  saved=await session();assert.equal(saved.ids.length,50);assert.equal(new Set(saved.ids).size,50);assert.ok(await inTopic(saved.ids));
  assert.equal(saved.deadline-saved.startedAt,3000000);const deadline=saved.deadline,ids=saved.ids;
  const correct=await page.evaluate(id=>window.QUESTION_BANK.questions.find(q=>q.id===id).answer,ids[0]);
  await page.locator(`[data-answer="${correct}"]`).click();assert.equal(await page.locator('.feedback').count(),0);
  await page.reload();await click(page,'resume-exam');assert.equal((await session()).deadline,deadline);assert.deepEqual((await session()).ids,ids);
  await click(page,'submit');await page.locator('#confirm-submit').click();assert.equal((await session(exam)).status,'finished');
  await click(page,'progress');assert.equal(await page.locator('.progress-row').count(),1);
  const progress=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),history);
  assert.equal(Object.values(progress.questions).reduce((n,r)=>n+(r.choiceAttempts||0),0),2);
  // Expiry in the shared page must never submit or replace the full-site exam.
  await page.evaluate(({study,exam})=>{
   const old=JSON.parse(localStorage.getItem(exam));old.id='shared-expired';old.status='active';old.answers={};old.startedAt=Date.now()-3000001;old.deadline=Date.now()-1;delete old.finishedAt;
   localStorage.setItem(study,JSON.stringify(old));localStorage.setItem(exam,JSON.stringify(old));
  },{study,exam});
  await page.reload();assert.equal((await session(exam)).status,'finished');assert.deepEqual(await original(),before);
  fs.mkdirSync(path.join(__dirname,'qa'),{recursive:true});
  await page.screenshot({path:path.join(__dirname,'qa/shared-topic-desktop.png'),fullPage:true});
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844});
   for(const action of ['home','summary','progress']){
    await click(page,action);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   }
   await click(page,'home');await click(page,'mixed');assert.ok(await inTopic((await session()).ids));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }
  await click(page,'home');await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(__dirname,'qa/shared-topic-mobile.png'),fullPage:true});
  // The original tab and the original URL still expose the full study site.
  await main.reload();assert.equal(await main.locator('.mode').count(),4);await click(main,'resume-exam');
  assert.deepEqual(JSON.parse((await original())['lsd-exam-v1']).ids,originalExam.ids);
  assert.equal(JSON.parse((await original())['lsd-exam-v1']).deadline,originalExam.deadline);
  assert.deepEqual(await original(),before);
  const invalid=new URL(base);invalid.searchParams.set('share','missing-topic');await page.goto(invalid.href);
  assert.equal(await page.locator('.mode').count(),0);assert.match(await page.locator('#app').textContent(),/Không tìm thấy chủ đề/);
  const small=new URL(base);small.searchParams.set('share','doi-moi');await page.goto(small.href);
  assert.equal(await page.locator('[data-action="exam-setup"]').count(),0);await click(page,'mixed');
  const smallIds=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1:share:doi-moi')).ids);
  assert.ok(await page.evaluate(ids=>ids.every(id=>window.QUESTION_BANK.questions.find(q=>q.id===id).topic==='doi-moi'),smallIds));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,url:shared.href,total,checks:['only the selected topic is displayed','practice and 50-question exam stay in scope','summary and progress stay in scope','wrong answers and stars persist','shared sessions restore after reload','shared expiry leaves full exam intact','full-site storage and parallel tab preserved','invalid links do not expose the full home','small topics do not offer a 50-question exam','320/390/768/1440 responsive','no browser errors']}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
