'use strict';
const systemPalette=matchMedia('(prefers-color-scheme: dark)');
function appearanceChoice(){
  const value=localStorage.getItem('gs-appearance');
  return ['light','dark','system'].includes(value)?value:'light';
}
function applyAppearance(){
  const choice=appearanceChoice(),night=choice==='system'?systemPalette.matches:choice==='dark';
  document.documentElement.dataset.theme=night?'dark':'light';
  document.body?.classList.toggle('night',night);
  for(const radio of document.querySelectorAll('#theme input'))radio.checked=radio.value===choice;
}
applyAppearance();
systemPalette.addEventListener('change',applyAppearance);
window.addEventListener('storage',event=>{if(event.key==='gs-appearance')applyAppearance();});
