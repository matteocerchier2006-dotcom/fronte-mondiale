// prova capitale, forti, livelli, miniere, arruolamento e salvataggi
const L=require('../src/logic.js'),m=require('../src/map.json'),assert=require('assert');
const M=L.makeMap(m,'europa'),g=L.newGame(M,{bots:12,diff:'normale',start:'stato',region:'europa'});
const W=M.W,H=M.H,cell=(lon,lat)=>Math.round((84-lat)/142*H)*W+Math.round((lon+180)/360*W);
L.start(g,cell(12,43));const h=g.players[0];
assert.strictEqual([...g.bld].filter(([c,t])=>t==='capitale').length,g.players.length);
h.gold=1e5;h.goods=5000;
const spot=(t,f)=>{for(let c=0;c<M.N;c++)if(g.owner[c]===0&&!L.canBuild(g,0,c,t)&&(!f||f(c)))return c;return-1};
// miniera: solo su colline/montagne
const plain=spot('citta',c=>M.ter[c]===0);console.log('miniera in pianura:',L.canBuild(g,0,plain,'miniera'));
const mc=spot('miniera');console.log('miniera:',L.build(g,0,mc,'miniera').msg,'terreno',L.TER_NAME[M.ter[mc]]);
// città e livelli
const city=spot('citta');L.build(g,0,city,'citta');
for(let i=0;i<3;i++)console.log('migliora città:',L.upgrade(g,0,city).msg);
assert.strictEqual(L.lvl(g,city),3);
L.tick(g,1.1);console.log('entrate oro/s',Math.round(h.inc.g),'città (livelli)',h.eco.city,'miniere',h.eco.mine,'truppe max',Math.round(L.maxT(h)));
// arruolamento
const t0=h.troops,r=L.recruit(g,0,10000);console.log('arruola:',r.msg,'oro',Math.round(h.gold),'beni',Math.round(h.goods));assert(h.troops>t0);
// forte contro una nave nemica
let f=-1;for(const c of g.coast[0]){if(!L.canBuild(g,0,c,'forte')){f=c;break}}
if(f>=0){console.log('forte',L.build(g,0,f,'forte').msg,'difesa',L.defMul(g,f));
  let sea=-1;for(let k=0;k<4;k++){const n=M.nb[f*4+k];if(n>=0&&!M.country[n])sea=n}
  const e=g.players.find(p=>!p.human&&p.alive&&L.hostile(g,0,p.id));g.navy.push({id:999,o:e.id,cell:sea,hp:100,path:null,prog:0,next:1e9,tgt:-1,fire:-9});
  for(let i=0;i<60;i++)L.tick(g,.1);console.log('nave nemica sotto il forte: viva?',g.navy.some(k=>k.id===999))}
// salvataggio
const g2=L.load(m,L.save(g));assert.strictEqual(L.lvl(g2,city),3);console.log('ricarica: livello città',L.lvl(g2,city),'capitale',g2.players[0].nb.capitale,'miniere',g2.players[0].nb.miniera);
console.log('OK');
