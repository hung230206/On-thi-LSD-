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
  // Previously saved shared exams stay hidden and are not auto-submitted.
  const legacyShared=await main.evaluate(({study,exam})=>{
   const now=Date.now(),ids=window.QUESTION_BANK.questions.filter(q=>q.topic==='truoc1930').slice(0,50).map(q=>q.id);
   const old={id:'old-shared-exam',mode:'exam',status:'active',ids,index:0,answers:{},grades:{},ratings:{},revealed:{},flags:[],startedAt:now-3000001,deadline:now-1};
   const value=JSON.stringify(old);localStorage.setItem(study,value);localStorage.setItem(exam,value);return value;
  },{study,exam});
  const hidden='[data-action="exam-setup"], [data-action="resume-exam"], [data-action="review-saved"], [data-action="review"], [data-action="progress"], [data-action="summary"], [data-action="session-wrong"]';
  await page.goto(shared.href);
  assert.equal(await page.locator('h1').textContent(),'Việt Nam trước năm 1930');
  assert.equal(await page.locator('.mode').count(),1);assert.equal(await page.locator('#header-actions button').count(),0);
  assert.equal(await page.locator(hidden).count(),0);assert.equal(await page.locator('[data-action="topics"]').count(),0);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),exam),legacyShared);
  const total=await page.evaluate(()=>window.QUESTION_BANK.questions.filter(q=>q.topic==='truoc1930').length);assert.equal(total,61);
  await click(page,'mixed');
  let saved=await session();assert.equal(saved.mode,'practice');assert.equal(saved.ids.length,total);assert.ok(await inTopic(saved.ids));
  const first=await page.evaluate(id=>window.QUESTION_BANK.questions.find(q=>q.id===id),saved.ids[0]);
  await page.locator(`[data-answer="${(first.answer+1)%4}"]`).click();await click(page,'flag');
  await page.locator('[data-jump="2"]').click();const practice=await session();
  await page.reload();assert.equal(await page.locator('.mode').count(),1);
  assert.equal(await page.locator('#header-actions button').count(),0);await click(page,'mixed');
  assert.deepEqual((await session()).ids,practice.ids);assert.equal((await session()).index,2);
  await page.locator('[data-jump="0"]').click();assert.equal(await page.locator('.option.wrong').count(),1);
  assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator(hidden).count(),0);
  const progress=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),history);
  assert.equal(Object.values(progress.questions).reduce((n,r)=>n+(r.choiceAttempts||0),0),1);
  await page.locator(`[data-jump="${total-1}"]`).click();await click(page,'next');
  assert.equal(await page.locator('.completion').count(),1);assert.equal(await page.locator(hidden).count(),0);
  await page.locator('.brand').click();
  fs.mkdirSync(path.join(__dirname,'qa'),{recursive:true});
  await page.screenshot({path:path.join(__dirname,'qa/shared-topic-desktop.png'),fullPage:true});
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844});await page.locator('.brand').click();
   assert.equal(await page.locator('.mode').count(),1);assert.equal(await page.locator(hidden).count(),0);
   assert.equal(await page.locator('.modes').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await click(page,'mixed');assert.ok(await inTopic((await session()).ids));
   assert.equal(await page.locator(hidden).count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }
  await page.locator('.brand').click();await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(__dirname,'qa/shared-topic-mobile.png'),fullPage:true});
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),exam),legacyShared);
  assert.deepEqual(await original(),before);
  // The original tab and the original URL still expose the full study site.
  await main.reload();assert.equal(await main.locator('.mode').count(),4);await click(main,'resume-exam');
  assert.deepEqual(JSON.parse((await original())['lsd-exam-v1']).ids,originalExam.ids);
  assert.equal(JSON.parse((await original())['lsd-exam-v1']).deadline,originalExam.deadline);
  assert.deepEqual(await original(),before);
  const invalid=new URL(base);invalid.searchParams.set('share','missing-topic');await page.goto(invalid.href);
  assert.equal(await page.locator('.mode').count(),0);assert.match(await page.locator('#app').textContent(),/Không tìm thấy chủ đề/);
  const small=new URL(base);small.searchParams.set('share','doi-moi');await page.goto(small.href);
  assert.equal(await page.locator('.mode').count(),1);assert.equal(await page.locator(hidden).count(),0);await click(page,'mixed');
  const smallIds=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1:share:doi-moi')).ids);
  assert.ok(await page.evaluate(ids=>ids.every(id=>window.QUESTION_BANK.questions.find(q=>q.id===id).topic==='doi-moi'),smallIds));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,url:shared.href,total,checks:['only the selected topic is displayed','one practice tile and no other modes or navigation','practice stays in scope','wrong answers and stars persist','shared sessions restore after reload','old shared exams stay hidden and unchanged','full-site storage and parallel tab preserved','invalid links do not expose the full home','other shared topics also offer only practice','320/390/768/1440 responsive','no browser errors']}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
