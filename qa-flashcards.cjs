const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},hasTouch:true});
  await context.route('https://fonts.googleapis.com/**',route=>route.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.BASE_URL||'http://127.0.0.1:4173');
  const click=action=>page.locator(`[data-action="${action}"]`).first().click();
 const openReview=async()=>{await page.locator('.brand').click();await click('review-saved');};
  const card=page.locator('.flashcard');
  const session=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
  const learning=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-learning-v1')));
  const side=async back=>{
   assert.equal(await card.getAttribute('aria-pressed'),String(back));
   assert.equal(await page.locator('.flashcard-front').getAttribute('aria-hidden'),String(back));
   assert.equal(await page.locator('.flashcard-back').getAttribute('aria-hidden'),String(!back));
   assert.equal(await page.locator('.flashcard-details').isVisible(),back);
  };
  await openReview();await page.locator('[data-review="cards"]').click();await click('start-review');
  const initial=await session(),id=initial.ids[0];
  const q=await page.evaluate(id=>window.QUESTION_BANK.questions.find(q=>q.id===id),id);
  assert.equal(await page.locator('.flashcard-question').textContent(),q.question);
  assert.equal(await page.locator('.memory-answer').textContent(),q.textAnswer);
  assert.equal(await page.locator('.question-content > .question-text').count(),0);
  await side(false);const before=JSON.stringify(await learning());
  // Native keyboard activation keeps focus on the same animated card.
  await card.focus();await page.keyboard.press('Enter');await side(true);
  assert.equal(await card.evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Space');await side(false);
  assert.equal(JSON.stringify(await learning()),before);
  await page.reload();await click('resume');await side(false);
  await card.click();await side(true);await page.reload();await click('resume');await side(true);
  await page.locator('[data-rating="2"]').click();
  const rated=JSON.stringify(await learning());assert.equal((await session()).grades[id],true);
  await card.click();await side(false);await card.click();await side(true);
  assert.equal(JSON.stringify(await learning()),rated);
  assert.equal(await page.locator('.memory-buttons').count(),0);
  await click('flag');assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');
  await click('next');await side(false);await click('prev');await side(true);
  // Exercise both faces of the longest answer on small screens without clipping.
  const longest=await page.evaluate(()=>window.QUESTION_BANK.questions.filter(q=>q.kind==='card').sort((a,b)=>b.textAnswer.length-a.textAnswer.length)[0].id);
  const index=(await session()).ids.indexOf(longest);
  if(await page.locator('.question-map').getAttribute('open')===null)await page.locator('.question-map > summary').click();
  await page.locator(`[data-jump="${index}"]`).click();
  if(await card.getAttribute('aria-pressed')==='true')await card.click();
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:1000});
   for(let i=0;i<2;i++){
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const fits=await page.locator('.flashcard-face').evaluateAll(faces=>faces.every(el=>el.scrollHeight<=el.clientHeight+2&&el.scrollWidth<=el.clientWidth+2));
    assert.ok(fits,`card faces fit at ${width}px`);await card.tap();
   }
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('.flashcard-inner').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  await card.click();await side(true);await card.click();await side(false);
  fs.mkdirSync(path.join(__dirname,'qa'),{recursive:true});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(__dirname,'qa/flashcard-front-mobile.png'),fullPage:true});
  await card.tap();await side(true);
  await page.screenshot({path:path.join(__dirname,'qa/flashcard-back-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,url:process.env.BASE_URL||'local',checks:['two separate card faces','flip with touch and keyboard','focus retained','saved front and back after reload','flips do not grade or reschedule','rating and flags retained','navigation restores face','long answer fits 320/390/768/1440','reduced motion','no browser errors']}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
