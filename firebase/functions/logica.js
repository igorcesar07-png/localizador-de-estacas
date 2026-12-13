// Regras dos avisos, sem dependência do Firebase (testadas em test/avisos.test.mjs).
'use strict';
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const brData=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(d||''));return m?`${m[3]}/${m[2]}`:String(d||'')};
const corta=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1)+'…':s};

// fiscal: um documento de assinatura do fiscal ficou liberado (o anterior foi assinado, ou ele assina primeiro)
function avisoFiscal(ass,envio){const rmp=ass.tipo==='RMP',r=ass.resumo||{},e=envio||{};
  const eq=e.equipe||r.equipe||'',dt=e.data||r.data||'',num=(e.rel&&e.rel.numero)||r.numero||'';
  return {title:rmp?'RMP para assinar':'RDO para assinar',
    body:corta(`${rmp?'RMP':'RDO'}${num?' nº '+num:''}${eq?' · '+eq:''}${dt?' · '+brData(dt):''} liberado para a sua assinatura.`,180),
    url:'/#rdo',tag:'fis-'+String(ass.tok||ass.id||'')}}

// apontador: RDO devolvido (pela validação no app ou por quem assina pelo link)
function avisoDevolvido(envio,motivo,quem){const e=envio||{};
  return {title:'RDO devolvido para correção',
    body:corta(`${e.equipe||'RDO'}${e.data?' · '+brData(e.data):''}${quem?' · por '+quem:''}${motivo?': '+motivo:''}`,220),url:'/#rdo',tag:'dev-'+String(e.id||'')}}

// quem recebe: fiscal = avisos.fis; apontador = avisos.apo e (mesma equipe ou foi quem enviou o RDO)
function destinosFiscal(subs){return subs.filter(s=>s.avisos&&s.avisos.fis)}
function destinosApontador(subs,envio){const eq=norm(envio&&envio.equipe),por=norm(envio&&envio.enviado_por);
  return subs.filter(s=>s.avisos&&s.avisos.apo&&((eq&&norm(s.equipe)===eq)||(por&&norm(s.email)===por)))}

// RDOs devolvidos que ainda não foram corrigidos (nenhum envio posterior "substitui" o devolvido)
function devolvidosPendentes(envios){const subst=new Set();for(const e of envios)for(const x of (e.substitui||[]))subst.add(String(x));
  return envios.filter(e=>e.status==='devolvido'&&!subst.has(String(e.id)))}
function devolvidosNaAssinatura(envios,assins){const dev=new Set(assins.filter(a=>a.status==='devolvido'&&a.tipo!=='RMP').map(a=>String(a.envio)));
  return envios.filter(e=>dev.has(String(e.id)))}

// lembrete do fim do dia: equipes com apontador inscrito e sem envio na data
function equipesSemEnvio(subs,envios,data){const env=new Set(envios.filter(e=>String(e.data||'').slice(0,10)===data).map(e=>norm(e.equipe)));
  const eqs=new Map();for(const s of subs)if(s.avisos&&s.avisos.apo&&norm(s.equipe)&&!env.has(norm(s.equipe)))eqs.set(norm(s.equipe),s.equipe);return [...eqs.values()]}

module.exports={norm,brData,corta,avisoFiscal,avisoDevolvido,destinosFiscal,destinosApontador,devolvidosPendentes,devolvidosNaAssinatura,equipesSemEnvio};
