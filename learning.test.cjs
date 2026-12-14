const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create,DAY,KEY}=require('./dist/learning.js');
const qs=[{id:'a',kind:'choice',answer:1},{id:'b',kind:'choice',answer:0},{id:'c',kind:'card'},{id:'d',kind:'card'}];

test('duplicate histories merge once, retain latest outcome and share stars',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const active=[{id:'keep',kind:'choice',answer:2}],retiredQuestions=[{id:'old',kind:'choice',answer:0,convertedFrom:'card'}];
 const config={aliases:{old:'keep'},retiredQuestions};
 storage.setItem(KEY,JSON.stringify({version:1,questions:{
  keep:{attempts:2,correct:1,wrong:1,lastCorrect:true,lastAt:100,flagged:false},
  old:{attempts:3,correct:2,wrong:1,lastCorrect:false,lastAt:200,flagged:true,rating:0}
 },events:{'legacy:old':200},exams:{},migrations:{}}));
 let s=create(storage,active,()=>1000,config);
 assert.equal(s.get('keep').attempts,5);assert.equal(s.get('old').attempts,5);
 assert.equal(s.get('keep').lastCorrect,false);assert.equal(s.get('keep').flagged,true);
 assert.equal(s.stats().learned,1);assert.equal(s.stats().choiceAttempts,2);assert.equal(s.stats().choiceCorrect,1);
 assert.deepEqual(s.pool('wrong-starred').map(q=>q.id),['keep']);
 const legacy={id:'legacy',mode:'practice',startedAt:200,ids:['old'],answers:{},grades:{old:false},flags:[]};
 s.importSession(legacy);assert.equal(s.get('keep').attempts,5);
 s.record('old',true,s.eventId(legacy,'old'));s.record('old',true,s.eventId(legacy,'old'));
 assert.equal(s.get('keep').attempts,6);assert.equal(s.stats().choiceAttempts,3);
 s.setFlag('old',false);s=create(storage,active,()=>1000,config);
 assert.equal(s.get('keep').attempts,6);assert.equal(s.get('keep').flagged,false);
 assert.equal(s.get('keep').lastCorrect,true);assert.equal(s.pool('wrong-starred').length,0);
 assert.ok(!s.snapshot().questions.old);
});

test('saved exams grade original option orders while recording canonical questions',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const s=create(storage,[{id:'keep',kind:'choice',answer:2}],()=>1000,{aliases:{old:'keep'},retiredQuestions:[{id:'old',kind:'choice',answer:0}]});
 const exam={id:'exam',mode:'exam',status:'active',ids:['keep','old'],answers:{keep:2,old:0},flags:['old']};
 s.importSession(exam);assert.equal(s.stats().choiceAttempts,0);assert.equal(s.get('keep').flagged,true);
 exam.status='finished';exam.finishedAt=500;s.importSession(exam);s.importSession(exam);
 assert.equal(s.stats().learned,1);assert.equal(s.stats().choiceAttempts,2);assert.equal(s.stats().choiceCorrect,2);
 assert.equal(s.snapshot().exams.exam.correct,2);
});

test('retired card self-ratings do not become MC attempts on a non-card survivor',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const config={aliases:{old:'keep'},retiredQuestions:[{id:'old',kind:'choice',answer:0,convertedFrom:'card'}]};
 const active=[{id:'keep',kind:'choice',answer:2}];const s=create(storage,active,()=>1000,config);
 s.importSession({id:'legacy',mode:'practice',startedAt:100,ids:['old'],answers:{},grades:{old:true},flags:[]});
 assert.equal(s.stats().learned,1);assert.equal(s.stats().choiceAttempts,0);
 assert.equal(create(storage,active,()=>1000,config).stats().choiceAttempts,0);
});
function setup(){const memory=new Map();let now=1000000;const storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};return {store:create(storage,qs,()=>now),storage,advance:ms=>now+=ms,now:()=>now};}
test('answers count once across migration/reload, MC accuracy excludes cards',()=>{
 const {store:s,storage}=setup();s.record('a',false,'first');s.record('a',true,'second');s.record('a',true,'second');s.rate('c',2,'card');
 assert.deepEqual(s.stats(),{total:4,learned:2,choiceAttempts:2,choiceCorrect:1,accuracy:50,cardsLearned:1,cardsKnown:1,cardsTotal:2,wrong:0});
 const next=create(storage,qs);assert.equal(next.get('a').attempts,2);assert.equal(next.pool('wrong').length,0);
 const old={mode:'practice',startedAt:123,ids:['b','d'],answers:{b:2},grades:{d:false},flags:['b']};next.importSession(old);next.importSession(old);
 assert.equal(next.get('b').attempts,1);assert.equal(next.get('d').attempts,1);next.setFlag('b',false);next.importSession(old);assert.equal(next.get('b').flagged,false);
});
test('only final submitted exam answers affect stats; submission is idempotent',()=>{
 const {store:s}=setup();const exam={id:'exam',mode:'exam',status:'active',ids:['a','b'],answers:{a:0},flags:[]};s.importSession(exam);assert.equal(s.stats().learned,0);
 exam.answers.a=1;exam.status='finished';exam.finishedAt=3000;s.importSession(exam);s.importSession(exam);
 assert.equal(s.get('a').correct,1);assert.equal(s.stats().choiceAttempts,1);assert.equal(s.get('b').attempts,undefined);assert.equal(Object.keys(s.snapshot().exams).length,1);
});
test('wrong, frequent and flagged queues persist and resolve independently',()=>{
 const {store:s,storage}=setup();s.record('a',false,'1');s.record('a',false,'2');s.setFlag('a',true);s.record('a',true,'3');
 assert.equal(s.pool('wrong').length,0);assert.deepEqual(s.pool('frequent').map(q=>q.id),['a']);assert.deepEqual(create(storage,qs).pool('flagged').map(q=>q.id),['a']);
 s.setFlag('a',false);assert.equal(s.pool('flagged').length,0);
});
test('spaced repetition schedules and prioritizes overdue cards, then unseen cards',()=>{
 const {store:s,advance,now}=setup();s.rate('c',0,'c1');assert.equal(s.get('c').dueAt,now()+600000);assert.equal(s.pool('due').length,0);advance(600000);
 assert.deepEqual(s.pool('due').map(q=>q.id),['c']);assert.deepEqual(s.pool('cards').map(q=>q.id),['c','d']);
 s.rate('c',1,'c2');assert.equal(s.get('c').dueAt,now()+DAY);s.rate('c',2,'c3');assert.equal(s.get('c').dueAt,now()+3*DAY);s.rate('c',2,'c4');assert.equal(s.get('c').intervalDays,7);
 assert.deepEqual(s.pool('cards').map(q=>q.id),['d','c']);s.rate('c',0,'c5');assert.equal(s.get('c').intervalDays,0);assert.equal(s.get('c').streak,0);
});
test('malformed or unavailable browser storage does not stop learning',()=>{
 const s=create({getItem:()=>'{',setItem:()=>{throw Error('quota')}},qs);assert.doesNotThrow(()=>s.record('a',true,'a'));assert.equal(s.stats().learned,1);
 assert.equal(KEY,'lsd-learning-v1');
});
test('importing an older saved exam does not replace the latest answer outcome',()=>{
 const {store:s}=setup();s.record('a',true,'new');s.rate('c',2,'new-card');const due=s.get('c').dueAt;
 s.importSession({id:'old',mode:'exam',status:'finished',finishedAt:100,ids:['a'],answers:{a:0},flags:[]});
 s.importSession({id:'old-card',mode:'practice',startedAt:100,ids:['c'],answers:{},grades:{c:false},flags:[]});
 assert.equal(s.get('a').lastCorrect,true);assert.equal(s.get('a').wrong,1);assert.equal(s.pool('wrong').length,0);assert.equal(s.get('c').dueAt,due);assert.equal(s.get('c').rating,2);
});


test('combined wrong/starred queue deduplicates, retains stars and removes corrected unstarred questions',()=>{
 const {store:s,storage}=setup();
 s.record('a',false,'wrong-a');s.setFlag('a',true);s.setFlag('b',true);s.record('c',false,'wrong-c');
 const ids=()=>new Set(s.pool('wrong-starred').map(q=>q.id));
 assert.deepEqual(ids(),new Set(['a','b','c']));
 assert.equal(s.pool('wrong-starred').length,3);
 s.record('a',true,'fixed-a');assert.ok(ids().has('a'));
 s.setFlag('a',false);assert.deepEqual(ids(),new Set(['b','c']));
 s.record('c',true,'fixed-c');assert.deepEqual(ids(),new Set(['b']));
 assert.deepEqual(create(storage,qs).pool('wrong-starred').map(q=>q.id),['b']);
 s.setFlag('b',false);assert.deepEqual(s.pool('wrong-starred'),[]);
});

test('converted card ratings are retained without becoming MC accuracy',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const converted=[{id:'old',kind:'choice',answer:2,convertedFrom:'card'}];
 storage.setItem(KEY,JSON.stringify({version:1,questions:{old:{attempts:3,correct:2,wrong:1,lastCorrect:false,lastAt:100,flagged:true,rating:0,dueAt:500}},events:{'legacy:old':100},exams:{},migrations:{legacy:true}}));
 const s=create(storage,converted,()=>1000);
 assert.equal(s.get('old').attempts,3);assert.equal(s.get('old').flagged,true);
 assert.equal(s.stats().learned,1);assert.equal(s.stats().choiceAttempts,0);assert.equal(s.stats().accuracy,null);
 const session={id:'legacy',mode:'practice',startedAt:100,ids:['old'],answers:{},grades:{},legacyCardGrades:{old:false},flags:['old']};
 s.importSession(session);assert.equal(s.get('old').attempts,3);
 const event=s.eventId(session,'old');assert.equal(event,'legacy:old:mc-v1');
 s.record('old',true,event);s.record('old',true,event);
 assert.equal(s.get('old').attempts,4);assert.equal(s.stats().choiceAttempts,1);assert.equal(s.stats().choiceCorrect,1);assert.equal(s.stats().accuracy,100);
 s.importSession(session);assert.equal(s.get('old').lastCorrect,true);assert.equal(s.stats().choiceAttempts,1);
 const next=create(storage,converted);assert.equal(next.get('old').flagged,true);assert.equal(next.stats().choiceAttempts,1);
});
test('an old card session can be recovered when no learning history exists',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const s=create(storage,[{id:'old',kind:'choice',answer:2,convertedFrom:'card'}]);
 const session={id:'recover',mode:'practice',startedAt:100,ids:['old'],answers:{},grades:{old:true},flags:['old']};
 s.importSession(session);s.importSession(session);
 assert.equal(s.get('old').attempts,1);assert.equal(s.get('old').flagged,true);assert.equal(s.stats().choiceAttempts,0);
 s.record('old',false,s.eventId(session,'old'));
 assert.equal(s.get('old').attempts,2);assert.equal(s.stats().choiceAttempts,1);assert.equal(s.stats().accuracy,0);
});
