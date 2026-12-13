// Regras dos avisos no celular (firebase/functions/logica.js): node test/avisos.test.mjs
import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const L=createRequire(import.meta.url)('../functions/logica.js');let n=0,f=0;
const t=(nome,fn)=>{try{fn();n++;console.log('OK     '+nome)}catch(e){f++;console.log('FALHOU '+nome+' · '+e.message)}};
const subs=[{id:'a',email:'apt@x.com',equipe:'Equipe de Dreno Sandro',avisos:{apo:true,fis:false},tokens:['t1']},
  {id:'b',email:'fis@x.com',equipe:null,avisos:{fis:true,apo:false},tokens:['t2']},
  {id:'c',email:'eng@x.com',equipe:null,avisos:{apo:true},tokens:['t3']},
  {id:'d',email:'outro@x.com',equipe:'Equipe Pavimentação Raimundo',avisos:{apo:true},tokens:['t4']}];
const env={id:'e1',equipe:'Equipe de dreno  Sandro',data:'2026-12-13',enviado_por:'ENG@x.com',rel:{numero:'12'}};
t('fiscal recebe o aviso de assinatura',()=>assert.deepEqual(L.destinosFiscal(subs).map(s=>s.id),['b']));
t('devolvido vai para o apontador da equipe e para quem enviou',()=>assert.deepEqual(L.destinosApontador(subs,env).map(s=>s.id).sort(),['a','c']));
t('outra equipe não recebe',()=>assert.ok(!L.destinosApontador(subs,env).some(s=>s.id==='d')));
t('texto do aviso do fiscal',()=>assert.equal(L.avisoFiscal({tok:'x',papel:'fis'},env).body,'RDO nº 12 · Equipe de dreno Sandro · 13/12 liberado para a sua assinatura.'));
t('aviso de RMP usa o resumo',()=>assert.match(L.avisoFiscal({tok:'y',tipo:'RMP',resumo:{equipe:'Equipe X',data:'2026-12-12'}},null).body,/^RMP · Equipe X · 12\/12/));
t('aviso de devolução traz o motivo',()=>assert.match(L.avisoDevolvido(env,'falta foto','Fiscal X').body,/por Fiscal X: falta foto$/));
t('devolvido já corrigido não é lembrado',()=>assert.deepEqual(L.devolvidosPendentes([{id:'e1',status:'devolvido'},{id:'e2',status:'aguardando',substitui:['e1']},{id:'e3',status:'devolvido'}]).map(e=>e.id),['e3']));
t('devolução pelo link conta como devolvido',()=>assert.deepEqual(L.devolvidosNaAssinatura([{id:'e1'},{id:'e2'}],[{envio:'e2',status:'devolvido'},{envio:'e1',status:'devolvido',tipo:'RMP'}]).map(e=>e.id),['e2']));
t('lembrete só para equipe sem envio no dia',()=>assert.deepEqual(L.equipesSemEnvio(subs,[env],'2026-12-13'),['Equipe Pavimentação Raimundo']));
console.log(`\nAvisos: ${n}/${n+f} testes OK`);process.exit(f?1:0);
