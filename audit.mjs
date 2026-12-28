import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Each grammar is deliberately small. Only review a complete standalone label.
// Canonical values are exact rational numbers in the indicated semantic unit.
export const rules = [
  ['discount', 'payable share', /^([\d.]+)% off$/i, /^([\d.]+)折$/,
    'English off subtracts from the original price. Chinese 折 gives tenths still payable. At a price of 100, 20% off leaves 80, so write 8折. 2折 would leave only 20. Ask for the final price if coupons stack.'],
  ['balance', 'coins', /^([\d,.]+)([KM]?) coins$/i, /^([\d,.]+)([万亿]?)金币$/,
    'Expand compact coin counts before comparing. K means 1,000 and M means 1,000,000 here. 万 means 10,000 and 亿 means 100,000,000. Match 1.2M coins to 120万金币. Escalate any display that deliberately rounds a live balance.'],
  ['boost', 'change in probability', /^\+([\d.]+)( pp|%)$/i, /^提升([\d.]+)(个百分点|%)$/,
    'A percentage point adds to a rate. A relative percent scales the base rate. Starting at 10%, +2 pp gives 12% and +2% gives 10.2%. Write 提升2个百分点 for the first. Check the design table if the English source is ambiguous.'],
  ['gate', 'first eligible integer level', /^Level ([\d,]+)(\+| and above)$/, /^(达到|超过)([\d,]+)级$/,
    'Level 12+ includes level 12. 达到12级 includes 12, while 超过12级 starts at 13. On a discrete ladder, 超过11级 is equivalent. Exercise levels 11, 12 and 13. Do not apply this integer rule to continuous scores.'],
  ['timer', 'elapsed seconds', /^([\d.]+) (ms|s|min|h)$/, /^([\d.]+)(毫秒|秒|分钟|小时)$/,
    'Convert elapsed times to seconds. A 1,500 ms cooldown is 1.5秒. Check the actual elapsed interval separately from rounding in a countdown display. This rule excludes wall clocks, calendar days and reset times.'],
  ['bundle', 'paid and bonus quantities', /^Buy (\d+) get (\d+) free$/i, /^买(\d+)送(\d+)$/,
    'Keep paid and bonus quantities separate. Buy 2 get 1 free maps to 买2送1. 买1送2 gives the same total but a different price. Verify the two counters and the charge in a test cart.']
];

function fraction(s, factor = 1, divisor = 1) {
  if (!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/.test(s)) throw Error('number');
  const [whole, part = ''] = s.replaceAll(',', '').split('.');
  const n = BigInt(whole + part) * BigInt(factor);
  const d = 10n ** BigInt(part.length) * BigInt(divisor);
  return [n,d];
}
function value([n,d]) {
  let a=n, b=d;
  while (b) [a,b]=[b,a%b];
  return d===a ? String(n/a) : (n/a)+'/'+(d/a);
}
function interpret(id, [,a,b], zh) {
  switch(id) {
    case 'discount': {
      const [n,d] = fraction(a,1,zh ? 10 : 100);
      if (n>d) throw Error('range');
      return value([zh ? n : d-n,d]);
    }
    case 'balance': {
      const [n,d] = fraction(a,{'':1,K:1000,M:1000000,万:10000,亿:100000000}[b.toUpperCase()]);
      if (n%d) throw Error('partial coin');
      return value([n,d]);
    }
    case 'boost': return (b==='%' ? 'relative ' : 'additive ')+value(fraction(a,1,100));
    case 'gate': return String(fraction(zh ? b : a)[0]+(a==='超过' ? 1n : 0n));
    case 'timer': return value(fraction(a,({min:60,分钟:60,h:3600,小时:3600})[b]??1,['ms','毫秒'].includes(b)?1000:1));
    case 'bundle': {
      const paid=fraction(a)[0], free=fraction(b)[0];
      if (!paid || !free) throw Error('quantity');
      return paid+' paid + '+free+' free';
    }
  }
}

export function audit(row) {
  const review = {status:'REVIEW'};
  const labels=[row?.en,row?.zh];
  if (labels.some(s=>typeof s!=='string' || s.length>160)) return review;
  const [en,zh]=labels.map(s=>s.trim().replace(/[０-９％＋．，]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)));
  for (const [id, unit, source, target] of rules) {
    const left=source.exec(en);
    if (!left) continue;
    const query='labelqa '+id;
    const right=target.exec(zh);
    if (!right) return {...review,query};
    try {
      const expected=interpret(id,left,false), observed=interpret(id,right,true);
      return {status:expected===observed?'MATCH':'MISMATCH',unit,expected,observed,query};
    } catch { return {...review,query}; }
  }
  return review;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const data=JSON.parse(readFileSync(process.argv[2]??0,'utf8'));
  if (!Array.isArray(data)) throw Error('Supply a JSON array of {en,zh} labels');
  const report=data.map((row,i)=>({row:i+1,...audit(row)}));
  console.log(JSON.stringify(report,null,2));
  if (report.some(r=>r.status!=='MATCH')) process.exitCode=1;
}
