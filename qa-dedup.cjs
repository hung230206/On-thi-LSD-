const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const url=process.env.BASE_URL||'http://127.0.0.1:4173';
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('https://fonts.googleapis.com/**',r=>r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
  const fixture=await page.evaluate(()=>{
   const b=window.QUESTION_BANK,old=b.retiredQuestions.find(q=>!q.convertedFrom&&!b.questions.find(x=>x.id===b.questionAliases[q.id]).convertedFrom);
   return {old,keep:b.questions.find(q=>q.id===b.questionAliases[old.id]),other:b.questions.find(q=>q.id!==b.questionAliases[old.id]),total:b.questions.length};
  });
  await page.evaluate(({old,keep,other})=>{
   const now=Date.now();
   const record=(good,at,flagged)=>({attempts:1,correct:good?1:0,wrong:good?0:1,lastCorrect:good,lastAt:at,flagged});
   localStorage.setItem('lsd-learning-v1',JSON.stringify({version:1,questions:{[keep.id]:record(true,now-100,false),[old.id]:record(false,now,true)},events:{['seed:'+keep.id]:now-100,['seed:'+old.id]:now},exams:{},migrations:{seed:true}}));
   localStorage.setItem('lsd-study-v1',JSON.stringify({id:'seed',mode:'practice',status:'active',ids:[keep.id,old.id,other.id],index:1,answers:{[keep.id]:keep.answer,[old.id]:(old.answer+1)%4},grades:{},ratings:{},revealed:{},flags:[old.id],startedAt:now}));
  },fixture);
  await page.reload();await page.locator('[data-action="resume"]').click();
  let saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
  assert.deepEqual(saved.ids,[fixture.old.id,fixture.other.id]);assert.equal(saved.index,0);
  assert.equal(await page.locator('.number-button').count(),2);assert.equal(await page.locator('.option.wrong').count(),1);
  assert.ok((await page.locator('.option.correct').textContent()).includes(fixture.old.options[fixture.old.answer]));
  assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');
  const history=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-learning-v1')));
  let data=await history();assert.equal(data.questions[fixture.keep.id].attempts,2);assert.ok(!data.questions[fixture.old.id]);
  await page.reload();await page.locator('[data-action="resume"]').click();
  assert.equal((await history()).questions[fixture.keep.id].attempts,2);
  await page.locator('[data-action="flag"]').click();await page.reload();await page.locator('[data-action="resume"]').click();
  assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'false');
  await page.locator('[data-action="home"]').click();await page.locator('[data-action="mixed"]').click();
  saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
  assert.equal(saved.ids.length,fixture.total);
  assert.equal(await page.evaluate(ids=>ids.some(id=>window.QUESTION_BANK.questionAliases[id]),saved.ids),false);
  await context.close();
  // A pre-update exam keeps its exact 50 original records, option orders and deadline.
  const examContext=await browser.newContext({viewport:{width:390,height:844}});
  await examContext.route('https://fonts.googleapis.com/**',r=>r.abort());
  const examPage=await examContext.newPage();examPage.on('pageerror',e=>errors.push(e.message));await examPage.goto(url);
  const seeded=await examPage.evaluate(({old,keep})=>{
   localStorage.clear();const qs=[keep,old,...window.QUESTION_BANK.questions.filter(q=>q.id!==keep.id).slice(0,48)];
   const now=Date.now(),exam={id:'old-exam',mode:'exam',status:'active',ids:qs.map(q=>q.id),index:1,answers:Object.fromEntries(qs.map(q=>[q.id,q.answer])),grades:{},ratings:{},revealed:{},flags:[old.id],startedAt:now,deadline:now+3000000};
   localStorage.setItem('lsd-study-v1',JSON.stringify(exam));localStorage.setItem('lsd-exam-v1',JSON.stringify(exam));return exam;
  },fixture);
  await examPage.reload();await examPage.locator('[data-action="resume-exam"]').click();
  saved=await examPage.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
  assert.deepEqual(saved.ids,seeded.ids);assert.equal(saved.deadline,seeded.deadline);
  assert.equal(await examPage.locator('.number-button').count(),50);
  assert.equal((await examPage.evaluate(()=>JSON.parse(localStorage.getItem('lsd-learning-v1')))).questions[fixture.keep.id].attempts,0);
  await examPage.locator('[data-action="submit"]').click();await examPage.locator('#confirm-submit').click();
  data=await examPage.evaluate(()=>JSON.parse(localStorage.getItem('lsd-learning-v1')));
  assert.equal(data.exams['old-exam'].total,50);assert.equal(data.exams['old-exam'].correct,50);
  assert.equal(data.questions[fixture.keep.id].attempts,2);assert.equal(data.questions[fixture.keep.id].correct,2);
  await examPage.reload();assert.equal((await examPage.evaluate(()=>JSON.parse(localStorage.getItem('lsd-learning-v1')))).questions[fixture.keep.id].attempts,2);
  await examPage.locator('[data-action="exam-setup"]').click();await examPage.locator('[data-action="start-exam"]').click();
  saved=await examPage.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
  assert.equal(saved.ids.length,50);assert.equal(new Set(saved.ids).size,50);
  assert.equal(await examPage.evaluate(ids=>ids.some(id=>window.QUESTION_BANK.questionAliases[id]),saved.ids),false);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,total:fixture.total,checks:['saved practice deduplicated','original selected options retained','merged progress and stars','no double counting on reload','new practice uses active bank','saved 50-question exam and deadline retained','old option order graded correctly','new exam draws only unique active questions']}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
