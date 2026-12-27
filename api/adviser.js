'use strict';
(()=>{
  const dialog=$('adviser'), log=$('conversation'), field=$('question');
  let pending=false, generation=0;
  function clear(){
    generation++;log.replaceChildren();field.value='';
  }
  $('askTab').onclick=()=>{dialog.showModal();field.focus();};
  $('closeAdviser').onclick=()=>dialog.close();
  dialog.onclose=clear;
  $('clearAnswers').onclick=clear;
  async function askQuestion(text){
    if(!text||pending)return;
    const token=generation;
    pending=true;field.value='';$('sendQuestion').disabled=true;$('questions').inert=true;
    const entry=el('article',''), answer=el('p','Checking the server…'), trace=el('small','');
    entry.append(el('b',text),answer,trace);log.append(entry);log.scrollTop=log.scrollHeight;
    try{
      const data=await api('ask',{question:text});
      if(token!==generation)return;
      answer.textContent=data.explanation||data.answer;
      if(data.explanation&&data.decision==='Read only'){
        const readings=el('details','');
        readings.append(el('summary','Server readings'),el('p',data.answer));
        entry.insertBefore(readings,trace);
      }
      if(data.token){
        const controls=el('div',''), approve=el('button','Approve & save'), cancel=el('button','Cancel');
        controls.className='line';
        controls.append(approve,cancel,el('small','Expires in 5 minutes'));
        entry.append(controls);
        async function review(decision){
          approve.disabled=cancel.disabled=true;
          try{
            const receipt=await api('review',{token:data.token,decision});
            trace.textContent=receipt.answer;
          }catch(error){
            trace.textContent=error.message+' Check the dashboard before retrying.';
          }finally{controls.remove();}
        }
        approve.onclick=()=>review('approve');
        cancel.onclick=()=>review('cancel');
      }
      if(data.decision==='Denied')entry.className='denied';
      trace.textContent=[data.provider,'Gateway · '+data.decision,
        data.sources.map(s=>({server:'Server',incidents:'Service history',dns:'AdGuard',vpn:'VPN lab',devices:'Inventory',traffic:'Monitor',boundaries:'Boundaries'})[s]).join(', '),
        new Date().toLocaleTimeString()].filter(Boolean).join('  /  ');
    }catch(error){
      if(token!==generation)return;
      answer.textContent=error.message;
      if(!$('login').hidden)dialog.close();
    }finally{
      pending=false;$('sendQuestion').disabled=false;$('questions').inert=false;
      if(dialog.open){log.scrollTop=log.scrollHeight;field.focus();}
    }
  }
  $('askForm').onsubmit=e=>{e.preventDefault();askQuestion(field.value.trim());};
  for(const btn of $('questions').querySelectorAll('button'))btn.onclick=()=>{
    if(!btn.dataset.template)return askQuestion(btn.textContent);
    field.value=btn.dataset.template;
    field.focus();
    const i=field.value.indexOf('DEVICE');
    field.setSelectionRange(i,i+6);
  };
})();
