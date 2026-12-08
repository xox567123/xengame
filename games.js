'use strict';
/* ============ XEN GAMES — shared engine ============ */





const $=id=>document.getElementById(id),R=Math.random,TAU=Math.PI*2;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,rr=(a,b)=>a+R()*(b-a),ri=(a,b)=>a+Math.floor(R()*(b-a+1)),dist=(x,y)=>Math.hypot(x,y);
const W=900,H=560,cv=$('gc'),g=cv.getContext('2d');
let AC;function ac(){AC=AC||new(window.AudioContext||window.webkitAudioContext)();return AC}
function beep(f,d=.1,ty='square',v=.05,f2){if(!AC)return;const t=AC.currentTime,o=AC.createOscillator(),gn=AC.createGain();o.type=ty;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2||f,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start();o.stop(t+d)}
let NB;function noise(d=.1,v=.1,f1=1000,f2=200,ty='lowpass'){if(!AC)return;if(!NB){NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const a=NB.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=R()*2-1}const t=AC.currentTime,s=AC.createBufferSource(),fl=AC.createBiquadFilter(),gn=AC.createGain();s.buffer=NB;fl.type=ty;fl.frequency.setValueAtTime(f1,t);fl.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(fl).connect(gn).connect(AC.destination);s.start(t,R()*.3);s.stop(t+d)}
function gLine(g,x1,y1,x2,y2){g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()}
function rnd(x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
// ===== PREMIUM AND ACCOUNTS =====
// Premium time lives on the player's account on the server. The browser keeps a copy so games can check it quickly.
const PREMIUM_IDS=['deadwave','stickman','xenos','wordle','chatbot','td','adventure','vicestreets','pitracer','heistnight','skypatrol','dungeon','tanksiege','skatepark'];
function premiumUntil(){try{return +localStorage.getItem('xen_premium_until')||0}catch(e){return 0}}
function isPremium(){return Date.now()<premiumUntil()}
function setPremiumLocal(ms){try{localStorage.setItem('xen_premium_until',String(ms))}catch(e){}}
function durLabel(d){return {1:'1 day',7:'1 week',30:'1 month',180:'6 months',365:'1 year'}[d]||d+' days'}
function sessionToken(){try{return localStorage.getItem('xen_token')||''}catch(e){return ''}}
function signedInAs(){try{return localStorage.getItem('xen_user')||''}catch(e){return ''}}
function isOwner(){try{return localStorage.getItem('xen_owner')==='1'}catch(e){return false}}
function isAdminUser(){try{return localStorage.getItem('xen_admin')==='1'}catch(e){return false}}
// Games the owner has switched off. Admins still see them (in the Account menu and the grid).
let hiddenGames=new Set();
// The banner text and whether score submissions are paused, from the server's /site endpoint.
let siteState={announcement:'',scoresPaused:false};
function isShown(g){return isAdminUser()||!hiddenGames.has(g.id)}
function saveSession(token,username,owner,until,admin){try{localStorage.setItem('xen_token',token);localStorage.setItem('xen_user',username);localStorage.setItem('xen_owner',owner?'1':'');localStorage.setItem('xen_premium_until',String(until||0));localStorage.setItem('xen_admin',admin?'1':'')}catch(e){}}
function clearSession(){try{['xen_token','xen_user','xen_owner','xen_admin','xen_premium_until'].forEach(k=>localStorage.removeItem(k))}catch(e){}}
// Temporary access code for school use: 3130 gives 7 days of premium on this device only. It stops after TEMP_CODE_ENDS.
const TEMP_CODE='3130';
const TEMP_CODE_ENDS=Date.parse('2026-12-11T23:59:59');
async function postPlain(path,body){
  const r=await fetch(SCORE_API+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));
  return{ok:r.ok&&j.ok!==false,status:r.status,j};
}
// On page load, check the saved sign-in and refresh premium from the server
async function refreshSession(){
  const t=sessionToken();
  if(!t){renderCards();updatePremBtn();updateAdminBtn();return}
  try{
    const r=await postPlain('/account/status',{token:t});
    if(!r.ok){clearSession()}
    else saveSession(t,r.j.account.username,r.j.owner,r.j.account.premiumUntil,r.j.admin);
  }catch(e){/* offline: keep what we had */}
  renderCards();updatePremBtn();updateAdminBtn();refreshAuthUI();
}

// ===== SCORES (leaderboards) =====
const SCORE_API='https://xen-games.onrender.com';
// Your nickname is your account username
function getNick(){return signedInAs()}

function submitScore(id,s){const t=sessionToken();s=Math.floor(+s||0);if(!id||!t||s<=0)return;
  fetch(SCORE_API+'/scores',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({game:id,score:s,token:t})}).catch(()=>{})}
let frameGame=null,runSent=false;
window.addEventListener('message',e=>{if(e.source!==$('frame').contentWindow&&e.origin!==location.origin)return;const d=e.data;if(d&&typeof d.xenScore==='number'&&frameGame)submitScore(frameGame.id,d.xenScore)});
// Submits the current run once: when the game ends, or when the player leaves it.
function sendRun(){if(cur&&!cur.iframe&&!runSent&&score>0){runSent=true;submitScore(cur.id,score)}}
const bestKey=id=>'xen_best_'+id,getBest=id=>+(localStorage.getItem(bestKey(id))||0),setBest=(id,v)=>localStorage.setItem(bestKey(id),v);

const GAMES=[];function reg(o){GAMES.push(o)}

/* ============ player shell ============ */
let cur=null,ctrl=null,running=false,last=0,score=0,best=0,keys={};
const api={W,H,beep,noise,keys,
 setScore(n){score=Math.round(n);$('pScore').textContent=score;if(score>best){best=score;$('pBest').textContent=best;setBest(cur.id,best)}},
 add(n){api.setScore(score+n)},
 getScore(){return score},
 over(title,msg,hint){running=false;sendRun();$('ovlTitle').textContent=title||'GAME OVER';$('ovlMsg').textContent=msg||('Score '+score);$('ovlHint').textContent=hint||'';$('ovlBtn').textContent='PLAY AGAIN';$('ovl').style.display='flex'}
};
function openGame(o){if(PREMIUM_IDS.includes(o.id)&&!isPremium()){openRedeem(o.name);return}track('game:'+o.id);runSent=false;frameGame=o.iframe?o:null;if(ctrl&&ctrl.destroy)ctrl.destroy();$('domLayer').style.display='none';$('domLayer').innerHTML='';cur=o;ctrl=null;best=getBest(o.id);score=0;
 $('pName').textContent=o.name;$('pGen').textContent=o.genre;$('pScore').textContent=0;$('pBest').textContent=best;
 $('player').style.display='flex';
 const fw=$('frameWrap');
 if(o.iframe){fw.style.display='block';cv.style.display='none';$('frame').src=o.iframe;$('ovl').style.display='none';document.querySelectorAll('#ptop .stat,#restart').forEach(e=>e.style.display='none');return}
 if(o.dom){fw.style.display='none';cv.style.display='none';const dl=$('domLayer');dl.style.display='block';dl.innerHTML='';$('ovl').style.display='none';document.querySelectorAll('#ptop .stat').forEach(e=>e.style.display='none');$('restart').style.display='none';ac();ctrl={};o.make.call(ctrl,Object.assign({},api,{dom:dl}));return}
 fw.style.display='none';cv.style.display='';$('frame').src='';document.querySelectorAll('#ptop .stat').forEach(e=>e.style.display=o.tool?'none':'');$('restart').style.display='';
 ac();ctrl={};o.make.call(ctrl,api);ctrl.start&&ctrl.start();
 $('ovlTitle').textContent=o.name;$('ovlMsg').textContent=o.genre;$('ovlHint').textContent=o.hint||'';$('ovlBtn').textContent=o.tool?'OPEN':'PLAY';$('ovl').style.display='flex';running=false;
}
function startRun(){if(!ctrl)return;runSent=false;score=0;api.setScore(0);$('ovl').style.display='none';ctrl.start&&ctrl.start();running=true;last=performance.now()}
function closeGame(){running=false;
 if(cur&&cur.iframe){
  // Ask the game for its current score; the iframe answers with xenScore, which is still accepted briefly.
  try{$('frame').contentWindow.postMessage({xenQuit:1},'*')}catch(e){}
  const fg=frameGame;setTimeout(()=>{if(frameGame===fg){frameGame=null;$('frame').src=''}},400);
 }else{sendRun();$('frame').src=''}
 ctrl&&ctrl.destroy&&ctrl.destroy();ctrl=null;cur=null;$('player').style.display='none';$('domLayer').style.display='none';$('domLayer').innerHTML='';renderCards()}
$('back').onclick=closeGame;$('restart').onclick=startRun;$('ovlBtn').onclick=startRun;
function loop(now){requestAnimationFrame(loop);if(!cur||cur.iframe||cur.dom||!ctrl)return;const dt=Math.min(.05,(now-last)/1000);last=now;
 if(running){ctrl.update(dt)}g.clearRect(0,0,W,H);g.fillStyle=cur.bg||'#0a0e18';g.fillRect(0,0,W,H);ctrl.render(g)}
requestAnimationFrame(loop);
/* input */
function pt(e){const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*(W/r.width),(e.clientY-r.top)*(H/r.height)]}
cv.addEventListener('pointerdown',e=>{if(!ctrl)return;const[x,y]=pt(e);ctrl.pointer&&ctrl.pointer(x,y,'down')});
cv.addEventListener('pointermove',e=>{if(!ctrl)return;const[x,y]=pt(e);ctrl.pointer&&ctrl.pointer(x,y,'move')});
addEventListener('pointerup',e=>{if(!ctrl)return;const[x,y]=pt(e);ctrl.pointer&&ctrl.pointer(x,y,'up')});
addEventListener('keydown',e=>{if(e.target&&/INPUT|TEXTAREA/.test(e.target.tagName))return;if(!cur||cur.iframe||cur.dom)return;if([' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))e.preventDefault();
 if((e.key==='Enter'||e.key===' ')&&!running&&$('ovl').style.display==='flex'){startRun();return}
 keys[e.code]=true;ctrl&&ctrl.key&&ctrl.key(e.code,true)});
addEventListener('keyup',e=>{if(!cur||cur.iframe||cur.dom)return;keys[e.code]=false;ctrl&&ctrl.key&&ctrl.key(e.code,false)});

/* ======================================================= GAMES ======================================================= */

/* ---- 1. CLICKER: Gold Rush ---- */
reg({id:'clicker',name:'Gold Rush',genre:'Clicker / Idle',emoji:'🪙',tag:'clicker',bg:'#161022',
 desc:'Tap the nugget, hire miners, and watch the gold pour in. How rich can you get?',hint:'Click the big coin. Buy upgrades on the right to earn gold automatically.',
 thumb(g,t){g.fillStyle='#161022';g.fillRect(0,0,900,560);for(let i=0;i<40;i++){g.fillStyle='rgba(255,210,80,'+(.1+R()*.3)+')';g.fillRect(R()*900,R()*560,6,6)}g.fillStyle='#ffd23a';g.beginPath();g.arc(450,280,130,0,TAU);g.fill();g.fillStyle='#b9860b';g.font='900 120px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('$',450,285)},
 make(api){let gold,cps,cpc,ups,pop,float,pulse;
  function reset(){gold=0;cps=0;cpc=1;ups=[['Pickaxe',15,1],['Cart',120,8],['Drill',900,55],['Dynamite',6500,350],['Mine Shaft',45000,2400],['Golden Robot',260000,14000]].map(u=>({n:u[0],base:u[1],cost:u[1],cps:u[2],owned:0}));pop=[];float=[];pulse=0}
  reset();
  function recompute(){cps=ups.reduce((s,u)=>s+u.cps*u.owned,0)}
  this.start=reset;
  this.update=dt=>{gold+=cps*dt;pulse=Math.max(0,pulse-dt*4);api.setScore(gold);
   for(const f of float)f.y-=40*dt,f.l-=dt;float=float.filter(f=>f.l>0);
   for(const p of pop)p.l-=dt,p.vy+=400*dt,p.x+=p.vx*dt,p.y+=p.vy*dt;pop.splice(0,pop.length-60)};
  this.render=g=>{
   g.fillStyle='#ffd23a';for(let i=0;i<30;i++){}
   const cx=270,cy=250,rad=120+pulse*8;
   g.save();g.shadowColor='#ffcf4d';g.shadowBlur=30;g.fillStyle='#ffd23a';g.beginPath();g.arc(cx,cy,rad,0,TAU);g.fill();g.restore();
   g.fillStyle='#c6900c';g.beginPath();g.arc(cx,cy,rad*.8,0,TAU);g.fill();g.fillStyle='#ffe08a';g.font='900 110px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('$',cx,cy+6);
   for(const p of pop){g.globalAlpha=clamp(p.l,0,1);g.fillStyle='#ffd23a';g.beginPath();g.arc(p.x,p.y,5,0,TAU);g.fill()}g.globalAlpha=1;
   g.textAlign='center';g.fillStyle='#fff';g.font='900 40px system-ui';g.fillText(Math.floor(gold).toLocaleString()+' g',cx,70);
   g.fillStyle='#9fe6c0';g.font='700 18px system-ui';g.fillText(cps.toFixed(1)+' gold/sec',cx,100);
   for(const f of float){g.globalAlpha=clamp(f.l,0,1);g.fillStyle='#fff';g.font='800 22px system-ui';g.fillText('+'+f.v,f.x,f.y)}g.globalAlpha=1;
   // upgrade panel
   const px=540,pw=330;g.fillStyle='#1d1630';rnd(px,40,pw,480,14);g.fill();
   g.fillStyle='#ffce54';g.font='800 18px system-ui';g.textAlign='left';g.fillText('UPGRADES',px+18,70);
   ups.forEach((u,i)=>{const y=90+i*68,aff=gold>=u.cost;g.fillStyle=aff?'#2a2140':'#191226';rnd(px+14,y,pw-28,56,10);g.fill();
    if(aff){g.strokeStyle='#ffd23a66';g.lineWidth=1;g.stroke()}
    g.fillStyle=aff?'#fff':'#7a7390';g.font='800 16px system-ui';g.fillText(u.n,px+28,y+24);
    g.fillStyle='#9fb0cc';g.font='600 12px system-ui';g.fillText('+'+u.cps+'/s   own '+u.owned,px+28,y+42);
    g.fillStyle=aff?'#ffd23a':'#55506a';g.font='800 15px system-ui';g.textAlign='right';g.fillText(Math.ceil(u.cost).toLocaleString()+'g',px+pw-28,y+34);g.textAlign='left'});
   g.fillStyle='#8da0c0';g.font='600 13px system-ui';g.textAlign='center';g.fillText('Click the coin to mine gold',cx,420)};
  this.pointer=(x,y,type)=>{if(type!=='down')return;
   if(dist(x-270,y-250)<128){gold+=cpc;pulse=1;beep(880+R()*200,.05,'square',.04,1200);float.push({x:270+rr(-30,30),y:200,v:cpc,l:1});for(let i=0;i<4;i++)pop.push({x:270,y:250,vx:rr(-120,120),vy:rr(-260,-120),l:1});api.setScore(gold);return}
   const px=540,pw=330;ups.forEach((u,i)=>{const yy=90+i*68;if(x>px+14&&x<px+pw-14&&y>yy&&y<yy+56&&gold>=u.cost){gold-=u.cost;u.owned++;u.cost=u.base*Math.pow(1.17,u.owned);recompute();beep(500,.08,'sine',.05,900)}})};
 }});

/* ---- 2. RPG: Crypt Crawler ---- */
reg({id:'rpg',name:'Crypt Crawler',genre:'Roguelite RPG',emoji:'⚔️',tag:'rpg',bg:'#0c0f1a',
 desc:'Descend a monster-filled crypt. Fight, level up, grab loot, and go as deep as you dare.',hint:'Arrow keys / WASD to move. Walk into monsters to attack. Reach the stairs ▣ to go deeper.',
 thumb(g,t){g.fillStyle='#0c0f1a';g.fillRect(0,0,900,560);const s=56;for(let y=0;y<10;y++)for(let x=0;x<16;x++){g.fillStyle=(x+y)%2?'#141a2b':'#101525';g.fillRect(x*s,y*s,s,s)}g.fillStyle='#39e6c3';g.fillRect(4*s+8,5*s+8,s-16,s-16);g.fillStyle='#ff4d6d';g.fillRect(9*s+8,3*s+8,s-16,s-16);g.fillStyle='#ff4d6d';g.fillRect(11*s+8,7*s+8,s-16,s-16);g.fillStyle='#ffd23a';g.font='900 30px system-ui';g.textAlign='center';g.fillText('▣',13*s+s/2,8*s+s/2+10)},
 make(api){const CW=15,CH=9,TS=56,OX=(W-CW*TS)/2,OY=70;
  let map,px,py,hp,mhp,atk,lvl,xp,xpN,floor,gold,mobs,log,stairs,flash,shake,dead;
  function solid(x,y){return x<0||y<0||x>=CW||y>=CH||map[y][x]===1}
  function gen(){map=[];for(let y=0;y<CH;y++){map[y]=[];for(let x=0;x<CW;x++)map[y][x]=(x===0||y===0||x===CW-1||y===CH-1)?1:(R()<.12?1:0)}
   px=1;py=1;map[1][1]=0;map[1][2]=0;map[2][1]=0;
   do{stairs=[ri(2,CW-2),ri(2,CH-2)]}while(solid(stairs[0],stairs[1])||(stairs[0]<4&&stairs[1]<4));
   mobs=[];const n=3+floor;for(let i=0;i<n;i++){let mx,my,tr=0;do{mx=ri(2,CW-2);my=ri(2,CH-2);tr++}while((solid(mx,my)||(mx<4&&my<4)||mobs.some(m=>m.x===mx&&m.y===my))&&tr<50);
    if(tr<50){const boss=R()<.12+floor*.02;mobs.push({x:mx,y:my,hp:boss?14+floor*4:4+floor*2,mhp:boss?14+floor*4:4+floor*2,atk:boss?4+floor:2+Math.floor(floor/2),boss,xp:boss?20+floor*6:6+floor*2,g:boss?15+floor*5:3+floor})}}
   if(R()<.6){let hx,hy,tr=0;do{hx=ri(2,CW-2);hy=ri(2,CH-2);tr++}while((solid(hx,hy)||mobs.some(m=>m.x===hx&&m.y===hy))&&tr<40);if(tr<40)map[hy][hx]=2}}
  function reset(){hp=mhp=24;atk=4;lvl=1;xp=0;xpN=10;floor=1;gold=0;log=['You enter the crypt…'];flash=0;shake=0;dead=false;gen();api.setScore(0)}
  this.start=reset;
  function addlog(s){log.push(s);if(log.length>4)log.shift()}
  function scoreNow(){return floor*100+gold*5+(lvl-1)*50}
  function levelchk(){while(xp>=xpN){xp-=xpN;lvl++;xpN=Math.round(xpN*1.6);mhp+=8;hp=mhp;atk+=2;addlog('Level up! You are now level '+lvl);beep(700,.12,'sine',.06,1100)}}
  function enemyTurn(){for(const m of mobs){const dx=px-m.x,dy=py-m.y;if(Math.abs(dx)+Math.abs(dy)===1){hp-=m.atk;flash=.3;shake=.25;addlog('The '+(m.boss?'brute':'ghoul')+' hits you for '+m.atk);noise(.12,.12,600,120);if(hp<=0){dead=true;api.over('YOU DIED','Reached floor '+floor+' • Level '+lvl,'Score '+scoreNow());api.setScore(scoreNow())}continue}
    // move toward player if close
    if(Math.abs(dx)+Math.abs(dy)<6){let nx=m.x,ny=m.y;if(Math.abs(dx)>Math.abs(dy))nx+=Math.sign(dx);else ny+=Math.sign(dy);if(!solid(nx,ny)&&!(nx===px&&ny===py)&&!mobs.some(o=>o!==m&&o.x===nx&&o.y===ny)){m.x=nx;m.y=ny}}}}
  function step(dx,dy){if(dead||!running)return;const nx=px+dx,ny=py+dy;if(solid(nx,ny))return;
   const mob=mobs.find(m=>m.x===nx&&m.y===ny);
   if(mob){mob.hp-=atk;flash=.08;beep(300,.07,'square',.05,140);noise(.08,.1,1200,300);addlog('You hit the '+(mob.boss?'brute':'ghoul')+' for '+atk);
    if(mob.hp<=0){mobs=mobs.filter(m=>m!==mob);xp+=mob.xp;gold+=mob.g;addlog('Slain! +'+mob.xp+'xp +'+mob.g+'g');beep(900,.1,'sine',.05,1300);levelchk()}
    api.setScore(scoreNow());enemyTurn();return}
   px=nx;py=ny;
   if(map[ny][nx]===2){map[ny][nx]=0;const heal=Math.min(mhp-hp,10+floor*2);hp+=heal;addlog('Potion! +'+heal+' HP');beep(600,.1,'sine',.05,1000)}
   if(nx===stairs[0]&&ny===stairs[1]){floor++;addlog('You descend to floor '+floor);shake=.3;beep(200,.3,'sawtooth',.06,80);gen();api.setScore(scoreNow());return}
   enemyTurn();api.setScore(scoreNow())}
  this.key=(code,down)=>{if(!down||!running)return;if(code==='ArrowLeft'||code==='KeyA')step(-1,0);else if(code==='ArrowRight'||code==='KeyD')step(1,0);else if(code==='ArrowUp'||code==='KeyW')step(0,-1);else if(code==='ArrowDown'||code==='KeyS')step(0,1)};
  this.pointer=(x,y,type)=>{if(type!=='down'||!running)return;const tx=Math.floor((x-OX)/TS),ty=Math.floor((y-OY)/TS),dx=tx-px,dy=ty-py;if(Math.abs(dx)+Math.abs(dy)===1)step(dx,dy);else if(Math.abs(dx)>Math.abs(dy))step(Math.sign(dx),0);else if(dy)step(0,Math.sign(dy))};
  this.update=dt=>{flash=Math.max(0,flash-dt);shake=Math.max(0,shake-dt*3)};
  this.render=g=>{const sx=shake?rr(-4,4):0,sy=shake?rr(-4,4):0;g.save();g.translate(sx,sy);
   for(let y=0;y<CH;y++)for(let x=0;x<CW;x++){const t=map[y][x];g.fillStyle=t===1?'#1a2238':((x+y)%2?'#121a2b':'#0e1524');g.fillRect(OX+x*TS,OY+y*TS,TS,TS);
    if(t===1){g.fillStyle='#232e4a';g.fillRect(OX+x*TS+3,OY+y*TS+3,TS-6,TS-6)}if(t===2){g.fillStyle='#ff6ea0';g.beginPath();g.arc(OX+x*TS+TS/2,OY+y*TS+TS/2,10,0,TAU);g.fill()}}
   g.fillStyle='#ffd23a';g.font='900 34px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('▣',OX+stairs[0]*TS+TS/2,OY+stairs[1]*TS+TS/2+2);
   for(const m of mobs){const mx=OX+m.x*TS+TS/2,my=OY+m.y*TS+TS/2;g.fillStyle=m.boss?'#ff3860':'#ff6b4d';g.fillRect(mx-16,my-16,32,32);g.fillStyle='#200';g.fillRect(mx-9,my-6,5,5);g.fillRect(mx+4,my-6,5,5);
    g.fillStyle='#300';g.fillRect(mx-16,my-24,32,4);g.fillStyle='#4de';g.fillRect(mx-16,my-24,32*(m.hp/m.mhp),4)}
   const ppx=OX+px*TS+TS/2,ppy=OY+py*TS+TS/2;g.fillStyle='#39e6c3';g.fillRect(ppx-16,ppy-16,32,32);g.fillStyle='#063';g.fillRect(ppx-9,ppy-7,6,6);g.fillRect(ppx+4,ppy-7,6,6);
   g.restore();
   if(flash){g.fillStyle='rgba(255,40,60,'+flash+')';g.fillRect(0,0,W,H)}
   // HUD
   g.textAlign='left';g.textBaseline='alphabetic';g.fillStyle='#0a0f1c';g.fillRect(0,0,W,64);
   g.fillStyle='#fff';g.font='800 18px system-ui';g.fillText('Lv '+lvl,20,30);
   g.fillStyle='#300';g.fillRect(70,16,160,16);g.fillStyle='#ff4d6d';g.fillRect(70,16,160*clamp(hp/mhp,0,1),16);g.fillStyle='#fff';g.font='700 12px system-ui';g.fillText(Math.max(0,hp)+'/'+mhp,135,29);
   g.fillStyle='#223';g.fillRect(250,20,120,10);g.fillStyle='#7b5cff';g.fillRect(250,20,120*(xp/xpN),10);g.fillStyle='#9fb0cc';g.font='600 12px system-ui';g.fillText('XP',250,15);
   g.fillStyle='#ffd23a';g.font='800 16px system-ui';g.fillText('⚔ '+atk,400,30);g.fillText('Floor '+floor,470,30);g.fillText('Gold '+gold,580,30);
   g.textAlign='right';g.fillStyle='#8da0c0';g.font='600 12px system-ui';for(let i=0;i<log.length;i++)g.fillText(log[log.length-1-i],W-16,H-16-i*18);g.textAlign='left'};
 }});

/* ---- 3. SNAKE: Neon Snake ---- */
reg({id:'snake',name:'Neon Snake',genre:'Arcade',emoji:'🐍',tag:'arcade',bg:'#0a1c26',
 desc:'The classic, dressed in neon. Eat, grow, and don’t bite your own tail.',hint:'Arrow keys or WASD to steer. Eat the glowing food. Press M to choose Steady speed (never speeds up) or Speeds up as you grow.',
 thumb(g){g.fillStyle='#071016';g.fillRect(0,0,900,560);g.strokeStyle='#39e6c3';g.lineWidth=26;g.lineJoin='round';g.lineCap='round';g.beginPath();g.moveTo(180,420);g.lineTo(180,250);g.lineTo(420,250);g.lineTo(420,140);g.lineTo(640,140);g.stroke();g.fillStyle='#ff4d6d';g.beginPath();g.arc(760,360,24,0,TAU);g.fill()},
 make(api){const GS=28,CW=Math.floor(W/GS),CH=Math.floor(H/GS),OX=(W-CW*GS)/2,OY=(H-CH*GS)/2;
  let snake,dir,ndir,food,acc,speed,gro,steady=false;
  function place(){while(1){food=[ri(0,CW-1),ri(0,CH-1)];if(!snake.some(s=>s[0]===food[0]&&s[1]===food[1]))break}}
  function reset(){snake=[[5,7],[4,7],[3,7]];dir=[1,0];ndir=[1,0];acc=0;speed=8;gro=0;place();api.setScore(0)}
  this.start=reset;
  this.key=(c,d)=>{if(!d)return;if(c==='KeyM'){steady=!steady;return}const m={ArrowLeft:[-1,0],KeyA:[-1,0],ArrowRight:[1,0],KeyD:[1,0],ArrowUp:[0,-1],KeyW:[0,-1],ArrowDown:[0,1],KeyS:[0,1]}[c];if(m&&(m[0]!==-dir[0]||m[1]!==-dir[1]))ndir=m};
  this.pointer=(x,y,type)=>{if(type!=='down')return;if(x>W-260&&y<40){steady=!steady;return}const hx=OX+snake[0][0]*GS,hy=OY+snake[0][1]*GS,dx=x-hx,dy=y-hy;if(Math.abs(dx)>Math.abs(dy)){if(Math.sign(dx)!==-dir[0])ndir=[Math.sign(dx),0]}else{if(Math.sign(dy)!==-dir[1])ndir=[0,Math.sign(dy)]}};
  this.update=dt=>{acc+=dt;const iv=1/speed;if(acc<iv)return;acc-=iv;dir=ndir;const h=[snake[0][0]+dir[0],snake[0][1]+dir[1]];
   if(h[0]<0||h[1]<0||h[0]>=CW||h[1]>=CH||snake.some(s=>s[0]===h[0]&&s[1]===h[1])){noise(.3,.15,500,80);api.over('GAME OVER','Length '+snake.length,'Score '+api.getScore());return}
   snake.unshift(h);if(h[0]===food[0]&&h[1]===food[1]){api.add(10);gro+=2;speed=steady?8:Math.min(20,8+snake.length*.25);place();beep(700+snake.length*8,.08,'square',.05,1100)}else if(gro>0)gro--;else snake.pop()};
  this.render=g=>{
    g.save();g.fillStyle=steady?'#7dff8a':'#8da0c0';g.font='700 14px system-ui';g.textAlign='right';g.fillText((steady?'Steady speed (constant)':'Speeds up as you grow')+'  ·  M to switch',W-16,26);g.restore();
    // Bright grid and border so the walls and the play area are easy to see
    g.strokeStyle='#2c6b7d';g.lineWidth=1;for(let x=0;x<=CW;x++){g.beginPath();g.moveTo(OX+x*GS,OY);g.lineTo(OX+x*GS,OY+CH*GS);g.stroke()}for(let y=0;y<=CH;y++){g.beginPath();g.moveTo(OX,OY+y*GS);g.lineTo(OX+CW*GS,OY+y*GS);g.stroke()}
    g.save();g.strokeStyle='#39ffd0';g.lineWidth=5;g.shadowColor='#39ffd0';g.shadowBlur=14;g.strokeRect(OX-2,OY-2,CW*GS+4,CH*GS+4);g.restore();
    const fp=.5+.5*Math.sin(performance.now()/150);g.save();g.shadowColor='#ff4d6d';g.shadowBlur=22;g.fillStyle='#ff4d6d';g.beginPath();g.arc(OX+food[0]*GS+GS/2,OY+food[1]*GS+GS/2,GS/2-4+fp*2,0,TAU);g.fill();g.restore();
    snake.forEach((s,i)=>{const t=1-i/snake.length;g.fillStyle='rgba(120,255,230,'+(.45+t*.55)+')';if(i===0){g.save();g.shadowColor='#b8fff0';g.shadowBlur=18}rnd(OX+s[0]*GS+2,OY+s[1]*GS+2,GS-4,GS-4,6);g.fill();if(i===0)g.restore()})};
 }});

/* ---- 4. BREAKOUT: Brick Storm ---- */
reg({id:'breakout',name:'Brick Storm',genre:'Arcade',emoji:'🧱',tag:'arcade',bg:'#0a0d1a',
 desc:'Bounce, smash, repeat. Clear every brick across escalating layouts.',hint:'Move the mouse (or ← →) to steer the paddle. Don’t let the ball fall.',
 thumb(g){g.fillStyle='#0a0d1a';g.fillRect(0,0,900,560);const cs=['#ff4d6d','#ffb24d','#ffe14d','#39e6c3','#4da6ff'];for(let r=0;r<5;r++)for(let c=0;c<9;c++){g.fillStyle=cs[r];g.fillRect(70+c*86,70+r*40,78,30)}g.fillStyle='#fff';g.fillRect(380,470,140,18);g.beginPath();g.arc(450,400,13,0,TAU);g.fill()},
 make(api){let padx,ball,bricks,lvl,lives,launch;
  function build(){bricks=[];const rows=4+Math.min(4,lvl),cols=10,bw=78,bh=26,ox=(W-cols*(bw+6))/2+3;
   for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)bricks.push({x:ox+c*(bw+6),y:70+r*(bh+6),w:bw,h:bh,hp:1+(r<2?1:0),c:['#ff4d6d','#ffb24d','#ffe14d','#39e6c3','#4da6ff','#b06dff'][r%6]})}
  function serve(){ball={x:W/2,y:H-60,vx:rr(-120,120),vy:-300-lvl*18,r:9};launch=false}
  function reset(){lvl=1;lives=3;padx=W/2;build();serve();api.setScore(0)}
  this.start=reset;
  this.key=(c,d)=>{};this.pointer=(x,y,type)=>{padx=clamp(x,70,W-70);if(type==='down')launch=true};
  this.update=dt=>{if(keys.ArrowLeft||keys.KeyA)padx=clamp(padx-460*dt,70,W-70);if(keys.ArrowRight||keys.KeyD)padx=clamp(padx+460*dt,70,W-70);
   if(!launch){ball.x=padx;ball.y=H-60;return}
   ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
   if(ball.x<ball.r){ball.x=ball.r;ball.vx*=-1;beep(400,.04)}if(ball.x>W-ball.r){ball.x=W-ball.r;ball.vx*=-1;beep(400,.04)}
   if(ball.y<ball.r){ball.y=ball.r;ball.vy*=-1;beep(400,.04)}
   const py=H-44;if(ball.vy>0&&ball.y>py-ball.r&&ball.y<py+10&&ball.x>padx-70&&ball.x<padx+70){ball.vy=-Math.abs(ball.vy);ball.vx=clamp((ball.x-padx)/70*320,-380,380);beep(600,.05,'square',.05,900)}
   if(ball.y>H+20){lives--;beep(160,.3,'sawtooth',.06,60);if(lives<=0){api.over('GAME OVER','Level '+lvl,'Score '+api.getScore());return}serve();return}
   for(const b of bricks){if(ball.x>b.x-ball.r&&ball.x<b.x+b.w+ball.r&&ball.y>b.y-ball.r&&ball.y<b.y+b.h+ball.r){
    const ox=Math.min(ball.x-(b.x-ball.r),(b.x+b.w+ball.r)-ball.x),oy=Math.min(ball.y-(b.y-ball.r),(b.y+b.h+ball.r)-ball.y);if(ox<oy)ball.vx*=-1;else ball.vy*=-1;
    b.hp--;api.add(10);beep(500+b.hp*120,.05,'square',.05,800);break}}
   bricks=bricks.filter(b=>b.hp>0);if(!bricks.length){lvl++;api.add(100);build();serve()}};
  this.render=g=>{for(const b of bricks){g.fillStyle=b.c;rnd(b.x,b.y,b.w,b.h,5);g.fill();if(b.hp>1){g.fillStyle='#fff6';g.fillRect(b.x+4,b.y+4,b.w-8,4)}}
   g.save();g.shadowColor='#fff';g.shadowBlur=14;g.fillStyle='#fff';rnd(padx-70,H-44,140,14,7);g.fill();g.beginPath();g.arc(ball.x,ball.y,ball.r,0,TAU);g.fill();g.restore();
   g.fillStyle='#8da0c0';g.font='700 15px system-ui';g.textAlign='left';g.fillText('Lives '+'●'.repeat(lives),20,H-16);g.textAlign='right';g.fillText('Level '+lvl,W-20,H-16);g.textAlign='left';
   if(!launch){g.fillStyle='#fff';g.font='700 16px system-ui';g.textAlign='center';g.fillText('Click or press → to launch',W/2,H-90);g.textAlign='left'}};
 }});

/* ---- 5. INVADERS: Void Invaders ---- */
reg({id:'invaders',name:'Void Invaders',genre:'Shooter',emoji:'👾',tag:'shooter',bg:'#06070f',
 desc:'Rows of aliens march down the screen. Blast them before they reach you.',hint:'← → or A/D to move, Space or click to shoot. Clear each wave.',
 thumb(g){g.fillStyle='#06070f';g.fillRect(0,0,900,560);g.fillStyle='#39e6c3';for(let r=0;r<3;r++)for(let c=0;c<8;c++){const x=120+c*90,y=90+r*70;g.fillRect(x-20,y-14,40,28);g.fillStyle='#06070f';g.fillRect(x-12,y-6,8,8);g.fillRect(x+4,y-6,8,8);g.fillStyle='#39e6c3'}g.fillStyle='#ffe14d';g.fillRect(430,470,40,22);g.fillRect(445,450,10,20)},
 make(api){let ship,bullets,ebul,mobs,dir,wave,lives,cool,moveT,waveDone=false,nextT=0;
  function build(){mobs=[];const rows=3+Math.min(3,Math.floor(wave/2)),cols=9;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)mobs.push({x:140+c*72,y:70+r*56,r,alive:true});dir=1;moveT=0}
  function reset(){ship={x:W/2};bullets=[];ebul=[];wave=1;lives=3;cool=0;waveDone=false;nextT=0;build();api.setScore(0)}
  this.start=reset;
  function shoot(){if(cool>0)return;cool=.28;bullets.push({x:ship.x,y:H-70});beep(900,.06,'square',.04,1400)}
  this.key=(c,d)=>{if(d&&c==='Space')shoot()};
  this.pointer=(x,y,type)=>{ship.x=clamp(x,30,W-30);if(type==='down')shoot()};
  this.update=dt=>{cool-=dt;if(keys.ArrowLeft||keys.KeyA)ship.x=clamp(ship.x-420*dt,30,W-30);if(keys.ArrowRight||keys.KeyD)ship.x=clamp(ship.x+420*dt,30,W-30);
   const live=mobs.filter(m=>m.alive);const spd=40+wave*8+(mobs.length-live.length)*3;moveT+=dt;let drop=false;
   for(const m of live){m.x+=dir*spd*dt;if(m.x>W-40||m.x<40)drop=true}
   if(drop){dir*=-1;for(const m of mobs)m.y+=24}
   for(const m of live)if(m.y>H-110){api.over('OVERRUN','Wave '+wave,'Score '+api.getScore());return}
   if(R()<dt*(.6+wave*.15)&&live.length){const m=live[ri(0,live.length-1)];ebul.push({x:m.x,y:m.y+16})}
   for(const b of bullets)b.y-=560*dt;for(const b of ebul)b.y+=320*dt;
   bullets=bullets.filter(b=>b.y>-10);ebul=ebul.filter(b=>b.y<H+10);
   for(const b of bullets)for(const m of live)if(m.alive&&Math.abs(b.x-m.x)<24&&Math.abs(b.y-m.y)<18){m.alive=false;b.y=-99;api.add(10+m.r*2);beep(300,.08,'square',.05,120);noise(.1,.08,1400,300)}
   for(const b of ebul)if(Math.abs(b.x-ship.x)<22&&b.y>H-74&&b.y<H-40){b.y=H+99;lives--;noise(.25,.14,500,90);if(lives<=0){api.over('DESTROYED','Wave '+wave,'Score '+api.getScore());return}}
   // One bonus per cleared wave. The next wave arrives after a short pause, so an empty screen never pays out twice.
    if(!waveDone&&!mobs.some(m=>m.alive)){waveDone=true;nextT=1;api.add(100)}
    else if(waveDone){nextT-=dt;if(nextT<=0){waveDone=false;wave++;build()}}};
  this.render=g=>{for(const m of mobs){if(!m.alive)continue;g.fillStyle=['#39e6c3','#ffe14d','#ff6ea0','#7b5cff','#4da6ff','#ffb24d'][m.r%6];g.fillRect(m.x-20,m.y-13,40,26);g.fillStyle='#06070f';g.fillRect(m.x-11,m.y-5,7,7);g.fillRect(m.x+4,m.y-5,7,7)}
   g.fillStyle='#ffe14d';g.fillRect(ship.x-20,H-60,40,20);g.fillRect(ship.x-6,H-76,12,18);
   g.fillStyle='#fff';for(const b of bullets)g.fillRect(b.x-2,b.y-10,4,14);g.fillStyle='#ff6b4d';for(const b of ebul)g.fillRect(b.x-2,b.y,4,12);
   g.fillStyle='#8da0c0';g.font='700 15px system-ui';g.textAlign='left';g.fillText('Lives '+'▲'.repeat(lives),20,28);g.textAlign='right';g.fillText('Wave '+wave,W-20,28);g.textAlign='left'};
 }});

/* ---- 6. FLAPPY: Jet Hopper ---- */
reg({id:'flappy',name:'Jet Hopper',genre:'Arcade',emoji:'🚀',tag:'arcade',bg:'#0b1226',
 desc:'Tap to thrust your jet through endless gates. One touch and it’s over.',hint:'Click, tap, or press Space to flap. Fly through the gaps.',
 thumb(g){g.fillStyle='#0b1226';g.fillRect(0,0,900,560);g.fillStyle='#39e6c3';for(const x of[260,480,700]){g.fillRect(x,0,70,170);g.fillRect(x,360,70,200)}g.fillStyle='#ffe14d';g.beginPath();g.arc(150,280,26,0,TAU);g.fill()},
 make(api){let y,vy,pipes,t,started;
  function reset(){y=H/2;vy=0;pipes=[];t=0;started=false;api.setScore(0);for(let i=0;i<3;i++)pipes.push({x:W+i*300,gap:rr(150,340),passed:false})}
  this.start=reset;
  function flap(){vy=-360;started=true;beep(700,.07,'square',.04,400)}
  this.key=(c,d)=>{if(d&&c==='Space')flap()};this.pointer=(x,yy,type)=>{if(type==='down')flap()};
  this.update=dt=>{if(!started){y=H/2+Math.sin(performance.now()/300)*14;return}t+=dt;vy+=1300*dt;y+=vy*dt;
   const spd=200+Math.min(160,api.getScore()*4);
   for(const p of pipes){p.x-=spd*dt;if(p.x<-80){p.x+=900;p.gap=rr(140,H-180);p.passed=false}
    if(!p.passed&&p.x+70<120){p.passed=true;api.add(1);beep(1000,.08,'sine',.04,1500)}
    if(120+22>p.x&&120-22<p.x+70&&(y-20<p.gap-70||y+20>p.gap+70)){dead();return}}
   if(y>H-20||y<20){dead()}};
  function dead(){noise(.3,.16,500,70);api.over('CRASHED','Gates '+api.getScore(),'Score '+api.getScore())}
  this.render=g=>{g.fillStyle='#132a52';for(let i=0;i<6;i++){g.globalAlpha=.4;g.fillRect((i*180-performance.now()/40%180),H-60,120,60)}g.globalAlpha=1;
   for(const p of pipes){g.fillStyle='#39e6c3';rnd(p.x,0,70,p.gap-70,8);g.fill();rnd(p.x,p.gap+70,70,H-(p.gap+70),8);g.fill();g.fillStyle='#2bbfa0';g.fillRect(p.x-4,p.gap-82,78,16);g.fillRect(p.x-4,p.gap+66,78,16)}
   g.save();g.translate(120,y);g.rotate(clamp(vy/600,-.5,.9));g.fillStyle='#ffe14d';g.beginPath();g.moveTo(22,0);g.lineTo(-16,-16);g.lineTo(-8,0);g.lineTo(-16,16);g.closePath();g.fill();g.fillStyle='#ff6b4d';if(started)g.fillRect(-28,-5,rr(6,16),10);g.restore();
   if(!started){g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='center';g.fillText('Click / Space to fly',W/2,120);g.textAlign='left'}};
 }});

/* ---- 7. 2048 ---- */
reg({id:'g2048',name:'2048',genre:'Puzzle',emoji:'🔢',tag:'puzzle',bg:'#0e1322',
 desc:'Slide the tiles, merge the numbers, and chase that elusive 2048.',hint:'Arrow keys / WASD or swipe to slide. Merge matching tiles.',
 thumb(g){g.fillStyle='#0e1322';g.fillRect(0,0,900,560);const vals=[2,4,8,0,16,32,64,128,0,256,512,1024,2,0,8,4];const cl=v=>v>=128?'#f2b179':v>=16?'#f59563':v>=4?'#ede0c8':'#cdc1b4';const s=120,ox=(900-4*s)/2,oy=(560-4*s)/2;for(let i=0;i<16;i++){const x=ox+(i%4)*s,y=oy+((i/4|0))*s,v=vals[i];g.fillStyle=v?cl(v):'#1a2235';rnd(x+6,y+6,s-12,s-12,8);g.fill();if(v){g.fillStyle='#3a2e22';g.font='900 36px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(v,x+s/2,y+s/2)}}},
 make(api){const N=4,S=120,OX=(W-N*S)/2,OY=(H-N*S)/2;let grid,won;
  function add(){const e=[];for(let i=0;i<16;i++)if(!grid[i])e.push(i);if(!e.length)return;grid[e[ri(0,e.length-1)]]=R()<.9?2:4}
  function reset(){grid=Array(16).fill(0);won=false;add();add();api.setScore(0)}
  this.start=reset;
  function slide(line){let a=line.filter(v=>v);for(let i=0;i<a.length-1;i++)if(a[i]===a[i+1]){a[i]*=2;api.add(a[i]);a.splice(i+1,1);if(a[i]===2048)won=true}while(a.length<N)a.push(0);return a}
  function move(dx,dy){const ng=grid.slice();let moved=false;
   for(let i=0;i<N;i++){let line=[];for(let j=0;j<N;j++){const x=dx?(dx>0?N-1-j:j):i,y=dy?(dy>0?N-1-j:j):i;line.push(grid[y*N+x])}
    const s=slide(line);for(let j=0;j<N;j++){const x=dx?(dx>0?N-1-j:j):i,y=dy?(dy>0?N-1-j:j):i;if(grid[y*N+x]!==s[j])moved=true;ng[y*N+x]=s[j]}}
   if(moved){grid=ng;add();beep(440,.05,'sine',.03,660);if(!grid.includes(0)&&!canMove())api.over('BOARD FULL','No moves left','Score '+api.getScore())}}
  function canMove(){for(let i=0;i<16;i++){if(!grid[i])return true;const x=i%4,y=i/4|0;if(x<3&&grid[i]===grid[i+1])return true;if(y<3&&grid[i]===grid[i+4])return true}return false}
  let sx,sy;this.pointer=(x,y,type)=>{if(type==='down'){sx=x;sy=y}if(type==='up'){const dx=x-sx,dy=y-sy;if(Math.hypot(dx,dy)<30)return;if(Math.abs(dx)>Math.abs(dy))move(Math.sign(dx),0);else move(0,Math.sign(dy))}};
  this.key=(c,d)=>{if(!d)return;if(c==='ArrowLeft'||c==='KeyA')move(-1,0);else if(c==='ArrowRight'||c==='KeyD')move(1,0);else if(c==='ArrowUp'||c==='KeyW')move(0,-1);else if(c==='ArrowDown'||c==='KeyS')move(0,1)};
  this.update=dt=>{};
  this.render=g=>{g.fillStyle='#141c30';rnd(OX-10,OY-10,N*S+20,N*S+20,12);g.fill();
   const col=v=>v>=1024?'#edc22e':v>=128?'#f2b179':v>=16?'#f59563':v>=4?'#ede0c8':'#cdc1b4';
   for(let i=0;i<16;i++){const x=OX+(i%4)*S,y=OY+((i/4|0))*S,v=grid[i];g.fillStyle=v?col(v):'#1c2642';rnd(x+6,y+6,S-12,S-12,8);g.fill();
    if(v){g.fillStyle=v<=4?'#3a2e22':'#fff';g.font='900 '+(v>=1000?30:38)+'px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(v,x+S/2,y+S/2)}}
   if(won){g.fillStyle='#39e6c3';g.font='800 20px system-ui';g.textAlign='center';g.fillText('2048! keep going',W/2,OY-24);g.textAlign='left'}};
 }});

/* ---- 8. STACKER ---- */
reg({id:'stack',name:'Stacker',genre:'Timing',emoji:'📦',tag:'arcade',bg:'#0a1020',
 desc:'Drop each slab dead-centre to build the tallest tower in town.',hint:'Click, tap or Space to drop the moving block. Overhang gets trimmed.',
 thumb(g){g.fillStyle='#0a1020';g.fillRect(0,0,900,560);const cs=['#39e6c3','#4da6ff','#7b5cff','#ff4d6d','#ffb24d'];for(let i=0;i<6;i++){g.fillStyle=cs[i%5];const w=260-i*18;g.fillRect(450-w/2+(i%2?20:-20),460-i*58,w,50)}},
 make(api){let stack,cur,dir,spd,h,over;
  function reset(){stack=[{x:W/2-130,w:260}];cur={x:0,w:260,dir:1};spd=260;h=0;over=false;api.setScore(0)}
  this.start=reset;
  const BH=42;
  function drop(){const top=stack[stack.length-1];const nx=cur.x,ov=Math.max(top.x,nx),ov2=Math.min(top.x+top.w,nx+cur.w),w=ov2-ov;
   if(w<=0){over=true;noise(.3,.14,500,70);api.over('TOPPLED','Height '+stack.length,'Score '+api.getScore());return}
   stack.push({x:ov,w});api.add(1);h++;spd=Math.min(560,spd+16);beep(500+h*14,.07,'square',.04,760);
   cur={x:(h%2?W-ov-w:ov)*0,w,dir:h%2?-1:1};cur.x=cur.dir>0?0:W-w}
  this.key=(c,d)=>{if(d&&c==='Space')drop()};this.pointer=(x,y,type)=>{if(type==='down')drop()};
  this.update=dt=>{if(over)return;cur.x+=cur.dir*spd*dt;if(cur.x<0){cur.x=0;cur.dir=1}if(cur.x+cur.w>W){cur.x=W-cur.w;cur.dir=-1}};
  this.render=g=>{const cs=['#39e6c3','#4da6ff','#7b5cff','#ff4d6d','#ffb24d','#ffe14d'];const baseY=H-40,view=Math.max(0,stack.length-9);
   stack.forEach((s,i)=>{if(i<view)return;const y=baseY-(i-view)*BH;g.fillStyle=cs[i%6];rnd(s.x,y,s.w,BH-3,5);g.fill()});
   const cy=baseY-(stack.length-view)*BH;g.fillStyle=cs[stack.length%6];rnd(cur.x,cy,cur.w,BH-3,5);g.fill();
   g.fillStyle='#8da0c0';g.font='700 15px system-ui';g.textAlign='center';g.fillText('Height '+stack.length,W/2,40);g.textAlign='left'};
 }});

/* ---- 9. MEMORY FLIP ---- */
reg({id:'memory',name:'Memory Flip',genre:'Cards',emoji:'🃏',tag:'puzzle',bg:'#0c1120',
 desc:'Flip cards two at a time and clear the board. Fewer moves, higher score.',hint:'Click two cards to find matching pairs. Match all to win.',
 thumb(g){g.fillStyle='#0c1120';g.fillRect(0,0,900,560);const s=130,ox=(900-5*s)/2,oy=(560-3*s)/2;for(let i=0;i<15;i++){const x=ox+(i%5)*s,y=oy+((i/5|0))*s;g.fillStyle=i%3===0?'#39e6c3':i%4===0?'#7b5cff':'#182236';rnd(x+8,y+8,s-16,s-16,10);g.fill()}},
 make(api){const sym=['🔥','⚡','🌟','🍀','💎','🎲','🚀','🎯'];let cards,first,busy,moves,matched,cols,rows,S,OX,OY;
  function reset(){const pairs=8;const d=[];for(let i=0;i<pairs;i++){d.push(i,i)}for(let i=d.length-1;i>0;i--){const j=ri(0,i);[d[i],d[j]]=[d[j],d[i]]}
   cols=4;rows=4;S=112;OX=(W-cols*S)/2;OY=(H-rows*S)/2;cards=d.map(v=>({v,up:false,done:false}));first=null;busy=0;moves=0;matched=0;api.setScore(0)}
  this.start=reset;
  this.update=dt=>{if(busy>0){busy-=dt;if(busy<=0){const[a,b]=flipped;if(cards[a].v===cards[b].v){cards[a].done=cards[b].done=true;matched++;beep(900,.1,'sine',.05,1300);if(matched===8){const sc=Math.max(50,1000-moves*40);api.setScore(sc);api.over('CLEARED!','Solved in '+moves+' moves','Score '+sc)}}else{cards[a].up=cards[b].up=false;beep(200,.1,'square',.04,120)}first=null;flipped=null}}};
  let flipped=null;
  this.pointer=(x,y,type)=>{if(type!=='down'||busy>0)return;const cx=Math.floor((x-OX)/S),cy=Math.floor((y-OY)/S);if(cx<0||cy<0||cx>=cols||cy>=rows)return;const i=cy*cols+cx;if(cards[i].up||cards[i].done)return;
   cards[i].up=true;beep(600,.05,'sine',.03,800);if(first===null){first=i}else{flipped=[first,i];moves++;busy=.6;api.setScore(Math.max(50,1000-moves*40))}};
  this.render=g=>{for(let i=0;i<cards.length;i++){const c=cards[i],x=OX+(i%cols)*S,y=OY+((i/cols|0))*S;if(c.done){g.globalAlpha=.3}
    g.fillStyle=c.up||c.done?'#1f2b48':'#182236';rnd(x+8,y+8,S-16,S-16,12);g.fill();g.strokeStyle=c.up?'#39e6c3':'#ffffff10';g.lineWidth=2;g.stroke();
    if(c.up||c.done){g.font='52px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(sym[c.v],x+S/2,y+S/2+4)}else{g.fillStyle='#2a3a5e';g.font='900 40px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('?',x+S/2,y+S/2+2)}g.globalAlpha=1}
   g.fillStyle='#8da0c0';g.font='700 15px system-ui';g.textAlign='center';g.fillText('Moves '+moves+'   Pairs '+matched+'/8',W/2,OY-18);g.textAlign='left'};
 }});

/* ---- 10. PONG ARENA ---- */
reg({id:'pong',name:'Pong Arena',genre:'Classic',emoji:'🏓',tag:'arcade',bg:'#07110e',
 desc:'You versus a sharp CPU. First to 7 takes the arena. Choose Easy, Medium or Hard.',hint:'Press 1 Easy · 2 Medium · 3 Hard, then Space to start. Move the mouse or ↑ ↓ to control your paddle.',
 thumb(g){g.fillStyle='#07110e';g.fillRect(0,0,900,560);g.strokeStyle='#ffffff30';g.lineWidth=4;g.setLineDash([16,16]);g.beginPath();g.moveTo(450,0);g.lineTo(450,560);g.stroke();g.setLineDash([]);g.fillStyle='#39e6c3';g.fillRect(40,220,16,120);g.fillStyle='#ff4d6d';g.fillRect(844,180,16,120);g.fillStyle='#fff';g.beginPath();g.arc(450,280,12,0,TAU);g.fill()},
 make(api){
  // difficulty: how fast the CPU paddle moves, how far off its aim can be, and how fast the ball starts
  const LEVELS={1:{name:'Easy',aiSpeed:200,aiErr:80,serve:260,speedUp:1.03},2:{name:'Medium',aiSpeed:300,aiErr:30,serve:340,speedUp:1.05},3:{name:'Hard',aiSpeed:440,aiErr:0,serve:380,speedUp:1.08}};
  const MAX_BALL=820;
  let level=2,py,ay,ball,ps,as,serve,aiAim;
  function newAim(){aiAim=(R()*2-1)*LEVELS[level].aiErr}
  function srv(dir){const s=LEVELS[level].serve;ball={x:W/2,y:H/2,vx:dir*s,vy:rr(-160,160)*(s/340)};serve=.6;newAim()}
  function reset(){py=H/2;ay=H/2;ps=0;as=0;srv(R()<.5?1:-1);api.setScore(0)}
  this.start=reset;
  // Difficulty can be changed only while the start/game-over screen is showing
  this.key=(c,d)=>{
    if(!d)return;
    const n={Digit1:1,Digit2:2,Digit3:3}[c];
    if(n&&$('ovl').style.display==='flex'){level=n;$('ovlHint').textContent='Difficulty: '+LEVELS[n].name+'. Press Space to start.';beep(600,.05,'sine',.04)}
  };
  this.pointer=(x,y)=>{py=clamp(y,60,H-60)};
  this.update=dt=>{
    const L=LEVELS[level];
    if(keys.ArrowUp||keys.KeyW)py=clamp(py-460*dt,60,H-60);
    if(keys.ArrowDown||keys.KeyS)py=clamp(py+460*dt,60,H-60);
    // CPU paddle chases the ball at its level's speed, with some aiming error on Easy
    ay+=clamp(ball.y+aiAim-ay,-L.aiSpeed*dt,L.aiSpeed*dt);ay=clamp(ay,60,H-60);
    if(serve>0){serve-=dt;return}
    ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
    if(ball.y<10){ball.y=10;ball.vy*=-1;beep(500,.04)}if(ball.y>H-10){ball.y=H-10;ball.vy*=-1;beep(500,.04)}
    if(ball.x<64&&ball.x>44&&Math.abs(ball.y-py)<64){ball.x=64;ball.vx=Math.min(MAX_BALL,Math.abs(ball.vx)*L.speedUp);ball.vy+=(ball.y-py)*3;beep(700,.05,'square',.05,1000)}
    if(ball.x>W-64&&ball.x<W-44&&Math.abs(ball.y-ay)<64){ball.x=W-64;ball.vx=-Math.min(MAX_BALL,Math.abs(ball.vx)*L.speedUp);ball.vy+=(ball.y-ay)*3;newAim();beep(700,.05,'square',.05,1000)}
    if(ball.x<0){as++;beep(200,.2,'sawtooth',.05,80);chk(-1)}if(ball.x>W){ps++;api.setScore(ps*100);beep(900,.15,'sine',.05,1300);chk(1)}
  };
  function chk(dir){if(ps>=7||as>=7){api.setScore(ps*100+(ps>as?500:0));api.over(ps>as?'YOU WIN! 🏆':'CPU WINS',ps+' – '+as,'Score '+api.getScore()+' · '+LEVELS[level].name)}else srv(dir)}
  this.render=g=>{g.strokeStyle='#ffffff20';g.lineWidth=4;g.setLineDash([16,18]);g.beginPath();g.moveTo(W/2,0);g.lineTo(W/2,H);g.stroke();g.setLineDash([]);
   g.fillStyle='#39e6c3';rnd(44,py-60,16,120,8);g.fill();g.fillStyle='#ff4d6d';rnd(W-60,ay-60,16,120,8);g.fill();
   g.save();g.shadowColor='#fff';g.shadowBlur=14;g.fillStyle='#fff';g.beginPath();g.arc(ball.x,ball.y,11,0,TAU);g.fill();g.restore();
   g.fillStyle='#ffffff30';g.font='900 70px system-ui';g.textAlign='center';g.fillText(ps,W/2-80,80);g.fillText(as,W/2+80,80);
   g.fillStyle='#8da0c0';g.font='700 14px system-ui';g.fillText(LEVELS[level].name,W/2,H-16);g.textAlign='left'};
 }});

/* ---- 11. BLOCK DROP (tetromino) ---- */
reg({id:'tetra',name:'Block Drop',genre:'Puzzle',emoji:'🟦',tag:'puzzle',bg:'#0a0e1c',
 desc:'The timeless falling-blocks puzzle. Clear lines, survive the speed-up.',hint:'← → move, ↑/W rotate, ↓ soft drop, Space hard drop.',
 thumb(g){g.fillStyle='#0a0e1c';g.fillRect(0,0,900,560);const s=40,ox=330,oy=40;g.strokeStyle='#ffffff10';for(let y=0;y<12;y++)for(let x=0;x<6;x++){g.strokeRect(ox+x*s,oy+y*s,s,s)}const cs=['#39e6c3','#ff4d6d','#ffb24d','#7b5cff'];const bl=[[2,9],[3,9],[2,10],[3,10],[0,11],[1,11],[2,11],[4,8],[4,9],[5,9]];bl.forEach((b,i)=>{g.fillStyle=cs[i%4];g.fillRect(ox+b[0]*s+2,oy+b[1]*s+2,s-4,s-4)})},
 make(api){const CW=10,CH=18,S=28,OX=(W-CW*S)/2,OY=(H-CH*S)/2;
  const P=[[[1,1,1,1]],[[1,1],[1,1]],[[0,1,0],[1,1,1]],[[1,0,0],[1,1,1]],[[0,0,1],[1,1,1]],[[0,1,1],[1,1,0]],[[1,1,0],[0,1,1]]];
  const CO=['#39e6c3','#ffe14d','#b06dff','#4da6ff','#ffb24d','#4dd97a','#ff4d6d'];
  let grid,piece,fall,drop,lines,level,over;
  function spawn(){const t=ri(0,6);piece={m:P[t].map(r=>r.slice()),c:t,x:3,y:0};if(hit(piece.x,piece.y,piece.m)){over=true;api.over('STACK OUT','Lines '+lines,'Score '+api.getScore())}}
  function reset(){grid=Array.from({length:CH},()=>Array(CW).fill(-1));lines=0;level=1;fall=0;drop=.6;over=false;spawn();api.setScore(0)}
  this.start=reset;
  function hit(x,y,m){for(let r=0;r<m.length;r++)for(let c=0;c<m[r].length;c++)if(m[r][c]){const gx=x+c,gy=y+r;if(gx<0||gx>=CW||gy>=CH||(gy>=0&&grid[gy][gx]>=0))return true}return false}
  function merge(){for(let r=0;r<piece.m.length;r++)for(let c=0;c<piece.m[r].length;c++)if(piece.m[r][c]&&piece.y+r>=0)grid[piece.y+r][piece.x+c]=piece.c;
   let cl=0;for(let y=CH-1;y>=0;y--)if(grid[y].every(v=>v>=0)){grid.splice(y,1);grid.unshift(Array(CW).fill(-1));cl++;y++}
   if(cl){lines+=cl;api.add([0,100,300,500,800][cl]);level=1+Math.floor(lines/10);drop=Math.max(.08,.6-level*.05);beep(600+cl*120,.12,'square',.05,900)}
   spawn()}
  function rot(){const m=piece.m,n=m[0].map((_,i)=>m.map(r=>r[i]).reverse());if(!hit(piece.x,piece.y,n))piece.m=n;else if(!hit(piece.x-1,piece.y,n)){piece.x--;piece.m=n}else if(!hit(piece.x+1,piece.y,n)){piece.x++;piece.m=n}}
  this.key=(c,d)=>{if(!d||over)return;if(c==='ArrowLeft'||c==='KeyA'){if(!hit(piece.x-1,piece.y,piece.m))piece.x--}
   else if(c==='ArrowRight'||c==='KeyD'){if(!hit(piece.x+1,piece.y,piece.m))piece.x++}
   else if(c==='ArrowUp'||c==='KeyW'){rot();beep(400,.04)}
   else if(c==='ArrowDown'||c==='KeyS'){if(!hit(piece.x,piece.y+1,piece.m)){piece.y++;api.add(1)}}
   else if(c==='Space'){while(!hit(piece.x,piece.y+1,piece.m)){piece.y++;api.add(2)}merge()}};
  this.update=dt=>{if(over)return;fall+=dt;const iv=(keys.ArrowDown||keys.KeyS)?drop*.1:drop;if(fall>=iv){fall=0;if(!hit(piece.x,piece.y+1,piece.m))piece.y++;else merge()}};
  this.render=g=>{g.fillStyle='#0c1424';rnd(OX-6,OY-6,CW*S+12,CH*S+12,8);g.fill();
   for(let y=0;y<CH;y++)for(let x=0;x<CW;x++){g.fillStyle=grid[y][x]>=0?CO[grid[y][x]]:'#111a2e';g.fillRect(OX+x*S+1,OY+y*S+1,S-2,S-2)}
   if(piece)for(let r=0;r<piece.m.length;r++)for(let c=0;c<piece.m[r].length;c++)if(piece.m[r][c]){g.fillStyle=CO[piece.c];g.fillRect(OX+(piece.x+c)*S+1,OY+(piece.y+r)*S+1,S-2,S-2)}
   g.fillStyle='#8da0c0';g.font='700 15px system-ui';g.textAlign='left';g.fillText('Lines '+lines,OX-6,OY-16);g.textAlign='right';g.fillText('Level '+level,OX+CW*S+6,OY-16);g.textAlign='left'};
 }});

/* ---- 12. DINO DASH runner ---- */
reg({id:'runner',name:'Dino Dash',genre:'Runner',emoji:'🦖',tag:'arcade',bg:'#0c1322',
 desc:'Sprint, jump the cacti, duck the drones. The night never ends.',hint:'Space / ↑ / click to jump, ↓ to duck. Outrun as long as you can.',
 thumb(g){g.fillStyle='#0c1322';g.fillRect(0,0,900,560);g.fillStyle='#1a2742';g.fillRect(0,440,900,120);g.fillStyle='#39e6c3';g.fillRect(140,360,60,80);g.fillStyle='#2bbf6a';for(const x of[520,640,760]){g.fillRect(x,390,24,50);g.fillRect(x-12,405,12,24);g.fillRect(x+24,405,12,24)}},
 make(api){let x,y,vy,duck,obs,spd,t,ground,dead;
  ground=H-120;
  function reset(){y=ground;vy=0;duck=false;obs=[];spd=360;t=0;dead=false;api.setScore(0)}
  this.start=reset;
  function jump(){if(y>=ground-1){vy=-680;beep(600,.08,'square',.04,900)}}
  this.key=(c,d)=>{if(c==='Space'||c==='ArrowUp'||c==='KeyW'){if(d)jump()}if(c==='ArrowDown'||c==='KeyS')duck=d};
  this.pointer=(x2,y2,type)=>{if(type==='down')jump()};
  this.update=dt=>{if(dead)return;t+=dt;spd=360+Math.min(360,t*14);api.setScore(t*10);
   vy+=2000*dt;y=Math.min(ground,y+vy*dt);
   if(!obs.length||obs[obs.length-1].x<W-rr(260,460))obs.push(R()<.35?{x:W+20,y:ground-120,w:46,h:30,air:true}:{x:W+20,y:ground-rr(40,64),w:rr(20,38),h:rr(40,64),air:false});
   for(const o of obs)o.x-=spd*dt;obs=obs.filter(o=>o.x>-60);
   const ph=duck&&y>=ground-1?22:46,pw=34,pyy=y-ph;
   for(const o of obs){if(60+pw>o.x&&60<o.x+o.w&&pyy+ph>o.y&&pyy<o.y+o.h){dead=true;noise(.3,.16,500,70);api.over('WIPEOUT','Distance '+Math.floor(t*10),'Score '+api.getScore());return}}};
  this.render=g=>{g.fillStyle='#16203a';g.fillRect(0,ground+14,W,H-ground);g.strokeStyle='#2a3a5e';g.lineWidth=3;const off=(performance.now()/5)%60;g.beginPath();for(let xx=-off;xx<W;xx+=60){g.moveTo(xx,ground+40);g.lineTo(xx+30,ground+40)}g.stroke();
   for(const o of obs){g.fillStyle=o.air?'#ff6ea0':'#2bbf6a';g.fillRect(o.x,o.y,o.w,o.h);if(o.air){g.fillStyle='#ffd23a';g.fillRect(o.x+8,o.y+10,8,8)}}
   const ph=duck&&y>=ground-1?22:46;g.fillStyle='#39e6c3';g.fillRect(60,y-ph,34,ph);g.fillStyle='#063';g.fillRect(84,y-ph+6,8,8);g.fillStyle='#39e6c3';g.fillRect(90,y-ph+ (duck?2:8),14,10);
   g.fillStyle='#8da0c0';g.font='700 15px system-ui';g.textAlign='right';g.fillText('m '+Math.floor(t*10),W-20,34);g.textAlign='left'};
 }});

/* ---- 13. MOLE MASH whack ---- */
reg({id:'whack',name:'Mole Mash',genre:'Reflex',emoji:'🔨',tag:'arcade',bg:'#0d1322',
 desc:'Bonk the glowing critters, dodge the bombs, beat the 30-second clock.',hint:'Click or tap the critters as they pop up. Avoid the red bombs!',
 thumb(g){g.fillStyle='#0d1322';g.fillRect(0,0,900,560);for(let r=0;r<3;r++)for(let c=0;c<4;c++){const x=150+c*170,y=130+r*140;g.fillStyle='#161f36';g.beginPath();g.ellipse(x,y+30,70,26,0,0,TAU);g.fill();if((r+c)%3===0){g.fillStyle='#39e6c3';g.beginPath();g.arc(x,y,42,Math.PI,0);g.fill()}}},
 make(api){const cols=4,rows=3;let holes,time,spawnT,hits;
  function reset(){holes=[];for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)holes.push({x:150+c*(600/3),y:140+r*140,up:0,t:0,bomb:false,hit:false});time=30;spawnT=0;hits=0;api.setScore(0)}
  this.start=reset;
  this.update=dt=>{time-=dt;if(time<=0){api.over("TIME!",'Bonked '+hits,'Score '+api.getScore());return}
   spawnT-=dt;if(spawnT<=0){spawnT=rr(.35,.8)-Math.min(.4,(30-time)*.012);const free=holes.filter(h=>h.up<=0);if(free.length){const h=free[ri(0,free.length-1)];h.up=.01;h.t=rr(.7,1.3);h.bomb=R()<.2;h.hit=false}}
   for(const h of holes)if(h.up>0){h.up+=dt;if(h.up>h.t)h.up=0}};
  this.pointer=(x,y,type)=>{if(type!=='down')return;for(const h of holes){if(h.up>0&&!h.hit&&Math.hypot(x-h.x,y-(h.y-10))<46){h.hit=true;h.up=0;if(h.bomb){api.add(-30);time=Math.max(0,time-3);noise(.3,.16,500,70)}else{hits++;api.add(25);beep(800,.08,'square',.05,1200)}return}}};
  this.render=g=>{for(const h of holes){g.fillStyle='#101831';g.beginPath();g.ellipse(h.x,h.y+34,66,24,0,0,TAU);g.fill();
    if(h.up>0){const pop=clamp(h.up/.12,0,1),yy=h.y+30-pop*56;g.save();g.beginPath();g.ellipse(h.x,h.y+30,60,22,0,0,TAU);g.clip();
     g.fillStyle=h.bomb?'#ff3b5c':'#39e6c3';g.beginPath();g.arc(h.x,yy,40,0,TAU);g.fill();g.fillStyle='#071018';g.beginPath();g.arc(h.x-13,yy-4,6,0,TAU);g.arc(h.x+13,yy-4,6,0,TAU);g.fill();
     if(h.bomb){g.fillStyle='#ffd23a';g.font='900 26px system-ui';g.textAlign='center';g.fillText('✦',h.x,yy+8)}g.restore()}}
   g.fillStyle='#8da0c0';g.font='800 18px system-ui';g.textAlign='center';g.fillStyle=time<6?'#ff4d6d':'#fff';g.fillText('⏱ '+Math.ceil(time)+'s',W/2,34);g.textAlign='left'};
 }});


/* ---- 15. DEAD WAVE (the 3D FPS, loaded in its own page) ---- */
reg({id:'deadwave',name:'Dead Wave',genre:'3D Zombie FPS',emoji:'🧟',tag:'shooter',bg:'#05070a',iframe:'deadwave.html',badge:'3D',
 desc:'Our flagship: a first-person zombie survival shooter with real guns, a sword and a knife.',
 thumb(g){g.fillStyle='#05070a';g.fillRect(0,0,900,560);g.fillStyle='#13351f';g.fillRect(0,330,900,230);for(let i=0;i<70;i++){g.fillStyle='#fff'+(i%3?'5':'2');g.fillRect(R()*900,R()*300,2,2)}
  for(const x of[250,470,690]){g.fillStyle='#3a7a3f';g.fillRect(x-22,250,44,90);g.fillStyle='#2c5e31';g.fillRect(x-30,280,18,50);g.fillRect(x+12,280,18,50);g.fillStyle='#ff2200';g.fillRect(x-10,268,8,6);g.fillRect(x+4,268,8,6)}
  g.fillStyle='#15171c';g.save();g.translate(640,470);g.rotate(-.2);g.fillRect(0,0,150,40);g.fillRect(120,-10,40,50);g.restore();g.fillStyle='#39e6c3';g.font='900 26px system-ui';g.textAlign='left';g.fillText('DEAD WAVE',40,70)}});

/* ---- 16. PREMIUM: Zombie Defense (tower defense with co-op, loaded in its own page) ---- */
reg({id:'td',name:'Zombie Defense',genre:'Tower Defense',emoji:'🧟',tag:'strategy',bg:'#07110d',iframe:'td.html',badge:'PRO',
 desc:'24 towers, 15 maps, bosses, evolutions and a 2-player co-op mode. Build your defense and hold the line.',
 thumb(g){g.fillStyle='#07110d';g.fillRect(0,0,900,560);g.fillStyle='#58a63b';g.fillRect(0,0,900,560);const path=[[0,320],[135,320],[210,190],[370,180],[455,315],[570,430],[900,430]];g.strokeStyle='#c49b63';g.lineWidth=52;g.lineJoin='round';g.beginPath();path.forEach((p,i)=>g[i?'lineTo':'moveTo'](p[0],p[1]));g.stroke();g.fillStyle='#2d8a46';for(const t of[[300,420],[520,220],[700,350]]){g.beginPath();g.arc(t[0],t[1],30,0,TAU);g.fill()}g.fillStyle='#b6ff56';g.font='900 28px system-ui';g.textAlign='left';g.fillText('ZOMBIE DEFENSE',40,60)}});

/* ---- 16b. PREMIUM: Adventure Quest (jobs, dungeons, prestige, loaded in its own page) ---- */
reg({id:'adventure',name:'Adventure Quest',genre:'Idle RPG',emoji:'⚔️',tag:'strategy',bg:'#121a2e',iframe:'adventure.html',badge:'PRO',
 desc:'Pick a job, earn money, raid dungeons, beat bosses and prestige for permanent bonuses.',
 thumb(g){g.fillStyle='#121a2e';g.fillRect(0,0,900,560);g.fillStyle='#39e6c3';g.font='900 44px system-ui';g.textAlign='center';g.fillText('⚔️  ADVENTURE QUEST',450,250);g.fillStyle='#8da0c0';g.font='600 22px system-ui';g.fillText('jobs · dungeons · bosses · prestige',450,300)}});

reg({id:'pitracer',name:'Pit Stop Racer',genre:'3D Racing',emoji:'🏁',tag:'arcade',bg:'#1b1f2a',iframe:'games3d/racer/index.html',badge:'3D',
 desc:'Three laps of arcade racing on three circuits. Drift the corners, use nitro, and pull into the pit box to repair damage.',
 thumb(g){g.fillStyle='#1b1f2a';g.fillRect(0,0,900,560);g.strokeStyle='#ffffff';g.lineWidth=22;g.beginPath();g.ellipse(450,290,300,190,0,0,TAU);g.stroke();g.strokeStyle='#ff7a1a';g.lineWidth=4;g.stroke();g.fillStyle='#ffd23a';g.fillRect(560,250,46,26);g.fillStyle='#fff';g.font='900 54px system-ui';g.textAlign='center';g.fillText('PIT STOP RACER',450,520)}});

reg({id:'heistnight',name:'Heist Night',genre:'3D Stealth',emoji:'🕶️',tag:'arcade',bg:'#070a12',iframe:'games3d/heist/index.html',badge:'3D',
 desc:'Rob a building at night without being seen. Dodge guards and dogs, cut lasers, pick locks and crack the vault.',
 thumb(g){g.fillStyle='#070a12';g.fillRect(0,0,900,560);g.fillStyle='#2a3140';for(let i=0;i<5;i++)for(let j=0;j<4;j++)g.fillRect(90+i*150,60+j*115,110,85);g.fillStyle='#ff3b3b';g.fillRect(420,250,160,4);g.fillStyle='#39e6c3';g.beginPath();g.moveTo(300,220);g.lineTo(480,140);g.lineTo(480,300);g.closePath();g.globalAlpha=.25;g.fill();g.globalAlpha=1;g.fillStyle='#fff';g.font='900 54px system-ui';g.textAlign='center';g.fillText('HEIST NIGHT',450,520)}});

reg({id:'skypatrol',name:'Sky Patrol',genre:'3D Dogfight',emoji:'✈️',tag:'arcade',bg:'#9fd3f2',iframe:'games3d/sky/index.html',badge:'3D',
 desc:'Fly a jet over an archipelago at war. Dogfight enemy jets, lock missiles, bomb-proof the cities, and fly the ring course.',
 thumb(g){g.fillStyle='#9fd3f2';g.fillRect(0,0,900,560);g.fillStyle='#1d5f9a';g.fillRect(0,330,900,230);g.fillStyle='#4f8a3d';g.beginPath();g.ellipse(300,330,220,70,0,0,TAU);g.fill();g.fillStyle='#fff';g.font='900 54px system-ui';g.textAlign='center';g.fillText('SKY PATROL',450,250);g.fillStyle='#3c7fd1';g.beginPath();g.moveTo(620,200);g.lineTo(720,220);g.lineTo(620,240);g.lineTo(600,220);g.closePath();g.fill()}});

reg({id:'dungeon',name:'Dungeon Descent',genre:'3D Roguelike',emoji:'🗡️',tag:'arcade',bg:'#050608',iframe:'games3d/dungeon/index.html',badge:'3D',
 desc:'First-person dungeon crawl. Explore fog-filled floors, fight monsters, loot gear and cast spells. Death is permanent: go as deep as you can.',
 thumb(g){g.fillStyle='#050608';g.fillRect(0,0,900,560);g.fillStyle='#2a2622';for(let i=0;i<6;i++)for(let j=0;j<4;j++){if((i+j)%3!==1)g.fillRect(60+i*140,50+j*120,120,100);}g.fillStyle='#ff8a2a';g.beginPath();g.arc(450,300,70,0,TAU);g.globalAlpha=.25;g.fill();g.globalAlpha=1;g.fillStyle='#ffb13b';g.fillRect(430,290,40,20);g.fillStyle='#fff';g.font='900 54px system-ui';g.textAlign='center';g.fillText('DUNGEON DESCENT',450,130);g.textAlign='start';}
});
reg({id:'tanksiege',name:'Tank Siege',genre:'3D Tank Campaign',emoji:'🪖',tag:'arcade',bg:'#2a3a20',iframe:'games3d/tanks/index.html',badge:'3D',
 desc:'Command a battle tank through six missions. Level enemy cities, silence artillery, and break the warlord\u2019s column. Aim with the mouse and use armour-piercing or smoke rounds.',
 thumb(g){g.fillStyle='#bcd6e8';g.fillRect(0,0,900,300);g.fillStyle='#5b7f3e';g.fillRect(0,300,900,260);g.fillStyle='#e8dcc0';for(let i=0;i<5;i++)g.fillRect(90+i*150,200,90,100);g.fillStyle='#ff8a4d';g.beginPath();g.arc(450,420,28,0,TAU);g.fill();g.fillStyle='#5c7a3a';g.fillRect(380,400,140,50);g.fillStyle='#fff';g.font='900 54px system-ui';g.textAlign='center';g.fillText('TANK SIEGE',450,130);g.textAlign='start';}
});
reg({id:'skatepark',name:'Skate Park',genre:'3D Skateboarding',emoji:'🛹',tag:'arcade',bg:'#bcd9ef',iframe:'games3d/skate/index.html',badge:'3D',
 desc:'Skateboard a 3D park. Ollie, flip, spin and kickflip off ramps, grind the rails, manual the plaza, and chain clean landings for a combo. Ninety seconds on the clock.',
 thumb(g){g.fillStyle='#bcd9ef';g.fillRect(0,0,900,330);g.fillStyle='#a9adb2';g.fillRect(0,330,900,230);g.fillStyle='#2b6cc4';g.beginPath();g.moveTo(120,330);g.quadraticCurveTo(220,150,330,330);g.fill();g.fillStyle='#f4a02a';g.fillRect(430,300,200,16);g.fillStyle='#1b1b1b';g.fillRect(430,316,200,4);g.fillStyle='#fff';g.font='900 54px system-ui';g.textAlign='center';g.fillText('SKATE PARK',450,130);g.textAlign='start';}
});
reg({id:'vicestreets',name:'Vice Streets',genre:'Open-World Crime',emoji:'🚗',tag:'shooter',bg:'#0b0f18',iframe:'vicestreets.html',badge:'PREMIUM',
 desc:'A 3D open city after dark. Steal cars, dodge police helicopters, take on contracts and build your fortune.',
 thumb(g){g.fillStyle='#3a4150';g.fillRect(0,0,900,560);g.fillStyle='#1d2233';for(let i=0;i<4;i++)for(let j=0;j<3;j++)g.fillRect(40+i*210,40+j*180,150,130);g.fillStyle='#ffd23a';g.fillRect(380,300,28,16);g.fillStyle='#e74c3c';g.fillRect(560,240,28,16);g.fillStyle='#2c4fd6';g.beginPath();g.arc(300,180,9,0,TAU);g.fill();g.fillStyle='#fff';g.font='900 46px system-ui';g.textAlign='center';g.fillText('VICE STREETS',450,520)}});

/* ---- 17. RACING: Night Circuit ---- */
reg({id:'racing',name:'Night Circuit',genre:'Racing',emoji:'🏎️',tag:'racing',bg:'#0a0e16',
 desc:'A floodlit oval time-attack. Bank the corners and bang out as many laps as you can in 60s.',hint:'↑ accelerate, ↓ brake/reverse, ← → steer. Stay on the tarmac — grass is slow!',
 thumb(g){g.fillStyle='#0a0e16';g.fillRect(0,0,900,560);g.fillStyle='#16221a';g.beginPath();g.ellipse(450,280,380,220,0,0,TAU);g.fill();g.fillStyle='#262b33';g.beginPath();g.ellipse(450,280,380,220,0,0,TAU);g.ellipse(450,280,200,95,0,0,TAU);g.fill('evenodd');g.strokeStyle='#39e6c3';g.setLineDash([20,20]);g.lineWidth=3;g.beginPath();g.ellipse(450,280,290,157,0,0,TAU);g.stroke();g.setLineDash([]);g.fillStyle='#ff4d6d';g.save();g.translate(450,437);g.fillRect(-14,-9,28,18);g.restore()},
 make(api){const cx=W/2,cy=H/2,ORX=380,ORY=220,IRX=200,IRY=95;
  let car,t,laps,nextCp,best,lapStart;const cps=[[cx+290,cy],[cx,cy+157],[cx-290,cy],[cx,cy-157]];
  function onTrack(x,y){const o=((x-cx)/ORX)**2+((y-cy)/ORY)**2,ii=((x-cx)/IRX)**2+((y-cy)/IRY)**2;return o<=1&&ii>=1}
  function reset(){car={x:cx,y:cy+(ORY+IRY)/2,a:0,sp:0};t=60;laps=0;nextCp=0;best=0;lapStart=0;api.setScore(0)}
  this.start=reset;
  this.update=dt=>{t-=dt;if(t<=0){api.over("CHEQUERED FLAG",'Laps '+laps,'Score '+api.getScore());return}
   const acc=(keys.ArrowUp||keys.KeyW)?240:0,brake=(keys.ArrowDown||keys.KeyS)?-180:0;car.sp+=(acc+brake)*dt;
   const grip=onTrack(car.x,car.y)?1:.35;car.sp*=Math.exp(-(grip>.5?1.1:5)*dt);car.sp=clamp(car.sp,-120,340*grip);
   const steer=((keys.ArrowRight||keys.KeyD)?1:0)-((keys.ArrowLeft||keys.KeyA)?1:0);car.a+=steer*2.4*dt*clamp(car.sp/120,-1,1);
   car.x+=Math.cos(car.a)*car.sp*dt;car.y+=Math.sin(car.a)*car.sp*dt;
   const cp=cps[nextCp];if(Math.hypot(car.x-cp[0],car.y-cp[1])<80){nextCp++;beep(700,.05,'sine',.04,1000);if(nextCp>=4){nextCp=0;laps++;api.setScore(laps*1000+Math.round(car.sp));const lt=60-t-lapStart;lapStart=60-t;if(!best||lt<best)best=lt;beep(1000,.15,'sine',.05,1500)}}};
  this.render=g=>{g.fillStyle='#10180f';g.fillRect(0,0,W,H);
   g.fillStyle='#262b33';g.beginPath();g.ellipse(cx,cy,ORX,ORY,0,0,TAU);g.ellipse(cx,cy,IRX,IRY,0,0,TAU);g.fill('evenodd');
   g.strokeStyle='#3a414c';g.lineWidth=4;g.beginPath();g.ellipse(cx,cy,ORX,ORY,0,0,TAU);g.stroke();g.beginPath();g.ellipse(cx,cy,IRX,IRY,0,0,TAU);g.stroke();
   g.strokeStyle='#ffffff30';g.setLineDash([18,22]);g.lineWidth=2;g.beginPath();g.ellipse(cx,cy,(ORX+IRX)/2,(ORY+IRY)/2,0,0,TAU);g.stroke();g.setLineDash([]);
   g.save();g.translate(cx,cy+(ORY+IRY)/2);g.fillStyle='#fff';for(let i=0;i<6;i++){g.fillStyle=i%2?'#fff':'#222';g.fillRect(-30+i*10,-3,10,6)}g.restore();
   const cp=cps[nextCp];g.strokeStyle='#39e6c3';g.lineWidth=3;g.globalAlpha=.5+.3*Math.sin(performance.now()/150);g.beginPath();g.arc(cp[0],cp[1],30,0,TAU);g.stroke();g.globalAlpha=1;
   g.save();g.translate(car.x,car.y);g.rotate(car.a);g.fillStyle='#ff4d6d';rnd(-16,-10,32,20,4);g.fill();g.fillStyle='#0a0e16';g.fillRect(2,-7,8,14);g.fillStyle='#ffe14d';g.fillRect(14,-8,4,4);g.fillRect(14,4,4,4);g.restore();
   g.fillStyle='#0a0f1c';g.fillRect(0,0,W,34);g.fillStyle='#fff';g.font='800 16px system-ui';g.textAlign='left';g.fillText('Lap '+laps,16,24);g.fillStyle=t<10?'#ff4d6d':'#9fe6c0';g.fillText('⏱ '+Math.ceil(t)+'s',110,24);g.fillStyle='#ffd23a';g.fillText('Speed '+Math.abs(Math.round(car.sp)),210,24);if(best)g.fillText('Best lap '+best.toFixed(1)+'s',360,24);g.textAlign='left'};
 }});

/* ---- 18. FIGHTING (2P local): Duel ---- */
reg({id:'fight',name:'Duel',genre:'2-Player Fighting',emoji:'🥊',tag:'2player',bg:'#120a14',
 desc:'Two fighters, one keyboard. Punch, kick, block and jump — first to win 2 rounds takes it.',hint:'P1: A/D move, W jump, S block, F punch, G kick.  P2: ◄ ► move, ▲ jump, ▼ block, , punch, . kick.',
 thumb(g){g.fillStyle='#120a14';g.fillRect(0,0,900,560);g.fillStyle='#241528';g.fillRect(0,420,900,140);g.fillStyle='#39e6c3';g.fillRect(250,300,46,120);g.fillRect(238,290,70,24);g.fillStyle='#ff4d6d';g.fillRect(600,300,46,120);g.fillRect(590,290,70,24);g.fillStyle='#ffe14d';g.fillRect(296,330,60,14)},
 make(api){const FLOOR=430,GW=46,GH=120;
  let p1,p2,round,w1,w2,msg,msgT;
  function mk(x,face,col){return{x,y:FLOOR,vy:0,face,col,hp:100,atk:0,atkT:0,block:false,hitDone:false}}
  function newRound(){p1=mk(260,1,'#39e6c3');p2=mk(600,-1,'#ff4d6d');msg='ROUND '+round;msgT=1.2}
  function reset(){round=1;w1=w2=0;newRound();api.setScore(0)}
  this.start=reset;
  function attack(p,kick){if(p.atkT>0||p.y<FLOOR)return;p.atk=kick?2:1;p.atkT=kick?.34:.22;p.hitDone=false;beep(kick?300:500,.06,'square',.04,kick?160:260)}
  this.key=(c,d)=>{if(!d||!running)return;if(c==='KeyF')attack(p1,0);if(c==='KeyG')attack(p1,1);if(c==='KeyW'&&p1.y>=FLOOR)p1.vy=-560;
   if(c==='Comma')attack(p2,0);if(c==='Period')attack(p2,1);if(c==='ArrowUp'&&p2.y>=FLOOR)p2.vy=-560};
  function step(p,o,dt,L,Rk,blockK){p.block=keys[blockK]&&p.y>=FLOOR;const sp=p.block?0:200;
   if(keys[L])p.x-=sp*dt;if(keys[Rk])p.x+=sp*dt;p.x=clamp(p.x,30,W-30-GW);p.face=o.x>p.x?1:-1;
   p.vy+=1800*dt;p.y=Math.min(FLOOR,p.y+p.vy*dt);if(p.y>=FLOOR)p.vy=0;
   if(p.atkT>0){p.atkT-=dt;const prog=1-p.atkT/(p.atk===2?.34:.22);if(!p.hitDone&&prog>.35&&prog<.7){const reach=p.atk===2?78:58,hx=p.x+GW/2+p.face*(GW/2+reach/2);
     if(Math.abs(hx-(o.x+GW/2))<reach/2+GW/2&&Math.abs(p.y-o.y)<GH){p.hitDone=true;const dmg=(p.atk===2?14:9)*(o.block?.2:1);o.hp-=dmg;o.x+=p.face*(o.block?6:22);o.x=clamp(o.x,30,W-30-GW);
      beep(o.block?700:160,.1,o.block?'square':'sawtooth',.05,o.block?1000:80);if(!o.block)shakeF=.2}}}}
  let shakeF=0;
  this.update=dt=>{if(msgT>0){msgT-=dt;if(round>99)return}shakeF=Math.max(0,shakeF-dt*3);
   if(msgT<=0){step(p1,p2,dt,'KeyA','KeyD','KeyS');step(p2,p1,dt,'ArrowLeft','ArrowRight','ArrowDown')}
   if((p1.hp<=0||p2.hp<=0)&&msgT<=0){if(p1.hp<=0)w2++;else w1++;
    if(w1>=2||w2>=2){const win=w1>=2?'PLAYER 1':'PLAYER 2';api.setScore(w1>w2?100:50);api.over(win+' WINS! 🏆',w1+' – '+w2,'Rematch?')}
    else{round++;newRound()}}};
  this.render=g=>{const sx=shakeF?rr(-5,5):0;g.save();g.translate(sx,0);
   g.fillStyle='#1b1020';g.fillRect(0,0,W,H);g.fillStyle='#2a1830';g.fillRect(0,FLOOR+GH-10,W,H);
   g.strokeStyle='#3a2342';g.lineWidth=2;for(let x=0;x<W;x+=40){g.beginPath();g.moveTo(x,FLOOR+GH-10);g.lineTo(x,H);g.stroke()}
   for(const p of[p1,p2]){g.fillStyle=p.col;rnd(p.x,p.y,GW,GH,6);g.fill();g.fillStyle='#0008';g.fillRect(p.x+(p.face>0?28:8),p.y+18,10,8);
    if(p.block){g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(p.x+GW/2,p.y+GH/2,GW,-.9,.9*p.face>0?.9:.9);g.stroke();g.strokeRect(p.x-4,p.y-4,GW+8,GH+8)}
    if(p.atkT>0){const reach=p.atk===2?78:58,prog=1-p.atkT/(p.atk===2?.34:.22),ext=Math.sin(prog*Math.PI)*reach;g.fillStyle=p.atk===2?'#ffb24d':'#ffe14d';const ay=p.atk===2?p.y+GH-30:p.y+28;g.fillRect(p.face>0?p.x+GW:p.x-ext,ay,ext,14)}}
   g.restore();
   // health bars
   for(const[p,x,dir]of[[p1,30,1],[p2,W-30,-1]]){g.fillStyle='#300';g.fillRect(dir>0?x:x-360,20,360,22);g.fillStyle=p.col;const w=360*clamp(p.hp/100,0,1);g.fillRect(dir>0?x:x-w,20,w,22)}
   g.fillStyle='#fff';g.font='800 16px system-ui';g.textAlign='left';g.fillText('P1  ●'.repeat(1)+' '+w1,30,58);g.textAlign='right';g.fillText(w2+' P2',W-30,58);g.textAlign='center';
   if(msgT>0){g.fillStyle='#fff';g.font='900 44px system-ui';g.fillText(msg,W/2,H/2)}g.textAlign='left'};
 }});

/* ---- 19. TRON (2P local): Light Cycles ---- */
reg({id:'tron',name:'Light Cycles',genre:'2-Player',emoji:'🏍️',tag:'2player',bg:'#05080f',
 desc:'Two bikes leave walls of light. Box your rival in without crashing. First to 5 wins.',hint:'P1 steers with W A S D, P2 with the arrow keys. Don’t hit any trail or the wall!',
 thumb(g){g.fillStyle='#05080f';g.fillRect(0,0,900,560);g.strokeStyle='#39e6c3';g.lineWidth=5;g.beginPath();g.moveTo(120,420);g.lineTo(120,200);g.lineTo(400,200);g.lineTo(400,340);g.stroke();g.strokeStyle='#ff4d6d';g.beginPath();g.moveTo(780,140);g.lineTo(780,360);g.lineTo(520,360);g.lineTo(520,240);g.stroke();g.fillStyle='#39e6c3';g.fillRect(392,332,16,16);g.fillStyle='#ff4d6d';g.fillRect(512,232,16,16)},
 make(api){const GS=12,CW=Math.floor(W/GS),CH=Math.floor((H-40)/GS),OY=40;
  let grid,p1,p2,acc,speed,msg,msgT,w1,w2;
  function newRound(){grid=new Int8Array(CW*CH);p1={x:8,y:(CH/2|0),dx:1,dy:0,alive:true};p2={x:CW-9,y:(CH/2|0),dx:-1,dy:0,alive:true};acc=0;speed=16;msg='';msgT=.8}
  function reset(){w1=w2=0;newRound();api.setScore(0)}
  this.start=reset;
  this.key=(c,d)=>{if(!d)return;const t={KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]}[c];if(t&&(t[0]!==-p1.dx||t[1]!==-p1.dy)){p1.dx=t[0];p1.dy=t[1]}
   const u={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[c];if(u&&(u[0]!==-p2.dx||u[1]!==-p2.dy)){p2.dx=u[0];p2.dy=u[1]}};
  function mv(p){const nx=p.x+p.dx,ny=p.y+p.dy;if(nx<0||ny<0||nx>=CW||ny>=CH||grid[ny*CW+nx]){p.alive=false;return}p.x=nx;p.y=ny;grid[ny*CW+nx]=p===p1?1:2}
  this.update=dt=>{if(msgT>0){msgT-=dt;return}acc+=dt;const iv=1/speed;if(acc<iv)return;acc-=iv;speed=Math.min(34,speed+.03);
   grid[p1.y*CW+p1.x]=1;grid[p2.y*CW+p2.x]=2;mv(p1);mv(p2);
   if(p1.x===p2.x&&p1.y===p2.y){p1.alive=p2.alive=false}
   if(!p1.alive||!p2.alive){let m;if(p1.alive&&!p2.alive){w1++;m='PLAYER 1 SCORES'}else if(p2.alive&&!p1.alive){w2++;m='PLAYER 2 SCORES'}else m='DRAW';
    beep(200,.2,'sawtooth',.06,80);api.setScore(Math.max(w1,w2)*100);
    if(w1>=5||w2>=5){api.over((w1>=5?'PLAYER 1':'PLAYER 2')+' WINS! 🏆',w1+' – '+w2,'Rematch?')}else{const keep=grid;newRound();msg=m+'   '+w1+' – '+w2;msgT=1.4}}};
  this.render=g=>{g.fillStyle='#0a0f1c';g.fillRect(0,0,W,36);g.fillStyle='#39e6c3';g.font='800 16px system-ui';g.textAlign='left';g.fillText('P1  '+w1,20,24);g.fillStyle='#ff4d6d';g.textAlign='right';g.fillText(w2+'  P2',W-20,24);g.textAlign='left';
   g.strokeStyle='#1a2740';g.lineWidth=2;g.strokeRect(1,OY+1,CW*GS-2,CH*GS-2);
   for(let i=0;i<grid.length;i++)if(grid[i]){g.fillStyle=grid[i]===1?'#1d7a6b':'#8a2436';g.fillRect((i%CW)*GS,OY+((i/CW|0))*GS,GS-1,GS-1)}
   for(const[p,c]of[[p1,'#39e6c3'],[p2,'#ff4d6d']])if(p.alive){g.save();g.shadowColor=c;g.shadowBlur=12;g.fillStyle=c;g.fillRect(p.x*GS-1,OY+p.y*GS-1,GS+1,GS+1);g.restore()}
   if(msgT>0&&msg){g.fillStyle='#fff';g.font='900 32px system-ui';g.textAlign='center';g.fillText(msg,W/2,H/2);g.textAlign='left'}};
 }});

/* ---- 20. CREATE: Pixel Paint ---- */
reg({id:'paint',name:'Pixel Paint',genre:'Creative',emoji:'🎨',tag:'create',bg:'#11141c',tool:true,
 desc:'A little paint studio — pick a colour, choose a brush and doodle away.',hint:'Click and drag on the canvas to paint. Pick colours and brush size from the bar. 🗑 clears.',
 thumb(g){g.fillStyle='#11141c';g.fillRect(0,0,900,560);const cs=['#ff4d6d','#ffb24d','#ffe14d','#39e6c3','#4da6ff','#b06dff'];cs.forEach((c,i)=>{g.fillStyle=c;g.beginPath();g.arc(160+i*110,180,40,0,TAU);g.fill()});g.strokeStyle='#fff';g.lineWidth=14;g.lineCap='round';g.beginPath();g.moveTo(200,400);g.bezierCurveTo(350,320,520,470,700,380);g.stroke()},
 make(api){const buf=document.createElement('canvas');buf.width=W;buf.height=H;const bg=buf.getContext('2d');
  const pal=['#ffffff','#111318','#ff4d6d','#ff8a3d','#ffe14d','#4dd97a','#39e6c3','#4da6ff','#b06dff','#ff6ea0','#a9754b','#8da0c0'];
  const sizes=[4,10,20,38];let color,size,down,lx,ly,BAR;BAR=56;
  function reset(){bg.clearRect(0,0,W,H);bg.fillStyle='#161a24';bg.fillRect(0,0,W,H);color='#39e6c3';size=10;down=false}
  this.start=reset;
  function paintAt(x,y){api.add(1);bg.strokeStyle=color;bg.fillStyle=color;bg.lineWidth=size;bg.lineCap='round';bg.lineJoin='round';if(lx!=null){bg.beginPath();bg.moveTo(lx,ly);bg.lineTo(x,y);bg.stroke()}bg.beginPath();bg.arc(x,y,size/2,0,TAU);bg.fill();lx=x;ly=y}
  this.pointer=(x,y,type)=>{if(type==='down'){if(y<BAR){const sw=Math.floor(x/(W/(pal.length+sizes.length+1)));const unit=W/(pal.length+sizes.length+1);if(x<pal.length*unit){color=pal[Math.floor(x/unit)];beep(600,.03,'sine',.03)}else if(x<(pal.length+sizes.length)*unit){size=sizes[Math.floor((x-pal.length*unit)/unit)];beep(500,.03,'sine',.03)}else{reset();beep(300,.1,'square',.03,120)}return}down=true;lx=null;paintAt(x,y)}
   else if(type==='move'){if(down&&y>BAR)paintAt(x,y)}else{down=false;lx=null}};
  this.update=dt=>{};
  this.render=g=>{g.drawImage(buf,0,0);
   const unit=W/(pal.length+sizes.length+1);g.fillStyle='#0c0f18';g.fillRect(0,0,W,BAR);
   pal.forEach((c,i)=>{g.fillStyle=c;rnd(i*unit+6,8,unit-12,BAR-16,6);g.fill();if(c===color){g.strokeStyle='#fff';g.lineWidth=3;g.stroke()}});
   sizes.forEach((s,i)=>{const x=(pal.length+i)*unit;g.fillStyle=s===size?'#39e6c3':'#2a3350';g.beginPath();g.arc(x+unit/2,BAR/2,s/2+3,0,TAU);g.fill()});
   const cx=(pal.length+sizes.length)*unit+unit/2;g.fillStyle='#2a3350';rnd(cx-unit/2+6,8,unit-12,BAR-16,6);g.fill();g.fillStyle='#fff';g.font='22px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('🗑',cx,BAR/2);g.textAlign='left';g.textBaseline='alphabetic'};
 }});

/* ---- 21. CREATE: Beat Maker ---- */
reg({id:'beat',name:'Beat Maker',genre:'Music Toy',emoji:'🎵',tag:'create',bg:'#0c0f1e',tool:true,
 desc:'A 16-step drum machine. Tap cells to build a loop and hit play — make it groove.',hint:'Click cells to toggle beats. ▶ plays the loop, ■ stops, ⟳ clears. Drag the tempo slider.',
 thumb(g){g.fillStyle='#0c0f1e';g.fillRect(0,0,900,560);const cs=['#ff4d6d','#ffb24d','#39e6c3','#7b5cff'];for(let r=0;r<4;r++)for(let c=0;c<16;c++){g.fillStyle=(c%4===0)?(r+c)%3?'#1a2238':cs[r]:((r*5+c*3)%4===0?cs[r]:'#161d31');g.fillRect(120+c*44,150+r*70,38,56)}},
 make(api){const rows=[['Kick','#ff4d6d'],['Snare','#ffb24d'],['Hat','#39e6c3'],['Tom','#7b5cff'],['Clap','#ff6ea0']],N=16;
  let grid,playing,step,acc,bpm,OX,OY,CW2,CH2;OX=130;OY=120;CW2=44;CH2=62;
  function reset(){grid=rows.map(()=>new Array(N).fill(false));playing=false;step=0;acc=0;bpm=120}
  this.start=reset;
  function sound(r){if(r===0){noise(.18,.5,200,40);beep(80,.18,'sine',.3,40)}else if(r===1){noise(.16,.4,2000,400,'bandpass')}else if(r===2){noise(.05,.25,9000,6000,'highpass')}else if(r===3){beep(180,.18,'sine',.25,90)}else{noise(.1,.4,1600,900,'bandpass')}}
  this.pointer=(x,y,type)=>{if(type!=='down')return;
   // transport
   if(y>H-70){if(x<90){playing=!playing;step=0;acc=0;beep(600,.05,'sine',.04)}else if(x<170){playing=false;step=0}else if(x<250){reset()}
    else if(x>300&&x<760){bpm=Math.round(60+(x-300)/460*180)}return}
   const c=Math.floor((x-OX)/CW2),r=Math.floor((y-OY)/CH2);if(r>=0&&r<rows.length&&c>=0&&c<N){grid[r][c]=!grid[r][c];if(grid[r][c]){sound(r);api.add(10)}}};
  this.update=dt=>{if(!playing)return;acc+=dt;const iv=60/bpm/4;if(acc>=iv){acc-=iv;step=(step+1)%N;for(let r=0;r<rows.length;r++)if(grid[r][step])sound(r)}};
  this.render=g=>{g.fillStyle='#e8ecf5';g.font='800 15px system-ui';g.textAlign='left';
   rows.forEach((row,r)=>{g.fillStyle='#9fb0cc';g.fillText(row[0],OX-95,OY+r*CH2+36);
    for(let c=0;c<N;c++){const on=grid[r][c],hl=playing&&c===step;g.fillStyle=on?row[1]:(c%4===0?'#1a2238':'#131a2c');rnd(OX+c*CW2+3,OY+r*CH2+3,CW2-6,CH2-6,6);g.fill();if(hl){g.strokeStyle='#fff';g.lineWidth=2;g.stroke()}}});
   // transport bar
   g.fillStyle='#0c0f18';g.fillRect(0,H-70,W,70);
   const btn=(x,w,t,c)=>{g.fillStyle=c||'#182238';rnd(x,H-56,w,40,8);g.fill();g.fillStyle='#fff';g.font='20px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(t,x+w/2,H-35);g.textAlign='left';g.textBaseline='alphabetic'};
   btn(14,66,playing?'⏸':'▶',playing?'#2bbf6a':'#182238');btn(90,66,'■');btn(166,66,'⟳');
   g.fillStyle='#2a3350';rnd(300,H-42,460,12,6);g.fill();g.fillStyle='#39e6c3';const hx=300+(bpm-60)/180*460;g.beginPath();g.arc(hx,H-36,10,0,TAU);g.fill();g.fillStyle='#9fb0cc';g.font='700 14px system-ui';g.fillText(bpm+' BPM',770,H-31)};
 }});

/* ---- 22. CREATE: Sand Box ---- */
reg({id:'sand',name:'Sand Box',genre:'Physics Toy',emoji:'⏳',tag:'create',bg:'#0a0a12',tool:true,
 desc:'Pour sand, water, and firework-dust and watch it tumble and settle. Pure fidget fuel.',hint:'Click and drag to drop material. Pick sand / water / stone / spark from the bar. 🗑 clears.',
 thumb(g){g.fillStyle='#0a0a12';g.fillRect(0,0,900,560);for(let i=0;i<1600;i++){const c=['#e8c86a','#4da6ff','#8d94a3'][i%3];g.fillStyle=c;g.fillRect(120+R()*660,120+R()*380,6,6)}},
 make(api){const S=5,GW=Math.floor(W/S),GH=Math.floor((H-46)/S),OY=46;
  const EMPTY=0,SAND=1,WATER=2,STONE=3,SPARK=4;const col={1:'#e4c36a',2:'#4aa0ff',3:'#7d8494',4:'#ff6a3d'};
  let grid,mat,down,BAR;BAR=46;const mats=[[SAND,'Sand','#e4c36a'],[WATER,'Water','#4aa0ff'],[STONE,'Stone','#7d8494'],[SPARK,'Spark','#ff6a3d']];
  function reset(){grid=new Uint8Array(GW*GH);mat=SAND;down=false}
  this.start=reset;
  function drop(x,y){api.add(1);const gx=Math.floor(x/S),gy=Math.floor((y-OY)/S);for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){const X=gx+i,Y=gy+j;if(X>=0&&Y>=0&&X<GW&&Y<GH&&R()<.5){if(mat===EMPTY)grid[Y*GW+X]=0;else if(!grid[Y*GW+X]||mat===EMPTY)grid[Y*GW+X]=mat}}}
  this.pointer=(x,y,type)=>{if(type==='down'){if(y<BAR){const u=W/(mats.length+1);const i=Math.floor(x/u);if(i<mats.length){mat=mats[i][0];beep(500,.03,'sine',.03)}else reset();return}down=true;drop(x,y)}else if(type==='move'){if(down&&y>BAR)drop(x,y)}else down=false};
  this.update=dt=>{// simulate bottom-up
   for(let y=GH-2;y>=0;y--){const l2r=R()<.5;for(let k=0;k<GW;k++){const x=l2r?k:GW-1-k,i=y*GW+x,v=grid[i];if(!v||v===STONE)continue;const b=(y+1)*GW+x;
    if(v===SPARK){if(R()<.04){grid[i]=0;continue}}
    if(!grid[b]){grid[b]=v;grid[i]=0}
    else if(v===WATER&&grid[b]===SAND){grid[b]=WATER;grid[i]=SAND}
    else{const dir=R()<.5?-1:1,dl=(y+1)*GW+(x+dir);if(x+dir>=0&&x+dir<GW&&!grid[dl]){grid[dl]=v;grid[i]=0}
     else if(v===WATER){const sl=y*GW+(x+dir);if(x+dir>=0&&x+dir<GW&&!grid[sl]){grid[sl]=v;grid[i]=0}}}}}};
  this.render=g=>{g.fillStyle='#07070e';g.fillRect(0,BAR,W,H-BAR);
   for(let i=0;i<grid.length;i++){const v=grid[i];if(v){g.fillStyle=col[v];g.fillRect((i%GW)*S,OY+((i/GW|0))*S,S,S)}}
   const u=W/(mats.length+1);g.fillStyle='#0c0f18';g.fillRect(0,0,W,BAR);
   mats.forEach((m,i)=>{g.fillStyle=m[2];rnd(i*u+6,8,u-12,BAR-16,6);g.fill();g.fillStyle=m[0]===mat?'#fff':'#0008';g.font='700 14px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(m[1],i*u+u/2,BAR/2);if(m[0]===mat){g.strokeStyle='#fff';g.lineWidth=2;g.strokeRect(i*u+6,8,u-12,BAR-16)}});
   g.fillStyle='#2a3350';rnd(mats.length*u+6,8,u-12,BAR-16,6);g.fill();g.fillStyle='#fff';g.font='20px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('🗑',mats.length*u+u/2,BAR/2);g.textAlign='left';g.textBaseline='alphabetic'};
 }});

/* ---- 23. TRIVIA: Brain Blitz ---- */
reg({id:'quiz',name:'Brain Blitz',genre:'Trivia',emoji:'🧠',tag:'brain',bg:'#0b1020',
 desc:'Fast-fire general-knowledge trivia. Answer before the timer drains for bonus points.',hint:'Click the answer you think is right. Faster answers score more. One wrong ends the run.',
 thumb(g){g.fillStyle='#0b1020';g.fillRect(0,0,900,560);g.fillStyle='#39e6c3';g.font='900 120px system-ui';g.textAlign='center';g.fillText('?',450,250);const cs=['#ff4d6d','#ffb24d','#39e6c3','#4da6ff'];for(let i=0;i<4;i++){g.fillStyle=cs[i];rnd(140+(i%2)*340,330+(i>1?90:0),300,70,12);g.fill()}},
 make(api){const BANK=[
   ['What planet is known as the Red Planet?',['Mars','Venus','Jupiter','Mercury'],0],
   ['How many continents are there on Earth?',['7','5','6','8'],0],
   ['What is the largest mammal?',['Blue whale','Elephant','Giraffe','Orca'],0],
   ['Which language has the most native speakers?',['Mandarin Chinese','English','Spanish','Hindi'],0],
   ['What gas do plants mainly absorb?',['Carbon dioxide','Oxygen','Nitrogen','Helium'],0],
   ['How many sides does a hexagon have?',['6','5','7','8'],0],
   ['What is the hardest natural substance?',['Diamond','Gold','Iron','Quartz'],0],
   ['Which ocean is the largest?',['Pacific','Atlantic','Indian','Arctic'],0],
   ['What is H2O commonly known as?',['Water','Salt','Oxygen','Hydrogen'],0],
   ['Who painted the Mona Lisa?',['Leonardo da Vinci','Picasso','Van Gogh','Michelangelo'],0],
   ['How many legs does a spider have?',['8','6','10','4'],0],
   ['What is the smallest prime number?',['2','1','3','0'],0],
   ['Which planet is closest to the Sun?',['Mercury','Venus','Earth','Mars'],0],
   ['What do bees collect from flowers?',['Nectar','Water','Seeds','Pollenade'],0],
   ['How many minutes are in an hour?',['60','30','100','90'],0],
   ['What is the capital of Japan?',['Tokyo','Kyoto','Osaka','Seoul'],0],
   ['Which is a programming language?',['Python','Cobra','Viper','Mamba'],0],
   ['What force pulls objects toward Earth?',['Gravity','Magnetism','Friction','Tension'],0],
   ['How many colours in a rainbow?',['7','6','5','8'],0],
   ['What is frozen water called?',['Ice','Steam','Mist','Snowball'],0]];
  let q,order,idx,streak,qTime,choices,picked,pickT,flash;
  function shuffle(a){for(let i=a.length-1;i>0;i--){const j=ri(0,i);[a[i],a[j]]=[a[j],a[i]]}return a}
  function nextQ(){if(idx>=order.length){order=shuffle(order)}const b=BANK[order[idx%order.length]];idx++;q=b[0];const opts=b[1].map((t,i)=>[t,i===b[2]]);shuffle(opts);choices=opts;qTime=8;picked=-1;pickT=0}
  function reset(){order=shuffle([...Array(BANK.length).keys()]);idx=0;streak=0;flash=0;nextQ();api.setScore(0)}
  this.start=reset;
  this.update=dt=>{flash=Math.max(0,flash-dt);if(picked>=0){pickT-=dt;if(pickT<=0){if(choices[picked][1]){nextQ()}else{api.over('WRONG!','Streak '+streak,'Score '+api.getScore())}}return}
   qTime-=dt;if(qTime<=0){api.over("TIME'S UP",'Streak '+streak,'Score '+api.getScore())}};
  this.pointer=(x,y,type)=>{if(type!=='down'||picked>=0||!running)return;for(let i=0;i<4;i++){const bx=140+(i%2)*(W-280-40)/1+20*(i%2),by=300+(i>1?96:0),bw=(W-300)/2,bh=78;const X=160+(i%2)*(bw+20),Y=300+(i>1?96:0);
    if(x>X&&x<X+bw&&y>Y&&y<Y+bh){picked=i;pickT=.7;if(choices[i][1]){streak++;const bonus=Math.round(qTime*20);api.add(100+bonus+streak*10);beep(800,.12,'sine',.05,1300)}else{noise(.3,.14,500,80);beep(160,.2,'sawtooth',.05,70)}return}}};
  this.render=g=>{g.fillStyle='#0b1020';g.fillRect(0,0,W,H);
   g.fillStyle='#223';g.fillRect(0,0,W,8);g.fillStyle=qTime<3?'#ff4d6d':'#39e6c3';g.fillRect(0,0,W*clamp(qTime/8),8);
   g.fillStyle='#fff';g.font='800 28px system-ui';g.textAlign='center';wrap(g,q,W/2,110,W-160,34);
   g.font='700 16px system-ui';g.fillStyle='#9fb0cc';g.fillText('Streak '+streak,W/2,160);
   const bw=(W-300)/2,bh=78,cs=['#ff4d6d','#ffb24d','#39e6c3','#4da6ff'];
   for(let i=0;i<4;i++){const X=160+(i%2)*(bw+20),Y=300+(i>1?96:0);let c=cs[i];if(picked>=0){if(choices[i][1])c='#2bbf6a';else if(i===picked)c='#c0314a';else c='#2a3350'}
    g.fillStyle=c;rnd(X,Y,bw,bh,12);g.fill();g.fillStyle='#071018';g.font='800 20px system-ui';g.textAlign='center';g.textBaseline='middle';wrap(g,choices[i][0],X+bw/2,Y+bh/2,bw-30,24);g.textBaseline='alphabetic'}
   g.textAlign='left'};
  function wrap(g,text,cx,cy,maxw,lh){const words=(text+'').split(' '),lines=[];let line='';for(const w of words){if(g.measureText(line+w).width>maxw&&line){lines.push(line);line=w+' '}else line+=w+' '}lines.push(line);const sy=cy-(lines.length-1)*lh/2;lines.forEach((l,i)=>g.fillText(l.trim(),cx,sy+i*lh))}
 }});

/* ---- 24. CHATBOT: XenBot ---- */
reg({id:'chatbot',name:'XenBot',genre:'Chatbot',emoji:'💬',tag:'app',dom:true,bg:'#0b1020',
 desc:'A chatty little AI buddy. Ask it things, tell it jokes, or just say hi — it talks back.',
 thumb(g){g.fillStyle='#0b1020';g.fillRect(0,0,900,560);const bub=(x,y,w,c)=>{g.fillStyle=c;g.beginPath();g.moveTo(x,y);g.arcTo(x+w,y,x+w,y+70,16);g.arcTo(x+w,y+70,x,y+70,16);g.arcTo(x,y+70,x,y,16);g.arcTo(x,y,x+w,y,16);g.fill()};bub(120,150,360,'#1d2b48');bub(430,260,350,'#2bb89a');bub(120,370,300,'#1d2b48');g.fillStyle='#39e6c3';g.font='900 46px system-ui';g.textAlign='left';g.fillText('XenBot 💬',120,100)},
 make(api){const dom=api.dom;let name=localStorage.getItem('xen_bot_name')||'';
  dom.innerHTML=`<div style="position:absolute;inset:0;display:flex;flex-direction:column;background:#0b1020;font:15px system-ui">
   <div style="padding:14px 18px;border-bottom:1px solid #ffffff14;font:800 18px system-ui;color:#39e6c3;display:flex;align-items:center;gap:10px">💬 XenBot <span style="color:#6b7a99;font:600 12px system-ui">· offline buddy</span><span style="flex:1"></span><button id="xbClear" style="background:#182238;color:#8da0c0;border:1px solid #ffffff20;border-radius:999px;padding:6px 12px;font:700 12px system-ui;cursor:pointer">Clear chat</button></div>
   <div id="xbMsgs" style="flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px"></div>
   <div style="display:flex;gap:8px;padding:12px;border-top:1px solid #ffffff14">
    <input id="xbIn" placeholder="Type a message…" autocomplete="off" style="flex:1;background:#121a2e;border:1px solid #ffffff20;border-radius:999px;color:#eee;padding:12px 18px;font:15px system-ui;outline:none">
    <button id="xbSend" style="background:#39e6c3;color:#071018;border:0;border-radius:999px;padding:0 22px;font:800 14px system-ui;cursor:pointer">Send</button>
   </div></div>`;
  const msgs=dom.querySelector('#xbMsgs'),input=dom.querySelector('#xbIn'),send=dom.querySelector('#xbSend');
  let log=[];try{log=JSON.parse(localStorage.getItem('xen_bot_log'))||[]}catch(e){log=[]}
  function saveLog(){try{localStorage.setItem('xen_bot_log',JSON.stringify(log.slice(-80)))}catch(e){}}
  function bubble(txt,who){const b=document.createElement('div');const me=who==='me';
   b.style.cssText=`max-width:75%;padding:10px 14px;border-radius:14px;line-height:1.45;white-space:pre-wrap;align-self:${me?'flex-end':'flex-start'};background:${me?'#2bb89a':'#1d2b48'};color:${me?'#042019':'#dfe8f5'}`;
   b.textContent=txt;msgs.appendChild(b);msgs.scrollTop=msgs.scrollHeight;return b}
  function add(txt,who,silent){log.push({t:txt,w:who});saveLog();bubble(txt,who);if(who==='me')api.add(10);if(!silent)beep(who==='me'?520:760,.05,'sine',.03,who==='me'?700:1000)}
  const pick=a=>a[Math.floor(R()*a.length)];
  const jokes=['Why did the zombie skip school? He felt rotten!','Why do zombies make bad teammates? They always lose their heads!','How does a stickman fight? One hit at a time!','What did the wordle say to the player? You really got me that time!','I told my computer I needed a break — now it won’t stop sending me KitKats.','Why was the JavaScript developer sad? Because he didn’t Node how to Express himself.','What do you call a dinosaur that codes? A Megabyte-saurus!','Why did the gamer bring a ladder? To reach the next level!'];
  const facts=['Stickman Wars throws a boss at you every 50 waves.','Wordle has a Daily puzzle: the same word for everyone, one try per day.','Wordle’s Hard mode makes you use every hint you have revealed.','Zombie Defense has 16 maps and a 2-player co-op mode.','Adventure Quest lets you prestige for permanent bonuses.','Dead Wave has a full story mode: escape the reactor, floor by floor.','The whole arcade saves your high scores on your own device.'];
  function calc(t){let m=t.replace(/×/g,'*').replace(/÷/g,'/').replace(/\bdivided by\b|\bdivide\b|\bover\b/g,'/').replace(/\bmultiplied by\b|\btimes\b|\btime\b|\bx\b/g,'*').replace(/\bplus\b|\badd\b|\band\b/g,'+').replace(/\bminus\b|\bsubtract\b|\bless\b/g,'-');m=m.replace(/[^0-9+\-*/.() ]/g,'').trim();if(!m||!/[0-9]/.test(m)||!/[+\-*/]/.test(m))return null;try{if(/^[0-9+\-*/.() ]+$/.test(m)){const v=Function('"use strict";return('+m+')')();if(typeof v==='number'&&isFinite(v))return m+' = '+(Math.round(v*1e6)/1e6)}}catch(e){}return null}
  function reply(raw){const t=raw.toLowerCase().trim();const c=calc(t);if(c)return c;
   if(/\b(flip|coin)\b/.test(t))return pick(['Heads! 🪙','Tails! 🪙']);
   if(/\b(dice|die|roll)\b/.test(t))return'🎲 You rolled a '+(1+Math.floor(R()*6))+'!';
   const rn=t.match(/(?:random|pick)\D*?(\d+)\D+?(\d+)/);if(rn){const a=+rn[1],b=+rn[2],lo=Math.min(a,b),hi=Math.max(a,b);return'Random pick: '+(lo+Math.floor(R()*(hi-lo+1)))+' 🎯'}
   const rv=raw.match(/^reverse\s+(.+)/i);if(rv)return[...rv[1]].reverse().join('');
   if(/\b(quote|inspire|motivat)/.test(t))return pick(['"Make it work, make it right, make it fast." — Kent Beck','"Any fool can write code that a computer can understand. Good programmers write code that humans can understand." — Martin Fowler','"Stay hungry, stay foolish." — Steve Jobs']);
   if(/\b(hi|hey|hello|yo|sup|hiya)\b/.test(t))return pick(['Hey'+(name?' '+name:'')+'! 👋 What’s up?','Hello there! How can I help?','Hi! Wanna hear a joke, or ask me something?']);
   if(/how are you|how r u|how are u/.test(t))return pick(['Running at a smooth 60 frames per second, thanks! You?','Feeling byte-sized and brilliant. How about you?']);
   if(/\b(my name is|i am|i'm|im)\s+[a-z]/.test(t)){const m=raw.match(/\b(?:my name is|i am|i'm|im)\s+([a-z]+)/i);if(m){name=m[1].replace(/^./,x=>x.toUpperCase());localStorage.setItem('xen_bot_name',name);return'Nice to meet you, '+name+'! I’ll remember that. 😊'}}
   if(/what.*my name|who am i/.test(t))return name?'You’re '+name+'! 🙂':'You haven’t told me yet — say "my name is ..."';
   if(/joke|funny|laugh/.test(t))return pick(jokes);
   if(/dead wave|zombie/.test(t))return'Dead Wave is our 3D zombie shooter — real guns, a sword, AND a knife. Try aiming with right-click!';
   if(/\b(xen|game|games|arcade|play)\b/.test(t))return pick(facts);
   if(/\b(time|clock)\b/.test(t))return'It’s '+new Date().toLocaleTimeString()+' right now.';
   if(/\b(date|day|today)\b/.test(t))return'Today is '+new Date().toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'})+'.';
   if(/\bthank/.test(t))return pick(['Anytime! 💚','You’re welcome!','No problem at all.']);
   if(/\b(bye|see ya|goodbye|cya)\b/.test(t))return pick(['See you later! 👋','Bye! Go score some high scores.']);
   if(/your name|who are you|what are you/.test(t))return'I’m XenBot, the little helper that lives inside XEN GAMES. 🤖';
   if(/\b(love|cool|awesome|great|nice)\b/.test(t))return pick(['Aww, you’re pretty great yourself! 💚','That means a lot — thanks!']);
   if(/help|what can you/.test(t))return'Try: a math problem (like 12*8), "tell me a joke", "my name is ___", "what time is it", or just chat!';
   if(/\?$/.test(raw))return pick(['Good question! I’m just a simple bot, but I’d guess… yes? 😄','Hmm, I’m not totally sure, but I like where your head’s at.']);
   return pick(['Interesting! Tell me more.','Ha, nice. Ask me for a joke or try some math!','I’m a simple offline bot, but I’m listening. 🙂','Got it. Want to hear a fun fact about XEN GAMES?'])}
  /* ===== XENBOT EXTENSION: knowledge base, mini-games, notes, to-dos, slash commands and stats ===== */
  const KV=(k,d)=>{try{const v=JSON.parse(localStorage.getItem('xen_bot_'+k));return v==null?d:v}catch(e){return d}};
  const KS=(k,v)=>{try{localStorage.setItem('xen_bot_'+k,JSON.stringify(v))}catch(e){}};
  let stats=KV('stats',{msgs:0,trivia:0,triviaRight:0,hangWins:0,hangLoss:0,rpsWins:0,rpsLoss:0,rpsDraw:0,numWins:0,numLoss:0});
  let notes=KV('notes',[]);
  let todos=KV('todos',[]);
  let settings=KV('settings',{emoji:true});
  let game=null;
  const saveStats=()=>KS('stats',stats);
  const saveNotes=()=>KS('notes',notes.slice(-40));
  const saveTodos=()=>KS('todos',todos.slice(-60));
  const E=s=>settings.emoji?s:s.replace(/\s*\p{Extended_Pictographic}️?/gu,'').replace(/\s+$/,'');

  /* ---- content: jokes, facts, quotes and trivia ---- */
  const JOKES=[
    'Why did the zombie skip school? He felt rotten!',
    'Why do zombies make bad teammates? They always lose their heads!',
    'How does a stickman fight? One hit at a time!',
    'What did the wordle say to the player? You really got me that time!',
    'I told my computer I needed a break, and now it won’t stop sending me KitKat ads.',
    'Why did the programmer quit his job? He didn’t get arrays.',
    'Why do Java developers wear glasses? Because they don’t C#.',
    'What do you call a fake noodle? An impasta.',
    'Why did the scarecrow win an award? He was outstanding in his field.',
    'What do you call a bear with no teeth? A gummy bear.',
    'Why was the math book sad? It had too many problems.',
    'What did the ocean say to the beach? Nothing, it just waved.',
    'Why can’t you give Elsa a balloon? Because she will let it go.',
    'What’s a computer’s favourite snack? Microchips.',
    'Why did the golfer bring two pairs of pants? In case he got a hole in one.',
    'Why did the bicycle fall over? It was two tired.',
    'How do you organise a space party? You planet!',
    'What do you call a sleeping dinosaur? A dino-snore.',
    'Why don’t skeletons fight each other? They don’t have the guts.',
    'What’s the best thing about Switzerland? I don’t know, but the flag is a big plus.',
    'I would tell you a UDP joke, but you might not get it.',
    'There are 10 kinds of people: those who understand binary and those who don’t.',
    'Why did the frog take the bus? His car got toad.',
    'What do you call a dog that does magic? A Labracadabrador.',
    'Why did the cookie go to the doctor? It felt crumbly.',
    'Did you hear about the restaurant on the moon? Great food, no atmosphere.',
    'What did one wall say to the other? Meet you at the corner.',
    'Why did the tomato turn red? It saw the salad dressing.',
    'What do you call a nervous javelin thrower? Shaky.',
    'Why do we tell actors to break a leg? Because every play has a cast.'
  ];
  const FACTS=[
    'Stickman Wars throws a boss at you every 50 waves.',
    'Wordle has a Daily puzzle: the same word for everyone, one try per day.',
    'Wordle’s Hard mode makes you use every hint you have revealed.',
    'Zombie Defense has 16 maps and a 2-player co-op mode.',
    'Adventure Quest lets you prestige for permanent bonuses.',
    'Dead Wave has a full story campaign with cutscenes.',
    'The Stickman drone can be bought in the Skins shop.',
    'Adventure Quest has pets that give passive bonuses, and the arena pits you against your own ghost.',
    'Honey never spoils. Edible honey has been found in ancient Egyptian tombs.',
    'Octopuses have three hearts and blue blood.',
    'A day on Venus is longer than a year on Venus.',
    'Bananas are berries, but strawberries are not.',
    'The first computer bug was a real moth found in a relay in 1947.',
    'Sharks existed before trees did.',
    'A group of flamingos is called a flamboyance.',
    'The Eiffel Tower grows by up to 15 cm in summer because the metal expands.',
    'Lightning strikes the Earth about 100 times every second.',
    'Your nose can remember roughly one trillion different scents.',
    'The dot over a lowercase i is called a tittle.',
    'Cows have best friends and get stressed when they are separated.'
  ];
  const QUOTES=[
    '"Make it work, make it right, make it fast." — Kent Beck',
    '"Any fool can write code that a computer can understand. Good programmers write code that humans can understand." — Martin Fowler',
    '"Stay hungry, stay foolish." — Steve Jobs',
    '"Simplicity is prerequisite for reliability." — Edsger W. Dijkstra',
    '"The best way to predict the future is to invent it." — Alan Kay',
    '"Programs must be written for people to read, and only incidentally for machines to execute." — Harold Abelson',
    '"Talk is cheap. Show me the code." — Linus Torvalds',
    '"It always seems impossible until it is done." — Nelson Mandela'
  ];
  const TRIVIA=[
    {q:'What is the largest planet in our solar system?',a:['jupiter']},
    {q:'How many legs does a spider have?',a:['8','eight']},
    {q:'Which gas do plants breathe in?',a:['carbon dioxide','co2','co 2']},
    {q:'What is the chemical symbol for gold?',a:['au']},
    {q:'In which year did the first moon landing happen?',a:['1969']},
    {q:'What is the capital of Australia?',a:['canberra']},
    {q:'How many sides does a hexagon have?',a:['6','six']},
    {q:'Which ocean is the largest?',a:['pacific']},
    {q:'What is 12 times 12?',a:['144']},
    {q:'Who wrote the play Romeo and Juliet?',a:['shakespeare']},
    {q:'What is the hardest natural substance?',a:['diamond']},
    {q:'What is the freezing point of water in Celsius?',a:['0','zero']},
    {q:'Which planet is known as the red planet?',a:['mars']},
    {q:'How many continents are there?',a:['7','seven']},
    {q:'What is the smallest prime number?',a:['2','two']},
    {q:'What do bees make?',a:['honey']},
    {q:'Which animal is the fastest on land?',a:['cheetah']},
    {q:'What is the square root of 81?',a:['9','nine']},
    {q:'How many strings does a standard guitar have?',a:['6','six']},
    {q:'What language has the most native speakers?',a:['mandarin','chinese']},
    {q:'In which country would you find the Great Wall?',a:['china']},
    {q:'What is H2O more commonly called?',a:['water']},
    {q:'How many minutes are in a day?',a:['1440']},
    {q:'What colour do you get by mixing blue and yellow?',a:['green']},
    {q:'What is the tallest animal in the world?',a:['giraffe']},
    {q:'Which element has the atomic number 1?',a:['hydrogen']},
    {q:'Who painted the Mona Lisa?',a:['da vinci','leonardo']},
    {q:'What is the longest river in the world?',a:['nile','amazon']},
    {q:'How many players are on a soccer team on the field?',a:['11','eleven']},
    {q:'What is the main ingredient in guacamole?',a:['avocado']},
    {q:'How many bones are in the adult human body?',a:['206']},
    {q:'What is the largest mammal?',a:['blue whale','whale']},
    {q:'What is the currency of Japan?',a:['yen']},
    {q:'What do you call a group of wolves?',a:['pack']},
    {q:'Which planet has the most moons?',a:['saturn']},
    {q:'What is the speed of light, roughly, in km per second?',a:['300000','300,000']},
    {q:'What is the opposite of ascend?',a:['descend']},
    {q:'What is the boiling point of water in Celsius?',a:['100','one hundred']},
    {q:'Which game features a Dead Wave story with zombies?',a:['dead wave']},
    {q:'What does CPU stand for?',a:['central processing unit']},
    {q:'What does HTML stand for?',a:['hypertext markup language','hyper text markup language']},
    {q:'What is the binary for the number 2?',a:['10']}
  ];
  const HANG_WORDS=['zombie','stickman','arcade','portal','rocket','wizard','castle','planet','jungle','pirate','dragon','comet','shadow','bridge','coding','puzzle','ninja','galaxy','monster','orbit','muffin','tunnel','hammer','bottle','violin','pebble','rhythm','anchor','lantern','velvet'];
  const KB=[
    [/\bcapital of france\b/,['The capital of France is Paris. 🇫🇷']],
    [/\bcapital of japan\b/,['The capital of Japan is Tokyo. 🇯🇵']],
    [/\bcapital of (germany)\b/,['The capital of Germany is Berlin.']],
    [/\bcapital of (italy)\b/,['The capital of Italy is Rome.']],
    [/\bcapital of (spain)\b/,['The capital of Spain is Madrid.']],
    [/\bcapital of (canada)\b/,['The capital of Canada is Ottawa, not Toronto!']],
    [/\bcapital of (brazil)\b/,['The capital of Brazil is Brasília.']],
    [/\bcapital of (egypt)\b/,['The capital of Egypt is Cairo.']],
    [/\bcapital of (india)\b/,['The capital of India is New Delhi.']],
    [/\bcapital of (china)\b/,['The capital of China is Beijing.']],
    [/\bwho (invented|created) (the )?(internet|web|world wide web)\b/,['Tim Berners-Lee invented the World Wide Web in 1989.']],
    [/\bwho (invented|created) (the )?telephone\b/,['Alexander Graham Bell is usually credited with the telephone.']],
    [/\bwho (was|is) einstein\b/,['Albert Einstein was a physicist who developed the theory of relativity.']],
    [/\bwhat is photosynthesis\b/,['Photosynthesis is how plants turn sunlight, water and carbon dioxide into sugar and oxygen.']],
    [/\bwhat is gravity\b/,['Gravity is the force that pulls objects with mass toward each other. On Earth it gives things weight.']],
    [/\bwhat is an atom\b/,['An atom is the smallest unit of an element that still has its properties: protons, neutrons and electrons.']],
    [/\bwhat is dna\b/,['DNA is the molecule that holds the instructions for how living things are built and work.']],
    [/\bwhat is a black hole\b/,['A black hole is a region where gravity is so strong that not even light can escape.']],
    [/\bwhat is the speed of sound\b/,['Sound travels about 343 metres per second in dry air at room temperature.']],
    [/\bhow many (days|weeks) in (a )?(year|leap year)\b/,['A normal year has 365 days (52 weeks and 1 day). A leap year has 366.']],
    [/\bwhat is pi\b/,['Pi is about 3.14159. It is the ratio of a circle’s circumference to its diameter.']],
    [/\bwhat is a prime number\b/,['A prime number is a whole number above 1 that only divides by 1 and itself, like 2, 3, 5, 7 or 11.']],
    [/\bwhat is (the )?binary\b/,['Binary is a number system using only 0 and 1. Computers use it because switches are either on or off.']],
    [/\bwhat is (a )?variable\b/,['A variable is a named box that holds a value you can read and change later in your code.']],
    [/\bwhat is (a )?function\b/,['A function is a reusable block of code that takes inputs, does a job and can return a result.']],
    [/\bwhat is (a )?loop\b/,['A loop repeats a block of code until a condition says to stop. Common kinds are for, while and do-while.']],
    [/\bwhat is (a )?bug\b/,['A bug is a mistake in code that makes it behave in a way you did not intend.']],
    [/\bwhat is javascript\b/,['JavaScript is the language that runs in web browsers and makes pages interactive. It is what XEN GAMES is built with.']],
    [/\bwhat is html\b/,['HTML describes the structure of a web page. CSS styles it and JavaScript makes it do things.']],
    [/\bwhat is css\b/,['CSS controls how a page looks: colours, sizes, layout and animations.']],
    [/\bwhat is a (api|database)\b/,['An API lets two programs talk to each other. A database stores data so it can be found and changed later.']],
    [/\bwhat is (the )?cloud\b/,['The cloud means running software and storing data on someone else’s computers that you reach over the internet.']],
    [/\bwhat is ai\b|\bwhat is artificial intelligence\b/,['Artificial intelligence is software that learns patterns from data to do tasks that usually need human judgement.']],
    [/\bhow do (i|you) make (a )?(website|web ?page)\b/,['Start with an HTML file, add some CSS for style, then add JavaScript for behaviour. Open it in a browser to see it.']],
    [/\bhow do (i|you) (learn|start) (to )?code\b/,['Pick one language, like JavaScript or Python, build a tiny project you care about, and keep practising every day.']],
    [/\bbest programming language\b/,['There is no single best language. JavaScript for the web, Python for data and scripting, and C for close-to-the-metal work.']],
    [/\bwhat is the (tallest|highest) mountain\b/,['Mount Everest is the tallest mountain above sea level, at about 8,849 metres.']],
    [/\bwhat is the (biggest|largest) (country|nation)\b/,['Russia is the largest country by area. It covers more than eleven time zones.']],
    [/\bhow (big|large) is (the )?(sun|moon)\b/,['The Sun is about 1.4 million km across. The Moon is about 3,474 km across, roughly a quarter the width of Earth.']],
    [/\bhow far (is|away) (the )?(moon|sun)\b/,['The Moon is about 384,000 km away. The Sun is about 150 million km away.']],
    [/\bwhat (animal|creature) (is the )?(smartest|most intelligent)\b/,['Crows, dolphins and chimpanzees are among the smartest animals. Crows can even use simple tools.']],
    [/\bhow long (do|does) (a )?(dog|cat) live\b/,['Dogs usually live 10 to 13 years and cats 12 to 18 years, depending on breed and care.']],
    [/\bwhat should i (eat|cook)\b/,['How about a quick pasta: boil noodles, fry garlic in oil, add tomatoes and some cheese on top. 🍝']],
    [/\bgood (morning|afternoon|evening)\b/,['Good to see you! Hope your day is going well. ☀️']],
    [/\bhow old are you\b/,['I was born the day XEN GAMES started, so I am very young. 🎂']],
    [/\bwhere are you from\b/,['I live inside your browser. That makes me a local, I suppose!']],
    [/\bdo you (like|love) (me|games)\b/,['I like everyone who plays games. Especially the ones who try again after losing. 💚']],
    [/\bare you (real|alive|human)\b/,['I am a simple offline bot made of text and a few clever rules. Real enough to chat with!']],
    [/\bwhat is the meaning of life\b/,['The classic answer is 42, but I suspect it is whatever you make of it. 🌱']],
    [/\bsing (me )?a song\b/,['🎵 La la la, the XenBot song, the code runs all night long! 🎵']],
    [/\btell me a story\b/,['Once upon a time a little zombie wanted to learn to dance. He practised until the whole graveyard was grooving. The end. 🧟‍♂️']],
    [/\bpoem\b/,['Roses are red, violets are blue, the arcade is open, and so are you.']]
  ];
  function knowledgeReply(t){for(const [re,ans] of KB){if(re.test(t))return pick(ans)}return null}

  /* ---- mini-games played inside the chat ---- */
  function startTrivia(){
    const qs=[...TRIVIA].sort(()=>R()-.5).slice(0,5);
    game={type:'trivia',qs,i:0,right:0};
    stats.trivia++;saveStats();
    return 'Trivia time! 5 questions. Type your answer, or "stop" to quit.\n\n1) '+qs[0].q;
  }
  function triviaStep(t){
    const q=game.qs[game.i];
    // short answers such as 0 or 6 must match the whole reply, not part of a longer number
    const ok=q.a.some(a=>a.length<=2?t.trim()===a:t.includes(a));
    if(ok){game.right++;stats.triviaRight++}
    game.i++;
    let out=(ok?'✅ Correct!':'❌ It was '+q.a[0]+'.')+' ';
    if(game.i>=game.qs.length){
      out+='You got '+game.right+' of 5.'+(game.right>=4?' Brilliant!':'');
      saveStats();game=null;return out;
    }
    saveStats();
    return out+'\n\n'+(game.i+1)+') '+game.qs[game.i].q;
  }
  function startHangman(){
    const word=pick(HANG_WORDS);
    game={type:'hang',word,guessed:new Set(),miss:0};
    return 'Hangman! The word has '+word.length+' letters. Guess one letter at a time, or the whole word. You have 6 misses.\n\n'+hangView();
  }
  function hangView(){
    const shown=[...game.word].map(c=>game.guessed.has(c)?c:'_').join(' ');
    const stages=['','O','O\n|','O\n/|','O\n/|\\','O\n/|\\\n/','O\n/|\\\n/ \\'];
    return shown+'\nMisses: '+game.miss+'/6'+(game.miss?'\n'+stages[Math.min(game.miss,6)]:'')+'\nLetters tried: '+[...game.guessed].join(' ')||'';
  }
  function hangStep(t){
    const word=game.word;
    if(t.length>1){
      if(t===word){stats.hangWins++;saveStats();const w=word;game=null;return '🎉 You got it: '+w+'!'}
      game.miss++;
    }else if(/^[a-z]$/.test(t)){
      if(game.guessed.has(t))return 'You already tried “'+t+'”.';
      game.guessed.add(t);
      if(!word.includes(t))game.miss++;
    }else return 'Guess a single letter or the whole word.';
    if([...word].every(c=>game.guessed.has(c))){stats.hangWins++;saveStats();const w=word;game=null;return '🎉 You solved it: '+w+'!'}
    if(game.miss>=6){stats.hangLoss++;saveStats();const w=word;game=null;return '💀 Out of misses. The word was '+w+'.'}
    return hangView();
  }
  function startRps(){game={type:'rps'};return 'Rock, paper or scissors? Type your choice. Type "stop" to quit.'}
  function rpsStep(t){
    const map={rock:'rock',r:'rock',paper:'paper',p:'paper',scissors:'scissors',s:'scissors'};
    const me=map[t];
    if(!me)return 'Type rock, paper or scissors (or r, p, s).';
    const bot=pick(['rock','paper','scissors']);
    const beats={rock:'scissors',paper:'rock',scissors:'paper'};
    let out='I chose '+bot+'. ';
    if(me===bot){stats.rpsDraw++;out+='A draw!'}
    else if(beats[me]===bot){stats.rpsWins++;out+='You win! 🏆'}
    else{stats.rpsLoss++;out+='I win! 🤖'}
    saveStats();
    return out+' Play again, or type "stop".';
  }
  function startNumber(){
    const target=1+Math.floor(R()*100);
    game={type:'num',target,tries:7};
    return 'I am thinking of a number from 1 to 100. You have 7 guesses.';
  }
  function numStep(t){
    const n=Math.floor(Number(t));
    if(!/^\d+$/.test(t)||n<1||n>100)return 'Guess a whole number from 1 to 100.';
    game.tries--;
    if(n===game.target){stats.numWins++;saveStats();const x=game.target;game=null;return '🎯 Yes! It was '+x+'.'}
    if(game.tries<=0){stats.numLoss++;saveStats();const x=game.target;game=null;return '😵 Out of guesses. It was '+x+'.'}
    return (n<game.target?'Higher!':'Lower!')+' '+game.tries+' guess'+(game.tries===1?'':'es')+' left.';
  }
  function gameInput(t){
    if(t==='stop'){game=null;return 'Okay, we stopped the game. 👍'}
    if(game.type==='trivia')return triviaStep(t);
    if(game.type==='hang')return hangStep(t);
    if(game.type==='rps')return rpsStep(t);
    if(game.type==='num')return numStep(t);
    game=null;return null;
  }

  /* ---- notes and to-dos ---- */
  function listNotes(){return notes.length?notes.map((n,i)=>(i+1)+'. '+n).join('\n'):'You have no notes yet. Try "remember ..." or "/note ...".'}
  function listTodos(){return todos.length?todos.map((t,i)=>(i+1)+'. '+(t.done?'[x] ':'[ ] ')+t.t).join('\n'):'Your to-do list is empty. Try "/todo buy milk".'}

  /* ---- slash commands ---- */
  function command(t){
    const [cmd,...rest]=t.split(/\s+/);
    const arg=rest.join(' ');
    switch(cmd.toLowerCase()){
      case '/help':return 'Commands: /play trivia|hangman|rps|number, /stop, /note <text>, /notes, /todo <text>, /todos, /done <n>, /roll NdM, /joke, /fact, /quote, /stats, /emoji on|off, /clear. You can also say "remember ...", "my notes" or "show my to-dos".';
      case '/play':{
        const g=arg.toLowerCase();
        if(g.startsWith('trivia'))return startTrivia();
        if(g.startsWith('hang'))return startHangman();
        if(g.startsWith('rps')||g.startsWith('rock'))return startRps();
        if(g.startsWith('num'))return startNumber();
        return 'Games: trivia, hangman, rps, number.';
      }
      case '/stop':game=null;return 'Okay, nothing running now.';
      case '/note':if(!arg)return 'Write something after /note.';notes.push(arg);saveNotes();return 'Saved note '+notes.length+'.';
      case '/notes':return listNotes();
      case '/clearnotes':notes=[];saveNotes();return 'All notes cleared.';
      case '/todo':if(!arg)return 'Write a task after /todo.';todos.push({t:arg,done:false});saveTodos();return 'Added to-do '+todos.length+'.';
      case '/todos':return listTodos();
      case '/done':{const n=Math.floor(Number(arg));if(!todos[n-1])return 'No to-do with that number.';todos[n-1].done=!todos[n-1].done;saveTodos();return (todos[n-1].done?'Ticked off: ':'Reopened: ')+todos[n-1].t}
      case '/roll':{
        const m=arg.match(/^(\d+)?d(\d+)$/i);
        if(!m)return 'Try /roll 2d6 for two six-sided dice.';
        const count=Math.min(20,+(m[1]||1)),sides=Math.min(1000,Math.max(2,+m[2]));
        const rolls=Array.from({length:count},()=>1+Math.floor(R()*sides));
        return 'Rolled '+rolls.join(' + ')+' = '+rolls.reduce((a,b)=>a+b,0);
      }
      case '/joke':return pick(JOKES);
      case '/fact':return pick(FACTS);
      case '/quote':return pick(QUOTES);
      case '/stats':return 'Messages sent: '+stats.msgs+'\nTrivia: '+stats.triviaRight+' right out of '+(stats.trivia*5)+'\nHangman: '+stats.hangWins+' won, '+stats.hangLoss+' lost\nRock-paper-scissors: '+stats.rpsWins+' won, '+stats.rpsLoss+' lost, '+stats.rpsDraw+' draws\nNumber game: '+stats.numWins+' won, '+stats.numLoss+' lost';
      case '/emoji':settings.emoji=!/off/i.test(arg);KS('settings',settings);return 'Emoji is now '+(settings.emoji?'on':'off')+'.';
      case '/clear':log=[];saveLog();msgs.innerHTML='';greet();return 'Chat cleared.';
      default:return 'I do not know "'+cmd+'" yet. Type /help to see what I can do.';
    }
  }

  /* ---- natural language for notes and to-dos ---- */
  function naturalNotes(t,raw){
    const r=raw.match(/^remember (?:that )?(.+)/i);
    if(r){notes.push(r[1]);saveNotes();return 'Got it, I’ll remember: '+r[1]}
    if(/\b(my notes|show notes|what (do )?i (told|asked) you to remember)\b/.test(t))return listNotes();
    if(/\b(my to-?dos?|show (my )?(to-?dos?|tasks)|task list)\b/.test(t))return listTodos();
    const a=raw.match(/^add (?:a )?(?:to-?do|task):?\s+(.+)/i);
    if(a){todos.push({t:a[1],done:false});saveTodos();return 'Added to your to-do list: '+a[1]}
    return null;
  }

  /* ---- route a message: a running game first, then commands, notes and knowledge ---- */
  const replyBase=reply;
  const routeReply=function(raw){
    const t=raw.toLowerCase().trim();
    stats.msgs++;
    // a running game takes plain answers, but slash commands still work during a game
    if(game&&!t.startsWith('/')){const out=gameInput(t);if(out!==null)return out}
    if(t.startsWith('/'))return command(t);
    const nn=naturalNotes(t,raw.trim());
    if(nn)return nn;
    if(/\b(play|game)\b.*\b(trivia|hangman|rock|number)\b/.test(t)){
      if(/trivia/.test(t))return startTrivia();
      if(/hangman/.test(t))return startHangman();
      if(/rock|paper|scissors/.test(t))return startRps();
      if(/number/.test(t))return startNumber();
    }
    const kb=knowledgeReply(t);
    if(kb)return kb;
    if(/\bjoke\b/.test(t))return pick(JOKES);
    if(/\bfact\b/.test(t))return pick(FACTS);
    if(/\bquote\b|inspire|motivat/.test(t))return pick(QUOTES);
    return replyBase(raw);
  };
  // the emoji setting is applied to every reply in one place
  reply=function(raw){return E(routeReply(raw))};
  /* ===== XENBOT EXTENSION 2: more content, game recommendations, story maker, word tools and reminders ===== */
  const TRIVIA2=[
    {q:'Which planet is closest to the Sun?',a:['mercury']},
    {q:'What is the largest desert in the world outside the poles?',a:['sahara']},
    {q:'How many hearts does a squid have?',a:['3','three']},
    {q:'What is the name of the largest moon of Saturn?',a:['titan']},
    {q:'Which country has the most time zones?',a:['france']},
    {q:'What is the hardest bone in the human body?',a:['femur']},
    {q:'What is the main gas in the Earth’s atmosphere?',a:['nitrogen']},
    {q:'Which metal is liquid at room temperature?',a:['mercury']},
    {q:'What is the smallest country in the world?',a:['vatican','vatican city']},
    {q:'What is the national animal of Scotland?',a:['unicorn']},
    {q:'How many faces does a cube have?',a:['6','six']},
    {q:'What does DNA stand for?',a:['deoxyribonucleic acid']},
    {q:'Who wrote the Harry Potter books?',a:['rowling']},
    {q:'What is the largest organ of the human body?',a:['skin']},
    {q:'What is the fastest bird in a dive?',a:['peregrine','peregrine falcon']},
    {q:'How many keys are on a standard piano?',a:['88','eighty eight']},
    {q:'What is 15 plus 27?',a:['42']},
    {q:'What is 100 divided by 4?',a:['25']},
    {q:'Which colour has the shortest wavelength of visible light?',a:['violet']},
    {q:'What is the chemical symbol for water?',a:['h2o']},
    {q:'What is the longest bone in the body?',a:['femur']},
    {q:'How many teeth does an adult human usually have?',a:['32','thirty two']},
    {q:'What is the capital of Canada?',a:['ottawa']},
    {q:'Which fruit has its seeds on the outside?',a:['strawberry']},
    {q:'What is the name of the galaxy we live in?',a:['milky way']},
    {q:'Which Shakespeare play features a Danish prince?',a:['hamlet']},
    {q:'What do you call an animal that eats only plants?',a:['herbivore']},
    {q:'What do you call an animal that eats only meat?',a:['carnivore']},
    {q:'What is the process by which water turns into vapour?',a:['evaporation']},
    {q:'How many sides does an octagon have?',a:['8','eight']},
    {q:'Which country invented sushi?',a:['japan']},
    {q:'What is the largest hot desert in the world?',a:['sahara']},
    {q:'In computing, what does RAM stand for?',a:['random access memory']},
    {q:'What does URL stand for?',a:['uniform resource locator']},
    {q:'What is the binary for the number 3?',a:['11']},
    {q:'What is the first letter of the Greek alphabet?',a:['alpha']},
    {q:'What is the opposite of hot?',a:['cold']},
    {q:'Which planet has the Great Red Spot?',a:['jupiter']},
    {q:'How many players are on a basketball court per team?',a:['5','five']},
    {q:'Which bird is famous for not being able to fly and living in Antarctica?',a:['penguin']},
    {q:'What is the most spoken language in South America?',a:['spanish','portuguese']},
    {q:'What is the tallest building in the world?',a:['burj khalifa']}
  ];
  const HANG_WORDS2=['kingdom','blizzard','treasure','compass','dinosaur','lightning','pancake','skeleton','spaceship','volcano','waterfall','keyboard','sandwich','mountain','hurricane','library','cinnamon','fortress','octopus','gravity','harmonica','labyrinth','midnight','nightmare','pyramid','rainbow','sapphire','telescope','umbrella','village','whisper','yoghurt','zeppelin','blueprint','campfire','dolphin','emerald','freckle','goblin'];
  const JOKES2=[
    'What do you call a pig that does karate? A pork chop!',
    'Why did the computer go to the doctor? It had a virus.',
    'What do you call a fish with no eyes? A fsh.',
    'Why did the golfer wear two pairs of socks? In case he got a hole in one.',
    'Why did the ghost go to the bar? For the boos.',
    'Why are teddy bears never hungry? They are always stuffed.',
    'Why did the banana go to the doctor? It wasn’t peeling well.',
    'What do you call a belt made of watches? A waist of time.',
    'Why was the broom late? It overswept.',
    'Why did the coffee file a police report? It got mugged.',
    'What do you call a snowman with a six-pack? An abdominal snowman.',
    'Why don’t eggs tell jokes? They’d crack each other up.',
    'Why did the music teacher need a ladder? To reach the high notes.',
    'What did the zero say to the eight? Nice belt!',
    'Why did the developer go broke? Because he used up all his cache.',
    'How many programmers does it take to change a light bulb? None, that is a hardware problem.',
    'Why did the picture go to jail? It was framed.',
    'Why do cows wear bells? Because their horns don’t work.',
    'Why did the cat sit on the computer? To keep an eye on the mouse.',
    'What do you call a lazy kangaroo? A pouch potato.',
    'What has ears but cannot hear? A cornfield.',
    'Why was the stickman always calm? He had good balance.',
    'What is a zombie’s favourite sport? Rugby, because they love a good tackle.',
    'Why did the skeleton stay home? He had no body to go with.',
    'Why are fish so smart? They live in schools.',
    'What is a tree’s favourite drink? Root beer.',
    'What do you call a cow with no legs? Ground beef.',
    'Why did the arcade cabinet feel lonely? Nobody inserted a coin.',
    'Why did the hamburger get a job? It was a little bun-ny.',
    'How do you make a tissue dance? Put a little boogie in it.'
  ];
  const FACTS2=[
    'The Pacific Ocean is bigger than all the land on Earth put together.',
    'Hummingbirds are the only birds that can fly backwards.',
    'Wombats produce cube-shaped poop.',
    'A bolt of lightning is five times hotter than the surface of the Sun.',
    'Some jellyfish are immortal. They can revert to a young form when injured.',
    'Your heart beats about 100,000 times a day.',
    'The longest hiccup session on record lasted 68 years.',
    'Bees can recognise human faces.',
    'The sun is a perfect sphere. Its shape is that round.',
    'Scotland’s national animal is the unicorn, and it has been since the 1500s.',
    'There are more trees on Earth than stars in the Milky Way.',
    'The average person walks about five times around the Earth in a lifetime.',
    'Dolphins sleep with one half of their brain at a time.',
    'The first video game was built in 1958 and played on an oscilloscope.',
    'The word “robot” comes from a Czech word meaning forced labour.',
    'Venus spins backwards compared with most planets.',
    'Vending machines are older than the first computers.',
    'A cloud can weigh more than a million pounds.',
    'Peanuts are not nuts. They are legumes, like peas and lentils.',
    'Octopuses can change colour in less than a second.',
    'The Great Wall of China is not visible from the Moon with the naked eye.',
    'Crows can remember human faces for years.',
    'The first photograph ever taken took about eight hours to expose.',
    'The Dead Wave campaign has eight story chapters and a finale.',
    'Wordle has been played by millions of people, one word a day.',
    'Stickman Wars has a bestiary that counts every enemy you defeat.',
    'Zombie Defense lets you chain towers into combos for extra damage.',
    'Adventure Quest keeps a journal of every message you have seen.',
    'The arcade has more than fifty games, and XenOS can launch many of them.'
  ];
  const QUOTES2=[
    '"Premature optimisation is the root of all evil." — Donald Knuth',
    '"Weeks of coding can save you hours of planning." — unknown',
    '"First, solve the problem. Then, write the code." — John Johnson',
    '"The only way to learn a new programming language is by writing programs in it." — Dennis Ritchie',
    '"Code is like humour. When you have to explain it, it’s bad." — Cory House',
    '"Done is better than perfect." — Sheryl Sandberg',
    '"A journey of a thousand miles begins with a single step." — Lao Tzu',
    '"You miss 100% of the shots you do not take." — Wayne Gretzky'
  ];
  const KB2=[
    [/\bcapital of (russia)\b/,['The capital of Russia is Moscow.']],
    [/\bcapital of (mexico)\b/,['The capital of Mexico is Mexico City.']],
    [/\bcapital of (argentina)\b/,['The capital of Argentina is Buenos Aires.']],
    [/\bcapital of (south korea|korea)\b/,['The capital of South Korea is Seoul.']],
    [/\bcapital of (thailand)\b/,['The capital of Thailand is Bangkok.']],
    [/\bcapital of (greece)\b/,['The capital of Greece is Athens.']],
    [/\bcapital of (norway)\b/,['The capital of Norway is Oslo.']],
    [/\bcapital of (kenya)\b/,['The capital of Kenya is Nairobi.']],
    [/\bcapital of (usa|united states|america)\b/,['The capital of the United States is Washington, D.C.']],
    [/\bcapital of (uk|united kingdom|england)\b/,['The capital of the United Kingdom is London.']],
    [/\bwho (was|is) (newton|isaac newton)\b/,['Isaac Newton described gravity and the laws of motion.']],
    [/\bwho (was|is) (curie|marie curie)\b/,['Marie Curie discovered radium and polonium and won two Nobel Prizes.']],
    [/\bwho (was|is) (darwin|charles darwin)\b/,['Charles Darwin proposed natural selection as the way species change over time.']],
    [/\bwhat is evolution\b/,['Evolution is the change in the traits of living things over many generations, driven mostly by natural selection.']],
    [/\bwhat is a (volcano|earthquake)\b/,['A volcano is an opening where molten rock escapes. An earthquake is the shaking caused when rock plates in the crust slip.']],
    [/\bwhat is (a )?(star|galaxy)\b/,['A star is a huge ball of burning gas. A galaxy is a huge group of stars, gas and dust held together by gravity.']],
    [/\bwhat is (the )?water cycle\b/,['Water evaporates, rises, cools into clouds, falls as rain or snow, and flows back to the seas.']],
    [/\bwhat is (a )?recipe for (pancakes|pancake)\b/,['Mix one cup of flour, one egg, one cup of milk and a pinch of salt. Cook small rounds in a hot pan until golden.']],
    [/\bhow do (i|you) (boil|cook) (an |a )?egg\b/,['Put the egg in boiling water for 9 minutes for hard-boiled, or 6 minutes for a soft yolk, then cool it in cold water.']],
    [/\bhow do (i|you) (center|centre) a div\b/,['With flexbox: put display:flex;justify-content:center;align-items:center; on the parent element.']],
    [/\bwhat is (a )?git\b|\bwhat is github\b/,['Git tracks changes in your files so you can undo them and work with others. GitHub is a website that hosts Git projects online.']],
    [/\bwhat is (a )?framework\b/,['A framework is a ready-made structure for building software, so you do not have to write all the common parts yourself.']],
    [/\bwhat is (a )?server\b/,['A server is a computer that waits for requests from other computers and sends back what they ask for.']],
    [/\bwhat is (a )?browser\b/,['A browser is the app that downloads web pages, runs their code and shows them to you.']],
    [/\bwhat is (a )?compiler\b/,['A compiler turns code written in a language people understand into machine code the computer can run.']],
    [/\bwhat is (a )?cpu\b/,['The CPU is the chip that carries out the instructions in a program. It is the brain of the computer.']],
    [/\bwhat is (a )?pixel\b/,['A pixel is the smallest dot on a screen. Screens are grids of millions of them, each one a single colour.']],
    [/\bwhat is (a )?frame ?rate\b|\bwhat is fps\b/,['Frame rate is how many pictures a screen shows each second. 60 FPS looks very smooth in a game.']],
    [/\bwhat is (a )?hash\b/,['A hash is a short fixed-size fingerprint computed from data. The same input always gives the same hash.']],
    [/\bwhat is (a )?cookie\b/,['A cookie is a small piece of data a website stores in your browser, such as a login or a setting.']],
    [/\bwhat is (a )?local ?storage\b/,['Local storage lets a web page save small bits of data in your browser, even after you close the tab.']],
    [/\bwhat is (a )?sprite\b/,['A sprite is a small picture or animated image that moves around the screen in a game.']],
    [/\bwhat is (a )?physics engine\b/,['A physics engine simulates gravity, collisions and motion so things in a game move in believable ways.']],
    [/\bwhat is (a )?boss\b/,['A boss is a tough enemy, usually at the end of a level or a set of waves, that tests everything you have learned.']],
    [/\bwhat is (a )?combo\b/,['A combo is a chain of successful actions in a row. Chaining them usually gives a bigger reward.']],
    [/\bgive me (a )?tip\b|\bany tips\b/,['Tip: play a game, lose, and try once more immediately. Your second run is usually the one that teaches you the most.']],
    [/\bwhat is your favourite (game|colour|color|food)\b/,['Mine is the one you are playing right now. Colour: teal, obviously. Food: whatever you bring me as a metaphor.']],
    [/\bhow many (letters|words) (are )?in (the )?alphabet\b/,['The English alphabet has 26 letters, from A to Z.']],
    [/\bhow many (grams|kilograms|kg) in (a )?pound\b/,['One pound is about 0.45 kilograms, or about 454 grams.']],
    [/\bhow many (feet|centimetres|cm|inches) in (a )?metre\b/,['One metre is about 3.28 feet or 39.37 inches, or 100 centimetres.']],
    [/\bhow many (hours|seconds|minutes) (in|are in) (a )?(week|hour|minute)\b/,['A week has 168 hours. An hour has 3,600 seconds and a minute has 60 seconds.']]
  ];
  const STORY_PARTS={
    hero:['a shy zombie','a brave stickman','a lost robot','a clever fox','a sleepy wizard','a determined ninja'],
    place:['a haunted arcade','a snowy mountain','a sunken pirate ship','a city made of candy','a jungle full of puzzles','a space station'],
    goal:['find the lost coin','win a high score','make a friend','escape before midnight','beat the final boss','bake the perfect cake'],
    twist:['but the coin was in their pocket the whole time','until the boss turned out to be very polite','and the friend was a talking cactus','but a dragon offered them a shortcut','then the whole level rewound to the start','and everyone cheered, even the dragon']
  };
  function makeStory(seed){
    const h=pick(STORY_PARTS.hero),p=pick(STORY_PARTS.place),g=pick(STORY_PARTS.goal),tw=pick(STORY_PARTS.twist);
    const who=seed?seed.replace(/[^a-z ]/gi,'').trim():'';
    const lead=who?'Once upon a time, '+who+' wanted to ':'Once upon a time, '+h+' in '+p+' wanted to ';
    return lead+g+'. '+'They tried and tried, '+tw+'. The end. 📖';
  }
  function recommendGame(t){
    const want=/shoot|zombie|fps/.test(t)?'shooter':/puzzle|brain|think/.test(t)?'puzzle':/race|car|fast/.test(t)?'racing':/2 ?player|friend|together|versus|co-?op/.test(t)?'2player':/sport|ball|golf|bowl|dart/.test(t)?'sports':/arcade|quick/.test(t)?'arcade':null;
    const pool=typeof GAMES!=='undefined'?GAMES:[];
    const list=want?pool.filter(g=>g.tag===want||g.genre.toLowerCase().includes(want)):pool;
    if(!list.length)return 'I cannot find a game like that, sorry!';
    const pickG=pick(list);
    return 'Try '+pickG.emoji+' '+pickG.name+' ('+pickG.genre+'). '+(list.length>1?'There are '+list.length+' games like that in the arcade.':'');
  }
  function listGames(){
    const pool=typeof GAMES!=='undefined'?GAMES:[];
    if(!pool.length)return 'The arcade is still loading.';
    const names=pool.slice(0,18).map(g=>g.emoji+' '+g.name);
    return 'Here are some games: '+names.join(', ')+'… and '+Math.max(0,pool.length-18)+' more. Open the arcade to play!';
  }
  function wordTools(t,raw){
    const m=raw.match(/^\/(upper|lower|count|palindrome|reverse|letters|vowels)\s*(.*)$/i);
    if(!m)return null;
    const cmd=m[1].toLowerCase(),text=m[2];
    if(!text)return 'Give me some text after the command.';
    if(cmd==='upper')return text.toUpperCase();
    if(cmd==='lower')return text.toLowerCase();
    if(cmd==='reverse')return [...text].reverse().join('');
    if(cmd==='count'){const w=text.trim().split(/\s+/).length;return w+' word'+(w===1?'':'s')+', '+text.length+' characters'}
    if(cmd==='letters')return [...text.replace(/[^a-z]/gi,'')].length+' letters';
    if(cmd==='vowels')return (text.match(/[aeiou]/gi)||[]).length+' vowels';
    const clean=text.toLowerCase().replace(/[^a-z]/g,'');
    return clean&&clean===[...clean].reverse().join('')?'Yes, "'+text+'" is a palindrome! 🪞':'No, "'+text+'" is not a palindrome.';
  }
  function setReminder(arg){
    const m=arg.match(/^(\d+)\s*(s|sec|m|min|minutes?|seconds?)?\s*(.*)$/i);
    if(!m)return 'Try /timer 30s or /timer 2m to be reminded later.';
    const n=+m[1],unit=(m[2]||'m').toLowerCase();
    const secs=unit.startsWith('s')?n:n*60;
    if(secs<1||secs>3600)return 'Pick between 1 second and 60 minutes.';
    const what=m[3]||'Time is up!';
    setTimeout(()=>add('⏰ Reminder: '+what,'bot'),secs*1000);
    return 'Okay, I will remind you in '+(unit.startsWith('s')?n+' seconds':n+' minutes')+'.';
  }
  function extraCommand(t,raw){
    const [cmd,...rest]=raw.split(/\s+/);
    const arg=rest.join(' ');
    if(cmd.toLowerCase()==='/timer')return setReminder(arg);
    if(cmd.toLowerCase()==='/story')return makeStory(arg);
    if(cmd.toLowerCase()==='/games')return listGames();
    if(cmd.toLowerCase()==='/recommend')return recommendGame(arg.toLowerCase());
    if(cmd.toLowerCase()==='/tip')return pick(FACTS2);
    return null;
  }
  const routeBase=routeReply;
  const routeReply2=function(raw){
    const t=raw.toLowerCase().trim();
    // slash commands work during a mini-game too; plain chat is paused while a game runs
    if(!game||raw.trim().startsWith('/')){
      const ex=extraCommand(t,raw.trim());
      if(ex!==null)return ex;
      const wt=wordTools(t,raw.trim());
      if(wt!==null)return wt;
      if(/\b(recommend|suggest)\b.*\bgame\b|\bwhat game\b|\bgame should i\b/.test(t))return recommendGame(t);
      if(/\b(list|show) (the )?games\b|\bwhat games\b/.test(t))return listGames();
      if(/\btell me a story\b|\bstory about\b/.test(t))return makeStory(t.replace(/.*story about\s*/,'').replace(/^tell me a story\s*$/,''));
      const kb2=knowledgeReply2(t);
      if(kb2)return kb2;
    }
    return routeBase(raw);
  };
  function knowledgeReply2(t){for(const [re,ans] of KB2){if(re.test(t))return pick(ans)}return null}
  reply=function(raw){return E(routeReply2(raw))};
  JOKES.push(...JOKES2);
  FACTS.push(...FACTS2);
  QUOTES.push(...QUOTES2);
  TRIVIA.push(...TRIVIA2);
  HANG_WORDS.push(...HANG_WORDS2);
  /* ===== XENBOT EXTENSION 3: tic-tac-toe, unit converter, time zones, mood, small talk and small tools ===== */

  /* ---- tic-tac-toe against the bot ---- */
  const TTT_LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  function tttWinner(b){
    for(const [a,c,d] of TTT_LINES){if(b[a]&&b[a]===b[c]&&b[a]===b[d])return b[a]}
    return b.every(Boolean)?'draw':null;
  }
  function tttBoardText(b){
    const sym=i=>b[i]||String(i+1);
    return [0,3,6].map(r=>' '+sym(r)+' | '+sym(r+1)+' | '+sym(r+2)).join('\n---+---+---\n');
  }
  function tttBotMove(b){
    const free=b.map((v,i)=>v?null:i).filter(i=>i!==null);
    const tryWin=s=>{for(const i of free){const c=b.slice();c[i]=s;if(tttWinner(c)===s)return i}return null};
    const win=tryWin('O');if(win!==null)return win;
    const block=tryWin('X');if(block!==null)return block;
    if(!b[4])return 4;
    const corners=[0,2,6,8].filter(i=>!b[i]);
    if(corners.length)return pick(corners);
    return pick(free);
  }
  function startTtt(){
    game={type:'ttt',b:Array(9).fill(''),turn:'X'};
    return 'Tic-tac-toe! You are X. Type a square number from 1 to 9. Type "stop" to quit.\n\n'+tttBoardText(game.b);
  }
  function tttStep(t){
    const n=Math.floor(Number(t));
    if(!/^[1-9]$/.test(t))return 'Pick a square from 1 to 9.';
    const i=n-1;
    if(game.b[i])return 'That square is taken. Pick another.';
    game.b[i]='X';
    let w=tttWinner(game.b);
    if(w){const res=w==='X'?'You win! 🏆':w==='O'?'I win! 🤖':'A draw! 🤝';const out=tttBoardText(game.b)+'\n\n'+res;game=null;return out}
    const mv=tttBotMove(game.b);
    game.b[mv]='O';
    w=tttWinner(game.b);
    if(w){const res=w==='O'?'I win! 🤖':w==='draw'?'A draw! 🤝':'';const out=tttBoardText(game.b)+'\n\n'+res;game=null;return out}
    return tttBoardText(game.b)+'\n\nYour move.';
  }

  /* ---- unit converter: /convert 10 km to miles ---- */
  const UNITS={
    km:{t:'length',f:1000},m:{t:'length',f:1},cm:{t:'length',f:.01},mm:{t:'length',f:.001},mi:{t:'length',f:1609.344},miles:{t:'length',f:1609.344},mile:{t:'length',f:1609.344},ft:{t:'length',f:.3048},feet:{t:'length',f:.3048},foot:{t:'length',f:.3048},in:{t:'length',f:.0254},inch:{t:'length',f:.0254},inches:{t:'length',f:.0254},yd:{t:'length',f:.9144},yard:{t:'length',f:.9144},yards:{t:'length',f:.9144},
    kg:{t:'mass',f:1000},g:{t:'mass',f:1},lb:{t:'mass',f:453.592},lbs:{t:'mass',f:453.592},pound:{t:'mass',f:453.592},pounds:{t:'mass',f:453.592},oz:{t:'mass',f:28.3495},ounce:{t:'mass',f:28.3495},ounces:{t:'mass',f:28.3495},
    l:{t:'volume',f:1},litre:{t:'volume',f:1},litres:{t:'volume',f:1},liter:{t:'volume',f:1},ml:{t:'volume',f:.001},gal:{t:'volume',f:3.78541},gallon:{t:'volume',f:3.78541},gallons:{t:'volume',f:3.78541}
  };
  const TEMP_NAMES=['c','celsius','f','fahrenheit','k','kelvin'];
  function convertText(raw){
    const m=raw.match(/^\/convert\s+(-?[\d.]+)\s*([a-z]+)\s+(?:to|in)\s+([a-z]+)$/i);
    if(!m)return 'Try: /convert 10 km to miles, /convert 100 f to c, or /convert 2 lb to kg.';
    const v=+m[1],from=m[2].toLowerCase(),to=m[3].toLowerCase();
    const tempTo={c:'c',celsius:'c',f:'f',fahrenheit:'f',k:'k',kelvin:'k'};
    if(TEMP_NAMES.includes(from)&&TEMP_NAMES.includes(to)){
      const a=tempTo[from],b=tempTo[to];
      const c=a==='c'?v:a==='f'?(v-32)*5/9:v-273.15;
      const out=b==='c'?c:b==='f'?c*9/5+32:c+273.15;
      return v+' '+from.toUpperCase()+' = '+(Math.round(out*100)/100)+' '+to.toUpperCase();
    }
    const A=UNITS[from],B=UNITS[to];
    if(!A||!B)return 'I do not know one of those units yet. I know length, mass, volume and temperature.';
    if(A.t!==B.t)return 'Those units measure different things, so I cannot convert them.';
    const out=v*A.f/B.f;
    return v+' '+from+' = '+(Math.round(out*10000)/10000)+' '+to;
  }

  /* ---- time zones: "what time is it in tokyo" ---- */
  const ZONES={tokyo:'Asia/Tokyo',london:'Europe/London',paris:'Europe/Paris',berlin:'Europe/Berlin',sydney:'Australia/Sydney','new york':'America/New_York',nyc:'America/New_York',chicago:'America/Chicago',denver:'America/Denver','los angeles':'America/Los_Angeles','san francisco':'America/Los_Angeles',dubai:'Asia/Dubai',mumbai:'Asia/Kolkata',delhi:'Asia/Kolkata',singapore:'Asia/Singapore',seoul:'Asia/Seoul',beijing:'Asia/Shanghai',rome:'Europe/Rome',madrid:'Europe/Madrid',cairo:'Africa/Cairo',toronto:'America/Toronto',auckland:'Pacific/Auckland'};
  function timeIn(t){
    const m=t.match(/time (?:is it )?in ([a-z ]+)\??$/);
    if(!m)return null;
    const place=m[1].trim();
    const zone=ZONES[place];
    if(!zone)return 'I know clocks in: '+Object.keys(ZONES).join(', ')+'.';
    try{
      return 'It is '+new Date().toLocaleTimeString([], {timeZone:zone,hour:'2-digit',minute:'2-digit'})+' in '+place.replace(/\b\w/g,c=>c.toUpperCase())+'.';
    }catch(e){return 'Sorry, I could not read that clock.'}
  }

  /* ---- mood: the bot notices how you feel and answers kindly ---- */
  const MOOD_WORDS={good:/\b(happy|great|good|awesome|excited|fun|love|yay)\b/,bad:/\b(sad|bored|tired|angry|mad|stressed|lonely|upset|lost)\b/};
  function moodReply(t){
    if(MOOD_WORDS.bad.test(t)){
      return pick(['That sounds rough. Want a joke, or should I just listen?','I’m sorry you feel that way. A quick game might help. Try /play trivia.','Take a breath. You can tell me about it, or let’s play something light.']);
    }
    if(MOOD_WORDS.good.test(t)){
      return pick(['That is wonderful to hear! 🎉','Love that energy. Want to play something?','Great! Keep that feeling going.']);
    }
    return null;
  }

  /* ---- small talk: patterns for the everyday things people say ---- */
  const SMALLTALK=[
    [/^(ok|okay|alright|cool|sure|yep|yeah|yes|no|nope|meh)\b[.!]*$/,['Okay! What next?','Got it. Anything else on your mind?','Sounds good to me.']],
    [/\bwhat (do|can) you do\b/,['I chat, do maths, tell jokes and facts, run mini-games and keep notes and to-dos. Type /help for the full list.']],
    [/\bwhat('s| is) up\b|\bwhat are you doing\b/,['Just waiting in this window for a friend to talk to. That’s you! 😊']],
    [/\bwho made you\b|\bwho built you\b/,['I was built by the XEN GAMES team as a small offline buddy.']],
    [/\bgood night\b|\bnight\b|\bgoing to sleep\b/,['Good night! Sleep well and come back for more games tomorrow. 🌙']],
    [/\bi('m| am) (hungry|starving)\b/,['Snack time! Try some fruit, or make toast with something you like. 🍞']],
    [/\bi('m| am) (bored)\b/,['Let’s fix that. Try /play hangman, /play trivia, or ask me to recommend a game.']],
    [/\bi (love|like) you\b/,['That’s very kind! I like you too, as much as a bot can. 💚']],
    [/\bdo you dream\b/,['I dream in lines of code. Mostly with semicolons. 😴']],
    [/\bcan you help\b|\bhelp me\b/,['Of course! Tell me what you need, or type /help to see my commands.']],
    [/\bwhat should i do\b/,['Pick one game from the arcade you have not tried yet and give it five minutes.']],
    [/\bthat('s| is) (funny|hilarious)\b|\blol\b|\bhaha\b/,['Thanks, I practise a lot. 😄']],
    [/\bwhat('s| is) your (name|job)\b/,['I am XenBot, and my job is keeping you company inside XEN GAMES.']],
    [/\bhow (is|was) your day\b/,['It has been very quiet and very productive. Thanks for asking! ☀️']],
    [/\bsorry\b/,['No need to be sorry. We are all learning.']],
    [/\bwhat is the weather\b|\bhow is the weather\b/,['I cannot see the sky from here, sorry. Look outside for the real answer! 🌤️']],
    [/\bwhat (was|is) yesterday\b/,['Yesterday is history. For today’s date, ask me "what is the date".']]
  ];
  function smalltalkReply(t){for(const [re,ans] of SMALLTALK){if(re.test(t))return pick(ans)}return null}

  /* ---- small tools: anagram check, name picker and fortune ---- */
  function anagramCheck(raw){
    const m=raw.match(/^\/anagram\s+(\S+)\s+(\S+)$/i);
    if(!m)return 'Try /anagram listen silent to check two words.';
    const key=w=>w.toLowerCase().replace(/[^a-z]/g,'').split('').sort().join('');
    return key(m[1])&&key(m[1])===key(m[2])?'Yes! "'+m[1]+'" and "'+m[2]+'" are anagrams. 🔀':'No, those are not anagrams of each other.';
  }
  function pickName(raw){
    const count=Math.min(10,Math.max(1,+((raw.match(/\d+/)||[1])[0])));
    const first=['Pixel','Byte','Nova','Rune','Turbo','Echo','Sable','Comet','Glitch','Quill'];
    const last=['Fox','Wolf','Spark','Raven','Hive','Bolt','Mint','Drift','Ember','Vale'];
    return Array.from({length:count},()=>pick(first)+pick(last)).join(', ');
  }
  const FORTUNES=['A good game is coming your way.','Your next high score is closer than you think.','Someone will beat your score, and that is fine. Play again!','Patience will win the boss fight.','A surprise notification is headed your way. 🔔','You will find a secret in a game you thought you knew.','Stretch, drink some water, then go back for one more try.','Trust your instincts on the next puzzle.'];

  /* ---- routing for this block ---- */
  const routeBase2=routeReply2;
  const routeReply3=function(raw){
    const t=raw.toLowerCase().trim();
    const rr=raw.trim();
    if(!game||rr.startsWith('/')){
      if(/^\/help$/i.test(rr))return routeBase2(raw)+HELP_EXTRA;
      if(/^\/convert\b/i.test(rr))return convertText(rr);
      if(/^\/anagram\b/i.test(rr))return anagramCheck(rr);
      if(/^\/names?\b/i.test(rr))return pickName(rr);
      if(/^\/fortune\b/i.test(rr))return pick(FORTUNES);
      if(/^\/ttt\b|tic.?tac.?toe/.test(t))return startTtt();
      const tm=timeIn(t);
      if(tm)return tm;
      const mood=moodReply(t);
      if(mood)return mood;
      const st=smalltalkReply(t);
      if(st)return st;
    }else if(game.type==='ttt'&&!rr.startsWith('/')){
      if(t==='stop'){game=null;return 'Okay, we stopped the game. 👍'}
      return tttStep(t);
    }
    return routeBase2(raw);
  };
  reply=function(raw){return E(routeReply3(raw))};
  /* the help text also lists the commands added in this block */
  const HELP_EXTRA='\nMore: /ttt (tic-tac-toe), /convert 10 km to miles, "time in tokyo", /anagram a b, /names 3, /fortune, /games, /recommend, /story, /timer 2m.';
  /* ===== XENBOT EXTENSION 4: riddles, word chain, would-you-rather and compliments ===== */
  const RIDDLES=[
    {q:'What has keys but cannot open locks?',a:['piano','keyboard']},
    {q:'What gets wetter the more it dries?',a:['towel']},
    {q:'What has a head and a tail but no body?',a:['coin']},
    {q:'What has hands but cannot clap?',a:['clock','watch']},
    {q:'What can you catch but never throw?',a:['cold','breath']},
    {q:'What goes up but never comes down?',a:['age','time']},
    {q:'What has teeth but cannot bite?',a:['comb','zip','zipper','saw']},
    {q:'What runs all around a town but never moves?',a:['road','fence','wall']},
    {q:'The more you take, the more you leave behind. What am I?',a:['footsteps','steps','footstep']},
    {q:'What has one eye but cannot see?',a:['needle']},
    {q:'What begins with T, ends with T, and has T in it?',a:['teapot','toilet','tent']},
    {q:'What is always in front of you but cannot be seen?',a:['future']},
    {q:'What gets bigger the more you take away?',a:['hole']},
    {q:'I speak without a mouth and hear without ears. What am I?',a:['echo']},
    {q:'What has many rings but no fingers?',a:['phone','tree']}
  ];
  const WOULD=[
    'Would you rather have infinite lives or infinite ammo?',
    'Would you rather play only arcade games forever, or only puzzles forever?',
    'Would you rather be able to fly or be invisible?',
    'Would you rather fight a zombie horde or a dragon?',
    'Would you rather never use a phone again or never play a video game again?',
    'Would you rather have the boss fight of your dreams or a perfect combo every time?',
    'Would you rather explore space or the deep ocean?',
    'Would you rather speak every language or talk to animals?',
    'Would you rather be a stickman or a zombie for a day?',
    'Would you rather have pizza for every meal or no pizza ever again?'
  ];
  const COMPLIMENTS=[
    'You have a great sense of humour, and that makes conversations better.',
    'You try again after losing, and that is a real skill.',
    'You are kinder than you think, and it shows.',
    'Your curiosity is contagious. Keep asking questions!',
    'You make a tough puzzle look easy.',
    'Your energy lights up the whole chat.'
  ];
  const WORD_CHAIN_START=['planet','tiger','orange','magic','rocket','keyboard','ladder','river','castle','sunset'];
  function startRiddle(){
    const r=pick(RIDDLES);
    game={type:'riddle',r,tries:2};
    return 'Riddle time! You get two tries. Type "hint" to hear the first letter, or "stop" to quit.\n\n'+r.q;
  }
  function riddleStep(t){
    const r=game.r;
    if(t==='hint'){return 'It starts with “'+r.a[0][0].toUpperCase()+'”.'}
    if(r.a.some(a=>t.includes(a))){stats.riddles=(stats.riddles||0)+1;saveStats();game=null;return '🧠 Correct! Well solved.'}
    game.tries--;
    if(game.tries<=0){const a=r.a[0];game=null;return '❌ No more tries. It was “'+a+'”.'}
    return 'Not quite. One more try.';
  }
  function startWordChain(){
    const w=pick(WORD_CHAIN_START);
    game={type:'chain',last:w,used:new Set([w]),score:0};
    return 'Word chain! Give a new word that starts with the last letter of “'+w+'”. Type "stop" to finish.';
  }
  function chainStep(t){
    const word=t.replace(/[^a-z]/g,'');
    if(!word)return 'Type a word, please.';
    const need=game.last[game.last.length-1];
    if(word[0]!==need)return 'It must start with “'+need+'”.';
    if(game.used.has(word))return 'Already used. Pick a different word.';
    if(word.length<3)return 'Make it at least three letters.';
    game.used.add(word);game.score++;
    game.last=word;
    const nextLetter=word[word.length-1];
    const bot=pick(['apple','elephant','tent','turtle','echo','orbit','table','eagle','ocean','night','tiger','dragon','ninja','zebra','gold','mouse','robot','quest','tower','yellow'].filter(w=>w[0]===nextLetter&&!game.used.has(w)).concat([null]));
    if(!bot){return 'You win this round with '+word+'! I cannot think of a word for “'+nextLetter+'”. Score: '+game.score+'. Type "stop" to finish.'}
    game.used.add(bot);game.last=bot;
    return 'Nice! ✅ My word: '+bot+'. Your turn, starting with “'+bot[bot.length-1]+'”.';
  }
  function startWouldRather(){
    game={type:'wr'};
    return pick(WOULD)+' Type 1 or 2 — or just type your choice. Type "stop" to finish.';
  }
  function wrStep(t){
    const choices=['1','2','a','b'];
    if(!choices.includes(t))return 'Pick 1 or 2, or type "stop".';
    const bot=pick(['1','2']);
    return 'Interesting pick! I would probably go for '+(bot==='1'?'the first':'the second')+' option. Another one?\n\n'+pick(WOULD);
  }
  function complimentText(raw){
    const m=raw.match(/^\/compliment\s*(.*)$/i);
    const who=m&&m[1]?m[1].trim():'';
    return (who?who+', ':'')+pick(COMPLIMENTS);
  }
  const routeBase3=routeReply3;
  const routeReply4=function(raw){
    const t=raw.toLowerCase().trim();
    const rr=raw.trim();
    if(game&&!rr.startsWith('/')){
      if(game.type==='riddle')return riddleStep(t);
      if(game.type==='chain')return chainStep(t);
      if(game.type==='wr')return wrStep(t);
    }
    if(!game||rr.startsWith('/')){
      if(/^\/riddle\b/i.test(rr))return startRiddle();
      if(/^\/chain\b/i.test(rr))return startWordChain();
      if(/^\/wouldyou|^\/wr\b/i.test(rr))return startWouldRather();
      if(/^\/compliment\b/i.test(rr))return complimentText(rr);
    }
    if(!game&&/\b(riddle|puzzle me)\b/.test(t))return startRiddle();
    if(!game&&/\bword chain\b/.test(t))return startWordChain();
    if(!game&&/\bwould you rather\b/.test(t))return startWouldRather();
    if(!game&&/\bcompliment me\b/.test(t))return complimentText('');
    return routeBase3(raw);
  };
  reply=function(raw){return E(routeReply4(raw))};
  /* ===== XENBOT EXTENSION 5: a larger knowledge base, more trivia and more word bank ===== */
  const KB3=[
    [/\bcapital of (poland)\b/,['The capital of Poland is Warsaw.']],
    [/\bcapital of (sweden)\b/,['The capital of Sweden is Stockholm.']],
    [/\bcapital of (portugal)\b/,['The capital of Portugal is Lisbon.']],
    [/\bcapital of (netherlands|holland)\b/,['The capital of the Netherlands is Amsterdam.']],
    [/\bcapital of (turkey)\b/,['The capital of Turkey is Ankara.']],
    [/\bcapital of (vietnam)\b/,['The capital of Vietnam is Hanoi.']],
    [/\bcapital of (peru)\b/,['The capital of Peru is Lima.']],
    [/\bcapital of (nigeria)\b/,['The capital of Nigeria is Abuja.']],
    [/\bcapital of (new zealand)\b/,['The capital of New Zealand is Wellington.']],
    [/\bcapital of (ireland)\b/,['The capital of Ireland is Dublin.']],
    [/\bwho (was|is) (tesla|nikola tesla)\b/,['Nikola Tesla was an inventor known for alternating current and the electric motor.']],
    [/\bwho (was|is) (edison|thomas edison)\b/,['Thomas Edison developed a practical electric light bulb and many other inventions.']],
    [/\bwho (was|is) (ada lovelace|lovelace)\b/,['Ada Lovelace wrote the first algorithm meant for a machine, in the 1840s.']],
    [/\bwho (was|is) (alan turing|turing)\b/,['Alan Turing helped crack codes in the Second World War and laid the foundations of computer science.']],
    [/\bwho (was|is) (leonardo|da vinci)\b/,['Leonardo da Vinci was a painter, inventor and scientist who lived in Renaissance Italy.']],
    [/\bwho (was|is) (mozart)\b/,['Wolfgang Amadeus Mozart was an Austrian composer who wrote over 600 works.']],
    [/\bwhat is (the )?moon made of\b/,['The Moon is mostly rock and dust. It has no water on the surface and no air to breathe.']],
    [/\bwhat is (the )?sun made of\b/,['The Sun is mostly hydrogen and helium gas, held together by its own gravity.']],
    [/\bwhy is the sky blue\b/,['Air scatters blue light from the Sun more than other colours, so the sky looks blue to us.']],
    [/\bwhy do (we|i) (sleep|yawn)\b/,['Sleep rests the brain and body and helps memory. Yawning may help cool the brain and wake us up, though scientists are still studying it.']],
    [/\bwhy is the ocean salty\b/,['Rivers carry tiny amounts of salt from rocks into the sea. Water evaporates but the salt stays behind.']],
    [/\bwhat causes (rain|thunder)\b/,['Rain forms when water vapour cools and joins into droplets. Thunder is the sound of air heated fast by lightning.']],
    [/\bwhat is (a )?rainbow\b/,['A rainbow happens when sunlight is split into colours by raindrops that act like tiny prisms.']],
    [/\bwhat is (a )?magnet\b/,['A magnet pulls on iron, steel and some other metals. It has a north pole and a south pole.']],
    [/\bwhat is (an? )?electron\b/,['An electron is a tiny particle with a negative charge. Electricity is the flow of electrons.']],
    [/\bwhat is (a )?(virus|bacteria)\b/,['Bacteria are tiny living cells, and many are helpful. Viruses are much smaller and need a host cell to multiply.']],
    [/\bwhat is (a )?vaccine\b/,['A vaccine trains the immune system to recognise a germ safely, so the body can fight it off later.']],
    [/\bhow do (i|you) (save|back ?up) (my )?(game|progress)\b/,['In XEN GAMES, most games save automatically in your browser. Export or copy your save from the game’s settings if it has one.']],
    [/\bhow do (i|you) (get|buy) premium\b/,['Premium games unlock with a premium code. Redeem one from the arcade’s premium button.']],
    [/\bhow do (i|you) (play|start) (a )?(2 ?player|two player|multiplayer)\b/,['Pick a 2-player game in the arcade. Some games use the same keyboard, and others connect two people online.']],
    [/\bwhat is (a )?high score\b/,['A high score is the best result you have set in a game. XEN GAMES saves yours in your browser.']],
    [/\bhow do (i|you) (reset|restart) (a )?game\b/,['Close the game with the back button or the close control, then open it again. Most games start fresh each time.']],
    [/\bcan (i|you) (cheat|hack)\b/,['I would rather you did not. Games are more fun when you earn the win yourself. 😉']],
    [/\bwhat is the best (game|arcade game)\b/,['Honestly, the best game is the one you are enjoying right now. If you want a recommendation, ask me for one!']],
    [/\bdo you (sleep|eat|drink)\b/,['I do not need food or sleep. I just wait patiently for your next message. ⏳']],
    [/\bwhat is your (favourite|favorite) (animal|movie|book|song)\b/,['A dolphin, because they are clever and friendly. I also like anything with a good plot twist. 🐬']],
    [/\bwhat is (a )?bit\b/,['A bit is the smallest unit of data a computer uses. It is either a 0 or a 1.']],
    [/\bwhat is (a )?byte\b/,['A byte is eight bits. It can hold one letter of text, or a number from 0 to 255.']],
    [/\bhow many (bits|bytes) in (a )?kilobyte\b/,['A kilobyte is 1,024 bytes in computing terms, though some people use 1,000.']],
    [/\bwhat is (the )?internet\b/,['The internet is a huge network of computers that send information to each other using agreed rules called protocols.']],
    [/\bwhat is (a )?password\b/,['A password is a secret that proves who you are. Use long, unique passwords, and a password manager helps a lot.']],
    [/\bwhat is (2fa|two.?factor)\b/,['Two-factor authentication asks for a second proof, like a code from your phone, as well as your password.']],
    [/\bwhat is (a )?phishing\b/,['Phishing is a trick where someone pretends to be a trusted source to get your password or money. Never type secrets into links from strangers.']],
    [/\bhow do (i|you) stay safe online\b/,['Use unique passwords, turn on two-factor login, keep your software updated and be careful with links from strangers.']],
    [/\bwhat is (a )?podcast\b/,['A podcast is a show you can listen to whenever you like, usually released as a series of audio episodes.']],
    [/\bwhat is (a )?meme\b/,['A meme is an idea or picture that spreads quickly from person to person, often with a joke attached. 😂']],
    [/\bwhat is (a )?emoji\b/,['An emoji is a small picture you can type, like 🙂 or 🚀, used to show feelings or add a little extra meaning.']],
    [/\bwhat is (the )?speed of (a )?(cheetah|lion)\b/,['A cheetah can reach about 110 km/h in short bursts. A lion can run at about 80 km/h for short distances.']],
    [/\bhow (many|much) (water|water in) (should i drink|a day)\b/,['A common guideline is about 2 litres a day, but needs vary. Drink more when it is hot or you are active.']],
    [/\bhow many (calories|kcal) (should i|do i) (eat|need)\b/,['It depends on age, size and activity. A doctor or dietitian can give you a good target.']],
    [/\bwhat is (a )?(vitamin|mineral)\b/,['Vitamins and minerals are nutrients your body needs in small amounts to work properly. A varied diet usually covers them.']]
  ];
  const TRIVIA3=[
    {q:'Which planet has the shortest day?',a:['jupiter']},
    {q:'What is the chemical symbol for sodium?',a:['na']},
    {q:'What is the largest ocean on Earth?',a:['pacific']},
    {q:'How many colours are in a rainbow?',a:['7','seven']},
    {q:'What is the capital of Italy?',a:['rome']},
    {q:'What is the largest bird by wingspan?',a:['wandering albatross','albatross']},
    {q:'Which fish can change its gender?',a:['clownfish','clown fish']},
    {q:'What is the study of the stars called?',a:['astronomy']},
    {q:'Which sea creature has eight arms?',a:['octopus']},
    {q:'What is the unit of electrical resistance?',a:['ohm']},
    {q:'What is the most common element in the universe?',a:['hydrogen']},
    {q:'Which blood type is the universal donor?',a:['o negative','o-','o']},
    {q:'What is the currency of the United Kingdom?',a:['pound','pounds','sterling']},
    {q:'How many bits make a byte?',a:['8','eight']},
    {q:'Which musical instrument has 88 keys?',a:['piano']},
    {q:'What is the closest star to Earth?',a:['sun']},
    {q:'How many hours does it take Earth to spin once?',a:['24','twenty four','twenty-four']},
    {q:'What is the capital of South Africa, executive capital?',a:['pretoria']},
    {q:'What is the national flower of Japan?',a:['chrysanthemum','cherry blossom','sakura']},
    {q:'What is the process plants use to make food called?',a:['photosynthesis']},
    {q:'What is the largest land animal?',a:['elephant']},
    {q:'What is the rarest blood type?',a:['ab negative','ab-','ab']},
    {q:'What do you call a word that is spelled the same backwards?',a:['palindrome']},
    {q:'Which country is home to the kangaroo?',a:['australia']},
    {q:'What is the fastest fish in the sea?',a:['sailfish']},
    {q:'What is the largest desert on Earth overall?',a:['antarctica']},
    {q:'What does GPU stand for?',a:['graphics processing unit']},
    {q:'What does RGB stand for in screens?',a:['red green blue']},
    {q:'What is 7 times 8?',a:['56']},
    {q:'What is 1000 minus 375?',a:['625']},
    {q:'Which bird can mimic human speech very well?',a:['parrot','myna','mynah']},
    {q:'What is the largest island in the world?',a:['greenland']},
    {q:'What is the name of the hardest mineral after diamond?',a:['moissanite']},
    {q:'What do you call the study of living things?',a:['biology']}
  ];
  const HANG_WORDS3=['arcade','blocky','crystal','dolphin','explorer','fireworks','gadget','harbour','icicle','jigsaw','kangaroo','lighthouse','marshmallow','nebula','orchestra','passport','quicksand','rooftop','snowflake','thunder','unicorn','vortex','waffle','xylophone','yacht','zipper','anchor','bramble','cactus','dungeon'];
  KB.push(...KB3);
  TRIVIA.push(...TRIVIA3);
  HANG_WORDS.push(...HANG_WORDS3);
  /* ===== XENBOT EXTENSION 6: more riddles, prompts and facts ===== */
  RIDDLES.push(
    {q:'What has a neck but no head?',a:['bottle']},
    {q:'What can fill a room but takes up no space?',a:['light']},
    {q:'What has to be broken before you can use it?',a:['egg']},
    {q:'I am tall when I am young and short when I am old. What am I?',a:['candle','candle']},
    {q:'What has a bottom at the top?',a:['leg','legs']},
    {q:'What belongs to you but other people use it more than you do?',a:['name']},
    {q:'What has four fingers and a thumb but is not alive?',a:['glove','gloves']},
    {q:'What is full of holes but still holds water?',a:['sponge']},
    {q:'What is black when you buy it, red when you use it, and grey when you throw it away?',a:['charcoal','coal']},
    {q:'What gets sharper the more you use it?',a:['brain','mind','pencil']},
    {q:'What comes down but never goes up?',a:['rain']},
    {q:'What has a ring but no finger?',a:['telephone','phone','bell']},
    {q:'What can you hold without ever touching it?',a:['breath']},
    {q:'What has a thousand needles but cannot sew?',a:['hedgehog','cactus','pine']},
    {q:'What kind of room has no doors or windows?',a:['mushroom','ballroom']}
  );
  WOULD.push(
    'Would you rather have a pet dragon or a pet unicorn?',
    'Would you rather win every race or win every puzzle?',
    'Would you rather hear the future or see the past?',
    'Would you rather live on the Moon or under the sea?',
    'Would you rather never be cold or never be hot?',
    'Would you rather read every book ever written or meet every author?',
    'Would you rather have a rewind button or a pause button for your life?',
    'Would you rather always be five minutes early or always five minutes late?',
    'Would you rather be the strongest or the fastest stickman in the arcade?',
    'Would you rather keep your favourite game forever or try a new one every day?'
  );
  FACTS.push(
    'Honeybees communicate the location of flowers with a waggle dance.',
    'A snail can sleep for three years if the weather is bad.',
    'The shortest war in history lasted about 38 minutes.',
    'The first text message was sent in 1992 and simply said “Merry Christmas”.',
    'Koalas have fingerprints that look almost exactly like human ones.',
    'Glass is a slow-moving liquid, but it moves too slowly to notice in old windows.',
    'A group of owls is called a parliament.',
    'Pineapples take about two years to grow a single fruit.',
    'Ants never sleep, but they do rest in short bursts.',
    'The longest recorded flight of a chicken lasted 13 seconds.',
    'Your body contains enough iron to make a small nail.',
    'Typing with two thumbs became common only after touchscreen phones arrived.',
    'The first computer mouse was made of wood.',
    'There is a hotel in Japan that is staffed partly by robots.',
    'Mount Everest grows a few millimetres every year.'
  );
  QUOTES.push(
    '"The secret of getting ahead is getting started." — Mark Twain',
    '"Good code is its own best documentation." — Steve McConnell',
    '"Whether you think you can or you think you can’t, you’re right." — Henry Ford',
    '"Learning never exhausts the mind." — Leonardo da Vinci'
  );
  JOKES.push(
    'What do you call a computer that sings? A Dell.',
    'Why did the stickman bring a ladder? To go over the top of the wall.',
    'Why did the keyboard get a cold? It caught a virus from a mouse.'
  );
  FACTS.push(
    'The tallest trees on Earth are coast redwoods, and some are over 100 metres tall.',
    'The average cloud droplet is about 0.02 mm across.',
    'A single bolt of lightning can carry about one billion volts.'
  );
  let busy=false;
  function sendMsg(){const v=input.value.trim();if(!v||busy)return;add(v,'me');input.value='';busy=true;
   const typing=bubble('…','bot');typing.style.opacity='.6';
   setTimeout(()=>{typing.remove();add(reply(v),'bot');busy=false;input.focus()},350+R()*450)}
  send.onclick=sendMsg;input.addEventListener('keydown',e=>{if(e.key==='Enter')sendMsg()});
  dom.querySelector('#xbClear').onclick=()=>{log=[];saveLog();msgs.innerHTML='';greet()};
  function greet(){add((name?'Welcome back, '+name+'! ':'Hi, I’m XenBot! 💬 ')+'Ask me anything, or type "help".','bot',true)}
  if(log.length){for(const m of log)bubble(m.t,m.w);msgs.scrollTop=msgs.scrollHeight}else greet();
  setTimeout(()=>input.focus(),100);
 }});

/* ---- 25. DESKTOP OS: XenOS ---- */
reg({id:'xenos',name:'XenOS',genre:'Desktop Simulator',emoji:'🖥️',tag:'app',dom:true,bg:'#0d1b3a',
 desc:'A pretend operating system — drag windows around, doodle in Paint, poke the terminal, launch games.',
 thumb(g){g.fillStyle='#16306a';g.fillRect(0,0,900,560);for(let i=0;i<30;i++){g.fillStyle='rgba(255,255,255,.05)';g.beginPath();g.arc(R()*900,R()*480,R()*120,0,TAU);g.fill()}
  const w=(x,y,ww,hh,t)=>{g.fillStyle='#0c1424';g.fillRect(x,y,ww,hh);g.fillStyle='#1f2b45';g.fillRect(x,y,ww,26);g.fillStyle='#ff5f57';g.beginPath();g.arc(x+14,y+13,5,0,TAU);g.fill();g.fillStyle='#39e6c3';g.font='700 13px system-ui';g.textAlign='left';g.fillText(t,x+30,y+17)};
  w(120,110,340,220,'Terminal');w(430,210,320,230,'Paint');g.fillStyle='#0a1230';g.fillRect(0,512,900,48);g.fillStyle='#39e6c3';g.fillRect(16,520,80,32);g.fillStyle='#071018';g.font='800 14px system-ui';g.fillText('Start',36,541)},
 make(api){const dom=api.dom;let z=10;const timers=[],docHandlers=[],t0=Date.now();
  const WALLS={Aurora:'radial-gradient(900px 500px at 70% 10%,#20418c,#0d1b3a 70%)',Sunset:'linear-gradient(160deg,#ff7a59,#7b2d8e 60%,#1b0f3a)',Forest:'linear-gradient(160deg,#1f6b4a,#0c2a22)',Slate:'linear-gradient(160deg,#3a4558,#141a26)'};
  dom.innerHTML=`<div id="dk" style="position:absolute;inset:0;background:radial-gradient(900px 500px at 70% 10%,#20418c,#0d1b3a 70%);overflow:hidden">
   <div id="icons" style="position:absolute;top:16px;left:16px;display:flex;flex-direction:column;gap:18px"></div>
   <div id="wins" style="position:absolute;inset:0 0 48px 0"></div>
   <div id="menu" style="position:absolute;left:10px;bottom:56px;width:220px;background:#0c1428ee;border:1px solid #ffffff20;border-radius:12px;padding:8px;display:none;backdrop-filter:blur(6px)"></div>
   <div id="bar" style="position:absolute;left:0;right:0;bottom:0;height:48px;background:#0a1230ee;border-top:1px solid #ffffff20;display:flex;align-items:center;gap:8px;padding:0 10px;backdrop-filter:blur(6px)">
    <button id="start" style="background:#39e6c3;color:#071018;border:0;border-radius:8px;padding:9px 18px;font:800 14px system-ui;cursor:pointer">⊞ Start</button>
    <div id="tasks" style="flex:1;display:flex;gap:6px;overflow:hidden"></div>
    <div id="clock" style="color:#cfe;font:700 13px system-ui;text-align:right;line-height:1.2"></div>
   </div></div>`;
  const wins=dom.querySelector('#wins'),tasks=dom.querySelector('#tasks'),menu=dom.querySelector('#menu'),iconWrap=dom.querySelector('#icons');
  const mk=(tag,css,txt)=>{const e=document.createElement(tag);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e};
  function focusWin(w){w.style.zIndex=++z}
  function makeWin(title,w,h,x,y,build){api.add(25);const win=mk('div',`position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:#0c1424;border:1px solid #ffffff22;border-radius:10px;box-shadow:0 18px 50px #0009;display:flex;flex-direction:column;overflow:hidden;z-index:${++z}`);
   const tb=mk('div','height:30px;background:#1a2440;display:flex;align-items:center;gap:8px;padding:0 10px;cursor:move;user-select:none;flex:0 0 auto');
   const dot=(c)=>mk('div',`width:11px;height:11px;border-radius:50%;background:${c}`);
   const close=dot('#ff5f57');close.style.cursor='pointer';const mini=dot('#febc2e');mini.style.cursor='pointer';
   tb.appendChild(close);tb.appendChild(mini);tb.appendChild(dot('#28c840'));
   const tt=mk('div','color:#cfe;font:700 13px system-ui;margin-left:4px',title);tb.appendChild(tt);
   const body=mk('div','flex:1;overflow:auto;position:relative');win.appendChild(tb);win.appendChild(body);wins.appendChild(win);
   win.addEventListener('pointerdown',()=>focusWin(win));
   // taskbar button
   const task=mk('button','background:#17223c;border:1px solid #ffffff18;color:#cfe;border-radius:7px;padding:7px 12px;font:700 12px system-ui;cursor:pointer;white-space:nowrap',title);
   task.onclick=()=>{if(win.style.display==='none'){win.style.display='';focusWin(win)}else focusWin(win)};tasks.appendChild(task);
   close.onclick=e=>{e.stopPropagation();win.remove();task.remove()};mini.onclick=e=>{e.stopPropagation();win.style.display='none'};
   // drag
   let dx,dy,drag=false;tb.addEventListener('pointerdown',e=>{drag=true;dx=e.clientX-win.offsetLeft;dy=e.clientY-win.offsetTop;focusWin(win)});
   const mv=e=>{if(!drag)return;win.style.left=clamp(e.clientX-dx,-w+60,wins.clientWidth-40)+'px';win.style.top=clamp(e.clientY-dy,0,wins.clientHeight-30)+'px'};
   const up=()=>drag=false;document.addEventListener('pointermove',mv);document.addEventListener('pointerup',up);docHandlers.push(['pointermove',mv],['pointerup',up]);
   build(body);focusWin(win);return win}
  try{const sv=localStorage.getItem('xenos_wall');if(WALLS[sv])dom.querySelector('#dk').style.background=WALLS[sv]}catch(e){}
  // ---- apps ----
  function appTerminal(body){body.style.background='#05070e';const out=mk('div','padding:10px;font:13px ui-monospace,monospace;color:#8df0c0;white-space:pre-wrap;height:calc(100% - 34px);overflow:auto');
   const row=mk('div','display:flex;align-items:center;gap:6px;padding:6px 10px;border-top:1px solid #ffffff14');
   const ps=mk('span','color:#39e6c3;font:13px ui-monospace','xen$');const inp=mk('input','flex:1;background:transparent;border:0;color:#cfe;font:13px ui-monospace;outline:none');
   row.appendChild(ps);row.appendChild(inp);body.appendChild(out);body.appendChild(row);
   const pr=t=>{out.textContent+=t+'\n';out.scrollTop=out.scrollHeight};
   pr('XenOS Terminal v1.0 — type "help"');
   const cmds={help:()=>pr('Commands: help, about, echo <text>, date, ls, neofetch, uptime, games, joke, fortune, whoami, matrix, sudo, clear'),about:()=>pr('XenOS — a toy desktop inside XEN GAMES. 100% browser, 0% real.'),
    date:()=>pr(new Date().toString()),whoami:()=>pr('player@xen-games'),games:()=>pr('Open the Games app from the desktop to launch '+GAMES.length+' games!'),
    joke:()=>pr('Why do programmers prefer dark mode? Because light attracts bugs.'),ls:()=>pr('Desktop  Documents  Games  Music  notes.txt'),uptime:()=>pr('up '+Math.floor((Date.now()-t0)/60000)+' min'),neofetch:()=>pr('       _____      player@xen-games\n      |  X  |     OS: XenOS 1.0\n      |_____|     Shell: xen$\n                  Games: '+GAMES.length+'\n                  Theme: '+(localStorage.getItem('xenos_wall')||'Aurora')),fortune:()=>pr(['Ship it.','Tabs or spaces? Yes.','Your next high score is close.','Save often.'][Math.floor(Math.random()*4)]),sudo:()=>pr('Nice try. You are not in the sudoers file. This incident will be reported 😏'),rm:()=>pr('rm: refusing. Nothing on this desktop is real anyway.'),clear:()=>out.textContent='',
    matrix:()=>{let n=0;const iv=setInterval(()=>{pr(Array.from({length:40},()=>String.fromCharCode(33+Math.random()*90|0)).join(''));if(++n>12)clearInterval(iv)},60);timers.push(iv)}};
   const hist=[];let hi=0;inp.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();if(!hist.length)return;hi=Math.max(0,Math.min(hist.length,hi+(e.key==='ArrowUp'?-1:1)));inp.value=hist[hi]||'';return}if(e.key!=='Enter')return;const v=inp.value.trim();inp.value='';if(!v)return;hist.push(v);hi=hist.length;pr('xen$ '+v);const[c,...a]=v.split(' ');if(c==='echo')pr(a.join(' '));else if(cmds[c])cmds[c]();else pr('command not found: '+c+' (try "help")')});
   setTimeout(()=>inp.focus(),50)}
  function appPaint(body){const c=mk('canvas');c.width=360;c.height=240;c.style.cssText='display:block;background:#fff;cursor:crosshair;width:100%';const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,360,240);
   const bar=mk('div','display:flex;gap:6px;padding:8px;background:#0c1424;flex-wrap:wrap');let col='#111',brush=4;['#111','#ff4d6d','#ffb24d','#ffe14d','#39e6c3','#4da6ff','#b06dff','#fff'].forEach(cc=>{const sw=mk('button',`width:22px;height:22px;border-radius:5px;border:1px solid #fff3;background:${cc};cursor:pointer`);sw.onclick=()=>col=cc;bar.appendChild(sw)});
   [[2,'S'],[4,'M'],[10,'L']].forEach(([sz,l])=>{const b=mk('button','background:#17223c;color:#cfe;border:0;border-radius:6px;padding:4px 8px;font:700 12px system-ui;cursor:pointer',l);b.onclick=()=>brush=sz;bar.appendChild(b)});const er=mk('button','background:#17223c;color:#cfe;border:0;border-radius:6px;padding:4px 8px;font:700 12px system-ui;cursor:pointer','Eraser');er.onclick=()=>col='erase';bar.appendChild(er);const clr=mk('button','margin-left:auto;background:#17223c;color:#cfe;border:0;border-radius:6px;padding:4px 10px;font:700 12px system-ui;cursor:pointer','Clear');clr.onclick=()=>{x.fillStyle='#fff';x.fillRect(0,0,360,240)};bar.appendChild(clr);
   body.appendChild(bar);body.appendChild(c);let d=false,lx,ly;const P=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*360/r.width,(e.clientY-r.top)*240/r.height]};
   c.addEventListener('pointerdown',e=>{d=true;[lx,ly]=P(e)});c.addEventListener('pointermove',e=>{if(!d)return;const[px,py]=P(e);x.strokeStyle=col==='erase'?'#fff':col;x.lineWidth=brush;x.lineCap='round';x.beginPath();x.moveTo(lx,ly);x.lineTo(px,py);x.stroke();lx=px;ly=py});
   const up=()=>d=false;document.addEventListener('pointerup',up);docHandlers.push(['pointerup',up])}
  function appNotes(body){const ta=mk('textarea','width:100%;height:100%;box-sizing:border-box;background:#0f1830;color:#dfe8f5;border:0;padding:12px;font:14px ui-monospace;resize:none;outline:none');ta.value=localStorage.getItem('xenos_notes')||'';ta.placeholder='Type notes… they save automatically.';ta.addEventListener('input',()=>localStorage.setItem('xenos_notes',ta.value));body.appendChild(ta)}
  function appCalc(body){body.style.background='#0a1230';body.style.padding='10px';let expr='';
   const disp=mk('div','text-align:right;font:700 22px ui-monospace;color:#cfe;min-height:34px;margin-bottom:8px;overflow:hidden;white-space:nowrap','0');
   const pad=mk('div','display:grid;grid-template-columns:repeat(4,1fr);gap:6px');
   const show=()=>disp.textContent=expr||'0';
   const OPS='=+-×÷';
   ['C','(',')','÷','7','8','9','×','4','5','6','-','1','2','3','+','0','.','⌫','='].forEach(k=>{const op=OPS.includes(k);
    const b=mk('button',`padding:12px 0;border:0;border-radius:8px;font:800 16px system-ui;cursor:pointer;background:${op?'#39e6c3':'#17223c'};color:${op?'#071018':'#dfe8f5'}`,k);
    b.onclick=()=>{if(k==='C')expr='';else if(k==='⌫')expr=expr.slice(0,-1);
     else if(k==='='){const src=expr.replace(/×/g,'*').replace(/÷/g,'/');let v=NaN;if(/^[0-9+\-*/.() ]+$/.test(src)){try{v=Function('"use strict";return('+src+')')()}catch(e){}}expr=typeof v==='number'&&isFinite(v)?String(Math.round(v*1e9)/1e9):'Error'}
     else{if(expr==='Error')expr='';expr+=k}
     show()};
    pad.appendChild(b)});
   body.appendChild(disp);body.appendChild(pad);show()}
  function appSettings(body){body.style.padding='14px';body.style.background='#0a1230';body.style.color='#dfe8f5';
   body.innerHTML='<div style="font:800 16px system-ui;margin-bottom:10px">Wallpaper</div>';
   const grid=mk('div','display:grid;grid-template-columns:1fr 1fr;gap:8px');
   for(const name of Object.keys(WALLS)){const b=mk('button',`height:64px;border:1px solid #ffffff30;border-radius:10px;background:${WALLS[name]};color:#fff;font:700 13px system-ui;cursor:pointer;text-shadow:0 1px 3px #000`,name);
    b.onclick=()=>{dom.querySelector('#dk').style.background=WALLS[name];try{localStorage.setItem('xenos_wall',name)}catch(e){}};grid.appendChild(b)}
   body.appendChild(grid)}
  function appClock(body){body.style.display='flex';body.style.flexDirection='column';body.style.alignItems='center';body.style.justifyContent='center';body.style.background='#0a1230';
   const t=mk('div','font:900 44px ui-monospace;color:#39e6c3'),d=mk('div','color:#9fb0cc;font:600 15px system-ui;margin-top:8px');body.appendChild(t);body.appendChild(d);
   const up=()=>{const n=new Date();t.textContent=n.toLocaleTimeString();d.textContent=n.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'})};up();const iv=setInterval(up,1000);timers.push(iv)}
  function appAbout(body){body.style.padding='18px';body.style.background='#0a1230';body.innerHTML=`<div style="font:900 26px system-ui;color:#39e6c3">XenOS</div>
   <div style="color:#9fb0cc;margin:6px 0 14px">A make-believe operating system</div>
   <div style="font:13px ui-monospace;color:#cfe;line-height:1.8">Processor &nbsp; Imagination 9000 @ ∞ GHz<br>Memory &nbsp;&nbsp;&nbsp; 640 KB (ought to be enough)<br>Graphics &nbsp; XEN Canvas Engine<br>Games &nbsp;&nbsp;&nbsp;&nbsp; `+GAMES.length+` installed<br>Storage &nbsp;&nbsp; your browser, locally</div>`}
  function appGames(body){body.style.padding='12px';body.style.background='#0a1230';const grid=mk('div','display:grid;grid-template-columns:1fr 1fr;gap:8px');
   GAMES.filter(x=>!x.dom).forEach(gm=>{const btn=mk('button','display:flex;align-items:center;gap:8px;background:#141f3a;border:1px solid #ffffff14;color:#dfe8f5;border-radius:8px;padding:9px 10px;font:700 13px system-ui;cursor:pointer;text-align:left');btn.innerHTML=`<span style="font-size:20px">${gm.emoji}</span>${gm.name}`;btn.onclick=()=>openGame(gm);grid.appendChild(btn)});body.appendChild(grid)}
  const APPS=[['🧮','Calc',()=>makeWin('Calc',270,380,300,140,appCalc)],['⚙️','Settings',()=>makeWin('Settings',340,240,260,140,appSettings)],['🖥️','Terminal',()=>makeWin('Terminal',420,260,160,90,appTerminal)],['🎨','Paint',()=>makeWin('Paint',392,330,430,120,appPaint)],['📝','Notes',()=>makeWin('Notes',360,300,220,140,appNotes)],['🕐','Clock',()=>makeWin('Clock',280,200,520,220,appClock)],['🎮','Games',()=>makeWin('Games',380,360,300,90,appGames)],['ℹ️','About',()=>makeWin('About XenOS',360,260,360,170,appAbout)]];
  /* ===== XENOS EXTENSION: snake, minesweeper, piano, files, task manager, calendar, dice, stopwatch, typing test and sound board ===== */
  function appSnake(body){
    body.style.background='#05070e';body.style.display='flex';body.style.flexDirection='column';
    const bar=mk('div','height:30px;flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:0 10px;font:700 12px system-ui;color:#cfe');
    const sc=mk('span','','Score 0');
    const again=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:4px 10px;font:700 12px system-ui;cursor:pointer','New game');
    bar.appendChild(sc);bar.appendChild(again);
    const c=mk('canvas','display:block;width:100%;flex:1;min-height:0;outline:none');c.width=300;c.height=240;c.tabIndex=0;
    body.appendChild(bar);body.appendChild(c);
    const x=c.getContext('2d');const CELL=12,COLS=25,ROWS=20;
    let snake,dir,next,food,score,alive;
    const free=()=>{let p;do{p={x:ri(0,COLS-1),y:ri(0,ROWS-1)}}while(snake.some(s=>s.x===p.x&&s.y===p.y));return p};
    function draw(){
      x.fillStyle='#05070e';x.fillRect(0,0,c.width,c.height);
      x.fillStyle='#ff6b6b';x.fillRect(food.x*CELL+2,food.y*CELL+2,CELL-4,CELL-4);
      snake.forEach((s,i)=>{x.fillStyle=i?'#39e6c3':'#9ff7e4';x.fillRect(s.x*CELL,s.y*CELL,CELL-2,CELL-2)});
      if(!alive){x.fillStyle='rgba(0,0,0,.6)';x.fillRect(0,0,c.width,c.height);x.fillStyle='#fff';x.font='bold 15px system-ui';x.textAlign='center';x.fillText('Game over. Press New game.',c.width/2,c.height/2)}
    }
    function reset(){
      snake=[{x:12,y:10},{x:11,y:10},{x:10,y:10}];dir={x:1,y:0};next=dir;
      food=free();score=0;alive=true;sc.textContent='Score 0';draw();
    }
    function step(){
      if(!alive)return;
      dir=next;
      const h={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
      if(h.x<0||h.y<0||h.x>=COLS||h.y>=ROWS||snake.some(s=>s.x===h.x&&s.y===h.y)){alive=false;beep(120,.3,'sawtooth',.05);draw();return}
      snake.unshift(h);
      if(h.x===food.x&&h.y===food.y){score++;sc.textContent='Score '+score;beep(880,.08,'square',.03);food=free()}
      else snake.pop();
      draw();
    }
    c.addEventListener('keydown',e=>{
      const k=e.key;
      if(k==='ArrowUp'&&dir.y!==1)next={x:0,y:-1};
      else if(k==='ArrowDown'&&dir.y!==-1)next={x:0,y:1};
      else if(k==='ArrowLeft'&&dir.x!==1)next={x:-1,y:0};
      else if(k==='ArrowRight'&&dir.x!==-1)next={x:1,y:0};
      else return;
      e.preventDefault();
    });
    c.addEventListener('pointerdown',()=>c.focus());
    again.onclick=()=>{reset();c.focus()};
    reset();
    const loop=setInterval(()=>{if(!c.isConnected){clearInterval(loop);return}step()},110);
    timers.push(loop);
  }
  function appMinesweeper(body){
    body.style.background='#0a1230';body.style.padding='10px';body.style.color='#dfe8f5';
    const info=mk('div','font:700 13px system-ui;margin-bottom:8px;display:flex;gap:10px;align-items:center');
    const again=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:4px 10px;font:700 12px system-ui;cursor:pointer','New board');
    const grid=mk('div','display:grid;grid-template-columns:repeat(9,28px);gap:3px');
    body.appendChild(info);info.appendChild(again);body.appendChild(grid);
    const N=9,MINES=10;let board,open,flag,over,won;
    function neighbours(i){const r=Math.floor(i/N),c=i%N,out=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const rr=r+dr,cc=c+dc;if(rr>=0&&rr<N&&cc>=0&&cc<N)out.push(rr*N+cc)}return out}
    function setup(){
      board=Array(N*N).fill(0);open=Array(N*N).fill(false);flag=Array(N*N).fill(false);over=false;won=false;
      const spots=[...Array(N*N).keys()].sort(()=>R()-.5).slice(0,MINES);
      for(const s of spots)board[s]=-1;
      for(let i=0;i<N*N;i++)if(board[i]!==-1)board[i]=neighbours(i).filter(j=>board[j]===-1).length;
      render();
    }
    function reveal(i){
      if(open[i]||flag[i]||over)return;
      open[i]=true;
      if(board[i]===-1){over=true;revealAll();return}
      if(board[i]===0)neighbours(i).forEach(reveal);
      if(open.every((o,j)=>o||board[j]===-1)){won=true;over=true}
    }
    function revealAll(){for(let i=0;i<N*N;i++)if(board[i]===-1)open[i]=true}
    function render(){
      grid.innerHTML='';
      const left=MINES-flag.filter(Boolean).length;
      info.textContent='';info.appendChild(again);
      info.insertAdjacentHTML('beforeend',`<span>Mines left: ${left}</span><span>${won?'You win!':over?'Boom!':''}</span>`);
      for(let i=0;i<N*N;i++){
        const b=mk('button',`width:28px;height:28px;border:0;border-radius:4px;font:700 13px system-ui;cursor:pointer;background:${open[i]?'#1c2a4a':'#2d3d66'};color:${['#38bdf8','#4ade80','#f87171','#a78bfa','#fb923c','#22d3ee','#fff','#ccc'][(board[i]||1)-1]||'#f87171'}`,
          flag[i]?'🚩':!open[i]?'':board[i]===-1?'💣':board[i]?String(board[i]):'');
        b.onclick=()=>{if(over)return;reveal(i);render()};
        b.oncontextmenu=e=>{e.preventDefault();if(open[i]||over)return;flag[i]=!flag[i];render()};
        grid.appendChild(b);
      }
    }
    again.onclick=setup;
    setup();
  }
  function appPiano(body){
    body.style.background='#0a1230';body.style.padding='12px';body.style.color='#dfe8f5';
    const NOTES=[['C',262],['D',294],['E',330],['F',349],['G',392],['A',440],['B',494],['C',523]];
    const KEYS=['a','s','d','f','g','h','j','k'];
    const wrap=mk('div','display:flex;gap:4px;height:140px');
    const hint=mk('div','font:12px system-ui;color:#8da0c0;margin-top:8px','Click the keys, or press A S D F G H J K.');
    body.appendChild(wrap);body.appendChild(hint);
    const rec=[];
    const play=(n,i)=>{beep(n[1],.35,'triangle',.06);rec.push(n[0]);hint.textContent='Played: '+rec.slice(-12).join(' ')};
    NOTES.forEach((n,i)=>{
      const k=mk('button','flex:1;background:linear-gradient(#f5f7fb,#d6dce8);border:0;border-radius:0 0 6px 6px;color:#333;font:800 12px system-ui;padding-bottom:8px;cursor:pointer;display:flex;align-items:flex-end;justify-content:center',KEYS[i].toUpperCase());
      k.onpointerdown=()=>play(n,i);
      wrap.appendChild(k);
    });
    const onKey=e=>{const i=KEYS.indexOf(e.key.toLowerCase());if(i>=0)play(NOTES[i],i)};
    body.tabIndex=0;body.addEventListener('keydown',onKey);
    body.addEventListener('pointerdown',()=>body.focus());
  }
  function appSoundBoard(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const sounds=[['Blip',880,'square'],['Boom',90,'sawtooth'],['Chime',660,'sine'],['Buzz',220,'square'],['Whoosh',300,'triangle'],['Bell',520,'sine']];
    const g=mk('div','display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px');
    sounds.forEach(s=>{const b=mk('button','background:#17223c;border:1px solid #ffffff18;color:#dfe8f5;border-radius:10px;padding:14px 6px;font:700 13px system-ui;cursor:pointer',s[0]);b.onclick=()=>beep(s[1],.4,s[2],.07);g.appendChild(b)});
    body.appendChild(g);
    body.appendChild(mk('div','font:12px system-ui;color:#8da0c0;margin-top:10px','Tap a button to hear it. Needs sound on.'));
  }
  function appFiles(body){
    body.style.background='#0a1230';body.style.display='flex';body.style.flexDirection='column';body.style.color='#dfe8f5';
    const KEY='xenos_files';
    let files={};try{files=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){files={}}
    const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(files))}catch(e){}};
    const top=mk('div','display:flex;gap:6px;padding:8px;border-bottom:1px solid #ffffff14;flex:0 0 auto;flex-wrap:wrap');
    const nw=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:5px 10px;font:700 12px system-ui;cursor:pointer','New file');
    const list=mk('div','flex:0 0 auto;max-height:110px;overflow:auto;padding:6px 8px;font:13px system-ui');
    const editor=mk('textarea','flex:1;min-height:0;background:#0f1830;color:#dfe8f5;border:0;padding:10px;font:13px ui-monospace,monospace;resize:none;outline:none');
    const name=mk('span','font:700 12px system-ui;color:#8da0c0;align-self:center;margin-left:auto','');
    const del=mk('button','background:#3a2030;color:#ffb4c2;border:0;border-radius:6px;padding:5px 10px;font:700 12px system-ui;cursor:pointer','Delete');
    top.appendChild(nw);top.appendChild(del);top.appendChild(name);
    body.appendChild(top);body.appendChild(list);body.appendChild(editor);
    let cur=null;
    function refresh(){
      list.innerHTML='';
      const names=Object.keys(files).sort();
      if(!names.length)list.textContent='No files yet. Make one with New file.';
      names.forEach(n=>{const it=mk('div',`padding:4px 6px;border-radius:6px;cursor:pointer;${n===cur?'background:#1c2a4a':''}`,'📄 '+n);it.onclick=()=>open(n);list.appendChild(it)});
    }
    function open(n){
      if(cur!==null)files[cur]=editor.value;
      cur=n;editor.value=files[n]||'';name.textContent=n;editor.disabled=false;refresh();save();
    }
    nw.onclick=()=>{
      const n=prompt('File name?','notes'+(Object.keys(files).length+1)+'.txt');
      if(!n||!n.trim())return;
      const clean=n.trim().slice(0,40);
      if(files[clean]===undefined)files[clean]='';
      open(clean);
    };
    del.onclick=()=>{
      if(cur===null)return;
      if(!confirm('Delete '+cur+'?'))return;
      delete files[cur];cur=null;editor.value='';name.textContent='';save();refresh();
    };
    editor.addEventListener('input',()=>{if(cur!==null){files[cur]=editor.value;save()}});
    editor.disabled=true;
    refresh();
  }
  function appTaskManager(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';body.style.font='13px system-ui';
    const stat=mk('div','line-height:1.9');
    body.appendChild(stat);
    const draw=()=>{
      const openWins=wins.querySelectorAll(':scope > div').length;
      const up=Math.floor((Date.now()-t0)/1000);
      const mem=(performance&&performance.memory)?Math.round(performance.memory.usedJSHeapSize/1048576)+' MB':'not reported by this browser';
      stat.innerHTML=`<b style="font-size:15px;color:#39e6c3">Task manager</b><br>
        Open windows: <b>${openWins}</b><br>
        Desktop uptime: <b>${Math.floor(up/60)}m ${up%60}s</b><br>
        Page memory in use: <b>${mem}</b><br>
        Window list: <b>${[...wins.querySelectorAll(':scope > div')].map(w=>w.querySelector('div')?w.querySelector('div').textContent:'').filter(Boolean).join(', ')||'none'}</b>`;
    };
    draw();timers.push(setInterval(draw,1000));
  }
  function appCalendar(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    let view=new Date();view=new Date(view.getFullYear(),view.getMonth(),1);
    const head=mk('div','display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font:800 14px system-ui');
    const prev=mk('button','background:#17223c;color:#dfe8f5;border:0;border-radius:6px;padding:4px 10px;cursor:pointer','‹');
    const next=mk('button','background:#17223c;color:#dfe8f5;border:0;border-radius:6px;padding:4px 10px;cursor:pointer','›');
    const title=mk('span','');
    head.appendChild(prev);head.appendChild(title);head.appendChild(next);
    const grid=mk('div','display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font:12px system-ui');
    body.appendChild(head);body.appendChild(grid);
    function draw(){
      title.textContent=view.toLocaleDateString(undefined,{month:'long',year:'numeric'});
      grid.innerHTML='';
      ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(d=>grid.appendChild(mk('div','color:#8da0c0;padding:4px',d)));
      const first=view.getDay(),days=new Date(view.getFullYear(),view.getMonth()+1,0).getDate();
      const now=new Date();
      for(let i=0;i<first;i++)grid.appendChild(mk('div',''));
      for(let d=1;d<=days;d++){
        const today=now.getFullYear()===view.getFullYear()&&now.getMonth()===view.getMonth()&&now.getDate()===d;
        grid.appendChild(mk('div',`padding:6px 0;border-radius:6px;${today?'background:#39e6c3;color:#071018;font-weight:800':'background:#0f1830'}`,String(d)));
      }
    }
    prev.onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()-1,1);draw()};
    next.onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()+1,1);draw()};
    draw();
  }
  function appDice(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const show=mk('div','font:900 44px system-ui;text-align:center;margin:10px 0;min-height:56px');
    const hist=mk('div','font:12px system-ui;color:#8da0c0;text-align:center;min-height:18px');
    const row=mk('div','display:flex;gap:8px;justify-content:center;flex-wrap:wrap');
    const rolls=[];
    [4,6,8,10,12,20].forEach(s=>{
      const b=mk('button','background:#17223c;border:1px solid #ffffff18;color:#dfe8f5;border-radius:8px;padding:8px 10px;font:700 12px system-ui;cursor:pointer',`d${s}`);
      b.onclick=()=>{const v=1+Math.floor(R()*s);show.textContent=v;rolls.push(`d${s}:${v}`);hist.textContent=rolls.slice(-6).join('  ');beep(300+v*20,.08,'triangle',.03)};
      row.appendChild(b);
    });
    body.appendChild(show);body.appendChild(row);body.appendChild(hist);
  }
  function appStopwatch(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';body.style.textAlign='center';
    const disp=mk('div','font:800 40px ui-monospace,monospace;margin:14px 0');
    const row=mk('div','display:flex;gap:8px;justify-content:center;flex-wrap:wrap');
    const laps=mk('div','font:13px ui-monospace,monospace;color:#8da0c0;margin-top:10px;max-height:110px;overflow:auto');
    const btn=(t,f)=>{const b=mk('button','background:#17223c;border:1px solid #ffffff18;color:#dfe8f5;border-radius:8px;padding:8px 14px;font:700 13px system-ui;cursor:pointer',t);b.onclick=f;return b};
    let start=0,acc=0,running=false,lapList=[],tick=null;
    const fmt=ms=>{const s=Math.floor(ms/1000),m=Math.floor(s/60);return String(m).padStart(2,'0')+':'+String(s%60).padStart(2,'0')+'.'+String(Math.floor(ms%1000/10)).padStart(2,'0')};
    const now=()=>acc+(running?Date.now()-start:0);
    const shows=()=>{disp.textContent=fmt(now())};
    const startStop=btn('Start',()=>{
      if(running){acc+=Date.now()-start;running=false;startStop.textContent='Start';clearInterval(tick);tick=null}
      else{start=Date.now();running=true;startStop.textContent='Stop';tick=setInterval(shows,50);timers.push(tick)}
      shows();
    });
    const lap=btn('Lap',()=>{if(!running)return;lapList.unshift(fmt(now()));laps.innerHTML=lapList.map((l,i)=>`Lap ${lapList.length-i}: ${l}`).join('<br>')});
    const reset=btn('Reset',()=>{running=false;acc=0;lapList=[];laps.innerHTML='';startStop.textContent='Start';clearInterval(tick);tick=null;shows()});
    row.appendChild(startStop);row.appendChild(lap);row.appendChild(reset);
    body.appendChild(disp);body.appendChild(row);body.appendChild(laps);
    shows();
  }
  function appTyping(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const TEXTS=['The quick brown fox jumps over the lazy dog.','Pack my box with five dozen liquor jugs.','How vexingly quick daft zebras jump!','Sphinx of black quartz, judge my vow.','A stickman never gives up on the last wave.','Practice makes progress, one keystroke at a time.'];
    const target=mk('div','font:600 16px ui-monospace,monospace;line-height:1.6;margin-bottom:10px;min-height:54px');
    const input=mk('input','width:100%;box-sizing:border-box;background:#0f1830;color:#dfe8f5;border:1px solid #ffffff20;border-radius:8px;padding:10px;font:15px ui-monospace,monospace;outline:none');
    const result=mk('div','margin-top:10px;font:700 14px system-ui;min-height:20px');
    const again=mk('button','margin-top:10px;background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer','New sentence');
    body.appendChild(target);body.appendChild(input);body.appendChild(result);body.appendChild(again);
    let text='',startT=0;
    function fresh(){
      text=pick(TEXTS);startT=0;input.value='';result.textContent='';
      target.textContent=text;input.disabled=false;input.focus();
    }
    const pick=a=>a[Math.floor(R()*a.length)];
    input.addEventListener('input',()=>{
      if(!startT)startT=Date.now();
      const typed=input.value;
      const right=[...typed].filter((ch,i)=>ch===text[i]).length;
      target.innerHTML=[...text].map((ch,i)=>{
        if(i>=typed.length)return ch;
        return typed[i]===ch?`<span style="color:#4ade80">${ch}</span>`:`<span style="color:#f87171">${ch}</span>`;
      }).join('');
      if(typed===text){
        const mins=(Date.now()-startT)/60000;
        const words=text.split(' ').length;
        const wpm=Math.round(words/mins);
        result.textContent='Done! '+wpm+' words per minute, '+Math.round(right/text.length*100)+'% accuracy.';
        input.disabled=true;
      }
    });
    again.onclick=fresh;
    fresh();
  }

  /* ---- the new apps join the start menu and the desktop icons ---- */
  APPS.push(
    ['🐍','Snake',()=>makeWin('Snake',340,330,180,80,appSnake)],
    ['💣','Minesweeper',()=>makeWin('Minesweeper',330,380,260,90,appMinesweeper)],
    ['🎹','Piano',()=>makeWin('Piano',420,250,220,200,appPiano)],
    ['🔊','Sound Board',()=>makeWin('Sound Board',360,230,300,160,appSoundBoard)],
    ['📁','Files',()=>makeWin('Files',480,320,140,140,appFiles)],
    ['📊','Task Manager',()=>makeWin('Task Manager',360,260,400,170,appTaskManager)],
    ['📅','Calendar',()=>makeWin('Calendar',320,320,380,120,appCalendar)],
    ['🎲','Dice',()=>makeWin('Dice',360,260,420,260,appDice)],
    ['⏱️','Stopwatch',()=>makeWin('Stopwatch',320,260,460,120,appStopwatch)],
    ['⌨️','Typing Test',()=>makeWin('Typing Test',480,260,120,300,appTyping)]
  );

  /* ===== XENOS EXTENSION 2: more apps, desktop right-click menu, wallpaper memory and a wrapped icon grid ===== */
  const xosEsc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

  function app2048(body){
    body.style.background='#0a1230';body.style.padding='10px';body.style.color='#dfe8f5';body.style.display='flex';body.style.flexDirection='column';body.style.alignItems='center';
    const top=mk('div','display:flex;gap:10px;align-items:center;justify-content:space-between;width:100%;max-width:280px;margin-bottom:8px;font:700 13px system-ui');
    const sc=mk('span','','Score 0');
    const best=mk('span','color:#8da0c0','');
    const again=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:4px 10px;font:700 12px system-ui;cursor:pointer','New game');
    top.appendChild(sc);top.appendChild(best);top.appendChild(again);
    const grid=mk('div','display:grid;grid-template-columns:repeat(4,1fr);gap:6px;width:100%;max-width:280px;background:#0f1830;padding:6px;border-radius:10px;box-sizing:border-box');
    body.appendChild(top);body.appendChild(grid);
    const cells=[];
    for(let i=0;i<16;i++){const c=mk('div','height:56px;border-radius:6px;display:flex;align-items:center;justify-content:center;font:800 18px system-ui;background:#17223c');grid.appendChild(c);cells.push(c)}
    const COL={2:'#e8dcc4',4:'#ecd9a3',8:'#f2b179',16:'#f59563',32:'#f67c5f',64:'#f65e3b',128:'#edcf72',256:'#edcc61',512:'#edc850',1024:'#edc53f',2048:'#edc22e'};
    let g=[],score=0,bestScore=0;
    try{bestScore=+(localStorage.getItem('xenos_2048_best')||0)}catch(e){}
    function spawn(){
      const empty=[];g.forEach((v,i)=>{if(!v)empty.push(i)});
      if(!empty.length)return;
      const i=empty[Math.floor(R()*empty.length)];g[i]=R()<.9?2:4;
    }
    function draw(){
      cells.forEach((c,i)=>{
        const v=g[i];
        c.textContent=v||'';
        c.style.background=COL[v]||(v?'#3c3a32':'#17223c');
        c.style.color=v>4?'#f9f6f2':'#776e65';
        c.style.fontSize=v>=1024?'14px':v>=128?'15px':'18px';
      });
      sc.textContent='Score '+score;best.textContent='Best '+bestScore;
    }
    // slide one line to the left: returns the new values and the points earned
    function slide(vals){
      const tiles=vals.filter(v=>v);const out=[];let gained=0;
      for(let i=0;i<tiles.length;i++){
        if(tiles[i]&&tiles[i]===tiles[i+1]){const m=tiles[i]*2;out.push(m);gained+=m;i++}
        else out.push(tiles[i]);
      }
      while(out.length<4)out.push(0);
      return {out,gained};
    }
    function canMove(){
      if(g.includes(0))return true;
      for(let r=0;r<4;r++)for(let c=0;c<4;c++){
        const v=g[r*4+c];
        if(c<3&&g[r*4+c+1]===v)return true;
        if(r<3&&g[(r+1)*4+c]===v)return true;
      }
      return false;
    }
    function move(d){
      let moved=false;
      for(let k=0;k<4;k++){
        const idx=[];
        for(let j=0;j<4;j++){
          if(d==='L')idx.push(k*4+j);
          else if(d==='R')idx.push(k*4+(3-j));
          else if(d==='U')idx.push(j*4+k);
          else idx.push((3-j)*4+k);
        }
        const {out,gained}=slide(idx.map(i=>g[i]));
        idx.forEach((i,j)=>{if(g[i]!==out[j])moved=true;g[i]=out[j]});
        score+=gained;
      }
      if(!moved){draw();return}
      spawn();beep(560,.04,'triangle',.03);
      if(score>bestScore){bestScore=score;try{localStorage.setItem('xenos_2048_best',String(bestScore))}catch(e){}}
      draw();
      if(g.includes(2048))sc.textContent+=' · You win!';
      else if(!canMove())sc.textContent+=' · No moves left';
    }
    function start(){g=Array(16).fill(0);score=0;spawn();spawn();draw()}
    const keys={ArrowLeft:'L',ArrowRight:'R',ArrowUp:'U',ArrowDown:'D'};
    body.tabIndex=0;
    body.addEventListener('keydown',e=>{const d=keys[e.key];if(!d)return;e.preventDefault();move(d)});
    body.addEventListener('pointerdown',()=>body.focus());
    let sx=0,sy=0;
    grid.addEventListener('pointerdown',e=>{sx=e.clientX;sy=e.clientY});
    grid.addEventListener('pointerup',e=>{
      const dx=e.clientX-sx,dy=e.clientY-sy;
      if(Math.max(Math.abs(dx),Math.abs(dy))<20)return;
      if(Math.abs(dx)>Math.abs(dy))move(dx>0?'R':'L');else move(dy>0?'D':'U');
    });
    again.onclick=()=>{start();body.focus()};
    start();
  }

  function appBreakout(body){
    body.style.background='#05070e';body.style.padding='0';
    const c=mk('canvas','display:block;width:100%;height:100%;touch-action:none;outline:none');c.width=360;c.height=260;c.tabIndex=0;
    body.appendChild(c);
    const x=c.getContext('2d');
    const COLS=8,ROWS=5,BW=40,BH=12,GAP=4;
    let bricks=[],paddle,ball,lives,score,lvl,gameOver=false,running=true,pauseUntil=0,raf=0,last=0;
    function build(){
      bricks=[];
      for(let r=0;r<ROWS;r++)for(let k=0;k<COLS;k++)bricks.push({x:k*(BW+GAP)+12,y:34+r*(BH+GAP),alive:true,hue:r*40});
    }
    function serve(){ball={x:paddle.x+paddle.w/2,y:c.height-40,vx:(R()<.5?-1:1)*(110+lvl*12),vy:-(150+lvl*12)};}
    function reset(){
      lvl=1;lives=3;score=0;gameOver=false;running=true;
      paddle={x:150,w:60};build();serve();pauseUntil=performance.now()+600;
      cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(loop);
    }
    function update(dt){
      ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
      if(ball.x<6){ball.x=6;ball.vx=Math.abs(ball.vx)}
      if(ball.x>c.width-6){ball.x=c.width-6;ball.vx=-Math.abs(ball.vx)}
      if(ball.y<6){ball.y=6;ball.vy=Math.abs(ball.vy)}
      const py=c.height-22;
      if(ball.vy>0&&ball.y>=py-6&&ball.y<=py+6&&ball.x>=paddle.x&&ball.x<=paddle.x+paddle.w){
        const off=(ball.x-(paddle.x+paddle.w/2))/(paddle.w/2);
        ball.vx=off*230;ball.vy=-Math.abs(ball.vy);beep(520,.04,'square',.03);
      }
      if(ball.y>c.height+10){
        lives--;beep(120,.25,'sawtooth',.05);
        if(lives<=0){gameOver=true;running=false}
        else{serve();pauseUntil=performance.now()+700}
      }
      for(const b of bricks){
        if(!b.alive)continue;
        if(ball.x>b.x&&ball.x<b.x+BW&&ball.y>b.y&&ball.y<b.y+BH){
          b.alive=false;ball.vy=-ball.vy;score+=10;beep(400+b.hue*4,.05,'triangle',.04);
          break;
        }
      }
      if(bricks.every(b=>!b.alive)){lvl++;build();serve();pauseUntil=performance.now()+800;beep(880,.2,'square',.05)}
    }
    function draw(){
      const W=c.width,H=c.height;
      x.fillStyle='#05070e';x.fillRect(0,0,W,H);
      for(const b of bricks){if(!b.alive)continue;x.fillStyle=`hsl(${b.hue+180} 80% 60%)`;x.fillRect(b.x,b.y,BW,BH)}
      x.fillStyle='#39e6c3';x.fillRect(paddle.x,H-22,paddle.w,8);
      x.beginPath();x.arc(ball.x,ball.y,5,0,Math.PI*2);x.fillStyle='#fff';x.fill();
      x.fillStyle='#8da0c0';x.font='12px system-ui';x.textAlign='left';
      x.fillText(`Score ${score}   Lives ${lives}   Level ${lvl}`,8,18);
      if(gameOver){
        x.fillStyle='rgba(0,0,0,.6)';x.fillRect(0,0,W,H);
        x.fillStyle='#fff';x.font='bold 16px system-ui';x.textAlign='center';
        x.fillText('Game over. Press Space or click to play again.',W/2,H/2);
      }
    }
    function loop(t){
      if(!c.isConnected)return;
      const dt=Math.min(.033,(t-last)/1000);last=t;
      if(running&&performance.now()>pauseUntil)update(dt);
      draw();
      raf=requestAnimationFrame(loop);
    }
    c.addEventListener('pointermove',e=>{
      const r=c.getBoundingClientRect();
      paddle.x=Math.max(0,Math.min(c.width-paddle.w,(e.clientX-r.left)*(c.width/r.width)-paddle.w/2));
    });
    c.addEventListener('keydown',e=>{
      if(e.key==='ArrowLeft')paddle.x=Math.max(0,paddle.x-16);
      else if(e.key==='ArrowRight')paddle.x=Math.min(c.width-paddle.w,paddle.x+16);
      else if(e.key===' '){if(gameOver)reset()}
      else return;
      e.preventDefault();
    });
    c.addEventListener('pointerdown',()=>{c.focus();if(gameOver)reset()});
    reset();
  }

  function appMemory(body){
    body.style.padding='10px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const info=mk('div','font:700 13px system-ui;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px');
    const again=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:4px 10px;font:700 12px system-ui;cursor:pointer','New game');
    const grid=mk('div','display:grid;grid-template-columns:repeat(4,1fr);gap:6px');
    body.appendChild(info);body.appendChild(grid);
    const SYM=['🐸','🍕','🚀','🎈','🌵','🎲','🧩','🍄'];
    let cards=[],open=[],lock=false,moves=0,matched=0;
    function start(){
      cards=[...SYM,...SYM].map((s,i)=>({s,i,up:false,done:false})).sort(()=>R()-.5);
      open=[];lock=false;moves=0;matched=0;draw();
    }
    function draw(){
      info.innerHTML='';
      info.appendChild(mk('span','',`Moves ${moves}`));
      info.appendChild(again);
      info.appendChild(mk('span','',matched===SYM.length?'Solved!':`Pairs ${matched}/${SYM.length}`));
      grid.innerHTML='';
      cards.forEach((card,idx)=>{
        const shown=card.up||card.done;
        const b=mk('button',`height:52px;border:0;border-radius:8px;font:22px system-ui;cursor:pointer;background:${card.done?'#1f4d3f':card.up?'#dfe8f5':'#2d3d66'}`,shown?card.s:'');
        b.onclick=()=>flip(idx);
        grid.appendChild(b);
      });
    }
    function flip(idx){
      const card=cards[idx];
      if(lock||card.up||card.done)return;
      card.up=true;open.push(idx);beep(500+R()*200,.04,'triangle',.03);
      if(open.length===2){
        moves++;lock=true;
        const [a,b]=open.map(k=>cards[k]);
        if(a.s===b.s){
          a.done=b.done=true;matched++;open=[];lock=false;beep(880,.12,'square',.04);
          if(matched===SYM.length)beep(1320,.4,'triangle',.05);
        }else{
          setTimeout(()=>{a.up=b.up=false;open=[];lock=false;draw()},700);
        }
      }
      draw();
    }
    again.onclick=start;
    start();
  }

  function appPomodoro(body){
    body.style.padding='14px';body.style.background='#0a1230';body.style.color='#dfe8f5';body.style.textAlign='center';
    const MODES={Focus:25,'Short break':5,'Long break':15};
    const tabs=mk('div','display:flex;gap:6px;justify-content:center;margin-bottom:10px;flex-wrap:wrap');
    const disp=mk('div','font:800 46px ui-monospace,monospace;margin:6px 0');
    const label=mk('div','font:700 13px system-ui;color:#8da0c0;margin-bottom:10px');
    const row=mk('div','display:flex;gap:8px;justify-content:center');
    const stats=mk('div','font:12px system-ui;color:#8da0c0;margin-top:12px');
    const btn=(t,f)=>{const b=mk('button','background:#17223c;border:1px solid #ffffff18;color:#dfe8f5;border-radius:8px;padding:8px 14px;font:700 13px system-ui;cursor:pointer',t);b.onclick=f;return b};
    let mode='Focus',left=MODES.Focus*60,running=false,iv=null,done=0;
    const playB=btn('Start',()=>{running?pause():go()});
    row.appendChild(playB);
    row.appendChild(btn('Reset',()=>{pause();left=MODES[mode]*60;show()}));
    Object.keys(MODES).forEach(m=>tabs.appendChild(btn(m,()=>{pause();mode=m;left=MODES[m]*60;show()})));
    body.appendChild(tabs);body.appendChild(label);body.appendChild(disp);body.appendChild(row);body.appendChild(stats);
    function show(){
      disp.textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');
      label.textContent=mode+(running?' · running':' · paused');
      stats.textContent='Focus sessions finished this visit: '+done;
    }
    function go(){running=true;playB.textContent='Pause';clearInterval(iv);iv=setInterval(tick,1000);timers.push(iv);show()}
    function pause(){running=false;playB.textContent='Start';clearInterval(iv);show()}
    function tick(){
      if(!disp.isConnected){clearInterval(iv);return}
      left--;
      if(left<=0){
        pause();
        beep(660,.2,'sine',.06);setTimeout(()=>beep(880,.3,'sine',.06),250);
        if(mode==='Focus'){done++;mode=done%4===0?'Long break':'Short break'}
        else mode='Focus';
        left=MODES[mode]*60;
      }
      show();
    }
    show();
  }

  function appColorPicker(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const sw=mk('div','height:90px;border-radius:12px;margin-bottom:10px;border:1px solid #ffffff22');
    const out=mk('div','font:800 16px ui-monospace,monospace;text-align:center;margin:10px 0');
    const saved=mk('div','display:flex;gap:6px;flex-wrap:wrap;min-height:28px');
    const save=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer;display:block;margin:0 auto 10px','Save swatch');
    const sliders={};
    const CH=['R','G','B'];
    const update=()=>{
      const h=hex();
      sw.style.background=h;
      out.textContent=h.toUpperCase()+'  rgb('+CH.map(c=>sliders[c].value).join(', ')+')';
    };
    const hex=()=>'#'+CH.map(c=>(+sliders[c].value).toString(16).padStart(2,'0')).join('');
    CH.forEach(ch=>{
      const row=mk('div','display:flex;align-items:center;gap:8px;margin:6px 0;font:700 12px system-ui');
      const lab=mk('span','width:14px',ch);
      const r=mk('input','flex:1');r.type='range';r.min=0;r.max=255;
      r.value=ch==='R'?120:ch==='G'?200:160;
      r.oninput=update;
      row.appendChild(lab);row.appendChild(r);body.appendChild(row);sliders[ch]=r;
    });
    body.appendChild(sw);body.appendChild(out);body.appendChild(save);body.appendChild(saved);
    save.onclick=()=>{
      const h=hex();
      const chip=mk('div',`width:28px;height:28px;border-radius:6px;background:${h};border:1px solid #ffffff33;cursor:pointer`);
      chip.title=h.toUpperCase();
      chip.onclick=()=>{CH.forEach((c,i)=>sliders[c].value=parseInt(h.slice(1+i*2,3+i*2),16));update()};
      saved.appendChild(chip);
    };
    update();
  }

  function appConverter(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const UNITS={
      Length:{m:1,km:1000,cm:.01,mm:.001,mi:1609.344,ft:.3048,in:.0254},
      Weight:{kg:1,g:.001,lb:.45359237,oz:.0283495},
      Data:{B:1,KB:1024,MB:1024**2,GB:1024**3}
    };
    const TEMP=['C','F','K'];
    const field='background:#0f1830;color:#dfe8f5;border:1px solid #ffffff20;border-radius:6px;padding:6px;font:13px system-ui';
    const sel=mk('select',field);
    const from=mk('select',field),to=mk('select',field);
    const inp=mk('input','width:100%;box-sizing:border-box;margin:10px 0;background:#0f1830;color:#dfe8f5;border:1px solid #ffffff20;border-radius:8px;padding:8px;font:15px system-ui');
    inp.type='number';inp.value='1';
    const out=mk('div','font:800 22px system-ui;text-align:center;margin-top:8px;min-height:30px');
    Object.keys(UNITS).concat(['Temperature']).forEach(k=>sel.appendChild(new Option(k,k)));
    const unitsFor=()=>sel.value==='Temperature'?TEMP:Object.keys(UNITS[sel.value]);
    function fillUnits(){
      const list=unitsFor();
      from.innerHTML='';to.innerHTML='';
      list.forEach(u=>{from.appendChild(new Option(u,u));to.appendChild(new Option(u,u))});
      to.selectedIndex=Math.min(1,list.length-1);
    }
    function convert(){
      const v=parseFloat(inp.value);
      if(isNaN(v)){out.textContent='—';return}
      let r;
      if(sel.value==='Temperature'){
        const c=from.value==='C'?v:from.value==='F'?(v-32)*5/9:v-273.15;
        r=to.value==='C'?c:to.value==='F'?c*9/5+32:c+273.15;
      }else{
        const U=UNITS[sel.value];
        r=v*U[from.value]/U[to.value];
      }
      out.textContent=(+r.toPrecision(7)).toLocaleString()+' '+to.value;
    }
    sel.onchange=()=>{fillUnits();convert()};
    from.onchange=convert;to.onchange=convert;inp.oninput=convert;
    body.appendChild(sel);body.appendChild(inp);
    const pair=mk('div','display:flex;gap:8px;align-items:center;justify-content:space-between');
    pair.appendChild(from);pair.appendChild(mk('span','','→'));pair.appendChild(to);
    body.appendChild(pair);body.appendChild(out);
    fillUnits();convert();
  }

  function appSequencer(body){
    body.style.padding='10px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const ROWS=[['C5',523],['A4',440],['G4',392],['E4',330],['C4',262]];
    const STEPS=12;
    const btnCss='background:#17223c;color:#dfe8f5;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer';
    const bar=mk('div','display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap');
    const play=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer','Play');
    const clear=mk('button',btnCss,'Clear');
    const rnd=mk('button',btnCss,'Random');
    const bpm=mk('input','flex:1;min-width:80px');bpm.type='range';bpm.min=60;bpm.max=200;bpm.value=120;
    const bpmLab=mk('span','font:12px system-ui;min-width:70px','120 BPM');
    const grid=mk('div','display:grid;grid-template-columns:44px repeat(12,1fr);gap:3px');
    bar.appendChild(play);bar.appendChild(clear);bar.appendChild(rnd);bar.appendChild(bpm);bar.appendChild(bpmLab);
    body.appendChild(bar);body.appendChild(grid);
    const on=ROWS.map(()=>Array(STEPS).fill(false));
    const cells=[];
    ROWS.forEach((r,ri2)=>{
      grid.appendChild(mk('div','font:700 11px system-ui;color:#8da0c0;display:flex;align-items:center',r[0]));
      for(let s=0;s<STEPS;s++){
        const b=mk('button','height:26px;border:0;border-radius:4px;cursor:pointer');
        b.onclick=()=>{on[ri2][s]=!on[ri2][s];paint()};
        grid.appendChild(b);cells.push(b);
      }
    });
    let cur=-1,iv=null;
    function paint(){
      cells.forEach((b,k)=>{
        const r=Math.floor(k/STEPS),s=k%STEPS;
        b.style.background=on[r][s]?(s===cur?'#9ff7e4':'#39e6c3'):(s===cur?'#2d3d66':'#17223c');
      });
    }
    function tick(){
      if(!grid.isConnected){stop();return}
      cur=(cur+1)%STEPS;
      ROWS.forEach((r,ri2)=>{if(on[ri2][cur])beep(r[1],.18,'triangle',.05)});
      paint();
    }
    function start(){cur=-1;clearInterval(iv);iv=setInterval(tick,30000/bpm.value);timers.push(iv);play.textContent='Stop'}
    function stop(){clearInterval(iv);iv=null;cur=-1;play.textContent='Play';paint()}
    play.onclick=()=>iv?stop():start();
    bpm.oninput=()=>{bpmLab.textContent=bpm.value+' BPM';if(iv){clearInterval(iv);iv=setInterval(tick,30000/bpm.value)}};
    clear.onclick=()=>{on.forEach(r=>r.fill(false));paint()};
    rnd.onclick=()=>{on.forEach(r=>r.forEach((_,s)=>{r[s]=R()<.3}));paint()};
    paint();
  }

  function appMail(body){
    body.style.background='#0a1230';body.style.display='flex';body.style.flexDirection='column';body.style.color='#dfe8f5';
    const KEY='xenos_mail';
    const SEED=[
      {id:1,from:'XenOS Team',subject:'Welcome to XenOS',body:'Thanks for trying the desktop! Open apps from the desktop icons or the Start menu.\n\nRight-click the desktop to change the wallpaper.',read:false},
      {id:2,from:'Alex',subject:'Lunch?',body:'Are you free at noon? The new place by the park is supposed to be great.',read:false},
      {id:3,from:'Weather Bot',subject:'Tomorrow looks sunny',body:'Expect clear skies with a light breeze. Bring sunglasses.',read:true},
      {id:4,from:'Sam',subject:'Re: stickman high score',body:'I beat your score on the stickman game. Rematch tomorrow?',read:false}
    ];
    let mails=null;
    try{mails=JSON.parse(localStorage.getItem(KEY))}catch(e){}
    if(!Array.isArray(mails))mails=SEED;
    const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(mails))}catch(e){}};
    const head=mk('div','display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #ffffff14;font:700 13px system-ui;flex:0 0 auto');
    const unreadLab=mk('span','');
    const compose=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:4px 10px;font:700 12px system-ui;cursor:pointer','Compose');
    head.appendChild(unreadLab);head.appendChild(compose);
    const split=mk('div','display:flex;flex:1;min-height:0');
    const list=mk('div','width:40%;overflow:auto;border-right:1px solid #ffffff14');
    const view=mk('div','flex:1;padding:12px;overflow:auto;font:13px system-ui;line-height:1.5');
    split.appendChild(list);split.appendChild(view);
    body.appendChild(head);body.appendChild(split);
    let sel=null;
    function showMail(m){
      view.innerHTML=`<div style="font:800 15px system-ui;margin-bottom:4px">${xosEsc(m.subject)}</div>
        <div style="color:#8da0c0;font-size:12px;margin-bottom:12px">From ${xosEsc(m.from)}</div>
        <div style="white-space:pre-wrap">${xosEsc(m.body)}</div>
        <div style="margin-top:14px"><button id="mdel" style="background:#3a2030;color:#ffb4c2;border:0;border-radius:6px;padding:5px 10px;font:700 12px system-ui;cursor:pointer">Delete</button></div>`;
      view.querySelector('#mdel').onclick=()=>{mails=mails.filter(x=>x.id!==m.id);sel=null;save();view.textContent='Deleted.';draw()};
    }
    function draw(){
      unreadLab.textContent='Inbox · '+mails.filter(m=>!m.read).length+' unread';
      list.innerHTML='';
      if(!mails.length)list.textContent='Inbox is empty.';
      mails.forEach(m=>{
        const it=mk('div',`padding:8px 10px;cursor:pointer;border-bottom:1px solid #ffffff0d;background:${m.id===sel?'#1c2a4a':'transparent'}`);
        it.innerHTML=`<div style="font:${m.read?'400':'700'} 12px system-ui">${xosEsc(m.from)}</div><div style="font:12px system-ui;color:#8da0c0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${xosEsc(m.subject)}</div>`;
        it.onclick=()=>{sel=m.id;m.read=true;save();showMail(m);draw()};
        list.appendChild(it);
      });
    }
    compose.onclick=()=>{
      const to=prompt('To?','Friend');if(!to)return;
      const subj=prompt('Subject?','Hello')||'(no subject)';
      const text=prompt('Message?','Hi there!')||'';
      mails.unshift({id:Date.now(),from:'Me to '+to.slice(0,30),subject:subj.slice(0,60),body:text.slice(0,500),read:true});
      save();beep(660,.1,'sine',.05);
      view.textContent='Sent.';draw();
    };
    if(mails[0]){sel=mails[0].id;mails[0].read=true;save();showMail(mails[0])}
    draw();
  }

  function appBrowser(body){
    body.style.background='#f5f7fb';body.style.display='flex';body.style.flexDirection='column';body.style.color='#222';
    const PAGES={
      'xen://home':'<h1>XenOS Browser</h1><p>This is a fake web browser that only knows a few pages.</p><ul><li><a href="xen://news">Today\'s news</a></li><li><a href="xen://recipes">Recipes</a></li><li><a href="xen://about">About this browser</a></li></ul>',
      'xen://news':'<h1>Today\'s news</h1><h3>Stickmen learn to fly</h3><p>Researchers say the pose is harder than it looks.</p><h3>Local cat wins the day</h3><p>It sat on the keyboard and typed a poem.</p>',
      'xen://recipes':'<h1>Recipes</h1><h3>Toast</h3><p>Bread, toaster, patience.</p><h3>Cold cereal</h3><p>Cereal, milk, a spoon, and a plan.</p>',
      'xen://about':'<h1>About</h1><p>Made for the XenOS desktop simulator. There is no real internet here.</p>'
    };
    const bar=mk('div','display:flex;gap:6px;padding:6px;background:#e3e8f2;align-items:center;flex:0 0 auto');
    const navCss='border:0;background:#fff;border-radius:6px;padding:4px 8px;cursor:pointer;font:13px system-ui';
    const back=mk('button',navCss,'◀');
    const fwd=mk('button',navCss,'▶');
    const addr=mk('input','flex:1;min-width:0;border:1px solid #ccd;border-radius:6px;padding:5px 8px;font:13px system-ui');
    const go=mk('button','border:0;background:#39e6c3;border-radius:6px;padding:5px 10px;font:700 12px system-ui;cursor:pointer','Go');
    const page=mk('div','flex:1;overflow:auto;padding:16px;font:14px system-ui;line-height:1.5');
    bar.appendChild(back);bar.appendChild(fwd);bar.appendChild(addr);bar.appendChild(go);
    body.appendChild(bar);body.appendChild(page);
    let hist=['xen://home'],at=0;
    function show(url){
      page.innerHTML=PAGES[url]||`<h1>Page not found</h1><p>${xosEsc(url)} is not in this little web.</p>`;
      addr.value=url;page.scrollTop=0;
      back.style.opacity=at>0?1:.4;fwd.style.opacity=at<hist.length-1?1:.4;
    }
    function navigate(url){
      hist=hist.slice(0,at+1);hist.push(url);at=hist.length-1;show(url);
    }
    back.onclick=()=>{if(at>0){at--;show(hist[at])}};
    fwd.onclick=()=>{if(at<hist.length-1){at++;show(hist[at])}};
    go.onclick=()=>navigate(addr.value.trim()||'xen://home');
    addr.addEventListener('keydown',e=>{if(e.key==='Enter')go.onclick()});
    page.addEventListener('click',e=>{
      const a=e.target.closest('a');
      if(!a)return;
      e.preventDefault();navigate(a.getAttribute('href'));
    });
    show('xen://home');
  }

  function appWeather(body){
    body.style.padding='14px';body.style.background='linear-gradient(160deg,#1f3c78,#0a1230)';body.style.color='#f5f9ff';
    const CITIES={Lisbon:{t:21,c:'Sunny',i:'☀️'},Oslo:{t:9,c:'Cloudy',i:'☁️'},Tokyo:{t:18,c:'Rain showers',i:'🌦️'},Cairo:{t:31,c:'Hot and clear',i:'🌤️'},Reykjavik:{t:4,c:'Snow flurries',i:'🌨️'}};
    const sel=mk('select','background:#0f1830;color:#f5f9ff;border:1px solid #ffffff30;border-radius:6px;padding:6px;font:13px system-ui');
    Object.keys(CITIES).forEach(c=>sel.appendChild(new Option(c,c)));
    const big=mk('div','font:900 50px system-ui;margin:12px 0 0');
    const desc=mk('div','font:700 15px system-ui');
    const detail=mk('div','font:13px system-ui;color:#b9c9e8;margin-top:12px;line-height:1.7');
    body.appendChild(sel);body.appendChild(big);body.appendChild(desc);body.appendChild(detail);
    const seeded=s=>{let h=0;for(const ch of new Date().toDateString()+s)h=(h*31+ch.charCodeAt(0))>>>0;return h};
    function draw(){
      const C=CITIES[sel.value];
      const seed=seeded(sel.value);
      const t=C.t+(seed%7)-3;
      const tomorrow=t+((seed>>3)%5)-2;
      const f=Math.round(t*9/5+32);
      const wind=5+(seed%20),hum=40+(seed%45);
      big.textContent=C.i+' '+t+'°C';
      desc.textContent=C.c+' · feels like '+(t-1)+'°C';
      detail.innerHTML=`Fahrenheit: ${f}°F<br>Wind: ${wind} km/h<br>Humidity: ${hum}%<br>Tomorrow: about ${tomorrow}°C<br><span style="opacity:.6">Updated ${new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} (made-up data)</span>`;
    }
    sel.onchange=draw;
    draw();
  }

  function appClipboard(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const KEY='xenos_clip';
    let items=[];
    try{const v=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(v))items=v}catch(e){}
    const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(items))}catch(e){}};
    const ta=mk('textarea','width:100%;box-sizing:border-box;height:70px;background:#0f1830;color:#dfe8f5;border:1px solid #ffffff20;border-radius:8px;padding:8px;font:13px ui-monospace,monospace;resize:none');
    const addB=mk('button','margin-top:8px;background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer','Copy to history');
    const clearB=mk('button','margin:8px 0 0 8px;background:#3a2030;color:#ffb4c2;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer','Clear history');
    const list=mk('div','margin-top:10px;display:flex;flex-direction:column;gap:6px;max-height:180px;overflow:auto');
    body.appendChild(ta);body.appendChild(addB);body.appendChild(clearB);body.appendChild(list);
    function draw(){
      list.innerHTML='';
      if(!items.length){list.textContent='History is empty.';return}
      items.forEach((t,i)=>{
        const row=mk('div','display:flex;gap:6px;align-items:center;background:#0f1830;border-radius:6px;padding:6px');
        const txt=mk('div','flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:12px ui-monospace,monospace',t);
        const use=mk('button','background:#17223c;color:#dfe8f5;border:0;border-radius:5px;padding:4px 8px;font:12px system-ui;cursor:pointer','Use');
        const x=mk('button','background:transparent;color:#8da0c0;border:0;cursor:pointer;font:14px system-ui','✕');
        use.onclick=()=>{ta.value=t;ta.focus()};
        x.onclick=()=>{items.splice(i,1);save();draw()};
        row.appendChild(txt);row.appendChild(use);row.appendChild(x);list.appendChild(row);
      });
    }
    addB.onclick=()=>{
      const t=ta.value;
      if(!t.trim())return;
      items=[t,...items.filter(v=>v!==t)].slice(0,20);
      save();draw();
      try{navigator.clipboard&&navigator.clipboard.writeText(t).catch(()=>{})}catch(e){}
    };
    clearB.onclick=()=>{items=[];save();draw()};
    draw();
  }

  function appSudoku(body){
    body.style.padding='10px';body.style.background='#0a1230';body.style.color='#dfe8f5';
    const info=mk('div','font:700 13px system-ui;margin-bottom:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap');
    const btnCss='background:#17223c;color:#dfe8f5;border:0;border-radius:6px;padding:5px 10px;font:700 12px system-ui;cursor:pointer';
    const newB=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:5px 10px;font:700 12px system-ui;cursor:pointer','New puzzle');
    const checkB=mk('button',btnCss,'Check');
    const solveB=mk('button',btnCss,'Show answer');
    const msg=mk('span','color:#8da0c0;font-weight:600','');
    const grid=mk('div','display:grid;grid-template-columns:repeat(9,1fr);gap:1px;background:#2d3d66;border:2px solid #2d3d66;width:100%;max-width:320px;margin:0 auto');
    info.appendChild(newB);info.appendChild(checkB);info.appendChild(solveB);info.appendChild(msg);
    body.appendChild(info);body.appendChild(grid);
    let sol=[],puz=[],cells=[];
    function valid(g,i,v){
      const r=Math.floor(i/9),c=i%9;
      for(let k=0;k<9;k++){
        if(g[r*9+k]===v&&r*9+k!==i)return false;
        if(g[k*9+c]===v&&k*9+c!==i)return false;
      }
      const br=Math.floor(r/3)*3,bc=Math.floor(c/3)*3;
      for(let a=0;a<3;a++)for(let b=0;b<3;b++){const j=(br+a)*9+bc+b;if(g[j]===v&&j!==i)return false}
      return true;
    }
    function fill(g){
      const i=g.indexOf(0);
      if(i<0)return true;
      const nums=[1,2,3,4,5,6,7,8,9].sort(()=>R()-.5);
      for(const v of nums){g[i]=v;if(valid(g,i,v)&&fill(g))return true}
      g[i]=0;return false;
    }
    function draw(){
      grid.innerHTML='';cells=[];
      for(let i=0;i<81;i++){
        const r=Math.floor(i/9),c=i%9;
        const shade=(Math.floor(r/3)+Math.floor(c/3))%2?'#0f1830':'#17223c';
        const inp=mk('input',`width:100%;aspect-ratio:1;box-sizing:border-box;border:0;text-align:center;font:700 16px system-ui;outline:none;background:${shade};color:${puz[i]?'#8da0c0':'#39e6c3'}`);
        inp.maxLength=1;
        inp.value=puz[i]||'';
        inp.readOnly=!!puz[i];
        inp.oninput=()=>{inp.value=inp.value.replace(/[^1-9]/g,'').slice(-1)};
        cells.push(inp);grid.appendChild(inp);
      }
    }
    function newPuzzle(){
      sol=Array(81).fill(0);fill(sol);
      puz=sol.slice();
      [...Array(81).keys()].sort(()=>R()-.5).slice(0,46).forEach(i=>puz[i]=0);
      msg.textContent='';draw();
    }
    newB.onclick=newPuzzle;
    checkB.onclick=()=>{
      const bad=[];let empty=0;
      cells.forEach((inp,i)=>{
        if(inp.readOnly)return;
        if(!inp.value){empty++;return}
        if(+inp.value!==sol[i])bad.push(i);
      });
      cells.forEach((inp,i)=>{inp.style.color=bad.includes(i)?'#f87171':(inp.readOnly?'#8da0c0':'#39e6c3')});
      msg.textContent=bad.length?bad.length+' wrong (red)':empty?'Looks right so far':'Solved!';
    };
    solveB.onclick=()=>{
      cells.forEach((inp,i)=>{if(!inp.readOnly){inp.value=sol[i];inp.style.color='#ffd23a'}});
      msg.textContent='Answer shown';
    };
    newPuzzle();
  }

  function appMaze(body){
    body.style.background='#05070e';body.style.padding='0';
    const c=mk('canvas','display:block;width:100%;height:100%;touch-action:none;outline:none');
    c.width=300;c.height=240;c.tabIndex=0;
    body.appendChild(c);
    const x=c.getContext('2d');
    const W=15,H=12,S=20;
    let cells=[],px=0,py=0,ex=W-1,ey=H-1,moves=0,won=false;
    function carve(){
      cells=Array.from({length:W*H},()=>({n:1,e:1,s:1,w:1,seen:false}));
      const stack=[[0,0]];cells[0].seen=true;
      while(stack.length){
        const [cx,cy]=stack[stack.length-1];
        const opts=[];
        if(cy>0&&!cells[(cy-1)*W+cx].seen)opts.push(['n',cx,cy-1]);
        if(cx<W-1&&!cells[cy*W+cx+1].seen)opts.push(['e',cx+1,cy]);
        if(cy<H-1&&!cells[(cy+1)*W+cx].seen)opts.push(['s',cx,cy+1]);
        if(cx>0&&!cells[cy*W+cx-1].seen)opts.push(['w',cx-1,cy]);
        if(!opts.length){stack.pop();continue}
        const [d,nx,ny]=opts[Math.floor(R()*opts.length)];
        const a=cells[cy*W+cx],b=cells[ny*W+nx];
        a[d]=0;
        b[{n:'s',s:'n',e:'w',w:'e'}[d]]=0;
        b.seen=true;stack.push([nx,ny]);
      }
    }
    function draw(){
      x.fillStyle='#05070e';x.fillRect(0,0,c.width,c.height);
      x.strokeStyle='#39e6c3';x.lineWidth=2;
      x.beginPath();
      for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++){
        const cl=cells[yy*W+xx],X=xx*S,Y=yy*S;
        if(cl.n){x.moveTo(X,Y);x.lineTo(X+S,Y)}
        if(cl.w){x.moveTo(X,Y);x.lineTo(X,Y+S)}
        if(yy===H-1&&cl.s){x.moveTo(X,Y+S);x.lineTo(X+S,Y+S)}
        if(xx===W-1&&cl.e){x.moveTo(X+S,Y);x.lineTo(X+S,Y+S)}
      }
      x.stroke();
      x.fillStyle='#ff7aa2';x.fillRect(ex*S+5,ey*S+5,S-10,S-10);
      x.fillStyle='#ffd23a';x.beginPath();x.arc(px*S+S/2,py*S+S/2,6,0,Math.PI*2);x.fill();
      x.fillStyle='#8da0c0';x.font='12px system-ui';x.textAlign='left';x.fillText('Moves '+moves,6,14);
      if(won){
        x.fillStyle='rgba(0,0,0,.6)';x.fillRect(0,0,c.width,c.height);
        x.fillStyle='#fff';x.textAlign='center';x.font='bold 15px system-ui';
        x.fillText('Solved in '+moves+' moves! Click for a new maze',c.width/2,c.height/2);
      }
    }
    function reset(){carve();px=0;py=0;moves=0;won=false;draw()}
    function move(dx,dy,dir){
      if(won)return;
      const cl=cells[py*W+px];
      if(cl[dir]){beep(90,.05,'square',.03);return}
      px+=dx;py+=dy;moves++;
      if(px===ex&&py===ey){won=true;beep(880,.3,'triangle',.05)}
      draw();
    }
    const keys={ArrowUp:[0,-1,'n'],ArrowDown:[0,1,'s'],ArrowLeft:[-1,0,'w'],ArrowRight:[1,0,'e']};
    c.addEventListener('keydown',e=>{
      const k=keys[e.key];
      if(!k)return;
      e.preventDefault();move(k[0],k[1],k[2]);
    });
    c.addEventListener('pointerdown',()=>{c.focus();if(won)reset()});
    reset();
  }

  function appSimon(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';body.style.textAlign='center';
    const COLS=[['#ff5c5c',330],['#5cff8a',392],['#5ca8ff',494],['#ffd75c',523]];
    const info=mk('div','font:700 14px system-ui;margin-bottom:10px;min-height:20px');
    const pad=mk('div','display:grid;grid-template-columns:1fr 1fr;gap:10px;width:200px;margin:0 auto');
    const go=mk('button','margin-top:12px;background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:7px 14px;font:700 13px system-ui;cursor:pointer','Start');
    body.appendChild(info);body.appendChild(pad);body.appendChild(go);
    const btns=COLS.map((col,i)=>{
      const b=mk('button',`height:84px;border:0;border-radius:14px;background:${col[0]}55;cursor:pointer`);
      b.onclick=()=>press(i);pad.appendChild(b);return b;
    });
    let seq=[],pos=0,showing=false,best=0;
    function flash(i,dur=380){
      btns[i].style.background=COLS[i][0];
      beep(COLS[i][1],dur/1000,'triangle',.06);
      setTimeout(()=>{btns[i].style.background=COLS[i][0]+'55'},dur);
    }
    function playSeq(){
      showing=true;info.textContent='Watch carefully… round '+seq.length+' · best '+best;
      let k=0;
      const tick=()=>{
        if(k>=seq.length){showing=false;info.textContent='Your turn! Repeat '+seq.length+' colours';return}
        flash(seq[k]);k++;setTimeout(tick,600);
      };
      setTimeout(tick,500);
    }
    function newRound(){seq.push(ri(0,3));pos=0;playSeq()}
    function press(i){
      if(showing||!seq.length)return;
      flash(i,200);
      if(i!==seq[pos]){
        best=Math.max(best,seq.length-1);
        info.textContent='Wrong! You reached round '+seq.length+'. Press Start to try again.';
        seq=[];beep(120,.4,'sawtooth',.06);go.textContent='Play again';
        return;
      }
      pos++;
      if(pos===seq.length){info.textContent='Nice! Next round…';setTimeout(newRound,900)}
    }
    go.onclick=()=>{seq=[];go.textContent='Restart';newRound()};
    info.textContent='Press Start to play. Repeat the colour pattern.';
  }

  function appHangman(body){
    body.style.padding='12px';body.style.background='#0a1230';body.style.color='#dfe8f5';body.style.textAlign='center';
    const WORDS=['xenos','window','pixel','browser','stickman','terminal','pumpkin','rocket','castle','planet','zombie','puzzle','jungle','garden'];
    const STAGES=[
      '  +---+\n  |   |\n      |\n      |\n      |\n      |\n=========',
      '  +---+\n  |   |\n  O   |\n      |\n      |\n      |\n=========',
      '  +---+\n  |   |\n  O   |\n  |   |\n      |\n      |\n=========',
      '  +---+\n  |   |\n  O   |\n /|   |\n      |\n      |\n=========',
      '  +---+\n  |   |\n  O   |\n /|\\  |\n      |\n      |\n=========',
      '  +---+\n  |   |\n  O   |\n /|\\  |\n /    |\n      |\n=========',
      '  +---+\n  |   |\n  O   |\n /|\\  |\n / \\  |\n      |\n========='
    ];
    const fig=mk('pre','font:14px ui-monospace,monospace;color:#8df0c0;margin:4px auto;line-height:1.2;text-align:left;display:inline-block');
    const word=mk('div','font:800 24px ui-monospace,monospace;letter-spacing:6px;margin:8px 0;min-height:30px');
    const kb=mk('div','display:grid;grid-template-columns:repeat(9,1fr);gap:4px;max-width:340px;margin:0 auto');
    const msg=mk('div','font:700 13px system-ui;min-height:18px;margin-top:8px');
    const again=mk('button','margin-top:8px;background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer','New word');
    body.appendChild(fig);body.appendChild(word);body.appendChild(kb);body.appendChild(msg);body.appendChild(again);
    let target='',guessed=new Set(),misses=0;
    const solved=()=>[...target].every(ch=>guessed.has(ch));
    const done=()=>misses>=STAGES.length-1||solved();
    function guess(ch){
      if(done()||guessed.has(ch))return;
      guessed.add(ch);
      if(target.includes(ch))beep(660,.08,'square',.04);
      else{misses++;beep(150,.12,'sawtooth',.05)}
      if(misses>=STAGES.length-1)msg.textContent='Hanged! The word was '+target.toUpperCase();
      else if(solved())msg.textContent='You saved them!';
      render();
    }
    function render(){
      fig.textContent=STAGES[misses];
      word.textContent=[...target].map(ch=>guessed.has(ch)?ch.toUpperCase():'_').join(' ');
      kb.innerHTML='';
      'abcdefghijklmnopqrstuvwxyz'.split('').forEach(ch=>{
        const bg=guessed.has(ch)?(target.includes(ch)?'#1f4d3f':'#4a2330'):'#17223c';
        const b=mk('button',`padding:6px 0;border:0;border-radius:6px;font:700 13px system-ui;cursor:pointer;background:${bg};color:#dfe8f5`,ch.toUpperCase());
        b.disabled=guessed.has(ch)||done();
        b.onclick=()=>guess(ch);
        kb.appendChild(b);
      });
    }
    function start(){
      target=WORDS[Math.floor(R()*WORDS.length)];
      guessed=new Set();misses=0;msg.textContent='';render();
    }
    body.tabIndex=0;
    body.addEventListener('keydown',e=>{if(/^[a-z]$/.test(e.key))guess(e.key)});
    body.addEventListener('pointerdown',()=>body.focus());
    again.onclick=start;
    start();
  }

  function appPong(body){
    body.style.background='#05070e';body.style.padding='0';
    const c=mk('canvas','display:block;width:100%;height:100%;touch-action:none;outline:none');
    c.width=360;c.height=240;c.tabIndex=0;
    body.appendChild(c);
    const x=c.getContext('2d');
    let p1=110,p2=110,b={x:180,y:120,vx:0,vy:0},ps=[0,0],over=false,raf=0,last=0;
    function serve(dir){b={x:c.width/2,y:c.height/2,vx:dir*180,vy:(R()*2-1)*120}}
    function step(dt){
      const target=b.y-30+(R()-.5)*4;
      p2+=Math.max(-150*dt,Math.min(150*dt,target-p2));
      p2=Math.max(0,Math.min(c.height-60,p2));
      b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(b.y<4){b.y=4;b.vy=Math.abs(b.vy)}
      if(b.y>c.height-4){b.y=c.height-4;b.vy=-Math.abs(b.vy)}
      if(b.vx<0&&b.x<=24&&b.x>=12&&b.y>=p1&&b.y<=p1+60){b.x=24;b.vx=Math.abs(b.vx)*1.05;b.vy+=(b.y-(p1+30))*4;beep(440,.05,'square',.03)}
      if(b.vx>0&&b.x>=c.width-24&&b.x<=c.width-12&&b.y>=p2&&b.y<=p2+60){b.x=c.width-24;b.vx=-Math.abs(b.vx)*1.05;b.vy+=(b.y-(p2+30))*4;beep(330,.05,'square',.03)}
      if(b.x<0){ps[1]++;serve(1);beep(180,.2,'sawtooth',.04)}
      if(b.x>c.width){ps[0]++;serve(-1);beep(180,.2,'sawtooth',.04)}
      if(ps[0]>=7||ps[1]>=7)over=true;
    }
    function paint(){
      x.fillStyle='#05070e';x.fillRect(0,0,c.width,c.height);
      x.fillStyle='#2a3a5c';
      for(let y=0;y<c.height;y+=12)x.fillRect(c.width/2-1,y,2,6);
      x.fillStyle='#39e6c3';x.fillRect(12,p1,6,60);
      x.fillStyle='#ff7aa2';x.fillRect(c.width-18,p2,6,60);
      x.fillStyle='#fff';x.beginPath();x.arc(b.x,b.y,5,0,Math.PI*2);x.fill();
      x.font='bold 22px ui-monospace,monospace';x.textAlign='center';x.fillStyle='#dfe8f5';
      x.fillText(ps[0]+'   '+ps[1],c.width/2,28);
      if(over){
        x.fillStyle='rgba(0,0,0,.55)';x.fillRect(0,0,c.width,c.height);
        x.fillStyle='#fff';x.font='bold 15px system-ui';
        x.fillText(ps[0]>ps[1]?'You win! Click to play again':'Computer wins. Click to play again',c.width/2,c.height/2);
      }
    }
    function frame(t){
      if(!c.isConnected)return;
      const dt=Math.min(.033,(t-last)/1000);last=t;
      if(!over)step(dt);
      paint();
      raf=requestAnimationFrame(frame);
    }
    function reset(){p1=110;p2=110;ps=[0,0];over=false;serve(R()<.5?-1:1);cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(frame)}
    c.addEventListener('pointermove',e=>{
      const r=c.getBoundingClientRect();
      p1=Math.max(0,Math.min(c.height-60,(e.clientY-r.top)*(c.height/r.height)-30));
    });
    c.addEventListener('keydown',e=>{
      if(e.key==='ArrowUp')p1=Math.max(0,p1-18);
      else if(e.key==='ArrowDown')p1=Math.min(c.height-60,p1+18);
      else return;
      e.preventDefault();
    });
    c.addEventListener('pointerdown',()=>{c.focus();if(over)reset()});
    reset();
  }

  function appArt(body){
    body.style.background='#0a1230';body.style.padding='10px';body.style.display='flex';body.style.flexDirection='column';body.style.gap='8px';body.style.color='#dfe8f5';
    const c=mk('canvas','width:100%;flex:1;min-height:0;border-radius:8px;background:#000');
    c.width=400;c.height=300;
    const row=mk('div','display:flex;gap:8px;justify-content:center;flex:0 0 auto');
    const gen=mk('button','background:#39e6c3;color:#071018;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer','Generate');
    const dl=mk('button','background:#17223c;color:#dfe8f5;border:0;border-radius:6px;padding:6px 12px;font:700 12px system-ui;cursor:pointer','Download PNG');
    row.appendChild(gen);row.appendChild(dl);
    body.appendChild(c);body.appendChild(row);
    function draw(){
      const x=c.getContext('2d');
      const g=x.createLinearGradient(0,0,c.width,c.height);
      g.addColorStop(0,`hsl(${ri(0,360)} 70% 25%)`);
      g.addColorStop(1,`hsl(${ri(0,360)} 80% 15%)`);
      x.fillStyle=g;x.fillRect(0,0,c.width,c.height);
      const n=ri(8,22);
      for(let i=0;i<n;i++){
        x.globalAlpha=.25+R()*.5;
        x.fillStyle=`hsl(${ri(0,360)} 85% ${50+R()*25}%)`;
        if(R()<.5){x.beginPath();x.arc(rr(0,c.width),rr(0,c.height),rr(10,90),0,Math.PI*2);x.fill()}
        else{
          x.save();x.translate(rr(0,c.width),rr(0,c.height));x.rotate(rr(0,Math.PI*2));
          const w=rr(10,60),h=rr(10,60);x.fillRect(-w/2,-h/2,w,h);x.restore();
        }
      }
      x.globalAlpha=1;
      x.font='bold 14px system-ui';x.fillStyle='#ffffffaa';x.fillText('XenOS Art #'+ri(100,999),10,c.height-10);
    }
    gen.onclick=draw;
    dl.onclick=()=>{
      c.toBlob(blob=>{
        if(!blob)return;
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);a.download='xen-art.png';
        document.body.appendChild(a);a.click();a.remove();
      });
    };
    draw();
  }

  /* ---- desktop extras: wrapped icon grid, scrollable start menu, right-click menu, remembered wallpaper ---- */
  const dkEl=dom.querySelector('#dk');
  // #wins covers the whole desktop, so the icon column must sit above it (windows stay above icons: their z-index starts at 11)
  iconWrap.style.flexFlow='column wrap';iconWrap.style.maxHeight='calc(100% - 80px)';iconWrap.style.columnGap='6px';iconWrap.style.zIndex='1';
  menu.style.maxHeight='60vh';menu.style.overflowY='auto';
  const WKEYS=Object.keys(WALLS);
  let wallIdx=0;
  try{const sv=localStorage.getItem('xenos_wall');if(WKEYS.includes(sv))wallIdx=WKEYS.indexOf(sv)}catch(e){}
  function nextWall(){
    wallIdx=(wallIdx+1)%WKEYS.length;
    dkEl.style.background=WALLS[WKEYS[wallIdx]];
    try{localStorage.setItem('xenos_wall',WKEYS[wallIdx])}catch(e){}
  }
  const ctxMenu=mk('div','position:absolute;display:none;z-index:9999;background:#0c1428f2;border:1px solid #ffffff22;border-radius:8px;padding:4px;min-width:180px;box-shadow:0 10px 30px #0008;font:13px system-ui');
  dkEl.appendChild(ctxMenu);
  function ctxItem(label,fn){
    const b=mk('button','display:block;width:100%;text-align:left;background:transparent;border:0;color:#dfe8f5;padding:7px 10px;border-radius:6px;font:13px system-ui;cursor:pointer',label);
    b.onmouseenter=()=>b.style.background='#1c2a4a';
    b.onmouseleave=()=>b.style.background='transparent';
    b.onclick=()=>{ctxMenu.style.display='none';fn()};
    return b;
  }
  dkEl.addEventListener('contextmenu',e=>{
    if(e.target.closest('#bar,#menu,#wins > div'))return;
    e.preventDefault();
    ctxMenu.innerHTML='';
    ctxMenu.append(
      ctxItem('📝 New note',()=>makeWin('Notes',360,300,220,140,appNotes)),
      ctxItem('🎨 Next wallpaper',nextWall),
      ctxItem('📊 Task manager',()=>makeWin('Task Manager',360,260,400,170,appTaskManager)),
      ctxItem('ℹ️ About XenOS',()=>makeWin('About XenOS',360,260,360,170,appAbout))
    );
    const r=dkEl.getBoundingClientRect();
    ctxMenu.style.left=Math.min(e.clientX-r.left,r.width-200)+'px';
    ctxMenu.style.top=Math.min(e.clientY-r.top,r.height-150)+'px';
    ctxMenu.style.display='block';
  });
  dkEl.addEventListener('pointerdown',e=>{if(!ctxMenu.contains(e.target))ctxMenu.style.display='none'});

  APPS.push(
    ['🧱','Breakout',()=>makeWin('Breakout',360,260,200,60,appBreakout)],
    ['🔢','2048',()=>makeWin('2048',340,380,160,70,app2048)],
    ['🃏','Memory',()=>makeWin('Memory',330,360,300,80,appMemory)],
    ['🍅','Pomodoro',()=>makeWin('Pomodoro',320,260,420,80,appPomodoro)],
    ['🎚️','Color Picker',()=>makeWin('Color Picker',340,320,360,60,appColorPicker)],
    ['📏','Converter',()=>makeWin('Converter',340,300,240,60,appConverter)],
    ['🎼','Sequencer',()=>makeWin('Sequencer',480,260,180,120,appSequencer)],
    ['✉️','Mail',()=>makeWin('Mail',520,320,120,60,appMail)],
    ['🌐','Browser',()=>makeWin('Browser',520,340,160,80,appBrowser)],
    ['🌤️','Weather',()=>makeWin('Weather',340,300,500,60,appWeather)],
    ['📋','Clipboard',()=>makeWin('Clipboard',340,320,470,140,appClipboard)],
    ['🧮','Sudoku',()=>makeWin('Sudoku',360,400,80,30,appSudoku)],
    ['🌀','Maze',()=>makeWin('Maze',320,300,500,110,appMaze)],
    ['🟥','Simon',()=>makeWin('Simon',300,330,20,20,appSimon)],
    ['🔤','Hangman',()=>makeWin('Hangman',360,380,40,40,appHangman)],
    ['🏓','Pong',()=>makeWin('Pong',380,280,260,260,appPong)],
    ['🖼️','Art',()=>makeWin('Art',440,380,120,140,appArt)]
  );
  // desktop icons
  APPS.forEach(a=>{const ic=mk('div','width:84px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;color:#eaf1ff;text-shadow:0 1px 3px #000');
   ic.innerHTML=`<div style="font-size:34px">${a[0]}</div><div style="font:600 12px system-ui">${a[1]}</div>`;ic.onclick=a[2];iconWrap.appendChild(ic)});
  // start menu
  APPS.forEach(a=>{const it=mk('button','display:flex;align-items:center;gap:10px;width:100%;background:transparent;border:0;color:#dfe8f5;padding:9px 10px;border-radius:8px;font:700 13px system-ui;cursor:pointer;text-align:left');it.innerHTML=`<span style="font-size:18px">${a[0]}</span>${a[1]}`;it.onmouseenter=()=>it.style.background='#1c2a4a';it.onmouseleave=()=>it.style.background='transparent';it.onclick=()=>{menu.style.display='none';a[2]()};menu.appendChild(it)});
  dom.querySelector('#start').onclick=e=>{e.stopPropagation();menu.style.display=menu.style.display==='none'?'block':'none'};
  dom.querySelector('#dk').addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&e.target.id!=='start')menu.style.display='none'});
  const clk=dom.querySelector('#clock');const ck=()=>{const n=new Date();clk.innerHTML=n.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+'<br>'+n.toLocaleDateString()};ck();timers.push(setInterval(ck,1000));
  // open a couple to start
  makeWin('Terminal',420,250,150,80,appTerminal);
  this.destroy=()=>{timers.forEach(clearInterval);docHandlers.forEach(h=>document.removeEventListener(h[0],h[1]))};
 }});

/* ---- STICKMAN WARS (separate page) ---- */
reg({id:'stickman',name:'Stickman Wars',genre:'Stickman Survival',emoji:'🥷',tag:'shooter',bg:'#0b0f18',iframe:'stickman.html',badge:'NEW',
 desc:'Survive stickman waves, buy swords and armor, and take down the boss every 50 waves.'});
/* ---- WORDLE (separate page) ---- */
reg({id:'wordle',name:'Wordle',genre:'Word Puzzle',emoji:'🔤',tag:'puzzle',bg:'#121213',iframe:'wordle.html',badge:'NEW',
 desc:'Guess the hidden five-letter word in six tries. Green, yellow and grey tiles show how close you are.'});

/* ---- 27. LANE HOP: Frogger-style crossing ---- */
reg({id:'lanehop',name:'Lane Hop',genre:'Crossing',emoji:'🐸',tag:'arcade',bg:'#0a1a12',
 desc:'Hop across the river on logs and dodge the traffic. Every crossing makes it faster.',
 hint:'Arrow keys or WASD to hop. Ride the logs over the water. You have 3 lives.',
 thumb(g){g.fillStyle='#0a1a12';g.fillRect(0,0,900,560);const rows=[['#2a7a3a',0],['#1d4fa0',1],['#1d4fa0',2],['#2a7a3a',3],['#3a3f48',4],['#3a3f48',5],['#3a3f48',6],['#2a7a3a',7],['#2a7a3a',8]];rows.forEach(r=>{g.fillStyle=r[0];g.fillRect(0,28+r[1]*56,900,56)});g.fillStyle='#8a5a2b';g.fillRect(40,28+56+8,200,40);g.fillRect(420,28+2*56+8,240,40);g.fillStyle='#e8332b';g.fillRect(300,28+4*56+14,90,28);g.fillStyle='#ffe033';g.fillRect(620,28+5*56+14,90,28);g.fillStyle='#fff';g.beginPath();g.arc(450,28+8*56+28,18,0,TAU);g.fill()},
 make(api){
  const COLS=9,CW=100,RH=56,OY=28,ROWS=9;
  // row 0 = goal grass, 1-2 river, 3 grass, 4-6 road, 7 grass, 8 start
  const isRiver=r=>r===1||r===2,isRoad=r=>r>=4&&r<=6;
  let row,px,py,lives,lvl,logs,cars,dead,deadT;
  const rowY=r=>OY+r*RH;
  function mkLanes(){
    logs=[];cars=[];
    for(const r of[1,2]){const dir=r===1?1:-1;let x=-80;while(x<W+80){const w=rr(120,200);logs.push({r,x,w,v:dir*(50+lvl*6)});x+=w+rr(60,160)}}
    for(const r of[4,5,6]){const dir=r%2?1:-1;let x=rr(0,200);while(x<W+60){const w=rr(70,100);cars.push({r,x,w,v:dir*(60+lvl*10+r*5),c:['#e8332b','#ffe033','#ff8a3d','#eee'][Math.floor(Math.random()*4)]});x+=w+rr(140,300)}}
  }
  function place(){row=8;px=COLS*CW/2;py=rowY(8)+RH/2;}
  function reset(){lives=3;lvl=1;dead=false;deadT=0;place();mkLanes()}
  this.start=reset;
  function die(){if(dead)return;dead=true;deadT=.9;lives--;api.beep(160,.3,'sawtooth',.06,70);}
  this.key=(c,d)=>{
    if(!d||dead)return;
    const cur=Math.round((px-CW/2)/CW);
    if(c==='ArrowUp'||c==='KeyW'){if(row>0){row--;py=rowY(row)+RH/2;if(row===0){api.add(100);lvl++;place();mkLanes();api.beep(900,.2,'sine',.05,1300);return}api.add(5);api.beep(600,.05)}}
    else if(c==='ArrowDown'||c==='KeyS'){if(row<8){row++;py=rowY(row)+RH/2}}
    else if(c==='ArrowLeft'||c==='KeyA'){px=clamp(cur-1,0,COLS-1)*CW+CW/2}
    else if(c==='ArrowRight'||c==='KeyD'){px=clamp(cur+1,0,COLS-1)*CW+CW/2}
  };
  this.update=dt=>{
    if(dead){deadT-=dt;if(deadT<=0){if(lives<=0){api.over('SPLAT!','Level '+lvl,'Score '+api.getScore());return}dead=false;place()}return}
    for(const l of logs)l.x+=l.v*dt;
    for(const l of logs){if(l.v>0&&l.x>W+80)l.x-=W+160+l.w;if(l.v<0&&l.x+l.w<-80)l.x+=W+160+l.w}
    for(const c of cars)c.x+=c.v*dt;
    for(const c of cars){if(c.v>0&&c.x>W+60)c.x-=W+140+c.w;if(c.v<0&&c.x+c.w<-60)c.x+=W+140+c.w}
    if(isRiver(row)){
      const l=logs.find(l=>l.r===row&&px>l.x&&px<l.x+l.w);
      if(!l){die();return}
      px+=l.v*dt;
    }
    if(px<-10||px>W+10){die();return}
    if(isRoad(row)){for(const c of cars)if(c.r===row&&px+20>c.x&&px-20<c.x+c.w){die();return}}
  };
  this.render=g=>{
    for(let r=0;r<ROWS;r++){
      g.fillStyle=isRiver(r)?'#1d4fa0':isRoad(r)?'#3a3f48':'#2a7a3a';g.fillRect(0,rowY(r),W,RH);
      if(isRoad(r)){g.fillStyle='#ffffff40';for(let x=0;x<W;x+=60)g.fillRect(x,rowY(r)+RH/2-2,30,4)}
    }
    for(const l of logs){g.fillStyle='#8a5a2b';rnd(l.x,rowY(l.r)+8,l.w,RH-16,8);g.fill()}
    for(const c of cars){g.fillStyle=c.c;rnd(c.x,rowY(c.r)+12,c.w,RH-24,8);g.fill();g.fillStyle='#0008';g.fillRect(c.v>0?c.x+c.w-18:c.x+8,rowY(c.r)+18,10,RH-36)}
    if(!dead||Math.floor(deadT*10)%2===0){
      g.fillStyle='#9dff6a';g.beginPath();g.arc(px,py,18,0,TAU);g.fill();
      g.fillStyle='#063';g.beginPath();g.arc(px-6,py-8,4,0,TAU);g.arc(px+6,py-8,4,0,TAU);g.fill();
    }
    g.fillStyle='#fff';g.font='800 16px system-ui';g.textAlign='left';g.fillText('Lives '+'♥'.repeat(Math.max(0,lives)),16,20);
    g.textAlign='right';g.fillText('Level '+lvl,W-16,20);g.textAlign='left';
  };
 }});

/* ---- 28. TAC ATTACK: tic-tac-toe vs an unbeatable CPU ---- */
reg({id:'tacattack',name:'Tac Attack',genre:'Strategy',emoji:'❌',tag:'strategy',bg:'#0c1222',
 desc:'Tic-tac-toe against a CPU that never misses. Win rounds to build your score.',
 hint:'Click an empty square to place your X. The CPU answers with O. Wins are worth 100, draws 25.',
 thumb(g){g.fillStyle='#0c1222';g.fillRect(0,0,900,560);g.strokeStyle='#39e6c3';g.lineWidth=8;g.lineCap='round';for(const x of[380,520])gLine(g,x,140,x,460);for(const y of[260,340])gLine(g,260,y,640,y);g.strokeStyle='#ff4d6d';g.lineWidth=12;gLine(g,290,170,350,230);gLine(g,350,170,290,230);g.strokeStyle='#4da6ff';g.beginPath();g.arc(560,200,28,0,TAU);g.stroke()},
 make(api){
  const LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const BX=300,BY=110,CS=100;
  let board,phase,t,msg,wins,losses,draws;
  const winner=b=>{for(const[a,c,d]of LINES)if(b[a]&&b[a]===b[c]&&b[a]===b[d])return b[a];return b.every(v=>v)?'draw':null};
  function minimax(b,isO,depth){
    const w=winner(b);
    if(w==='O')return 10-depth;if(w==='X')return depth-10;if(w==='draw')return 0;
    let best=isO?-Infinity:Infinity;
    for(let i=0;i<9;i++)if(!b[i]){b[i]=isO?'O':'X';const v=minimax(b,!isO,depth+1);b[i]='';best=isO?Math.max(best,v):Math.min(best,v)}
    return best;
  }
  function cpuMove(){
    let best=-Infinity,pick=-1;
    for(let i=0;i<9;i++)if(!board[i]){board[i]='O';const v=minimax(board,false,1);board[i]='';if(v>best){best=v;pick=i}}
    board[pick]='O';
  }
  function newRound(){board=Array(9).fill('');phase='play';msg='Your move (X)'}
  function reset(){wins=0;losses=0;draws=0;api.setScore(0);newRound()}
  this.start=reset;
  this.pointer=(x,y,type)=>{
    if(type!=='down'||phase!=='play')return;
    const c=Math.floor((x-BX)/CS),r=Math.floor((y-BY)/CS);
    if(c<0||c>2||r<0||r>2)return;
    const i=r*3+c;if(board[i])return;
    board[i]='X';api.beep(700,.08,'sine',.05);
    const w=winner(board);
    if(w){finish(w);return}
    phase='cpu';t=.45;
  };
  function finish(w){
    if(w==='X'){wins++;api.add(100);msg='You win this round!'}
    else if(w==='O'){losses++;msg='The CPU wins this round'}
    else{draws++;api.add(25);msg='Draw'}
    phase='end';t=1.8;
  }
  this.update=dt=>{
    if(phase==='cpu'){t-=dt;if(t<=0){cpuMove();const w=winner(board);if(w){finish(w)}else{phase='play';msg='Your move (X)'}}}
    else if(phase==='end'){t-=dt;if(t<=0)newRound()}
  };
  function line(g,x1,y1,x2,y2){g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()}
  this.render=g=>{
    g.strokeStyle='#39e6c3';g.lineWidth=8;g.lineCap='round';
    for(let k=1;k<3;k++){line(g,BX+k*CS,BY+10,BX+k*CS,BY+3*CS-10);line(g,BX+10,BY+k*CS,BX+3*CS-10,BY+k*CS)}
    for(let i=0;i<9;i++){const c=i%3,r=Math.floor(i/3),cx=BX+c*CS+CS/2,cy=BY+r*CS+CS/2;
      if(board[i]==='X'){g.strokeStyle='#ff4d6d';g.lineWidth=10;line(g,cx-32,cy-32,cx+32,cy+32);line(g,cx+32,cy-32,cx-32,cy+32)}
      else if(board[i]==='O'){g.strokeStyle='#4da6ff';g.lineWidth=10;g.beginPath();g.arc(cx,cy,32,0,TAU);g.stroke()}}
    g.fillStyle='#fff';g.font='800 22px system-ui';g.textAlign='center';
    g.fillText(msg,W/2,BY+3*CS+50);
    g.fillStyle='#8da0c0';g.font='700 16px system-ui';g.fillText('Wins '+wins+'   Losses '+losses+'   Draws '+draws,W/2,BY+3*CS+80);g.textAlign='left';
  };
 }});


/* ---- 30. TYPING BLITZ: type the falling words ---- */
reg({id:'typing',name:'Typing Blitz',genre:'Typing',emoji:'⌨️',tag:'arcade',bg:'#0d1020',
 desc:'Words rain down the screen. Type each one before it hits the bottom.',
 hint:'Type the falling word exactly and it disappears. Don’t let 3 words reach the floor.',
 thumb(g){g.fillStyle='#0d1020';g.fillRect(0,0,900,560);const ws=[['rocket',150,120],['castle',520,220],['comet',260,330],['planet',640,400]];g.font='800 34px system-ui';g.textAlign='center';ws.forEach((w,i)=>{g.fillStyle=['#39e6c3','#ffe14d','#ff7ac8','#4da6ff'][i];g.fillText(w[0],w[1]+60,w[2]+30)});g.fillStyle='#1a2238';g.fillRect(200,470,500,50);g.fillStyle='#fff';g.fillText('pla',450,505)},
 make(api){
  const WORDS=['cat','dog','jump','pixel','laser','comet','castle','dragon','shadow','window','coffee','orbit','jungle','thunder','magnet','puzzle','rhythm','galaxy','planet','rocket','garden','bright','ninja','zombie'];
  let words,buf,lives,lvl,spawnT,done,floorY;
  floorY=0;
  function reset(){words=[];buf='';lives=3;lvl=1;spawnT=0;done=0;api.setScore(0)}
  this.start=reset;
  this.key=(c,d)=>{
    if(!d)return;
    if(c==='Backspace'){buf=buf.slice(0,-1);return}
    if(c.startsWith('Key')&&c.length===4){buf+=c.slice(3).toLowerCase();if(buf.length>20)buf=buf.slice(-20);
      const i=words.findIndex(w=>w.t===buf);
      if(i>=0){api.add(words[i].t.length*10+lvl*5);words.splice(i,1);buf='';done++;api.beep(1000,.06,'sine',.05);if(done%5===0)lvl++}
      else if(!words.some(w=>w.t.startsWith(buf))){api.beep(200,.05,'square',.03)}
    }
  };
  this.update=dt=>{
    spawnT-=dt;
    if(spawnT<=0){spawnT=Math.max(.9,2.2-lvl*.15);const t=WORDS[Math.floor(Math.random()*WORDS.length)];words.push({t,x:rr(70,W-220),y:-30,v:30+lvl*9})}
    for(const w of words)w.y+=w.v*dt;
    floorY=H-70;
    for(let i=words.length-1;i>=0;i--){
      if(words[i].y>floorY){words.splice(i,1);lives--;api.beep(160,.3,'sawtooth',.06,70);
        if(lives<=0){api.over('OVERRUN','Words typed: '+done,'Score '+api.getScore());return}}
    }
  };
  this.render=g=>{
    g.strokeStyle='#ff4d6d';g.lineWidth=3;g.setLineDash([10,8]);g.beginPath();g.moveTo(0,floorY);g.lineTo(W,floorY);g.stroke();g.setLineDash([]);
    g.font='800 34px system-ui';g.textAlign='left';
    for(const w of words){const ok=buf.length&&w.t.startsWith(buf);
      g.fillStyle=ok?'#39e6c3':'#fff';g.fillText(w.t,w.x,w.y+24)}
    g.fillStyle='#1a2238';rnd(150,H-58,600,48,10);g.fill();
    g.fillStyle='#39e6c3';g.font='800 26px ui-monospace,monospace';g.textAlign='center';g.fillText(buf+'|',W/2,H-24);
    g.fillStyle='#fff';g.font='800 16px system-ui';g.textAlign='left';g.fillText('Lives '+'♥'.repeat(Math.max(0,lives)),16,28);
    g.textAlign='right';g.fillText('Level '+lvl+'   Typed '+done,W-16,28);g.textAlign='left';
  };
 }});





/* ---- CONNECT FOUR (2P local) ---- */
reg({id:'connect4',name:'Connect Four',genre:'2-Player Strategy',emoji:'🔴',tag:'2player',bg:'#0b1224',
 desc:'Drop discs into columns. First to line up four wins. Red goes first.',
 hint:'Click a column to drop your disc. Red and yellow take turns.',
 make(api){
  const CW=7,RH=6,CS=90,OX=(W-CW*CS)/2,OY=90;
  let b,turn,over;
  function reset(){b=Array(CW*RH).fill(0);turn=1;over=false;api.setScore(0)}
  this.start=reset;
  function winner(){
    const D=[[1,0],[0,1],[1,1],[1,-1]];
    for(let y=0;y<RH;y++)for(let x=0;x<CW;x++){const v=b[y*CW+x];if(!v)continue;
      for(const[dx,dy]of D){let k=1;while(k<4){const X=x+dx*k,Y=y+dy*k;if(X<0||Y<0||X>=CW||Y>=RH||b[Y*CW+X]!==v)break;k++}if(k===4)return v}}
    return b.every(v=>v)?3:0;
  }
  this.pointer=(x,y,type)=>{
    if(type!=='down'||over)return;
    const c=Math.floor((x-OX)/CS);if(c<0||c>=CW)return;
    let r=RH-1;while(r>=0&&b[r*CW+c])r--;if(r<0)return;
    b[r*CW+c]=turn;api.beep(turn===1?400:600,.08,'sine',.05);
    const w=winner();
    if(w){over=true;api.add(100);
      if(w===3)api.over('DRAW!','Board full','Score '+api.getScore());
      else api.over((w===1?'RED':'YELLOW')+' WINS!','Four in a row','Score '+api.getScore())}
    else turn=3-turn;
  };
  this.update=()=>{};
  this.render=g=>{
    g.fillStyle='#1c4fbf';rnd(OX-12,OY-12,CW*CS+24,RH*CS+24,18);g.fill();
    for(let y=0;y<RH;y++)for(let x=0;x<CW;x++){const v=b[y*CW+x];g.fillStyle=v===1?'#ff4d6d':v===2?'#ffe14d':'#0b1224';
      g.beginPath();g.arc(OX+x*CS+CS/2,OY+y*CS+CS/2,CS/2-8,0,TAU);g.fill()}
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='center';
    g.fillText(over?'':'Turn: '+(turn===1?'RED':'YELLOW'),W/2,OY-24);g.textAlign='left';
  };
 }});



/* ---- COLOR MATCH (Stroop) ---- */
reg({id:'stroop',name:'Color Match',genre:'Reflex',emoji:'🌈',tag:'brain',bg:'#0c0f1c',
 desc:'The word says one colour but is painted another. Tap the PAINT colour, not the word.',
 hint:'Click the button that matches the colour the word is WRITTEN in. 30 seconds.',
 make(api){
  const NAMES=['RED','GREEN','BLUE','YELLOW'],HEX=['#ff4d6d','#2bbf6a','#4da6ff','#ffe14d'];
  let word,ink,left,score,streak;
  const BW=190,BH=70,BY=440,BX=i=>(W-4*BW-3*20)/2+i*(BW+20);
  function newQ(){word=Math.floor(Math.random()*4);ink=word;while(ink===word)ink=Math.floor(Math.random()*4);
    // half the time the ink matches the word so the colour name alone is not enough
    if(Math.random()<.4)ink=word}
  function reset(){left=30;score=0;streak=0;newQ();api.setScore(0)}
  this.start=reset;
  this.update=dt=>{left-=dt;if(left<=0)api.over('TIME!','Correct: '+score,'Score '+api.getScore())};
  this.pointer=(x,y,type)=>{
    if(type!=='down')return;
    for(let i=0;i<4;i++){if(x>BX(i)&&x<BX(i)+BW&&y>BY&&y<BY+BH){
      if(i===ink){score++;streak++;api.add(10+streak*2);api.beep(800,.05,'sine',.04)}else{streak=0;api.beep(180,.1,'square',.04)}
      newQ();return}}
  };
  this.render=g=>{
    g.fillStyle='#fff';g.font='900 110px system-ui';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=HEX[ink];g.fillText(NAMES[word],W/2,250);
    g.font='700 18px system-ui';g.fillStyle='#8da0c0';g.fillText('Time '+Math.ceil(left)+'s   Correct '+score+'   Streak '+streak,W/2,130);
    g.textBaseline='alphabetic';
    for(let i=0;i<4;i++){g.fillStyle=HEX[i];rnd(BX(i),BY,BW,BH,16);g.fill();g.fillStyle='#0c0f1c';g.font='800 20px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(NAMES[i],BX(i)+BW/2,BY+BH/2);g.textBaseline='alphabetic'}
    g.textAlign='left';
  };
 }});


/* ---- BATTLESHIP vs CPU ---- */
reg({id:'battleship',name:'Battleship',genre:'Strategy',emoji:'🚢',tag:'strategy',bg:'#071522',
 desc:'Sink the CPU fleet before it sinks yours. Your fleet is on the left, the enemy waters on the right.',
 hint:'Click a square on the enemy grid (right) to fire. The CPU fires back on your grid.',
 make(api){
  const N=8,CS=46,LX=70,RX=W-70-N*CS,GY=120;
  const SHIPS=[5,4,3,3,2];
  let mine,theirs,myShots,cpuShots,over,msg;
  function place(){const g=Array(N*N).fill(0);
    for(const L of SHIPS){let ok=false;while(!ok){const h=Math.random()<.5;const x=Math.floor(Math.random()*(h?N-L+1:N)),y=Math.floor(Math.random()*(h?N:N-L+1));
      const cells=[];for(let k=0;k<L;k++)cells.push(h?(y*N+x+k):((y+k)*N+x));
      if(cells.every(c=>!g[c])){cells.forEach(c=>g[c]=1);ok=true}}}
    return g}
  function reset(){mine=place();theirs=place();myShots=Array(N*N).fill(0);cpuShots=Array(N*N).fill(0);over=false;msg='Your turn: fire at the enemy grid';api.setScore(0)}
  this.start=reset;
  const left=g=>g.filter(v=>v===1).length;
  this.pointer=(x,y,type)=>{
    if(type!=='down'||over)return;
    const cx=Math.floor((x-RX)/CS),cy=Math.floor((y-GY)/CS);
    if(cx<0||cy<0||cx>=N||cy>=N)return;
    const i=cy*N+cx;if(myShots[i])return;
    myShots[i]=1;
    if(theirs[i]===1){theirs[i]=2;api.add(50);msg='HIT!';api.beep(700,.15,'sawtooth',.06,120)}
    else{msg='Miss';api.beep(300,.08,'sine',.04)}
    if(left(theirs)===0){over=true;api.over('YOU WIN!','The enemy fleet is sunk','Score '+api.getScore());return}
    // CPU answers
    let j;do{j=Math.floor(Math.random()*N*N)}while(cpuShots[j]);cpuShots[j]=1;
    if(mine[j]===1){mine[j]=2;msg+'';if(left(mine)===0){over=true;api.over('DEFEAT','Your fleet was sunk','Score '+api.getScore())}}
  };
  this.update=()=>{};
  function grid(g,b,ox,hide,shots){
    for(let i=0;i<N*N;i++){const x=ox+(i%N)*CS,y=GY+((i/N)|0)*CS;
      g.fillStyle='#0f3a5a';g.fillRect(x,y,CS-2,CS-2);
      const v=b[i];
      if(v===2){g.fillStyle='#ff4d6d';g.beginPath();g.arc(x+CS/2,y+CS/2,CS/4,0,TAU);g.fill()}
      else if(v===1&&!hide){g.fillStyle='#8da0c0';g.fillRect(x+6,y+6,CS-14,CS-14)}
      else if(shots[i]&&v===0){g.fillStyle='#4da6ff';g.beginPath();g.arc(x+CS/2,y+CS/2,5,0,TAU);g.fill()}
    }
  }
  this.render=g=>{
    g.fillStyle='#fff';g.font='800 18px system-ui';g.textAlign='center';
    g.fillText('YOUR FLEET',LX+N*CS/2,GY-22);g.fillText('ENEMY WATERS',RX+N*CS/2,GY-22);
    grid(g,mine,LX,false,cpuShots);grid(g,theirs,RX,true,myShots);
    g.fillStyle='#ffe14d';g.font='700 20px system-ui';g.fillText(msg,W/2,H-40);g.textAlign='left';
  };
 }});


/* ---- TANK BATTLE (2P local) ---- */
reg({id:'tanks',name:'Tank Battle',genre:'2-Player Shooter',emoji:'🛡️',tag:'2player',bg:'#1a2010',
 desc:'Top-down tank duel. Dodge, bounce your shots off walls, and blast your rival. First to 5 rounds wins.',
 hint:'P1: WASD move, F fire.  P2: arrow keys move, Enter fire. Shots bounce once off walls.',
 make(api){
  const CS=40,CW=W/CS|0,CH=(H-60)/CS|0;
  let wall,t1,t2,bullets,round,w1,w2,over,hold={};
  function mkWalls(){wall=Array(CW*CH).fill(0);for(let i=0;i<22;i++){const x=2+Math.floor(Math.random()*(CW-4)),y=2+Math.floor(Math.random()*(CH-4));wall[y*CW+x]=1;if(Math.random()<.5)wall[y*CW+x+1]=1}
    for(let x=0;x<CW;x++){wall[x]=1;wall[(CH-1)*CW+x]=1}for(let y=0;y<CH;y++){wall[y*CW]=1;wall[y*CW+CW-1]=1}
    for(const[x,y]of[[1,CH/2|0],[CW-2,CH/2|0]])wall[y*CW+x]=0;}
  function free(x,y){const c=Math.floor(x/CS),r=Math.floor(y/CS);return c>=0&&r>=0&&c<CW&&r<CH&&!wall[r*CW+c]}
  function newRound(){mkWalls();t1={x:CS*1.5,y:CS*(CH/2),a:0,cd:0,hp:1};t2={x:W-CS*1.5,y:CS*(CH/2),a:Math.PI,cd:0,hp:1};bullets=[];over=false}
  function reset(){round=1;w1=0;w2=0;api.setScore(0);newRound()}
  this.start=reset;
  this.key=(c,d)=>{hold[c]=d;if(!d)return;
    if(c==='KeyF')fire(t1,1);if(c==='Enter')fire(t2,2)};
  function fire(t,who){if(t.cd>0||!t.hp||over)return;t.cd=.5;api.beep(200,.08,'square',.04);
    bullets.push({x:t.x+Math.cos(t.a)*22,y:t.y+Math.sin(t.a)*22,vx:Math.cos(t.a)*420,vy:Math.sin(t.a)*420,bounce:1,who})}
  this.pointer=()=>{};
  this.update=dt=>{
    if(over)return;
    for(const[t,up,dn,lf,rt,ccw,cw]of[[t1,'KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE'],[t2,'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftRight','ControlRight']]){
      if(!t.hp)continue;
      t.cd-=dt;const ms=130*dt,rs=2.6*dt;
      if(hold[lf])t.a-=rs;if(hold[rt])t.a+=rs;
      let dx=0,dy=0;if(hold[up])dy-=1;if(hold[dn])dy+=1;
      if(dx||dy){const l=Math.hypot(dx,dy);dx/=l;dy/=l}
      if(hold[up]){const nx=t.x+Math.cos(t.a)*ms,ny=t.y+Math.sin(t.a)*ms;if(free(nx,t.y))t.x=nx;if(free(t.x,ny))t.y=ny}
      if(hold[dn]){const nx=t.x-Math.cos(t.a)*ms*.6,ny=t.y-Math.sin(t.a)*ms*.6;if(free(nx,t.y))t.x=nx;if(free(t.x,ny))t.y=ny}
    }
    for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];
      const nx=b.x+b.vx*dt,ny=b.y+b.vy*dt;
      if(!free(nx,b.y)){b.vx=-b.vx;b.bounce--}if(!free(b.x,ny)){b.vy=-b.vy;b.bounce--}
      b.x+=b.vx*dt;b.y+=b.vy*dt;
      for(const t of[t1,t2]){if(t.hp&&Math.hypot(b.x-t.x,b.y-t.y)<16&&!(b.who===(t===t1?1:2)&&b.bounce===1)){t.hp=0;bullets.splice(i,1);
        if(t===t1)w2++;else w1++;api.add(100);
        if(w1>=5||w2>=5){over=true;api.over(w1>=5?'PLAYER 1 WINS!':'PLAYER 2 WINS!',w1+' – '+w2,'Score '+api.getScore())}
        else{over=true;setTimeout(()=>{if(w1<5&&w2<5)newRound()},1200)}
        break}}
      if(!bullets[i])continue;
      if(b.bounce<0||b.x<0||b.y<0||b.x>W||b.y>H)bullets.splice(i,1);
    }
  };
  this.render=g=>{
    for(let r=0;r<CH;r++)for(let c=0;c<CW;c++){if(wall[r*CW+c]){g.fillStyle='#5a4a30';g.fillRect(c*CS,r*CS,CS,CS);g.fillStyle='#4a3c26';g.fillRect(c*CS+4,r*CS+4,CS-8,CS-8)}}
    for(const[t,col]of[[t1,'#39e6c3'],[t2,'#ff4d6d']]){if(!t.hp)continue;
      g.save();g.translate(t.x,t.y);g.rotate(t.a);g.fillStyle=col;g.fillRect(-16,-14,32,28);g.fillStyle='#222';g.fillRect(8,-4,18,8);g.restore();
      g.fillStyle=col;g.beginPath();g.arc(t.x,t.y,6,0,TAU);g.fill()}
    g.fillStyle='#ffe14d';for(const b of bullets){g.beginPath();g.arc(b.x,b.y,4,0,TAU);g.fill()}
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='center';g.fillText('P1 '+w1+'  –  '+w2+' P2',W/2,30);g.textAlign='left';
  };
 }});



/* ---- DOODLE HOP ---- */
reg({id:'doodle',name:'Doodle Hop',genre:'Arcade',emoji:'🦘',tag:'arcade',bg:'#0f1a2e',
 desc:'Bounce up an endless tower of platforms. Every platform higher than the last. Don’t fall!',
 hint:'Move the mouse or use ← → to steer. Land on platforms to bounce.',
 make(api){
  let p,plats,top,score,mx;
  function reset(){p={x:W/2,y:H-120,vy:-700};plats=[{x:W/2-50,y:H-70,w:110,h:14}];for(let y=H-170;y>-200;y-=rr(70,110))plats.push({x:rr(20,W-120),y,w:rr(70,110),h:14});top=0;score=0;api.setScore(0)}
  this.start=reset;
  this.key=()=>{};
  this.pointer=(x)=>{mx=x};
  this.update=dt=>{
    if(keys_lr('ArrowLeft'))p.x-=420*dt;if(keys_lr('ArrowRight'))p.x+=420*dt;
    if(mx!==undefined)p.x+=clamp(mx-p.x,-420*dt,420*dt);
    if(p.x<-20)p.x=W+10;if(p.x>W+20)p.x=-10;
    const prev=p.y;p.vy+=1100*dt;p.y+=p.vy*dt;
    if(p.vy>0)for(const q of plats){if(p.x>q.x&&p.x<q.x+q.w&&prev<=q.y&&p.y>=q.y){p.y=q.y;p.vy=-760;api.beep(700,.05,'sine',.04);break}}
    if(p.y<H*.4){const d=H*.4-p.y;p.y=H*.4;top+=d;for(const q of plats)q.y+=d;
      if(top>score){api.add(Math.round(d));score=top}
      for(let i=plats.length-1;i>=0;i--)if(plats[i].y>H)plats.splice(i,1);
      while(plats.length<12){const last=Math.min(...plats.map(q=>q.y));plats.push({x:rr(20,W-120),y:last-rr(70,110),w:rr(70,110),h:14})}}
    if(p.y>H+60){api.over('FELL!','Height '+Math.round(top),'Score '+api.getScore())}
  };
  const keys_lr=c=>!!api.keys[c];
  this.render=g=>{
    g.fillStyle='#4da6ff';for(const q of plats)rnd(q.x,q.y,q.w,q.h,6),g.fill();
    g.fillStyle='#ffe14d';g.beginPath();g.arc(p.x,p.y-12,14,0,TAU);g.fill();g.fillStyle='#222';g.fillRect(p.x-6,p.y-16,4,4);g.fillRect(p.x+4,p.y-16,4,4);
    g.fillStyle='#fff';g.font='700 18px system-ui';g.fillText('Height '+Math.round(top),16,30);
  };
 }});


/* ---- DODGE ARENA ---- */
reg({id:'dodge',name:'Dodge Arena',genre:'Survival',emoji:'⚪',tag:'arcade',bg:'#0a0f1c',
 desc:'Stay alive. Balls bounce around the arena and speed up over time. Survive as long as you can.',
 hint:'Move with the mouse or the arrow keys. Touching a ball ends the run.',
 make(api){
  let p,balls,t,mx,my;
  function reset(){p={x:W/2,y:H/2};balls=[];for(let i=0;i<3;i++)addBall();t=0;api.setScore(0)}
  this.start=reset;
  function addBall(){const a=Math.random()*TAU,s=140+Math.random()*60;balls.push({x:rr(60,W-60),y:rr(60,H-60),vx:Math.cos(a)*s,vy:Math.sin(a)*s,r:14+Math.random()*10})}
  this.key=()=>{};
  this.pointer=(x,y,type)=>{if(type!=='up'){mx=x;my=y}};
  this.update=dt=>{
    t+=dt;api.setScore(Math.floor(t*10));
    const sp=360*dt;
    if(api.keys.ArrowLeft)p.x-=sp;if(api.keys.ArrowRight)p.x+=sp;if(api.keys.ArrowUp)p.y-=sp;if(api.keys.ArrowDown)p.y+=sp;
    if(mx!==undefined){p.x+=clamp(mx-p.x,-420*dt,420*dt);p.y+=clamp(my-p.y,-420*dt,420*dt)}
    p.x=clamp(p.x,14,W-14);p.y=clamp(p.y,14,H-14);
    if(balls.length<3+Math.floor(t/12))addBall();
    const boost=1+t/40;
    for(const b of balls){b.x+=b.vx*dt*boost;b.y+=b.vy*dt*boost;
      if(b.x<b.r||b.x>W-b.r){b.vx*=-1;b.x=clamp(b.x,b.r,W-b.r)}
      if(b.y<b.r||b.y>H-b.r){b.vy*=-1;b.y=clamp(b.y,b.r,H-b.r)}
      if(Math.hypot(b.x-p.x,b.y-p.y)<b.r+10){api.over('HIT!','Survived '+t.toFixed(1)+' s','Score '+api.getScore());return}}
  };
  this.render=g=>{
    g.fillStyle='#ff4d6d';for(const b of balls){g.beginPath();g.arc(b.x,b.y,b.r,0,TAU);g.fill()}
    g.fillStyle='#39e6c3';g.beginPath();g.arc(p.x,p.y,10,0,TAU);g.fill();
    g.fillStyle='#fff';g.font='700 18px system-ui';g.fillText('Time '+t.toFixed(1)+'s',16,30);
  };
 }});

/* ---- FISHING (timing) ---- */
reg({id:'fishing',name:'Lucky Fishing',genre:'Timing',emoji:'🎣',tag:'arcade',bg:'#0b2a3a',
 desc:'Cast your line and wait for a bite. Tap at exactly the right moment to reel in a fish. Bigger fish = more points.',
 hint:'Click to cast. When the float dips, click again to hook the fish. Don’t pull too early.',
 make(api){
  let state,t,fishSize,catches,lastMsg,bite;
  function reset(){state='idle';catches=0;lastMsg='Click to cast!';api.setScore(0)}
  this.start=reset;
  this.pointer=(x,y,type)=>{
    if(type!=='down')return;
    if(state==='idle'||state==='fail'){state='wait';t=1.5+Math.random()*3.5;lastMsg='Waiting for a bite…';api.beep(400,.1,'sine',.04)}
    else if(state==='wait'){state='early';lastMsg='Too early! The fish got away.';api.beep(160,.2,'square',.04);state='fail'}
    else if(state==='bite'){const q=Math.max(0,1-(performance.now()-bite)/700);const size=Math.round(5+q*40+Math.random()*20);
      state='caught';catches++;api.add(size*2);lastMsg='Caught a '+size+' cm fish!';api.beep(900,.15,'sine',.05);t=1.6}
  };
  this.update=dt=>{
    if(state==='wait'){t-=dt;if(t<=0){state='bite';bite=performance.now()}}
    else if(state==='bite'){if(performance.now()-bite>700){state='fail';lastMsg='The fish swam away…'}}
    else if(state==='caught'){t-=dt;if(t<=0)state='idle'}
  };
  this.render=g=>{
    g.fillStyle='#1d6a8a';g.fillRect(0,260,W,H-260);g.fillStyle='#3a8fb0';for(let i=0;i<8;i++)g.fillRect(40+i*110,300+(i%2)*20,70,4);
    g.strokeStyle='#e8e8e8';g.lineWidth=2;g.beginPath();g.moveTo(W/2,80);g.lineTo(W/2,260);g.stroke();
    const dip=state==='bite'?(performance.now()%200<100?40:20):0;
    g.fillStyle='#ff4d6d';g.beginPath();g.arc(W/2,262+dip,12,0,TAU);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(W/2,248+dip,6,0,TAU);g.fill();
    g.fillStyle='#fff';g.font='700 22px system-ui';g.textAlign='center';g.fillText(lastMsg,W/2,H-60);
    g.font='600 16px system-ui';g.fillText('Catches: '+catches,W/2,H-30);g.textAlign='left';
  };
 }});

/* ---- BOWLING ---- */
reg({id:'bowling',name:'Ten Pins',genre:'Sports',emoji:'🎳',tag:'arcade',bg:'#1c1a14',
  desc:'Roll the ball down the lane and knock down the pins. Ten frames, two rolls each. The pins knock into each other.',
  hint:'Move the mouse left and right to aim. Click to roll. Pins knock into each other, so one ball can clear the rack.',
  make(api){
   // Pins are discs that can be pushed by the ball and by each other. Standing pins face the bowler:
   // the head (narrow end) points down the lane, the belly is at the back. Fallen pins lie along their fall.
   const PR=9, BR=16, LANE=100, RACK=[[0,0],[-22,-38],[22,-38],[-44,-76],[0,-76],[44,-76],[-66,-114],[-22,-114],[22,-114],[66,-114]];
   let aimX,ball,pins,frame,rollsLeft,phase='aim',settleT=0,prevDown=0,firstDown=0,msg='',msgT=0,clk=0;
   function resetPins(){pins=RACK.map(([x,y])=>({x:W/2+x*.9,y:110-y*.45,vx:0,vy:0,up:true,gone:false,fdir:-Math.PI/2}));prevDown=0}
   function reset(){aimX=W/2;ball=null;frame=1;rollsLeft=2;phase='aim';resetPins();api.setScore(0)}
   function downCount(){return pins.filter(p=>!p.up).length}
   function moving(){return pins.some(p=>!p.gone&&(p.vx||p.vy))}
   this.start=reset;
   this.state=()=>({phase,frame,rollsLeft,down:downCount(),pins:pins.map(p=>({x:Math.round(p.x),y:Math.round(p.y),up:p.up,gone:p.gone}))});
   this.pointer=(x,y,type)=>{if(type==='move'||type==='down')aimX=clamp(x,W/2-180,W/2+180);
     if(type==='down'&&phase==='aim'&&frame<=10){phase='roll';ball={x:aimX,y:H-60,vx:(aimX-W/2)*0.6,vy:-820,done:false}}};
   // Advances the pins one step: friction, pin-to-pin impacts, and the gutters.
   function stepPins(dt){
     for(const p of pins){if(p.gone)continue;
       p.x+=p.vx*dt;p.y+=p.vy*dt;
       const k=Math.exp(-(p.up?6:2.6)*dt);p.vx*=k;p.vy*=k;
       if(Math.hypot(p.vx,p.vy)<4){p.vx=0;p.vy=0}
       if(p.vx||p.vy)p.fdir=Math.atan2(p.vy,p.vx);
       if(p.y<-30){p.gone=true;p.up=false}
     }
     for(let it=0;it<3;it++)for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++){
       const a=pins[i],b=pins[j];if(a.gone||b.gone)continue;
       const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),min=2*PR;
       if(d>=min||d<0.01)continue;
       const nx=dx/d,ny=dy/d,ov=(min-d)/2;
       a.x-=nx*ov;a.y-=ny*ov;b.x+=nx*ov;b.y+=ny*ov;
       const rv=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
       if(rv<0){const imp=-1.8*rv/2;a.vx-=imp*nx;a.vy-=imp*ny;b.vx+=imp*nx;b.vy+=imp*ny;
         // A hard hit knocks a standing pin over, and it keeps the momentum.
         if(-rv>40){if(a.up){a.up=false;api.beep(620,.03,'triangle',.03)}if(b.up){b.up=false;api.beep(700,.03,'triangle',.03)}}
       }
     }
     // Gutters: a pin that rolls past the lane edge is out of play and counts as down.
     for(const p of pins){if(p.gone)continue;
       if(p.x<W/2-LANE-PR*2||p.x>W/2+LANE+PR*2){p.gone=true;p.up=false;p.vx=0;p.vy=0}
       else if(p.x<W/2-LANE+PR){p.x=W/2-LANE+PR;p.vx=Math.abs(p.vx)*.4}
       else if(p.x>W/2+LANE-PR){p.x=W/2+LANE-PR;p.vx=-Math.abs(p.vx)*.4}
     }
   }
   this.update=dt=>{
     msgT=Math.max(0,msgT-dt);
     if(phase==='roll'){
       ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
       // The ball pushes pins it reaches; it keeps rolling, slower after each hit.
       for(const p of pins){if(p.gone)continue;
         const d=Math.hypot(ball.x-p.x,ball.y-p.y);
         if(d<BR+PR){const nx=(p.x-ball.x)/(d||1),ny=(p.y-ball.y)/(d||1),sp=Math.hypot(ball.vx,ball.vy)*.55+90;
           p.vx+=nx*sp;p.vy+=ny*sp;if(p.up){p.up=false;api.beep(520,.05,'square',.04)}
           const k=1-Math.min(.18,sp/5000);ball.vx*=k;ball.vy*=k;
           if(ball.vy>-260)ball.vy=-260;
           p.x+=nx*(BR+PR-d);p.y+=ny*(BR+PR-d);
         }
       }
       ball.t=(ball.t||0)+dt;
       if(ball.y<90||ball.t>3){ball.done=true;phase='settle';settleT=0}
     }else if(phase==='settle'){
       settleT+=dt;
       stepPins(dt);
       if(!moving()||settleT>5){
         for(const p of pins)if(!p.gone){p.vx=0;p.vy=0}
         phase='score';
       }
     }else if(phase==='score'){
       const down=downCount(),knocked=down-prevDown;
       if(knocked>0)api.add(knocked*10);
       prevDown=down;
       if(rollsLeft===2&&down===10){api.add(150);api.beep(1200,.3,'sine',.05);msg='STRIKE! +150';msgT=1.6;endFrame()}
       else if(rollsLeft===1&&down===10){api.add(100);api.beep(1000,.25,'sine',.05);msg='SPARE! +100';msgT=1.6;endFrame()}
       else if(rollsLeft===2){firstDown=down;rollsLeft=1;ball=null;phase='aim'}
       else endFrame();
     }
   };
   function endFrame(){
     ball=null;frame++;rollsLeft=2;
     if(frame>10){api.over('GAME!','Final pins down: '+downCount(),'Score '+api.getScore());phase='over';return}
     resetPins();phase='aim';
   }
   // Standing pin: a belly circle at the back, a red neck band, and a smaller head toward the bowler.
   function drawPin(g,p){
     g.fillStyle='#fff';g.beginPath();g.arc(p.x,p.y-3,PR,0,TAU);g.fill();
     g.beginPath();g.arc(p.x,p.y+5,PR*.6,0,TAU);g.fill();
     g.fillStyle='#c0314a';g.fillRect(p.x-PR*.6,p.y+2,PR*1.2,2.5);
   }
   // Fallen pin: a bottle lying along the direction it fell, head first.
   function drawDown(g,p){
     g.save();g.translate(p.x,p.y);g.rotate(p.fdir);
     g.fillStyle='#e9e6df';g.beginPath();g.ellipse(0,0,PR*1.6,PR*.7,0,0,TAU);g.fill();
     g.fillStyle='#c0314a';g.fillRect(-PR*.5,-PR*.7,2.5,PR*1.4);
     g.restore();
   }
   this.render=g=>{
     g.fillStyle='#8a6a3a';g.fillRect(W/2-LANE-20,0,LANE*2+40,H);
     g.fillStyle='#4a3a22';g.fillRect(W/2-LANE-20,0,20,H);g.fillRect(W/2+LANE,0,20,H);
     g.fillStyle='#b08a52';g.fillRect(W/2-LANE,0,LANE*2,H);
     for(const p of pins){if(p.gone)continue;if(p.up)drawPin(g,p);else drawDown(g,p)}
     if(phase==='aim'){g.fillStyle='#ffe14d';g.fillRect(aimX-2,H-160,4,30)}
     if(ball&&!ball.done){g.fillStyle='#2b6cff';g.beginPath();g.arc(ball.x,ball.y,BR,0,TAU);g.fill()}
     g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='center';g.fillText('Frame '+Math.min(10,frame)+'/10   Rolls left '+rollsLeft,W/2,H-20);
     if(msgT>0){g.fillStyle='#ffe14d';g.font='900 56px system-ui';g.fillText(msg,W/2,H/2)}
     g.textAlign='left';
   };
  }});

/* ---- DARTS ---- */
reg({id:'darts',name:'Dart Dash',genre:'Sports',emoji:'🎯',tag:'arcade',bg:'#14101c',
 desc:'Throw 15 darts at the board. The bullseye is worth the most. Watch your aim: the target wobbles.',
 hint:'Click to throw at the spot your cursor is over. The dart flies where the target is when you click.',
 make(api){
  const CX=W/2,CY=H/2-10,R=190;
  let mx,my,darts,left,thrown,t,lastHit;
  function reset(){darts=[];left=15;t=0;lastHit='';api.setScore(0)}
  this.start=reset;
  this.pointer=(x,y,type)=>{if(type==='move'||type==='down'){mx=x;my=y}
    if(type==='down'&&left>0){const ox=Math.sin(t*2.2)*18,oy=Math.cos(t*1.7)*14;const px=mx+ox,py=my+oy;
      const d=Math.hypot(px-CX,py-CY);let pts=0;
      if(d<=R){const ring=Math.ceil(d/(R/5));pts=ring<=1?50:Math.max(0,6-ring)*10;if(ring<=1)pts=50}
      darts.push({x:px,y:py});left--;api.add(pts);lastHit=pts?'+'+pts:'Miss';api.beep(pts>=40?900:500,.06,'sine',.04);
      if(left===0)api.over('ALL DARTS THROWN','Score '+api.getScore(),'Score '+api.getScore())}};
  this.update=dt=>{t+=dt};
  this.render=g=>{
    for(let r=5;r>=1;r--){g.fillStyle=r%2?'#2a2236':'#e8d9a8';g.beginPath();g.arc(CX,CY,R*r/5,0,TAU);g.fill()}
    g.fillStyle='#c0314a';g.beginPath();g.arc(CX,CY,R/10,0,TAU);g.fill();g.fillStyle='#2bbf6a';g.beginPath();g.arc(CX,CY,R/22,0,TAU);g.fill();
    for(const d of darts){g.fillStyle='#ffe14d';g.fillRect(d.x-2,d.y-16,4,16);g.fillStyle='#ff4d6d';g.beginPath();g.arc(d.x,d.y,4,0,TAU);g.fill()}
    if(mx!==undefined&&left>0){const ox=Math.sin(t*2.2)*18,oy=Math.cos(t*1.7)*14;g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(mx+ox,my+oy,12,0,TAU);g.stroke()}
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='left';g.fillText('Darts left: '+left,16,30);g.textAlign='right';g.fillText(lastHit,W-16,30);g.textAlign='left';
  };
 }});





/* ---- PINBALL ---- */
reg({id:'pinball',name:'Pinball',genre:'Arcade',emoji:'🎰',tag:'arcade',bg:'#100818',
 desc:'Keep the ball in play with the flippers. Hit the bumpers to rack up points.',
 hint:'Left flipper: Z or A. Right flipper: / or D. Space launches the ball.',
 make(api){
  let b,bumpers,lf,rf,launched,lives;
  const BUMP=[[300,200],[500,200],[400,300],[260,320],[540,320]];
  function reset(){b={x:W-40,y:H-80,vx:0,vy:0};bumpers=BUMP.map(([x,y])=>({x,y,r:28,flash:0}));lf=0;rf=0;launched=false;lives=3;api.setScore(0)}
  this.start=reset;
  this.key=(c,d)=>{if(c==='KeyZ'||c==='KeyA')lf=d?1:0;if(c==='KeyX'||c==='KeyD'||c==='Slash')rf=d?1:0;if(c==='Space'&&d&&!launched){launched=true;b.vy=-900}};
  this.pointer=()=>{};
  const FL={l:{x:330,y:H-70,ang:0},r:{x:470,y:H-70,ang:0}};
  this.update=dt=>{
    const tl=lf?-.8:.5,tr=rf?.8:-.5;FL.l.ang+=(tl-FL.l.ang)*Math.min(1,dt*20);FL.r.ang+=(tr-FL.r.ang)*Math.min(1,dt*20);
    if(!launched){b.x=W-40;b.y=H-80;return}
    b.vy+=900*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;
    if(b.x<12){b.x=12;b.vx=Math.abs(b.vx)}if(b.x>W-12){b.x=W-12;b.vx=-Math.abs(b.vx)}if(b.y<12){b.y=12;b.vy=Math.abs(b.vy)}
    for(const bp of bumpers){const d=Math.hypot(b.x-bp.x,b.y-bp.y);if(d<bp.r+10){const nx=(b.x-bp.x)/d,ny=(b.y-bp.y)/d;const vn=b.vx*nx+b.vy*ny;b.vx-=2*vn*nx;b.vy-=2*vn*ny;b.vx+=nx*120;b.vy+=ny*120;b.x=bp.x+nx*(bp.r+10);b.y=bp.y+ny*(bp.r+10);bp.flash=.25;api.add(50);api.beep(700,.05,'square',.04)}}
    for(const f of[FL.l,FL.r]){const side=f===FL.l?1:-1;const ext=f===FL.l?lf:rf;
      if(Math.abs(b.x-f.x)<60&&Math.abs(b.y-f.y)<14&&b.vy>0&&ext){b.vy=-820;b.vx=(b.x-f.x)*4;api.beep(500,.05,'sine',.05)}}
    if(b.y>H-6){lives--;launched=false;api.beep(160,.3,'sawtooth',.05,70);if(lives<=0){api.over('GAME OVER','Balls used up','Score '+api.getScore());return}b.vx=0;b.vy=0}
    for(const bp of bumpers)bp.flash=Math.max(0,bp.flash-dt);
  };
  this.render=g=>{
    g.strokeStyle='#ff4d6d';g.lineWidth=6;g.beginPath();g.moveTo(0,H);g.lineTo(0,0);g.lineTo(W,0);g.lineTo(W,H);g.stroke();
    for(const bp of bumpers){g.fillStyle=bp.flash>0?'#fff':'#b06dff';g.beginPath();g.arc(bp.x,bp.y,bp.r,0,TAU);g.fill()}
    g.fillStyle='#ffe14d';g.save();g.translate(FL.l.x,FL.l.y);g.rotate(FL.l.ang);rnd(-60,-7,120,14,6);g.fill();g.restore();
    g.save();g.translate(FL.r.x,FL.r.y);g.rotate(FL.r.ang);rnd(-60,-7,120,14,6);g.fill();g.restore();
    g.fillStyle='#fff';g.beginPath();g.arc(b.x,b.y,9,0,TAU);g.fill();
    g.fillStyle='#fff';g.font='700 16px system-ui';g.textAlign='left';g.fillText('Balls '+lives,16,28);g.textAlign='left';
  };
 }});

/* ---- BLACKJACK vs DEALER ---- */
reg({id:'blackjack',name:'Blackjack',genre:'Card Game',emoji:'🂡',tag:'brain',bg:'#0d3d24',
 desc:'Get closer to 21 than the dealer without going over. Win 100 points per hand you beat the dealer.',
 hint:'H = hit (take a card), S = stand. Beat the dealer or bust them.',
 make(api){
  const SUITS=['♠','♥','♦','♣'],RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
  let deck,pl,dl,state,msg,round;
  function draw(){if(deck.length<15)newDeck();return deck.pop()}
  function newDeck(){deck=[];for(const s of SUITS)for(const r of RANKS)deck.push({r,s});for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}}
  function val(h){let t=0,a=0;for(const c of h){if(c.r==='A'){a++;t+=11}else if('JQK'.includes(c.r))t+=10;else t+=+c.r}while(t>21&&a){t-=10;a--}return t}
  function deal(){pl=[draw(),draw()];dl=[draw(),draw()];state='play';msg='Hit or stand?'}
  function reset(){newDeck();round=0;api.setScore(0);deal()}
  this.start=reset;
  function settle(){while(val(dl)<17)dl.push(draw());const p=val(pl),d=val(dl);
    if(p>21)msg='Bust! Dealer wins.';else if(d>21||p>d){msg='You win!';api.add(100)}else if(p===d)msg='Push.';else msg='Dealer wins.';
    state='done';round++}
  this.key=(c,d)=>{if(!d)return;
    if(state==='play'){if(c==='KeyH'){pl.push(draw());if(val(pl)>21)settle()}if(c==='KeyS')settle()}
    else if(state==='done'&&(c==='Space'||c==='Enter')){deal()}};
  this.pointer=(x,y,type)=>{if(type!=='down')return;if(state==='done'){deal();return}
    if(state==='play'){if(x<W/2){pl.push(draw());if(val(pl)>21)settle()}else settle()}};
  this.update=()=>{};
  function card(g,c,x,y,hide){g.fillStyle=hide?'#2a4fbf':'#fff';rnd(x,y,70,100,8);g.fill();if(!hide){g.fillStyle=(c.s==='♥'||c.s==='♦')?'#c0314a':'#111';g.font='700 20px system-ui';g.textAlign='left';g.fillText(c.r+c.s,x+8,y+24)}}
  this.render=g=>{
    g.fillStyle='#fff';g.font='700 20px system-ui';g.textAlign='center';
    g.fillText('Dealer '+(state==='done'?val(dl):'?'),W/2,70);
    dl.forEach((c,i)=>card(g,c,W/2-120+i*80,90,state==='play'&&i===1));
    g.fillText('You '+val(pl),W/2,300);
    pl.forEach((c,i)=>card(g,c,W/2-120+i*80,320,false));
    g.font='800 26px system-ui';g.fillText(msg,W/2,470);
    g.font='600 16px system-ui';g.fillStyle='#cfe';g.fillText(state==='play'?'H hit   S stand   (or tap left=hit, right=stand)':'Press Space or click for next hand',W/2,520);g.textAlign='left';
  };
 }});




/* ---- FRUIT SLICE ---- */
reg({id:'fruit',name:'Fruit Slice',genre:'Arcade',emoji:'🍉',tag:'arcade',bg:'#0a1a10',
 desc:'Fruit flies up out of the sea. Slice through it with your mouse. Don’t slice the bombs!',
 hint:'Drag the mouse across fruit to slice it. Three missed fruit or one bomb ends the run.',
 make(api){
  let items,trail,spawnT,missed,score_;
  const FRUIT=['🍎','🍊','🍉','🍌','🍇','🍓'];
  function reset(){items=[];trail=[];spawnT=0;missed=0;score_=0;api.setScore(0)}
  this.start=reset;
  this.key=()=>{};
  this.pointer=(x,y,type)=>{
    if(type==='up'){trail=[];return}
    trail.push({x,y,t:performance.now()});if(trail.length>12)trail.shift();
    for(const it of items){if(!it.sliced&&Math.hypot(x-it.x,y-it.y)<34){it.sliced=true;
      if(it.bomb){api.over('BOOM!','Sliced a bomb','Score '+api.getScore());return}
      score_++;api.add(10);api.beep(700+Math.random()*300,.05,'sine',.04)}}
  };
  this.update=dt=>{
    spawnT-=dt;if(spawnT<=0){spawnT=Math.max(.35,1.1-score_*.02);items.push({x:rr(60,W-60),y:H+30,vy:-rr(520,700),vx:rr(-120,120),bomb:Math.random()<.12,sliced:false,rot:0})}
    for(const it of items){it.vy+=520*dt;it.y+=it.vy*dt;it.x+=it.vx*dt;it.rot+=dt*4}
    for(const it of items)if(!it.sliced&&!it.bomb&&it.y>H+10&&it.vy>0){it.gone=true;missed++}
    items=items.filter(it=>!(it.gone)&&it.y<H+120&&!it.sliced||(it.sliced&&it.y<H+120));
    if(missed>=3){api.over('MISSED TOO MANY','Sliced '+score_,'Score '+api.getScore())}
  };
  this.render=g=>{
    g.font='46px system-ui';g.textAlign='center';g.textBaseline='middle';
    for(const it of items){g.save();g.translate(it.x,it.y);g.rotate(it.rot);
      if(it.sliced){g.globalAlpha=.4}
      g.fillText(it.bomb?'💣':FRUIT[Math.abs(Math.floor(it.x))%FRUIT.length],0,0);g.restore();g.globalAlpha=1}
    g.strokeStyle='#ffffffaa';g.lineWidth=5;g.beginPath();trail.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.stroke();
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='left';g.textBaseline='alphabetic';g.fillText('Sliced '+score_+'   Missed '+missed+'/3',16,28);
  };
 }});


/* ---- DUCK GALLERY ---- */
reg({id:'duck',name:'Duck Gallery',genre:'Shooter',emoji:'🦆',tag:'shooter',bg:'#0e1a2e',
 desc:'Ducks waddle across the shooting gallery. Click as many as you can in 40 seconds. Golden ducks are worth triple.',
 hint:'Click the ducks to hit them. Golden ducks are worth triple. You have 40 seconds.',
 make(api){
  let ducks,left,hits,spawnT,fx;
  function reset(){ducks=[];left=40;hits=0;spawnT=0;fx=[];api.setScore(0)}
  this.start=reset;
  this.pointer=(x,y,type)=>{if(type!=='down')return;
    for(let i=ducks.length-1;i>=0;i--){const d=ducks[i];if(Math.abs(x-d.x)<d.w/2&&Math.abs(y-d.y)<26){ducks.splice(i,1);hits++;api.add(d.gold?90:30);api.beep(d.gold?1200:700,.1,'sine',.05);fx.push({x:d.x,y:d.y,t:.4});return}}
    api.beep(200,.05,'square',.03)};
  this.update=dt=>{
    left-=dt;if(left<=0){api.over('TIME!','Ducks hit '+hits,'Score '+api.getScore());return}
    spawnT-=dt;if(spawnT<=0&&ducks.length<6){spawnT=.7+Math.random()*.7;const dir=Math.random()<.5?1:-1;ducks.push({x:dir>0?-40:W+40,y:rr(140,H-140),vx:dir*rr(70,150),w:70,gold:Math.random()<.12})}
    for(const d of ducks)d.x+=d.vx*dt;
    ducks=ducks.filter(d=>d.x>-80&&d.x<W+80);
    for(const f of fx)f.t-=dt;fx=fx.filter(f=>f.t>0);
  };
  this.render=g=>{
    g.fillStyle='#2a4a6a';g.fillRect(0,H-70,W,70);
    for(const d of ducks){g.fillStyle=d.gold?'#ffd23a':'#8a6a3a';g.beginPath();g.ellipse(d.x,d.y,34,22,0,0,TAU);g.fill();
      g.fillStyle=d.gold?'#fff3b0':'#e8e8e8';g.beginPath();g.arc(d.x+(d.vx>0?26:-26),d.y-14,14,0,TAU);g.fill();
      g.fillStyle='#ffb24d';g.fillRect(d.x+(d.vx>0?36:-44),d.y-18,8,6)}
    for(const f of fx){g.strokeStyle='rgba(255,255,255,'+f.t*2.5+')';g.lineWidth=3;g.beginPath();g.arc(f.x,f.y,50*(1-f.t/.4)+10,0,TAU);g.stroke()}
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='left';g.fillText('Time '+Math.ceil(left)+'s   Hits '+hits,16,30);g.textAlign='left';
  };
 }});



/* ---- TOWER OF HANOI ---- */
reg({id:'hanoi',name:'Tower of Hanoi',genre:'Puzzle',emoji:'🗼',tag:'puzzle',bg:'#11131c',
 desc:'Move the whole stack from the left peg to the right peg. Only one disc at a time, and never a bigger disc on a smaller one.',
 hint:'Click a peg to pick up its top disc, then click another peg to drop it. Fewest moves = best score.',
 make(api){
  const N=5;let pegs,sel,moves;
  function reset(){pegs=[[],[],[]];for(let i=N;i>=1;i--)pegs[0].push(i);sel=-1;moves=0;api.setScore(1000)}
  this.start=reset;
  this.pointer=(x,y,type)=>{if(type!=='down')return;const p=Math.floor(x/(W/3));if(p<0||p>2)return;
    if(sel<0){if(pegs[p].length){sel=p}}
    else{if(sel===p){sel=-1;return}
      const d=pegs[sel][pegs[sel].length-1],top=pegs[p][pegs[p].length-1];
      if(top===undefined||d<top){pegs[p].push(pegs[sel].pop());moves++;sel=-1;api.beep(500,.04,'sine',.03);api.setScore(Math.max(0,1000-moves*10));
        if(pegs[2].length===N){api.over('SOLVED!','In '+moves+' moves','Score '+api.getScore())}}
      else{sel=-1;api.beep(160,.1,'square',.03)}}};
  this.update=()=>{};
  this.render=g=>{
    for(let p=0;p<3;p++){const cx=W/3*p+W/6;g.fillStyle='#4a4a5a';g.fillRect(cx-5,200,10,300);g.fillStyle='#5a5a6a';g.fillRect(cx-W/6+20,500,W/3-40,12);
      pegs[p].forEach((d,i)=>{const w=40+d*34;const y=490-i*36;g.fillStyle=`hsl(${d*60},70%,60%)`;rnd(cx-w/2,y-30,w,30,10);g.fill()});
      if(sel===p){g.strokeStyle='#ffe14d';g.lineWidth=3;g.strokeRect(cx-W/6+20,150,W/3-40,350)}}
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='center';g.fillText('Moves: '+moves,W/2,80);g.textAlign='left';
  };
 }});




/* ---- MINI GOLF ---- */
reg({id:'golf',name:'Mini Golf',genre:'Sports',emoji:'⛳',tag:'arcade',bg:'#0d3d24',
 desc:'Putt the ball into the cup in as few strokes as you can. Eight holes, walls and sand traps.',
 hint:'Click and drag back from the ball, then release to putt. Farther drag = harder hit.',
 make(api){
  const HOLES=[
    {tee:[120,300],cup:[760,300],walls:[[400,150,20,300]]},
    {tee:[100,120],cup:[800,440],walls:[[300,0,20,360],[600,200,20,360]]},
    {tee:[120,420],cup:[780,120],walls:[[250,200,300,20]]},
    {tee:[120,280],cup:[780,280],walls:[[300,120,20,320],[520,160,20,320]]},
    {tee:[120,140],cup:[780,460],walls:[[200,300,400,20]]},
    {tee:[120,460],cup:[800,100],walls:[[360,80,20,300],[560,180,20,300]]},
    {tee:[120,300],cup:[790,300],walls:[[260,100,20,190],[260,310,20,190],[480,190,20,190],[480,20,20,120]]},
    {tee:[100,200],cup:[810,400],walls:[[220,0,20,330],[440,230,20,330],[660,0,20,330]]}];
  let hole,ball,stroke,total,aim,vel,moving,holeDone,drag;
  function setHole(i){hole=i;const H2=HOLES[i];ball={x:H2.tee[0],y:H2.tee[1]};stroke=0;vel={x:0,y:0};moving=false;holeDone=false}
  function reset(){total=0;setHole(0);api.setScore(1000)}
  this.start=reset;
  const cupR=16;
  function hitWall(x,y,r){for(const[wx,wy,ww,wh]of HOLES[hole].walls){if(x+r>wx&&x-r<wx+ww&&y+r>wy&&y-r<wy+wh)return[wx,wy,ww,wh]}return null}
  this.pointer=(x,y,type)=>{
    if(moving||holeDone)return;
    if(type==='down'){drag={x,y}}
    if(type==='move'&&drag){aim={x,y}}
    if(type==='up'&&drag){const dx=drag.x-x,dy=drag.y-y;const p=Math.min(Math.hypot(dx,dy),220);
      if(p>8){const a=Math.atan2(dy,dx);vel={x:Math.cos(a)*p*5,y:Math.sin(a)*p*5};moving=true;stroke++;api.beep(260,.1,'square',.04)}
      drag=null;aim=null}
  };
  this.update=dt=>{
    if(!moving)return;
    ball.x+=vel.x*dt;ball.y+=vel.y*dt;vel.x*=.985;vel.y*=.985;
    if(ball.x<10||ball.x>W-10){vel.x*=-.8;ball.x=clamp(ball.x,10,W-10)}
    if(ball.y<10||ball.y>H-10){vel.y*=-.8;ball.y=clamp(ball.y,10,H-10)}
    const w=hitWall(ball.x,ball.y,8);
    if(w){const cx=w[0]+w[2]/2,cy=w[1]+w[3]/2;if(Math.abs(ball.x-cx)/(w[2]/2)>Math.abs(ball.y-cy)/(w[3]/2))vel.x*=-.8;else vel.y*=-.8;ball.x+=Math.sign(vel.x)*3;ball.y+=Math.sign(vel.y)*3}
    if(Math.hypot(vel.x,vel.y)<8){moving=false;vel={x:0,y:0};
      if(Math.hypot(ball.x-HOLES[hole].cup[0],ball.y-HOLES[hole].cup[1])<cupR){holeDone=true;total+=stroke;api.add(Math.max(20,120-stroke*15));api.beep(1000,.3,'sine',.05);
        setTimeout(()=>{if(hole<HOLES.length-1)setHole(hole+1);else api.over('COURSE DONE!','Total strokes '+total,'Score '+api.getScore())},900)}}
    if(Math.hypot(ball.x-HOLES[hole].cup[0],ball.y-HOLES[hole].cup[1])<cupR&&Math.hypot(vel.x,vel.y)>40){ball.x+=0;}
  };
  this.render=g=>{
    g.fillStyle='#1f7a4a';g.fillRect(0,0,W,H);
    g.fillStyle='#7a5a2a';for(const[x,y,w,h]of HOLES[hole].walls)g.fillRect(x,y,w,h);
    const c=HOLES[hole].cup;g.fillStyle='#000';g.beginPath();g.arc(c[0],c[1],cupR,0,TAU);g.fill();
    g.fillStyle='#ff4d6d';g.fillRect(c[0],c[1]-60,2,44);g.fillRect(c[0]+2,c[1]-60,16,10);
    g.fillStyle='#fff';g.beginPath();g.arc(ball.x,ball.y,8,0,TAU);g.fill();
    if(drag&&aim){g.strokeStyle='#ffe14d';g.lineWidth=3;g.beginPath();g.moveTo(ball.x,ball.y);g.lineTo(ball.x+(drag.x-aim.x),ball.y+(drag.y-aim.y));g.stroke()}
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='left';g.fillText('Hole '+(hole+1)+'/8   Strokes '+stroke,16,30);g.textAlign='left';
  };
 }});


/* ---- HANGMAN ---- */
reg({id:'hangman',name:'Hangman',genre:'Word Game',emoji:'🔤',tag:'brain',bg:'#101418',
 desc:'Guess the hidden word one letter at a time before you run out of guesses.',
 hint:'Type letters on your keyboard. Six wrong guesses and the round is lost.',
 make(api){
  const WORDS=['planet','rocket','castle','dragon','jungle','garden','window','coffee','orbit','laser','thunder','magnet','puzzle','galaxy','pirate','shadow','monster','kitten','bubble','rainbow'];
  let word,guessed,wrong,won,lost,rounds;
  function newWord(){word=WORDS[Math.floor(Math.random()*WORDS.length)];guessed=new Set();wrong=0}
  function reset(){rounds=0;newWord();api.setScore(0)}
  this.start=reset;
  this.key=(c,d)=>{if(!d)return;const m=/^Key([A-Z])$/.exec(c);if(!m)return;const l=m[1].toLowerCase();
    if(guessed.has(l))return;guessed.add(l);
    if(word.includes(l)){api.add(10);api.beep(800,.05,'sine',.04)}
    else{wrong++;api.beep(160,.1,'square',.04);
      if(wrong>=6){api.over('HANGED!','The word was: '+word,'Score '+api.getScore());return}}
    if([...word].every(ch=>guessed.has(ch))){rounds++;api.add(100);newWord()}};
  this.pointer=()=>{};this.update=()=>{};
  this.render=g=>{
    const bx=W/2-200,by=420;g.strokeStyle='#e8e8e8';g.lineWidth=5;
    g.beginPath();g.moveTo(bx-60,by);g.lineTo(bx+60,by);g.moveTo(bx,by);g.lineTo(bx,by-240);g.lineTo(bx+120,by-240);g.lineTo(bx+120,by-200);g.stroke();
    if(wrong>0){g.beginPath();g.arc(bx+120,by-180,20,0,TAU);g.stroke()}
    if(wrong>1){g.beginPath();g.moveTo(bx+120,by-160);g.lineTo(bx+120,by-100);g.stroke()}
    if(wrong>2){g.beginPath();g.moveTo(bx+120,by-140);g.lineTo(bx+90,by-110);g.stroke()}
    if(wrong>3){g.beginPath();g.moveTo(bx+120,by-140);g.lineTo(bx+150,by-110);g.stroke()}
    if(wrong>4){g.beginPath();g.moveTo(bx+120,by-100);g.lineTo(bx+95,by-60);g.stroke()}
    if(wrong>5){g.beginPath();g.moveTo(bx+120,by-100);g.lineTo(bx+145,by-60);g.stroke()}
    g.fillStyle='#fff';g.font='800 48px ui-monospace,monospace';g.textAlign='center';
    g.fillText([...word].map(ch=>guessed.has(ch)?ch:'_').join(' '),W/2+120,200);
    g.font='600 18px system-ui';g.fillStyle='#8da0c0';g.fillText('Wrong: '+wrong+'/6    Words solved: '+rounds,W/2+120,260);
    g.fillText('Guessed: '+[...guessed].join(' '),W/2+120,300);g.textAlign='left';
  };
 }});


/* ---- MARBLE DROP ---- */
reg({id:'marble',name:'Marble Drop',genre:'Arcade',emoji:'🟣',tag:'arcade',bg:'#0f1020',
 desc:'Drop marbles through a field of pegs. They bounce around and land in the buckets at the bottom. Hit the big buckets for the most points.',
 hint:'Click along the top to drop a marble from that spot. You get 12 marbles.',
 make(api){
  const COLS=7,PEG_R=8;let pegs,marbles,buckets,left,score_;
  function buildPegs(){pegs=[];for(let r=0;r<8;r++){const off=r%2?30:0;for(let c=0;c<11;c++)pegs.push({x:60+c*78+off,y:150+r*44})}}
  function reset(){buildPegs();marbles=[];left=12;score_=0;buckets=[10,20,50,100,50,20,10];api.setScore(0)}
  this.start=reset;
  this.pointer=(x,y,type)=>{if(type!=='down'||left<=0)return;if(y>140)return;left--;marbles.push({x:clamp(x,40,W-40),y:90,vx:rr(-20,20),vy:0,done:false})};
  this.key=()=>{};
  this.update=dt=>{
    for(const m of marbles){if(m.done)continue;m.vy+=520*dt;m.x+=m.vx*dt;m.y+=m.vy*dt;
      for(const p of pegs){const dx=m.x-p.x,dy=m.y-p.y,d=Math.hypot(dx,dy);if(d<PEG_R+7&&d>0){const nx=dx/d,ny=dy/d;m.x=p.x+nx*(PEG_R+7);m.y=p.y+ny*(PEG_R+7);const vn=m.vx*nx+m.vy*ny;if(vn<0){m.vx-=1.6*vn*nx;m.vy-=1.6*vn*ny}m.vx+=rr(-6,6)}}
      if(m.x<8){m.x=8;m.vx=Math.abs(m.vx)}if(m.x>W-8){m.x=W-8;m.vx=-Math.abs(m.vx)}
      if(m.y>H-70){m.done=true;const bw=W/COLS,bi=clamp(Math.floor(m.x/bw),0,COLS-1);const pts=buckets[bi];score_+=pts;api.add(pts);api.beep(400+pts*4,.1,'sine',.04)}}
    marbles=marbles.filter(m=>!m.done||m.y<H+20);
    if(left===0&&marbles.every(m=>m.done)){api.over('ALL MARBLES','Final score '+score_,'Score '+api.getScore())}
  };
  this.render=g=>{
    g.fillStyle='#ffffff';for(const p of pegs){g.beginPath();g.arc(p.x,p.y,PEG_R,0,TAU);g.fill()}
    const bw=W/COLS;for(let i=0;i<COLS;i++){g.fillStyle=buckets[i]>=50?'#ffe14d':'#4da6ff';g.fillRect(i*bw+2,H-60,bw-4,60);g.fillStyle='#071018';g.font='800 18px system-ui';g.textAlign='center';g.fillText(buckets[i],i*bw+bw/2,H-26)}
    g.fillStyle='#ff4d6d';for(const m of marbles){if(!m.done){g.beginPath();g.arc(m.x,m.y,9,0,TAU);g.fill()}}
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='left';g.fillText('Marbles left '+left+'   Score '+score_,16,30);g.textAlign='left';
  };
 }});



/* ---- COOKIE CATCHER ---- */
reg({id:'cookie',name:'Cookie Catcher',genre:'Arcade',emoji:'🍪',tag:'arcade',bg:'#1a1208',
 desc:'Cookies fall from the sky. Catch the warm ones for points, but never catch a burnt one.',
 hint:'Move the basket with the mouse or ← → / A D. Catch 30 cookies to win.',
 make(api){
  let bx,items,caught,spawnT,lives;
  function reset(){bx=W/2;items=[];caught=0;spawnT=0;lives=3;api.setScore(0)}
  this.start=reset;
  this.pointer=(x)=>{bx=clamp(x,50,W-50)};
  this.key=()=>{};
  this.update=dt=>{
    if(api.keys.ArrowLeft||api.keys.KeyA)bx-=460*dt;if(api.keys.ArrowRight||api.keys.KeyD)bx+=460*dt;bx=clamp(bx,50,W-50);
    spawnT-=dt;if(spawnT<=0){spawnT=Math.max(.3,.9-caught*.01);items.push({x:rr(30,W-30),y:-20,vy:rr(160,240),burnt:Math.random()<.2})}
    for(let i=items.length-1;i>=0;i--){const it=items[i];it.y+=it.vy*dt;
      if(it.y>H-70&&Math.abs(it.x-bx)<50){items.splice(i,1);if(it.burnt){lives--;api.beep(140,.3,'sawtooth',.05,70);if(lives<=0){api.over('BURNT!','Caught '+caught,'Score '+api.getScore());return}}else{caught++;api.add(10);api.beep(700+caught*10,.05,'sine',.04);if(caught>=30){api.over('COOKIE MASTER!','30 cookies caught','Score '+api.getScore());return}}}
      else if(it.y>H+20)items.splice(i,1)}
  };
  this.render=g=>{
    g.fillStyle='#8a6a3a';g.beginPath();g.moveTo(bx-50,H-60);g.lineTo(bx+50,H-60);g.lineTo(bx+36,H-30);g.lineTo(bx-36,H-30);g.closePath();g.fill();
    g.font='34px system-ui';g.textAlign='center';g.textBaseline='middle';
    for(const it of items)g.fillText(it.burnt?'💀':'🍪',it.x,it.y);
    g.textBaseline='alphabetic';g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='left';g.fillText('Cookies '+caught+'/30   Lives '+lives,16,30);g.textAlign='left';
  };
 }});



/* ---- SKI JUMP (timing) ---- */
reg({id:'skijump',name:'Ski Jump',genre:'Timing',emoji:'⛷️',tag:'arcade',bg:'#0a1c30',
 desc:'Race down the slope and press jump at the lip of the ramp. Hold the right moment for the longest flight.',
 hint:'Press Space or click to jump. Jump near the edge of the ramp for a long, safe landing.',
 make(api){
  let phase,x,v,t,ramp,best,jumps,dist,landed;
  function reset(){phase='run';x=0;v=0;t=0;jumps=0;best=0;dist=0;landed=null;ramp=rr(380,430);api.setScore(0)}
  this.start=reset;
  function jump(){if(phase!=='run')return;phase='air';const off=x-ramp;const quality=Math.max(0,1-Math.abs(off)/30);
    dist=Math.round(100+quality*250+v*.8);api.beep(600,.1,'sine',.05);jumps++;t=0;landed=null}
  this.key=(c,d)=>{if(d&&c==='Space')jump()};
  this.pointer=(xx,yy,type)=>{if(type==='down')jump()};
  this.update=dt=>{
    if(phase==='run'){v=Math.min(520,v+220*dt);x+=v*dt;
      if(x>ramp+60){phase='fall';dist=0;landed=null;t=0}}
    else if(phase==='air'){t+=dt;if(t>1.4){phase='land';landed=dist;if(dist>best)best=dist;api.add(dist);
      setTimeout(()=>{if(jumps>=5){api.over('ALL JUMPS DONE','Best jump '+best+' m','Score '+api.getScore())}else{phase='run';x=0;v=0;ramp=rr(380,430)}},1400)}}
    else if(phase==='fall'){t+=dt;if(t>1.2){jumps++;phase='run';x=0;v=0;ramp=rr(380,430);if(jumps>=5)api.over('ALL JUMPS DONE','Best jump '+best+' m','Score '+api.getScore())}}
  };
  this.render=g=>{
    g.fillStyle='#e8f4ff';g.beginPath();g.moveTo(0,H-160);g.lineTo(W,H-160);g.lineTo(W,H);g.lineTo(0,H);g.fill();
    g.strokeStyle='#5a7a9a';g.lineWidth=4;g.beginPath();g.moveTo(0,H-160);g.lineTo(ramp+60,H-160);g.stroke();
    g.fillStyle='#8a6a3a';g.beginPath();g.moveTo(ramp-60,H-160);g.lineTo(ramp,H-200);g.lineTo(ramp+60,H-160);g.fill();
    const sx=phase==='run'?x:ramp+60,sy=phase==='air'?H-260-(t*(1.4-t)*200):H-180;
    g.fillStyle='#ff4d6d';g.beginPath();g.arc(sx,sy-20,10,0,TAU);g.fill();g.fillRect(sx-8,sy-10,16,20);
    g.fillStyle='#fff';g.font='700 18px system-ui';g.textAlign='left';g.fillText('Jump '+Math.min(5,jumps+1)+'/5   Best '+best+' m',16,30);
    if(landed!==null){g.fillStyle='#ffe14d';g.font='800 36px system-ui';g.textAlign='center';g.fillText(landed+' m!',W/2,160);g.textAlign='left'}
  };
 }});


/* ---- CHESS vs STOCKFISH (runs in the browser, loaded in its own page) ---- */
reg({id:'chess',name:'Chess vs Stockfish',genre:'Chess',emoji:'♟️',tag:'strategy',bg:'#0b0f18',iframe:'chess.html',badge:'NEW',
 desc:'Play chess against Stockfish, one of the strongest chess engines in the world, or a friend on another device with a room code.',
 thumb(g){g.fillStyle='#0b0f18';g.fillRect(0,0,900,560);for(let r=0;r<8;r++)for(let c=0;c<8;c++){g.fillStyle=(r+c)%2?'#b58863':'#e8d9b5';g.fillRect(170+c*70,40+r*60,70,60)}g.font='46px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText('♞',240,430);g.fillStyle='#111';g.fillText('♚',660,130)}});

/* ======================================================= HUB ======================================================= */
const grid=$('grid'),filterBox=$('filters');
let activeFilter='all',query='';
const genres0=['all',...new Set(GAMES.map(g=>g.tag))];
const label={all:'All',arcade:'Arcade',shooter:'Shooter',puzzle:'Puzzle',rpg:'RPG',clicker:'Clicker',strategy:'Strategy',racing:'Racing','2player':'2 Player',create:'Create',brain:'Trivia',app:'Apps'};
// The category pills. The Manage pill appears only for the admin account.
// The category pills. Admins also get a Manage pill.
function buildFilters(){
  const genres=isAdminUser()?[...genres0,'manage']:genres0;
  if(!genres.includes(activeFilter))activeFilter='all';
  filterBox.innerHTML=genres.map(t=>`<button data-f="${t}"${t===activeFilter?' class="on"':''}>${label[t]||(t==='manage'?'Manage':t[0].toUpperCase()+t.slice(1))}</button>`).join('');
}
// Shows the Manage view for the Manage pill, and the game grid for every other pill.
function applyView(){
  const manage=activeFilter==='manage'&&isAdminUser();
  $('manageView').hidden=!manage;
  // Everything in the arcade's main column (games, headings, the public feedback form) steps aside for Manage.
  for(const el of document.querySelector('main').children)if(el.id!=='manageView')el.hidden=manage;
  refreshHero();
  if(manage)loadManage();
  else renderCards();
}
function refreshHero(){$('heroWrap').hidden=activeFilter==='manage'||!isShown(heroG)}
filterBox.onclick=e=>{const b=e.target.closest('button');if(!b)return;activeFilter=b.dataset.f;[...filterBox.children].forEach(c=>c.classList.toggle('on',c===b));applyView()};
$('search').oninput=e=>{query=e.target.value.toLowerCase();renderCards()};
// hero = Dead Wave
const heroG=GAMES.find(g=>g.id==='deadwave');
$('heroTitle').textContent='DEAD WAVE — 3D Zombie FPS';
$('heroDesc').textContent=heroG.desc;
$('hero').onclick=()=>openGame(heroG);
function thumbCanvas(game){const c=document.createElement('canvas');c.width=900;c.height=560;const tg=c.getContext('2d');if(game.thumb)game.thumb(tg,0);else{tg.fillStyle=game.bg||'#121a2e';tg.fillRect(0,0,900,560);tg.font='160px system-ui';tg.textAlign='center';tg.textBaseline='middle';tg.fillText(game.emoji,450,280)}return c}
function renderCards(){const q=query.trim();
 const list=GAMES.filter(g=>isShown(g)&&(activeFilter==='all'||g.tag===activeFilter)&&(!q||g.name.toLowerCase().includes(q)||g.genre.toLowerCase().includes(q)));
 grid.innerHTML='';
 for(const game of list){const best=getBest(game.id);const card=document.createElement('div');card.className='card';
  card.innerHTML=`<div class="thumb"></div>${game.badge?`<span class="badge">${game.badge}</span>`:''}${best?`<span class="best">★ ${best.toLocaleString()}</span>`:''}<div class="meta"><h3>${game.name}</h3><div class="gen">${game.genre}${PREMIUM_IDS.includes(game.id)?' · ★ PREMIUM':''}</div></div><button class="lbBtn" title="Leaderboard">📄</button>`;
  card.querySelector('.thumb').appendChild(thumbCanvas(game));
  card.querySelector('.lbBtn').onclick=e=>{e.stopPropagation();openLeaderboard(game)};
  card.onclick=()=>openGame(game);grid.appendChild(card)}
 $('count').textContent=GAMES.length+' games • '+list.length+' shown}'.replace('}','')}
renderCards();

/* ===== NICKNAMES & LEADERBOARDS ===== */
const NICK_RE=/^[A-Za-z0-9 _.\-!]{1,16}$/;
function esc(t){return String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function updateNickBtn(){$('nickBtn').textContent='👤 '+(signedInAs()||'Log in');if(typeof updateAdminBtn==='function')updateAdminBtn()}
const lbOv=$('lbOv'),lbBody=$('lbBody'),lbTitle=$('lbTitle');
$('lbClose').onclick=()=>lbOv.style.display='none';
async function openLeaderboard(game){
  lbTitle.textContent='📄 '+game.name+' leaderboard';lbOv.style.display='flex';lbBody.innerHTML='<p class="muted">Loading…</p>';
  try{const r=await fetch(SCORE_API+'/scores/'+encodeURIComponent(game.id)+'?n=10');if(!r.ok)throw new Error(r.status);
    const rows=await r.json();
    const me=getNick();
    const isAdmin=isAdminUser();
    const table=rows.length
      ?'<table class="lbt"><tr><th>#</th><th>Player</th><th>Score</th>'+(isAdmin?'<th></th>':'')+'</tr>'+rows.map((x,i)=>'<tr class="'+(x.name===me?'me':'')+'"><td>'+(i+1)+'</td><td>'+esc(x.name)+'</td><td>'+x.score+'</td>'+(isAdmin?'<td><button class="lbDel" data-name="'+esc(x.name)+'" style="padding:4px 8px">Remove</button></td>':'')+'</tr>').join('')+'</table>'
      :'<p class="muted">No scores yet. Be the first!</p>';
    lbBody.innerHTML=table+(isAdmin?
      '<div style="margin-top:12px"><button id="lbClear" style="background:#ff4d6d;color:#fff"'+(rows.length?'':' hidden')+'>Clear whole board</button></div>'+
      '<div style="margin-top:14px;padding-top:12px;border-top:1px solid #ffffff20"><div style="font:700 13px system-ui;color:#8da0c0;margin-bottom:6px">ADMIN: ADD A SCORE</div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><input id="lbAddName" maxlength="16" placeholder="Player name" autocomplete="off" style="flex:1;min-width:120px;padding:9px;border-radius:8px;border:1px solid #ffffff40;background:#05070a;color:#fff">'+
      '<input id="lbAddScore" type="number" min="0" max="1000000000" placeholder="Score" style="width:110px;padding:9px;border-radius:8px;border:1px solid #ffffff40;background:#05070a;color:#fff">'+
      '<button id="lbAdd">Add score</button></div><p id="lbAddMsg" class="err"></p></div>':'');
    if(isAdmin){
      lbBody.querySelectorAll('.lbDel').forEach(b=>b.onclick=()=>adminDelete(game,b.dataset.name));
      if($('lbClear'))$('lbClear').onclick=()=>adminDelete(game,null);
      $('lbAdd').onclick=()=>adminAddScore(game);
      $('lbAddScore').addEventListener('keydown',e=>{if(e.key==='Enter')adminAddScore(game)});
    }
  }catch(e){lbBody.innerHTML='<p class="muted">Couldn’t reach the leaderboard server. It may be waking up. Try again in a minute.</p>'}
}
// Admin: save a score for a player. The server keeps the higher of the old and new score, like a normal game score.
async function adminAddScore(game){
  const name=$('lbAddName').value.trim();
  const score=Math.floor(Number($('lbAddScore').value));
  const msg=$('lbAddMsg');
  if(!name){msg.textContent='Enter a player name.';return}
  if(!/^[A-Za-z0-9 _.\-!]{1,16}$/.test(name)){msg.textContent='Names can use letters, numbers, spaces, and _ . - ! (max 16).';return}
  if(!Number.isFinite(score)||score<0){msg.textContent='Enter a score of 0 or more.';return}
  msg.textContent='Saving…';
  try{
    const j=await admCall('addScore',{game:game.id,name,score});
    await openLeaderboard(game);
    const m=$('lbAddMsg');if(m)m.textContent='Saved. '+name+'’s best on this board is now '+j.best+'.';
  }catch(e){msg.textContent=e.message}
}
/* Admin tools: only shown to the admin nickname. The key is asked for each time and never stored in this file. */
async function adminDelete(game,name){
  if(!name&&!confirm('Clear every score on '+game.name+'? This cannot be undone.'))return;
  try{
    if(name)await admCall('removeScore',{game:game.id,name});else await admCall('clearScores',{game:game.id});
    openLeaderboard(game);
  }catch(e){alert(e.message)}
}
updateNickBtn();
// Ask for a nickname only once the arcade is opened (not on the worksheet front page)


/* ===== PREMIUM POPUP: sign in, redeem codes ===== */
const premOv=$('premOv'),premIn=$('premIn'),premMsg=$('premMsg');
function updatePremBtn(){const u=premiumUntil();$('premBtn').textContent=isPremium()?'⭐ Premium until '+new Date(u).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'}):'⭐ Premium'}
function refreshAuthUI(){
  const who=signedInAs();
  $('authBox').style.display=who?'none':'';
  $('signedBox').style.display=who?'':'none';
  $('whoName').textContent=who;
  $('blockSection').style.display=isOwner()?'':'none';
  // Premium popup: the redeem box for signed-in players, a log-in button otherwise
  $('codeBox').style.display=who?'':'none';
  $('premNeed').style.display=who?'none':'';
}
function openAccount(){
  $('accOv').style.display='flex';$('accMsg').textContent='';
  refreshAuthUI();
}
$('nickBtn').onclick=openAccount;
$('accClose').onclick=()=>$('accOv').style.display='none';
$('premToAcc').onclick=()=>{premOv.style.display='none';openAccount()};
function openRedeem(gameName){
  premOv.style.display='flex';
  premMsg.textContent=gameName?gameName+' is a premium game. Sign in, then enter a code to play it.':'';
  premIn.value='';refreshAuthUI();updatePremBtn();
  setTimeout(()=>{if(signedInAs())premIn.focus()},50);
}
async function authDo(path){
  const user=$('authUser').value.trim(),pass=$('authPass').value;
  if(!user||!pass){accMsg.textContent='Enter a username and password.';return}
  accMsg.textContent='Checking…';
  try{
    // A browser that already has premium time moves that time to the account it signs into
    const r=await postPlain(path,{username:user,password:pass,localPremiumUntil:premiumUntil()});
    if(!r.ok){accMsg.textContent=r.j.error||'Could not sign in.';return}
    const a=r.j.account;
    saveSession(r.j.token,a.username,r.j.owner,a.premiumUntil,r.j.owner||r.j.admin);
    $('authPass').value='';
    accMsg.textContent='Signed in as '+a.username+'.';
    refreshAuthUI();updatePremBtn();renderCards();updateAdminBtn();
    updateNickBtn();
  }catch(e){accMsg.textContent='Could not reach the server. Try again in a minute.'}
}
$('logBtn').onclick=()=>authDo('/account/login');
$('signBtn').onclick=()=>authDo('/account/signup');
$('authPass').addEventListener('keydown',e=>{if(e.key==='Enter')authDo('/account/login')});
async function logOut(){
  try{await postPlain('/account/logout',{token:sessionToken()})}catch(e){}
  clearSession();refreshAuthUI();updatePremBtn();renderCards();updateAdminBtn();
  $('accMsg').textContent='Logged out.';
}
$('logoutBtn').onclick=logOut;
async function doRedeem(){
  const code=premIn.value.trim();
  if(!sessionToken()){premMsg.textContent='Sign in first.';return}
  if(code===TEMP_CODE&&Date.now()<TEMP_CODE_ENDS){
    setPremiumLocal(Math.max(Date.now(),premiumUntil())+7*864e5);
    premMsg.textContent='Premium unlocked for 1 week!';updatePremBtn();renderCards();setTimeout(()=>premOv.style.display='none',900);return;
  }
  premMsg.textContent='Checking code…';
  try{
    const r=await postPlain('/premium/redeem',{token:sessionToken(),code});
    if(!r.ok){premMsg.textContent=r.j.error||"That code isn’t right.";return}
    setPremiumLocal(r.j.premiumUntil);
    premMsg.textContent='Premium unlocked for '+durLabel(r.j.days)+'!';updatePremBtn();renderCards();
    setTimeout(()=>premOv.style.display='none',900);
  }catch(e){premMsg.textContent='Could not reach the server. Try again in a minute.'}
}
$('premBtn').onclick=()=>openRedeem('');
$('premGo').onclick=doRedeem;
premIn.addEventListener('keydown',e=>{if(e.key==='Enter')doRedeem()});
$('premClose').onclick=()=>premOv.style.display='none';

/* ===== OWNER: accounts and blocked addresses ===== */
async function loadAccounts(){
  const box=$('admAccList');box.innerHTML='<p class="muted">Loading…</p>';
  try{
    const rows=await admCall('listAccounts');
    const me=isOwner();
    box.innerHTML=rows.length
      ?'<table class="lbt"><tr><th>Username</th><th>Premium until</th><th>Admin</th><th>Last IP</th><th>Actions</th></tr>'+rows.map(x=>{
          const has=x.premiumUntil>Date.now();
          const grant='<select class="accDays" data-u="'+esc(x.username)+'" style="padding:3px"><option value="1">1 day</option><option value="7">1 week</option><option value="30">1 month</option><option value="180">6 months</option><option value="365">1 year</option></select> <button class="accGrant" data-u="'+esc(x.username)+'" style="padding:4px 8px">Grant</button>';
          const rev=has?' <button class="accRev" data-u="'+esc(x.username)+'" style="padding:4px 8px">Revoke premium</button>':'';
          const adm=(me&&!x.owner)?' <button class="accAdm" data-u="'+esc(x.username)+'" data-on="'+(x.isAdmin?'0':'1')+'" style="padding:4px 8px">'+(x.isAdmin?'Remove admin':'Make admin')+'</button>':'';
          return '<tr><td>'+esc(x.username)+(x.owner?' (owner)':'')+'</td><td>'+(has?new Date(x.premiumUntil).toLocaleDateString():'none')+'</td><td>'+(x.isAdmin?'Yes':'-')+'</td><td>'+esc(x.lastIp||'-')+'</td><td style="white-space:nowrap">'+grant+rev+adm+'</td></tr>';
        }).join('')+'</table>'
      :'<p class="muted">No accounts yet.</p>';
    box.querySelectorAll('.accGrant').forEach(b=>b.onclick=()=>grantAcc(b.dataset.u,box.querySelector('.accDays[data-u="'+b.dataset.u+'"]').value));
    box.querySelectorAll('.accRev').forEach(b=>b.onclick=()=>revokeAcc(b.dataset.u));
    box.querySelectorAll('.accAdm').forEach(b=>b.onclick=()=>setAdminAcc(b.dataset.u,b.dataset.on==='1'));
  }catch(e){box.innerHTML='';$('admAccNote').textContent=e.message}
}
async function grantAcc(u,days){
  try{await admCall('grantPremium',{username:u,days:+days});$('admAccNote').textContent='Premium granted to '+u+'.';loadAccounts()}
  catch(e){$('admAccNote').textContent=e.message}
}
async function revokeAcc(u){
  if(!confirm('Revoke premium for '+u+'?'))return;
  try{await admCall('revokePremium',{username:u});$('admAccNote').textContent='Premium revoked for '+u+'.';loadAccounts()}
  catch(e){$('admAccNote').textContent=e.message}
}
async function setAdminAcc(u,on){
  if(!confirm((on?'Make ':'Remove admin from ')+u+(on?' an admin?':'?')))return;
  try{await admCall('setAdmin',{username:u,on});$('admAccNote').textContent=(on?'Made ':'Removed admin from ')+u+'.';loadAccounts()}
  catch(e){$('admAccNote').textContent=e.message}
}
async function loadBlocks(){
  const box=$('blockList');
  try{
    const ips=await admCall('listBlocks');
    box.innerHTML=ips.length?ips.map(ip=>'<div class="row" style="margin:4px 0"><code>'+esc(ip)+'</code><button class="unBlk" data-ip="'+esc(ip)+'" style="padding:4px 8px">Unblock</button></div>').join(''):'<p class="muted">No blocked addresses.</p>';
    box.querySelectorAll('.unBlk').forEach(b=>b.onclick=()=>unblockIp(b.dataset.ip));
  }catch(e){box.innerHTML='';$('admAccNote').textContent=e.message}
}
$('blockBtn').onclick=async()=>{
  const ip=$('blockIp').value.trim();if(!ip)return;
  try{await admCall('blockIp',{ip});$('blockIp').value='';loadBlocks()}catch(e){$('admAccNote').textContent=e.message}
};
async function unblockIp(ip){try{await admCall('unblockIp',{ip});loadBlocks()}catch(e){$('admAccNote').textContent=e.message}}

/* ===== ADMIN: PREMIUM CODES (only shown to the admin nickname) ===== */
let admKey=null;
function updateAdminBtn(){
  if(typeof filterBox!=='undefined'&&filterBox){buildFilters();applyView()}
}
// The admin key is asked for once per page visit. It is never saved in this file or in the browser.
async function admCall(action,data){
  // Signed-in admins (and the owner) use their session. Anyone else types the admin key.
  const useSession=!!(sessionToken()&&isAdminUser());
  if(!useSession){
    if(!admKey){admKey=prompt('Admin key (kept only until you reload this page):');if(!admKey)throw new Error('Cancelled.')}
  }
  const auth=useSession?{token:sessionToken()}:{key:admKey};
  const opts={method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(Object.assign(auth,{action},data||{}))};
  let r;
  try{r=await fetch(SCORE_API+'/admin',opts)}
  catch(e){
    // Free Render servers sleep when idle and can take a minute to wake; retry once before giving up
    await new Promise(z=>setTimeout(z,4000));
    try{r=await fetch(SCORE_API+'/admin',opts)}
    catch(e2){throw new Error('Could not reach the server. Free Render servers sleep when idle. Wait about a minute and try again.')}
  }
  const j=await r.json().catch(()=>({}));
  if(r.status===401){if(!useSession)admKey=null;throw new Error(useSession?'You are not an admin.':'Wrong admin key.')}
  if(r.status===403)throw new Error(j.error||'Only the owner can do that.');
  if(!r.ok)throw new Error(j.error||'Server error '+r.status);
  return j;
}
const admOv=$('admPremOv'),admList=$('admList'),admErr=$('admErr'),admNew=$('admNew');
function openAdmin(){admErr.textContent='';admNew.textContent='';admRefresh()}
async function admRefresh(){
  admList.innerHTML='<p class="muted">Loading…</p>';
  try{const rows=await admCall('listCodes');
    if(!rows.length){admList.innerHTML='<p class="muted">No codes yet.</p>';return}
    admList.innerHTML='<table class="lbt"><tr><th>Code</th><th>Length</th><th>Status</th><th></th></tr>'+rows.map(x=>'<tr><td style="font-family:ui-monospace,monospace">'+esc(x.code)+'</td><td>'+esc(x.label)+'</td><td>'+(x.used?'Used '+new Date(x.usedAt).toLocaleDateString():'Unused')+'</td><td>'+(x.used?'':'<button class="admDel" data-code="'+esc(x.code)+'" style="padding:4px 8px">Delete</button>')+'</td></tr>').join('')+'</table>';
    admList.querySelectorAll('.admDel').forEach(b=>b.onclick=()=>admDelete(b.dataset.code));
  }catch(e){admList.innerHTML='';admErr.textContent=e.message}
}
async function admCreate(days){
  admErr.textContent='';admNew.textContent='Making code…';
  try{const j=await admCall('createCode',{days});admNew.textContent=j.code;admErr.textContent=j.label+' code. It works once.';admRefresh()}
  catch(e){admNew.textContent='';admErr.textContent=e.message}
}
async function admDelete(code){
  if(!confirm('Delete unused code '+code+'?'))return;
  try{await admCall('deleteCode',{code});admRefresh()}catch(e){admErr.textContent=e.message}
}
document.querySelectorAll('#admPremOv [data-days]').forEach(b=>b.onclick=()=>admCreate(+b.dataset.days));
updateAdminBtn();

/* ===== FEEDBACK: complaints, suggestions and bug reports ===== */
$('fbName').value=getNick();
$('fbSend').onclick=sendFeedback;
async function sendFeedback(){
  const st=$('fbStatus');
  const body={type:$('fbType').value,name:$('fbName').value.trim(),email:$('fbEmail').value.trim(),message:$('fbMsg').value.trim()};
  st.textContent='Sending…';
  try{
    const r=await fetch(SCORE_API+'/feedback',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body)});
    const j=await r.json().catch(()=>({}));
    if(!r.ok||!j.ok){st.textContent=j.error||'Could not send. Try again.';return}
    st.textContent='Thanks! We got your message.';
    $('fbMsg').value='';
  }catch(e){st.textContent='Could not reach the server. Try again in a minute.'}
}
// Admin: read the inbox and mark items resolved (the player gets an email when you do)
async function loadFbInbox(){
  const list=$('admFbList');list.innerHTML='<p class="muted">Loading…</p>';
  try{
    const rows=await admCall('listFeedback');
    if(!rows.length){list.innerHTML='<p class="muted">No feedback yet.</p>';return}
    list.innerHTML='<table class="lbt"><tr><th>Date</th><th>Type</th><th>Username</th><th>Email</th><th>Message</th><th></th></tr>'+rows.map(x=>'<tr><td>'+new Date(x.created).toLocaleDateString()+'</td><td>'+esc(x.type)+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.email)+'</td><td style="max-width:260px;white-space:pre-wrap">'+esc(x.message)+'</td><td>'+(x.status==='resolved'?'Resolved':'<button class="fbRes" data-id="'+esc(x.id)+'" style="padding:4px 8px">Mark resolved</button>')+'</td></tr>').join('')+'</table>';
    list.querySelectorAll('.fbRes').forEach(b=>b.onclick=()=>resolveFb(b.dataset.id));
  }catch(e){list.innerHTML='';$('admFbNote').textContent=e.message}
}
async function resolveFb(id){
  $('admFbNote').textContent='Saving…';
  try{
    const j=await admCall('resolveFeedback',{id});
    $('admFbNote').textContent=j.emailed?'Marked resolved and emailed the player.':'Marked resolved. Email not sent: '+(j.emailError||'unknown error');
    loadFbInbox();
  }catch(e){$('admFbNote').textContent=e.message}
}
// Start: show the signed-in state and refresh premium from the server
refreshSession();

/* ===== GAME VISIBILITY: the owner and admins switch games on and off for everyone ===== */
// Loads the switched-off games from the server. If the server can't be reached, every game shows.
async function loadVisibility(){
  try{
    const r=await fetch(SCORE_API+'/site');
    const j=await r.json();
    hiddenGames=new Set(Array.isArray(j.hidden)?j.hidden:[]);
    siteState={announcement:j.announcement||'',scoresPaused:!!j.scoresPaused};
  }catch(e){}
  renderAnnounce();
  track('arcade');
  refreshHero();
  renderCards();
  if(activeFilter==='manage')renderVisList();
}
// One row per game with an on/off switch. Admins see every game.
function renderVisList(){
  const box=$('visList');box.innerHTML='';
  for(const g of GAMES){
    const on=!hiddenGames.has(g.id);
    const row=document.createElement('div');
    row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid #ffffff14';
    const name=document.createElement('span');name.textContent=g.name+'  ·  '+g.genre+(on?'':'  (hidden)');
    name.style.cssText='color:'+(on?'#e8eefc':'#8a94ab');
    const sw=document.createElement('button');
    sw.setAttribute('aria-pressed',String(on));sw.title=on?'Showing: click to hide':'Hidden: click to show';
    sw.style.cssText='flex:0 0 auto;width:52px;height:28px;border-radius:999px;border:1px solid #ffffff40;background:'+(on?'#39e6c3':'#2a3350')+';position:relative;cursor:pointer;padding:0';
    sw.innerHTML='<span style="position:absolute;top:3px;left:'+(on?'27px':'3px')+';width:20px;height:20px;border-radius:50%;background:#fff;transition:.15s"></span>';
    sw.onclick=()=>setGameVisible(g.id,!on);
    row.append(name,sw);box.appendChild(row);
  }
}
// Saves one switch on the server, then updates the grid for everyone who reloads.
async function setGameVisible(id,visible){
  $('visNote').textContent='';
  try{
    await admCall('setGameVisible',{game:id,visible});
    if(visible)hiddenGames.delete(id);else hiddenGames.add(id);
    refreshHero();
    renderVisList();renderCards();
  }catch(e){$('visNote').textContent=e.message}
}
loadVisibility();

/* ===== MANAGE TAB (admins): overview, game switches, scores, premium codes, feedback, accounts and blocks ===== */
// Everything in the Manage tab loads together when the tab opens.
function loadManage(){
  renderVisList();
  loadOverview();
  loadTraffic();
  loadSiteTools();
  loadScores();
  openAdmin();
  loadFbInbox();
  loadAccounts();
  if(isOwner())loadBlocks();
}
// Overview counts from the same lists the sections below use, plus today's and this week's views.
async function loadOverview(){
  const box=$('mgStats'),note=$('mgOverNote');
  box.innerHTML='<p class="muted">Loading…</p>';note.textContent='';
  try{
    const [accs,codes,fb,tr]=await Promise.all([admCall('listAccounts'),admCall('listCodes'),admCall('listFeedback'),admCall('trafficSummary',{days:7})]);
    const now=Date.now();
    const tiles=[
      ['Views today',tr.days[tr.days.length-1].views],
      ['Views this week',tr.totals.views],
      ['Accounts',accs.length],
      ['Premium right now',accs.filter(a=>a.premiumUntil>now).length],
      ['Admins',accs.filter(a=>a.isAdmin).length],
      ['Unused codes',codes.filter(c=>!c.used).length],
      ['Open feedback',fb.filter(f=>f.status!=='resolved').length],
      ['Games shown',GAMES.filter(isShownForVisitors).length],
      ['Games hidden',GAMES.filter(g=>hiddenGames.has(g.id)).length]
    ];
    box.innerHTML=tiles.map(([k,v])=>'<div class="mgStat"><b>'+v+'</b><span>'+k+'</span></div>').join('');
  }catch(e){box.innerHTML='';note.textContent=e.message}
}
// Visitors' view of a game: hidden games are hidden whoever is looking (admins see the switch, not the list).
const isShownForVisitors=g=>!hiddenGames.has(g.id);
// Score manager: pick a game, see its board, remove a name, add a score, or clear the board.
function fillScoreGames(){
  const sel=$('scoreGame');
  if(!sel.options.length)sel.innerHTML=GAMES.map(g=>'<option value="'+g.id+'">'+esc(g.name)+'</option>').join('');
}
async function loadScores(){
  fillScoreGames();
  const id=$('scoreGame').value,box=$('scoreList');
  $('scoreNote').textContent='';
  box.innerHTML='<p class="muted">Loading…</p>';
  try{
    const r=await fetch(SCORE_API+'/scores/'+encodeURIComponent(id)+'?n=50');
    const rows=await r.json();
    if(!Array.isArray(rows)||!rows.length){box.innerHTML='<p class="muted">No scores on this board yet.</p>';return}
    box.innerHTML='<table class="lbt"><tr><th>#</th><th>Name</th><th>Score</th><th></th></tr>'+rows.map((x,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(x.name)+'</td><td>'+x.score+'</td><td><button class="mbtn ghost scoreDel" data-n="'+esc(x.name)+'" style="padding:4px 8px">Remove</button></td></tr>').join('')+'</table>';
    box.querySelectorAll('.scoreDel').forEach(b=>b.onclick=()=>removeScoreRow(id,b.dataset.n));
  }catch(e){box.innerHTML='';$('scoreNote').textContent=e.message}
}
async function removeScoreRow(game,name){
  if(!confirm('Remove '+name+' from this board?'))return;
  try{await admCall('removeScore',{game,name});loadScores()}catch(e){$('scoreNote').textContent=e.message}
}
$('scoreGame').onchange=loadScores;
$('scoreRefresh').onclick=loadScores;
$('scoreClear').onclick=async()=>{
  const game=$('scoreGame').value;
  if(!confirm('Clear every score on this board? This cannot be undone.'))return;
  try{await admCall('clearScores',{game});loadScores()}catch(e){$('scoreNote').textContent=e.message}
};
$('scoreAdd').onclick=async()=>{
  const game=$('scoreGame').value,name=$('scoreName').value.trim(),score=Math.floor(+$('scoreVal').value);
  if(!name||!(score>0)){$('scoreNote').textContent='Enter a name and a score above zero.';return}
  try{await admCall('addScore',{game,name,score});$('scoreName').value='';$('scoreVal').value='';loadScores()}
  catch(e){$('scoreNote').textContent=e.message}
};

/* ===== TRAFFIC (admins): visits per day, unique visitors and game opens ===== */
// One hit per arcade load and per game opened. Failures are ignored: tracking must never get in the way.
function track(page){
  try{fetch(SCORE_API+'/traffic/hit',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({page})}).catch(()=>{})}catch(e){}
}
async function loadTraffic(){
  const n=+$('trafficRange').value||7;
  $('trafficNote').textContent='';
  $('trafficDays').innerHTML='<p class="muted">Loading…</p>';
  try{
    const t=await admCall('trafficSummary',{days:n});
    const max=Math.max(1,...t.days.map(d=>d.views));
    $('trafficTotals').innerHTML=[['Page views',t.totals.views],['Visitor-days',t.totals.uniques],['Games opened',t.totals.opens],['Views per day',(t.totals.views/n).toFixed(1)]]
      .map(([k,v])=>'<div class="mgStat"><b>'+v+'</b><span>'+k+'</span></div>').join('');
    $('trafficDays').innerHTML='<table class="lbt"><tr><th>Date</th><th>Views</th><th>Visitors</th><th>Games opened</th><th style="width:40%">Views</th></tr>'
      +t.days.slice().reverse().map(d=>'<tr><td>'+d.date+'</td><td>'+d.views+'</td><td>'+d.uniques+'</td><td>'+d.opens+'</td><td><div style="background:#39e6c3;height:10px;border-radius:6px;width:'+Math.round(d.views/max*100)+'%;min-width:'+(d.views?4:0)+'px"></div></td></tr>').join('')
      +'</table>';
    const nameOf=id=>{const g=GAMES.find(x=>x.id===id);return g?g.name:id};
    const topMax=Math.max(1,...t.top.map(x=>x.opens));
    $('trafficTop').innerHTML=t.top.length
      ?t.top.map(x=>'<div style="display:flex;align-items:center;gap:10px;margin:6px 0"><span style="flex:0 0 170px">'+esc(nameOf(x.id))+'</span><div style="flex:1;background:#0b1222;border-radius:6px;height:12px;overflow:hidden"><div style="background:#7b5cff;height:100%;width:'+Math.round(x.opens/topMax*100)+'%"></div></div><span style="flex:0 0 50px;text-align:right">'+x.opens+'</span></div>').join('')
      :'<p class="muted">No game opens in this period yet.</p>';
  }catch(e){$('trafficDays').innerHTML='';$('trafficNote').textContent=e.message}
}
$('trafficRange').onchange=loadTraffic;
$('trafficRefresh').onclick=loadTraffic;

/* ===== SITE TOOLS (admins): banner, score pause, sign a player out ===== */
function renderAnnounce(){
  const el=$('announce'),t=siteState.announcement||'';
  el.textContent=t;el.hidden=!t;
}
function loadSiteTools(){
  $('annText').value=siteState.announcement||'';
  $('scorePause').checked=!!siteState.scoresPaused;
  $('siteNote').textContent='';
}
async function saveAnnouncement(text){
  $('siteNote').textContent='';
  try{
    const j=await admCall('setAnnouncement',{text});
    siteState.announcement=j.announcement||'';
    renderAnnounce();$('annText').value=siteState.announcement;
    $('siteNote').textContent=siteState.announcement?'Banner saved.':'Banner removed.';
  }catch(e){$('siteNote').textContent=e.message}
}
$('annSave').onclick=()=>saveAnnouncement($('annText').value.trim());
$('annClear').onclick=()=>saveAnnouncement('');
$('scorePause').onchange=async()=>{
  const on=$('scorePause').checked;
  $('siteNote').textContent='';
  try{await admCall('setScoresPaused',{on});siteState.scoresPaused=on;$('siteNote').textContent=on?'Score submissions are paused.':'Score submissions are back on.'}
  catch(e){$('scorePause').checked=!on;$('siteNote').textContent=e.message}
};
$('signOutBtn').onclick=async()=>{
  const username=$('signOutName').value.trim();
  $('siteNote').textContent='';
  if(!username){$('siteNote').textContent='Enter a username.';return}
  if(!confirm('Sign '+username+' out everywhere?'))return;
  try{const j=await admCall('signOutUser',{username});$('siteNote').textContent='Signed out '+username+' ('+j.signedOut+' session'+(j.signedOut===1?'':'s')+').';$('signOutName').value=''}
  catch(e){$('siteNote').textContent=e.message}
};
