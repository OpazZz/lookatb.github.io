const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:2}).format(Number(n)||0);
const pct = n => `${(Number(n)||0).toFixed(2).replace('.',',')} %`;
const defaults = {initial:100,monthly:25,years:10,fee:1,rate:7,dividend:2,tax:31.4,stepup:0,frequency:'monthly',wrapper:'cto',dividendMode:'reinvest'};
const defaultWatch = [
 {symbol:'AAPL',name:'Apple',type:'Action',price:null,change:null},{symbol:'NVDA',name:'NVIDIA',type:'Action',price:null,change:null},
 {symbol:'VWCE',name:'Vanguard FTSE All-World',type:'ETF',price:null,change:null},{symbol:'CW8',name:'Amundi MSCI World',type:'ETF',price:null,change:null},
 {symbol:'BTC/USD',name:'Bitcoin',type:'Crypto',price:null,change:null},{symbol:'ETH/USD',name:'Ethereum',type:'Crypto',price:null,change:null},
 {symbol:'SPY',name:'SPDR S&P 500',type:'ETF',price:null,change:null},{symbol:'MC.PA',name:'LVMH',type:'Action',price:null,change:null}
];
let settings = {...defaults,...JSON.parse(localStorage.getItem('bp-settings')||'{}')};
let watch = JSON.parse(localStorage.getItem('bp-watch')||'null') || defaultWatch;
let holdings = JSON.parse(localStorage.getItem('bp-holdings')||'[]');
let apiKey = localStorage.getItem('bp-api-key') || '';
let latestSimulation;

function readSettings(){
 const out={}; Object.keys(defaults).forEach(k=>{const el=$(k); if(el) out[k]=['frequency','wrapper','dividendMode'].includes(k)?el.value:Number(el.value||0)});
 return out;
}
function fillSettings(){
 Object.entries(settings).forEach(([k,v])=>{if($(k)) $(k).value=v});
 if($('api-key')) $('api-key').value=apiKey;
}
function simulate(overrides={}){
 const p={...settings,...overrides};
 const months=Math.max(1,Math.min(720,Math.round(Number(p.years)*12)));
 const initial=Math.max(0,Number(p.initial)||0), monthly=Math.max(0,Number(p.monthly)||0), fee=Math.max(0,Number(p.fee)||0);
 const rate=Number(p.rate)/100, div=Number(p.dividend)/100, tax=Math.max(0,Math.min(100,Number(p.tax)))/100;
 const interval=p.frequency==='quarterly'?3:p.frequency==='yearly'?12:1;
 const priceMonthly=Math.pow(1+rate,1/12)-1;
 let unitsValue=0,cash=0,reserve=initial,paid=initial,fees=0,divNetTotal=0,orders=0,yearRows=[];
 const buy=()=>{if(reserve<=0)return; const cost=Math.min(fee,reserve); const invested=reserve-cost; fees+=cost; unitsValue+=invested; reserve=0; orders++;};
 // Le capital initial est investi dès le départ.
 if(reserve>0) buy();
 for(let m=1;m<=months;m++){
   let contribution=monthly*Math.pow(1+Math.max(0,Number(p.stepup))/100,Math.floor((m-1)/12));
   reserve+=contribution; paid+=contribution;
   if(m%interval===0) buy();
   unitsValue*=1+priceMonthly;
   const grossDividend=unitsValue*(Math.pow(1+div,1/12)-1);
   const netDividend=grossDividend*(1-tax);
   divNetTotal+=netDividend;
   if(p.dividendMode==='reinvest') unitsValue+=netDividend; else cash+=netDividend;
   if(m%12===0 || m===months){
     yearRows.push({year:Math.ceil(m/12),paid,fees,unitsValue,cash:cash+reserve,divNetTotal,total:unitsValue+cash+reserve});
   }
 }
 const total=unitsValue+cash+reserve, gain=total-paid;
 return {total,paid,fees,unitsValue,cash,divNetTotal,gain,orders,returnPct:paid?gain/paid*100:0,rows:yearRows};
}
function drawChart(canvasId,rows){
 const c=$(canvasId); if(!c)return; const ctx=c.getContext('2d'),dpr=window.devicePixelRatio||1,w=c.clientWidth,h=250;
 c.width=w*dpr;c.height=h*dpr;ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
 const vals=rows.map(r=>r.total),paid=rows.map(r=>r.paid),max=Math.max(1,...vals,...paid)*1.12,min=0;
 const left=8,right=8,top=15,bottom=25,plotW=w-left-right,plotH=h-top-bottom;
 ctx.font='10px DM Sans';ctx.fillStyle='#8092aa';ctx.strokeStyle='#26374f';ctx.lineWidth=1;
 for(let i=0;i<4;i++){let y=top+i*plotH/3;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w-right,y);ctx.stroke();}
 function line(data,color,dash=[]){if(!data.length)return;ctx.beginPath();data.forEach((v,i)=>{let x=left+(data.length===1?0:i/(data.length-1))*plotW,y=top+plotH-(v-min)/(max-min)*plotH;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);}
 line(paid,'#64758d',[5,4]);line(vals,'#65aaff');
 if(rows.length){ctx.fillStyle='#8092aa';ctx.fillText('Année 1',left,h-5);ctx.fillText(`Année ${rows[rows.length-1].year}`,Math.max(left,w-75),h-5);}
}
function renderSimulation(){
 const p=readSettings();settings=p;localStorage.setItem('bp-settings',JSON.stringify(settings));
 const r=simulate();latestSimulation=r;
 $('result-value').textContent=money(r.total);
 $('result-return').textContent=`${r.returnPct>=0?'+':''}${pct(r.returnPct)} de variation par rapport aux versements`;
 $('result-invested').textContent=`Versements : ${money(r.paid)}`;
 $('result-fees').textContent=`Frais : ${money(r.fees)}`;
 $('result-gain').textContent=(r.gain>=0?'+':'')+money(r.gain);
 $('result-dividends').textContent=money(r.divNetTotal);
 $('result-cash').textContent=money(r.cash);
 $('result-orders').textContent=r.orders;
 $('year-table').innerHTML=r.rows.map(x=>`<tr><td>${x.year}</td><td>${money(x.paid)}</td><td>${money(x.fees)}</td><td>${money(x.unitsValue)}</td><td>${money(x.divNetTotal)}</td><td><strong>${money(x.total)}</strong></td></tr>`).join('');
 const base=Number(p.rate)||0;
 const scenarios=[{name:'Prudent',rate:base-3},{name:'Central',rate:base},{name:'Dynamique',rate:base+3}];
 $('scenario-list').innerHTML=scenarios.map(s=>{const v=simulate({rate:s.rate});return `<div class="scenario"><span>${s.name} · ${s.rate.toFixed(1)} % / an</span><strong>${money(v.total)} <em>${v.returnPct>=0?'+':''}${pct(v.returnPct)}</em></strong></div>`}).join('');
 updateDashboard(r);
}
function updateDashboard(r){
 $('dash-value').textContent=money(r.total);$('dash-invested').textContent=money(r.paid);
 $('dash-gain').textContent=(r.gain>=0?'+':'')+money(r.gain);$('dash-dividends').textContent=money(r.divNetTotal);
 $('dash-duration').textContent=`Projection sur ${settings.years} an${Number(settings.years)>1?'s':''}`;
 $('dash-dividend-mode').textContent=settings.dividendMode==='reinvest'?'Dividendes réinvestis nets':'Dividendes conservés en espèces';
 $('assumption-list').innerHTML=[['Versement mensuel',money(settings.monthly)],['Performance annuelle',pct(settings.rate)],['Dividende annuel',pct(settings.dividend)],['Frais par achat',money(settings.fee)],['Durée',`${settings.years} ans`]].map(a=>`<div class="assumption-row"><span>${a[0]}</span><strong>${a[1]}</strong></div>`).join('');
 drawChart('dashboard-chart',r.rows);
}
function renderWatch(){
 $('market-table').innerHTML=watch.map((x,i)=>`<tr><td><strong>${esc(x.symbol)}</strong><br><span style="color:#8296b1">${esc(x.name)}</span></td><td>${esc(x.type)}</td><td>${x.price==null?'—':esc(String(x.price))}</td><td>${x.change==null?'—':`<span class="${Number(x.change)>=0?'positive':'negative'}">${Number(x.change)>=0?'+':''}${Number(x.change).toFixed(2)} %</span>`}</td><td>${x.source||'Exemple / non connecté'}</td><td><button class="text-button" data-remove-watch="${i}">Retirer</button></td></tr>`).join('');
 $('watch-preview').innerHTML=watch.slice(0,4).map(x=>`<div class="watch-card"><strong>${esc(x.symbol)}</strong><small>${esc(x.name)}</small><b>${x.price==null?'—':esc(String(x.price))}</b><em>${x.change==null?'Cours non connecté':`${Number(x.change)>=0?'+':''}${Number(x.change).toFixed(2)} %`}</em></div>`).join('');
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function renderHoldings(){
 const cost=holdings.reduce((a,x)=>a+x.qty*x.buy,0),current=holdings.reduce((a,x)=>a+x.qty*x.current,0);
 $('portfolio-cost').textContent=money(cost);$('portfolio-current').textContent=money(current);$('portfolio-count').textContent=holdings.length;
 $('holding-table').innerHTML=holdings.map((x,i)=>{let value=x.qty*x.current,base=x.qty*x.buy,change=base?(value/base-1)*100:0;return `<tr><td><strong>${esc(x.symbol)}</strong><br><span style="color:#8296b1">${esc(x.name)}</span></td><td>${x.qty}</td><td>${money(x.buy)}</td><td>${money(x.current)}</td><td>${money(value)}</td><td class="${change>=0?'positive':'negative'}">${change>=0?'+':''}${pct(change)}</td><td><button class="text-button" data-remove-holding="${i}">Retirer</button></td></tr>`}).join('')||'<tr><td colspan="7">Aucune position enregistrée pour le moment.</td></tr>';
}
function navigate(page){
 document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===`page-${page}`));
 document.querySelectorAll('[data-page]').forEach(x=>x.classList.toggle('active',x.dataset.page===page));
 const titles={dashboard:'Tableau de bord',simulator:'Simulateur',markets:'Marchés mondiaux',portfolio:'Portefeuille virtuel',settings:'Paramètres'};
 $('page-title').textContent=titles[page]||'BoursePilot';
 if(page==='dashboard')renderSimulation();if(page==='markets')renderWatch();if(page==='portfolio')renderHoldings();
}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.go)));
$('run-simulation').addEventListener('click',renderSimulation);
$('save-settings').addEventListener('click',()=>{renderSimulation();toast('Paramètres enregistrés sur cet appareil.')});
$('reset-settings').addEventListener('click',()=>{settings={...defaults};fillSettings();renderSimulation();toast('Paramètres réinitialisés.')});
$('add-symbol').addEventListener('click',()=>{let symbol=$('new-symbol').value.trim().toUpperCase();if(!symbol)return;watch.push({symbol,name:$('new-name').value.trim()||symbol,type:$('new-type').value,price:null,change:null});localStorage.setItem('bp-watch',JSON.stringify(watch));$('new-symbol').value='';$('new-name').value='';renderWatch()});
$('market-table').addEventListener('click',e=>{let i=e.target.dataset.removeWatch;if(i!==undefined){watch.splice(Number(i),1);localStorage.setItem('bp-watch',JSON.stringify(watch));renderWatch()}});
$('save-api').addEventListener('click',()=>{apiKey=$('api-key').value.trim();localStorage.setItem('bp-api-key',apiKey);$('market-message').textContent=apiKey?'Clé enregistrée localement. Tu peux actualiser les cotations.':'Clé supprimée.'});
$('refresh-market').addEventListener('click',refreshMarket);
async function refreshMarket(){
 if(!apiKey){$('market-message').textContent='Ajoute une clé Twelve Data avant de demander les cours.';return;}
 $('market-message').textContent='Récupération des cotations…';
 let ok=0;
 for(const item of watch){
  try{
   const url=`https://api.twelvedata.com/quote?symbol=${encodeURIComponent(item.symbol)}&apikey=${encodeURIComponent(apiKey)}`;
   const res=await fetch(url);const data=await res.json();
   if(data.close){item.price=Number(data.close).toLocaleString('fr-FR',{maximumFractionDigits:4});item.change=Number(data.percent_change);item.source='Twelve Data';ok++;}
  }catch(err){}
 }
 localStorage.setItem('bp-watch',JSON.stringify(watch));renderWatch();
 $('market-message').textContent=`Actualisation terminée : ${ok} instrument(s) reçu(s) sur ${watch.length}. Vérifie les droits de données et les symboles non reconnus.`;
}
$('add-holding').addEventListener('click',()=>{
 const symbol=$('holding-symbol').value.trim().toUpperCase(),name=$('holding-name').value.trim()||symbol,qty=Number($('holding-quantity').value),buy=Number($('holding-buy').value),current=Number($('holding-current').value);
 if(!symbol||qty<=0||buy<0||current<0){toast('Renseigne un symbole, une quantité et des cours valides.');return;}
 holdings.push({symbol,name,qty,buy,current});localStorage.setItem('bp-holdings',JSON.stringify(holdings));
 ['holding-symbol','holding-name','holding-quantity','holding-buy','holding-current'].forEach(id=>$(id).value='');renderHoldings();
});
$('holding-table').addEventListener('click',e=>{let i=e.target.dataset.removeHolding;if(i!==undefined){holdings.splice(Number(i),1);localStorage.setItem('bp-holdings',JSON.stringify(holdings));renderHoldings()}});
$('clear-data').addEventListener('click',()=>{if(confirm('Effacer les paramètres, la watchlist, les positions et la clé API enregistrés sur cet appareil ?')){['bp-settings','bp-watch','bp-holdings','bp-api-key'].forEach(k=>localStorage.removeItem(k));location.reload()}});
function toast(msg){let t=document.createElement('div');t.textContent=msg;t.style.cssText='position:fixed;bottom:85px;left:50%;transform:translateX(-50%);background:#284361;color:white;padding:11px 16px;border-radius:9px;z-index:30;font-size:12px;box-shadow:0 8px 30px #0008';document.body.appendChild(t);setTimeout(()=>t.remove(),2500)}
$('today-label').textContent=new Intl.DateTimeFormat('fr-FR',{dateStyle:'long'}).format(new Date());
fillSettings();$('market-message').textContent=apiKey?'Clé API enregistrée sur cet appareil.':'Aucune clé API configurée.';
renderSimulation();renderWatch();renderHoldings();
if('serviceWorker' in navigator && location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
let deferredPrompt;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;$('install-btn').hidden=false});
$('install-btn').addEventListener('click',async()=>{if(deferredPrompt){deferredPrompt.prompt();deferredPrompt=null}else toast('Utilise le menu de ton navigateur puis « Installer » ou « Ajouter à l’écran d’accueil ».')});
window.addEventListener('resize',()=>{if($('page-dashboard').classList.contains('active'))drawChart('dashboard-chart',latestSimulation?.rows||[])});
