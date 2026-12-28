import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,rules} from './audit.mjs';
import examples from './examples.json' with {type:'json'};
import {spawnSync} from 'node:child_process';

for(const [i,{en,zh,fix}] of examples.entries()) {
  const id=rules[i][0];
  test(id+' rejects the mistranslation and accepts the correction',()=>{
    const r=audit({en,zh});
    assert.equal(r.status,'MISMATCH');
    assert.equal(r.query,'labelqa '+id);
    assert.equal(audit({en,zh:fix}).status,'MATCH');
  });
}
for(const [en,zh,status] of [
  ['15% off','８．５折','MATCH'],['100% off','0折','MATCH'],['0% off','10折','MATCH'],
  ['101% off','0折','REVIEW'],['10% off','11折','REVIEW'],['10% off','9折起','REVIEW'],
  ['0.3K coins','300金币','MATCH'],['100M coins','1亿金币','MATCH'],
  ['0.0001K coins','0金币','REVIEW'],['1,2 coins','12金币','REVIEW'],
  ['9,007,199,254,740,993 coins','9007199254740992金币','MISMATCH'],
  ['+2%','提升２％','MATCH'],['+0.01%','提升0.01个百分点','MISMATCH'],
  ['Level 12 and above','超过11级','MATCH'],['Level 0+','超过0级','MISMATCH'],
  ['0.1 min','６秒','MATCH'],['3 h','180分钟','MATCH'],['1..5 s','1.5秒','REVIEW'],
  ['Buy 0 get 1 free','买0送1','REVIEW'],['Buy 3 get 1 free','买3送1，限今天','REVIEW'],
  ['Free','免费','REVIEW'],['X'.repeat(161),'X','REVIEW'],[null,'1折','REVIEW']
]) test(String(en).slice(0,22)+' / '+zh,()=>assert.equal(audit({en,zh}).status,status));
test('command-line gate',()=>{
  for(const [data,code] of [[examples,1],[examples.map(({en,fix})=>({en,zh:fix})),0],[[null],1]]) {
    const r=spawnSync(process.execPath,['audit.mjs'],{input:JSON.stringify(data),encoding:'utf8'});
    assert.equal(r.status,code,r.stderr);
    assert.equal(JSON.parse(r.stdout).length,data.length);
  }
});
