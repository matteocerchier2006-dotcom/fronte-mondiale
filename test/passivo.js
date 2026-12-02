// quanto resiste un giocatore che non fa nulla, e uno che gioca in modo semplice, per ogni difficoltà
const L=require('../src/logic.js'),m=require('../src/map.json');
for(const diff of ['facile','normale','difficile'])for(const mode of ['passivo']){const res=[];
  for(let run=0;run<3;run++){const M=L.makeMap(m,'mondo'),g=L.newGame(M,{bots:30,diff,start:'punto',region:'mondo'});
    L.start(g,M.byCountry[m.names.indexOf('Italia')+1][150+run*300]);
    for(let s=0;s<14400&&!g.over;s++){L.tick(g,.1);if(g.offer)L.answer(g,g.offer.type!=='tributo'||true);
      const h=g.players[0];if(mode==='semplice'&&s%20===0&&h.troops>L.maxT(h)*.45){const n=L.neighbors(g,0);
        for(const o of n.keys())if(!L.hostile(g,0,o)&&o>=0)n.delete(o);
        const t=n.has(-1)?-1:[...n.keys()].sort((a,b)=>g.players[a].troops/g.players[a].cells-g.players[b].troops/g.players[b].cells)[0];if(t!==undefined)L.launch(g,0,t,.3)}
      if(mode==='semplice'&&s%300===0)for(const t of['fattoria','citta','fabbrica'])if(h.gold>L.cost(h,t)*1.2){for(let i=0;i<4000;i++){const c=(Math.random()*M.N)|0;if(!L.canBuild(g,0,c,t)){L.build(g,0,c,t);break}}}}
    res.push(g.over?g.over+' '+Math.round(g.t/60)+'min':'in gioco 24min '+(g.players[0].cells/M.land*100).toFixed(1)+'%')}
  console.log(diff.padEnd(10),mode.padEnd(9),res.join(' | '))}
