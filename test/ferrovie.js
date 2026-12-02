// prova la rete ferroviaria
const L=require('../src/logic.js'),m=require('../src/map.json'),assert=require('assert');
const M=L.makeMap(m,'europa'),g=L.newGame(M,{bots:10,diff:'normale',start:'stato',region:'europa'});
const W=M.W,H=M.H,cell=(lon,lat)=>Math.round((84-lat)/142*H)*W+Math.round((lon+180)/360*W);
L.start(g,cell(12,43));const h=g.players[0];h.gold=1e5;
const cap=[...g.bld].find(([c,t])=>t==='capitale'&&g.owner[c]===0)[0];
// una città lontana dalla capitale
let far=-1,bd=0;for(let c=0;c<M.N;c++){if(g.owner[c]!==0||L.canBuild(g,0,c,'citta'))continue;const d=Math.abs(c%W-cap%W)+Math.abs(((c/W)|0)-((cap/W)|0));if(d>bd){bd=d;far=c}}
console.log('città',L.build(g,0,far,'citta').msg,'distanza',bd);
const p=L.planRail(g,0,cap,far);console.log('progetto',p.ok,p.path&&p.path.length,'tratti, costo',p.cost);
const r=L.buildRail(g,0,cap,far);console.log(r.msg,'oro speso',r.cost);
const p2=L.planRail(g,0,far,cap);console.log('seconda linea sullo stesso percorso costa',p2.cost,'(solo la base)');
let maxT=0,gold0=h.gold;for(let i=0;i<1200;i++){L.tick(g,.1);maxT=Math.max(maxT,g.trains.filter(t=>t.o===0).length)}
console.log('treni tuoi contemporanei (max)',maxT,'linee dei bot',g.rails.length-1);
const g2=L.load(m,L.save(g));console.log('ricarica: linee',g2.rails.length,'==',g.rails.length,'binari',g2.rail.reduce((a,b)=>a+b,0),'==',g.rail.reduce((a,b)=>a+b,0));
