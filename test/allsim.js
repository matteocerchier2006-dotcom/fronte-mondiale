// prova tutte le combinazioni mappa / partenza / difficoltà cercando errori e stalli
const L=require('../src/logic.js'),m=require('../src/map.json');
for(const region of ['mondo','europa','africa','americhe','asia'])for(const start of ['punto','stato'])for(const diff of ['facile','difficile']){
  const M=L.makeMap(m,region),g=L.newGame(M,{bots:region==='mondo'?40:15,diff,start,region});
  const lands=[];for(let c=0;c<M.N;c+=7)if(M.country[c])lands.push(c);
  let c0;do{c0=lands[(Math.random()*lands.length)|0]}while(!L.canSpawn(g,c0));
  L.start(g,c0);const t0=Date.now();let off=0,ev=0;
  try{for(let s=0;s<3000&&!g.over;s++){L.tick(g,.1);if(g.offer){off++;L.answer(g,Math.random()<.5)}ev+=g.notices.length;g.notices.length=0;
      const h=g.players[0];if(s%25===0&&h.alive&&h.troops>L.maxT(h)*.3){const n=L.neighbors(g,0);const t=n.has(-1)?-1:[...n.keys()].find(o=>L.hostile(g,0,o));if(t!==undefined)L.launch(g,0,t,.3);else L.naval(g,0,-1,.3)}}
    const sv=L.save(g),g2=L.load(m,sv);
    console.log(region.padEnd(8),start.padEnd(5),diff.padEnd(9),'esito',String(g.over).padEnd(9),'tu',g.players[0].cells,'vivi',g.players.filter(p=>p.alive).length,'navi',g.navy.length,'carri',g.tanks.length,'forti',[...g.bld.values()].filter(t=>t==='forte').length,'proposte',off,'eventi',ev,'ms/tick',((Date.now()-t0)/3000).toFixed(2),'reload',g2.players.length===g.players.length)}
  catch(e){console.log('ERRORE',region,start,diff,e.stack.split('\n').slice(0,3).join(' | '))}}
