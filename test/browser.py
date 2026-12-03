# Prova nel browser dei bug segnalati (richiede playwright).
# Uso: DEBUG=1 OUT=/tmp/debug.html node src/build.js && python3 test/browser.py /tmp/debug.html
# prova mirata dei bug segnalati
import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();pg=await b.new_page(viewport={'width':390,'height':800},device_scale_factor=2,has_touch=True)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('file://'+sys.argv[1]+'');await pg.wait_for_timeout(400)
        await pg.click('#mNew');await pg.click('#segStart button:nth-child(2)');await pg.click('#sGo');await pg.wait_for_timeout(300)
        await pg.mouse.click(125,360);await pg.click('#go');await pg.wait_for_timeout(300)
        ev=lambda js:pg.evaluate(js)
        cap=await ev("(()=>{const g=__fm.g();g.players[0].gold=50000;g.players[0].troops=90000;for(const[c,t]of g.bld)if(t==='capitale'&&g.owner[c]===0)return __fm.toScreen(c)})()")
        a=await ev("document.getElementById('sTi').firstChild.textContent");await pg.wait_for_timeout(1500);b2=await ev("document.getElementById('sTi').firstChild.textContent")
        print('0) la barra in alto si aggiorna:',a!=b2)
        # 1) toast sopra la mappa: il tocco deve passare
        await ev("document.getElementById('toast').textContent='messaggio di prova';document.getElementById('toast').classList.add('on')")
        tb=await pg.evaluate("(()=>{const r=document.getElementById('toast').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        await pg.mouse.click(tb[0],tb[1]);await pg.wait_for_timeout(200)
        print('1) tocco sotto un messaggio arriva alla mappa:',await ev("document.querySelector('#act .sh-h b')?.textContent||'(nessun pannello)'"))
        # 2) tocco sull'icona ma fuori dalla casella: deve aprire la capitale
        await pg.mouse.click(cap[0]+7,cap[1]-7);await pg.wait_for_timeout(200)
        t2=await ev("document.querySelector('#act .sh-h b')?.textContent");print('2) tocco sul bordo icona:',t2)
        # 3) arruola dal pannello in basso, poi la capitale si apre ancora toccandola
        await ev("(()=>{const h=__fm.g().players[0];h.goods=5000;h.troops=1000})()")
        await pg.click('#act button[data-a="close"]');await pg.wait_for_timeout(200)
        t0=await ev("__fm.g().players[0].troops");await pg.click('#act button[data-a="rec"]');await pg.wait_for_timeout(200)
        print('3a) arruola aumenta le truppe:',await ev("__fm.g().players[0].troops")>t0)
        await pg.mouse.click(cap[0],cap[1]);await pg.wait_for_timeout(200)
        print('3b) poi tocco la capitale:',await ev("document.querySelector('#act .sh-h b')?.textContent"))
        await pg.click('#act button[data-a="up"]');await pg.wait_for_timeout(200)
        print('3c) migliora la capitale:',await ev("document.querySelector('#act .sh-h b')?.textContent"))
        # 4) proposta: pausa automatica e ripartenza dopo la risposta
        await ev("(()=>{const g=__fm.g();g.offer={type:'accordo',from:1,until:g.t+30,text:'prova'}})()");await pg.wait_for_timeout(500)
        t0=await ev("__fm.g().t");await pg.wait_for_timeout(1000);t1=await ev("__fm.g().t")
        print('4a) tempo fermo durante la proposta:',round(t1-t0,2)==0,'| scritta:',await pg.inner_text('#pauseTag'))
        await pg.click('#offer button[data-y="0"]');await pg.wait_for_timeout(800)
        t2=await ev("__fm.g().t");await pg.wait_for_timeout(600);t3=await ev("__fm.g().t");print('4b) riparte dopo la risposta:',t3>t2)
        # 5) ferrovia: modalità annullata toccando altrove
        await pg.mouse.click(cap[0],cap[1]);await pg.wait_for_timeout(200);await pg.click('#act button[data-a="rail"]');await pg.wait_for_timeout(200)
        await pg.mouse.click(20,700 if False else 300);await pg.wait_for_timeout(200)
        print('5) tocco fuori da un edificio, pannello:',await ev("document.querySelector('#act').textContent.slice(0,60)"))
        print('errors',errs);await b.close()
asyncio.run(main())
