const check=require('./api/boundaries.js'),assert=require('node:assert/strict');
const rule={mode:'scheduled',days:[6],start:1320,end:420,minutes:0};
for(const [day,time,expect] of [[6,1319,false],[6,1320,true],[0,419,true],[0,420,false],[6,200,false],[0,1320,false]]){
  assert.equal(check(rule,day,time,0)[0],expect);
}
for(const [mode,day,time,used,expect] of [['budget',6,800,29,false],['budget',6,800,30,true],
  ['budget',0,800,30,false],['always',6,0,0,true],['always',0,0,0,false],
  ['scheduled',6,800,30,true],['scheduled',6,500,0,true],['scheduled',6,600,0,false]]){
  assert.equal(check({...rule,mode,start:500,end:600,minutes:30},day,time,used)[0],expect);
}
console.log('14 boundary cases passed');
