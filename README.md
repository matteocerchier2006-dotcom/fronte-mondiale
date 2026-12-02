# Fronte Mondiale

Gioco di strategia per telefono sulla mappa reale del mondo, ispirato a OpenFront ma con partite lunghe e salvataggi.

**Gioca:** https://matteocerchier2006-dotcom.github.io/fronte-mondiale/

Si può installare come app: su Android, dal menu del gioco, con "Installa come app"; su iPhone, da Safari, con Condividi → "Aggiungi alla schermata Home". Una volta aperto, funziona anche offline.

## Cosa c'è

- **Mappa reale**: stati, fiumi, laghi e deserti da Natural Earth; altitudini reali da ETOPO1. Pianure verdi, colline verde scuro, montagne grigie, vette e ghiacciai bianchi: più è alto, più l'attacco costa ed è lento.
- **Ferrovie**: colleghi i tuoi edifici con i binari. I treni portano oro, cibo e beni, e i carri armati sui binari corrono 3 volte più veloci.
- **Conquista**: ti espandi via terra, oppure via mare con barche che si vedono attraversare il mare.
- **Economia**: città, fattorie, fabbriche e porti producono oro, cibo e beni. Senza cibo o beni l'esercito cresce piano e scoppiano ribellioni.
- **Commercio**: navi mercantili e carri visibili tra i tuoi edifici e quelli dei partner. C'è anche un mercato per comprare e vendere.
- **Diplomazia**: alleanze, accordi commerciali e cessate il fuoco. Gli altri imperi ti fanno proposte (pace, alleanze, scambi, tributi) e tu hai 30 secondi per rispondere.
- **Capitale**: ogni impero ha una capitale che dà oro, truppe e difesa. Se cade, il proprietario perde truppe e oro e la capitale si sposta; chi la conquista fa bottino.
- **Forti**: raddoppiano la difesa in un raggio di 8 celle e sparano a carri e navi nemiche.
- **Carri armati**: si arruolano nelle città. Li mandi dove vuoi e conquistano le terre lungo la strada, pagando con le tue truppe. Combattono i carri nemici.
- **Flotta**: navi da guerra varate dai porti. Le comandi toccandole; affondano navi, sbarchi e carri sulla costa.
- **Pausa**: ferma il tempo, ma puoi continuare a guardare, costruire e dare ordini.
- **Eventi casuali**: raccolti, carestie, giacimenti d'oro, epidemie, tempeste, ribellioni.
- **Partite su misura**: mappe Mondo, Europa, Africa, Americhe e Asia; da 2 a 60 avversari; 3 difficoltà; partenza da un punto o da uno stato intero.
- **Salvataggi**: uno automatico ogni 30 secondi e quando chiudi l'app, più 3 slot manuali. Restano nel browser del dispositivo.

## Struttura

| Percorso | Cosa contiene |
|---|---|
| `index.html`, `sw.js`, `manifest.webmanifest`, `icons/`, `fonts/` | Il gioco pubblicato, generato da `src/` |
| `src/index.src.html` | Interfaccia: disegno della mappa, comandi, pannelli |
| `src/logic.js` | Regole del gioco, senza interfaccia: si può provare anche con Node |
| `src/map.json` | Mappa rasterizzata (stati e terreno, codifica RLE) |
| `src/build.js` | Unisce tutto in un file solo |
| `tools/` | Script per rigenerare mappa e icone |
| `test/` | Simulazioni automatiche |

## Comandi

```bash
npm install          # solo la prima volta
npm run build        # rigenera index.html, sw.js e manifest alla radice
npm test             # simulazioni: navi, eventi, proposte, salvataggi, tutte le mappe
```

Per rigenerare la mappa servono Python 3 con Pillow e numpy, più i dati Natural Earth in `ne/`:
`node tools/topo2geo.js && python3 tools/raster.py && python3 tools/translate.py`.

Dati geografici: [Natural Earth](https://www.naturalearthdata.com/), di pubblico dominio.
Altitudini: ETOPO1 (NOAA, pubblico dominio) nella griglia a 10 minuti d'arco di [Fatiando a Terra](https://github.com/fatiando-data/earth-topography-10arcmin), licenza CC-BY 4.0. Per rigenerare il terreno serve `dem/topo.nc` da quel repository, più i pacchetti Python h5py e scipy.
