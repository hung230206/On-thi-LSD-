const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context={window:{}};
vm.runInNewContext(fs.readFileSync('dist/questions.js','utf8'),context);
const bank=JSON.parse(JSON.stringify(context.window.QUESTION_BANK));
const audit=JSON.parse(fs.readFileSync('docs/question-import-2026-12-13.json','utf8'));
const conversion=JSON.parse(fs.readFileSync("docs/flashcard-conversion-2026-12-13.json","utf8"));
const before=JSON.parse(fs.readFileSync('docs/question-bank-before-dedup-2026-12-14.json','utf8'));
const dedup=JSON.parse(fs.readFileSync('docs/question-dedup-2026-12-14.json','utf8'));
const imported=uid=>get(audit.imports.find(x=>x.sourceUid===uid).targetId);
const get=id=>{const q=before.find(q=>q.id===id);assert.ok(q,id);return q;};
const answerText=id=>{const q=get(id);return q.options[q.answer];};

test('dedup keeps one reviewed version and preserves every source and archived ID',()=>{
 const active=new Map(bank.questions.map(q=>[q.id,q]));
 const archived=new Map(bank.retiredQuestions.map(q=>[q.id,q]));
 assert.deepEqual([dedup.summary.before,dedup.summary.groups,dedup.summary.removed,dedup.summary.after],[856,120,154,702]);
 assert.equal(archived.size,154);assert.equal(active.size+archived.size,before.length);
 assert.deepEqual(bank.questionAliases,dedup.aliases);
 for(const q of before){
  const target=bank.questionAliases[q.id]||q.id;
  assert.ok(active.has(target),q.id);assert.ok(!bank.questionAliases[target],q.id);
  if(target!==q.id)assert.deepEqual(archived.get(q.id),q);
  const kept=active.get(target);
  for(const src of q.sources||[])assert.ok((kept.sources||[]).some(s=>JSON.stringify(s)===JSON.stringify(src)),q.id);
  for(const ref of q.references||[])assert.ok(kept.references.some(r=>JSON.stringify(r)===JSON.stringify(ref)),q.id);
  if(target===q.id){assert.deepEqual(kept.options,q.options);assert.equal(kept.answer,q.answer);}
 }
 const normalize=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'');
 assert.equal(new Set(bank.questions.map(q=>normalize(q.question))).size,702);
 const kept=active.get('3030ec714733');assert.match(kept.options[kept.answer],/III/);
 assert.equal(bank.questionAliases['5b25e7f5becd'],kept.id);
 assert.ok(active.has('098525368707'));assert.ok(active.has('f247517f5d92'));
 assert.ok(active.has('b5f913065205'));assert.ok(active.has('0d5d2c5afcb3'));
});

test('bank has unique persistent IDs, valid choices and nonempty card answers',()=>{
  assert.equal(bank.questions.length,dedup.summary.after);
  assert.equal(new Set(bank.questions.map(q=>q.id)).size,dedup.summary.after);
  assert.equal(bank.questions.filter(q=>q.kind==='choice').length,dedup.summary.after);
  const topics=new Set(bank.topics.map(t=>t.id));
  for(const q of bank.questions){
    assert.ok(q.question.trim(),q.id);
    assert.ok(topics.has(q.topic),q.id);
    assert.ok(q.congresses.every(c=>bank.congresses.includes(c)),q.id);
    if(q.kind==='choice'){
      assert.equal(q.options.length,4,q.id);
      assert.equal(new Set(q.options).size,4,q.id);
      assert.ok(Number.isInteger(q.answer)&&q.answer>=0&&q.answer<4,q.id);
    }else{
      assert.equal(q.kind,'card',q.id);
      assert.ok(q.textAnswer.trim(),q.id);
    }
  }
});

test('1930 comparison fixes the actual displayed answer and agrees with the MC key',()=>{
  const card=get('a5257d139a8a');
  assert.match(card.options[card.answer],/hai nhiệm vụ dân tộc và dân chủ/);
  assert.match(card.options[card.answer],/lực lượng/);
  assert.doesNotMatch(card.options[card.answer],/vai trò lãnh đạo/i);
  assert.notEqual(card.explanation,'Vai trò lãnh đạo Cách mạng');
  const choice=get('6fdff22a19a4');
  assert.equal(choice.options[choice.answer],'Vị trí của hai nhiệm vụ chiến lược');
});

test('answer includes the model, policy purpose and full 2011 distribution forms',()=>{
  assert.equal(answerText('563a990e33e6'),'Kinh tế thị trường định hướng xã hội chủ nghĩa.');
  assert.match(answerText('53745e30d40d'),/kháng chiến đến thắng lợi/);
  assert.match(answerText('ba12d79bcb20'),/an sinh xã hội, phúc lợi xã hội/);
  assert.match(answerText('3817b332fdc3'),/ngày càng phồn vinh, hạnh phúc/);
  assert.match(get('b5991cf370f7').question,/tổ chức công khai/);
  assert.match(get('ccdb39dd739a').question,/đình chỉ chiến sự ở Việt Nam/);
});

test('2017 wording stays historical while 2025 wording uses the newer policy',()=>{
  assert.match(get('a22bd2b864f9').question,/2017/);
  const old=get('c371effda7d2');
  assert.match(old.options[old.answer],/một động lực quan trọng/);
  assert.doesNotMatch(old.options[old.answer],/quan trọng nhất/);
  for(const id of ['d3d2671ee7aa','4a78f1003e8e']){
    assert.match(get(id).question,/2025/);
    assert.match(answerText(id),/một động lực quan trọng nhất/i);
  }
});

test('XIV cards distinguish dated events, future targets and the decision on Party rules',()=>{
  assert.match(answerText('3baa165abbc0'),/19-23\/1\/2026/);
  assert.match(answerText('46c5880d9cd8'),/200.*180.*20/);
  assert.match(get('95563b7420f9').question,/23\/1\/2026/);
  assert.match(answerText('95563b7420f9'),/Tô Lâm/);
  for(const id of ['f7b2c01241c5','7e39c962036a','2f1ab9ce25f2']){
    assert.match(get(id).question,/mục tiêu/);
    assert.match(get(id).question,/2030/);
  }
  assert.match(answerText('f7b2c01241c5'),/10%/);
  assert.match(answerText('7e39c962036a'),/8.500 USD/);
  assert.match(answerText('2f1ab9ce25f2'),/30% GDP/);
  assert.match(answerText('c570f9e5590f'),/Không bổ sung, sửa đổi Điều lệ Đảng hiện hành/);
  assert.match(answerText('c570f9e5590f'),/Đại hội XV/);
  assert.match(get('caf226f24dbe').question,/18\/1\/2026/);
  assert.match(answerText('caf226f24dbe'),/194.*42/);
});


test('reviewed source import covers all 665 occurrences without losing old IDs or topics',()=>{
  assert.deepEqual([audit.summary.added,audit.summary.merged,audit.summary.total],[556,109,856]);
  assert.equal(audit.imports.length,665);
  assert.equal(new Set(audit.imports.map(x=>x.sourceUid)).size,665);
  assert.equal(audit.preservedIds.length,300);
  assert.deepEqual(before.slice(0,300).map(q=>q.id),audit.preservedIds);
  assert.equal(bank.topics.length,9);
  for(const row of audit.imports){
    const q=get(row.targetId);
    assert.ok(q.sources.some(s=>s.sourceUid===row.sourceUid),row.sourceUid);
    assert.ok(q.explanation.trim(),row.sourceUid);
  }
  for(let n=1;n<=100;n++)assert.equal(imported(`docx100-${n}-${n}`).id,imported(`pdf100-${n}-${n}`).id);
});

test('reviewed answer letters are imported into the actual MC answer fields',()=>{
  const keys={'doc150-6-6':'D','doc150-15-15':'C','doc150-33-33':'B','doc150-35-35':'A','doc150-96-97':'B','doc150-130-131':'B','doc150-133-134':'C','doc150-140-142':'A','doc150-159-161':'D','doc150-170-172':'C','doc150-171-173':'D','doc150-174-176':'D','doc150-176-178':'A','doc150-195-197':'D','pdf100-6-6':'A','doc150-55-55':'D'};
  for(const [uid,letter] of Object.entries(keys))assert.equal(imported(uid).answer,'ABCD'.indexOf(letter),uid);
  assert.match(imported('pdf100-6-6').options[0],/1\/9\/1858/);
  assert.match(imported('doc150-170-172').options[0],/can thiệp Mỹ/);
  const foreign=imported('doc150-55-55');assert.equal(foreign.topic,'1930-1945');assert.deepEqual(foreign.congresses,[]);
});

test('corrected option text, inline option order and malformed sources survive import',()=>{
  const answer=uid=>{const q=imported(uid);return q.kind==='choice'?q.options[q.answer]:q.textAnswer;};
  assert.match(answer('pdf100-52-52'),/Hương Cảng/);
  assert.match(imported('pdf100-28-28').question,/11\/1929/);
  assert.match(answer('pdf200-32-32'),/Tịch thu ruộng đất của đế quốc/);
  assert.match(answer('pdf200-58-58'),/phản động thuộc địa và tay sai/);
  assert.match(answer('pdf200-131-131'),/thân sĩ yêu nước/);
  assert.match(answer('pdf200-200-200'),/Hai miền/);
  assert.match(answer('doc150-77-77'),/Trường Chinh/);
  assert.match(answer('doc150-78-78'),/Cao Bằng/);
  for(const uid of ['doc150-19-19','doc150-22-22','doc150-103-104','doc150-221-223'])assert.equal(imported(uid).kind,'choice',uid);
  assert.match(answer('doc150-19-19'),/Phạm Tuấn Tài; Nguyễn Thái Học/);
  assert.equal(answer('doc150-22-22'),'Tháng 3/1929.');
  assert.match(answer('doc150-221-223'),/16\/5\/1955.*Cát Bà - Cát Hải/);
  for(const q of before.slice(300)){
    assert.doesNotMatch(q.question+JSON.stringify(q.options||[]),/GỢI Ý ÔN TẬP|Downloaded by|studocu\.com|Câu \d+:/i,q.id);
  }
});


test('study summaries cover existing topics and all fourteen congresses with source references',()=>{
  vm.runInNewContext(fs.readFileSync('dist/summaries.js','utf8'),context);
  const notes=JSON.parse(JSON.stringify(context.window.STUDY_SUMMARIES));
  assert.equal(notes.stages.length,11);
  assert.deepEqual(notes.congresses.map(s=>s.id),bank.congresses);
  assert.deepEqual(new Set(notes.stages.map(s=>s.topic)),new Set(bank.topics.filter(t=>t.id!=='dai-hoi').map(t=>t.id)));
  for(const group of Object.values(notes)){
    assert.equal(new Set(group.map(s=>s.id)).size,group.length);
    for(const item of group){
      assert.ok(item.title&&item.period&&item.compare,item.id);
      assert.equal(item.points.length,3,item.id);
      assert.ok(item.details.length>=4,item.id);
      assert.equal(new Set(item.details.map(s=>s.heading)).size,item.details.length,item.id);
      assert.ok(item.details.every(s=>s.heading.trim()&&s.items.length>=2&&s.items.every(p=>p.trim().length>10)),item.id);
      assert.ok(item.keywords.length>0,item.id);
      assert.ok(item.references.length>0,item.id);
      for(const [label,url] of item.references){assert.ok(label);assert.equal(new URL(url).protocol,'https:');}
      assert.ok(bank.questions.some(q=>q.topic===item.topic&&(!item.congress||q.congresses.includes(item.congress))),item.id);
    }
  }
  const get=id=>notes.congresses.find(s=>s.id===id);
  assert.match(get('III').points.join(' '),/miền Bắc:.*quyết định nhất/i);
  assert.match(get('III').points.join(' '),/miền Nam:.*quyết định trực tiếp/i);
  assert.match(get('VI').points.join(' '),/lương thực.*hàng tiêu dùng.*hàng xuất khẩu/);
  assert.match(get('VII').points.join(' '),/6 đặc trưng/);
  assert.match(get('XI').points.join(' '),/8 đặc trưng/);
  assert.equal(get('VII').details.find(s=>s.heading.startsWith('Sáu đặc trưng')).items.length,6);
  assert.equal(get('XI').details.find(s=>s.heading.startsWith('Tám đặc trưng')).items.length,8);
  const xiv=get('XIV');assert.match(xiv.points.join(' '),/Mục tiêu.*10%.*8.500 USD.*30% GDP/);
  assert.match(xiv.compare,/mục tiêu/);
  assert.match(xiv.details.map(s=>s.items.join(' ')).join(' '),/Không bổ sung, sửa đổi Điều lệ.*Đại hội XV/);
});

test('all 174 former cards have four authored choices and preserve the other 682 records',()=>{
 const crypto=require('node:crypto');
 const converted=before.filter(q=>q.convertedFrom==='card');
 assert.equal(converted.length,174);assert.equal(bank.questions.filter(q=>q.kind==='card').length,0);
 assert.equal(before.filter(q=>q.kind==='choice').length,856);
 for(const row of conversion.records){
  const q=get(row.id);assert.equal(q.options[q.answer],row.correctAnswer,row.id);
  assert.deepEqual(q.options,row.options,row.id);assert.equal(q.textAnswer,row.originalAnswer,row.id);
 }
 const old=before.filter(q=>!q.convertedFrom);
 const hash=crypto.createHash('sha256').update(JSON.stringify(old)).digest('hex');
 assert.equal(hash,conversion.unchangedChoicesSha256);
 const counts=[0,1,2,3].map(n=>converted.filter(q=>q.answer===n).length);
 assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
});
