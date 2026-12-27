'use strict';
// Offline outlines derived from Natural Earth 1:50m land polygons.
const mapCanvas = byId('map');
let coastlines;
let position;
let routeActive = false;

function drawRoute() {
  set('mapMode',position ? 'Local endpoints' : 'Example route');
  const width = mapCanvas.clientWidth;
  const height = mapCanvas.clientHeight;
  if (!width || !coastlines) return;
  const ratio = Math.min(2,window.devicePixelRatio || 1);
  mapCanvas.width = width * ratio;
  mapCanvas.height = height * ratio;
  const ctx = mapCanvas.getContext('2d');
  ctx.scale(ratio,ratio);
  const [longitude,latitude] = position || [-87.8,28];
  const scale = Math.min(width/32,height/22);
  const project = (x,y) => [width/2 + (x-longitude)*scale,
    height*0.51 + (latitude-y)*scale / Math.max(0.4,Math.cos(latitude*Math.PI/180))];
  ctx.fillStyle = '#263642';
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
  if (position) {
    pin(...project(...position),'#77e5c1','You + test server');
    return;
  }
  const [x,y] = project(-95.37,29.76);
  const [u,v] = project(-80.19,25.76);
  const gradient = ctx.createLinearGradient(x,y,u,v);
  gradient.addColorStop(0,'#91bdff');
  gradient.addColorStop(1,'#77e5c1');
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 2.7;
  if (!routeActive) ctx.setLineDash([5,7]);
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.quadraticCurveTo((x+u)/2,y-60,u,v);
  ctx.stroke();
  pin(x,y,'#91bdff','Houston');
  pin(u,v,'#77e5c1','Miami');
}

async function renderMap(active) {
  routeActive = active;
  if (!coastlines) coastlines = await (await fetch('/server/land.json')).json();
  drawRoute();
}
new ResizeObserver(drawRoute).observe(mapCanvas);
byId('locate').onclick = () => {
  if (position) {
    position = null;
    set('mapTitle','Route preview · Houston to Miami');
    set('locate','Show my location');
    set('mapNote','Example locations. Both test endpoints run on this Mac. Your browser uses its usual connection.');
    drawRoute();
    return;
  }
  if (!navigator.geolocation) return set('notice','Location unavailable in this browser.');
  navigator.geolocation.getCurrentPosition(result=>{
    position = [result.coords.longitude,result.coords.latitude];
    set('mapTitle','This device and the test server');
    set('mapNote','Both endpoints are local. Your location stays in this tab. Your browser uses its usual connection.');
    set('locate','Show route preview');
    drawRoute();
  },()=>set('notice','Location unavailable. The example route is still visible.'),{timeout:10000});
};
