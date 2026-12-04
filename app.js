const EMBED_MODE=new URLSearchParams(location.search).get('embed')==='1';
if(EMBED_MODE) document.body.classList.add('embed-mode');
function notifyParentHeight(){
  if(!EMBED_MODE || window.parent===window) return;
  window.parent.postMessage({type:'rugalmas-adokalkulator-height',height:document.documentElement.scrollHeight},'*');
}
const PARAMS={
  kata:{threshold:22000000,rateExcess:.40,payerRate:.15,monthlyMain:100000,monthlyOther:50000},
  flat:{generalRatio:.45,tb:.185,szocho:.13,szja:.15},
  entrepreneur:{profitTax:.09,szja:.15,tb:.185,szocho:.13,dividendSzja:.15},
  kiva:{rate:.10,dividendSzja:.15,dividendSzocho:.13},
  hipa:{simpleBands:[[12000000,2500000],[18000000,6000000],[25000000,8500000]]},
  chamber:5000
};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const fmt=n=>Math.round(Number(n)||0).toLocaleString('hu-HU')+' Ft';
const parseMoney=v=>Math.max(0,Number(String(v??'').replace(/[^0-9]/g,''))||0);
function formatInput(el){const n=parseMoney(el.value);el.value=n.toLocaleString('hu-HU')}
$$('input[inputmode="numeric"]').forEach(el=>{el.addEventListener('blur',()=>formatInput(el));el.addEventListener('focus',()=>{const n=parseMoney(el.value);el.value=n||''})});
function val(id){return parseMoney($(id).value)}
function radio(name){return document.querySelector('input[name="'+name+'"]:checked')?.value}
function showPanel(n){$$('.panel').forEach(x=>x.classList.toggle('is-active',x.dataset.panel==n));$$('.step').forEach(x=>x.classList.toggle('is-active',x.dataset.goto==n));window.scrollTo({top:0,behavior:'smooth'});setTimeout(notifyParentHeight,80)}
$$('.next').forEach(b=>b.addEventListener('click',()=>showPanel(b.dataset.next)));$$('.back').forEach(b=>b.addEventListener('click',()=>showPanel(b.dataset.back)));$$('.step').forEach(b=>b.addEventListener('click',()=>{if(+b.dataset.goto<4)showPanel(b.dataset.goto)}));
$('#considerKft').addEventListener('change',e=>$('#kftOptions').style.display=e.target.checked?'block':'none');
function syncRevenue(){
 const total=val('#revenue');
 let payer=val('#payerRevenue');
 if(payer>total){
   payer=total;
   $('#payerRevenue').value=payer.toLocaleString('hu-HU');
 }
 const privatePart=Math.max(0,total-payer);
 $('#privateRevenue').value=privatePart.toLocaleString('hu-HU');
 let largest=val('#largestPayer');
 if(largest>payer){
   largest=payer;
   $('#largestPayer').value=largest.toLocaleString('hu-HU');
 }
 const box=$('#revenueCheck');
 box.className='statusbox ok';
 box.innerHTML='✓ Éves bevétel: <b>'+fmt(total)+'</b> · ebből kifizetőktől: <b>'+fmt(payer)+'</b> · magánszemélyektől automatikusan: <b>'+fmt(privatePart)+'</b>.';
}
['#revenue','#payerRevenue','#largestPayer'].forEach(s=>{
 $(s).addEventListener('input',syncRevenue);
 $(s).addEventListener('blur',()=>{formatInput($(s));syncRevenue()});
});
syncRevenue();

function hipaSimpleBase(revenue,retail=false){for(const [limit,base] of PARAMS.hipa.simpleBands)if(revenue<=limit)return base;return retail&&revenue<=120000000?8500000:null}
function hipaSimple(revenue,rate,retail=false){const b=hipaSimpleBase(revenue,retail);return b===null?null:b*rate}
function ordinaryHipa(a){return Math.max(0,a.revenue-Math.min(a.revenue,a.hipaDeductible))*a.hipaRate}
function evHipa(a,retail=false){return Math.min(ordinaryHipa(a),hipaSimple(a.revenue,a.hipaRate,retail)??Infinity)}
function lowerBound(a){return a.status==='main'?(a.qualified?396000:347000)*12:0}
function dividendSzocho(a,d,salary){return Math.min(d,Math.max(0,a.minWage*24-salary-Math.max(a.otherCapIncome,a.otherWage)))*.13}
function flatTax(a){
 const income=a.revenue*(1-a.expenseRatio),taxFree=a.minWage*6,taxable=Math.max(0,income-taxFree);
 const limit=a.minWage*12*(a.retail&&a.expenseRatio===.90?50:10);
 const base=a.status==='retired'?0:Math.max(taxable,lowerBound(a));
 const szja=taxable*.15,tb=base*.185,szocho=base*.13,hipa=evHipa(a,a.retail&&a.expenseRatio===.90);
 const eligible=a.revenue<=limit&&(a.expenseRatio!==.90||a.retail);
 return {name:'Átalányadó',eligible,total:szja+tb+szocho+hipa+PARAMS.chamber,parts:{szja,tb,szocho,hipa},note:eligible?'Éves bevételi határ: '+fmt(limit)+'. Adómentes jövedelem: '+fmt(taxFree)+'.':'A költséghányad jogosultsága vagy a '+fmt(limit)+' bevételi határ nem teljesül.'};
}
function kataTax(a){
 const reasons=[];let eligible=true;
 const fixed=(a.status==='main'?100000:50000)*12;
 if(a.formerEmployer==='yes'){eligible=false;reasons.push('Jelenlegi vagy 24 hónapon belüli korábbi munkáltatótól (kapcsolt vállalkozásától) származó bevétel miatt nem modellezhető egész éves KATA.')}
 if(a.rental==='yes'){eligible=false;reasons.push('Vállalkozói ingatlan-bérbeadási bevétel kizárási ok.')}
 if(a.kataBlocked){eligible=false;reasons.push('KATA-választási tilalom miatt nem választható.')}
 const concentration=a.revenue>0&&a.largestPayer*2>=a.revenue;
 if(concentration)reasons.push('Egy kifizető és kapcsolt vállalkozásai legalább 50%: a KATA-alanyiság az év végén megszűnik; tartós megoldásként nem rangsoroljuk.');
 const payerWithin=Math.min(a.payerRevenue,Math.max(0,22000000-a.privateRevenue));
 const payerTax=Math.max(0,payerWithin*.15-fixed),excess=Math.max(0,a.revenue-22000000)*.4,hipa=evHipa(a);
 reasons.push('Tételes adó: '+fmt(fixed)+'; 15%-os kiegészítő adó: '+fmt(payerTax)+'; 40%-os különadó: '+fmt(excess)+'.');
 return {name:'ÚJ KATA 2027',eligible:eligible&&!concentration,showEstimate:eligible,total:fixed+payerTax+excess+hipa+PARAMS.chamber,parts:{fixed,payerTax,excess,hipa},reasons};
}
function oldKataTax(a){
 const eligible=a.oldKata&&a.status==='main'&&(a.payerRevenue===0||a.taxi)&&a.rental!=='yes'&&!a.kataBlocked;
 const fixed=900000,excess=Math.max(0,a.revenue-18000000)*.4,hipa=evHipa(a);
 return {name:'Régi KATA (átmeneti)',eligible,total:fixed+excess+hipa+PARAMS.chamber,parts:{fixed,excess,hipa},note:eligible?'75 000 Ft/hó, 18 milliós keret; a régi KATA 2028 végéig folytatható.':'Csak a 2026 végén régi KATA-alany főfoglalkozású EV folytathatja; kifizetői bevétel csak a törvényi taxis kivétellel.'};
}
function entrepreneurTax(a){
 const withdrawal=lowerBound(a),hipa=evHipa(a);
 const withdrawalSzja=withdrawal*.15,withdrawalTb=withdrawal*.185,withdrawalSzocho=withdrawal*.13;
 const profitBefore=Math.max(0,a.revenue-a.realCosts-withdrawal-withdrawalSzocho-hipa-PARAMS.chamber);
 const profitTax=profitBefore*.09,dividendBase=profitBefore-profitTax;
 const dividendSzja=dividendBase*.15,divSzocho=dividendSzocho(a,dividendBase,withdrawal);
 return {name:'Vállalkozói SZJA',eligible:true,total:profitTax+withdrawalSzja+withdrawalTb+withdrawalSzocho+dividendSzja+divSzocho+hipa+PARAMS.chamber,parts:{profitTax,withdrawalSzja,withdrawalTb,withdrawalSzocho,dividendSzja,dividendSzocho:divSzocho,hipa},note:'Minimum kivét; jövedelemminimum és egyedi adóalap-korrekciók nélkül.'};
}
function salaryInfo(a){
 const salary=Math.max(a.ownerSalary,lowerBound(a)),cap=a.minWage*12;
 const creditFor=b=>Math.max(0,.06*Math.min(b,2*cap-b));
 const credit=a.wageCredit?creditFor(salary+a.otherWage)-creditFor(a.otherWage):0;
 return {salary,credit,salaryEmployeeTax:salary*.15-credit+(a.status==='retired'?0:salary*.185)};
}
function taoTax(a){
 if(!a.considerKft)return {name:'TAO-s Kft.',eligible:false,hidden:true,total:Infinity};
 const {salary,credit,salaryEmployeeTax}=salaryInfo(a),employer=a.status==='retired'?0:salary*.13,hipa=evHipa(a);
 const profit=a.revenue-a.realCosts-salary-employer-hipa-PARAMS.chamber,tao=Math.max(0,profit)*.09;
 const dividend=Math.max(0,profit-tao)*a.profitPolicy,retained=profit-tao-dividend,dividendSzja=dividend*.15,divSzocho=dividendSzocho(a,dividend,salary);
 const ownerNet=salary-salaryEmployeeTax+dividend-dividendSzja-divSzocho;
 return {name:'TAO-s Kft.',eligible:true,total:tao+employer+salaryEmployeeTax+hipa+PARAMS.chamber+dividendSzja+divSzocho,parts:{salary,credit,tao,employer,salaryEmployeeTax,hipa,dividend,dividendSzja,dividendSzocho:divSzocho},ownerNet,retained,totalValue:ownerNet+retained,hipaMethod:'Sávos vagy általános HIPA',note:'9%-os kisvállalati TAO, jövedelemminimum és egyedi korrekciók nélkül.'};
}
function kivaTax(a){
 if(!a.considerKft)return {name:'KIVA-s Kft.',eligible:false,hidden:true,total:Infinity};
 const {salary,credit,salaryEmployeeTax}=salaryInfo(a),payroll=a.status==='retired'?0:salary;
 const cash=a.revenue-a.realCosts-salary-PARAMS.chamber;
 const hipaFor=base=>Math.min(evHipa(a),base*1.2*a.hipaRate);
 let lo=0,hi=Math.max(0,cash);
 for(let i=0;i<60;i++){const d=(lo+hi)/2,base=payroll+d;if(d<=Math.max(0,cash-base*.1-hipaFor(base))*a.profitPolicy)lo=d;else hi=d;}
 const dividend=lo,base=payroll+dividend,kiva=base*.1,hipa=hipaFor(base);
 const dividendSzja=dividend*.15,divSzocho=dividendSzocho(a,dividend,salary);
 const ownerNet=salary-salaryEmployeeTax+dividend-dividendSzja-divSzocho,retained=cash-kiva-hipa-dividend;
 return {name:'KIVA-s Kft.',eligible:a.revenue<=6000000000&&a.kivaEligible,total:kiva+salaryEmployeeTax+hipa+PARAMS.chamber+dividendSzja+divSzocho,parts:{salary,credit,kiva,hipa,dividend,dividendSzja,dividendSzocho:divSzocho},ownerNet,retained,totalValue:ownerNet+retained,hipaMethod:hipa===base*1.2*a.hipaRate?'KIVA-alap 120%-a':'Sávos vagy általános HIPA',note:'A 100 fős, 6 milliárdos belépési feltételek és az egyéb KIVA-korrekciók külön ellenőrzendők.'};
}
function getData(){
 const revenue=val('#revenue');
 const payerRevenue=Math.min(val('#payerRevenue'),revenue);
 const privateRevenue=Math.max(0,revenue-payerRevenue);
 const largestPayer=Math.min(val('#largestPayer'),payerRevenue);
 return {revenue,privateRevenue,payerRevenue,largestPayer,status:radio('status'),formerEmployer:radio('formerEmployer'),rental:radio('rental'),expenseRatio:+$('#expenseRatio').value,realCosts:val('#realCosts'),considerKft:$('#considerKft').checked,profitPolicy:+$('#profitPolicy').value,ownerSalary:val('#ownerSalary'),minWage:347000,hipaRate:+$('#hipaRate').value,oldKata:$('#oldKata').checked,otherCapIncome:val('#otherCapIncome'),qualified:$('#qualified').checked,retail:$('#retail').checked,taxi:$('#taxi').checked,kataBlocked:$('#kataBlocked').checked,hipaDeductible:Math.min(val('#hipaDeductible'),val('#realCosts')),wageCredit:$('#wageCredit').checked,otherWage:val('#otherWage'),kivaEligible:$('#kivaEligible').checked}
}
function labelDifference(d){if(d<=150000)return ['Közel azonos','mid'];if(d<=500000)return ['Mérlegelendő','mid'];return ['Drágább','bad']}
function calculate(){
 const a=getData();
 if(a.revenue>250000000){showPanel(1);alert('A kalkulátor legfeljebb 250 millió Ft éves bevételű kisvállalkozások egyszerűsített összehasonlítására készült.');return}
 if(!a.revenue){showPanel(1);$('#revenue').focus();return}
 const items=[kataTax(a),oldKataTax(a),flatTax(a),entrepreneurTax(a),taoTax(a),kivaTax(a)].filter(x=>!x.hidden);
 const eligible=items.filter(x=>x.eligible&&Number.isFinite(x.total));
 const best=eligible.reduce((m,x)=>!m||x.total<m.total?x:m,null);
 const body=$('#resultsBody');body.innerHTML='';
 items.forEach(x=>{const tr=document.createElement('tr');if(best===x)tr.className='best';let diff='',pill='';if(!x.eligible){diff='–';pill='<span class="pill bad">Nem választható / kockázatos</span>'}else if(best===x){diff='–';pill='<span class="pill good">Legkedvezőbb</span>'}else{const d=x.total-best.total;diff='+ '+fmt(d);const [t,c]=labelDifference(d);pill='<span class="pill '+c+'">'+t+'</span>'}tr.innerHTML='<td><b>'+x.name+'</b></td><td>'+(x.eligible||x.showEstimate?fmt(x.total):'–')+'</td><td>'+diff+'</td><td>'+pill+'</td>';body.appendChild(tr)});
 const gap=eligible.length>1?[...eligible].sort((a,b)=>a.total-b.total)[1].total-best.total:0;
 const strong=gap>500000;
 $('#winner').className='winner '+(strong?'good':'warn');
 $('#winner').innerHTML='<h3>'+(strong?'Legkedvezőbbnek tűnik: ':'A legkedvezőbb becslés: ')+best.name+'</h3><div>Becsült éves közteher: <b>'+fmt(best.total)+'</b>'+(gap?'. A következő lehetőséghez képest '+fmt(gap)+' eltérés.':'')+'</div>';
 const kata=items.find(x=>x.name.startsWith('ÚJ KATA'));
 const reasons=[];
 if(kata){if(kata.eligible){reasons.push('A megadott KATA-jogosultsági ellenőrzések alapján nem találtunk automatikus kizáró okot.');reasons.push(...kata.reasons)}else{reasons.push('Az ÚJ KATA-t a megadott adatok alapján nem rangsoroljuk választhatóként.');reasons.push(...kata.reasons)}}
 if(a.revenue<=22000000)reasons.push('A 2027-es 22 millió Ft-os alanyi áfamentességi értékhatárt nem léped túl; az AAM külön feltételeit ettől még ellenőrizni kell.');
 $('#reasoning').innerHTML='<h3>Miért ezt látod?</h3><ul>'+reasons.map(r=>'<li>'+r+'</li>').join('')+'</ul>';
 items.filter(x=>x.note).forEach(x=>reasons.push(x.name+': '+x.note));
 $('#reasoning').innerHTML='<h3>Miért ezt látod?</h3><ul>'+reasons.map(r=>'<li>'+r+'</li>').join('')+'</ul>';
 if(a.realCosts>a.revenue)reasons.push('A költségek meghaladják a bevételt; finanszírozási igény lehet.');
 if(a.status==='side'&&!a.otherCapIncome)reasons.push('Más munkaviszonyból származó jövedelem nélkül az osztalék szochója túlbecsülhető.');
 $('#reasoning').innerHTML='<h3>Miért ezt látod?</h3><ul>'+reasons.map(r=>'<li>'+r+'</li>').join('')+'</ul>';
 $('#kftDetail').innerHTML=items.filter(x=>x.eligible&&x.name.endsWith('Kft.')).map(x=>'<h3>'+x.name+' – tulajdonosi nézőpont</h3><p>Nettó tulajdonosi jövedelem: <b>'+fmt(x.ownerNet)+'</b>; cégben maradó eredmény: <b>'+fmt(x.retained)+'</b>; együtt: <b>'+fmt(x.totalValue)+'</b>.</p><p>HIPA: '+x.hipaMethod+'; bér adójóváírás változása: '+fmt(x.parts.credit)+'.</p>').join('');
 showPanel(4)
}
$('#calculate').addEventListener('click',calculate);$('#restart').addEventListener('click',()=>{showPanel(1)});

window.addEventListener('load',notifyParentHeight);
if('ResizeObserver' in window){new ResizeObserver(()=>notifyParentHeight()).observe(document.body)}
