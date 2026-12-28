import {mkdirSync,readFileSync,writeFileSync,mkdtempSync,copyFileSync,readdirSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {rules,audit} from './audit.mjs';
import examples from './examples.json' with {type:'json'};
const json=file=>JSON.parse(readFileSync(file,'utf8'));
const write=(file,obj)=>writeFileSync(file,JSON.stringify(obj,null,2)+'\n');
const run=mkdtempSync(resolve('.build-'));
const home=part=>join(run,part);
const env={HOME:run,USERPROFILE:run,GROK_HOME:home('empty'),SystemRoot:process.env.SystemRoot,PATH:process.env.PATH};
const bin={box:'box/bin/knolo-box.mjs',mcp:'mcp/bin/knolo-mcp.mjs',cli:'cli/bin/knolo.mjs'};
const cmd=(key,...args)=>[resolve('node_modules/@knolo',bin[key]),...args];
const call=(key,...args)=>execFileSync(process.execPath,cmd(key,...args),{env,cwd:run,encoding:'utf8',timeout:30000});
const dest=resolve('evidence');
const building=process.argv.includes('--build');
const folder=building?home('evidence'):dest;
const at=f=>join(folder,f);
if(building){
  mkdirSync(folder);
  for(const dir of ['managed','empty','skills']) mkdirSync(home(dir));
  for(const [i,[id,unit,,,note]] of rules.entries()){
    const dir=home('skills/'+id);
    mkdirSync(dir);
    const {en,zh,fix}=examples[i];
    const r=audit({en,zh});
    assert.equal(r.status,'MISMATCH');
    assert.equal(audit({en,zh:fix}).status,'MATCH');
    writeFileSync(join(dir,'SKILL.md'),[
      '# labelqa '+id+' | '+unit,note,
      'Reproduce with '+en+' → '+zh+'. Expected '+r.expected+', observed '+r.observed+'.',
      'Suggested repair under these assumptions — '+fix+'. Recheck with the source owner before release.'
    ].join('\n\n')+'\n');
  }
  const conf=home('box.json');
  call('box','init','--config',conf,'--skills',home('skills'),'--managed-skills',home('managed'),'--agent','publisher');
  call('box','build','--config',conf);
  call('box','export','--config',conf,'--out',home('export'),'--license','Apache-2.0');
  copyFileSync(home('export/skills.v5'),at('skills.v5'));
  copyFileSync(home('.knolo/box/policy.json'),at('policy.json'));
  const m=json(home('.knolo/box/knolo-mcp-shared.json')).mounts.find(m=>m.id==='skills');
  write(at('pin.json'),{sha256:m.sha256,stateRoot:m.stateRoot});
}
const pin=json(at('pin.json'));
const config=home('mount.json');
const pack=at('skills.v5');
write(config,{agentId:'review',auditDir:home('audit'),mounts:[{
  id:'skills',path:pack,...pin,policyPath:at('policy.json'),agents:['review'],principal:'box:reader'
}]});
call('cli','verify',pack);
const proc=spawn(process.execPath,cmd('mcp','--config',config),{env,cwd:run,stdio:['pipe','pipe','inherit'],timeout:90000});
const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
let seq=0;
async function request(method,params,notify=false){
  const id=notify?undefined:++seq;
  proc.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  if(notify) return;
  while(true){
    const msg=await lines.next();
    assert(!msg.done,'MCP closed');
    const reply=JSON.parse(msg.value);
    if(reply.id!==id) continue;
    assert(!reply.error && !reply.result.isError,JSON.stringify(reply));
    return reply.result;
  }
}
try{
  await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'labelqa',version:'1.0.0'}});
  await request('notifications/initialized',{},true);
  for(const {en,zh,fix} of examples){
    const {query}=audit({en,zh});
    const id=query.split(' ')[1];
    const {hits,receipts}=(await request('tools/call',{name:'knolo_search',arguments:{query,imageIds:['skills']}})).structuredContent;
    assert(hits[0]?.excerpt.includes(query),JSON.stringify(hits[0]));
    assert(hits[0].excerpt.includes(fix),hits[0].excerpt);
    const receipt=at(id+'.json');
    if(building) call('cli','receipt','export',receipts[0].receiptId,'--config',config,'--out',receipt);
    assert.equal(json(receipt).receipt.query,query,'Wrong receipt for this label family');
    const verify=JSON.parse(call('cli','receipt','verify',receipt,'--pack',pack));
    const cite=JSON.parse(call('cli','receipt','cite',receipt,'--pack',pack));
    assert.equal(verify.ok,true);
    assert.equal(verify.integrity,'record-and-replay');
    assert.equal(verify.decision,'allow');
    assert.equal(verify.stateRoot,pin.stateRoot);
    assert.equal(cite.pack.byteSha256,pin.sha256);
    assert.equal(cite.version,'knolo-verified-answer-v1');
    const evidence=at(id+'.proof.json');
    if(building) write(evidence,{verify,cite});
    assert.deepEqual({verify,cite},json(evidence));
    console.log(query,'→',fix,verify.integrity,cite.version);
  }
} finally {proc.stdin.end();proc.kill();}
if(building){
  mkdirSync(dest);
  for(const file of readdirSync(folder)) copyFileSync(at(file),join(dest,file));
}
console.log(pin);
