const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const qa=path.join(__dirname,'qa');fs.mkdirSync(qa,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 // Keep local QA independent of external font service latency.
 await context.route('https://fonts.googleapis.com/**',route=>route.abort());
 const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4173');await page.evaluate(()=>document.fonts.ready);
 assert.equal(await page.locator('.mode').count(),4);
 await page.screenshot({path:path.join(qa,'home-desktop.png'),fullPage:true});
 await page.locator('[data-action="topics"]').click();assert.equal(await page.locator('.topic-card').count(),9);
 await page.screenshot({path:path.join(qa,'topics-desktop.png'),fullPage:true});
 await page.locator('[data-topic="truoc1930"]').click();
 // The topic includes both native MC questions and memory cards; find an MC item.
 for(let i=0;i<35&&await page.locator('.option').count()===0;i++)await page.locator('[data-action="next"]').click();
 assert.equal(await page.locator('.option').count(),4);
 const correct=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));return window.QUESTION_BANK.questions.find(q=>q.id===s.ids[s.index]).answer;});
 await page.locator(`[data-answer="${correct}"]`).click();assert.equal(await page.locator('.feedback h3').first().textContent(),'Giải thích');assert.equal(await page.locator('.option.correct').count(),1);
 const locked=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')).answers);
 await page.locator(`[data-answer="${(correct+1)%4}"]`).click({force:true});assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')).answers),locked);
 await page.screenshot({path:path.join(qa,'practice-desktop.png'),fullPage:true});
 await page.locator('[data-action="next"]').click();await page.locator('[data-action="prev"]').click();assert.equal(await page.locator('.feedback').count(),1);
 await page.locator('[data-action="home"]').click();await page.locator('[data-action="topics"]').click();await page.locator('[data-topic="dai-hoi"]').click();
 assert.equal(await page.locator('[data-congress]').count(),15);
 await page.screenshot({path:path.join(qa,'congresses-desktop.png'),fullPage:true});
 await page.locator('[data-congress="all"]').click();
 assert.equal(await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));return s.ids.every(id=>window.QUESTION_BANK.questions.find(q=>q.id===id).topic==='dai-hoi');}),true);
 await page.locator('[data-action="home"]').click();await page.locator('[data-action="topics"]').click();await page.locator('[data-topic="dai-hoi"]').click();await page.locator('[data-congress="XIV"]').click();
 assert.equal(await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));return s.ids.every(id=>window.QUESTION_BANK.questions.find(q=>q.id===id).congresses.includes('XIV'));}),true);
 assert.equal(await page.locator('.option').count(),4);
 const xivAnswer=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));return window.QUESTION_BANK.questions.find(q=>q.id===s.ids[s.index]).answer;});
 await page.locator('[data-answer="'+xivAnswer+'"]').click();assert.equal(await page.locator('.option.correct').count(),1);
 await page.screenshot({path:path.join(qa,'converted-congress-desktop.png'),fullPage:true});
 await page.locator('[data-action="home"]').click();await page.locator('[data-action="mixed"]').click();
 const mixed=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
 const totals=await page.evaluate(()=>({n:window.QUESTION_BANK.questions.length,topics:new Set(window.QUESTION_BANK.questions.map(q=>q.topic)).size}));assert.equal(mixed.ids.length,totals.n);assert.equal(new Set(mixed.ids).size,totals.n);assert.equal(totals.topics,9);
 // Check the visible answer field, including after resuming an existing session.
 const correctedIndex=mixed.ids.indexOf('a5257d139a8a');assert.ok(correctedIndex>=0);
 await page.locator('[data-jump="'+correctedIndex+'"]').click();
 const correctedAnswer=await page.evaluate(()=>window.QUESTION_BANK.questions.find(q=>q.id==='a5257d139a8a').answer);
 await page.locator('[data-answer="'+correctedAnswer+'"]').click();
 assert.match(await page.locator('.option.correct').textContent(),/hai nhiệm vụ dân tộc và dân chủ/);
 assert.doesNotMatch(await page.locator('.option.correct').textContent(),/vai trò lãnh đạo/i);
 await page.reload();await page.locator('[data-action="resume"]').click();
 assert.match(await page.locator('.option.correct').textContent(),/hai nhiệm vụ dân tộc và dân chủ/);
 await page.locator('[data-action="home"]').click();await page.locator('[data-action="exam-setup"]').click();await page.locator('[data-action="start-exam"]').click();
 let exam=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')));
 assert.equal(exam.ids.length,50);assert.equal(new Set(exam.ids).size,50);assert.equal(exam.deadline-exam.startedAt,3000000);assert.equal(await page.locator('.feedback').count(),0);assert.equal(await page.locator('.number-button').count(),50);
 const firstAnswer=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));return window.QUESTION_BANK.questions.find(q=>q.id===s.ids[0]).answer;});
 await page.locator(`[data-answer="${firstAnswer}"]`).click();assert.equal(await page.locator('.feedback').count(),0);assert.equal(await page.locator('.option.correct').count(),0);await page.locator('[data-action="flag"]').click();assert.equal(await page.locator('.number-button.flagged').count(),1);
 await page.locator('[data-jump="20"]').click();await page.locator('[data-answer="0"]').click();await page.screenshot({path:path.join(qa,'exam-desktop.png'),fullPage:true});
 await page.reload();await page.locator('[data-action="resume-exam"]').click();
 assert.equal(await page.locator('.number-button.answered').count(),2);assert.equal(await page.locator('.number-button.flagged').count(),1);
 const deadline=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')).deadline);assert.equal(deadline,exam.deadline);
 // Changing study modes must preserve the ongoing timed exam.
 await page.locator('[data-action="home"]').click();await page.locator('[data-action="mixed"]').click();await page.locator('[data-action="home"]').click();await page.locator('[data-action="resume-exam"]').click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')).deadline),deadline);
 await page.locator('[data-action="submit"]').click();assert.equal(await page.locator('dialog[open]').count(),1);assert.match(await page.locator('#dialog-description').textContent(),/48/);await page.locator('#cancel-dialog').click();assert.equal(await page.locator('dialog[open]').count(),0);
 // Deterministic scoring: 1 correct, 1 wrong, 48 blanks.
 await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));const qs=window.QUESTION_BANK.questions;s.answers={[s.ids[0]]:qs.find(q=>q.id===s.ids[0]).answer,[s.ids[1]]:(qs.find(q=>q.id===s.ids[1]).answer+1)%4};localStorage.setItem('lsd-study-v1',JSON.stringify(s));localStorage.setItem('lsd-exam-v1',JSON.stringify(s));});
 await page.reload();await page.locator('[data-action="resume-exam"]').click();await page.locator('[data-action="submit"]').click();await page.locator('#confirm-submit').click();
 assert.equal(await page.locator('.score').textContent(),'0.2 / 10');assert.equal(await page.locator('.review-question').count(),50);await page.locator('[data-filter="wrong"]').click();assert.equal(await page.locator('.review-question:not(.hidden)').count(),1);await page.locator('.review-question:not(.hidden) > summary').click();assert.equal(await page.locator('.review-question:not(.hidden) .feedback').count(),1);
 await page.screenshot({path:path.join(qa,'result-desktop.png'),fullPage:true});
 await page.locator('[data-action="retry-exam"]').click();const second=await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')).ids);assert.notDeepEqual(second,exam.ids);
 // Expiry while open auto-submits and caps elapsed time to 50 minutes.
 await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('lsd-study-v1'));Date.now=()=>s.deadline+50;});
 await page.waitForSelector('.result-title');assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lsd-study-v1')).status),'finished');assert.match(await page.locator('.result-stats').textContent(),/50:00/);
 await page.reload();await page.locator('.brand').click();
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(qa,'home-mobile.png'),fullPage:true});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('[data-action="topics"]').click();await page.screenshot({path:path.join(qa,'topics-mobile.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('[data-topic="truoc1930"]').click();await page.screenshot({path:path.join(qa,'practice-mobile.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('[data-action="home"]').click();await page.locator('[data-action="exam-setup"]').click();await page.locator('[data-action="start-exam"]').click();await page.screenshot({path:path.join(qa,'exam-mobile.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);const report={passed:true,total:totals.n,multipleChoice:await page.evaluate(()=>window.QUESTION_BANK.questions.filter(q=>q.kind==='choice').length),topics:9,examCount:50,examDuration:3000000,checks:['congress topic','all congresses','individual congress filter','practice feedback','answer lock','previous/next','memory card','mixed all topics','random 50 unique','no exam feedback','jump and flag','reload persistence','mode switch persistence','submit confirmation','scoring','result filters','reshuffle','auto-submit','desktop and mobile overflow','no browser errors']};fs.writeFileSync(path.join(qa,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
