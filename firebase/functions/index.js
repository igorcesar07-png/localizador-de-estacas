// Avisos no celular do RDO. Publicação manual, pela ação "Publicar avisos (funções)" no GitHub (não vai junto com o site).
// Precisa do plano Blaze. Os aparelhos ligam os avisos na página RDO (cartão "Avisos no celular").
'use strict';
const {onDocumentCreated,onDocumentUpdated}=require('firebase-functions/v2/firestore');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {setGlobalOptions,logger}=require('firebase-functions/v2');
const admin=require('firebase-admin');
const L=require('./logica');
// região: a mesma do banco Firestore (a publicação grava REGIAO em functions/.env; gatilhos do Firestore precisam ficar na região do banco)
admin.initializeApp();setGlobalOptions({region:process.env.REGIAO||'southamerica-east1',maxInstances:5});
const db=admin.firestore();

async function inscritos(){const s=await db.collection('push_tokens').get();return s.docs.map(d=>({...d.data(),id:d.id}))}
// envia para todos os aparelhos das pessoas escolhidas e apaga os endereços que o aparelho já descartou
async function enviar(subs,aviso){const por=new Map();for(const s of subs)for(const t of (s.tokens||[]))if(t)por.set(t,s.id);const tokens=[...por.keys()];if(!tokens.length)return 0;
  // endereços "app:…" são do APK Android (notificação nativa); os demais são do navegador (Web Push, mostrado pelo sw.js)
  const data={title:aviso.title,body:aviso.body,url:aviso.url||'/#rdo',tag:aviso.tag||''};
  const msgWeb=lote=>({tokens:lote,data,webpush:{headers:{Urgency:'high',TTL:'86400'}}});
  const msgApp=lote=>({tokens:lote.map(t=>t.slice(4)),data,notification:{title:aviso.title,body:aviso.body},android:{priority:'high',ttl:86400000,notification:Object.assign({channelId:'avisos'},aviso.tag?{tag:aviso.tag}:{})}});
  const grupos=[[tokens.filter(t=>!t.startsWith('app:')),msgWeb],[tokens.filter(t=>t.startsWith('app:')),msgApp]];
  let ok=0;for(const [lista,fz] of grupos)for(let i=0;i<lista.length;i+=500){const lote=lista.slice(i,i+500);
    const r=await admin.messaging().sendEachForMulticast(fz(lote));ok+=r.successCount;
    const mortos=[];r.responses.forEach((x,k)=>{const c=x.error&&x.error.code;if(c==='messaging/registration-token-not-registered'||c==='messaging/invalid-registration-token'||c==='messaging/invalid-argument')mortos.push(lote[k])});
    for(const t of mortos)await db.collection('push_tokens').doc(por.get(t)).update({tokens:admin.firestore.FieldValue.arrayRemove(t)}).catch(()=>{})}
  logger.info('aviso enviado',{tag:aviso.tag,aparelhos:tokens.length,ok});return ok}
async function envioDe(id){if(!id)return null;const s=await db.collection('rdo_envios').doc(String(id)).get();return s.exists?{...s.data(),id:s.id}:null}

// fiscal que assina primeiro (sem etapa anterior): avisa quando o documento é criado
exports.avisoFiscalCriado=onDocumentCreated('rdo_assin/{tok}',async ev=>{const a={...ev.data.data(),tok:ev.params.tok};
  if(a.papel!=='fis'||a.dep||a.status!=='pendente')return;const e=a.tipo==='RMP'?null:await envioDe(a.envio);
  await enviar(L.destinosFiscal(await inscritos()),L.avisoFiscal(a,e))});

// assinatura ou devolução por link
exports.avisoAssinatura=onDocumentUpdated('rdo_assin/{tok}',async ev=>{const b=ev.data.before.data(),a={...ev.data.after.data(),tok:ev.params.tok};
  if(b.status==='pendente'&&a.status==='assinado'){// libera o fiscal que dependia desta assinatura
    const q=await db.collection('rdo_assin').where('dep','==',ev.params.tok).get();const fis=q.docs.map(d=>({...d.data(),tok:d.id})).filter(x=>x.papel==='fis'&&x.status==='pendente');if(!fis.length)return;
    const subs=L.destinosFiscal(await inscritos());for(const f of fis)await enviar(subs,L.avisoFiscal(f,f.tipo==='RMP'?null:await envioDe(f.envio)));return}
  // RDO corrigido e reenviado: o mesmo link do fiscal volta a valer (rodada nova)
  if(a.papel==='fis'&&a.status==='pendente'&&!a.dep&&(b.status!=='pendente'||(a.rodada||0)>(b.rodada||0))){
    await enviar(L.destinosFiscal(await inscritos()),L.avisoFiscal(a,a.tipo==='RMP'?null:await envioDe(a.envio)));return}
  if(b.status==='pendente'&&a.status==='devolvido'&&a.tipo!=='RMP'){const e=await envioDe(a.envio);if(!e)return;
    await enviar(L.destinosApontador(await inscritos(),e),L.avisoDevolvido(e,a.devolvido_motivo,a.devolvido_nome))}});

// devolução na validação do app
exports.avisoValidacao=onDocumentUpdated('rdo_envios/{id}',async ev=>{const b=ev.data.before.data(),a={...ev.data.after.data(),id:ev.params.id};
  if(b.status!=='devolvido'&&a.status==='devolvido')await enviar(L.destinosApontador(await inscritos(),a),L.avisoDevolvido(a,a.validacao_obs,''))});

// lembretes do dia (America/Sao_Paulo): 7h30 devolvidos ainda não corrigidos; 18h30 RDO do dia não enviado (se o administrador ligou)
exports.lembreteDevolvidos=onSchedule({schedule:'30 7 * * 1-6',timeZone:'America/Sao_Paulo'},async()=>{
  const [es,as]=await Promise.all([db.collection('rdo_envios').where('status','in',['aguardando','devolvido','validado']).get(),db.collection('rdo_assin').where('status','==','devolvido').get()]);
  const envios=es.docs.map(d=>({...d.data(),id:d.id})),assins=as.docs.map(d=>({...d.data(),id:d.id}));
  const dev=[...new Map([...L.devolvidosPendentes(envios),...L.devolvidosNaAssinatura(envios,assins)].map(e=>[e.id,e])).values()];
  const sub=new Set();for(const e of envios)for(const x of (e.substitui||[]))sub.add(String(x));
  const pend=dev.filter(e=>!sub.has(String(e.id)));if(!pend.length)return;const subs=await inscritos();
  for(const e of pend)await enviar(L.destinosApontador(subs,e),{...L.avisoDevolvido(e,e.validacao_obs,''),title:'RDO devolvido aguardando correção'})});
exports.lembreteEnvio=onSchedule({schedule:'30 18 * * 1-6',timeZone:'America/Sao_Paulo'},async()=>{
  const c=await db.collection('rdo_config').doc('push').get();if(!c.exists||c.data().lembrete_envio!==true)return;
  const hoje=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
  const es=await db.collection('rdo_envios').where('data','==',hoje).get();const subs=await inscritos();
  for(const eq of L.equipesSemEnvio(subs,es.docs.map(d=>d.data()),hoje))
    await enviar(subs.filter(s=>s.avisos&&s.avisos.apo&&L.norm(s.equipe)===L.norm(eq)),{title:'RDO de hoje ainda não enviado',body:`${eq} · ${L.brData(hoje)}: confira e envie o RDO do dia.`,url:'/#rdo',tag:'env-'+hoje})});
