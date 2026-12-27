const alerts=require('./api/monitor.js'),assert=require('node:assert/strict');
const client={name:'Laptop',address:'192.0.2.1',blocked:9,last_minute:59,threats:0};
assert.equal(alerts([client]).length,0);
for(const patch of [{blocked:10},{last_minute:60},{threats:1},{name:null}]){
  assert.equal(alerts([{...client,...patch}]).length,1);
}
assert.equal(alerts([{...client,name:null,address:null}]).length,0);
console.log('Alert thresholds passed');
