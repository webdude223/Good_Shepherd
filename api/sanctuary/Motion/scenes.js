/* Sanctuary  •  Pure SVG foregrounds for the Good Shepherd field guide. */
(function(root){
'use strict';
const letters = (function(){
const module = {};
'use strict';

module.exports = function letters(key,t) {
  const ink='#153E32', pine='#246248', bay='#567D52', olive='#8FAD6F',
        paper='#FFF9E7', ivory='#FFFEF7', clay='#B64C28', orange='#EE914E', ochre='#F9C378';
  const n=x=>Math.round(x*100)/100, clamp=x=>Math.max(0,Math.min(x,1));
  const ease=(a,b)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u);};
  const w=turns=>Math.sin(turns*2*Math.PI);
  const show=(a,b,c,d)=>ease(a,b)-ease(c,d);
  const p=(d,color)=>'<path fill="'+color+'" d="'+d+'"/>';
  const line=(d,c=ink,size=2,more='')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+size+'" stroke-linecap="round" stroke-linejoin="round" fill="none" '+more+'/>';
  const rect=(x,y,a,b,fill,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+n(a)+'" height="'+n(b)+'" rx="'+r+'" fill="'+fill+'"/>';
  const oval=(x,y,a,c,b=a)=>'<ellipse cx="'+n(x)+'" cy="'+n(y)+'" rx="'+n(a)+'" ry="'+n(b)+'" fill="'+c+'"/>';
  const text=(x,y,s,k=19,c=ink,weight=700)=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" font-size="'+k+'" text-anchor="middle" font-family="DM Sans, sans-serif" letter-spacing="-.35" font-weight="'+weight+'">'+s+'</text>';
  const group=(s,tr,opacity=1)=>'<g transform="'+tr+'" opacity="'+n(opacity)+'">'+s+'</g>';
  const at=(x,y,s,k=1,o=1,angle=0)=>group(s,'translate('+n(x)+' '+n(y)+') rotate('+n(angle)+') scale('+n(k)+')',o);
  const cy=(x,y,h,col=pine)=>at(x,y,p('M0 -105C3 -99 12 -55 10 -28Q10 -7 0 -2Q-14 -8 -9 -45Q-6 -86 0 -105Z',col)+p('M0 -89Q-10 -12 1 -5L1 3H-2V-6Q-12 -20 0 -89Z',ink),h/105);
  const sprig=(x,y,k,mirror,shade,phase=0)=>group(
    line('M0 0Q3 -42 27 -80',shade,2.5)+
    p('M2 -18Q-17 -24 -14 -49Q3 -40 2 -18ZM8 -30Q21 -50 40 -46Q30 -27 8 -30ZM12 -49Q-3 -54 4 -73Q16 -67 12 -49ZM17 -59Q29 -73 42 -65Q34 -55 17 -59ZM24 -74Q18 -84 34 -99Q39 -84 24 -74Z',shade),
    'translate('+x+' '+y+') scale('+k*mirror+' '+k+') rotate('+n(2.3*w(t+phase))+')');
  const poppy=(x,y,k)=>at(x,y,line('M-3 34Q0 20 0 0',pine,1.9)+
      p('M0 1Q-11 2 -12 -12Q-7 -13 -6 -10Q-5 -16 3 -15L5 -11Q10 -15 13 -11Q11 1 0 1Z',orange)+
      p('M0 2Q-6 -1 -4 -10Q0 -5 4 -10Q6 0 0 2Z',clay),k,1,5*w(t+.4));
  function grass(){
    return p('M0 213Q41 228 126 260H0ZM579 260Q647 231 720 211V260Z',pine)
      +sprig(17,260,1.04,1,ink)+sprig(77,260,.66,-1,pine,.15)+poppy(45,237,.64)
      +sprig(702,260,.92,-1,ink,.22)+sprig(647,260,.67,1,pine)+poppy(680,231,.82)+poppy(625,240,.55);
  }
  const glint=(x,y,k,c)=>at(x,y,p('M0 -11Q1 -1 9 0Q1 1 0 11Q-1 1 -9 0Q-1 -1 0 -11Z',c),k);
  function hills(sunX,sunY,sunRadius){
    return rect(0,0,720,260,'#FCECC7')+oval(sunX,sunY+2*w(t),sunRadius,'#F4A05D')
      +p('M0 114C65 103 117 153 206 135S325 80 426 94S574 172 720 90V260H0Z','#D8E0B3')
      +p('M0 138Q85 94 197 147T407 143Q571 87 720 115V260H0Z','#A9BF8A')
      +p('M0 149C185 109 197 239 422 174Q595 125 720 143V260H0Z','#7B9B67')
      +p('M0 166Q150 138 300 211C415 250 565 129 720 182V260H0Z','#ADC175')
      +p('M0 221Q143 168 316 232Q465 257 720 183V260H0Z','#648854');
  }
  function cottage(x,y,k){
    return at(x,y,
      p('M-47 0V-36L-22 -59L25 -54L45 -31V0Z','#CE8643')
      +p('M-47 0V-35L-22 -59L3 -35V0Z',paper)
      +p('M-55 -31L-22 -65L31 -61L55 -31H1L-22 -55L-46 -31Z',ink)
      +p('M-22 -65L31 -61L55 -31H6Z',clay)
      +p('M-32 0V-18A9 9 0 0 1 -14 -18V0Z',ink)
      +rect(10,-23,8,14,ink)+rect(27,-23,8,14,ink)+oval(-22,-37,4,ink),k);
  }
  const envelope=(color,accent=ink)=>rect(-24,-16,48,33,ivory,4)
    +p('M-23 -13L0 5L23 -13L23 -15H-23Z',color)
    +line('M-23 -13L0 4L23 -13M-23 14L-7 -1M23 14L7 -1',accent,1.65)
    +line('M-20 -16H20Q24 -16 24 -12V13Q24 17 20 17H-20Q-24 17 -24 13V-12Q-24 -16 -20 -16Z',accent,2.3)
    +oval(0,3,4.2,accent);
  function sign(x,y,width,label,fg,bg,positive){
    return at(x,y,rect(-width/2,-21,width,42,bg,21)+oval(-width/2+23,0,12,fg)
        +(positive?line('M-6 0L-2 4L6 -5',ivory,2.7):line('M-5 -5L5 5M5 -5L-5 5',ivory,2.7)).replace(/^<path /,'<path transform="translate('+(-width/2+23)+' 0)" ')
        +text(15,6.5,label,19,fg));
  }
  if(key==='dns'){
    // The search moves from the name to the address, then one page turns.
    let s=hills(94,54,38)+cy(21,204,139,pine)+cy(48,208,177)+cy(74,206,107,bay)
      +cy(654,202,132)+cy(683,209,177,ink)+cy(705,208,92,pine)
      +oval(360,229,284, '#436C43',14);
    s+=p('M83 44Q87 38 95 40Q230 15 360 57Q492 15 625 40Q634 39 637 45V220Q637 225 630 224Q498 196 376 232Q360 239 344 232Q223 196 90 224Q83 226 83 220Z',ink)
      +p('M94 39Q220 9 360 53Q500 9 626 39V216Q503 188 360 227Q217 188 94 216Z','#CBAD65')
      +p('M97 36Q220 6 360 50Q500 6 623 36V211Q503 184 360 223Q217 184 97 211Z','#F0DCAB')
      +p('M102 31Q221 4 360 47Q499 4 618 31V205Q503 180 360 218Q217 180 102 205Z',ivory)
      +p('M360 47L380 41Q363 128 380 213L360 218Z','#EFE6CA')
      +p('M360 47L352 45L352 216L360 218Z','#FAF4E4')
      +p('M558 23L582 26V68L570 57L558 68Z',clay);
    const globe=oval(0,0,22,'#E0EBD5')+line('M-14 0A14 14 0 1 0 14 0A14 14 0 1 0 -14 0M-14 0H14M0 -14C-8 -8 -8 8 0 14C8 8 8 -8 0 -14Z',pine,2.2);
    const pin=oval(0,0,22,'#FBE3BF')+p('M0 16Q-12 3 -12 -3A12 12 0 0 1 12 -3Q12 3 0 16Z',clay)+oval(0,-3,4.5,ivory);
    const left=show(.02,.23,.79,.87),right=show(.36,.58,.81,.89),q=ease(.22,.46);
    s+=at(221,74,globe)+at(499,74,pin)
      +text(221,122,'Website name',20,pine,500)+text(499,122,'IP address',20,pine,500)
      +rect(130,157,182*left,13,'#FFDB91',4)
      +rect(420,157,158*right,13,'#FFDB91',4)
      +text(221,164,'example.org',28)+text(499,164,'192.0.2.10',28)
      +line('M322 154H392M383 145L392 154L383 163',bay,3.25)
      +at(324+68*q,154,oval(0,0,13,pine)+line('M-4 -5L2 0L-4 5',ivory,2.6),1,show(.17,.23,.46,.53))
      +glint(532,61,right*(.74+.23*w(3*t)),clay)+glint(540,77,right*(.4+.14*w(3*t)),orange);
    const turn=ease(.81,.995),a=Math.PI*turn;
    if(turn>0&&turn<1){
      const k=Math.cos(a),bend=15*Math.sin(a),back=k<0;
      const page=p('M0 47Q139 '+n(4-bend)+' 258 '+n(31-bend)+'V'+n(205-bend)+'Q143 '+n(180-bend)+' 0 218Z',back?'#F5EAD0':'#FFF9E8')
        +line('M0 47Q139 '+n(4-bend)+' 258 '+n(31-bend)+'V'+n(205-bend)+'Q143 '+n(180-bend)+' 0 218','#E5D5B1',2);
      s+=group(page,'translate(360 0) scale('+n(k)+' 1)',show(.81,.845,.956,.995));
    }
    return s+grass();
  }
  if(key==='blocked'){
    let s=hills(307,54,36)+cy(665,133,121)+cy(683,134,79,bay)+cy(580,111,72,ink)
      +cy(14,157,88,bay)+cy(38,162,121)+cy(701,212,99);
    // A page requests two domains. The green letter continues and the amber one stops.
    s+=p('M0 146Q70 140 219 149C333 156 324 70 431 77Q558 82 631 129Q557 105 437 106C326 112 377 181 231 183H0Z','#FFF2CF')
      +p('M225 149C309 152 319 198 406 194Q563 188 720 213V260H651Q580 227 414 231C299 235 296 176 213 182Z','#F7E6B9')
      +line('M211 165C307 167 333 92 432 92Q540 93 606 116','#93A971',2.7,'stroke-dasharray="4 9"')
      +line('M211 165C304 161 316 214 412 213H463','#C99056',2.7,'stroke-dasharray="4 9"')+cottage(632,130,.72);
    // Miniature page, masthead and picture.
    s+=oval(134,215,83,bay,7)+rect(60,58,152,154,ink,11)+rect(64,62,144,146,ivory,8)
      +rect(64,62,144,26,pine,6)+rect(64,76,144,12,pine)
      +oval(79,75,3.6,ochre)+oval(92,75,3.6,'#B6CB98')+oval(105,75,3.6,paper)
      +text(136,116,'One page',20)
      +rect(80,128,112,43,'#F9E4BD',4)+oval(162,143,9,orange)
      +p('M80 146Q111 137 142 160Q174 143 192 149V171H80Z',olive)
      +p('M80 171Q138 166 171 154L192 155V171Z',pine)
      +line('M81 182H188M81 193H158','#9CAD84',4.5);
    // Painted roadside barrier, hinged at the far post.
    const down=show(.09,.35,.815,.99);
    s+=at(477,233,rect(-7,-80,14,81,ink,3)+rect(-5,-78,10,77,ivory,2)
      +p('M-5 -73L5 -67V-54L-5 -60ZM-5 -48L5 -42V-29L-5 -35ZM-5 -23L5 -17V-4L-5 -10Z',clay),1,1,-79*(1-down))
      +rect(464,224,26,24,pine,4)+oval(477,234,5,ochre);
    const u=ease(.01,.76), v1=clamp(u/.56),v2=clamp((u-.56)/.44);
    const cubic=(a,b,c,d,z)=>a*(1-z)**3+3*b*z*(1-z)**2+3*c*z*z*(1-z)+d*z**3;
    const x=u<.56?cubic(211,307,333,432,v1):432+216*v2-42*v2*v2;
    const y=u<.56?cubic(165,167,92,92,v1):92+2*v2+22*v2*v2;
    s+=at(x,y,envelope('#89B66C'),.83,show(.01,.09,.71,.78),-9*w(u))
      +sign(476,43,206,'Article allowed',pine,ivory,true);
    const v=ease(.21,.492),v3=clamp(v/.87),ax=cubic(211,304,316,412,v3)+31*clamp((v-.87)/.13),ay=cubic(165,161,214,213,v3);
    s+=at(ax,ay,envelope('#F6B26D',clay),.83,show(.2,.26,.73,.8),8*w(v*.5))
      +sign(581,159,159,'Ad blocked',clay,ivory,false);
    const ping=show(.47,.54,.64,.73);
    s+=at(448,183,line('M3 -2L9 -10M-6 -6L-8 -15M-13 0L-22 -4',clay,3),ping);
    return s+grass();
  }
  if(key==='ip'){
    let s=hills(376,66,43)+cy(17,197,122,bay)+cy(45,201,147)
      +cy(624,146,111)+cy(699,154,137)+cy(713,161,77,bay)+cottage(657,143,.67);
    s+=p('M0 187Q169 154 319 211Q445 245 720 167V260H0Z','#8CA45A')
      +oval(152,213,100,bay,8)+oval(534,234,67,bay,5);
    // A tin mailbox with an enamel address plate.
    const flag=ease(.665,.77)-ease(.91,.998);
    s+=rect(532,147,22,89,'#814C2B',2)+rect(532,159,8,77,'#B8783A',1)
      +rect(453,160,190,11,'#814C2B',3)
      +p('M455 160V106A34 34 0 0 1 489 72H602A35 35 0 0 1 637 107V160Z',pine)
      +p('M455 160V105A29 29 0 0 1 513 105V160Z',ink)
      +p('M461 153V105A23 23 0 0 1 507 105V153Z','#0F3027')
      +rect(518,106,111,35,paper,5)+text(573.5,130,'192.0.2.10',19)
      +at(569,95,rect(-3,-40,6,41,clay,1)+p('M0 -40H26L21 -32L26 -24H0Z',clay),1,1,-90*(1-flag))
      +oval(569,95,6,ochre)+oval(569,95,2,ink)
      +text(526,37,'Example address',20);
    // A landscape on the laptop screen echoes the view outside.
    s+=rect(68,88,168,111,ink,8)+rect(75,95,154,96,'#FAE6BD',3)
      +oval(112,130,18,orange)+cy(193,180,72)+cy(210,184,55,bay)
      +p('M75 156Q128 143 172 165Q195 147 229 157V191H75Z',olive)
      +p('M75 180Q161 174 229 153V191H75Z',pine)+cottage(168,170,.35)
      +p('M54 199H250Q248 211 235 211H69Q56 211 54 199Z',ink)
      +p('M132 199H172L168 203H136Z','#A8C19A')
      +text(152,66,'Your device',20);
    const q=ease(.085,.73),x=158+327*q,y=145-294*q*(1-q)-26*q;
    s+=line('M158 145Q321.5 -15 485 119',pine,2.7,'stroke-dasharray="2 9"')
      +at(x,y,envelope(ochre),.65+Math.sin(Math.PI*q)*.55,show(.07,.14,.67,.73),-12*w(q))
      +glint(506,69,flag*.9,clay)+glint(523,63,flag*.58,orange);
    return s+grass();
  }
  return '';
};

return module.exports;
})();
const road = (function(){
const module = {};
'use strict'
// All geometry lives in the 720 × 260 illustration. t is elapsed / duration.
module.exports = function road(key,t){
 const ink='#123F33',pine='#1B5540',olive='#608047',moss='#92A753',ochre='#DD753B',sand='#EAB679',ivory='#FFF5D9',honey='#FFC061',brick='#AF4E28'
 const tau=2*Math.PI, F=x=>Math.round(x*100)/100, s=x=>Math.sin(x*tau), sin=s(t)
 const p=(d,c,k='none',w=0,a='')=>'<path d="'+d+'" fill="'+c+'" stroke="'+k+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round" '+a+'/>'
 const stroke=(d,k,w,a)=>p(d,'none',k,w,a)
 const r=(x,y,w,h,c,z=0)=>'<rect x="'+F(x)+'" y="'+F(y)+'" width="'+F(w)+'" height="'+h+'" rx="'+z+'" fill="'+c+'"/>'
 const e=(x,y,a,b,c)=>'<ellipse cx="'+F(x)+'" cy="'+F(y)+'" rx="'+a+'" ry="'+b+'" fill="'+c+'"/>'
 const circle=(x,y,a,c)=>e(x,y,a,a,c)
 const g=(x,y,v,k=1,o=1,a=0)=>'<g transform="translate('+F(x)+' '+F(y)+') rotate('+F(a)+') scale('+F(k)+')" opacity="'+F(o)+'">'+v+'</g>'
 const text=(x,y,label,k=19,c=ink)=>'<text x="'+x+'" y="'+y+'" font-family="DM Sans, sans-serif" font-weight="700" font-size="'+k+'" text-anchor="middle" letter-spacing="-.35" fill="'+c+'">'+label+'</text>'
 const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
 const cl=x=>Math.min(1,Math.max(0,x)),smooth=x=>(x=cl(x),x*x*(3-2*x))
 const cyp=(x,y,h,c=pine)=>g(x,y,p('M0 0C-19 -6 -6 -96 0 -103C7 -91 18 -4 0 0',c)+p('M0 0Q-14 -1 -1 -88L2 -33L-3 -46L1 -15Z',ink)+stroke('M0 -10V5',ink,2.7),h/100)
 const cloud=(x,y,k=1)=>g(x,y,p('M0 0Q6 -12 23 -11C30 -32 59 -28 66 -11Q80 -13 90 0Z',ivory),k,.83)
 const hill=(x,y,k=1)=>g(x,y,p('M-66 0Q-63 -14 -46 -10Q-34 -30 -17 -15Q-1 -42 16 -20Q47 -36 45 -13Q62 -15 68 0Z',olive)+p('M-67 0Q-50 -11 -31 -5Q-14 -27 4 -6Q28 -19 33 -8Q51 -16 68 0Z',pine)+rep(6,i=>g(i*17-46,-5-(i*3)%7,e(0,0,2,6,i%2?moss:'#A9B865'),1,1,i%2?27:-46)),k)
 const leaf=(x,y,k,a,c)=>g(x,y,p('M0 0Q-4 -28 29 -28Q25 0 0 0Z',c)+stroke('M0 0L21 -21','#FCF3CA',1.3),k,1,a)
 const spray=(x,y,k=1)=>g(x,y,stroke('M0 5Q12 -18 10 -52',ink,3)+rep(5,i=>leaf(6,-i*9,.62+(i%2)*.22,i%2?-93:28,i%3?olive:moss))+circle(14,-47,4,honey)+circle(23,-40,3,ochre),k)
 if(key==='mbps'){
  let z=r(0,0,720,260,'#F7E9C5')+circle(628,30,51,'#F7AE5E')+cloud(430+sin*13,35,.93)+cloud(140-14*sin,24,.9)
  z+=p('M0 57Q100 7 241 53T503 46T720 31V260H0Z','#ACC18B')
  z+=p('M0 40Q228 103 435 49T720 68V260H0Z',olive)
  z+=cyp(36,73,68)+cyp(56,66,43)+cyp(674,71,61)+cyp(698,70,43)+hill(580,76,.8)+hill(111,75)
  z+=r(0,65,720,195,'#D9DFAC')+text(365,43,'In one second',21)
  for(let j=0;j<2;j++){
   const y=98+80*j,count=j?10:2
   z+=r(0,y-28,720,58,'#85B4A2')+r(0,y-25,720,52,'#B4D3B9')
   z+=rep(21,i=>stroke('M'+F(-98+((i*76+90*t)%875))+' '+(y+(i*7)%41-21)+'q8 -3 14 0t15 0','#D6E8CE',2))
   z+=r(28,y-21,132,42,ink,21)+text(94,y+7,(j?'50':'10')+' Mbps',21,ivory)
   z+=rep(count,i=>g(204+i*50+9*sin,y+1+2*s(2*t+i*.2),p('M-19 0C-2 -22 11 -12 21 -4C14 13 -1 19 -19 0',j?pine:'#AB481C')+stroke('M-23 0Q3 2 15 -3M-1 0L6 -8M3 0L12 6',ivory,1.6),1,1,6*s(t+i*.4)))
  }
  return z+hill(19,260,1.4)+hill(701,260,1.4)+spray(90,260,.8)+spray(633,260,.8)+text(360,242,'Each leaf carries 5 megabits',19)
 }
 const vpn=key==='vpn'
 let out=r(0,0,720,260,'#FFE4B0')+circle(582,54,39,'#F49F48')+cloud(122+12*sin,31,.64)+cloud(453-18*sin,42,1)+cloud(626+17*sin,69,.74)
 out+=p('M0 93Q50 42 165 86T420 93T651 78L720 52V192H0Z','#CCCE88')+p('M0 71Q112 112 220 82T480 86T720 74V173H0Z','#90A769')
 out+=p('M0 134C118 68 243 138 337 89Q452 67 720 145V204H0Z','#729051')+p('M0 119Q156 155 266 119T540 110Q663 141 720 106V212H0Z','#A5B45D')
 out+=rep(5,i=>stroke('M'+(550+i*28)+' 166Q'+(553+i*26)+' 141 628 118','#D9CB7F',3))
 // The flock banks over the fields on the return.
 out+=rep(3,i=>{
   const n=5+3*s(4*t-.18*i)
   return g(175+82*t+i*21,43+8*s(t-.25*i)-i*7,stroke('M-10 '+(-n)+'Q-2 -4 0 0Q5 -5 10 '+(-n),ink,2),.9-i*.11,Math.min(1,10*t,10-10*t))
 })
 out+=rep(7,i=>cyp(414+i*14,104-4*s(i*.1),20+17*(i%3),olive))+cyp(121,163,89)+cyp(137,163,63)+cyp(19,165,118)+cyp(700,165,95)+cyp(598,163,73)
 function windowAt(x,y,w=9,h=20){return r(x,y,w,h,ink,1)+r(x+2,y+2,w-4,h-4,'#FFC059',1)+stroke('M'+x+' '+(y+h/2)+'h'+w,ink,1.7)}
 const cabin=p('M-40 0L-1 -87L44 0Z',ink)+p('M-33 0L0 -70L33 0Z','#BE6A30')+p('M-22 -4L0 -59L22 -4Z',ink)+p('M-11 -38L0 -59L10 -38Z',honey)+stroke('M-42 0L0 -88L43 0M-27 -32H26','#FFDC98',4)+windowAt(-18,-31,36,31)+stroke('M0 -32V0',ink,3)
 const villa=r(-37,-49,78,49,'#FADB95')+r(6,-49,35,49,'#E2A85C')+p('M-42 -47L-12 -66H12L46 -47Z',brick)+r(-23,-86,26,86,'#FFF0C3')+r(-7,-86,11,86,sand)+p('M-29 -85L-10 -103L9 -85Z',brick)+p('M-17 -60V-71A6 6 0 0 1-5 -71V-60Z',pine)+windowAt(13,-34)+windowAt(27,-34)+p('M-17 0V-27A7 7 0 0 1-3 -27V0Z',pine)
 out+=g(74,163,cabin)+g(652,163,villa)+hill(12,169,.78)+hill(132,168,.6)+hill(700,169,1)+hill(602,168,.57)
 if(vpn){
  out+=p('M139 167C208 77 239 63 310 63C398 63 463 87 531 167Z',olive)+p('M139 167C180 118 235 105 313 103Q466 99 531 167Z','#376C47')
  out+=cyp(344,81,59)+cyp(362,79,42)+cyp(328,79,30)+hill(305,97,.84)+hill(406,111,1)+hill(225,130,.92)
  out+=p('M142 186L156 136Q198 124 254 124H456Q509 126 522 142L531 186Z','#B87841')+p('M163 196V165Q163 134 189 134H477Q509 134 509 165V196Z',ink)
  out+=r(177,128,310,6,sand,2)+rep(13,i=>r(186+i*23,128,2,6,'#9C663B'))+rep(5,i=>{
   const x=216+i*58,l=cl(1-Math.abs(x-(76+570*t))/99)
   return g(x,135,stroke('M0 0V6',ivory,1.6)+p('M-6 8L-3 4H3L6 8Z',honey)+g(0,8,p('M-4 0H4L28 53H-28Z','#FCE8A3'),1,.075+.35*l)+e(0,8,5,2,ivory))
  })
  out+=g(501,135,r(-13,-36,26,36,'#FBDA93')+r(4,-36,10,36,'#E7A75D')+p('M-18 -35L0 -51L18 -35Z',brick)+windowAt(-7,-28,13,21))
  out+=rep(3,i=>g(501,84,stroke('M'+(-7-6*i)+' '+(-7-5*i)+'q'+(7+6*i)+' '+(-6-4*i)+' '+(14+12*i)+' 0',pine,2.8),1,.4+.6*cl(2*s(2*t-.13*i))))
 }else{
  out+=hill(255,169,1.4)+hill(474,168,.83)+cyp(430,157,85)+cyp(453,157,54)
 }
 out+=r(0,191,720,25,'#5E6044')+r(0,191,720,3,'#FEE0A0')+stroke('M0 206H720','#F5DD9F',2,'stroke-dasharray="22 18"')+r(0,214,720,46,'#FFF4D7')
 // The route stays level. Wheels roll in proportion to travel, one turn per circumference.
 const x=72+578*t,covered=vpn?smooth((x-115)/50)*smooth((530-x)/46):0
 const under=cl((x-110)/45)*cl((530-x)/45)
 const wheel=g(0,0,circle(0,0,8.3,'#102F29')+circle(0,0,4.8,'#FFE9B4')+g(0,0,stroke('M-3 0H3M0 -3V3','#BD7535',1.8),1,1,(x/8)*180/Math.PI))
 const env=r(-21,-26,22,15,'#FFFCDE',1)+stroke('M-20 -25l10 8 10 -8','#9D4324',1.6)
 const lock=r(-19,-22,17,13,ivory,2)+stroke('M-16 -22v-3a5.5 5.5 0 0 1 11 0v3',ivory,3)+circle(-10.5,-16,2,ink)
 const van=e(0,4,37,3,'#373F32')+g(0,.5*s(10*t),p('M-32 -6V-28Q-32 -33 -27 -33H4Q9 -33 9 -28V-26H19L30 -14L33 -3H-32Z','#E47830',ink,1.7)+r(-30,-31,37,25,'#B24820',4)+p('M12 -23H18L26 -14H12Z','#396F57')+r(27,-10,5,4,ivory,2)+stroke('M-33 -4H33',honey,3)+g(0,0,env,1,1-covered)+g(0,0,lock,1,covered))+g(-20,-2,wheel)+g(20,-2,wheel)
 out+=g(x,195,(vpn?g(0,0,p('M31 -10L85 -18L85 0L31 -6Z','#FFDE72'),1,under*.32):'')+van,1,cl(t*22)*cl((1-t)*22))
 const legend=(x,y,l,w,c)=>g(x,y,r(-w/2,-18,w,34,c,17)+text(0,6,l,18,ivory))
 out+=legend(317,100,vpn?'Encrypted tunnel':'Direct route',vpn?182:151,ink)
 out+=text(81,243,'Home router',18)+text(642,243,'Website',18)
 if(vpn)out+=text(490,243,'VPN server',18)+p('M484 220L490 213L496 220Z',pine)
 else out+=text(355,243,'No VPN',18,brick)
 return out
}

return module.exports;
})();
const mini = (function(){
const module = {};
'use strict'

// Sanctuary field guide. Independent scenes, no DOM or persistent animation state.
module.exports = function mini(key, t) {
 const ink='#173F32', pine='#1D634B', sage='#93AF82', straw='#FFEAC0', paper='#FBF4DF', white='#FFFEF9'
 const olive='#567C55', moss='#A6B763', apricot='#EC9751', orange='#BA5A29', amber='#944411', red='#91312F'
 const tau=Math.PI*2, wave=q=>Math.sin(q*tau), clip=x=>Math.min(1,Math.max(0,x))
 const ease=x=>(x=clip(x),x*x*(3-2*x)), f=n=>Math.round(n*100)/100
 const tag=(s,tr='',o=1)=>'<g transform="'+tr+'" opacity="'+f(o)+'">'+s+'</g>'
 const g=(x,y,s,k=1,o=1)=>tag(s,'translate('+f(x)+' '+f(y)+') scale('+f(k)+')',o)
 const p=(d,c='none',edge='none',w=0,attr='')=>'<path d="'+d+'" fill="'+c+'" stroke="'+edge+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round" '+attr+'/>'
 const line=(d,c=ink,w=2.5,a='')=>p(d,'none',c,w,a)
 const r=(x,y,w,h,c,k=0,edge='none',sw=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+k+'" fill="'+c+'" stroke="'+edge+'" stroke-width="'+sw+'"/>'
 const o=(x,y,a,c,b=a)=>'<ellipse cx="'+f(x)+'" cy="'+f(y)+'" rx="'+f(a)+'" ry="'+f(b)+'" fill="'+c+'"/>'
 const label=(x,y,s,size=19,c=ink,weight=700,anchor='middle')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+c+'" text-anchor="'+anchor+'" letter-spacing="-.35" font-family="DM Sans, sans-serif">'+s+'</text>'
 const forest=(x,y,h,shade=pine)=>g(x,y,p('M0 0Q-22 -15 -2 -97Q0 -104 2 -97Q21 -23 4 0Z',shade)+p('M0 0Q-13 -17 0 -87L3 0Z',ink)+line('M1 -28V5',ink,3),h/100)
 const leaf=(x,y,k,c=pine,flip=1)=>tag(p('M0 0Q-2 -13 18 -15Q15 0 0 0Z',c),'translate('+x+' '+y+') scale('+f(k*flip)+' '+k+')')
 const sprig=(x,y,k=1,flip=1,c=olive)=>tag(line('M1 0Q-3 -29 7 -55',c,2.4)+leaf(1,-12,1,c,1)+leaf(2,-21,1.12,c,-1)+leaf(2,-34,.95,c)+leaf(5,-42,.94,c,-1)+leaf(5,-50,.85,c),'translate('+x+' '+y+') scale('+f(k*flip)+' '+f(k)+')')
 const bloom=(x,y,k)=>g(x,y,[0,1,2,3,4].map(j=>o(5*wave(j/5),5*wave(.25+j/5),4.5,apricot)).join('')+o(0,0,3,straw),k)
 function meadow(sunX=636,sunY=53,sunR=36){
  return r(0,0,720,260,paper)+o(sunX,sunY,sunR, '#F6AD69')
   +p('M0 157Q70 110 173 170T358 186Q509 111 597 141T720 115V260H0Z','#E3E9CE')
   +p('M0 154Q101 145 205 196Q408 241 550 166Q643 120 720 164V260H0Z','#D0DEB9')
   +p('M0 171Q82 167 184 227Q506 254 720 173V260H0Z','#B0C79A')
   +p('M0 214Q245 193 449 235Q618 253 720 207V260H0Z','#E6EBD1')
 }
 const edge=(left=true,right=true)=>(left?forest(14,206,108,olive)+forest(35,202,67,sage)+p('M0 191Q70 210 149 260H0Z',olive)+sprig(22,261,.88,1,ink)+sprig(57,269,.77,-1,pine)+bloom(38,240,.93):'')
   +(right?forest(703,206,123,pine)+forest(682,202,75,olive)+p('M580 260Q663 222 720 199V260Z',olive)+sprig(701,264,1,-1,ink)+sprig(657,271,.77,1,pine)+bloom(679,243,.98):'')
 const shadow=(x,y,w)=>g(x,y,o(0,0,w,ink,5),1,.12)
 const dash=(d,c=olive)=>line(d,c,2.5,'stroke-dasharray="3 7"')
 function packet(x,y,a=1,color=pine,k=1){
  return g(x,y,o(0,0,13.5,white)+o(0,0,11,color)+line(a>0?'M-3 -4L2 0L-3 4':'M3 -4L-2 0L3 4',white,2.5),k)
 }
 const landscape=(w,h)=>g(-w/2,-h/2,r(0,0,w,h,straw,2)+o(w*.72,h*.29,Math.min(h*.19,w*.19),apricot)
    +p('M0 '+h*.64+'Q'+w*.2+' '+h*.33+' '+w*.49+' '+h*.68+'L'+w+' '+h*.57+'V'+h+'H0Z',sage)
    +p('M0 '+h+'Q'+w*.6+' '+h*.6+' '+w+' '+h*.54+'V'+h+'Z',pine))
 const laptop=(x,y,k=1)=>g(x,y,r(-50,-39,100,69,ink,6)+g(0,-5,landscape(88,54))
  +p('M-59 31H59Q57 40 49 40H-49Q-57 40 -59 31Z',pine)+r(-13,31,26,3,sage,1.5),k)
 const phone=(x,y,k=1)=>g(x,y,r(-19,-34,38,68,ink,6)+g(0,-1,landscape(30,54))+r(-6,28,12,2,white,1),k)
 const stack=(x,y,k=1)=>g(x,y,r(-44,-46,88,92,ink,8)+[-27,0,27].map((v,i)=>r(-37,v-10,74,20,'#397354',3)+o(-25,v,4,wave(t*2+i/3)>.25?apricot:straw)+line('M2 '+v+'h24',sage,3)).join(''),k)

 if(key==='roundtrip'){
  // Follow the two quadratic paths with equal travel times and a pause at each endpoint.
  let s=meadow(609,35,25)+edge()
  const x0=180,x1=547,span=x1-x0,phase=t%0.5,go=t<.5
  const u=clip((phase-.035)/.43),x=go?x0+span*u:x1-span*u
  const top=86-4*36*u*(1-u),bottom=142+4*37*u*(1-u)
  s+=dash('M180 86Q363.5 14 547 86',pine)+dash('M547 142Q363.5 216 180 142',pine)
   +line('M532 74L547 86L527 90',pine,3)+line('M196 155L180 142L200 138',pine,3)
   +shadow(103,170,63)+laptop(103,123,1.08)+shadow(618,177,51)+stack(618,123,1.04)
   +label(103,199,'Device',20)+label(618,199,'Server',20)
   +label(363,29,'12 ms out',19,pine)+label(363,216,'12 ms back',19,pine)
   +label(363,117,'24 ms',36,ink)+label(363,142,'round trip',18,ink,500)
  // Tiny folded letter. Its flap points down on either leg.
  const letter=r(-17,-11,34,22,white,3,ink,2.3)+p('M-16 -9L0 3L16 -9Z',apricot,ink,1.8)
  if(phase<.035||phase>.465){
   const turn=phase<.035?(phase+.035)/.07:(phase-.465)/.07
   const right=phase<.035?!go:go
   s+=g(right?547+5*wave(turn/2):180-4*wave(turn/2),right?86+56*turn:142-56*turn,letter)
  }else s+=g(x,go?top:bottom,letter)
  return s
 }

 if(key==='iot'){
  let s=meadow(620,40,29)+edge(false,true)
  // Appliances sit on separate shelves; the paths converge on a shared router.
  const y0=[48,130,212],x1=475,y1=130
  let calls=''
  y0.forEach((y,i)=>{
   const x0=217,k=(t+i/3)%1, u=ease((k-.02)/.84)
   const X=x0+(x1-x0)*u,Y=y+(y1-y)*(u*u*(3-2*u))
   s+=dash('M217 '+y+'C303 '+y+' 389 130 475 130')
   if(k<.89)calls+=packet(X,Y,1,pine,Math.min(ease(k/.08),ease((.89-k)/.1)))
   s+=label(118,y+6,['Lamp','Washer','Smart TV'][i],19,ink,700,'start')
  })
  s+=calls
  const light=.5+.5*wave(t-.1)
  s+=g(58,49,g(0,-9,o(0,0,35,'#FFD47D'),1,.28+.45*light)+line('M0 -5V25M-14 25H14',ink,5)
   +o(0,-1,8,apricot)+p('M-15 -26H15L25 -2H-25Z',straw,ink,3)+p('M-12 -24H-4L-8 -4H-22Z',apricot))
  s+=g(58,130,r(-26,-32,52,64,white,5,ink,3)+line('M-24 -17H24',ink,2.5)+o(-17,-24,3,pine)+r(3,-26,15,4,olive,1)
   +o(0,6,18,ink)+o(0,6,14,sage)+tag(p('M-13 2Q-5 -4 0 0T13 -2A13.2 13.2 0 0 1 -13 2Z',pine)+o(-5,7,2.3,white),'translate(0 6) rotate('+f(720*t)+')'))
  s+=g(58,211,line('M0 18V24M-14 26H14',ink,4)+r(-38,-25,76,46,ink,4)+g(0,-2,landscape(67,37)))
  const q=(3*t+.32)%1
  s+=shadow(566,163,76)+g(566,130,line('M-51 -5V-52M51 -5V-52',ink,5)
     +r(-65,-5,130,35,white,9,ink,3)+o(-48,12,4,pine)+o(-33,12,4,q<.45?apricot:sage)+line('M20 12H49',pine,4)
     +o(0,-20,4,pine)+[0,1,2].map(i=>g(0,-20,line('M-'+(10+8*i)+' -'+(10+8*i)+'q'+(10+8*i)+' -'+(8+7*i)+' '+(20+16*i)+' 0',pine,4),1,.25+.75*Math.pow(.5+.5*wave(q-i*.15),2))).join(''))
   +label(566,196,'Home router',21)
  return s
 }

 if(key==='server'){
  let s=meadow(512,86,19)+edge(true,false)
  // Device requests reach three services running on the same physical host.
  const labels=['DNS filtering','Server API','VPN']
  s+=shadow(167,198,103)+r(62,32,219,169,ink,13)+r(78,198,28,8,pine,2)+r(237,198,28,8,pine,2)
  const deviceY=[47,130,212]
  labels.forEach((name,i)=>{
   const y=65+51*i, cy=deviceY[i], q=(t+i/3)%1
   const incoming=q<.5, u=.5+.5*Math.cos(tau*q)
   s+=r(73,y-21,197,42,'#33664E',6)+o(95,y,5,u<.22?apricot:'#B5D3AD')+label(114,y+6.5,name,18,white,700,'start')
   const x=292+292*u, ys=y+(cy-y)*u
   s+=dash('M292 '+y+'L584 '+cy,pine)
    +packet(x,ys,incoming?-1:1,incoming?pine:amber)
  })
  s+=label(170,235,'One server',21)+phone(651,46,.9)+laptop(651,126,.73)
    +g(651,210,r(-40,-28,80,56,ink,6)+landscape(68,45))
  return s
 }

 if(key==='simulation'){
  const phase=ease((t-.10)/.24)-ease((t-.66)/.24)
  const state=t<.10||t>=.9?'Open':t<.34?'Closing':t<=.66?'Closed':'Opening'
  let s=meadow(360,79,37)
  function garden(cx,closed,left){
   let v=p('M-152 260Q-81 205 -28 149Q-18 137 4 132Q23 125 15 117Q48 127 26 141Q11 151 33 165Q96 204 155 260Z','#F4DEA9')
     +p('M-180 165Q-121 111 -12 142Q-108 216 -124 260H-180Z',sage)
     +p('M180 161Q95 116 21 147Q95 196 135 260H180Z',sage)
   v+=forest(-136,167,112,pine)+forest(-112,164,74,olive)+forest(126,162,97,olive)+forest(146,167,62,pine)
   // Project each slat along a gate leaf as it swings away from the viewer.
   for(const sign of [-1,1]){
    let hedge=p('M-182 215V149Q-168 132 -157 145Q-147 116 -134 133Q-112 120 -107 149L-99 148V196Q-137 193 -182 215Z',olive)
      +p('M-181 260V184Q-166 156 -144 170Q-132 150 -109 164L-84 179Q-122 203 -150 260Z',pine)
      +sprig(-153,223,.92,1,ink)+sprig(-114,198,.7,1,moss)+bloom(-136,187,.97)+bloom(-157,205,.66)
    v+=tag(hedge,'scale('+sign+' 1)')
   }
   const a=(1-closed)*1.32, w=87*Math.cos(a),depth=31*Math.sin(a)
   const map=(u,h)=>[f(-88+w*u),f(h-depth*u-(h-172)*Math.sin(a)*u*.19)].join(' ')
   for(const sign of [1,-1]){
    let wing=''
    for(let i=0;i<6;i++){
     const a0=i/6,a1=a0+.157,yt=101-16*Math.sin(a1*1.57)
     wing+=p('M'+map(a0,yt+2)+'L'+map((a0+a1)/2,yt-3)+'L'+map(a1,yt)+'L'+map(a1,173)+'L'+map(a0,173)+'Z',i%2?'#BE693F':'#D5874D',amber,1.1)
    }
    wing+=line('M'+map(0,169)+'L'+map(.97,110),amber,5)+line('M'+map(0,109)+'L'+map(1,109)+'M'+map(0,165)+'L'+map(1,165),'#784427',6)
     +line('M'+map(0,111)+'L'+map(.23,111)+'M'+map(0,165)+'L'+map(.23,165),ink,4)
     +o(-88+.87*w,137-depth*.87+(35*Math.sin(a)*.87*.19),3.9,ink)
    wing+=r(-105,88,17,92,'#804B2B',1)+r(-101,88,11,92,'#AF6A39')+r(-109,81,25,9,'#804B2B',2)+p('M-110 82L-96 72L-83 82Z',ink)
    v+=tag(wing,'scale('+sign+' 1)')
   }
   const labelText=left?state:'Open'
   v+=label(0,33,left?'Practice gate':'Real gate',21)
   v+=label(0,229,labelText,22,left&&closed>.5?amber:ink)
   return g(cx,0,v)
  }
  s+=garden(180,phase,true)+garden(540,0,false)
  // The garden path beyond the real gate remains clear throughout the rehearsal.
  return s+forest(360,196,92,ink)+sprig(358,220,1.04,1,olive)+bloom(355,194,.87)
 }

 if(key==='status'){
  let s=meadow(257,95,24)+edge()
  s+=p('M0 18Q74 27 140 23T280 16Q348 7 402 14T619 16Q670 12 720 20V0H0Z',ink)
  s+=line('M0 16Q85 27 140 20T280 13Q348 4 402 11T619 13Q670 9 720 17',pine,5)
  for(const [x,y,k] of [[10,20,1],[79,23,.64],[239,17,.68],[422,13,.67],[634,13,.92],[701,18,1.04]]){
   s+=tag(sprig(0,0,k,1,olive)+sprig(-6,0,k*.8,-1,pine),'translate('+x+' '+y+') rotate('+f(168+wave(t+x/720)*4)+')')
  }
  function lantern(x,idx,title,tint){
   const top=[19,9,14][idx],swing=(idx===1?3.5:2.6)*wave(t+idx*.29)
   const glow=[.64+.07*wave(t),.52+.25*wave(2*t),.18][idx]
   let lantern=line('M0 0V35',ink,3)
    +p('M-12 55V42A12 12 0 0 1 12 42V55', 'none',ink,4)
    +g(0,109,o(0,0,80,tint),1,glow*.16)
    +g(0,109,o(0,0,65,tint),1,glow*.19)
    +p('M-44 72H44L35 154H-35Z',idx===2?'#F0DCC9':'#FFF1CD',ink,4)
    +p('M-38 78H39L30 151H-30Z',idx===2?'#E9D6CC':idx===1?'#FFD88C':'#CDE7B0')
    +p('M-52 75Q-35 65 -20 52H20Q35 65 52 75Z',pine,ink,3)
    +p('M-17 54H-7L-16 72H-40Z','#608255')
    +r(-25,46,50,10,ink,3)+r(-52,72,104,8,ink,3)+r(-42,153,84,9,ink,3)
    +p('M-32 161H32L41 170H-41Z',pine,ink,3)
   if(idx===0)lantern+=o(0,115,23,tint)+line('M-12 115L-3 124L13 106',white,5)
   if(idx===1)lantern+=p('M-25 135L0 90L25 135Z',tint,tint,4)+line('M0 104V118',white,5)+o(0,127,2.8,white)
   if(idx===2)lantern+=p('M-10 92H10L23 105V125L10 138H-10L-23 125V105Z',tint)+line('M-9 106L9 124M9 106L-9 124',white,5)
   return tag(lantern,'translate('+x+' '+top+') rotate('+f(swing)+')')+label(x,231,title,24,tint)
  }
  return s+lantern(145,0,'On',pine)+lantern(360,1,'Check',amber)+lantern(575,2,'Off',red)
 }
 return ''
}

return module.exports;
})();
const examples = (function(){
const module = {};
'use strict';

// Sanctuary. Coordinates in each postcard are independent of the host page.
// Both routes use the same geometry for their painted trails and moving marks.
module.exports = function examples(key,t=0){
  const night=key==='pauses';
  if(!night && key!=='adguard') throw Error('Unknown example '+key);
  t=((t%1)+1)%1;
  const pine='#173F32',green='#1D634B',sage='#8EAB77',paper='#FFFAE9',silk='#FFEAC0',
    rust='#9D461F',clay='#C96837',ochre='#EDA254',gold='#FFCB72',olive='#657F4A',
    cobalt='#143E43',moss='#456744',mortar='#E29D60';
  const f=n=>Math.round(n*100)/100, sin=x=>Math.sin(x*Math.PI*2);
  const clamp=x=>Math.max(0,Math.min(1,x)), ease=x=>(x=clamp(x),x*x*(3-2*x));
  const group=(svg,tr='',a=1)=>'<g transform="'+tr+'" opacity="'+f(a)+'">'+svg+'</g>';
  const at=(x,y,svg,k=1,a=1)=>group(svg,'translate('+f(x)+' '+f(y)+') scale('+f(k)+')',a);
  const path=(d,c,b='none',w=0,attrs='')=>'<path d="'+d+'" fill="'+c+'" stroke="'+b+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" '+attrs+'/>';
  const stroke=(d,c=pine,w=2,attrs='')=>path(d,'none',c,w,attrs);
  const rect=(x,y,w,h,c,r=0,b='none',sw=0)=>'<rect x="'+f(x)+'" y="'+f(y)+'" width="'+f(w)+'" height="'+f(h)+'" fill="'+c+'" rx="'+r+'" stroke="'+b+'" stroke-width="'+sw+'"/>';
  const dot=(x,y,r,c,h=r)=>'<ellipse cx="'+f(x)+'" cy="'+f(y)+'" rx="'+f(r)+'" ry="'+f(h)+'" fill="'+c+'"/>';
  const label=(x,y,text,size=18,c=pine,anchor='middle',weight=700)=>'<text x="'+x+'" y="'+y+'" font-family="DM Sans, sans-serif" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'" fill="'+c+'" letter-spacing="-.28">'+text+'</text>';
  const tick=stroke('M-6 0L-2 4L6 -5',paper,3);
  const stop=stroke('M-5 -5L5 5M5 -5L-5 5',paper,3);
  const star=(x,y,k,a=1)=>at(x,y,path('M0 -6Q0 0 5 0Q0 0 0 6Q0 0 -5 0Q0 0 0 -6Z',silk),k,a);

  function tree(x,y,h,front=false){
    const base=night?(front?'#0D3534':'#1A4943'):(front?pine:moss);
    return at(x,y,
      stroke('M0 -21V2',base,3)
      +path('M-1 -5Q-10 -9 -9 -30L-10 -29Q-9 -46 -7 -52L-8 -53Q-4 -90 -1 -99Q0 -101 1 -99Q6 -81 6 -65L7 -67L9 -40L8 -42Q13 -7 -1 -5Z',base)
      +path('M-2 -10Q-11 -26 -4 -62L-5 -58L0 -92L-1 -65L1 -66L-2 -41L0 -43Z',night?'#315D4F':front?'#396847':'#78924F'),h/100);
  }
  function village(x,y,scale){
    return at(x,y,rect(-12,-24,24,23,night?'#A97E51':'#ECD18A')
      +rect(2,-44,8,29,night?'#A16B46':'#E1B772')
      +path('M1 -44L6 -54L11 -44ZM-16 -24L-5 -31L14 -24Z',night?'#643E32':'#AC582E')
      +rect(-31,-13,50,13,night?'#BA884A':'#F7DB94')
      +path('M-35 -13L-30 -18H15L23 -13Z',night?'#725036':'#C36E3F')
      +[-26,-20,-10,-4,7,13].map(n=>rect(n,-9,3,5,night?gold:olive)).join('')
      +rect(5,-40,2,5,night?gold:olive)
      +tree(-41,0,38)+tree(28,0,30)+tree(35,0,45),scale);
  }
  function garden(){
    let v=rect(0,0,720,260,night?'#15454C':'#FFE5B3');
    if(night){
      v+=path('M0 77Q230 43 445 69T720 67V142H0Z','#2A5962')
        +path('M0 102Q352 55 720 86V154H0Z','#648173')
        +path('M0 116Q260 73 720 104V168H0Z','#D3A26E');
      v+=at(88,32,path('M8 -25A26 26 0 1 0 26 10A24 24 0 0 1 8 -25Z',silk));
      [[25,23],[117,30],[162,51],[211,16],[232,52],[335,31],[410,32],[459,24],[697,16],[624,13],[286,14],[556,18],[132,11]].forEach(([x,y],i)=>{
        const glow=.72+.27*sin(2*t+i*.13);
        v+=i%3===0?star(x,y,glow,glow):dot(x,y,1+glow*.85,silk);
      });
    }else{
      v+=dot(158,52,38,'#F7A757')+dot(158,52,32,'#F49C4A')
        +at(201+8*sin(t+.17),26,path('M0 5Q13 2 18 4Q28 -7 40 4Q58 1 77 7H0Z','#FFF4D6'))
        +at(52+7*sin(t),35,path('M0 4Q7 0 16 3Q25 -4 36 3L64 5H0Z','#FFF4D6'));
      [0,1,2].forEach(i=>{
        const flap=3+2.7*sin(t*4+i*.28);
        v+=at(208+i*22+9*sin(t),56-i*5+2*sin(t+i*.2),stroke('M-7 -'+f(flap)+'Q-2 -3 0 0Q3 -4 7 -'+f(flap),moss,1.7),i===1?1:.77);
      });
    }
    v+=path('M0 116Q87 68 174 97T349 84Q478 47 595 103Q652 111 720 74V260H0Z',night?'#527968':'#E6BD79')
      +village(272,103,.72)
      +path('M0 110Q65 88 171 111Q226 100 271 102Q343 100 416 127Q553 87 720 95V260H0Z',night?'#3C6856':'#BFC275')
      +path('M0 169Q69 100 213 123T387 118Q535 90 720 160V260H0Z',night?'#2B594E':'#93AB65')
      +path('M0 128Q87 112 243 156Q499 88 720 140V260H0Z',night?'#44634F':'#73934F');
    for(let i=0;i<6;i++){
      v+=stroke('M'+(18+i*38)+' 202Q'+(63+i*21)+' 164 '+(119+i*10)+' 134',night?'#52775B':'#A8B866',3.3)
        +stroke('M'+(349+i*67)+' 206Q'+(466+i*30)+' 148 '+(533+i*12)+' 129',night?'#52775B':'#A8B866',3);
    }
    v+=path('M0 174Q123 150 237 172Q353 194 475 147Q589 110 720 157V260H0Z',night?'#264F46':'#587849')
       +path('M0 195Q167 163 291 205Q515 162 720 179V260H0Z',night?'#40604A':'#81994F');
    for(const [x,y,h] of [[8,173,145],[29,161,107],[143,132,70],[153,131,40],[693,154,108],[713,162,142]])
      v+=tree(x,y,h,true);
    return v;
  }
  function sprig(x,y,k,reverse=false){
    let s=stroke('M0 0Q-7 -17 2 -46',night?moss:pine,2.3);
    for(let i=0;i<5;i++){
      s+=group(path('M0 0Q3 -14 17 -12Q12 -1 0 0Z',i%2?(night?'#71874C':'#A7B964'):(night?'#426855':'#618744')),
        'translate('+(i===4?0:-2)+' '+(-8-i*8)+') scale('+(i%2?1:-1)+' 1)');
    }
    return group(s,'translate('+x+' '+y+') scale('+(reverse?-k:k)+' '+k+') rotate('+f(4*sin(t+x/720))+')');
  }
  function edge(){
    let v=path('M0 189Q92 191 208 199Q373 189 562 201Q648 202 720 190V260H0Z',night?'#123934':'#F9E8BD');
    for(const flip of [1,-1]){
      let side=path('M0 260V169Q13 148 22 169Q36 161 40 181Q52 169 66 199Q38 204 32 239L72 260Z',night?'#0F302B':pine)
        +path('M0 260V207Q11 191 24 202Q39 203 41 227Q64 220 76 249L99 260Z',night?'#295042':'#3D6440')
        +sprig(18,237,1.02)+sprig(47,258,.79,true)+sprig(63,258,.59);
      for(const [x,y,k] of [[24,229,1],[43,242,.76],[7,205,.71],[32,254,.6]]){
        side+=at(x,y,Array.from({length:5},(_,i)=>dot(4*sin(i/5),4*sin(.25+i/5),3.7,ochre)).join('')+dot(0,0,2.6,silk),k);
      }
      v+=group(side,'translate('+(flip===1?0:720)+' 0) scale('+flip+' 1)');
    }
    return v;
  }
  function house(x,y,k){
    let a=dot(0,0,56,night?'#173C35':'#456641',6)
      +rect(-26,-95,12,36,'#A05934')+rect(-29,-99,18,5,clay,1)
      +path('M-49 -52H43L19 -83H-26Z',night?'#243D3A':'#A45132')
      +path('M-43 -53V0H2V-53Z',night?'#92633E':'#DC9856')
      +path('M-2 0V-53L19 -82L41 -53V0Z',night?'#D59C5C':silk)
      +stroke('M-5 -53L19 -84L44 -53M-50 -52H-4',night?'#142D2D':'#80412D',5)
      +path('M7 0V-27A12 12 0 0 1 31 -27V0Z',pine)
      +rect(11,-27,15,27,night?'#FFC46A':'#437550')
      +dot(19,-48,6,pine)+dot(19,-48,3.5,night?gold:paper);
    for(const x of [-35,-19]) a+=rect(x,-40,10,21,pine,1)+rect(x+2,-37,6,15,night?gold:'#FFC966')+stroke('M'+x+' -29h10',pine,1.5);
    a+=path('M-55 0Q-61 -21 -44 -20Q-39 -37 -28 -13Q-22 -21 -14 -14Q-2 -15 0 0Z',pine)
      +path('M-58 0Q-50 -15 -39 -7Q-29 -24 -20 -6Q-4 -7 0 0Z',moss)
      +dot(-36,-13,2.4,ochre)+dot(-30,-8,2,gold)+dot(-48,-8,2.6,gold);
    return at(x,y,a,k);
  }
  function route(x0,y0,x1,y1,progress,blocked=false,width=10){
    const dx=x1-x0;
    const curve='M'+x0+' '+y0+'C'+f(x0+dx/3)+' '+y0+' '+f(x1-dx/3)+' '+y1+' '+x1+' '+y1;
    const tint=blocked?rust:green;
    const base=stroke(curve,night?'#DBAF78':'#FCE6AD',width+5)+stroke(curve,paper,width-2)
      +stroke(curve,tint,2.1,'stroke-dasharray="2 7"');
    const u=ease(progress);
    const x=x0+dx*u,y=y0+(y1-y0)*ease(u);
    const visible=ease(progress/.13)*(1-ease((progress-.88)/.12));
    const flyer=at(x,y,dot(0,0,11.2,paper)+dot(0,0,9.4,tint)+
      stroke('M-2.6 -4L2 0L-2.6 4',paper,2.4),Math.max(.001,visible));
    return [base,flyer];
  }
  function sign(x,y,title,answer,blocked=false){
    const tint=blocked?rust:green;
    return at(x,y,rect(0,4,225,67,night?'#183C33':'#516C39',14)
      +rect(0,0,225,67,paper,14)+dot(31,33.5,17.5,blocked?'#F9D7AF':'#D7E8C4')
      +at(31,33.5,blocked?stroke('M-5 -5L5 5M5 -5L-5 5',tint,3):stroke('M-7 0L-2 5L7 -6',tint,3))
      +label(61,27,title,17.5,pine,'start')+label(61,50,answer,17,tint,'start',700));
  }
  if(!night){
    let s=garden()+tree(300,146,87)+tree(317,140,55)+tree(441,146,95);
    const routes=[
      route(119,141,187,141,t/.25,false,8),
      route(238,138,346,94,(t-.215)/.28),
      route(238,143,323,156,(t-.29)/.36,true,9),
      route(402,94,468,82,(t-.465)/.30)
    ];
    s+=routes.map(a=>a[0]).join('')+house(89,176,1.03);
    const mod=sin(4*t);
    s+=at(214,143,dot(0,18,42,'#3C6441',5)+stroke('M-28 -5V-38M27 -5V-38',pine,5)
      +rect(-37,-10,74,29,pine,6)+rect(-34,-10,68,22,paper,5)
      +dot(-23,1.3,3.4,green)+dot(-13,1.3,3.4,mod>0?ochre:sage)+stroke('M8 2H24',pine,3.4)
      +dot(0,-21,3,pine)
      +[0,1,2].map(i=>at(0,-21,stroke('M-7 -7Q0 -13 7 -7',pine,2.5),1+i*.67,.60+.39*sin(t*4-i*.14))).join(''));
    const accepted=ease((t-.425)/.1)-ease((t-.85)/.13);
    const refused=ease((t-.52)/.1)-ease((t-.85)/.13);
    let tower=dot(0,184,65,'#4E7040',7)+rect(-44,54,88,129,silk)
      +rect(-44,54,13,129,mortar)+rect(33,54,11,129,mortar)
      +path('M-55 54L-22 27H22L55 54Z','#B05430')
      +path('M-55 54L-22 27H-7L-26 54Z',clay)
      +stroke('M-56 54H56','#713E2B',5)
      +stroke('M-20 26H20',rust,5)
      +rect(-50,57,100,6,ochre)
      +path('M-26 115V91A26 26 0 0 1 26 91V115Z',pine)
      +path('M-21 115V92A21 21 0 0 1 21 92V115Z','#38815C')
      +rect(-50,116,100,7,clay)+rect(-47,123,94,5,mortar)
      +path('M-23 181V153A23 23 0 0 1 23 153V181Z','#864024')
      +rect(-51,177,102,7,'#98502C',1);
    for(let i=-2;i<3;i++) tower+=rect(i*8-3,136+Math.abs(i)*3,6,41-Math.abs(i)*3,'#B55A32',1);
    tower+=at(0,94,dot(0,0,14+3*accepted,green)+at(0,0,tick,1.35))
      +at(0,154,dot(0,0,15.5+3*refused,'#8F3B20')+at(0,0,stop,1.08));
    s+=at(368,0,tower)+routes.map(a=>a[1]).join('');
    s+=sign(465,45,'Article address','Allowed')+sign(465,125,'Tracker address','Blocked',true)
      +edge()+label(99,229,'Home',19)+label(216,229,'Router',19)+label(368,229,'AdGuard',19);
    return s;
  }

  let s=garden()+tree(314,114,77)+tree(406,110,89)+tree(417,112,56);
  const routes=[
    route(161,151,312,88,(t-.075)/.60,true,13),
    route(380,88,462,70,-1,true,11),
    route(161,157,465,166,(t-.14)/.72,false,15)
  ];
  s+=routes.map(a=>a[0]).join('')+house(111,177,1.14);
  // A fixed, applied manual pause. The moon is scenery and never actuates the gate.
  let gate=dot(0,111,59,'#203F31',5);
  for(let i=-4;i<=4;i++){
    const y=51+Math.abs(i)*3;
    gate+=path('M'+(i*8-3)+' 108V'+y+'l3 -4 3 4V108Z',i%2?'#BE6437':'#CF7848','#7D4229',1);
  }
  gate+=stroke('M-36 73H36M-36 100H36M-35 99L-1 74L35 99','#7D4229',5);
  for(const x of [-43,43]){
    gate+=rect(x-8,54,16,57,'#D49961',1)+rect(x-7,52,10,59,'#FFE0A6')
      +rect(x-11,49,22,6,'#B66132',1)+path('M'+(x-12)+' 49l12 -8 12 8Z',pine)
      +rect(x-5,29,10,13,'#FFBF56',2,pine,2)+path('M'+(x-8)+' 30l8 -6 8 6Z',pine);
  }
  const pulse=ease((t-.45)/.1)-ease((t-.81)/.13);
  gate+=dot(0,84,18+2*pulse,paper)+dot(0,84,15,rust)+rect(-6.3,77,4.4,14,paper,1)+rect(1.9,77,4.4,14,paper,1);
  s+=at(364,0,gate)+routes.map(a=>a[1]).join('')
    +sign(465,34,'Social media','Paused',true)+sign(465,126,'Other sites','Still available')
    +edge()+label(218,234,'Manual pause applied',18.5,paper)
    +stroke('M360 216V241','#749782',1.5)
    +label(511,234,'Schedule preview only',18.5,silk);
  return s;
};

return module.exports;
})();
const tunnel = (function(){
const module = {};
'use strict'
// Place on the unaltered tunnel painting. Each piece of the van is vector geometry.
module.exports=function tunnel(key,t){
 const B='#173F32',G='#2B5D42',corn='#FFE9BA',gold='#E9913D',red='#9F3E1C',cream='#FFFBEE'
 const f=x=>Math.round(x*1000)/1000,cl=x=>Math.max(0,Math.min(1,x)),ease=x=>(x=cl(x),x*x*(3-2*x))
 const group=(x,y,k,v,o=1,a=0)=>'<g transform="translate('+f(x)+' '+f(y)+') rotate('+f(a)+') scale('+f(k)+')" opacity="'+f(o)+'">'+v+'</g>'
 const rect=(x,y,w,h,c,k=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+k+'" fill="'+c+'"/>'
 const path=(d,c)=>'<path d="'+d+'" fill="'+c+'"/>'
 const line=(d,c,k)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+k+'" stroke-linejoin="round" stroke-linecap="round"/>'
 const oval=(x,y,a,b,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+c+'"/>'
 const text=(y,s,n=20)=>'<text x="0" y="'+y+'" text-anchor="middle" font-size="'+n+'" font-family="DM Sans, sans-serif" fill="'+B+'" font-weight="700">'+s+'</text>'
 // Cropped by the outer SVG's viewBox. The road curves around the right-hand verge.
 const u=cl(t/.94), k=.14+1.08*(1-u)**2.32, shaded=ease((t-.34)/.1)*(1-ease((t-.67)/.08))
 const cubic=(a,b,c,d,v)=>a*(1-v)**3+3*b*(1-v)**2*v+3*c*(1-v)*v*v+d*v**3
 const x=u<.64?cubic(404,421,515,500,u/.64):cubic(500,500,471,445,(u-.64)/.36)
 const y=u<.64?cubic(337,172,125,104,u/.64):cubic(104,91,85,83,(u-.64)/.36)
 let body=oval(0,-1,66,9,'#493D24')+rect(-47,-32,18,32,'#22302A',5)+rect(29,-32,18,32,'#22302A',5)+path('M-51 -11V-52L-45 -94Q-44 -103 -34 -103H34Q44 -103 45 -94L51 -52V-11Z','#8D3D19')+rect(-49,-98,98,85,'#ED7C27',12)+rect(-46,-95,92,71,'#FFAA38',11)+rect(-40,-87,80,37,B,6)+rect(-36,-84,72,30,'#27554B',4)+path('M-35 -82H22L-30 -55H-35Z','#4C7B64')+line('M0 -88V-52',gold,4)+rect(-13,-42,26,16,cream,2)+line('M-12 -41L0 -33L12 -41',red,2)+rect(-53,-16,106,7,'#D7BE8B',3)+rect(-49,-15,98,2,cream)+rect(-57,-75,8,14,B,3)+rect(49,-75,8,14,B,3)
 body+=group(0,0,1,rect(-50,-99,100,87,'#512710',14),.44*shaded)
 for(const xx of [-39,39])body+=oval(xx,-30,7,8,red)+oval(xx,-30,5,6,'#F64015')+oval(xx,-31,4,4,'#FFCDC3')+group(xx,-30,1,oval(0,0,14,15,'#FE741F'),.33*shaded)
 const sign=rect(-6,4,12,88,'#6E441F',2)+rect(-5,5,4,87,'#B07234')+path('M-90 -24H64L96 2L64 28H-90Z','#6E471D')+path('M-90 -29H64L96 -3L64 23H-90Z',corn)+group(-8,-3,1,rect(-61,-3,16,13,B,2)+line('M-58 -4V-8a5 5 0 0 1 10 0v4',B,3)+group(19,0,1,text(6,'VPN tunnel',19)))
 return group(116,142,1,sign)+group(x,y+58,k,body,ease((.92-t)/.09),-1.3*Math.sin(t*6.28))
}

return module.exports;
})();

// Lesson 3. Times are in seconds. The existing glossary server scene stays independent.
const airlock = (function(){
const clamp=v=>Math.max(0,Math.min(1,v)), lerp=(a,b,t)=>a+(b-a)*t,step=(t,a,b)=>clamp((t-a)/(b-a)),ease=t=>t*t*(3-2*t),ramp=(t,a,b)=>ease(step(t,a,b))
const paper='#FFF7DA',pine='#113C34',brass='#F0AD4D',green='#126047',light='#BFEF9B',terra='#A13D27',white='#FFFEF6'
const g=(x,y,inside,scale=1)=>'<g transform="translate('+x+' '+y+') scale('+scale+')">'+inside+'</g>'
const op=(v,s)=>'<g opacity="'+v+'">'+s+'</g>'
const rect=(x,y,w,h,r,fill,stroke='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>'
const c=(x,y,r,fill,stroke='none',sw=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>'
const p=(d,fill='none',stroke='none',w=2,more='')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" '+more+'/>'
const t=(x,y,str,font=19,fg=pine,bold=700)=>'<text x="'+x+'" y="'+y+'" font-family="DM Sans" font-size="'+font+'" font-weight="'+bold+'" text-anchor="middle" fill="'+fg+'">'+str+'</text>'
const sign=(ok,scale=1)=>g(0,0,c(0,0,17,ok?green:terra,white,2.5)+p(ok?'M-8 0L-2 6L8 -6':'M-6 -6L6 6M6 -6L-6 6','none',white,3.5),scale)
const ring=(x,y,amt,color=brass)=>amt>0&&amt<1?op(1-amt,c(x,y,38+amt*21,'none',color,5)):''
const each=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
function dial(active,color){
 return op(.23,c(0,4,36,'#352715'))+c(0,0,35,white,active?color:paper,4)+c(0,0,31,paper)
}
function router(x,y,active,beat){
 return ring(x,y,beat)+g(x,y,dial(active,green)+p('M-16 6V-12M16 6V-12','none',pine,3.4)+rect(-22,2,44,15,4,pine)+rect(3,7,13,4,2,'#A4CE9B')+c(-14,9.5,2,brass)+c(-7,9.5,2,light)+p('M-10 -13Q0 -21 10 -13M-6 -8Q0 -13 6 -8','none',green,3)+c(0,-3,2.3,green))
}
function internet(x,y,active,v){
 return ring(x,y,v,light)+g(x,y,dial(active,green)+c(0,0,22,'#326C5B',pine,2.6)+p('M-20 -6L-17 -12L-9 -19L-2 -19L-3 -15L-8 -12L-8 -8L-3 -5L-3 -2L-10 1L-12 5L-16 1L-17 -5Z M-10 3L-5 2L1 8L-4 13L-6 19L-10 15L-12 7Z M12 -16L18 -10L20 -5L15 -6L12 -3L16 -1L11 9L9 11L6 4L2 1L4 -5L10 -7L4 -10L7 -14Z','#CAE2A1')+p('M-20 8Q0 12 20 8M-19 -8Q0 -11 19 -8','none','#E3F1CC',.8,'opacity=".52"'))
}
function rack(x,y,active,ok,beat){
 let out=op(.38,rect(-40,-22,80,52,9,'#231B0B'))+rect(-39,-25,78,51,9,pine,paper,3)
 for(let j=0;j<2;j++){
  const yy=j*21-18
  out+=rect(-32,yy,64,16,4,'#397360')+c(-24,yy+8,3,j===0?brass:light)+rect(-16,yy+6,9,4,2,'#84AB87')
  for(let k=0;k<3;k++)out+=rect(10+k*6,yy+5,3,6,1,active?(ok?light:'#FFC991'):paper)
 }
 if(active)out+=g(39,-20,sign(ok),.98)
 return ring(x,y,beat,paper)+g(x,y,out)
}
function door(x,open,blocked,top,bottom){
 const col=blocked?terra:open>.9?green:'#75441E',length=bottom-top
 const lit=blocked?'#F68860':open>.8?'#C1F087':brass
 let d=rect(-11,-1,22,11,3,pine,brass,1.5)+rect(-8,10,16,Math.max(0,(length-10)*(1-open)),1,'#80552B','#FFCE76',1.5)
 let height=(length-16)*(1-open)
 d+=each(6,i=>height>24?p('M-6 '+(12+(i+.65)*height/6)+'l12 -7','none','#F4C37B',4.6):'')
 d+=rect(-10,10+height,20,7,1,col,paper,1.2)+c(0,1,9,pine,paper,2)+c(0,1,5,lit)
 return g(x,top,d)
}

const blue='#1C5474'
const stages=[
  {start:0,clip:6.4,title:'Going out',color:green,short:['Looking up the recipe site','Checking your rules','Request allowed'],line:['Your router asks for the recipe site’s address.','Good Shepherd checks the request against your rules.','Allowed. The request goes out to the internet.']},
  {start:6.4,clip:6.4,title:'Coming in',color:blue,short:['The address comes back','Does the reply match?','Reply matched'],line:['The reply carries the address back.','Good Shepherd checks that the reply matches the request.','It matches. The address goes back to your router.']},
  {start:12.8,clip:5.1,title:'Ad request',color:terra,short:['The page also asks for an ad','Checking your rules','Ad request blocked'],line:['The same page asks for an ad from another site.','Good Shepherd checks this request, too.','Blocked. The ad request stops here.']}
]
const duration=17.9
function message(x,y,reply,ad,opacity,badge){
 let s=op(.31,rect(-29,-16,58,39,6,'#392B11'))+rect(-29,-20,58,40,6,ad?'#FFE3BD':reply?'#E3F3FE':white,pine,2.4)
 s+=p('M-27 17L-9 1M27 17L9 1','none',ad?'#C06B40':reply?'#769BC6':'#91AC83',2.2)+p('M-27 -16L-2 2Q0 4 2 2L27 -16',ad?'#EDA066':reply?'#78B9E8':'#F5CC69',pine,2)
 if(ad)s+=rect(-15,-4,30,20,6,terra)+t(0,11,'Ad',14,white)
 else if(reply)s+=c(0,4,10,blue)+p('M5 4H-5L0 -1M-5 4L0 9','none',white,2.3)
 else s+=c(0,5,8,green)+p('M-4 9Q-6 0 4 0Q5 8 -4 9Z',paper)
 if(badge)s+=g(reply?-28:28,-16,sign(!ad),badge)
 return op(opacity,g(x,y,s))
}
function frame(sec){
 const now=((sec%duration)+duration)%duration
 const i=now>=12.8-1e-7?2:now>=6.4-1e-7?1:0
 const entry=stages[i],t0=Math.max(0,now-entry.start),reply=i===1,ad=i===2,dir=reply?-1:1,start=500-380*dir,end=500+380*dir
 const a=ramp(t0,.55,2.41),b=ad?0:ramp(t0,3.95,5.83),x=lerp(lerp(start,500,a),end,b)
 const first=ramp(t0,.72,1.25)*(1-ramp(t0,1.98,2.3))
 const second=ad?0:ramp(t0,3.55,4.06)*(1-ramp(t0,5.08,5.48))
 const left=reply?second:first,right=reply?first:second
 const scan=step(t0,2.42,3.55),part=t0<2.28?0:t0<3.55?1:2,decided=part===2,blocked=ad&&decided,deliver=b>.955
 const opacity=ramp(t0,.28,.68)*(1-ramp(t0,entry.clip-.36,entry.clip-.02))*(ad?1:1-ramp(b,.91,1))
 const label=part===0?(reply?2:0):b>.89?(reply?0:2):1
 const ink=blocked?terra:reply?blue:green
 const hi=blocked?'#FA9F79':reply?'#91E1FF':'#F5C34E'
 let s=''
 const track=(ax,bx,color,shine)=>p('M'+ax+' 221H'+bx,'none',pine,shine?8:6)+p('M'+ax+' 221H'+bx,'none',color,shine?4:3,shine?'':'stroke-dasharray="3 10"')
 s+=op(.78,track(start,500,paper,false))+op(blocked?.21:.78,track(500,end,paper,false))
 if(a>0)s+=track(start,x,hi,true)
 s+=door(350,left,false,155,267)+door(650,right,blocked,155,267)
 const fromPulse=step(t0,.08,.92),toPulse=step(t0,5.43,6.2)
 s+=router(120,221,label===0,reply?toPulse:fromPulse)+internet(880,221,label===2,reply?fromPulse:toPulse)
 if(scan>0&&scan<1){
  const yy=182+Math.sin(Math.PI*scan)*52
  s+=op(.59,p('M475 173H525L536 '+yy+'H464Z',reply?'#8EE3FE':'#FFECB0'))+p('M465 '+yy+'h70','none',paper,3)
 }
 s+=rack(500,153,decided,!ad,scan)+message(x,221,reply,ad,opacity,ramp(t0,3.54,3.78))
 if(deliver)s+=g(end+26*dir,195,sign(true),ramp(b,.955,1))
 s+=rect(0,304,1000,58,0,'#FFF4D7')
 function arrow(x1,x2,on){
  const tip=reply?x1:x2,tail=reply?x2:x1
  return p('M'+tail+' 332H'+tip+'m'+(-dir*8)+' -7l'+(dir*8)+' 7l'+(-dir*8)+' 7','none',on?entry.color:'#88A180',on?3.5:2.5)
 }
 s+=arrow(218,355,reply?b>0:a>0)+arrow(674,779,reply?a>0:b>0)
 ;[[120,165,'Your router'],[513,275,'Good Shepherd server'],[879,168,'The internet']].forEach(([x,w,text],n)=>{
  if(n===label)s+=rect(x-w/2,312,w,40,20,ink)
  s+=t(x,339,text,20,n===label?white:pine)
 })
 const summary=rect(315,14,370,68,22,paper,'#D8B977',1)+t(500,41,entry.title,21,entry.color)+t(500,65,entry.short[part],17,pine,500)
 const graphic='<g transform="scale(.72)">'+s+summary+'</g>'
 return {graphic,s,caption:entry.line[part],title:entry.title,color:entry.color,part,i,label,x,left,right}
}
return {frame,stages,duration,still:9.36/duration}

})();
const artists = {airlock:(_,f)=>airlock.frame(f*airlock.duration).graphic,dns:letters, blocked:letters, ip:letters, tunnel, vpn:road, direct:road, mbps:road, roundtrip:mini, iot:mini, server:mini, simulation:mini, status:mini, adguard:examples, pauses:examples};
const keys = Object.keys(artists);
function draw(key, t){
 if(!keys.includes(key)) throw new RangeError('Unknown scene');
 if(!Number.isFinite(t)) throw new TypeError('Time must be a normalized number');
 return artists[key](key, (t%1+1)%1);
}
const still = {airlock:airlock.still,dns:.61, blocked:.61, ip:.44, tunnel:.22, vpn:.49, direct:.49, mbps:.18, roundtrip:.72, iot:.62, server:.64, simulation:.5, status:.46, adguard:.6, pauses:.6};
const seconds = {airlock:airlock.duration,dns:7, blocked:7, ip:7, tunnel:6, vpn:7, direct:7, mbps:5, roundtrip:5, iot:6, server:6, simulation:7, status:8, adguard:8, pauses:8};
const backdrop = {airlock:{src:"Art/airlock.png",x:0,y:0,width:720,height:218.88},tunnel:{src:'Art/vpn-off.png',x:0,y:-218,width:720,height:537.143}};
const Motion = {airlock,draw,still,seconds,backdrop,keys};
if(typeof module!=='undefined' && module.exports)module.exports=Motion;
else root.SanctuaryMotion=Motion;
})(typeof globalThis!=='undefined'?globalThis:this);
