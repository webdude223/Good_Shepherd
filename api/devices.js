'use strict';
const presets={Trusted:[true,true], Guest:[true,false], IoT:[true,false], Restricted:[false,false]};
const samples=[['MacBook Air','Trusted'],['iPhone','Trusted'],['Litter-Robot','IoT'],['Visitor tablet','Guest']]
  .map(([name,profile],i)=>({id:'demo-'+i,address:'192.0.2.'+(i+1),name,profile,
    internet:presets[profile][0],lan:presets[profile][1]}));
let simulated=false, records=[], selected=null, sequence=samples.length;
const form=$('deviceForm'), fields=form.elements;
function pressed(id,value){$(id).setAttribute('aria-pressed',String(value));}
function drawDevices(){
  const data=simulated?samples:records;
  $('scope').textContent=simulated?'Simulated devices · Changes disappear on page reload.':'Manually saved devices · Connection status is unknown.';
  $('totals').replaceChildren();
  for(const [label,total] of [['Devices',data.length],['Trusted',data.filter(x=>x.profile==='Trusted').length],
    ['Guest',data.filter(x=>x.profile==='Guest').length],['IoT',data.filter(x=>x.profile==='IoT').length],
    ['Restricted',data.filter(x=>x.profile==='Restricted').length]]){
    const box=el('div',''); box.append(el('small',label),el('strong',total)); $('totals').append(box);
  }
  const query=$('search').value.trim().toLowerCase();
  const directory=$('directory'); directory.replaceChildren();
  for(const device of data){
    if(![device.name,device.address,device.profile].some(x=>x.toLowerCase().includes(query)))continue;
    const row=el('div',''),name=el('div',device.name),edit=el('button','Edit');
    row.className='item'; name.append(el('small',device.address));
    edit.setAttribute('aria-label','Edit '+device.name); edit.onclick=()=>openDevice(device);
    row.append(name,el('b',device.profile),el('small',permissions(device.internet,device.lan)),edit);
    directory.append(row);
  }
  if(!directory.children.length) directory.append(el('p',query?'No matching devices.':simulated?'No simulated devices left. Reload to reset.':'Add a device by IP address or open Simulation to try the controls.'));
}
function permissions(internet,lan){
  return internet?(lan?'Internet + local network':'Internet only'):(lan?'Local network only':'No network access');
}
async function loadDevices(){
  if(busy)return;
  busy=true; $('inventory').inert=true; $('refresh').disabled=true;
  $('notice').textContent='Loading devices…';
  try{
    if(!simulated) records=await api('devices');
    $('login').hidden=true;
    $('notice').textContent=simulated?'Simulation · No changes saved to the server':'Local database · Permissions preview';
    drawDevices();
  }catch(error){
    records=[];drawDevices();$('notice').textContent=error.message;
  }finally{busy=false;$('inventory').inert=false;$('refresh').disabled=false;}
}
function navigate(devices, demo=false){
  if(busy)return;
  leaveVPN();leaveMonitor(); $('boundaries').hidden=true; pressed('bTab',false);
  hideLog(); simulated=demo;
  $('inventory').hidden=!devices; $('panel').hidden=true;
  $('heading').textContent=devices?'Devices':'DNS overview';
  pressed('devicesTab',devices);pressed('dnsTab',!devices);pressed('saved',!demo);pressed('demo',demo);
  $('search').value='';
  refresh();
}
$('devicesTab').onclick=()=>navigate(true);
$('dnsTab').onclick=()=>navigate(false);
$('demo').onclick=()=>navigate(true,true);
$('saved').onclick=()=>navigate(true);
$('search').oninput=drawDevices;
function impact(){
  $('impact').textContent='Preview · '+permissions(fields.internet.checked,fields.lan.checked);
}
function preset(){
  [fields.internet.checked,fields.lan.checked]=presets[fields.profile.value];
  impact();
}
fields.profile.onchange=preset;
fields.internet.onchange=fields.lan.onchange=impact;
function openDevice(device){
  selected=device; form.reset(); $('issue').textContent='';
  $('editTitle').textContent=(device?'Edit':'Add')+(simulated?' simulated':'')+' device';
  $('submitDevice').textContent=simulated?'Apply preview':'Save device';
  $('removeDevice').hidden=!device;
  fields.profile.value=device?.profile||'Restricted';
  if(device){
    fields.deviceName.value=device.name;fields.ip.value=device.address;
    fields.internet.checked=device.internet; fields.lan.checked=device.lan;
  }else preset();
  impact(); $('editor').showModal(); fields.deviceName.focus();
}
$('addDevice').onclick=()=>openDevice(null);
$('cancelEdit').onclick=()=>$('editor').close();
$('editor').oncancel=e=>{if(busy)e.preventDefault();};
function validAddress(value){
  if(value.includes(':')){
    try{return new URL('http://['+value+']/').hostname==='['+value.toLowerCase()+']'||/^[a-f0-9:.]+$/i.test(value);}
    catch{return false;}
  }
  const parts=value.split('.');
  return parts.length===4&&parts.every(v=>/^(0|[1-9]\d{0,2})$/.test(v)&&Number(v)<=255);
}
async function saveDevice(remove){
  if(busy)return;
  const body={name:fields.deviceName.value.trim(),address:fields.ip.value.trim(),profile:fields.profile.value,
    internet:fields.internet.checked,lan:fields.lan.checked};
  if(remove){
    if(!selected||!confirm('Remove '+selected.name+' from this directory? This does not disconnect it.'))return;
  }else if(!body.name||!validAddress(body.address)){
    $('issue').textContent='Enter a device name and a valid IP address.';return;
  }
  busy=true;form.inert=true;
  try{
    if(simulated){
      if(!remove&&samples.some(x=>x!==selected&&x.address===body.address))throw Error('That address is already in the simulation.');
      if(remove)samples.splice(samples.indexOf(selected),1);
      else if(selected)Object.assign(selected,body);
      else samples.push({...body,id:'demo-'+sequence++});
    }else{
      const key=selected?{id:selected.id,revision:selected.revision}:{};
      const result=await api(remove?'devices/remove':'devices',remove?key:{...body,...key});
      records=records.filter(x=>x.id!==result.id);
      if(!remove)records.push(result);
      records.sort((a,b)=>a.name.localeCompare(b.name));
    }
    $('editor').close();$('search').value='';drawDevices();
    $('notice').textContent=simulated?'Simulation updated · No changes saved to the server':remove?'Device removed from inventory.':'Device saved · Permissions preview only';
  }catch(error){
    $('issue').textContent=error.message;
    if(!$('login').hidden){$('editor').close();records=[];drawDevices();$('notice').textContent=error.message;}
  }finally{form.inert=false;busy=false;}
}
form.onsubmit=e=>{e.preventDefault();saveDevice(false);};
$('removeDevice').onclick=()=>saveDevice(true);
