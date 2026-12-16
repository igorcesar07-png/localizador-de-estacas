// Funções dos avisos (firebase/functions/index.js) com Firebase falso: node test/avisos-funcoes.test.mjs
import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);const Module=require('node:module');
let DB={},ENV=[],opts=null;const H={};
const snap=(c,id,d)=>({id,exists:d!==undefined,data:()=>d});
const col=c=>({doc:id=>({get:async()=>snap(c,id,(DB[c]||{})[id]),update:async o=>{const d=DB[c][id];if(o.tokens&&o.tokens.__rm)d.tokens=d.tokens.filter(t=>!o.tokens.__rm.includes(t))}}),
  get:async()=>({docs:Object.entries(DB[c]||{}).map(([id,d])=>snap(c,id,d))}),
  where:(f,op,v)=>({get:async()=>({docs:Object.entries(DB[c]||{}).filter(([,d])=>op==='in'?v.includes(d[f]):d[f]===v).map(([id,d])=>snap(c,id,d))})})});
const fake={
  'firebase-functions/v2/firestore':{onDocumentCreated:(p,f)=>(H[p+':c']=f),onDocumentUpdated:(p,f)=>(H[p+':u']=f)},
  'firebase-functions/v2/scheduler':{onSchedule:(o,f)=>(H[o.schedule]=f)},
  'firebase-functions/v2':{setGlobalOptions:o=>{opts=o},logger:{info(){}}},
  'firebase-admin':Object.assign({initializeApp(){},firestore:Object.assign(()=>({collection:col}),{FieldValue:{arrayRemove:(...t)=>({__rm:t})}}),
    messaging:()=>({sendEachForMulticast:async m=>{ENV.push(m);return {successCount:m.tokens.length,responses:m.tokens.map(t=>t==='morto'?{error:{code:'messaging/registration-token-not-registered'}}:{})}}})})};
const orig=Module._load;Module._load=function(r,...a){return fake[r]||orig.call(this,r,...a)};
process.env.REGIAO='us-central1';const F=require('../functions/index.js');Module._load=orig;
let n=0,f=0;const t=async(nome,fn)=>{DB={push_tokens:{f1:{avisos:{fis:true},tokens:['tf','morto']},a1:{avisos:{apo:true},equipe:'Equipe Sandro',tokens:['ta']},a2:{avisos:{apo:true},equipe:'Equipe Raimundo',tokens:['tb']}},rdo_envios:{},rdo_assin:{},rdo_config:{}};ENV=[];
  try{await fn();n++;console.log('OK     '+nome)}catch(e){f++;console.log('FALHOU '+nome+' · '+e.message)}};
const ev=(d,params,b)=>b?{data:{before:{data:()=>b},after:{data:()=>d}},params}:{data:{data:()=>d},params};
const toks=()=>ENV.flatMap(m=>m.tokens).sort();
await t('as cinco funções existem e seguem a região do banco',()=>{assert.deepEqual(Object.keys(F).sort(),['avisoAssinatura','avisoFiscalCriado','avisoValidacao','lembreteDevolvidos','lembreteEnvio']);assert.equal(opts.region,'us-central1')});
await t('fiscal que assina primeiro recebe ao criar',async()=>{await H['rdo_assin/{tok}:c'](ev({papel:'fis',status:'pendente',tipo:'RMP',resumo:{equipe:'Equipe X'}},{tok:'k1'}));assert.deepEqual(toks(),['morto','tf'])});
await t('aparelho descartado sai da lista',async()=>{await H['rdo_assin/{tok}:c'](ev({papel:'fis',status:'pendente',tipo:'RMP'},{tok:'k1'}));assert.deepEqual(DB.push_tokens.f1.tokens,['tf'])});
await t('fiscal com etapa anterior não recebe ao criar',async()=>{await H['rdo_assin/{tok}:c'](ev({papel:'fis',status:'pendente',dep:'k0'},{tok:'k1'}));assert.equal(ENV.length,0)});
await t('engenheiro assina e o fiscal é avisado',async()=>{DB.rdo_assin.k2={papel:'fis',status:'pendente',dep:'k1',envio:'e1'};DB.rdo_envios.e1={equipe:'Equipe Sandro',data:'2026-12-13'};
  await H['rdo_assin/{tok}:u'](ev({status:'assinado'},{tok:'k1'},{status:'pendente'}));assert.deepEqual(toks(),['morto','tf']);assert.match(ENV[0].data.body,/Equipe Sandro · 13\/12/)});
await t('devolvido pelo link avisa só o apontador da equipe',async()=>{DB.rdo_envios.e1={equipe:'Equipe Sandro',data:'2026-12-13'};
  await H['rdo_assin/{tok}:u'](ev({status:'devolvido',envio:'e1',devolvido_motivo:'falta foto'},{tok:'k1'},{status:'pendente'}));assert.deepEqual(toks(),['ta']);assert.match(ENV[0].data.body,/falta foto/)});
await t('devolvido na validação do app avisa o apontador',async()=>{await H['rdo_envios/{id}:u'](ev({status:'devolvido',equipe:'Equipe Raimundo'},{id:'e2'},{status:'aguardando'}));assert.deepEqual(toks(),['tb'])});
await t('lembrete das 7h30 só de devolvidos não corrigidos',async()=>{DB.rdo_envios={e1:{status:'devolvido',equipe:'Equipe Sandro'},e2:{status:'devolvido',equipe:'Equipe Raimundo'},e3:{status:'aguardando',equipe:'Equipe Raimundo',substitui:['e2']}};
  await H['30 7 * * 1-6']();assert.deepEqual(toks(),['ta'])});
await t('lembrete das 18h30 desligado não manda nada',async()=>{await H['30 18 * * 1-6']();assert.equal(ENV.length,0)});
await t('lembrete das 18h30 ligado avisa equipe sem RDO do dia',async()=>{DB.rdo_config.push={lembrete_envio:true};const hoje=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});DB.rdo_envios={e1:{data:hoje,equipe:'Equipe Sandro'}};
  await H['30 18 * * 1-6']();assert.deepEqual(toks(),['tb'])});
await t('aparelho do APK recebe notificação nativa e o do navegador continua Web Push',async()=>{DB.push_tokens.f1.tokens=['tf','app:nat1'];
  await H['rdo_assin/{tok}:c'](ev({papel:'fis',status:'pendente',tipo:'RMP'},{tok:'k1'}));const w=ENV.find(m=>m.webpush),a=ENV.find(m=>m.android);
  assert.deepEqual(w.tokens,['tf']);assert.ok(!w.notification);assert.deepEqual(a.tokens,['nat1']);assert.equal(a.android.notification.channelId,'avisos');assert.ok(a.notification.title&&a.data.url)});
await t('RDO corrigido: o mesmo link do fiscal volta a valer e ele é avisado',async()=>{DB.rdo_envios.e1={equipe:'Equipe Sandro',data:'2026-12-13'};
  await H['rdo_assin/{tok}:u'](ev({papel:'fis',status:'pendente',dep:null,envio:'e1',rodada:1},{tok:'k3'},{papel:'fis',status:'anulado',envio:'e1',rodada:0}));assert.deepEqual(toks(),['morto','tf'])});
console.log(`\nFunções dos avisos: ${n}/${n+f} testes OK`);process.exit(f?1:0);
