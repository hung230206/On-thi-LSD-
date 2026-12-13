const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context={window:{}};
vm.runInNewContext(fs.readFileSync('dist/questions.js','utf8'),context);
const bank=JSON.parse(JSON.stringify(context.window.QUESTION_BANK));
const get=id=>{const q=bank.questions.find(q=>q.id===id);assert.ok(q,id);return q;};

test('bank has unique persistent IDs, valid choices and nonempty card answers',()=>{
  assert.equal(bank.questions.length,300);
  assert.equal(new Set(bank.questions.map(q=>q.id)).size,300);
  assert.equal(bank.questions.filter(q=>q.kind==='choice').length,130);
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
  assert.match(card.textAnswer,/hai nhiệm vụ dân tộc và dân chủ/);
  assert.match(card.textAnswer,/lực lượng/);
  assert.doesNotMatch(card.textAnswer,/vai trò lãnh đạo/i);
  assert.notEqual(card.explanation,'Vai trò lãnh đạo Cách mạng');
  const choice=get('6fdff22a19a4');
  assert.equal(choice.options[choice.answer],'Vị trí của hai nhiệm vụ chiến lược');
});

test('answer includes the model, policy purpose and full 2011 distribution forms',()=>{
  assert.equal(get('563a990e33e6').textAnswer,'Kinh tế thị trường định hướng xã hội chủ nghĩa.');
  assert.match(get('53745e30d40d').textAnswer,/kháng chiến đến thắng lợi/);
  assert.match(get('ba12d79bcb20').textAnswer,/an sinh xã hội, phúc lợi xã hội/);
  assert.match(get('3817b332fdc3').textAnswer,/ngày càng phồn vinh, hạnh phúc/);
  assert.match(get('b5991cf370f7').question,/tổ chức công khai/);
  assert.match(get('ccdb39dd739a').question,/đình chỉ chiến sự ở Việt Nam/);
});

test('2017 wording stays historical while 2025 wording uses the newer policy',()=>{
  assert.match(get('a22bd2b864f9').question,/2017/);
  const old=get('c371effda7d2');
  assert.match(old.textAnswer,/một động lực quan trọng/);
  assert.doesNotMatch(old.textAnswer,/quan trọng nhất/);
  for(const id of ['d3d2671ee7aa','4a78f1003e8e']){
    assert.match(get(id).question,/2025/);
    assert.match(get(id).textAnswer,/một động lực quan trọng nhất/i);
  }
});

test('XIV cards distinguish dated events, future targets and the decision on Party rules',()=>{
  assert.match(get('3baa165abbc0').textAnswer,/19-23\/1\/2026/);
  assert.match(get('46c5880d9cd8').textAnswer,/200.*180.*20/);
  assert.match(get('95563b7420f9').question,/23\/1\/2026/);
  assert.match(get('95563b7420f9').textAnswer,/Tô Lâm/);
  for(const id of ['f7b2c01241c5','7e39c962036a','2f1ab9ce25f2']){
    assert.match(get(id).question,/mục tiêu/);
    assert.match(get(id).question,/2030/);
  }
  assert.match(get('f7b2c01241c5').textAnswer,/10%/);
  assert.match(get('7e39c962036a').textAnswer,/8.500 USD/);
  assert.match(get('2f1ab9ce25f2').textAnswer,/30% GDP/);
  assert.match(get('c570f9e5590f').textAnswer,/Không bổ sung, sửa đổi Điều lệ Đảng hiện hành/);
  assert.match(get('c570f9e5590f').textAnswer,/Đại hội XV/);
  assert.match(get('caf226f24dbe').question,/18\/1\/2026/);
  assert.match(get('caf226f24dbe').textAnswer,/194.*42/);
});
