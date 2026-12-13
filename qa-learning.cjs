const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const out=path.join(__dirname,'qa');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try {
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 await context.route('https://fonts.googleapis.com/**',r=>r.abort());
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date('2026-11-30T03:00:00Z')});
 await page.goto('http://127.0.0.1:4173');
 const totals=await page.evaluate(()=>({questions:window.QUESTION_BANK.questions.length,cards:window.QUESTION_BANK.questions.filter(q=>q.kind==='card').length}));
 const fraction=(n,total)=>new RegExp(`${n} / ${total}(?![0-9])`);
 const click=async action=>page.locator(`[data-action="${action}"]`).first().click();
 const openReview=async()=>{await page.locator('.brand').click();await click('review-saved');};
 const store=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-learning-v1')));
 const session=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
 const overflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await click('progress');assert.match(await page.locator('.stats-grid').textContent(),fraction(0,totals.questions));assert.equal(await page.locator('.progress-row').count(),23);
 await click('home');await click('mixed');
 const info=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));const q=window.QUESTION_BANK.questions.find(q=>q.kind==='choice');return {id:q.id,index:s.ids.indexOf(q.id),answer:q.answer};});
 assert.equal(await page.locator('.number-button').count(),totals.questions);
 assert.equal(await page.locator('.number-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),5);
 await page.locator(`[data-jump="${info.index}"]`).click();await page.locator(`[data-answer="${(info.answer+1)%4}"]`).click();await click('flag');
 assert.equal((await store()).questions[info.id].wrong,1);assert.equal(await page.locator('.number-button.incorrect.flagged svg').count(),1);
 await page.locator('.question-map > summary').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('lsd-ui-v1'))?.navOpen===false);
 await page.reload();await click('resume');assert.equal(await page.locator('.question-map').getAttribute('open'),null);
 assert.equal(await page.locator('[data-action="flag"]').getAttribute('aria-pressed'),'true');assert.equal((await store()).questions[info.id].attempts,1);
 await page.locator('.question-map > summary').click();await page.locator(`[data-jump="${totals.questions-1}"]`).click();assert.match(await page.locator('.question-count').textContent(),fraction(totals.questions,totals.questions));await page.locator(`[data-jump="${info.index}"]`).click();
 await openReview();assert.equal(await page.locator('.saved-question').count(),1);await click('start-review');assert.equal((await session()).ids.length,1);
 await page.locator(`[data-answer="${(info.answer+1)%4}"]`).click();await openReview();await page.locator('[data-review="frequent"]').click();assert.equal(await page.locator('.saved-question').count(),1);
 await click('start-review');await page.locator(`[data-answer="${info.answer}"]`).click();await openReview();await page.locator('[data-review="wrong"]').click();assert.equal(await page.locator('.saved-question').count(),0);
 await page.locator('[data-review="flagged"]').click();assert.equal(await page.locator('.saved-question').count(),1);await page.locator(`[data-toggle-flag="${info.id}"]`).click();assert.equal(await page.locator('.saved-question').count(),0);
 await click('progress');let p=await store();assert.equal(p.questions[info.id].attempts,3);assert.match(await page.locator('.stats-grid').textContent(),/33%/);assert.match(await page.locator('.stats-grid').textContent(),fraction(1,totals.questions));
 await page.screenshot({path:path.join(out,'progress-desktop.png'),fullPage:true});
 await openReview();await page.locator('[data-review="cards"]').click();assert.equal(await page.locator('.saved-question').count(),totals.cards);await click('start-review');const card=(await session()).ids[0];await click('reveal');assert.equal(await page.locator('[data-rating]').count(),3);await page.locator('[data-rating="0"]').click();let c=(await store()).questions[card];assert.equal(c.dueAt-c.lastAt,600000);
 await page.clock.fastForward(600001);await openReview();await page.locator('[data-review="due"]').click();assert.equal(await page.locator('.saved-question').count(),1);await click('start-review');assert.equal((await session()).ids[0],card);await click('reveal');await page.locator('[data-rating="2"]').click();c=(await store()).questions[card];assert.equal(c.intervalDays,3);
 await openReview();await page.locator('[data-review="due"]').click();assert.equal(await page.locator('.saved-question').count(),0);await click('progress');assert.match(await page.locator('.stats-grid').textContent(),/33%/);assert.match(await page.locator('.stats-grid').textContent(),fraction(1,totals.cards));
 await openReview();await page.locator('[data-review="cards"]').click();await page.screenshot({path:path.join(out,'review-desktop.png')});
 await click('summary');assert.equal(await page.locator('[data-summary-tab]').count(),2);await page.locator('[data-summary-tab="congresses"]').click();assert.equal(await page.locator('.summary-card').count(),14);assert.match(await page.locator('[data-summary-id="XIV"]').textContent(),/10%/);await page.screenshot({path:path.join(out,'summary-desktop.png'),fullPage:true});await page.locator('[data-summary-practice="XIV"]').click();assert.equal(await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));return s.ids.every(id=>window.QUESTION_BANK.questions.find(q=>q.id===id).congresses.includes('XIV'));}),true);
 await click('home');await click('exam-setup');await click('start-exam');const before=JSON.stringify((await store()).questions);await page.locator('[data-answer="0"]').click();await page.reload();await click('resume-exam');assert.equal(JSON.stringify((await store()).questions),before);
 // Timed exam still expires and records answers when a practice session is open.
 await click('home');await click('mixed');await page.clock.fastForward(3000001);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-exam-v1')).status),'finished');assert.equal((await session()).mode,'practice');
 await click('home');await click('exam-setup');await click('resume-exam');assert.equal(await page.locator('.review-question').count(),50);assert.match(await page.locator('.result-stats').textContent(),/50:00/);await click('home');await click('mixed');
 for(const width of [320,390,768]){
   await page.setViewportSize({width,height:844});await overflow();await click('progress');await overflow();await openReview();await overflow();await click('summary');await overflow();await click('home');await overflow();assert.equal(await page.locator('.mode').count(),4);await click('mixed');await overflow();
 }
 await page.setViewportSize({width:390,height:844});await page.locator('.question-map[open] > summary').click();await page.screenshot({path:path.join(out,'navigation-mobile.png'),fullPage:true});await page.locator('.question-map > summary').click();await page.screenshot({path:path.join(out,'navigation-expanded-mobile.png'),fullPage:true});await click('progress');await page.screenshot({path:path.join(out,'progress-mobile.png'),fullPage:true});
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,checks:['5-column navigation','collapse preference after reload','practice flags','jump to last question','wrong/frequent/flagged review','answer recovery','persistent distinct progress','MC accuracy excludes flashcards','three flashcard ratings','due queue and scheduling','summary XIV filter','active exam excluded from stats','exam expires during practice','320/390/768 responsive','no browser errors']}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
