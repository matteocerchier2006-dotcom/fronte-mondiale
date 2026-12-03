// giocatore "economico": si espande, costruisce, migliora, firma accordi, arruola; misura entrate, veicoli e vittoria economica
const L=require('../src/logic.js'),m=require('../src/map.json');
const diff=process.argv[2]||'normale',region=process.argv[3]||'mondo';
const M=L.makeMap(m,region),g=L.newGame(M,{bots:region==='mondo'?30:12,diff,start:'punto',region});
const it=M.byCountry[m.names.indexOf(region==='mondo'||region==='europa'?'Italia':'Egitto')+1];L.start(g,it[Math.floor(it.length/2)]);
const h=g.players[0],W=M.W;let foreign=0,tot=0,won=null,maxInc=0;
const spot=t=>{for(let i=0;i<4000;i++){const c=(Math.random()*M.N)|0;if(g.owner[c]===0&&!L.canBuild(g,0,c,t))return c}return-1};
for(let s=0;s<(+process.argv[4]||36000)&&!g.over;s++){L.tick(g,.1);
  if(g.offer)L.answer(g,g.offer.type!=='tributo'||h.gold>g.offer.amt);
  for(const c of g.carts)if(c.start===g.t&&c.o===0){tot++;if(g.owner[c.to]!==0)foreign++}
  if(s%20===0&&h.troops>L.maxT(h)*.45){const n=L.neighbors(g,0);for(const o of n.keys())if(o>=0&&!L.hostile(g,0,o))n.delete(o);
    const t=n.has(-1)?-1:[...n.keys()].sort((a,b)=>g.players[a].troops/g.players[a].cells-g.players[b].troops/g.players[b].cells)[0];if(t!==undefined)L.launch(g,0,t,.3)}
  if(s%100===0){// economia: prima ciò che manca, poi città/miniere, poi miglioramenti
    const need=h.inc.f<0?'fattoria':h.inc.b<5?'fabbrica':['citta','miniera','fattoria','fabbrica','porto'][(s/100)%5];
    if(h.gold>L.cost(h,need)){const c=spot(need);if(c>=0)L.build(g,0,c,need)}
    else if(h.gold>2000){for(const[c,t]of g.bld)if(g.owner[c]===0&&t!=='forte'&&L.lvl(g,c)<3&&L.upCost(g,c)<h.gold*.7){L.upgrade(g,0,c);break}}
    for(const o of L.neighbors(g,0).keys())if(o>0&&!L.isPartner(g,0,o))L.proposeDeal(g,0,o);
    if(h.troops<L.maxT(h)*.3&&h.gold>3000)L.recruit(g,0,L.maxT(h)*.2)}
  maxInc=Math.max(maxInc,h.inc.g);
  if(s%3000===0)console.log('min',String(Math.round(g.t/60)).padStart(2),'oro/s',Math.round(h.inc.g),'/',L.ecoWin(g),'cibo/s',Math.round(h.inc.f),'beni/s',Math.round(h.inc.b),'terre %',(h.cells/M.land*100).toFixed(1),
    'truppe',Math.round(h.troops),'edifici',Object.values(h.nb).reduce((a,b)=>a+b),'veicoli in giro',g.carts.length,'(tuoi',g.carts.filter(c=>c.o===0).length+')','attacchi contro di te',g.attacks.filter(a=>a.t===0).length,'accordi',[...g.deals].filter(k=>k.split('-').includes('0')).length)}
console.log('fine',g.over,g.winKind||'','a',Math.round(g.t/60),'min · veicoli tuoi partiti',tot,'di cui verso l\'estero',foreign,'· entrate max',Math.round(maxInc));
