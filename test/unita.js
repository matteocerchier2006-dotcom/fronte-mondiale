// prova capitale, forti e carri armati
const L=require('../src/logic.js'),m=require('../src/map.json'),assert=require('assert');
const M=L.makeMap(m,'europa'),g=L.newGame(M,{bots:12,diff:'normale',start:'stato',region:'europa'});
const W=M.W,H=M.H,cell=(lon,lat)=>Math.round((84-lat)/142*H)*W+Math.round((lon+180)/360*W);
L.start(g,cell(12,43));const h=g.players[0];
const cap=[...g.bld].filter(([c,t])=>t==='capitale');
console.log('capitali',cap.length,'giocatori',g.players.length,'tua capitale',h.nb.capitale);
assert.strictEqual(cap.length,g.players.length);
h.gold=1e5;h.troops=2e5;
// città, carro armato
let city=-1;for(let c=0;c<M.N&&city<0;c++)if(g.owner[c]===0&&!L.canBuild(g,0,c,'citta'))city=c;
console.log('città',L.build(g,0,city,'citta').msg);
const r=L.buyTank(g,0,city);console.log('carro',r.msg,'costo',L.tkCost(g,h),'max',L.tkCap(h));
// manda il carro verso il nemico confinante più vicino (la sua capitale)
const nb=[...L.neighbors(g,0,true).keys()].filter(o=>o>0);const foe=g.players[nb[0]];
const foeCap=[...g.bld].find(([c,t])=>t==='capitale'&&g.owner[c]===foe.id)[0];
console.log('ordine',L.orderTank(g,r.tank.id,foeCap).msg,'verso',foe.name,'lunghezza',r.tank.path&&r.tank.path.length);
const before=h.cells;for(let i=0;i<300;i++)L.tick(g,.1);
console.log('celle conquistate dal carro',h.cells-before,'capitale nemica di',g.players[g.owner[foeCap]].name,'tipo ora',g.bld.get(foeCap),'capitale nemica nuova',foe.nb.capitale,'eventi',g.events.slice(-3));
// forte: difesa
let f=-1;for(const c of g.border[0]){if(!L.canBuild(g,0,c,'forte')){f=c;break}}
console.log('forte',L.build(g,0,f,'forte').msg,'difesa cella',L.defMul(g,f));
// carro nemico contro il forte
const e=g.players.find(p=>!p.human&&p.alive&&L.hostile(g,0,p.id));
g.tanks.push({id:999,o:e.id,cell:f,hp:100,path:null,prog:0,next:1e9,tgt:-1,fire:-9});
for(let i=0;i<60;i++)L.tick(g,.1);console.log('carro nemico sotto il forte: vivo?',g.tanks.some(k=>k.id===999));
// salvataggio
const g2=L.load(m,L.save(g));console.log('ricarica: carri',g2.tanks.length,'==',g.tanks.length,'forti',g2.forts.length,'capitale',g2.players[0].nb.capitale);
