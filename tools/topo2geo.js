const t=require('./node_modules/world-atlas/countries-50m.json');const {feature}=require('topojson-client');
const fc=feature(t,t.objects.countries);require('fs').writeFileSync('countries.geojson',JSON.stringify(fc));console.log(fc.features.length);
