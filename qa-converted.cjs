
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('https://fonts.googleapis.com/**',r=>r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url=process.env.BASE_URL||'http://127.0.0.1:4173';
  await page.goto(url);
  const converted=await page.evaluate(()=>window.QUESTION_BANK.questions.filter(q=>q.convertedFrom==='card'));
  const total=await page.evaluate(()=>window.QUESTION_BANK.questions.length);
  assert.ok(converted.length>0);
  const plain=await page.evaluate(()=>window.QUESTION_BANK.questions.find(q=>!q.convertedFrom));
  const click=action=>page.locator('[data-action="'+action+'"]').first().click();
  await click('mixed');
  const ids=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')).ids);
  for(let i=0;i<converted.length;i++){
   const q=converted[i];await page.locator('[data-jump="'+ids.indexOf(q.id)+'"]').click();
   assert.equal(await page.locator('.option').count(),4);assert.equal(await page.locator('.flashcard').count(),0);
   const selected=i===0?(q.answer+1)%4:q.answer;
   await page.locator('[data-answer="'+selected+'"]').click();
   assert.equal(await page.locator('.option.correct').count(),1);
   assert.ok((await page.locator('.option.correct').textContent()).includes(q.options[q.answer]));
   if(i%50===49)console.log('Converted MC rendered and graded:',i+1);
  }
  await page.reload();await click('resume');assert.equal(await page.locator('.number-button.answered').count(),converted.length);
  await click('home');await click('review-saved');
  assert.equal(await page.locator('[data-review="cards"]').count(),0);
  assert.equal(await page.locator('[data-review="due"]').count(),0);
  // Restore a pre-conversion session: self-grades are not selected MC answers.
  const legacy=converted[0],ctx=await browser.newContext({viewport:{width:390,height:844}});
  await ctx.route('https://fonts.googleapis.com/**',r=>r.abort());
  await ctx.addInitScript(({legacy,plain})=>{
   if(localStorage.getItem('qa-conversion-seeded'))return;
   localStorage.setItem('qa-conversion-seeded','1');
   const r={attempts:3,correct:2,wrong:1,lastCorrect:true,lastAt:1000,flagged:true,rating:2,intervalDays:3,streak:1,dueAt:259201000};
   const mc={attempts:1,correct:1,wrong:0,lastCorrect:true,lastAt:1000,flagged:false};
   localStorage.setItem('lsd-learning-v1',JSON.stringify({version:1,questions:{[legacy.id]:r,[plain.id]:mc},events:{['legacy:'+legacy.id]:1000,['legacy:'+plain.id]:1000},exams:{},migrations:{legacy:true}}));
   localStorage.setItem('lsd-study-v1',JSON.stringify({id:'legacy',mode:'practice',status:'active',ids:[legacy.id,plain.id],index:0,answers:{[plain.id]:plain.answer},grades:{[legacy.id]:true},ratings:{[legacy.id]:2},revealed:{[legacy.id]:true},flags:[legacy.id],startedAt:1000}));
  },{legacy,plain});
  const old=await ctx.newPage();old.on('pageerror',e=>errors.push(e.message));await old.goto(url);
  await old.locator('[data-action="resume"]').click();
  assert.equal(await old.locator('.option').count(),4);assert.equal(await old.locator('.option[aria-pressed="true"]').count(),0);
  assert.equal(await old.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');
  assert.equal(await old.locator('.number-button.answered').count(),1);
  const wrong=(legacy.answer+1)%4;await old.locator('[data-answer="'+wrong+'"]').click();
  let data=await old.evaluate(()=>JSON.parse(localStorage.getItem('lsd-learning-v1')));
  assert.equal(data.questions[legacy.id].attempts,4);assert.equal(data.questions[legacy.id].choiceAttempts,1);assert.equal(data.questions[legacy.id].choiceCorrect,0);
  assert.equal(data.questions[plain.id].attempts,1);
  await old.reload();await old.locator('[data-action="resume"]').click();
  data=await old.evaluate(()=>JSON.parse(localStorage.getItem('lsd-learning-v1')));
  assert.equal(data.questions[legacy.id].attempts,4);
  assert.equal(await old.locator('.option[aria-pressed="true"]').getAttribute('data-answer'),String(wrong));
  for(const width of [320,390,768,1440]){
   await old.setViewportSize({width,height:844});
   assert.equal(await old.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }
  fs.mkdirSync(path.join(__dirname,'qa'),{recursive:true});
  await old.setViewportSize({width:390,height:844});await old.screenshot({path:path.join(__dirname,'qa/converted-question-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,url,converted:converted.length,total,checks:['all active converted MC rendered and graded','four options','reload restores actual answers','no flashcard-only tabs','old self-grades not fabricated as MC answers','legacy progress and stars retained','first MC attempt counted separately','no duplicate migration','320/390/768/1440 responsive','no browser errors']}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
