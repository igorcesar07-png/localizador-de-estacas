// Página de assinaturas: abrir e assinar exige login (Google ou e-mail e senha, com e-mail confirmado);
// só assina a pessoa cadastrada no documento, entrando com o e-mail do cadastro de responsáveis (conferido também nas regras do servidor).
//  ?p=<id>  página pessoal do responsável cadastrado: completa nome, função e assinatura padrão e vê os documentos pendentes para ele
//  ?t=<tok> link direto de um documento (RDO, RMP…)
// RDO (desde 15/12/2026): engenheiro, encarregado e fiscal assinam ao mesmo tempo. Devolvido para correção: o apontador corrige e reenvia
// o MESMO RDO e os MESMOS links voltam a valer para todos assinarem a versão corrigida (16/12/2026).
import {initializeApp} from 'firebase/app';
import {PDFDocument,StandardFonts} from 'pdf-lib';
import {getFirestore,doc,getDoc,updateDoc,writeBatch,connectFirestoreEmulator,collection,query,where,getDocs,limit,serverTimestamp} from 'firebase/firestore/lite';
import {getAuth,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,signInWithEmailAndPassword,
  createUserWithEmailAndPassword,sendPasswordResetEmail,sendEmailVerification,signOut,connectAuthEmulator} from 'firebase/auth';

const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const PAPEL={eng:'Engenheiro de Produção',enc:'Encarregado de obras',fis:'Fiscalização',sol:'Solicitante',apt:'Apontador',outro:'Responsável'};
const brD=d=>d?String(d).split('-').reverse().join('/'):'—';
const nf=(v,d)=>v==null||v===''?'—':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const quando=ms=>ms?new Date(ms).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
const box=$('as');
const msg=(t,k)=>{box.innerHTML=`<div class="am ${k||''}">${t}</div>`};
const HEAD='<header class="ah"><img src="logo_neovia.png" alt="Neovia"><img src="logo_via.png" alt="Via Araucária"></header>';
const tipoOf=A=>A.tipo||'RDO';
const titulo=A=>{const R=A.resumo||{},n=String(R.numero||'');return `${n.startsWith(tipoOf(A))?'':esc(tipoOf(A))+' '}${esc(n)} · ${brD(R.data)}`};

const cfg=window.FIREBASE_CONFIG;
const Q=new URLSearchParams(location.search);
const tok=(Q.get('t')||'').trim(),pid0=(Q.get('p')||'').trim(),cid=(Q.get('c')||'').trim();let pid=pid0;
const aid=(Q.get('a')||'').trim(),afmt=(Q.get('f')||'').trim();
const okId=s=>/^[a-f0-9]{24,64}$/.test(s);
let db=null,auth=null;
const meEm=()=>String((auth&&auth.currentUser&&auth.currentUser.email)||'').toLowerCase();
// conta que assina ou devolve: e-mail, identificador da conta e hora do servidor ficam gravados junto (a regra confere que são da conta logada)
const contaDe=p=>{const u=auth&&auth.currentUser;return u?{[p+'_email']:meEm(),[p+'_uid']:u.uid,[p+'_srv']:serverTimestamp()}:{}};
const sairBtn='<button type="button" class="lk" data-sair>Sair e entrar com outra conta</button>';
document.addEventListener('click',e=>{if(e.target.closest('[data-sair]')&&auth)signOut(auth)});
// quem está conectado (acima do conteúdo)
function quem(){let q=$('asQuem');if(!q){q=document.createElement('p');q.id='asQuem';q.className='as-quem';box.parentNode.insertBefore(q,box)}
  const u=auth&&auth.currentUser;q.hidden=!u;if(u)q.innerHTML=`Você entrou como <b>${esc(u.email)}</b> · <button type="button" class="lk" data-sair>Sair</button>`}
const errAuth=e=>{const c=String(e&&e.code||'');return /invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)?'E-mail ou senha não conferem.':/email-already-in-use/.test(c)?'Este e-mail já tem conta: use "Entrar com e-mail e senha" ou "Esqueci minha senha".':/weak-password/.test(c)?'A senha precisa ter pelo menos 6 caracteres.':/invalid-email/.test(c)?'Confira o e-mail.':/too-many-requests/.test(c)?'Muitas tentativas. Espere alguns minutos e tente de novo.':/network/.test(c)?'Sem internet. Confira a conexão e tente de novo.':/popup-closed|cancelled-popup/.test(c)?'Login cancelado.':(e&&e.message)||String(e)};
/* ---------- login ---------- */
function entrar(nota){quem();let novo=false;
  box.innerHTML=`${HEAD}<h1>Entre para ver e assinar</h1>
  <p class="as-sub">Por segurança, só a pessoa cadastrada consegue abrir e assinar os seus documentos. Entre com o <b>mesmo e-mail do seu cadastro</b> na obra.</p>
  <p id="lgM" class="am ${nota&&nota[1]||''}"${nota?'':' hidden'}>${nota?nota[0]:''}</p>
  <section class="ac"><button type="button" class="ab lg-g" id="lgG">Entrar com Google</button><p class="lg-or">ou com e-mail e senha</p>
    <form id="lgF" novalidate><label class="af">E-mail<input id="lgE" type="email" autocomplete="email" inputmode="email"></label>
      <label class="af">Senha<input id="lgS" type="password" autocomplete="current-password"></label>
      <div class="abr"><button type="submit" class="ab sec" id="lgB">Entrar com e-mail e senha</button></div></form>
    <p class="as-sub" style="margin-top:10px"><button type="button" class="lk" id="lgEsq">Esqueci minha senha</button> · <button type="button" class="lk" id="lgNovo">Primeiro acesso: criar uma senha</button></p></section>`;
  const M=(t,k)=>{const m=$('lgM');m.className='am '+(k||'');m.innerHTML=t;m.hidden=false};
  $('lgG').onclick=async()=>{const pr=new GoogleAuthProvider();pr.setCustomParameters({prompt:'select_account'});
    try{await signInWithPopup(auth,pr)}catch(e){if(/popup-blocked|operation-not-supported/.test(String(e&&e.code))){try{await signInWithRedirect(auth,pr)}catch(x){M(esc(errAuth(x)),'bad')}}else M(esc(errAuth(e)),'bad')}};
  $('lgNovo').onclick=()=>{novo=!novo;$('lgB').textContent=novo?'Criar a senha e entrar':'Entrar com e-mail e senha';$('lgS').autocomplete=novo?'new-password':'current-password';
    $('lgNovo').textContent=novo?'Já tenho senha: entrar':'Primeiro acesso: criar uma senha';if(novo)M('Use o e-mail do seu cadastro e crie uma senha (mínimo 6 caracteres). Depois confirme o e-mail pelo link que vamos mandar.');else $('lgM').hidden=true};
  $('lgEsq').onclick=async()=>{const e=$('lgE').value.trim();if(!/^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(e)){M('Escreva o seu e-mail no campo acima e toque de novo em "Esqueci minha senha".','bad');$('lgE').focus();return}
    try{await sendPasswordResetEmail(auth,e);M(`Se houver conta com senha em <b>${esc(e)}</b>, mandamos um e-mail com o link para criar uma nova senha. Quem entra com Google recupera a senha pelo próprio Google.`,'ok')}catch(x){M(esc(errAuth(x)),'bad')}};
  $('lgF').onsubmit=async ev=>{ev.preventDefault();const e=$('lgE').value.trim(),p=$('lgS').value;if(!e||!p){M('Informe o e-mail e a senha.','bad');return}
    $('lgB').disabled=true;try{if(novo){const c=await createUserWithEmailAndPassword(auth,e,p);await sendEmailVerification(c.user).catch(()=>{})}else await signInWithEmailAndPassword(auth,e,p)}
    catch(x){M(esc(errAuth(x)),'bad');$('lgB').disabled=false}}}
// conta com e-mail e senha: o e-mail precisa ser confirmado (o link chega no e-mail) antes de abrir os documentos
function verificar(u){quem();box.innerHTML=`${HEAD}<h1>Confirme o seu e-mail</h1>
  <p class="as-sub">Mandamos um link para <b>${esc(u.email)}</b>. Abra o e-mail (veja também o spam), toque no link e volte aqui.</p>
  <div class="abr"><button type="button" class="ab" id="vfOk">Já confirmei</button><button type="button" class="ab sec" id="vfRe">Mandar o e-mail de novo</button></div><p id="vfM" class="as-sub" role="status"></p><p>${sairBtn}</p>`;
  $('vfOk').onclick=async()=>{try{await u.reload();const c=auth.currentUser;if(c&&c.emailVerified){await c.getIdToken(true);ir()}else $('vfM').textContent='Ainda não aparece como confirmado. Toque no link do e-mail e tente de novo.'}catch(e){$('vfM').textContent=errAuth(e)}};
  $('vfRe').onclick=async()=>{try{await sendEmailVerification(u);$('vfM').textContent='E-mail mandado de novo.'}catch(e){$('vfM').textContent=errAuth(e)}}}
// cadastro de responsável cujo e-mail é o de quem entrou (ou null)
async function meuCad(){try{const q=await getDocs(query(collection(db,'assinantes'),where('email','==',meEm()),limit(5)));const l=q.docs.map(d=>d.data()).filter(x=>x.ativo!==false);return l[0]||null}catch(e){return null}}
function naoE(nome){return `${HEAD}<h1>Assinaturas</h1><p class="am bad">${nome?`Este endereço é de <b>${esc(nome)}</b>, e`:'Este endereço de assinaturas'} não está ligado ao e-mail <b>${esc(meEm())}</b>.</p>
  <p class="as-sub">Se ele é seu, entre com o e-mail que está no seu cadastro, ou peça à equipe da obra para colocar este e-mail no seu cadastro de responsável.</p><p>${sairBtn}</p><div id="nmeu"></div>`}
async function meuLink(){const P=await meuCad();const d=$('nmeu');if(P&&d)d.innerHTML=`<p class="as-sub">O seu e-mail está cadastrado como <b>${esc(P.nome)}</b>.</p><button type="button" class="ab" id="nmGo">Abrir as minhas assinaturas</button>`,$('nmGo').onclick=()=>{pid=P.id;history.replaceState(null,'','?p='+pid+(/[?&]emu=1/.test(location.search)?'&emu=1':''));portal()}}
const get=async(c,id)=>{const s=await getDoc(doc(db,c,id));return s.exists()?s.data():null};

// quadro de assinatura (dedo ou mouse); devolve o PNG reduzido
function pad(host){host.innerHTML=`<canvas id="cv" width="900" height="300" aria-label="Quadro de assinatura"></canvas><div class="ar"><button type="button" class="ab sec" id="clr">Limpar</button></div>`;
  const cv=$('cv'),cx=cv.getContext('2d');cx.lineWidth=3;cx.lineCap='round';cx.lineJoin='round';cx.strokeStyle='#0B2A6B';let dn=false,last=null;const P={drew:false};
  const pt=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
  cv.addEventListener('pointerdown',e=>{dn=true;last=pt(e);try{cv.setPointerCapture(e.pointerId)}catch(x){}e.preventDefault()});
  cv.addEventListener('pointermove',e=>{if(!dn)return;const p=pt(e);cx.beginPath();cx.moveTo(last[0],last[1]);cx.lineTo(p[0],p[1]);cx.stroke();last=p;P.drew=true;e.preventDefault()});
  ['pointerup','pointercancel','pointerleave'].forEach(t=>cv.addEventListener(t,()=>{dn=false}));
  $('clr').onclick=()=>{cx.clearRect(0,0,cv.width,cv.height);P.drew=false};
  P.png=()=>{const t=document.createElement('canvas');t.width=450;t.height=150;t.getContext('2d').drawImage(cv,0,0,450,150);return t.toDataURL('image/png')};return P}

/* ---------- página pessoal ---------- */
async function portal(){quem();msg('Carregando as suas assinaturas…');
  let P;try{P=await get('assinantes',pid)}catch(e){if(e&&e.code==='permission-denied'){box.innerHTML=naoE('');return meuLink()}return msg('Não foi possível abrir a página: '+esc(e.message||e),'bad')}
  if(!P)return msg('Este endereço de assinaturas não existe ou foi removido.','bad');
  if(String(P.email||'')!==meEm()){box.innerHTML=naoE(P.nome);return meuLink()}
  if(P.ativo===false)return msg(`O cadastro de ${esc(P.nome)} para assinaturas está desativado. Fale com a equipe da obra.`,'bad');
  if(!P.assinatura||!P.perfil_em)return perfil(P,true);
  box.innerHTML=`${HEAD}<h1>Minhas assinaturas</h1><p class="as-sub"><b>${esc(P.nome)}</b> · ${esc(P.funcao||PAPEL[P.papel]||'')}</p>
    <div class="ar" style="justify-content:flex-start"><button type="button" class="ab sec" id="edp">Editar meu cadastro e assinatura padrão</button></div>
    <section class="ac"><h2>Para assinar</h2><div id="lp"><p class="as-sub">Carregando…</p></div></section>
    <section class="ac"><h2>Aguardando outra assinatura</h2><div id="la"></div></section>
    <section class="ac"><h2>Assinados e devolvidos</h2><div id="ls"></div></section>`;
  $('edp').onclick=()=>perfil(P,false);
  const toks=[...new Set(P.docs||[])].reverse().slice(0,300);
  const L=(await Promise.all(toks.map(t=>get('rdo_assin',t).then(a=>a&&Object.assign(a,{__t:t})).catch(()=>null)))).filter(Boolean);
  const deps=new Map();await Promise.all([...new Set(L.map(a=>a.dep).filter(Boolean))].map(d=>get('rdo_assin',d).then(x=>deps.set(d,x)).catch(()=>{})));
  const lib=a=>!a.dep||(deps.get(a.dep)||{}).status==='assinado';
  const it=(a,btn)=>{const R=a.resumo||{};return `<li class="ai"><div><b>${titulo(a)}</b><span>${esc([R.obra,R.equipe,R.trecho].filter(Boolean).join(' · '))} · como <b>${esc(PAPEL[a.papel]||a.papel)}</b>${a.status==='assinado'?` · assinado em ${quando(a.assinado_em)}`:a.status==='devolvido'?` · <b class="dv">devolvido para correção</b> em ${quando(a.devolvido_em)}`:a.status==='anulado'?' · <b class="dv">em correção</b> (o mesmo link volta a valer depois do reenvio)':depDv(a)?' · <b class="dv">devolvido na 1ª assinatura</b>':''}</span></div><button type="button" class="ab ${btn?'':'sec'}" data-open="${esc(a.__t)}">${btn?'Abrir e assinar':'Abrir'}</button></li>`};
  const depDv=a=>!!a.dep&&(deps.get(a.dep)||{}).status==='devolvido';
  const pend=L.filter(a=>a.status==='pendente'&&lib(a)),ag=L.filter(a=>a.status==='pendente'&&!lib(a)&&!depDv(a)),fe=L.filter(a=>a.status==='assinado'||a.status==='devolvido'||a.status==='anulado'||(a.status==='pendente'&&depDv(a))).sort((x,y)=>(y.assinado_em||y.devolvido_em||0)-(x.assinado_em||x.devolvido_em||0)).slice(0,50);
  $('lp').innerHTML=pend.length?`<ul class="al">${pend.map(a=>it(a,true)).join('')}</ul>`:'<p class="am ok">Nenhuma assinatura pendente para você.</p>';
  $('la').innerHTML=ag.length?`<ul class="al">${ag.map(a=>it(a,false)).join('')}</ul><p class="as-sub">Liberam depois da primeira assinatura (Engenheiro de Produção no RDO, Solicitante no RMP).</p>`:'<p class="as-sub">Nada aguardando.</p>';
  $('ls').innerHTML=fe.length?`<ul class="al">${fe.map(a=>it(a,false)).join('')}</ul>`:'<p class="as-sub">Nenhum documento assinado ou devolvido ainda.</p>';
  box.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openDoc(b.dataset.open,P))}

// cadastro da própria pessoa: nome completo, função e assinatura padrão
function perfil(P,primeiro){box.innerHTML=`${HEAD}<h1>${primeiro?'Cadastro para assinaturas':'Meu cadastro'}</h1>
  <p class="as-sub">${primeiro?'Antes da primeira assinatura, confirme os seus dados e desenhe a sua assinatura padrão. Ela será usada nos documentos que você assinar por esta página (RDO, RMP e outros).':'Altere os seus dados ou a assinatura padrão. Documentos já assinados não mudam.'}</p>
  <section class="ac"><label class="af">Nome completo<input id="nm" value="${esc(P.nome||'')}" maxlength="120" autocomplete="name"></label>
    <label class="af">Função<input id="fn" value="${esc(P.funcao||'')}" maxlength="80" placeholder="ex.: Engenheiro de Produção"></label>
    ${P.assinatura?`<p class="as-sub">Assinatura padrão atual:</p><img class="asig" src="${P.assinatura}" alt="Assinatura padrão atual"><p class="as-sub">Desenhe abaixo só se quiser trocar.</p>`:'<p class="as-sub">Assinatura padrão (dedo ou mouse):</p>'}
    <div id="pd"></div><button type="button" class="ab" id="sv">Salvar cadastro</button>${primeiro?'':' <button type="button" class="ab sec" id="vt">Voltar</button>'}<p id="em" class="am bad" hidden></p></section>`;
  const S=pad($('pd'));if($('vt'))$('vt').onclick=portal;
  $('sv').onclick=async()=>{const em=$('em');em.hidden=true;const nm=$('nm').value.trim(),fn=$('fn').value.trim();
    if(nm.length<3||!/\s/.test(nm)){em.textContent='Informe o nome completo (nome e sobrenome).';em.hidden=false;return}
    if(fn.length<2){em.textContent='Informe a função.';em.hidden=false;return}
    if(!S.drew&&!P.assinatura){em.textContent='Desenhe a sua assinatura padrão no quadro.';em.hidden=false;return}
    const o={nome:nm,funcao:fn,assinatura:S.drew?S.png():P.assinatura,perfil_em:Date.now()};$('sv').disabled=true;
    try{await updateDoc(doc(db,'assinantes',pid),o);Object.assign(P,o);portal()}
    catch(e){$('sv').disabled=false;em.textContent='Não foi possível salvar: '+(e.code==='permission-denied'?'cadastro desativado ou dados inválidos.':(e.message||e));em.hidden=false}}}

/* ---------- autocadastro pelo link de convite ---------- */
const PAPEL_SEL=[['eng','Engenheiro de Produção'],['enc','Encarregado'],['fis','Fiscal'],['apt','Apontador'],['outro','Outro']];
async function convite(){quem();msg('Carregando o convite…');
  let C;try{C=await get('assin_convites',cid)}catch(e){return msg('Não foi possível abrir o convite: '+esc(e.message||e),'bad')}
  if(!C)return msg('Este link de cadastro não existe ou foi cancelado. Peça um novo à equipe da obra.','bad');
  if(C.usado)return msg('Este link de cadastro já foi usado. Se o cadastro é seu, use o endereço da sua página de assinaturas; se não, peça um novo link.','bad');
  {const J=await meuCad();if(J){box.innerHTML=`${HEAD}<h1>Cadastro para assinaturas</h1><p class="am ok">O e-mail <b>${esc(meEm())}</b> já está cadastrado como <b>${esc(J.nome)}</b>.</p><button type="button" class="ab" id="cvGo">Abrir as minhas assinaturas</button><p>${sairBtn}</p>`;
    $('cvGo').onclick=()=>{pid=J.id;history.replaceState(null,'','?p='+pid+(/[?&]emu=1/.test(location.search)?'&emu=1':''));portal()};return}}
  box.innerHTML=`${HEAD}<h1>Cadastro para assinaturas</h1>
  <p class="as-sub">Preencha os seus dados e desenhe a sua assinatura padrão. O cadastro fica ligado ao e-mail <b>${esc(meEm())}</b>: é com ele que você entra para assinar. Depois você recebe o endereço da sua página de assinaturas, onde aparecem os documentos (RDO, RMP…) enviados para você assinar.</p>
  <section class="ac"><label class="af">Nome completo<input id="nm" maxlength="120" autocomplete="name"></label>
    <label class="af">Função<input id="fn" maxlength="80" placeholder="ex.: Engenheiro de Produção"></label>
    <label class="af">Assina como<select id="pp">${PAPEL_SEL.map(([k,t])=>`<option value="${k}"${C.papel===k?' selected':''}>${t}</option>`).join('')}</select></label>
    <p class="as-sub">Assinatura padrão (dedo ou mouse):</p><div id="pd"></div>
    <button type="button" class="ab" id="sv">Concluir cadastro</button><p id="em" class="am bad" hidden></p></section>`;
  const S=pad($('pd'));
  $('sv').onclick=async()=>{const em=$('em');em.hidden=true;const nm=$('nm').value.trim(),fn=$('fn').value.trim(),pp=$('pp').value;
    if(nm.length<3||!/\s/.test(nm)){em.textContent='Informe o nome completo (nome e sobrenome).';em.hidden=false;return}
    if(fn.length<2){em.textContent='Informe a função.';em.hidden=false;return}
    if(!S.drew){em.textContent='Desenhe a sua assinatura padrão no quadro.';em.hidden=false;return}
    const a=new Uint8Array(16);crypto.getRandomValues(a);const id=[...a].map(b=>b.toString(16).padStart(2,'0')).join(''),at=Date.now();
    $('sv').disabled=true;$('sv').textContent='Enviando…';
    try{const b=writeBatch(db);b.set(doc(db,'assinantes',id),{id,nome:nm,funcao:fn,papel:pp,ativo:true,docs:[],assinatura:S.png(),perfil_em:at,convite:cid,email:meEm(),criado_por:'autocadastro',criado_em:at});
      b.update(doc(db,'assin_convites',cid),{usado:true,usado_por:id,usado_em:at});await b.commit();
      pid=id;history.replaceState(null,'','?p='+id+(/[?&]emu=1/.test(location.search)?'&emu=1':''));const url=location.href;
      box.innerHTML=`${HEAD}<h1>Cadastro concluído</h1><p class="am ok">Obrigado, ${esc(nm)}. Este é o endereço da <b>sua página de assinaturas</b> — salve nos favoritos ou guarde a mensagem:</p>
        <p class="ac" style="word-break:break-all">${esc(url)}</p><p><button type="button" class="ab sec" id="cp">Copiar o endereço</button> <button type="button" class="ab" id="go2">Abrir minhas assinaturas</button></p>`;
      $('cp').onclick=()=>{(navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(()=>{$('cp').textContent='Copiado'},()=>prompt('Copie o endereço:',url))};$('go2').onclick=portal}
    catch(e){$('sv').disabled=false;$('sv').textContent='Concluir cadastro';em.textContent='Não foi possível cadastrar: '+(e.code==='permission-denied'?'o link já foi usado ou foi cancelado.':(e.message||e));em.hidden=false}}}

/* ---------- documento ---------- */
async function openDoc(t,P){quem();msg('Carregando o documento…');window.scrollTo(0,0);
  let A;try{A=await get('rdo_assin',t);if(!A)return msg('Este link de assinatura não existe ou foi cancelado.','bad')}
  catch(e){return msg('Não foi possível abrir o documento: '+esc(e.message||e),'bad')}
  // só assina a pessoa do documento, entrando com o e-mail do cadastro dela
  if(!P&&A.pessoa){try{const x=await get('assinantes',A.pessoa);if(x&&String(x.email||'')===meEm()&&x.ativo!==false){P=Object.assign(x,{id:A.pessoa});pid=A.pessoa}}catch(e){}}
  const dono=!!(P&&A.pessoa===P.id&&String(P.email||'')===meEm());
  let dep=null;if(A.dep){try{dep=await get('rdo_assin',A.dep)}catch(e){}}
  const R=A.resumo||{},rdo=tipoOf(A)==='RDO';
  // situação dos outros responsáveis do mesmo documento (mesma rodada)
  let G={};try{G=await assinaturasDoc(A,dep)}catch(e){}
  const mesma=x=>x&&x!==A&&x.envio===A.envio&&(x.rodada||0)===(A.rodada||0),dvG=Object.values(G).find(x=>mesma(x)&&x.status==='devolvido');
  const sit=x=>x.status==='anulado'?'<b class="dv">em correção</b> (assina de novo a versão corrigida)':x.status==='assinado'?`assinado por ${esc(x.assinado_nome)} em ${quando(x.assinado_em)}${x.assinado_email?` · conta ${esc(x.assinado_email)}`:''}${x.obs?`<br><i>Obs.: ${esc(x.obs)}</i>`:''}`:x.status==='devolvido'?`<b class="dv">devolvido para correção</b> por ${esc(x.devolvido_nome)} em ${quando(x.devolvido_em)}<br><i>${esc(x.devolvido_motivo||'')}</i>`:'';
  const assLin=p=>p===A.papel?(A.status==='pendente'?'você — pendente':sit(A)):G[p]&&mesma(G[p])?(sit(G[p])||'pendente'):dep&&dep.papel===p?(sit(dep)||'pendente'):'—';
  const DEPN=dep?(PAPEL[dep.papel]||'primeiro responsável'):'Engenheiro de Produção';
  box.innerHTML=`${HEAD}${P?'<p><button type="button" class="ab sec" id="bk">← Minhas assinaturas</button></p>':''}
    <h1>${titulo(A)}</h1>
    <p class="as-sub">${esc([R.obra,R.equipe,R.trecho].filter(Boolean).join(' · '))}</p>
    ${rdo&&R.dreno?`<dl class="ak"><div><dt>Drenos</dt><dd>${nf(R.n,0)}</dd></div><div><dt>Dreno raso</dt><dd>${nf(R.mdr,2)} m</dd></div><div><dt>Dreno profundo</dt><dd>${nf(R.mdp,2)} m</dd></div><div><dt>Saídas</dt><dd>${nf(R.nsai,0)} · ${nf(R.msai,2)} m</dd></div></dl>`:''}${rdo&&!R.dreno?`<dl class="ak"><div><dt>Segmentos</dt><dd>${nf(R.n,0)}</dd></div><div><dt>Usinado</dt><dd>${nf(R.usinado,2)} t</dd></div><div><dt>Aplicado</dt><dd>${nf(R.aplicado,2)} t</dd></div><div><dt>Sobra</dt><dd>${nf(R.sobra,2)} t</dd></div></dl>`:''}
    <section class="ac"><h2>Documento</h2><div id="pdfv"><p class="as-sub">Carregando o PDF…</p></div><p class="abr"><button type="button" id="pdfo" class="ab sec" hidden>Abrir o PDF em tela cheia</button><button type="button" id="pdfd" class="ab sec" hidden>Baixar o PDF</button></p><p class="as-sub" id="pdfs"></p></section>
    <section class="ac"><h2>Assinaturas</h2><ul class="al">${(rdo?['eng','enc','fis']:tipoOf(A)==='RMP'?['sol','fis']:[A.papel]).map(p=>`<li id="st-${p}"><b>${esc(PAPEL[p]||p)}</b><span>${assLin(p)}</span></li>`).join('')}</ul></section>
    <section class="ac" id="sig"></section>`;
  if($('bk'))$('bk').onclick=portal;
  loadPdf(A,dep);
  const S=$('sig'),papel=esc(PAPEL[A.papel]||A.papel);
  if(A.status==='assinado'){S.innerHTML=`<h2>Sua assinatura</h2><p class="am ok">Assinado como <b>${papel}</b> por ${esc(A.assinado_nome)} em ${quando(A.assinado_em)}${A.assinado_email?`, com a conta ${esc(A.assinado_email)}`:''}.${A.obs?`<br>Observação: ${esc(A.obs)}`:''}</p>${A.assinatura?`<img class="asig" src="${A.assinatura}" alt="Assinatura">`:''}`;return}
  if(A.status==='cancelado'){S.innerHTML=`<h2>Versão substituída</h2><p class="am">Este RDO foi corrigido e reenviado pelo apontador. Este link é da versão anterior e não precisa mais ser assinado: a nova versão chega com um link novo.</p>`;return}
  const CORR=rdo?'O apontador corrige e reenvia o <b>mesmo RDO</b>, com todas as informações. Depois da correção, todos assinam de novo a versão corrigida <b>por este mesmo link</b>.':'O documento corrigido volta para assinatura.';
  if(A.status==='devolvido'){S.innerHTML=`<h2>Devolvido para correção</h2><p class="am bad">Devolvido por ${esc(A.devolvido_nome)} em ${quando(A.devolvido_em)}: ${esc(A.devolvido_motivo||'')}<br>${CORR}</p>`;return}
  if(A.status==='anulado'){S.innerHTML=`<h2>RDO em correção</h2><p class="am bad">A fiscalização devolveu este documento para correção${A.anulado_motivo?': '+esc(String(A.anulado_motivo).replace(/^devolvido pelo fiscal: /,'')):''}.<br>${CORR}</p>`;return}
  if(dvG){S.innerHTML=`<h2>RDO em correção</h2><p class="am bad">${esc(PAPEL[dvG.papel]||'Um responsável')} (${esc(dvG.devolvido_nome||'')}) devolveu este documento para correção em ${quando(dvG.devolvido_em)}: ${esc(dvG.devolvido_motivo||'')}<br>${CORR}</p>`;return}
  if(dep&&dep.status==='devolvido'){S.innerHTML=`<h2>Assinatura · ${papel}</h2><p class="am bad">O ${esc(DEPN)} devolveu este documento para correção: ${esc(dep.devolvido_motivo||'')}<br>Não é preciso assinar: um novo documento será enviado depois da correção.</p>`;return}
  if(A.dep&&(!dep||dep.status!=='assinado')){S.innerHTML=`<h2>Assinatura · ${papel}</h2><p class="am">Este documento ainda aguarda a assinatura do <b>${esc(DEPN)}</b>. ${P?'Ele aparece em "Para assinar" assim que for liberado.':'O link continua valendo: abra de novo depois que ele assinar.'}</p>`;return}
  if(!dono){S.innerHTML=`<h2>Assinatura · ${papel}</h2>${A.pessoa?`<p class="am bad">Só <b>${esc(A.nome||'a pessoa cadastrada')}</b> pode assinar este documento, entrando com o e-mail do cadastro. Você entrou como <b>${esc(meEm())}</b>.</p><p class="as-sub">Se o documento é seu, entre com o e-mail que está no seu cadastro, ou peça à equipe da obra para colocar este e-mail no seu cadastro de responsável.</p>`
      :'<p class="am bad">Este documento foi enviado para alguém sem cadastro de assinatura. Peça à equipe da obra para cadastrar a pessoa (com o e-mail dela) e enviar o documento de novo.</p>'}<p>${sairBtn}</p>`;return}
  // pela página pessoal: assinatura padrão (pode trocar só neste documento)
  const useP=!!(P&&P.assinatura);
  S.innerHTML=`<h2>Assinatura · ${papel}</h2>
    ${useP?`<p>Assinar como <b>${esc(P.nome)}</b> · ${esc(P.funcao||'')}</p><div id="sd"><img class="asig" src="${P.assinatura}" alt="Sua assinatura padrão"><div class="ar" style="justify-content:flex-start"><button type="button" class="ab sec" id="outra">Usar outra assinatura neste documento</button></div></div>`
      :`<label class="af">Nome completo<input id="nm" value="${esc(A.nome||'')}" maxlength="120" autocomplete="name"></label><p class="as-sub">Assine no quadro abaixo (dedo ou mouse).</p><div id="sd"></div>`}
    <label class="af">Observação <small>(opcional ao assinar; obrigatória para devolver) — vai para o campo Observações do RDO</small><textarea id="ob" rows="3" maxlength="600"></textarea></label>
    <label class="ack"><input type="checkbox" id="ok"> Li o documento e confirmo o seu conteúdo.</label>
    <div class="abr"><button type="button" class="ab" id="go">${useP?'Assinar com a minha assinatura':'Assinar'}</button><button type="button" class="ab dvb" id="dv">Devolver para correção</button></div><p id="em" class="am bad" hidden></p>
    ${!P&&A.pessoa?`<p class="as-sub">Você também encontra este e os próximos documentos na sua página de assinaturas: <a href="?p=${esc(A.pessoa)}">abrir minhas assinaturas</a>.</p>`:''}`;
  let Pd=useP?null:pad($('sd'));bindDev(t,A,P,useP);
  if($('outra'))$('outra').onclick=()=>{Pd=pad($('sd'))};
  $('go').onclick=async()=>{const em=$('em');em.hidden=true;const nm=useP?P.nome:$('nm').value.trim();
    if(nm.length<3){em.textContent='Informe o nome completo.';em.hidden=false;return}
    if(Pd&&!Pd.drew){em.textContent='Faça a assinatura no quadro.';em.hidden=false;return}
    if(!$('ok').checked){em.textContent='Confirme que leu o documento.';em.hidden=false;return}
    const png=Pd?Pd.png():P.assinatura,ob=$('ob').value.trim().slice(0,600);
    $('go').disabled=true;$('go').textContent='Enviando…';
    try{const at=Date.now();await updateDoc(doc(db,'rdo_assin',t),{status:'assinado',assinado_nome:nm,...(useP&&P.funcao?{assinado_funcao:String(P.funcao).slice(0,80)}:{}),...(ob?{obs:ob}:{}),assinado_em:at,assinatura:png,ua:String(navigator.userAgent||'').slice(0,200),...contaDe('assinado')});
      S.innerHTML=`<h2>Assinatura registrada</h2><p class="am ok">Obrigado, ${esc(nm)}. O documento foi assinado como <b>${papel}</b> em ${quando(at)}, com a conta ${esc(meEm())}.${ob?`<br>Observação: ${esc(ob)}`:''}${rdo&&A.papel==='eng'?' A produção deste RDO já entra na base do aplicativo, e as assinaturas do encarregado e da fiscalização foram liberadas.':A.papel==='sol'?' A assinatura do fiscal foi liberada.':''}</p><img class="asig" src="${png}" alt="Assinatura">${P?'<p><button type="button" class="ab sec" id="bk2">← Minhas assinaturas</button></p>':''}`;
      if($('bk2'))$('bk2').onclick=portal;
      const li=$('st-'+A.papel);if(li)li.querySelector('span').textContent=`assinado por ${nm} em ${quando(at)}`;
      Object.assign(A,{status:'assinado',assinado_nome:nm,assinado_em:at,assinado_email:meEm(),assinatura:png,...(useP&&P.funcao?{assinado_funcao:P.funcao}:{})});loadPdf(A,dep)}
    catch(e){$('go').disabled=false;$('go').textContent='Assinar';em.textContent='Não foi possível registrar a assinatura: '+(e.code==='permission-denied'?'o documento já foi assinado, ainda aguarda a 1ª assinatura ou não está no seu nome.':(e.message||e));em.hidden=false}}}

// devolver para correção: o motivo (observação) é obrigatório; o RDO volta para o apontador corrigir e enviar de novo
function bindDev(t,A,P,useP){const b=$('dv');if(!b)return;b.onclick=async()=>{const em=$('em');em.hidden=true;const nm=useP?P.nome:($('nm')?$('nm').value.trim():'');const ob=$('ob').value.trim();
    if(nm.length<3){em.textContent='Informe o nome completo.';em.hidden=false;return}
    if(ob.length<5){em.textContent='Para devolver, escreva na observação o que precisa ser corrigido.';em.hidden=false;$('ob').focus();return}
    if(!confirm((tipoOf(A)==='RDO'?'Devolver este RDO para correção? Ele volta para o apontador corrigir, com todas as informações. Depois da correção, todos assinam de novo a versão corrigida pelos mesmos links.':'Devolver este documento para correção? O apontador corrige e envia de novo.')+(A.papel==='fis'?' As assinaturas já feitas pelos outros responsáveis também serão derrubadas.':'')))return;
    b.disabled=true;b.textContent='Enviando…';
    try{const at=Date.now(),dv={status:'devolvido',devolvido_nome:nm,...(useP&&P.funcao?{devolvido_funcao:String(P.funcao).slice(0,80)}:{}),devolvido_em:at,devolvido_motivo:ob.slice(0,600),ua:String(navigator.userAgent||'').slice(0,200),...contaDe('devolvido')};
      // devolução do fiscal derruba as demais assinaturas do mesmo documento (RDO: engenheiro e encarregado; RMP: solicitante), já feitas ou pendentes
      const outros=A.papel==='fis'?Object.entries(A.grupo||{}).filter(([p,k])=>p!=='fis'&&k&&k!==t).map(([p,k])=>k):[];
      if(outros.length){const st=await Promise.all(outros.map(k=>get('rdo_assin',k).then(x=>[k,x]).catch(()=>[k,null])));const b=writeBatch(db);b.update(doc(db,'rdo_assin',t),dv);
        for(const [k,x] of st)if(x&&x.envio===A.envio&&(x.status==='assinado'||x.status==='pendente'))b.update(doc(db,'rdo_assin',k),{status:'anulado',anulado_em:at,anulado_por_tok:t,anulado_motivo:'devolvido pelo fiscal: '+ob.slice(0,300)});
        await b.commit()}else await updateDoc(doc(db,'rdo_assin',t),dv);
      $('sig').innerHTML=`<h2>Devolvido para correção</h2><p class="am bad">Você devolveu o documento em ${quando(at)}: ${esc(ob)}<br>${tipoOf(A)==='RDO'?'O RDO voltou para o apontador corrigir, com todas as informações. Depois da correção, você assina a versão corrigida por este mesmo link.':'O apontador recebe o aviso no aplicativo, corrige e envia de novo.'}${A.papel==='fis'?' As demais assinaturas deste documento foram derrubadas e serão feitas de novo na versão corrigida.':''}</p>${P?'<p><button type="button" class="ab sec" id="bk2">← Minhas assinaturas</button></p>':''}`;if($('bk2'))$('bk2').onclick=portal}
    catch(e){b.disabled=false;b.textContent='Devolver para correção';em.textContent='Não foi possível devolver: '+(e.code==='permission-denied'?'o documento já foi assinado ou devolvido.':(e.message||e));em.hidden=false}}}

// PDF atual: o arquivo enviado + as assinaturas já feitas (carimbadas nos lugares do modelo), visto dentro da página (sem baixar)
const MM=72/25.4;
const winAnsi=t=>String(t||'').replace(/[‐-―]/g,'-').replace(/[^\x20-\x7E\xA0-\xFF·•…]/g,'?');
async function assinaturasDoc(A,dep){const S={};S[A.papel]=A;if(dep)S[dep.papel]=dep;const G=A.grupo||{};
  await Promise.all(Object.entries(G).filter(([p,t])=>t&&!S[p]).map(([p,t])=>get('rdo_assin',t).then(x=>{if(x)S[p]=x}).catch(()=>{})));return S}
async function carimbar(bytes,A,S,lay){const pdf=await PDFDocument.load(bytes),font=await pdf.embedFont(StandardFonts.Helvetica),rmp=tipoOf(A)==='RMP';let n=0;
  const txt=(pg,t,cx,ymm,fs,wmax)=>{let s=winAnsi(t),w=font.widthOfTextAtSize(s,fs);while(w>wmax*MM&&s.length>6){s=s.slice(0,-2);w=font.widthOfTextAtSize(s+'…',fs);if(w<=wmax*MM)s+='…'}
    w=font.widthOfTextAtSize(s,fs);pg.drawText(s,{x:cx*MM-w/2,y:pg.getHeight()-ymm*MM,size:fs,font})};
  for(const [p,s] of Object.entries(S)){if(!s||s.status!=='assinado')continue;let img=null;try{if(s.assinatura)img=await pdf.embedPng(s.assinatura)}catch(e){}
    const q=new Date(s.assinado_em).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}).replace(',','');n++;
    if(!rmp){const i={eng:0,enc:1,fis:2}[p];if(i==null)continue;const sx=148+i*48;   // rodapé do RDO (mesmas medidas do PDF do app)
      if(lay>=2){const sy=189.9;for(const pg of pdf.getPages()){const H=pg.getHeight();if(img)pg.drawImage(img,{x:(sx+3)*MM,y:H-(sy-9.4+10)*MM,width:30*MM,height:10*MM});
          const t=winAnsi(q),fs=4,w=font.widthOfTextAtSize(t,fs);pg.drawText(t,{x:(sx+40)*MM-w,y:H-(sy+0.2)*MM,size:fs,font})}}
      else{const sy=188.9;for(const pg of pdf.getPages()){if(img)pg.drawImage(img,{x:(sx+4)*MM,y:pg.getHeight()-(sy-9+10.5)*MM,width:32*MM,height:10.5*MM});
        txt(pg,`${s.assinado_nome}${s.assinado_funcao?' ('+s.assinado_funcao+')':''} · ${q}`,sx+20,sy+6.6,4.8,46)}}}
    else{const x0={sol:110,fis:324}[p];if(x0==null)continue;const P=v=>v*0.3627,pg=pdf.getPages()[0];   // quadros "Solicitante" e "Fiscal" do RMP
      if(img)pg.drawImage(img,{x:P(x0+22)*MM,y:pg.getHeight()-(P(540)+P(26))*MM,width:P(100)*MM,height:P(26)*MM});txt(pg,'assinado em '+q,P(x0+72),P(581.5),4,P(140))}}
  return {bytes:n?await pdf.save():bytes,n}}
let PDFU8=null,PDFNOME='documento.pdf';
async function loadPdf(A,dep){const v=$('pdfv'),id=A.pdf;if(!id){v.innerHTML='<p class="as-sub">PDF não anexado.</p>';return}
  try{const s=await getDoc(doc(db,'rdo_pdf',id));if(!s.exists()){v.innerHTML='<p class="as-sub">PDF não encontrado.</p>';return}
    const b64=String(s.data().pdf||'').replace(/^data:[^,]*,/,''),bin=atob(b64);let u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
    let n=0;try{const S=await assinaturasDoc(A,dep),r=await carimbar(u8,A,S,+s.data().lay||1);u8=r.bytes;n=r.n}catch(e){console.log('carimbo',e)}
    PDFU8=u8;const R=A.resumo||{};PDFNOME=`${String(R.numero||tipoOf(A)).replace(/[\\/:*?"<>|]+/g,'-')}_${R.data||''}${n?'_assinado':''}.pdf`;
    $('pdfs').textContent=n?`Documento atual, com ${n} assinatura${n>1?'s':''} já feita${n>1?'s':''}.`:'Documento atual, ainda sem assinaturas.';
    $('pdfo').hidden=false;$('pdfd').hidden=false;$('pdfo').onclick=()=>verPdf();
    $('pdfd').onclick=()=>{const u=URL.createObjectURL(new Blob([PDFU8],{type:'application/pdf'})),a=document.createElement('a');a.href=u;a.download=PDFNOME;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000)};
    await renderPdf(u8,v,Math.min(1400,(v.clientWidth||600)*2))}
  catch(e){v.innerHTML='<p class="as-sub">Não foi possível mostrar o PDF aqui; use "Baixar o PDF".</p>'}}
async function renderPdf(u8,v,w){if(!window.pdfjsLib){v.innerHTML='<p class="as-sub">Visualizador indisponível; use "Baixar o PDF".</p>';return}
  window.pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js';const pdf=await window.pdfjsLib.getDocument({data:u8.slice()}).promise;v.innerHTML='';
  for(let n=1;n<=pdf.numPages;n++){const pg=await pdf.getPage(n),vp0=pg.getViewport({scale:1}),vp=pg.getViewport({scale:w/vp0.width});
    const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;c.className='apg';c.setAttribute('aria-label','Página '+n);v.appendChild(c);await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise}}
// tela cheia dentro da própria página (o Chrome baixa o PDF em vez de abrir; assim funciona igual em todos os navegadores)
async function verPdf(){if(!PDFU8)return;let d=$('pdfFull');if(d)d.remove();d=document.createElement('div');d.id='pdfFull';d.className='pfull';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Documento em tela cheia');
  d.innerHTML='<div class="pfh"><button type="button" class="ab sec" id="pfMenos" aria-label="Diminuir">−</button><button type="button" class="ab sec" id="pfMais" aria-label="Aumentar">+</button><button type="button" class="ab sec" id="pfBaixar">Baixar</button><button type="button" class="ab" id="pfX">Fechar</button></div><div class="pfv" id="pfV"><p class="as-sub">Carregando…</p></div>';
  document.body.appendChild(d);document.body.style.overflow='hidden';let z=1;const V=$('pfV');const zoom=()=>{V.querySelectorAll('canvas').forEach(c=>{c.style.width=(z*100)+'%'})};
  $('pfX').onclick=()=>{d.remove();document.body.style.overflow=''};$('pfMais').onclick=()=>{z=Math.min(3,z+0.5);zoom()};$('pfMenos').onclick=()=>{z=Math.max(1,z-0.5);zoom()};$('pfBaixar').onclick=()=>$('pdfd').click();
  d.addEventListener('keydown',e=>{if(e.key==='Escape')$('pfX').click()});$('pfX').focus();
  try{await renderPdf(PDFU8,V,Math.min(2600,(window.innerWidth||1000)*2.5));zoom()}catch(e){V.innerHTML='<p class="as-sub">Não foi possível mostrar o PDF.</p>'}}

// arquivos do RDO (links "JSON" e "Excel" no rodapé do PDF): ?a=<token>&f=json|xlsx
async function arquivo(t,f){msg('Buscando os arquivos do RDO…');
  try{const s=await getDoc(doc(db,'rdo_arq',t));if(!s.exists()){msg('Arquivos do RDO não encontrados. O RDO pode ter sido excluído.','bad');return}
    const A=s.data(),nome=String(A.nome||'RDO').replace(/[^\w.-]+/g,'_');
    const baixar=k=>{let blob,fn;if(k==='xlsx'){if(!A.xlsx)return false;const bin=atob(A.xlsx),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
        blob=new Blob([u],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});fn=nome+'.xlsx'}else{blob=new Blob([A.json],{type:'application/json'});fn=nome+'.json'}
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return true};
    box.innerHTML=HEAD+`<h1>Arquivos do RDO</h1><p class="as-sub">${esc(nome)}</p><div class="abr"><button type="button" class="ab" id="arJ">Baixar JSON</button>${A.xlsx?'<button type="button" class="ab" id="arX">Baixar Excel</button>':''}</div><p class="as-sub" id="arM" role="status"></p>`;
    $('arJ').onclick=()=>baixar('json');if($('arX'))$('arX').onclick=()=>baixar('xlsx');
    if(f==='json'||f==='xlsx')$('arM').textContent=baixar(f)?'O download foi iniciado. Se não começar, toque no botão acima.':'O Excel não está disponível para este RDO; baixe o JSON.'}
  catch(e){msg('Não foi possível buscar os arquivos ('+esc(e&&e.message||e)+'). Confira a internet e tente de novo.','bad')}}

// início (no fim do arquivo: as funções acima já estão definidas)
if(!cfg){msg('Configuração do servidor indisponível.','bad')}
else if(!okId(tok)&&!okId(pid)&&!okId(cid)&&!okId(aid)){msg('Link inválido. Confira o endereço recebido.','bad')}
else{const app=initializeApp(cfg);db=getFirestore(app);auth=getAuth(app);
  if(/[?&]emu=1/.test(location.search)||cfg.emulator){connectFirestoreEmulator(db,'127.0.0.1',8080);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true})}
  // arquivos do RDO (links do PDF) continuam sem login; o resto exige login
  if(okId(aid))arquivo(aid,afmt);
  else{getRedirectResult(auth).catch(e=>entrar([esc(errAuth(e)),'bad']));let ult=null;
    onAuthStateChanged(auth,u=>{const k=u?u.uid+':'+u.emailVerified:'';if(k===ult)return;ult=k;
      if(!u)return entrar();const senha=(u.providerData||[]).every(p=>p.providerId==='password');if(senha&&!u.emailVerified)return verificar(u);ir()})}}
function ir(){if(okId(cid))convite();else if(okId(pid))portal();else openDoc(tok,null)}
