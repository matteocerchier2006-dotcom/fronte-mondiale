const L=require('../src/logic.js'),m=require('../src/map.json');
const M=L.makeMap(m,'mondo'),g=L.newGame(M,{bots:25,diff:'normale',start:'punto',region:'mondo'});
const it=M.byCountry[m.names.indexOf('Italia')+1];
// partenza su una costa italiana
let start=it.find(c=>L.coastal(M,c));L.start(g,start);
const H=g.players[0];H.gold=50000;
// porto sulla costa
let port=-1;for(let i=0;i<M.N&&port<0;i++)if(g.owner[i]===0&&!L.canBuild(g,0,i,'porto'))port=i;
console.log('porto',L.build(g,0,port,'porto').msg);
const r=L.buyWarship(g,0,port);console.log('nave',r.msg,L.wsCost(g,H));
// muovi la nave verso il largo
let sea=-1;const W=M.W;for(let r=12;r<40&&sea<0;r++)for(const c of [port+r,port-r,port+r*W,port-r*W])if(sea<0&&!M.country[c]&&M.ter[c]!==3&&L.orderShip(g,r?0:0,c).msg!=='x'){sea=c}
console.log('ordine',L.orderShip(g,r.ship.id,sea).msg);
// nemico: nave di un bot vicino, metti un bot ostile con nave
const B=g.players[1];const eid=++g.navyId;g.navy.push({id:eid,o:1,cell:sea+3,hp:100,path:null,prog:0,next:1e9,tgt:-1,fire:-9});
for(let i=0;i<200;i++)L.tick(g,.1);
console.log('dopo 20s navi:',g.navy.map(w=>w.o+':'+Math.round(w.hp)).join(' '),'eventi',g.events.slice(-3));
// eventi e proposte nel tempo
let notes=0,offs={};
for(let i=0;i<6000;i++){L.tick(g,.1);notes+=g.notices.length;g.notices.length=0;if(g.offer){offs[g.offer.type]=(offs[g.offer.type]||0)+1;L.answer(g,Math.random()<.5)}}
console.log('eventi visti',notes,'proposte',JSON.stringify(offs),'tregue',Object.keys(g.truce).length);
// terreno: costi
console.log('celle montagna',[...M.ter].filter(x=>x===1).length);
const sv=L.save(g),g2=L.load(m,sv);console.log('reload navi',g2.navy.length,g.navy.length,'truce',Object.keys(g2.truce).length, 'alive',g.players[0].alive);
