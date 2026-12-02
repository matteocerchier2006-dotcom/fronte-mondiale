// Logica di gioco (senza DOM): mappa, territori, attacchi, sbarchi, economia, edifici, alleanze, commercio, salvataggi
const Logic=(()=>{
const REGIONS={mondo:null,europa:[-25,72,45,34],africa:[-20,38,55,-36],americhe:[-170,84,-30,-58],asia:[25,80,180,-12]};
// aggrT: secondi prima che i bot ti attacchino con tutta la loro aggressività; defH: quanto costa in più attaccare te
const DIFF={facile:{grow:.8,thr:.55,frac:.25,think:3,aggrT:1200,defH:1.5},normale:{grow:1,thr:.32,frac:.4,think:1.6,aggrT:600,defH:1.25},difficile:{grow:1.3,thr:.22,frac:.5,think:1,aggrT:90,defH:1}};
const TREGUA=0,RANGE=400,REACH=60,SPAWN_R=12,TRADE_D=430;
// prezzi del mercato (oro per unità)
const WS={cost:900,k:1.25,hp:100,range:10,speed:.12,upkeep:2};// navi da guerra
// terreno: 0 pianura, 1 montagna, 2 fiume, 3 lago, 4 collina, 5 vetta/ghiaccio, 6 deserto — costo e rallentamento della conquista
const TER_COST=[1,2.5,1.8,1,1.4,3,1],TER_SLOW=[0,.6,.35,0,.25,.7,0];
const TER_NAME=['pianura','montagna','fiume','lago','collina','vetta','deserto'];
const PRICE={cibo:{buy:2,sell:1.1},beni:{buy:4,sell:2.2}};
const B={citta:{n:'Città',cost:1500,k:1.4,d:'+15% truppe max, +10 oro/s'},fattoria:{n:'Fattoria',cost:600,k:1.3,d:'+25 cibo/s'},
  fabbrica:{n:'Fabbrica',cost:1000,k:1.35,d:'+12 beni/s, +3 oro/s'},porto:{n:'Porto',cost:1200,k:1.4,d:'navi commerciali e da guerra, va sulla costa'},
  forte:{n:'Forte',cost:1200,k:1.35,d:'difesa ×2 nel raggio di 8, spara a carri e navi'},
  capitale:{n:'Capitale',cost:0,k:1,d:'+15 oro/s, +20% truppe max, difesa ×1,5; se cade perdi truppe e oro'}};
const TYPES=['citta','fattoria','fabbrica','porto','forte'];// costruibili (la capitale no)
const COVER={forte:[8,2],capitale:[6,1.5]};// raggio e moltiplicatore di difesa
const TK={cost:800,k:1.25,troops:1500,hp:100,range:6,speed:.35,upkeep:2};// carri armati
const FORT_RANGE=8;
const key=(a,b)=>a<b?a+'-'+b:b+'-'+a;

function makeMap(m,region){
  const W=m.W,H=m.H,N=W*H,b=atob(m.rle),country=new Uint8Array(N);let k=0;
  for(let i=0;i<b.length;i+=2){const v=b.charCodeAt(i),n=b.charCodeAt(i+1);country.fill(v,k,k+n);k+=n}
  const ter=new Uint8Array(N);if(m.ter){const t=atob(m.ter);let j=0;for(let i=0;i<t.length;i+=2){const n=t.charCodeAt(i+1);ter.fill(t.charCodeAt(i),j,j+n);j+=n}}
  const bb=REGIONS[region];let box=[0,0,W-1,H-1];
  if(bb){const x0=Math.floor((bb[0]+180)/360*W),x1=Math.ceil((bb[2]+180)/360*W),y0=Math.floor((84-bb[1])/142*H),y1=Math.ceil((84-bb[3])/142*H);
    box=[Math.max(0,x0),Math.max(0,y0),Math.min(W-1,x1),Math.min(H-1,y1)];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(x<box[0]||x>box[2]||y<box[1]||y>box[3])country[y*W+x]=0}
  const nb=new Int32Array(N*4);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=y*W+x,j=c*4;
    nb[j]=y*W+(x+W-1)%W;nb[j+1]=y*W+(x+1)%W;nb[j+2]=y>0?c-W:-1;nb[j+3]=y<H-1?c+W:-1;
    if(bb){if(x===0)nb[j]=-1;if(x===W-1)nb[j+1]=-1}}
  const byCountry=m.names.map(()=>[]);byCountry.push([]);let land=0;
  for(let c=0;c<N;c++)if(country[c]){land++;byCountry[country[c]].push(c)}
  const label=byCountry.map(cs=>{if(!cs.length)return null;let sx=0,sy=0;for(const c of cs){sx+=c%W;sy+=(c/W)|0}sx/=cs.length;sy/=cs.length;
    let b=cs[0],bd=1e9;for(const c of cs){const d=(c%W-sx)**2+(((c/W)|0)-sy)**2;if(d<bd){bd=d;b=c}}return{c:b,n:cs.length}});
  const cosx=new Float64Array(W),sinx=new Float64Array(W);for(let x=0;x<W;x++){cosx[x]=Math.cos(x/W*2*Math.PI);sinx[x]=Math.sin(x/W*2*Math.PI)}
  const coast=new Uint8Array(N);for(let c=0;c<N;c++)if(country[c])for(let k=0;k<4;k++){const n=nb[c*4+k];if(n>=0&&!country[n]&&ter[n]!==3){coast[c]=1;break}}
  return {cosx,sinx,coast,ter,stamp:new Int32Array(N),gen:0,label,W,H,N,country,nb,names:m.names,byCountry,land,box,region,dist:new Int16Array(N),gsc:new Int32Array(N),par:new Int32Array(N),seen:new Uint8Array(N)};
}
// costa = confina con il mare (i laghi, ter=3, non contano)
const coastal=(M,c)=>M.coast[c]===1;
function hsl(h,s,l){const f=n=>{const k=(n+h*12)%12,a=s*Math.min(l,1-l);return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))))};return[f(0),f(8),f(4)]}
const maxT=p=>(2000+p.cells*60)*(1+(p.nb?.15*p.nb.citta+.2*(p.nb.capitale||0):0));
const rate=(p,dm)=>Math.max(0,(30+p.cells*1.5)*(1-p.troops/maxT(p))*dm*(p.mult||1));
const cost=(p,t)=>Math.round(B[t].cost*B[t].k**(p.nb[t]||0));

// alleanze e accordi: la matrice delle relazioni si ricalcola solo se qualcosa cambia davvero
function watchSet(g,S){const a=S.add.bind(S),d=S.delete.bind(S);S.add=k=>{if(!S.has(k))bump(g);return a(k)};S.delete=k=>{const r=d(k);if(r)bump(g);return r};return S}
function newGame(M,set){
  const g={M,set,t:0,acc:0,sec:0,owner:new Int16Array(M.N).fill(-1),players:[],attacks:[],boats:[],ships:[],border:[],coast:[],dirty:[],events:[],floats:[],
    navy:[],navyId:0,tanks:[],rail:new Uint8Array(M.N),rails:[],trains:[],railGen:0,capLost:[],forts:[],fortOf:new Int32Array(M.N).fill(-1),truce:{},notices:[],offer:null,nextOffer:70,tradeLog:[],bld:new Map(),near:new Uint8Array(M.N),allies:new Set(),deals:new Set(),carts:[],hits:{},asked:{},paths:new Map(),phase:'spawn',over:null,lastC:-1,lastD:0};
  g.allies=watchSet(g,g.allies);g.deals=watchSet(g,g.deals);return g}
function addPlayer(g,name,human,diff){const id=g.players.length;
  g.players.push({id,name,human,diff,troops:0,cells:0,alive:true,next:Math.random()*2,nextBuild:5+Math.random()*10,cx:0,cy:0,sc:0,ss:0,sy:0,
    col:human?[214,58,44]:hsl((id*0.618)%1,.42,.55),gold:1000,food:300,goods:150,mult:1,betray:0,mods:[],nextEv:60+Math.random()*60,inc:{g:0,f:0,b:0},nb:{citta:0,fattoria:0,fabbrica:0,porto:0,forte:0,capitale:0}});
  g.border.push(new Set());g.coast.push(new Set());return id}
function upd(g,c){const o=g.owner[c];if(o<0)return;const{nb,country}=g.M;let b=false;
  for(let k=0;k<4;k++){const n=nb[c*4+k];if(n>=0&&country[n]&&g.owner[n]!==o){b=true;break}}
  if(b)g.border[o].add(c);else g.border[o].delete(c)}
function setOwner(g,c,p){const o=g.owner[c];if(o===p)return;
  const M=g.M,x=c%M.W,y=(c/M.W)|0,cx=M.cosx[x],sx=M.sinx[x];
  if(o>=0){const O=g.players[o];O.cells--;O.sc-=cx;O.ss-=sx;O.sy-=y;g.border[o].delete(c);g.coast[o].delete(c)}
  g.owner[c]=p;if(p>=0){const P=g.players[p];P.cells++;P.sc+=cx;P.ss+=sx;P.sy+=y;if(M.coast[c])g.coast[p].add(c)}
  upd(g,c);for(let k=0;k<4;k++){const n=g.M.nb[c*4+k];if(n>=0)upd(g,n)}g.dirty.push(c);
  if(g.bld.has(c)&&g.bld.get(c)==='capitale'&&o>=0){// la capitale caduta diventa una città qualunque
    const O=g.players[o];O.nb.capitale--;g.bld.set(c,'citta');O.nb.citta++;
    if(p>=0){const P=g.players[p],loot=Math.round(O.gold*.3);P.gold+=loot;O.gold-=loot;O.troops*=.75;
      if(O.human)g.events.push('La tua capitale è caduta! '+P.name+' ha preso '+loot+' oro');else if(P.human)g.events.push('Hai conquistato la capitale di '+O.name+': +'+loot+' oro')}
    else if(O.human)g.events.push('La tua capitale si è ribellata!');
    g.capLost.push(o)}
  if(g.bld.has(c)){const t=g.bld.get(c);if(o>=0)g.players[o].nb[t]--;if(p>=0)g.players[p].nb[t]++;
    if(o>=0&&g.players[o].human)g.events.push('Hai perso: '+B[t].n);else if(p>=0&&g.players[p].human)g.events.push('Hai conquistato: '+B[t].n)}}
function canSpawn(g,c){const{M}=g;if(c<0||!M.country[c]||g.owner[c]>=0)return false;
  if(g.set.start==='stato')return M.byCountry[M.country[c]].every(x=>g.owner[x]<0);return true}
function spawn(g,p,c){const{M}=g,P=g.players[p];
  if(g.set.start==='stato'){for(const x of M.byCountry[M.country[c]])if(g.owner[x]<0)setOwner(g,x,p);P.troops=maxT(P)*.45}
  else{const cx=c%M.W,cy=(c/M.W)|0,R=SPAWN_R;for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){if(dx*dx+dy*dy>R*R)continue;
      const y=cy+dy,x=(cx+dx+M.W)%M.W;if(y<0||y>=M.H)continue;const n=y*M.W+x;if(M.country[n]&&g.owner[n]<0)setOwner(g,n,p)}
    P.troops=1500}
  if(!P.nb.capitale){if(g.bld.has(c))g.bld.delete(c);place(g,c,'capitale');P.nb.capitale=1}}
// nuova capitale: la città più vicina al centro dell'impero, altrimenti una cella libera vicino al centro
function newCapital(g,P){if(!P.alive||P.cells<=0||P.nb.capitale>0)return;const{M}=g;let best=-1,bd=1e18;
  const d=c=>{let dx=Math.abs(c%M.W-P.cx);dx=Math.min(dx,M.W-dx);return dx*dx+(((c/M.W)|0)-P.cy)**2};
  for(const[c,t]of g.bld)if(t==='citta'&&g.owner[c]===P.id&&d(c)<bd){bd=d(c);best=c}
  if(best>=0){P.nb.citta--;g.bld.delete(best);place(g,best,'capitale');P.nb.capitale=1}
  else{for(let r=0;r<60&&best<0;r+=2)for(let i=0;i<24&&best<0;i++){const a=i/24*2*Math.PI,x=Math.round(P.cx+Math.cos(a)*r),y=Math.round(P.cy+Math.sin(a)*r);
      if(y<0||y>=M.H)continue;const c=y*M.W+((x%M.W)+M.W)%M.W;if(g.owner[c]===P.id&&!g.bld.has(c))best=c}
    if(best<0)for(const c of g.border[P.id]){if(!g.bld.has(c)){best=c;break}}
    if(best>=0){place(g,best,'capitale');P.nb.capitale=1}}
  if(best>=0&&P.human)g.notices.push({title:'Nuova capitale',text:'Il governo si è spostato in una nuova capitale. Difendila: dà oro, truppe e difesa.',good:false})}
function start(g,cell){const{M,set}=g;
  const h=addPlayer(g,'Tu ('+M.names[M.country[cell]-1]+')',true,'normale');spawn(g,h,cell);
  const lands=[];for(let c=0;c<M.N;c+=3)if(M.country[c])lands.push(c);
  const used=new Set([M.country[cell]]);
  for(let i=0;i<set.bots;i++){let c=-1;
    for(let tries=0;tries<400;tries++){const x=lands[(Math.random()*lands.length)|0];
      if(!canSpawn(g,x))continue;
      if(set.start==='stato'){if(used.has(M.country[x])||(M.byCountry[M.country[x]].length<40&&tries<300))continue}
      else if(tries<300&&tooClose(g,x))continue;
      c=x;break}
    if(c<0)break;used.add(M.country[c]);
    let nm=M.names[M.country[c]-1];const dup=g.players.filter(p=>p.name===nm||p.name.startsWith(nm+' ')).length;if(dup)nm+=' '+['II','III','IV','V','VI'][Math.min(dup-1,4)];
    const id=addPlayer(g,nm,false,set.diff);spawn(g,id,c)}
  g.phase='play';centroids(g)}
function tooClose(g,c){const{M}=g,cx=c%M.W,cy=(c/M.W)|0,R=30;
  for(let dy=-R;dy<=R;dy+=2)for(let dx=-R;dx<=R;dx+=2){const y=cy+dy;if(y<0||y>=M.H)continue;if(g.owner[y*M.W+(cx+dx+M.W)%M.W]>=0)return true}return false}

// ---- alleanze ----
const isAlly=(g,a,b)=>a>=0&&b>=0&&g.allies.has(key(a,b));
const bump=g=>{g.relGen=(g.relGen||0)+1};
const truceLeft=(g,a,b)=>a>=0&&b>=0?Math.max(0,(g.truce[key(a,b)]||0)-g.t):0;
// matrice delle relazioni (partner / ostili), ricalcolata solo quando qualcosa cambia
function rel(g){const n=g.players.length,sig=g.allies.size+'|'+g.deals.size+'|'+(g.relGen||0)+'|'+n;if(g.relSig===sig&&g.t<g.relExp)return g.relM;
  g.relExp=1e18;for(const k in g.truce)if(g.truce[k]>g.t)g.relExp=Math.min(g.relExp,g.truce[k]);
  const m=new Uint8Array(n*n);// 1 partner, 2 tregua
  for(let a=0;a<n;a++){m[a*n+a]=1;for(let b=a+1;b<n;b++){const k=a+'-'+b;const v=g.allies.has(k)||g.deals.has(k)?1:(g.truce[k]||0)>g.t?2:0;m[a*n+b]=m[b*n+a]=v}}
  g.relSig=sig;g.relM=m;return m}
const hostile=(g,a,b)=>a!==b&&a>=0&&b>=0&&rel(g)[a*g.players.length+b]===0;
function setTruce(g,a,b,sec){g.truce[key(a,b)]=g.t+sec;g.relGen=(g.relGen||0)+1;
  for(const x of g.attacks)if((x.a===a&&x.t===b)||(x.a===b&&x.t===a)){g.players[x.a].troops+=x.troops;x.troops=0;x.done=true}}
const isPartner=(g,a,b)=>a>=0&&b>=0&&rel(g)[a*g.players.length+b]===1;
const allyCount=(g,p)=>{let n=0;for(const k of g.allies){const[a,b]=k.split('-');if(+a===p||+b===p)n++}return n};
function propose(g,a,b){const A=g.players[a],Bp=g.players[b],k=key(a,b);
  if(isAlly(g,a,b))return{ok:false,msg:'Siete già alleati'};
  if(g.t-(g.asked[k]??-1e9)<30)return{ok:false,msg:'Aspetta '+Math.ceil(30-(g.t-g.asked[k]))+' s prima di chiedere di nuovo'};
  g.asked[k]=g.t;
  if(g.t-(g.hits[k]??-1e9)<60)return{ok:false,msg:Bp.name+' non si fida: vi siete attaccati da poco'};
  if(allyCount(g,b)>=3)return{ok:false,msg:Bp.name+' ha già troppi alleati'};
  const ch=.55+(A.cells>Bp.cells?.2:-.05)-A.betray*.2;
  if(Math.random()<ch){g.allies.add(k);return{ok:true,msg:Bp.name+' ha accettato l\'alleanza'}}
  return{ok:false,msg:Bp.name+' ha rifiutato l\'alleanza'}}
function proposeDeal(g,a,b){const A=g.players[a],Bp=g.players[b],k=key(a,b);
  if(isAlly(g,a,b))return{ok:false,msg:'Siete alleati: commerciate già'};if(g.deals.has(k))return{ok:false,msg:'Avete già un accordo commerciale'};
  if(g.t-(g.asked['d'+k]??-1e9)<30)return{ok:false,msg:'Aspetta '+Math.ceil(30-(g.t-g.asked['d'+k]))+' s prima di chiedere di nuovo'};
  g.asked['d'+k]=g.t;
  if(g.t-(g.hits[k]??-1e9)<60)return{ok:false,msg:Bp.name+' non commercia con chi l\'ha appena attaccato'};
  if(Math.random()<.7-A.betray*.1){g.deals.add(k);return{ok:true,msg:'Accordo commerciale con '+Bp.name+' firmato'}}
  return{ok:false,msg:Bp.name+' ha rifiutato l\'accordo'}}
function endDeal(g,a,b){if(!g.deals.delete(key(a,b)))return{ok:false,msg:'Nessun accordo'};return{ok:true,msg:'Accordo con '+g.players[b].name+' annullato'}}
// mercato: compra o vendi cibo e beni in cambio di oro
function market(g,p,what,qty){const P=g.players[p],pr=PRICE[what],f=what==='cibo'?'food':'goods';
  if(qty>0){const c=Math.ceil(qty*pr.buy);if(P.gold<c)return{ok:false,msg:'Oro insufficiente ('+c+')'};P.gold-=c;P[f]+=qty;return{ok:true,msg:'Comprati '+qty+' '+what+' per '+c+' oro'}}
  qty=-qty;if(P[f]<qty)return{ok:false,msg:'Non hai abbastanza '+what};const v=Math.floor(qty*pr.sell);P[f]-=qty;P.gold+=v;return{ok:true,msg:'Venduti '+qty+' '+what+' per '+v+' oro'}}
function breakAlly(g,a,b){if(!g.allies.delete(key(a,b)))return{ok:false,msg:'Non siete alleati'};
  if(g.players[a].human)g.players[a].betray++;return{ok:true,msg:'Alleanza con '+g.players[b].name+' rotta'}}
function diplomacy(g){const ps=g.players;let lead=-1,lc=0;for(const P of ps)if(P.alive&&P.cells>lc){lc=P.cells;lead=P.id}
  g.leader=lc>g.M.land*.2?lead:-1;
  if(g.leader>=0&&ps[g.leader].human&&!g.coalNote){g.coalNote=true;g.notices.push({title:'Coalizione contro di te',text:'Sei diventato l\'impero più grande: gli altri ti guardano con sospetto e tenderanno ad allearsi tra loro e ad attaccarti.',good:false})}
  for(const P of ps){if(P.human||!P.alive||Math.random()>.12)continue;
    const opts=[...neighbors(g,P.id).keys()].filter(o=>o>=0&&!ps[o].human&&o!==g.leader&&P.id!==g.leader&&!isAlly(g,P.id,o)&&g.t-(g.hits[key(P.id,o)]??-1e9)>=60&&allyCount(g,o)<3);
    if(!opts.length)continue;const o=opts[(Math.random()*opts.length)|0];
    if(Math.random()<.5&&allyCount(g,P.id)<3)g.allies.add(key(P.id,o));else if(!g.deals.has(key(P.id,o)))g.deals.add(key(P.id,o))}
  for(const k of[...g.deals]){const[a,b]=k.split('-').map(Number);if(!ps[a].alive||!ps[b].alive)g.deals.delete(k)}
  for(const k of[...g.allies]){const[a,b]=k.split('-').map(Number),A=ps[a],Bp=ps[b];
    if(!A.alive||!Bp.alive){g.allies.delete(k);continue}
    const H=A.human?A:Bp.human?Bp:null,O=H===A?Bp:A;
    if(H){if(O.cells>H.cells*2&&Math.random()<.04){g.allies.delete(k);g.events.push(O.name+' ha rotto l\'alleanza con te!')}}
    else if((Math.max(A.cells,Bp.cells)>3*Math.min(A.cells,Bp.cells)&&Math.random()<.05)||((a===g.leader||b===g.leader)&&Math.random()<.1))g.allies.delete(k)}}

// ---- combattimento ----
function neighbors(g,p,fresh){const ch=g.nbc||(g.nbc=[]),e=ch[p];if(!fresh&&e&&g.t-e.t<.5)return new Map(e.m);
  const s=new Map(),{nb,country}=g.M;
  for(const c of g.border[p])for(let k=0;k<4;k++){const n=nb[c*4+k];if(n>=0&&country[n]){const o=g.owner[n];if(o!==p)s.set(o,(s.get(o)||0)+1)}}
  ch[p]={t:g.t,m:s};return new Map(s)}
function launch(g,p,t,frac){const P=g.players[p];if(!P.alive||t===p)return{ok:false,msg:'Non puoi attaccare te stesso'};
  if(isAlly(g,p,t))return{ok:false,msg:'È tuo alleato: rompi prima l\'alleanza'};
  if(truceLeft(g,p,t))return{ok:false,msg:'Cessate il fuoco con '+g.players[t].name+' ancora per '+Math.ceil(truceLeft(g,p,t))+' s'};
  if(!neighbors(g,p,P.human).has(t))return{ok:false,msg:'Non confina con te'};
  const n=Math.floor(P.troops*frac);if(n<10)return{ok:false,msg:'Truppe insufficienti'};
  P.troops-=n;if(t>=0){g.hits[key(p,t)]=g.t;dealBroken(g,p,t);g.players[t].lastAtk={id:p,t:g.t}}
  const a=g.attacks.find(a=>a.a===p&&a.t===t);if(a)a.troops+=n;else g.attacks.push({a:p,t,troops:n});
  return{ok:true,n}}
function dealBroken(g,a,b){if(g.deals.delete(key(a,b))&&(g.players[a].human||g.players[b].human))g.events.push('Accordo commerciale con '+g.players[g.players[a].human?b:a].name+' annullato')}
function stepAttacks(g){const{nb,country}=g.M;
  // prima ricalcola insieme i fronti scaduti, con un solo giro sul confine di ogni attaccante
  const need=new Map();for(const a of g.attacks){if(a.done)continue;if(!a.list||a.age<=0||a.pos>=a.list.length){let m=need.get(a.a);if(!m)need.set(a.a,m=new Map());m.set(a.t,a)}}
  for(const[p,m]of need){const cand=new Map();for(const t of m.keys())cand.set(t,new Map());
    for(const c of g.border[p])for(let k=0;k<4;k++){const n=nb[c*4+k];if(n<0||!country[n])continue;const cm=cand.get(g.owner[n]);if(cm)cm.set(n,(cm.get(n)||0)+1)}
    for(const[t,a]of m){const cm=cand.get(t);const ls=[];for(const[c,v]of cm)ls.push([c,v+Math.random()*1.5]);ls.sort((x,y)=>y[1]-x[1]);
      a.list=ls.map(x=>x[0]);a.pos=0;a.age=4;a.n=Math.max(1,Math.ceil(ls.length*.08))}}
  for(const a of g.attacks){const A=g.players[a.a];if(!A.alive){a.done=true;continue}
    const D=a.t>=0?g.players[a.t]:null;if((D&&!D.alive)||isAlly(g,a.a,a.t)||truceLeft(g,a.a,a.t)){A.troops+=a.troops;a.done=true;continue}
    // il fronte si ricalcola ogni 3 passi: è la parte più pesante
    if(!a.list||!a.list.length){A.troops+=a.troops;a.done=true;continue}
    a.age--;
    const ter=g.M.ter;
    for(let i=0;i<a.n&&a.pos<a.list.length;i++){const cell=a.list[a.pos++];if(g.owner[cell]!==a.t){i--;continue}
      const tr=ter[cell];if(tr&&Math.random()<TER_SLOW[tr])continue;// montagne e fiumi rallentano
      let cost=7,den=0;
      if(D){den=D.troops/Math.max(1,D.cells);const fm=defMul(g,cell);if(fm>1&&Math.random()<.4)continue;cost=(12+den*2)*(D.human?(DIFF[A.diff]||DIFF.normale).defH:1)*fm}cost*=TER_COST[tr];
      if(a.troops<cost){A.troops+=a.troops;a.troops=0;a.done=true;break}
      a.troops-=cost;if(D)D.troops=Math.max(0,D.troops-den*.6);setOwner(g,cell,a.a)}
    if(D&&D.cells===0)kill(g,D,A)}
  g.attacks=g.attacks.filter(a=>!a.done)}
function kill(g,D,A){if(!D.alive)return;D.alive=false;A.gold+=D.gold*.5;D.gold=0;
  g.navy=g.navy.filter(w=>w.o!==D.id);g.tanks=g.tanks.filter(k=>k.o!==D.id);for(const b of g.boats)if(b.a===D.id)b.sunk=true;for(const x of g.attacks)if(x.a===D.id)x.done=true;g.events.push(D.human?'Sei stato sconfitto da '+A.name:D.name+' conquistato da '+A.name)}
function botThink(g,P){const d=DIFF[P.diff]||DIFF.normale;if(P.troops<maxT(P)*d.thr)return;
  const s=neighbors(g,P.id);for(const o of s.keys())if(isAlly(g,P.id,o)||truceLeft(g,P.id,o))s.delete(o);
  if(s.has(0)&&Math.random()>Math.min(1,g.t/d.aggrT))s.delete(0);// all'inizio ti lasciano crescere
  if(!s.size){if(Math.random()<.3)naval(g,P.id,-1,d.frac+.1);return}let t=null;
  const la=P.lastAtk,frac=d.frac+Math.random()*.15;
  // 1) contrattacco: chi mi ha appena attaccato, se confina ed è alla mia portata
  if(la&&g.t-la.t<25&&s.has(la.id)&&g.players[la.id].alive&&P.troops>g.players[la.id].troops*.6&&Math.random()<.75)t=la.id;
  // 2) terre libere finché ce ne sono
  else if(s.has(-1)&&(Math.random()<.95||P.cells<400))t=-1;
  // 3) il vicino più debole; il leader del mondo è un bersaglio preferito (coalizione)
  else{let best=1e18;for(const o of s.keys()){if(o<0)continue;const Q=g.players[o],den=Q.troops/Math.max(1,Q.cells);
      const score=den*(Q.human?1.35:1)*(o===g.leader?.6:1);
      if(score<best&&(Q.troops<P.troops*(P.diff==='difficile'?1.2:.8)))best=score,t=o}}
  // niente attacchi suicidi: servono truppe per almeno una ventina di caselle
  if(t!==null&&t>=0){const Q=g.players[t],den=Q.troops/Math.max(1,Q.cells);if(P.troops*frac<(12+den*2)*20)t=null}
  if(t===null&&P.troops>maxT(P)*.85){let best=1e18;for(const o of s.keys()){if(o<0)continue;const Q=g.players[o],den=Q.troops/Math.max(1,Q.cells);if(den<best)best=den,t=o}}
  if(t===null)return;launch(g,P.id,t,frac)}
// il punto toccato è raggiungibile via terra a breve distanza?
function reachable(g,p,cell){const{nb,country,seen}=g.M,t=g.owner[cell],dep=new Map([[cell,0]]),q=[cell];seen[cell]=1;let ok=false;
  for(let i=0;i<q.length&&!ok;i++){const c=q[i],d=dep.get(c);if(d>=REACH)continue;for(let k=0;k<4;k++){const n=nb[c*4+k];if(n<0||!country[n]||seen[n])continue;
    if(g.owner[n]===p){ok=true;break}if(g.owner[n]===t){seen[n]=1;dep.set(n,d+1);q.push(n)}}}
  for(const c of q)seen[c]=0;return ok}
// sbarco: BFS sull'acqua dalla costa di p fino alla costa del bersaglio
function naval(g,p,cell,frac){const{M}=g,{nb,country,dist,par}=M,P=g.players[p];
  const n=Math.floor(P.troops*frac);if(n<50)return{ok:false,msg:'Truppe insufficienti per lo sbarco'};
  const want=cell>=0?g.owner[cell]:0;if(cell>=0&&isAlly(g,p,want))return{ok:false,msg:'È tuo alleato: rompi prima l\'alleanza'};
  if(cell>=0&&truceLeft(g,p,want))return{ok:false,msg:'Cessate il fuoco con '+g.players[want].name+' ancora per '+Math.ceil(truceLeft(g,p,want))+' s'};
  const isGoal=x=>country[x]&&g.owner[x]!==p&&(cell>=0?g.owner[x]===want:(g.owner[x]<0||hostile(g,p,g.owner[x])));
  if(!g.coast[p].size)return{ok:false,msg:'Non hai coste da cui far partire le barche'};
  dist.fill(-1);const q=[];
  for(const c of g.coast[p]){for(let k=0;k<4;k++){const w=nb[c*4+k];if(w>=0&&!country[w]&&dist[w]<0){dist[w]=0;par[w]=-1;q.push(w)}}}
  let best=-1,bw=-1,bs=1e9;const tx=cell%M.W,ty=(cell/M.W)|0;
  for(let i=0;i<q.length;i++){const w=q[i],d=dist[w];if(d>RANGE)break;
    for(let k=0;k<4;k++){const x=nb[w*4+k];if(x<0)continue;
      if(country[x]){if(isGoal(x)){const sc=cell<0?d:Math.hypot(x%M.W-tx,((x/M.W)|0)-ty)+d*.05;if(sc<bs){bs=sc;best=x;bw=w}}}
      else if(dist[x]<0){dist[x]=d+1;par[x]=w;q.push(x)}}
    if(cell<0&&best>=0)break}
  if(best<0)return{ok:false,msg:'Nessuna costa raggiungibile via mare (troppo lontana)'};
  const path=[];for(let w=bw;w>=0;w=par[w])path.push(w);path.reverse();path.push(best);
  P.troops-=n;const o=g.owner[best];if(o>=0){g.hits[key(p,o)]=g.t;dealBroken(g,p,o);g.players[o].lastAtk={id:p,t:g.t}}
  g.boats.push({a:p,cell:best,troops:n,start:g.t,eta:g.t+.8+path.length*.12,path});
  return{ok:true,n,naval:true}}
function stepBoats(g){for(const b of g.boats){if(b.sunk){b.done=true;continue}if(g.t<b.eta)continue;b.done=true;const A=g.players[b.a];if(!A.alive)continue;
    const o=g.owner[b.cell];if(o===b.a||isAlly(g,b.a,o)){A.troops+=b.troops;continue}
    const D=o>=0?g.players[o]:null,den=D?D.troops/Math.max(1,D.cells):0,cost=(D?12+den*2:7)*3*TER_COST[g.M.ter[b.cell]]*defMul(g,b.cell);
    if(b.troops<cost){if(D)D.troops=Math.max(0,D.troops-b.troops*.5);if(A.human)g.events.push('Sbarco respinto');continue}
    b.troops-=cost;setOwner(g,b.cell,b.a);if(D&&D.cells===0)kill(g,D,A);
    g.attacks.push({a:b.a,t:o,troops:b.troops})}
  g.boats=g.boats.filter(b=>!b.done)}

// ---- edifici ed economia ----
function canBuild(g,p,c,t){const{M}=g,P=g.players[p];
  if(g.owner[c]!==p)return'Puoi costruire solo nel tuo territorio';
  if(g.bld.has(c))return'Qui c\'è già un edificio';
  if(t==='porto'&&!coastal(M,c))return'Il porto va su una cella di costa';
  if(g.near[c])return'Troppo vicino a un altro edificio';
  if(P.gold<cost(P,t))return'Oro insufficiente ('+cost(P,t)+')';return null}
function build(g,p,c,t){const e=canBuild(g,p,c,t);if(e)return{ok:false,msg:e};const P=g.players[p];
  P.gold-=cost(P,t);place(g,c,t);P.nb[t]++;return{ok:true,msg:B[t].n+(t==='porto'||t==='forte'?' costruito':' costruita')}}
function place(g,c,t){const{M}=g,cx=c%M.W,cy=(c/M.W)|0;g.bld.set(c,t);
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const y=cy+dy;if(y>=0&&y<M.H)g.near[y*M.W+(cx+dx+M.W)%M.W]=1}
  if(COVER[t]){g.forts.push(c);const R=COVER[t][0];// celle protette: ricordano quale forte/capitale le copre (vale per chi possiede quell'edificio)
    for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){if(dx*dx+dy*dy>R*R)continue;const y=cy+dy;if(y<0||y>=M.H)continue;const n=y*M.W+(cx+dx+M.W)%M.W;
      if(g.fortOf[n]<0||t==='forte')g.fortOf[n]=c}}}
// moltiplicatore di difesa della cella c per il suo proprietario
function defMul(g,c){const f=g.fortOf[c];if(f<0)return 1;const o=g.owner[c];if(o<0||g.owner[f]!==o)return 1;const t=g.bld.get(f);return COVER[t]?COVER[t][1]:1}
// cerca una cella adatta per un edificio di un bot
function findSpot(g,P,t){const{M}=g,R=Math.sqrt(P.cells)*.7+4;
  if(t==='forte'){let i=0;for(const c of g.border[P.id]){if(++i>600)break;if(Math.random()<.8)continue;for(let k=0;k<12;k++){const x=c%M.W+Math.round((Math.random()*2-1)*6),y=((c/M.W)|0)+Math.round((Math.random()*2-1)*6);if(y<0||y>=M.H)continue;const n=y*M.W+((x%M.W)+M.W)%M.W;if(g.owner[n]===P.id&&!canBuild(g,P.id,n,t))return n}}}
  for(let i=0;i<250;i++){const x=Math.round(P.cx+(Math.random()*2-1)*R),y=Math.round(P.cy+(Math.random()*2-1)*R);if(y<0||y>=M.H)continue;
    const c=y*M.W+((x%M.W)+M.W)%M.W;if(g.owner[c]===P.id&&!canBuild(g,P.id,c,t))return c}
  if(t==='porto'){let i=0;for(const c of g.coast[P.id]){if(++i>400)break;if(Math.random()<.7)continue;if(!canBuild(g,P.id,c,t))return c}}
  return-1}
function econ(g){for(const P of g.players){if(!P.alive)continue;const n=P.nb;
    const fm=P.mods.some(m=>m.k==='food')?.4:1,ws=wsCount(g,P.id);
    const tk=tkCount(g,P.id),gi=5+P.cells*.02+n.citta*10+(n.capitale||0)*15+n.fabbrica*3-ws*WS.upkeep-tk*TK.upkeep,fi=(2+P.cells*.012+n.fattoria*25)*fm-P.troops*.0004,bi=n.fabbrica*12-P.troops*.0002;
    P.gold=Math.max(0,P.gold+gi);P.food=Math.max(0,P.food+fi);P.goods=Math.max(0,P.goods+bi);P.inc={g:gi,f:fi,b:bi};
    P.mult=(P.food>0||fi>=0?1.15:.7)*(P.goods>0||bi>=0?1.1:.9);
    if(!P.human&&g.t>=P.nextBuild){P.nextBuild=g.t+10+Math.random()*12;
      let t=fi<0||P.food<50?'fattoria':bi<0&&P.goods<80?'fabbrica':n.porto<1+n.citta/2&&Math.random()<.5?'porto':n.forte<n.citta&&Math.random()<.25?'forte':Math.random()<.6?'citta':TYPES[(Math.random()*4)|0];
      if(P.gold>=cost(P,t)){const c=findSpot(g,P,t);if(c>=0)build(g,P.id,c,t)}}
    for(const w of g.navy)if(w.o===P.id&&w.hp<WS.hp&&g.t-w.fire>6)w.hp=Math.min(WS.hp,w.hp+2);
    for(const k of g.tanks)if(k.o===P.id&&k.hp<TK.hp&&g.t-k.fire>6&&!k.path)k.hp=Math.min(TK.hp,k.hp+2);// riparazione lontano dagli scontri
    if(!P.human&&n.citta+n.capitale>0&&Math.random()<.02&&g.tanks.length<40&&tkCount(g,P.id)<Math.min(3,1+Math.floor(n.citta/3))&&P.gold>tkCost(g,P)*1.5&&P.troops>TK.troops*3){
      const cs=[];for(const[c,t]of g.bld)if((t==='citta'||t==='capitale')&&g.owner[c]===P.id)cs.push(c);if(cs.length)buyTank(g,P.id,cs[(Math.random()*cs.length)|0])}
    if(!P.human&&n.porto>0&&Math.random()<.015&&g.navy.length<40&&wsCount(g,P.id)<Math.min(3,1+Math.floor(n.porto/3))&&P.gold>wsCost(g,P)*1.5){
      const ports=[];for(const[c,t]of g.bld)if(t==='porto'&&g.owner[c]===P.id)ports.push(c);if(ports.length)buyWarship(g,P.id,ports[(Math.random()*ports.length)|0])}}}

// ---- commercio: navi tra porti dello stesso impero o di alleati ----
function seaPath(g,a,b){const k=a+'>'+b;if(g.paths.has(k))return g.paths.get(k);const{nb,country,ter}=g.M;
  const sea=c=>c>=0&&!country[c]&&ter[c]!==3,st=[];let goal=-1;
  for(let j=0;j<4;j++){const w=nb[a*4+j];if(sea(w))st.push(w);const x=nb[b*4+j];if(goal<0&&sea(x))goal=x}
  let path=st.length&&goal>=0?astar(g,st,goal,sea,40000):null;if(path)path.push(b);
  g.paths.set(k,path);return path}
function trade(g){if(g.ships.length>=50)return;const ports=[];for(const[c,t]of g.bld)if(t==='porto'&&g.owner[c]>=0)ports.push(c);
  let made=0,newPaths=0;
  for(const a of ports){if(made>=2||Math.random()>1/10)continue;const o=g.owner[a];
    const ax=a%g.M.W,ay=(a/g.M.W)|0;
    const ds=ports.filter(b=>{if(b===a||!isPartner(g,o,g.owner[b]))return false;let dx=Math.abs(b%g.M.W-ax);dx=Math.min(dx,g.M.W-dx);return dx+Math.abs(((b/g.M.W)|0)-ay)<TRADE_D});
    if(!ds.length)continue;const b=ds[(Math.random()*ds.length)|0],k=a+'>'+b;
    if(!g.paths.has(k)){if(newPaths>=1)continue;newPaths++}
    const path=seaPath(g,a,b);if(!path||path.length<4)continue;
    g.ships.push({from:a,to:b,o,hp:10,path,start:g.t,eta:g.t+path.length*.07,col:g.players[o].col});made++}}
function stepShips(g){for(const s of g.ships){if(s.sunk){s.done=true;continue}if(g.t<s.eta)continue;s.done=true;
    const a=g.owner[s.from],b=g.owner[s.to];if(!isPartner(g,a,b))continue;
    const v=Math.round(25+s.path.length*.4);earn(g,a,a===b?v*2:v,s.to);if(b!==a)earn(g,b,v,s.to)}
  g.ships=g.ships.filter(s=>!s.done)}

function earn(g,p,v,c,what='oro'){const P=g.players[p];if(what==='oro'&&P.mods.some(m=>m.k==='trade'))v*=2;if(what==='oro')P.gold+=v;else if(what==='cibo')P.food+=v;else P.goods+=v;
  if(P.human){g.floats.push({c,txt:'+'+v+' '+what,t:g.t});if(what==='oro')g.tradeLog.push([g.t,v])}}
// carovane: carri via terra tra edifici e città dello stesso impero o di partner commerciali
function landPath(g,a,b,o){const k=a+'>'+b,{M}=g,{nb,country,dist,par}=M,okc=c=>isPartner(g,o,g.owner[c]);
  const old=g.paths.get(k);if(old!==undefined){if(old===null||old.every(okc))return old}
  const path=astar(g,[a],b,x=>country[x]&&okc(x),20000);
  g.paths.set(k,path);return path}
function caravans(g){if(g.carts.length>=70)return;const{M}=g,blds=[],cities=[];
  for(const[c,t]of g.bld){if(g.owner[c]<0||t==='porto')continue;blds.push(c);if(t==='citta')cities.push(c)}
  let made=0,news=0;
  for(const a of blds){if(made>=3||Math.random()>1/14)continue;const o=g.owner[a],ax=a%M.W,ay=(a/M.W)|0;
    const ds=cities.filter(b=>{if(b===a||!isPartner(g,o,g.owner[b]))return false;let dx=Math.abs(b%M.W-ax);dx=Math.min(dx,M.W-dx);return dx+Math.abs(((b/M.W)|0)-ay)<170});
    if(!ds.length)continue;const b=ds[(Math.random()*ds.length)|0];if(!g.paths.has(a+'>'+b)){if(news>=1)continue;news++}
    const path=landPath(g,a,b,o);if(!path||path.length<5)continue;
    const kind={fattoria:'cibo',fabbrica:'beni',citta:'oro'}[g.bld.get(a)];
    g.carts.push({from:a,to:b,o,path,kind,start:g.t,eta:g.t+path.length*.1,col:g.players[o].col});made++}}
function stepCarts(g){for(const c of g.carts){const n=c.path.length,i=Math.min(n-1,Math.floor((g.t-c.start)/(c.eta-c.start)*(n-1)));
    if(!isPartner(g,c.o,g.owner[c.path[i]])){c.done=true;continue}// carro catturato o strada interrotta
    if(g.t<c.eta)continue;c.done=true;const b=g.owner[c.to];if(!isPartner(g,c.o,b))continue;
    const v=Math.round((c.kind==='oro'?15:c.kind==='cibo'?30:20)+n*(c.kind==='oro'?.3:.2));
    earn(g,b,v,c.to,c.kind);if(b!==c.o)earn(g,c.o,Math.round(v*.5),c.from,'oro')}
  g.carts=g.carts.filter(c=>!c.done)}
// ---- navi da guerra ----
const wsCap=P=>2+P.nb.porto*2;
const wsCount=(g,p)=>{let n=0;for(const w of g.navy)if(w.o===p)n++;return n};
const wsCost=(g,P)=>Math.round(WS.cost*WS.k**wsCount(g,P.id));
function buyWarship(g,p,port){const P=g.players[p],{M}=g;
  if(g.bld.get(port)!=='porto'||g.owner[port]!==p)return{ok:false,msg:'Serve un tuo porto'};
  if(wsCount(g,p)>=wsCap(P))return{ok:false,msg:'Limite raggiunto: ogni porto permette 2 navi in più ('+wsCap(P)+' max)'};
  const c=wsCost(g,P);if(P.gold<c)return{ok:false,msg:'Oro insufficiente ('+c+')'};
  let w=-1;for(let k=0;k<4;k++){const n=M.nb[port*4+k];if(n>=0&&!M.country[n]){w=n;break}}
  if(w<0)return{ok:false,msg:'Il porto non tocca il mare'};
  P.gold-=c;const s={id:++g.navyId,o:p,cell:w,hp:WS.hp,path:null,prog:0,next:0,tgt:-1,fire:-9};g.navy.push(s);
  return{ok:true,msg:'Nave da guerra varata',ship:s}}
// ricerca A* sulla griglia: va dritta verso la meta invece di esplorare tutto il mare
const HK=4194304;// 2^22 > numero di celle: nel mucchio salviamo priorità*HK+cella in un solo numero
function astar(g,starts,goal,pass,maxExp=50000){const M=g.M,{nb,stamp,par,W}=M,gs=M.gsc,gen=++M.gen;
  const gx=goal%W,gy=(goal/W)|0,hh=c=>{let dx=Math.abs(c%W-gx);dx=Math.min(dx,W-dx);return dx+Math.abs(((c/W)|0)-gy)};
  const hp=[];const push=v=>{hp.push(v);let i=hp.length-1;while(i>0){const p=(i-1)>>1;if(hp[p]<=v)break;hp[i]=hp[p];i=p}hp[i]=v};
  const pop=()=>{const top=hp[0],last=hp.pop();if(hp.length){let i=0;const n=hp.length;for(;;){const l=2*i+1,r=l+1;let m=last,mi=i;if(l<n&&hp[l]<m){m=hp[l];mi=l}if(r<n&&hp[r]<m){m=hp[r];mi=r}if(mi===i)break;hp[i]=hp[mi];i=mi}hp[i]=last}return top};
  for(const s of starts){if(stamp[s]===gen)continue;stamp[s]=gen;gs[s]=0;par[s]=-1;push(hh(s)*HK+s)}
  let exp=0;
  while(hp.length){const v=pop(),c=v%HK;if(Math.floor(v/HK)!==gs[c]+hh(c))continue;
    if(c===goal){const p=[];for(let w=c;w>=0;w=par[w])p.push(w);return p.reverse()}
    if(++exp>maxExp)break;const ng=gs[c]+1;
    for(let k=0;k<4;k++){const n=nb[c*4+k];if(n<0||!pass(n))continue;if(stamp[n]!==gen||ng<gs[n]){stamp[n]=gen;gs[n]=ng;par[n]=c;push((ng+hh(n))*HK+n)}}}
  return null}
// percorso sull'acqua per le navi da guerra
function waterPath(g,from,to,maxExp=60000){const{country}=g.M;if(country[to])return null;return astar(g,[from],to,n=>!country[n],maxExp)}
function orderShip(g,id,cell){const w=g.navy.find(x=>x.id===id);if(!w)return{ok:false,msg:'Nave non trovata'};
  if(g.M.country[cell])return{ok:false,msg:'Tocca il mare per muovere la nave'};
  const p=waterPath(g,w.cell,cell);if(!p)return{ok:false,msg:'Quel mare non è raggiungibile da qui'};
  w.path=p;w.prog=0;w.next=g.t+30;return{ok:true,msg:'Nave in movimento'}}
const along=(o,t)=>{const n=o.path.length;return o.path[Math.min(n-1,Math.max(0,Math.floor((t-o.start)/(o.eta-o.start)*(n-1))))]};
function stepNavy(g){const{M}=g,W=M.W,R2=WS.range*WS.range;
  const d2=(a,b)=>{let dx=Math.abs(a%W-b%W);dx=Math.min(dx,W-dx);const dy=((a/W)|0)-((b/W)|0);return dx*dx+dy*dy};
  for(const w of g.navy){if(w.hp<=0)continue;
    if(w.path){w.prog+=.1/WS.speed;const i=Math.min(w.path.length-1,Math.floor(w.prog));w.cell=w.path[i];if(i>=w.path.length-1)w.path=null}
    let best=null,bd=R2+1,kind=0,bc=-1;
    for(const e of g.navy){if(e===w||e.hp<=0||!hostile(g,w.o,e.o))continue;const d=d2(w.cell,e.cell);if(d<bd){bd=d;best=e;kind=3;bc=e.cell}}
    if(!best)for(const b of g.boats){if(b.sunk||!hostile(g,w.o,b.a))continue;const c=along(b,g.t),d=d2(w.cell,c);if(d<bd){bd=d;best=b;kind=2;bc=c}}
    if(!best)for(const e of g.tanks){if(e.hp<=0||!hostile(g,w.o,e.o))continue;const d=d2(w.cell,e.cell);if(d<bd){bd=d;best=e;kind=4;bc=e.cell}}
    if(!best)for(const s of g.ships){if(s.sunk||!hostile(g,w.o,s.o))continue;const c=along(s,g.t),d=d2(w.cell,c);if(d<bd){bd=d;best=s;kind=1;bc=c}}
    w.tgt=bc;if(!best)continue;w.fire=g.t;const A=g.players[w.o];
    if(kind===4){best.hp-=2;if(best.hp<=0){g.hits[key(w.o,best.o)]=g.t;unitNote(g,w.o,best.o,'carro armato')}}
    else if(kind===3){best.hp-=2.5;if(best.hp<=0){g.hits[key(w.o,best.o)]=g.t;navyNote(g,w.o,best.o,'nave da guerra')}}
    else if(kind===2){best.troops-=Math.max(20,best.troops*.07);if(best.troops<10){best.sunk=true;g.hits[key(w.o,best.a)]=g.t;navyNote(g,w.o,best.a,'flotta da sbarco')}}
    else{best.hp-=2.5;if(best.hp<=0){best.sunk=true;A.gold+=40;g.hits[key(w.o,best.o)]=g.t;navyNote(g,w.o,best.o,'nave mercantile')}}}
  g.navy=g.navy.filter(w=>w.hp>0)}
function navyNote(g,a,b,what){const A=g.players[a],Bp=g.players[b];
  if(A.human)g.events.push('Hai affondato una '+what+' di '+Bp.name);else if(Bp.human)g.events.push(A.name+' ha affondato una tua '+what+'!')}
// i bot pattugliano i propri porti e inseguono le navi ostili vicine
function navyAI(g){const{M}=g,W=M.W;let ports=null,searches=0;
  for(const w of g.navy){const P=g.players[w.o];if(P.human||g.t<w.next||w.path)continue;if(searches>=3)break;w.next=g.t+4+Math.random()*4;
    let tgt=-1,bd=45*45;
    const cand=[...g.navy.filter(e=>e.hp>0&&hostile(g,w.o,e.o)).map(e=>e.cell),...g.boats.filter(b=>!b.sunk&&hostile(g,w.o,b.a)).map(b=>along(b,g.t))];
    for(const c of cand){let dx=Math.abs(c%W-w.cell%W);dx=Math.min(dx,W-dx);const dy=((c/W)|0)-((w.cell/W)|0),d=dx*dx+dy*dy;if(d<bd){bd=d;tgt=c}}
    if(tgt<0){if(!ports){ports={};for(const[c,t]of g.bld)if(t==='porto'&&g.owner[c]>=0)(ports[g.owner[c]]||(ports[g.owner[c]]=[])).push(c)}
      const my=ports[w.o];if(!my)continue;const pc=my[(Math.random()*my.length)|0];
      for(let i=0;i<30;i++){const x=(pc%W+Math.round((Math.random()*2-1)*20)+W)%W,y=((pc/W)|0)+Math.round((Math.random()*2-1)*20);if(y<0||y>=M.H)continue;const c=y*W+x;if(!M.country[c]){tgt=c;break}}}
    if(tgt>=0){searches++;const p=waterPath(g,w.cell,tgt,6000);if(p){w.path=p;w.prog=0}}}}

// ---- carri armati ----
const tkCap=P=>2+P.nb.citta+2*(P.nb.capitale||0);
const tkCount=(g,p)=>{let n=0;for(const k of g.tanks)if(k.o===p)n++;return n};
const tkCost=(g,P)=>Math.round(TK.cost*TK.k**tkCount(g,P.id));
function buyTank(g,p,city){const P=g.players[p],t=g.bld.get(city);
  if((t!=='citta'&&t!=='capitale')||g.owner[city]!==p)return{ok:false,msg:'I carri si arruolano in una tua città o nella capitale'};
  if(tkCount(g,p)>=tkCap(P))return{ok:false,msg:'Limite di '+tkCap(P)+' carri: costruisci altre città'};
  const c=tkCost(g,P);if(P.gold<c)return{ok:false,msg:'Oro insufficiente ('+c+')'};
  if(P.troops<TK.troops*1.2)return{ok:false,msg:'Servono almeno '+Math.round(TK.troops*1.2)+' truppe'};
  P.gold-=c;P.troops-=TK.troops;const k={id:++g.navyId,o:p,cell:city,hp:TK.hp,path:null,prog:0,next:g.t+3,tgt:-1,fire:-9};g.tanks.push(k);
  return{ok:true,msg:'Carro armato pronto',tank:k}}
// un carro passa sulle terre tue, alleate, libere o nemiche (non su quelle di partner commerciali o in tregua)
const tkPass=(g,o)=>n=>{if(!g.M.country[n])return false;const w=g.owner[n];return w===o||w<0||isAlly(g,o,w)||hostile(g,o,w)};
function orderTank(g,id,cell){const k=g.tanks.find(x=>x.id===id);if(!k)return{ok:false,msg:'Carro non trovato'};
  if(!g.M.country[cell])return{ok:false,msg:'I carri vanno sulla terraferma'};
  const w=g.owner[cell];if(w>=0&&w!==k.o&&!isAlly(g,k.o,w)&&!hostile(g,k.o,w))return{ok:false,msg:truceLeft(g,k.o,w)?'Sei in tregua con '+g.players[w].name:'Hai un accordo commerciale con '+g.players[w].name+': annullalo prima'};
  const p=astar(g,[k.cell],cell,tkPass(g,k.o),40000);if(!p)return{ok:false,msg:'Il carro non può arrivare lì'};
  k.path=p;k.prog=0;k.next=g.t+30;const foe=p.some(c=>g.owner[c]!==k.o&&!isAlly(g,k.o,g.owner[c]));
  return{ok:true,msg:foe?'Carro in marcia: conquisterà le terre lungo la strada':'Carro in marcia'}}
// conquista della cella c da parte del carro (paga con le truppe del suo impero)
function tkTake(g,k,c){const A=g.players[k.o],o=g.owner[c];if(o===k.o||isAlly(g,k.o,o))return true;if(!g.M.country[c])return false;
  if(o>=0&&!hostile(g,k.o,o))return false;
  const D=o>=0?g.players[o]:null,den=D?D.troops/Math.max(1,D.cells):0;
  const cost=(D?(12+den*2)*.8*(D.human?(DIFF[A.diff]||DIFF.normale).defH:1)*defMul(g,c):6)*TER_COST[g.M.ter[c]];
  if(A.troops<cost)return false;A.troops-=cost;if(D){D.troops=Math.max(0,D.troops-den*.6);g.hits[key(k.o,o)]=g.t;dealBroken(g,k.o,o);D.lastAtk={id:k.o,t:g.t}}
  setOwner(g,c,k.o);if(D&&D.cells===0)kill(g,D,A);return true}
function stepTanks(g){const{M}=g,W=M.W,R2=TK.range*TK.range,F2=FORT_RANGE*FORT_RANGE;
  const d2=(a,b)=>{let dx=Math.abs(a%W-b%W);dx=Math.min(dx,W-dx);const dy=((a/W)|0)-((b/W)|0);return dx*dx+dy*dy};
  for(const k of g.tanks){if(k.hp<=0)continue;const A=g.players[k.o];
    if(k.path){const prev=Math.floor(k.prog);k.prog+=.1/TK.speed*(g.rail[k.cell]?3:1);/* sui binari va 3 volte più veloce */const i=Math.min(k.path.length-1,Math.floor(k.prog));
      for(let j=prev+1;j<=i;j++){const c=k.path[j];
        if(!tkTake(g,k,c)){k.path=null;if(A.human)g.events.push(A.troops<50?'Carro fermo: truppe finite':'Carro fermo: strada bloccata');break}
        k.cell=c;for(let q=0;q<4;q++){const n=M.nb[c*4+q];if(n>=0&&M.country[n]&&g.owner[n]!==k.o)tkTake(g,k,n)}}// apre un corridoio largo 3
      if(k.path&&i>=k.path.length-1)k.path=null}
    // duello con i carri nemici vicini
    let best=null,bd=R2+1;for(const e of g.tanks){if(e===k||e.hp<=0||!hostile(g,k.o,e.o))continue;const d=d2(k.cell,e.cell);if(d<bd){bd=d;best=e}}
    k.tgt=best?best.cell:-1;if(best){k.fire=g.t;best.hp-=3;if(best.hp<=0){g.hits[key(k.o,best.o)]=g.t;unitNote(g,k.o,best.o,'carro armato')}}}
  // i forti sparano a carri e navi nemiche nel loro raggio (griglia a caselle 16×16 per non confrontare tutto con tutto)
  if(g.fortGridN!==g.forts.length){g.fortGridN=g.forts.length;g.fortGrid=new Map();for(const f of g.forts){if(g.bld.get(f)!=='forte')continue;const k=((f/W)>>4)*1000+((f%W)>>4);(g.fortGrid.get(k)||g.fortGrid.set(k,[]).get(k)).push(f)}}
  const shots=new Map();
  for(const e of [...g.tanks,...g.navy]){if(e.hp<=0)continue;const bx=(e.cell%W)>>4,by=((e.cell/W)|0)>>4;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const fs=g.fortGrid.get((by+dy)*1000+((bx+dx+(W>>4)+1)%((W>>4)+1)));if(!fs)continue;
      for(const f of fs){const o=g.owner[f];if(o<0||!hostile(g,o,e.o))continue;const d=d2(f,e.cell);if(d>F2)continue;const s=shots.get(f);if(!s||d<s.d)shots.set(f,{d,e})}}}
  for(const[f,{e}]of shots){const o=g.owner[f];e.hp-=2;(g.fortFire||(g.fortFire={}))[f]={t:g.t,c:e.cell};if(e.hp<=0&&e.hp>-2)unitNote(g,o,e.o,g.navy.includes(e)?'nave da guerra':'carro armato')}
  g.tanks=g.tanks.filter(k=>k.hp>0&&g.players[k.o].alive)}
function unitNote(g,a,b,what){const A=g.players[a],Bp=g.players[b];const art=what==='carro armato'?'un':'una';
  if(A.human)g.events.push('Hai distrutto '+art+' '+what+' di '+Bp.name);else if(Bp.human)g.events.push(A.name+' ha distrutto '+art+(art==='un'?' tuo ':' tua ')+what+'!')}
// i carri dei bot puntano alla capitale o al centro del vicino ostile più debole
function tankAI(g){const{M}=g,W=M.W;let searches=0;// al massimo 2 ricerche di percorso al secondo: niente scatti
  for(const k of g.tanks){const P=g.players[k.o];if(P.human||k.path||g.t<k.next)continue;if(searches>=2)break;k.next=g.t+6+Math.random()*6;
    const d=DIFF[P.diff]||DIFF.normale;if(P.troops<maxT(P)*d.thr)continue;
    const s=neighbors(g,P.id);let tgt=null,best=1e18;
    for(const o of s.keys()){if(o<0||!hostile(g,P.id,o))continue;const Q=g.players[o];if(Q.human&&Math.random()>Math.min(1,g.t/d.aggrT))continue;
      const den=Q.troops/Math.max(1,Q.cells);if(den<best){best=den;tgt=Q}}
    if(!tgt)continue;let goal=-1;for(const[c,t]of g.bld)if(t==='capitale'&&g.owner[c]===tgt.id){goal=c;break}
    const dist=c=>{let dx=Math.abs(c%W-k.cell%W);dx=Math.min(dx,W-dx);return dx+Math.abs(((c/W)|0)-((k.cell/W)|0))};
    if(goal<0||dist(goal)>160){const c=Math.round(tgt.cy)*W+((Math.round(tgt.cx)%W)+W)%W;if(g.owner[c]===tgt.id&&dist(c)<=160)goal=c}
    if(goal<0)continue;searches++;const p=astar(g,[k.cell],goal,tkPass(g,P.id),12000);if(p){k.path=p;k.prog=0}}}

// ---- ferrovie: binari tra i tuoi edifici, treni visibili che portano merci ----
const RAIL={base:250,perCell:6,trainSpeed:.035,maxTrains:70};
const STATION=t=>t==='citta'||t==='capitale'||t==='fattoria'||t==='fabbrica'||t==='porto';
// progetto di una linea: percorso sul tuo territorio (o alleato); i tratti già costruiti non si pagano
function planRail(g,p,a,b){const{M}=g;if(a===b)return{ok:false,msg:'Scegli un edificio diverso'};
  for(const c of[a,b])if(g.owner[c]!==p||!STATION(g.bld.get(c)))return{ok:false,msg:'Collega due tuoi edifici: città, capitale, fattoria, fabbrica o porto'};
  const path=astar(g,[a],b,n=>M.country[n]&&(g.owner[n]===p||isAlly(g,p,g.owner[n])),g.players[p].human?250000:40000);
  if(!path)return{ok:false,msg:'Non c\'è un collegamento via terra sul tuo territorio'};
  let cost=RAIL.base;for(const c of path)if(!g.rail[c])cost+=RAIL.perCell*TER_COST[M.ter[c]];
  return{ok:true,path,cost:Math.round(cost)}}
function buildRail(g,p,a,b){const r=planRail(g,p,a,b);if(!r.ok)return r;const P=g.players[p];
  if(P.gold<r.cost)return{ok:false,msg:'Oro insufficiente ('+r.cost+')'};
  P.gold-=r.cost;for(const c of r.path)g.rail[c]=1;g.rails.push({a,b,path:r.path});g.railGen=(g.railGen||0)+1;
  return{ok:true,msg:'Ferrovia costruita: '+r.path.length+' tratti',cost:r.cost}}
function railPath(g,a,b,o){const k='r'+a+'>'+b,okc=c=>g.rail[c]&&isPartner(g,o,g.owner[c]),old=g.paths.get(k);
  if(old!==undefined&&old.gen===g.railGen&&(old.p===null||old.p.every(okc)))return old.p;
  const p=astar(g,[a],b,okc,30000);g.paths.set(k,{p,gen:g.railGen});return p}
function trains(g){if(g.trains.length>=RAIL.maxTrains||!g.rails.length)return;const{M}=g,W=M.W,st=[];
  for(const[c,t]of g.bld)if(g.rail[c]&&STATION(t)&&g.owner[c]>=0)st.push(c);
  let made=0,news=0;
  for(const a of st){if(made>=3||Math.random()>1/8)continue;const o=g.owner[a],ax=a%W,ay=(a/W)|0;
    const ds=st.filter(b=>{if(b===a||!isPartner(g,o,g.owner[b]))return false;let dx=Math.abs(b%W-ax);dx=Math.min(dx,W-dx);return dx+Math.abs(((b/W)|0)-ay)<400});
    if(!ds.length)continue;const b=ds[(Math.random()*ds.length)|0],k='r'+a+'>'+b;
    if(!g.paths.has(k)||g.paths.get(k).gen!==g.railGen){if(news>=2)continue;news++}
    const path=railPath(g,a,b,o);if(!path||path.length<4)continue;
    const kind={fattoria:'cibo',fabbrica:'beni',porto:'beni',citta:'oro',capitale:'oro'}[g.bld.get(a)];
    g.trains.push({from:a,to:b,o,path,kind,start:g.t,eta:g.t+path.length*RAIL.trainSpeed+.5,col:g.players[o].col});made++}}
function stepTrains(g){for(const tr of g.trains){const n=tr.path.length,i=Math.min(n-1,Math.floor((g.t-tr.start)/(tr.eta-tr.start)*(n-1)));
    if(!isPartner(g,tr.o,g.owner[tr.path[i]])){tr.done=true;continue}// linea tagliata dal nemico
    if(g.t<tr.eta)continue;tr.done=true;const b=g.owner[tr.to];if(!isPartner(g,tr.o,b))continue;
    const v=Math.round((tr.kind==='oro'?20:tr.kind==='cibo'?40:30)+n*(tr.kind==='oro'?.5:.4));
    earn(g,b,v,tr.to,tr.kind);if(b!==tr.o)earn(g,tr.o,Math.round(v*.5),tr.from,'oro')}
  g.trains=g.trains.filter(t=>!t.done)}
// i bot collegano la capitale ai loro edifici, una linea alla volta
function botRails(g,P){if(P.human||!P.alive||g.t<(P.nextRail||0))return;P.nextRail=g.t+35+Math.random()*30;
  if((P.railN||0)>=5)return;
  if(P.gold<1500)return;let cap=-1;const st=[];for(const[c,t]of g.bld)if(g.owner[c]===P.id&&STATION(t)){if(t==='capitale')cap=c;else if(!g.rail[c])st.push(c)}
  if(cap<0||!st.length)return;const W=g.M.W,d=c=>{let dx=Math.abs(c%W-cap%W);dx=Math.min(dx,W-dx);return dx+Math.abs(((c/W)|0)-((cap/W)|0))};
  st.sort((x,y)=>d(x)-d(y));const b=st[0];if(d(b)>220)return;const r=planRail(g,P.id,cap,b);if(r.ok&&r.cost<P.gold*.5&&buildRail(g,P.id,cap,b).ok)P.railN=(P.railN||0)+1}

// ---- eventi casuali ----
function fireEvent(g,P){const unhappy=P.food<=0||P.goods<=0,ws=g.ships.filter(s=>s.o===P.id&&!s.sunk);
  const pool=[['raccolto',3],['oro',3],['commercio',P.nb.porto>0?2:0],['volontari',2],['carestia',2],['epidemia',P.troops>5000?2:0],
    ['ribellione',P.cells>300?(unhappy?5:.7):0],['tempesta',ws.length?1.2:0]];
  let r=Math.random()*pool.reduce((a,x)=>a+x[1],0),k='oro';for(const[n,w]of pool){if((r-=w)<0){k=n;break}}
  let title,text,good=true;
  if(k==='raccolto'){const v=Math.round(300+P.cells*.4);P.food+=v;title='Raccolto abbondante';text=`I campi hanno reso più del previsto: +${v} cibo.`}
  else if(k==='oro'){const v=Math.round(800+P.cells*.25);P.gold+=v;title='Giacimento d\'oro';text=`Scoperta una nuova miniera: +${v} oro.`}
  else if(k==='commercio'){P.mods.push({k:'trade',until:g.t+120});title='Boom commerciale';text='Per 2 minuti navi e carri rendono il doppio dell\'oro.'}
  else if(k==='volontari'){const v=Math.round(maxT(P)*.12);P.troops+=v;title='Volontari';text=`Nuove reclute si uniscono al tuo esercito: +${v} truppe.`}
  else if(k==='carestia'){P.mods.push({k:'food',until:g.t+90});good=false;title='Carestia';text='Per 90 secondi le fattorie producono meno della metà. Tieni d\'occhio il cibo.'}
  else if(k==='epidemia'){const v=Math.round(P.troops*.12);P.troops-=v;good=false;title='Epidemia';text=`Una malattia colpisce l'esercito: −${v} truppe.`}
  else if(k==='tempesta'){let n=0;for(const s of ws)if(Math.random()<.5){s.sunk=true;n++}good=false;title='Tempesta in mare';text=n?`La tempesta ha affondato ${n} delle tue navi mercantili.`:'Le tue navi mercantili hanno superato la tempesta.'}
  else{const n=rebel(g,P);if(!n)return;good=false;title='Ribellione';text=`Una regione si è ribellata e ti ha lasciato: −${n} terre. Con cibo e beni sempre in positivo le ribellioni sono più rare.`}
  if(P.human)g.notices.push({title,text,good})}
function rebel(g,P){const{M}=g,bs=[...g.border[P.id]];if(!bs.length)return 0;const s0=bs[(Math.random()*bs.length)|0],max=Math.min(160,P.cells*.2);
  const q=[s0],seen=new Set(q);for(let i=0;i<q.length&&q.length<max;i++){for(let k=0;k<4;k++){const n=M.nb[q[i]*4+k];if(n>=0&&!seen.has(n)&&g.owner[n]===P.id){seen.add(n);q.push(n)}}}
  for(const c of q)setOwner(g,c,-1);P.troops*=1-q.length/Math.max(1,P.cells+q.length);return q.length}
function events(g){for(const P of g.players){if(!P.alive)continue;P.mods=P.mods.filter(m=>m.until>g.t);
    if(g.t>=P.nextEv){P.nextEv=g.t+(P.human?75:110)+Math.random()*75;fireEvent(g,P)}}}

// ---- proposte dei bot al giocatore ----
function offers(g){const H=g.players[0];if(!H||!H.alive)return;
  if(g.offer){if(g.t>g.offer.until){const r=answer(g,false);if(r)g.events.push(r)}return}
  if(g.t<g.nextOffer)return;g.nextOffer=g.t+45+Math.random()*50;
  const nbs=neighbors(g,0),cand=[];
  for(const P of g.players){if(P.human||!P.alive)continue;const k=key(0,P.id),near=nbs.has(P.id)||isPartner(g,0,P.id);if(!near&&Math.random()>.15)continue;
    const war=g.t-(g.hits[k]??-1e9)<45,ally=isAlly(g,0,P.id),partner=isPartner(g,0,P.id),tr=truceLeft(g,0,P.id)>0;
    if(war&&!tr&&P.troops<H.troops*1.1)cand.push(['pace',P,3]);
    if(!war&&nbs.has(P.id)&&!partner&&!tr&&P.troops>H.troops*2&&H.gold>300)cand.push(['tributo',P,1.2]);
    if(!war&&!ally&&g.leader!==0&&allyCount(g,P.id)<3&&allyCount(g,0)<3&&g.t-(g.hits[k]??-1e9)>120&&P.cells<H.cells*3)cand.push(['alleanza',P,1]);
    if(!war&&!partner)cand.push(['accordo',P,1.5]);
    if(!war&&partner&&H.inc.f<0&&P.food>400)cand.push(['vendeCibo',P,2]);
    if(!war&&partner&&H.inc.b<0&&P.goods>300)cand.push(['vendeBeni',P,1.5]);
    if(!war&&partner&&H.goods>400)cand.push(['compraBeni',P,1.5])}
  if(!cand.length)return;let r=Math.random()*cand.reduce((a,x)=>a+x[2],0),c=cand[0];for(const x of cand){if((r-=x[2])<0){c=x;break}}
  const[type,P]=c,o={type,from:P.id,until:g.t+30,amt:0,price:0};
  if(type==='pace')o.text=`${P.name} chiede un cessate il fuoco di 3 minuti.`;
  else if(type==='tributo'){o.amt=Math.round(Math.min(H.gold*.35,400+H.cells*.2));o.text=`${P.name} pretende ${o.amt} oro come tributo. Se rifiuti, ti attaccherà.`}
  else if(type==='alleanza')o.text=`${P.name} ti propone un'alleanza.`;
  else if(type==='accordo')o.text=`${P.name} ti propone un accordo commerciale: navi e carri tra voi.`;
  else if(type==='vendeCibo'){o.amt=300;o.price=450;o.text=`${P.name} ti vende 300 cibo per 450 oro (al mercato 600).`}
  else if(type==='vendeBeni'){o.amt=200;o.price=600;o.text=`${P.name} ti vende 200 beni per 600 oro (al mercato 800).`}
  else{o.amt=200;o.price=600;o.text=`${P.name} vuole comprare 200 beni per 600 oro (al mercato 440).`}
  g.offer=o}
function answer(g,yes){const o=g.offer;if(!o)return null;g.offer=null;const H=g.players[0],P=g.players[o.from];if(!P.alive)return null;const k=key(0,P.id);
  if(o.type==='tributo'){
    if(yes&&H.gold>=o.amt){H.gold-=o.amt;P.gold+=o.amt;setTruce(g,0,P.id,120);return`Hai pagato ${o.amt} oro a ${P.name}: pace per 2 minuti`}
    g.hits[k]=g.t;const r=launch(g,P.id,0,.6);if(!r.ok){const cs=[...g.coast[0]];if(cs.length)naval(g,P.id,cs[(Math.random()*cs.length)|0],.5)}return`${P.name} ti ha dichiarato guerra!`}
  if(!yes)return o.type==='pace'?`Hai rifiutato la pace con ${P.name}`:null;
  if(o.type==='pace'){setTruce(g,0,P.id,180);return`Cessate il fuoco con ${P.name} per 3 minuti`}
  if(o.type==='alleanza'){g.allies.add(k);g.deals.delete(k);return`Ora sei alleato di ${P.name}`}
  if(o.type==='accordo'){g.deals.add(k);return`Accordo commerciale con ${P.name} firmato`}
  if(o.type==='vendeCibo'||o.type==='vendeBeni'){const f=o.type==='vendeCibo'?'food':'goods';if(H.gold<o.price)return'Oro insufficiente: scambio annullato';
    H.gold-=o.price;P.gold+=o.price;H[f]+=o.amt;P[f]=Math.max(0,P[f]-o.amt);return`Scambio fatto con ${P.name}`}
  if(H.goods<o.amt)return'Non hai abbastanza beni: scambio annullato';H.goods-=o.amt;P.goods+=o.amt;H.gold+=o.price;return`Hai venduto ${o.amt} beni a ${P.name}`}

// centro di ogni impero (media circolare in orizzontale, perché la mappa gira su se stessa)
function centroids(g){const W=g.M.W;for(const p of g.players){if(p.cells<=0)continue;let a=Math.atan2(p.ss,p.sc);if(a<0)a+=2*Math.PI;p.cx=a/(2*Math.PI)*W;p.cy=p.sy/p.cells}}
function tick(g,dt){if(g.phase!=='play'||g.over)return;g.t+=dt;g.acc+=dt;
  for(const p of g.players)if(p.alive){const cap=maxT(p)*1.5;if(p.troops<cap)p.troops=Math.min(cap,p.troops+rate(p,p.human?1:(DIFF[p.diff]||DIFF.normale).grow)*dt)}
  while(g.acc>=.1){g.acc-=.1;stepAttacks(g);stepNavy(g);stepTanks(g);stepBoats(g);stepShips(g);stepCarts(g);stepTrains(g)}
  for(const p of g.players)if(!p.human&&p.alive&&g.t>=p.next){p.next=g.t+(DIFF[p.diff]||DIFF.normale).think*(.6+Math.random()*.8);botThink(g,p)}
  while(g.sec<=g.t){g.sec+=1;if(g.paths.size>2500){let n=g.paths.size-2000;for(const k of g.paths.keys()){g.paths.delete(k);if(--n<=0)break}}/* rotte in memoria: si tengono le più recenti */econ(g);trade(g);caravans(g);navyAI(g);tankAI(g);trains(g);for(const P of g.players)botRails(g,P);events(g);offers(g);while(g.capLost.length){const P=g.players[g.capLost.pop()];centroids(g);newCapital(g,P)}while(g.tradeLog.length&&g.t-g.tradeLog[0][0]>60)g.tradeLog.shift()}
  if(g.t-g.lastC>=.5){g.lastC=g.t;centroids(g)}
  if(g.t-g.lastD>=20){g.lastD=g.t;diplomacy(g)}
  g.floats=g.floats.filter(f=>g.t-f.t<2.5);
  const h=g.players[0];
  if(!h.alive)g.over='sconfitta';
  else if(!g.endless&&(h.cells>=g.M.land*.5||g.players.every(p=>p.human||!p.alive)))g.over='vittoria'}

// percorsi salvati come differenze tra celle vicine (molto più corti)
function rleCells(p){if(!p.length)return'';const out=[p[0]];for(let i=1;i<p.length;i++)out.push(p[i]-p[i-1]);return out.join(',')}
function unrleCells(s){if(!s)return[];const v=s.split(',').map(Number);for(let i=1;i<v.length;i++)v[i]+=v[i-1];return v}
function rle(arr){let s='';for(let i=0;i<arr.length;){const v=arr[i]+1;let n=1;while(i+n<arr.length&&arr[i+n]+1===v&&n<255)n++;s+=String.fromCharCode(v,n);i+=n}return btoa(s)}
const MAPV=5;// cambia quando cambia la mappa: i salvataggi vecchi non sono compatibili
function save(g){return JSON.stringify({v:2,mapV:MAPV,mapW:g.M.W,set:g.set,t:g.t,phase:g.phase,over:g.over,endless:!!g.endless,attacks:g.attacks.map(({a,t,troops})=>({a,t,troops})),boats:g.boats,
  bld:[...g.bld],allies:[...g.allies],deals:[...g.deals],truce:g.truce,nextOffer:g.nextOffer,navyId:g.navyId,
  navy:g.navy.map(({id,o,cell,hp})=>({id,o,cell,hp})),tanks:g.tanks.map(({id,o,cell,hp})=>({id,o,cell,hp})),rails:g.rails.map(r=>({a:r.a,b:r.b,p:rleCells(r.path)})),hits:g.hits,asked:g.asked,
  players:g.players.map(({cells,cx,cy,sc,ss,sy,...p})=>p),owner:rle(g.owner),date:Date.now()})}
function load(mapData,txt){const s=JSON.parse(txt);if(s.mapW!==mapData.W||s.mapV!==MAPV)throw new Error('vecchio');
  const M=makeMap(mapData,s.set.region),g=newGame(M,s.set);
  Object.assign(g,{endless:!!s.endless,t:s.t,sec:Math.ceil(s.t),lastC:s.t,lastD:s.t,phase:s.phase,over:s.over,attacks:s.attacks,boats:s.boats||[],
    allies:watchSet(g,new Set(s.allies)),deals:watchSet(g,new Set(s.deals||[])),truce:s.truce||{},nextOffer:s.nextOffer||s.t+60,navyId:s.navyId||0,
    rails:(s.rails||[]).map(r=>({a:r.a,b:r.b,path:unrleCells(r.p)})),
    navy:(s.navy||[]).map(w=>({...w,path:null,prog:0,next:0,tgt:-1,fire:-9})),tanks:(s.tanks||[]).map(k=>({...k,path:null,prog:0,next:s.t+3,tgt:-1,fire:-9})),hits:s.hits||{},asked:s.asked||{}});
  for(const[c,t]of s.bld)place(g,c,t);
  for(const r of g.rails)for(const c of r.path)g.rail[c]=1;
  for(const p of s.players){g.players.push({mods:[],nextEv:s.t+60,...p,cells:0,cx:0,cy:0,sc:0,ss:0,sy:0});g.border.push(new Set());g.coast.push(new Set())}
  const b=atob(s.owner);let k=0;for(let i=0;i<b.length;i+=2){const v=b.charCodeAt(i)-1,n=b.charCodeAt(i+1);g.owner.fill(v,k,k+n);k+=n}
  for(let c=0;c<M.N;c++)if(g.owner[c]>=0){const P=g.players[g.owner[c]],x=c%M.W;P.cells++;P.sc+=M.cosx[x];P.ss+=M.sinx[x];P.sy+=(c/M.W)|0;if(M.coast[c])g.coast[g.owner[c]].add(c)}
  for(let c=0;c<M.N;c++)upd(g,c);centroids(g);
  for(const P of g.players){P.nb.forte=P.nb.forte||0;P.nb.capitale=P.nb.capitale||0;if(P.alive&&!P.nb.capitale)newCapital(g,P)}// salvataggi di prima delle capitali
  return g}
return{RAIL,STATION,planRail,buildRail,TER_COST,TER_NAME,TK,FORT_RANGE,COVER,tkCap,tkCount,tkCost,buyTank,orderTank,defMul,WS,wsCap,wsCount,wsCost,buyWarship,orderShip,answer,truceLeft,hostile,along,PRICE,isPartner,proposeDeal,endDeal,market,B,TYPES,cost,canBuild,build,coastal,propose,breakAlly,isAlly,allyCount,reachable,TREGUA,naval,makeMap,newGame,start,canSpawn,launch,tick,neighbors,save,load,maxT,rate,DIFF};
})();
if(typeof module!=='undefined')module.exports=Logic;
