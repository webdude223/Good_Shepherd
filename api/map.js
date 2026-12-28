'use strict';
// Offline outlines derived from Natural Earth 1:50m land polygons.
const mapCanvas = byId('map');
let coastlines;
let position;
let routeActive = false;

function drawRoute() {
  const profile=household?.profile;
  const point=position || (profile?.lat!=null && profile.lon!=null?[profile.lon,profile.lat]:null);
  set('mapMode',routeActive?'Test tunnel connected':'Test VPN off');
  set('mapTitle',position?'This device':profile?.address || 'Local VPN test');
  set('mapNote','Both ends run on this Mac. The pins are separated for clarity. '+(point?'The map is centered on your chosen pin.':'World view with illustrative pins. Set a network pin in Account settings for a local map.'));
  const width = mapCanvas.clientWidth;
  const height = mapCanvas.clientHeight;
  if (!width || !coastlines) return;
  const ratio = Math.min(2,window.devicePixelRatio || 1);
  mapCanvas.width = width * ratio;
  mapCanvas.height = height * ratio;
  const ctx = mapCanvas.getContext('2d');
  ctx.scale(ratio,ratio);
  const [longitude,latitude] = point || [0,12];
  const scale = point ? Math.min(width/65,height/46) : Math.min(width/360,height/170);
  const project = (x,y) => [width/2 + (x-longitude)*scale,
    height*0.51 + (latitude-y)*scale / Math.max(0.4,Math.cos(latitude*Math.PI/180))];
  ctx.fillStyle = '#385365';
  for (const ring of coastlines) {
    ctx.beginPath();
    for (const point of ring) ctx.lineTo(...project(...point));
    ctx.closePath();
    ctx.fill();
  }
  function pin(x,y,color,label) {
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle = color;
    ctx.shadowBlur = 15;
    ctx.shadowColor = color;
    ctx.beginPath();
    ctx.arc(0,0,4,0,2*Math.PI);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(0,-6);
    ctx.bezierCurveTo(-4,-13,-12,-18,-12,-26);
    ctx.arc(0,-26,12,Math.PI,Math.PI*2);
    ctx.bezierCurveTo(12,-18,4,-13,0,-6);
    ctx.fill();
    ctx.fillStyle = '#08151d';
    ctx.beginPath();
    ctx.arc(0,-26,5,0,2*Math.PI);
    ctx.fill();
    ctx.font = '600 14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef7fc';
    ctx.fillText(label,0,23);
    ctx.restore();
  }
  const x=width*.24,y=height*.52,u=width*.76,v=y;
  if (point) {
    ctx.fillStyle='#fff';
    ctx.beginPath();ctx.arc(width/2,height*.51,4,0,2*Math.PI);ctx.fill();
  }
  if (routeActive) {
  const gradient = ctx.createLinearGradient(x,y,u,v);
  gradient.addColorStop(0,'#91bdff');
  gradient.addColorStop(1,'#77e5c1');
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 2.7;

  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.quadraticCurveTo((x+u)/2,y-60,u,v);
  ctx.stroke();
  ctx.save();
  ctx.translate((x+u)/2,(y+v)/2-30);
  ctx.rotate(Math.atan2(v-y,u-x));
  ctx.fillStyle='#77e5c1';
  ctx.beginPath();
  ctx.moveTo(9,0);ctx.lineTo(-6,-6);ctx.lineTo(-6,6);ctx.fill();
  ctx.restore();
  }
  pin(x,y,'#91bdff','This Mac');
  pin(u,v,routeActive?'#77e5c1':'#9eb7ca','Test server');
}

async function renderMap(active) {
  routeActive = active;
  if (!coastlines) coastlines = await (await fetch('/server/land.json')).json();
  drawRoute();
}
// Wait for the profile state declared by the other deferred console scripts.
document.addEventListener('DOMContentLoaded',()=>new ResizeObserver(drawRoute).observe(mapCanvas));
byId('locate').onclick = () => {
  if (position) {
    position = null;
    set('locate','Show my location');
    drawRoute();
    return;
  }
  if (!navigator.geolocation) return set('notice','Location unavailable in this browser.');
  navigator.geolocation.getCurrentPosition(result=>{
    position = [result.coords.longitude,result.coords.latitude];
    set('locate','Use network pin');
    drawRoute();
  },()=>set('notice','Location unavailable. Check location permission.'),{timeout:10000});
};
