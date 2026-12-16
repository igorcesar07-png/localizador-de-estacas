// Localizador de Estacas — login, permissões e administração (Firebase Auth + Firestore)
// A base do projeto só é entregue pelo servidor a usuários ativos e autorizados (ver firestore.rules).
import {initializeApp} from 'firebase/app';
import {getAuth,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithRedirect,signInWithCredential,getRedirectResult,signInWithEmailAndPassword,
  createUserWithEmailAndPassword,sendPasswordResetEmail,sendEmailVerification,signOut,connectAuthEmulator,updateProfile,
  setPersistence,indexedDBLocalPersistence,browserLocalPersistence} from 'firebase/auth';
import {initializeFirestore,persistentLocalCache,persistentSingleTabManager,memoryLocalCache,doc,getDoc,getDocFromServer,setDoc,collection,getDocs,
  updateDoc,deleteDoc,arrayUnion,arrayRemove,runTransaction,serverTimestamp,connectFirestoreEmulator,onSnapshot,query,where,orderBy,limit,writeBatch,getDocFromCache,waitForPendingWrites,enableNetwork,setLogLevel,startAfter,deleteField,documentId} from 'firebase/firestore';
import {getMessaging,getToken,deleteToken,isSupported as msgSupported} from 'firebase/messaging';
import {getStorage,ref as sRef,uploadBytes,getDownloadURL,deleteObject} from 'firebase/storage';

const doSignOut=()=>{try{window.NATIVE&&NATIVE.googleSignOut&&NATIVE.googleSignOut()}catch(e){}return signOut(auth)};
const ADMIN='igordalmolin.eng@gmail.com';
// funcionalidades dentro das páginas (2ª camada de permissões): marcadas por padrão; desmarcada = oculta para o perfil/usuário
const MAPFEATS=[{k:'exec',t:'Camada de executados (produção)'},{k:'rev',t:'Revisões do projeto (camada e "o que mudou")'},
  {g:'Janela do segmento executado (ao tocar no mapa)'},
  {k:'pf_cls',t:'Classificação'},{k:'pf_data',t:'Executado em (data)'},{k:'pf_loc',t:'Pista, faixa e estacas'},{k:'pf_exec',t:'Solução executada'},
  {k:'pf_proj',t:'Solução de projeto e revisão'},{k:'pf_dim',t:'Dimensões'},{k:'pf_qtd',t:'Quantidade'},{k:'pf_eq',t:'Equipe'},
  {k:'pf_rmp',t:'RMP'},{k:'pf_mot',t:'Motivo'},{k:'pf_prim',t:'1ª execução'},{k:'pf_fotos',t:'Fotos do RMP e link do Controle de RMPs'}];
export const PAGES=[
  {k:'localizacao',t:'Localização estaca',acts:['view'],help:{view:'Ver a estaca atual pelo GPS'}},
  {k:'mapa',t:'Estacas BR-277 B2+B3 (mapa)',acts:['view'],help:{view:'Ver mapa, soluções e filtros'},feats:MAPFEATS},
  {k:'mapab4',t:'Estacas BR-373 B4 (mapa)',acts:['view'],help:{view:'Ver mapa, soluções e filtros da BR-373 B4'},feats:MAPFEATS},
  {k:'calculadora',t:'Calculadora de programação',acts:['view','create','edit'],help:{view:'Calcular trechos',create:'Emitir o relatório da programação',edit:'Alterar larguras, espessuras e densidade'}},
  {k:'histprog',t:'Histórico de programações',acts:['view','create','edit','delete'],help:{view:'Consultar, abrir e emitir de novo o relatório das programações salvas (precisa também da Calculadora)',create:'Salvar programações validadas no histórico (e alterar as próprias)',edit:'Alterar programações salvas por qualquer usuário',delete:'Excluir programações do histórico (exclusão lógica)'}},
  {k:'analise',t:'Análise por km',acts:['view'],help:{view:'Ver o painel por km, simular a programação e exportar'}},
  {k:'marcos',t:'Marcos do trecho',acts:['view','create','edit','delete'],help:{view:'Ver o mapa com bota-esperas, rotatórias, perímetros urbanos, entradas, água outorgada e observações',create:'Adicionar e importar marcos',edit:'Editar e reposicionar marcos',delete:'Excluir marcos'}},
  {k:'levbe',t:'Levantamento de Bota-Espera',acts:['view','create','edit','delete'],help:{view:'Ver a página, a lista de registros e exportar Excel/CSV',create:'Registrar bota-esperas (e complementar ou desfazer os próprios registros)',edit:'Corrigir e complementar registros de qualquer usuário',delete:'Excluir registros de qualquer usuário (exclusão lógica)'}},
  {k:'levpat',t:'Levantamento de Patologias',acts:['view','create','edit','delete'],help:{view:'Ver a página, a lista de ocorrências e exportar Excel/CSV',create:'Registrar panelas (e complementar ou desfazer as próprias ocorrências)',edit:'Corrigir e complementar ocorrências de qualquer usuário',delete:'Excluir ocorrências de qualquer usuário (exclusão lógica)'}},
  {k:'panoreg',t:'Registros por pano',acts:['view','create','edit','delete'],help:{view:'Ver a página, os registros e as fotos de cada pano e exportar Excel/ZIP',create:'Registrar informações e fotos nos panos (e corrigir os próprios registros)',edit:'Corrigir registros de qualquer usuário',delete:'Excluir registros de qualquer usuário (exclusão lógica)'}},
  {k:'foto',t:'Foto georreferenciada',acts:['view','create','delete'],help:{view:'Abrir a câmera e a galeria',create:'Tirar e gravar fotos (as fotos também vão para o Histórico de fotos)',delete:'Excluir fotos'}},
  {k:'fotohist',t:'Histórico de fotos',acts:['view','delete'],help:{view:'Ver as fotos georreferenciadas de todos os usuários, por dia, equipe, km ou usuário',delete:'Excluir fotos do histórico (de qualquer usuário)'}},
  {k:'producao',t:'Produção executada',acts:['view','create'],help:{view:'Ver os segmentos executados importados da planilha de produção, as pendências e o histórico de importações',create:'Vincular a pasta da planilha (monitoramento automático) e importar o arquivo manualmente'},
    feats:[{k:'mapalink',t:'Botão "ver no mapa" em cada segmento'}]},
  {k:'rmp',t:'Controle de RMPs',acts:['view','create'],help:{view:'Ver os RMPs da produção executada, o que falta em cada um e exportar o relatório de pendências',create:'Registrar o motivo e as fotos dos RMPs (RMP assinado, patologia e espessura)'}},
  {k:'rdo',t:'RDO de massa',acts:['view','create','edit'],help:{view:'Abrir o RDO de massa, ver os envios, conferir com a planilha de produção e exportar a planilha',create:'Apontar e enviar o RDO do dia para validação',edit:'Validar ou devolver os RDOs enviados (validado = produção executada)'},
    feats:[{g:'RDO compartilhado da equipe no dia'},{k:'seg',t:'Alterar os segmentos e os dados do RDO (precisa de "Criar")'},{k:'foto',t:'Adicionar fotos aos segmentos (antes, durante e depois)'},{k:'coment',t:'Enviar comentários e mensagens no RDO'},{g:'RDO da Aplicação'},{k:'apl',t:'Lançamento de caminhões – RDO da Aplicação (ler o QR do ticket da balança, vincular aos panos, metros e horários, corrigir e excluir lançamentos) — vem desmarcada',off:true}]},
  {k:'rdcad',t:'Cadastros e assinaturas (gerência)',acts:['view'],help:{view:'Central de RDOs, validação dos envios, responsáveis e assinaturas, projetos de massa e quem altera os segmentos de cada equipe (a validação também precisa de "Editar" no RDO de massa)'}},
  {k:'relatorios',t:'Relatórios',acts:['view','create','edit','delete'],help:{view:'Ver e exportar PDF/Excel',create:'Importar planilha e concluir programações',edit:'Reabrir programações',delete:'Remover dados importados e registros'}}];
const ACTS={view:'Visualizar',create:'Criar',edit:'Editar',delete:'Excluir'};

const cfg=window.FIREBASE_CONFIG;
if(cfg&&/\.(web\.app|firebaseapp\.com)$/.test(location.hostname))cfg.authDomain=location.hostname; // login no mesmo domínio (iPhone/PWA)
const emu=/[?&]emu=1/.test(location.search)||(cfg&&cfg.emulator);
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const normEmail=e=>String(e||'').trim().toLowerCase();

/* ---------------- tela de acesso ---------------- */
const CSS=`
#gate{position:fixed;inset:0;z-index:9000;background:var(--plate,#141715);color:var(--plate-ink,#fff);display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto;font-family:var(--body,system-ui)}
#gate .gbox{width:min(420px,100%);background:#1C211E;border:1px solid #2D3430;border-radius:18px;padding:22px 20px;box-shadow:0 20px 60px rgba(0,0,0,.4)}
#gate h1{margin:0 0 2px;font:700 22px var(--cond,system-ui);letter-spacing:.02em}#gate .gsub{margin:0 0 18px;color:#A9B3AD;font-size:13.5px}
#gate .glogo{display:flex;gap:10px;align-items:center;margin-bottom:14px}#gate .glogo img{height:26px;background:#fff;border-radius:6px;padding:4px 6px}
#gate label{display:block;font:600 13px var(--body);color:#C9D1CC;margin:10px 0 4px}
#gate input{width:100%;box-sizing:border-box;min-height:48px;border-radius:12px;border:1px solid #39413C;background:#111412;color:#fff;font:500 16px var(--body);padding:0 12px}
#gate .gbtn{width:100%;min-height:50px;border-radius:12px;border:0;font:700 15.5px var(--body);cursor:pointer;margin-top:12px}
#gate .gpri{background:#F2B705;color:#111}#gate .ggoo{background:#fff;color:#1A1A1A;display:flex;align-items:center;justify-content:center;gap:10px}
#gate .gsec{background:transparent;color:#fff;border:1px solid #4A534E}
#gate .glink{background:none;border:0;color:#F2B705;font:600 13.5px var(--body);cursor:pointer;padding:8px 0;margin-top:6px}
#gate .gor{display:flex;align-items:center;gap:10px;color:#7E8984;font-size:12px;margin:16px 0 4px}#gate .gor::before,#gate .gor::after{content:'';flex:1;height:1px;background:#2D3430}
#gate .gmsg{margin:12px 0 0;font-size:13.5px;line-height:1.4;border-radius:10px;padding:10px 12px;background:#10263F;color:#CFE3FF}#gate .gmsg.bad{background:#3D1512;color:#FFD9D5}#gate .gmsg.ok{background:#16402B;color:#C9F2DA}
#gate .gwho{font-size:14px;margin:6px 0 0}#gate .gwho b{display:block;font-size:16px}
#gate .gspin{width:34px;height:34px;border-radius:50%;border:3px solid #39413C;border-top-color:#F2B705;animation:gsp 1s linear infinite;margin:10px auto}@keyframes gsp{to{transform:rotate(360deg)}}
.duser{margin:10px 0 0;padding:10px 0 0;border-top:1px solid var(--line,#ddd);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px}
.duser b{display:block;font-size:14px}.duser button{min-height:38px;border-radius:10px;border:1px solid var(--line,#ccc);background:transparent;color:inherit;font:600 13px var(--body);padding:0 12px;cursor:pointer}
/* administração */
#admRoot{max-width:1100px;margin:0 auto;padding:14px 14px 60px}
.adm-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.adm-tabs button{min-height:42px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font:700 14px var(--body);padding:0 16px;cursor:pointer}.adm-tabs button[aria-pressed="true"]{background:var(--ink);color:var(--surface)}
.adm-card{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}
.adm-card h2{margin:0 0 10px;font:700 13px var(--body);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);display:flex;justify-content:space-between;align-items:center;gap:8px}
.adm-list{display:grid;gap:6px}.adm-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--surface);cursor:pointer;text-align:left;font:inherit;color:inherit;width:100%}
.adm-row:hover{background:var(--surface-2)}.adm-row b{display:block;font-size:15px}.adm-row small{color:var(--muted);font-size:12.5px;display:block;overflow:hidden;text-overflow:ellipsis}
.adm-st{font:700 11px var(--body);border-radius:6px;padding:3px 8px;color:#fff;white-space:nowrap}.st-on{background:#1E7A4C}.st-off{background:#7A2B2B}.st-wait{background:#B07A00}.st-inv{background:#1A73E8}.st-adm{background:#111}
.adm-btn{min-height:44px;border-radius:12px;border:0;background:var(--ink);color:var(--surface);font:700 14.5px var(--body);padding:0 16px;cursor:pointer}.adm-btn.sec{background:var(--surface);color:var(--ink);border:1px solid var(--line)}.adm-btn.red{background:#C8101A;color:#fff}.adm-btn.yel{background:#F2B705;color:#111}
.adm-btn.adm-del{margin-left:6px;background:transparent;color:#B42318;border:1px solid #F3B4B4}.adm-vt{width:100%;border-collapse:collapse;font-size:13px;margin:8px 0}.adm-vt th,.adm-vt td{border-bottom:1px solid var(--line);padding:6px;text-align:left;vertical-align:middle}.adm-vt small{display:block;color:var(--muted)}.adm-vt input{min-height:34px;width:100%;box-sizing:border-box}.adm-vrev{max-width:120px}.adm-ck{display:flex;align-items:center;gap:6px}.adm-ck input{width:auto}.adm-vf{align-items:end}.adm-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:10px}
.adm-form label{display:flex;flex-direction:column;gap:4px;font:600 13px var(--body);color:var(--muted)}
.adm-form input,.adm-form select{min-height:46px;border-radius:10px;border:1px solid var(--line);background:var(--surface-2);color:var(--ink);font:600 16px var(--body);padding:0 10px}
.adm-mx{width:100%;border-collapse:collapse;font-size:14px}.adm-mx th{font:700 12px var(--body);color:var(--muted);text-align:center;padding:6px 4px;border-bottom:1px solid var(--line)}.adm-mx th:first-child{text-align:left}
.adm-mx td{border-bottom:1px solid var(--line);padding:8px 4px;text-align:center}.adm-mx td:first-child{text-align:left;font-weight:600}.adm-mx td small{display:block;color:var(--muted);font-weight:500;font-size:11.5px}
.adm-mx input{width:24px;height:24px;accent-color:#1E7A4C}.adm-mx .na{color:var(--muted);font-size:12px}
.adm-mx tr.adm-fr td{text-align:left;padding:0 4px 8px 14px;font-weight:500;border-top:0}.adm-fr summary{cursor:pointer;font:600 12.5px var(--body);color:var(--muted);padding:2px 0}
.adm-feats{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 14px;padding:6px 0 2px}.adm-feats label{display:flex;align-items:center;gap:8px;font:500 13px var(--body)}.adm-feats input{width:20px;height:20px}
.adm-fg{grid-column:1/-1;font:700 12px var(--body);color:var(--muted);margin-top:6px;text-transform:uppercase;letter-spacing:.06em}
.adm-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.adm-note{font-size:13px;color:var(--muted);margin:6px 0 0;line-height:1.4}
.adm-msg{margin:8px 0;padding:10px 12px;border-radius:10px;font-size:14px;background:var(--surface-2)}.adm-msg.ok{background:#E2F4EA;color:#14532D}.adm-msg.bad{background:#FDE8E6;color:#7A1A12}
.adm-toggle{display:flex;align-items:center;gap:8px;font:600 14px var(--body);margin:6px 0}.adm-toggle input{width:22px;height:22px}
@media (max-width:600px){.adm-mx{font-size:13px}.adm-mx td small{display:none}}
`;
function injectCss(){if($('authCss'))return;const s=document.createElement('style');s.id='authCss';s.textContent=CSS;document.head.appendChild(s)}
function gate(html){injectCss();let g=$('gate');if(!g){g=document.createElement('div');g.id='gate';document.body.appendChild(g)}g.hidden=false;
  g.innerHTML=`<div class="gbox"><div class="glogo"><img src="logo_neovia.png" alt="Neovia"><img src="logo_via.png" alt="Via Araucária"></div><h1>Localizador de Estacas</h1><p class="gsub">Neovia Restauração - Irati-PR</p>${html}</div>`;return g}
const closeGate=()=>{const g=$('gate');if(g)g.remove()};
const errTxt=e=>{const c=e&&e.code||'';return ({
  'auth/invalid-credential':'E-mail ou senha incorretos.','auth/wrong-password':'E-mail ou senha incorretos.','auth/user-not-found':'E-mail ou senha incorretos.',
  'auth/email-already-in-use':'Este e-mail já tem conta. Use "Entrar".','auth/weak-password':'A senha precisa de pelo menos 6 caracteres.',
  'auth/invalid-email':'E-mail inválido.','auth/popup-closed-by-user':'Login cancelado.','auth/network-request-failed':'Sem conexão com a internet.',
  'auth/too-many-requests':'Muitas tentativas. Aguarde alguns minutos.','permission-denied':'Acesso negado pelo servidor.','unavailable':'Sem conexão com o servidor.'})[c]||((e&&e.message)||String(e))};

if(!cfg){gate(`<div class="gmsg bad">Configuração do Firebase ausente. A publicação ainda não foi concluída.</div>`);throw new Error('sem FIREBASE_CONFIG')}
const app=initializeApp(cfg);
const auth=getAuth(app);
let db;
try{db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentSingleTabManager(),cacheSizeBytes:300*1024*1024})})}catch(e){db=initializeFirestore(app,{localCache:memoryLocalCache()})}
if(emu&&/[?&]fsdebug=1/.test(location.search))setLogLevel('debug'); // só nos testes (emulador)
if(emu){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080)}
// Cloud Storage (fotos grandes): só fora do emulador e com o bucket na configuração; sem ele as fotos seguem no Firestore como antes
let stg=null;try{if(!emu&&cfg.storageBucket)stg=getStorage(app)}catch(e){stg=null}
const b64Blob=u=>{const [h,d]=String(u).split(',');const mime=(h.match(/data:([^;]+)/)||[])[1]||'image/jpeg',bin=atob(d||''),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:mime})};
const blobB64=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(b)});
const stUp=async(path,blob,meta)=>{const r=sRef(stg,path);await uploadBytes(r,blob,{contentType:blob.type||'image/jpeg',customMetadata:meta||{}});return getDownloadURL(r)};
// foto do Storage como dataURL (PDF e relatórios); exige CORS no bucket — sem ele devolve a própria URL (só exibição)
const stGet=async url=>{try{const r=await fetch(url);if(!r.ok)throw new Error(r.status);return await blobB64(await r.blob())}catch(e){return null}};
setPersistence(auth,indexedDBLocalPersistence).catch(()=>setPersistence(auth,browserLocalPersistence).catch(()=>{}));

/* ---------------- telas de login ---------------- */
let mode='in';
function loginScreen(msg,kind){
  const g=gate(`
    <button type="button" class="gbtn ggoo" id="gGoogle"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.8 6.1C12.4 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.8-6.1a24 24 0 0 0 0 21.6l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4-13.5-9.6l-7.8 6.1C6.6 42.6 14.6 48 24 48z"/></svg>Entrar com Google</button>
    <div class="gor">ou com e-mail</div>
    <form id="gForm" novalidate>
      ${mode==='up'?'<label for="gName">Nome</label><input id="gName" autocomplete="name" required>':''}
      <label for="gEmail">E-mail</label><input id="gEmail" type="email" autocomplete="username" required>
      <label for="gPass">Senha</label><input id="gPass" type="password" autocomplete="${mode==='up'?'new-password':'current-password'}" minlength="6" required>
      <button type="submit" class="gbtn gpri">${mode==='up'?'Criar conta':'Entrar'}</button>
    </form>
    <button type="button" class="glink" id="gMode">${mode==='up'?'Já tenho conta: entrar':'Primeiro acesso: criar conta'}</button>
    ${mode==='in'?'<button type="button" class="glink" id="gReset" style="float:right">Esqueci a senha</button>':''}
    <p class="gsub" style="margin:12px 0 0;clear:both">Contas novas começam sem acesso: o administrador libera as páginas.</p>
    ${msg?`<div class="gmsg ${kind||''}">${esc(msg)}</div>`:''}`);
  $('gGoogle').onclick=async()=>{if(window.NATIVE&&NATIVE.googleIdToken){try{loginScreen('Entrando com Google…');const t=await NATIVE.googleIdToken();await signInWithCredential(auth,GoogleAuthProvider.credential(t))}catch(e){loginScreen(/cancel/i.test(String(e&&e.message))?'Login cancelado.':errTxt(e),'bad')}return}
  try{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
      const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
      if(standalone&&!emu)await signInWithRedirect(auth,p);else await signInWithPopup(auth,p)}catch(e){if(e.code==='auth/popup-blocked'){try{await signInWithRedirect(auth,new GoogleAuthProvider())}catch(x){loginScreen(errTxt(x),'bad')}}else loginScreen(errTxt(e),'bad')}};
  $('gMode').onclick=()=>{mode=mode==='up'?'in':'up';loginScreen()};
  if($('gReset'))$('gReset').onclick=async()=>{const e=$('gEmail').value.trim();if(!e){loginScreen('Digite seu e-mail e toque em "Esqueci a senha".','bad');return}
    try{await sendPasswordResetEmail(auth,e);loginScreen('Se o e-mail tiver conta, enviamos o link para criar uma nova senha.','ok')}catch(x){loginScreen(errTxt(x),'bad')}};
  $('gForm').onsubmit=async ev=>{ev.preventDefault();const e=$('gEmail').value.trim(),p=$('gPass').value;
    try{if(mode==='up'){const n=$('gName').value.trim();window.__pendingName=n;const c=await createUserWithEmailAndPassword(auth,e,p);if(n)await updateProfile(c.user,{displayName:n});sendEmailVerification(c.user).catch(()=>{})}
      else await signInWithEmailAndPassword(auth,e,p)}catch(x){loginScreen(errTxt(x),'bad')}};
}
function waitScreen(u,title,txt){
  gate(`<div class="gwho">Conectado como<b>${esc(u.displayName||u.email)}</b>${esc(u.email)}</div>
    <div class="gmsg">${esc(title)} ${esc(txt)}</div>
    <button type="button" class="gbtn gsec" id="gRetry">Verificar de novo</button><button type="button" class="gbtn gsec" id="gOut">Sair</button>`);
  $('gRetry').onclick=()=>location.reload();$('gOut').onclick=()=>doSignOut().then(()=>location.reload())}

/* ---------------- modo offline: leitura da entrada e sincronização ---------------- */
// Lê um documento para abrir o app. Com internet: espera a resposta do servidor por até "ms" (sem mudança, o servidor
// só confirma); se demorar, abre com o que está guardado no aparelho. Sem internet: abre direto com o do aparelho.
// O ouvinte continua ligado: quando o servidor tiver uma versão nova, o painel de sincronização avisa.
const NEWDATA=new Map(),LIVE=[];
function fresh(ref,label,sig,ms=5000){return new Promise((res,rej)=>{let done=false,cached=null,used=null;
  const fin=s=>{if(done)return;done=true;used=sig(s);res(s)};
  const wait=setTimeout(()=>{if(!done&&cached)fin(cached)},ms),dead=setTimeout(()=>{if(!done){done=true;const e=new Error('Sem conexão com o servidor.');e.code='unavailable';rej(e)}},45000);
  const un=onSnapshot(ref,{includeMetadataChanges:true},s=>{
      if(!done){if(!s.metadata.fromCache){clearTimeout(wait);clearTimeout(dead);fin(s);return}
        if(s.exists()){cached=s;if(!navigator.onLine){clearTimeout(wait);clearTimeout(dead);fin(s)}}
        else if(!navigator.onLine){clearTimeout(wait);clearTimeout(dead);done=true;const e=new Error('offline sem cache');e.code='offline-nocache';rej(e)}
        return}
      if(s.metadata.hasPendingWrites){used=sig(s);return}   // alteração feita neste aparelho: já está aplicada
      if(!s.metadata.fromCache&&label&&sig(s)!==used){NEWDATA.set(label,true);SYNC.msg='';syncUi()}},  // aviso de dados novos substitui a mensagem da última sincronização
    e=>{clearTimeout(wait);clearTimeout(dead);if(!done){done=true;rej(e)}});
  LIVE.push(un)})}
const sigBase=s=>s.exists()?String(s.data().version||''):'-';
const sigJson=s=>s.exists()?JSON.stringify(s.data().perms||{})+'|'+String(s.data().active)+'|'+String(s.data().profile||''):'-';
// gravações: entram na fila do aparelho na hora; o app não fica esperando o servidor (sem internet, seguem quando houver conexão)
const SYNC={pend:0,queued:false,err:'',last:0,busy:false,msg:''};
function track(p){SYNC.pend++;syncUi();Promise.resolve(p).then(()=>{SYNC.last=Date.now()},e=>{SYNC.err=errTxt(e)}).finally(()=>{SYNC.pend=Math.max(0,SYNC.pend-1);syncUi()});return p}
const soft=p=>{track(p);return Promise.race([p,new Promise(r=>setTimeout(r,1500))])};
function watchPending(){SYNC.queued=true;syncUi();waitForPendingWrites(db).then(()=>{SYNC.queued=false;SYNC.last=Date.now();syncUi()},()=>{SYNC.queued=false;syncUi()})}
const hhmm=t=>new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
const SYNC_CSS=`.dsync{margin:12px 0 0;padding:10px;border:1px solid var(--plate-line,#ddd);border-radius:12px;background:var(--plate-2,transparent);color:var(--plate-ink,inherit);display:grid;gap:8px;font-size:13px;flex:none}
.dsync .dsst{display:flex;align-items:center;gap:8px;line-height:1.35}.dsync .dsst i{flex:none;width:10px;height:10px;border-radius:50%;background:#1E8E4E}
.dsync.off .dsst i{background:#9AA39D}.dsync.pend .dsst i{background:#E3A008}.dsync.new .dsst i{background:#1A73E8}.dsync.err .dsst i{background:#C0392B}
.dsync button{min-height:44px;border-radius:10px;border:0;background:var(--accent,#161A18);color:var(--accent-ink,#fff);font:700 14px var(--body);cursor:pointer}.dsync button:disabled{opacity:.6;cursor:default}
.dsync small{color:var(--plate-muted,#56605A);font-size:12px;line-height:1.35}
html.sync-off [data-menu],html.sync-pend [data-menu],html.sync-new [data-menu]{position:relative}
html.sync-off [data-menu]::after,html.sync-pend [data-menu]::after,html.sync-new [data-menu]::after{content:'';position:absolute;top:5px;right:5px;width:11px;height:11px;border-radius:50%;border:2px solid #111;background:#9AA39D}
html.sync-pend [data-menu]::after{background:#E3A008}html.sync-new [data-menu]::after{background:#1A73E8}
#syncToast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 14px);z-index:4900;max-width:min(560px,calc(100% - 24px));display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:12px;background:#141715;color:#fff;font:600 14px/1.35 var(--body,system-ui);box-shadow:0 6px 22px rgba(0,0,0,.35)}
#syncToast button{flex:none;min-height:40px;border-radius:9px;border:1px solid #fff;background:transparent;color:#fff;font:700 13px var(--body);padding:0 12px;cursor:pointer}`;
function syncCss(){if($('syncCss'))return;const s=document.createElement('style');s.id='syncCss';s.textContent=SYNC_CSS;document.head.appendChild(s)}
function syncState(){const on=navigator.onLine,pend=SYNC.pend>0||SYNC.queued,nw=NEWDATA.size>0;
  if(SYNC.busy)return {k:'pend',t:'Sincronizando…'};
  if(!on)return {k:'off',t:pend?'Sem internet. As alterações estão guardadas no aparelho e serão enviadas quando houver conexão.':'Sem internet. O app funciona com os dados guardados no aparelho.'};
  if(nw)return {k:'new',t:'Há dados novos do servidor (base do projeto ou permissões). Toque em Sincronizar para aplicar.'};
  if(pend)return {k:'pend',t:`Enviando ${SYNC.pend>0?SYNC.pend+' alteraç'+(SYNC.pend>1?'ões':'ão'):'alterações guardadas no aparelho'}…`};
  if(SYNC.err)return {k:'err',t:'Última gravação recusada pelo servidor: '+SYNC.err};
  return {k:'ok',t:SYNC.last?`Sincronizado às ${hhmm(SYNC.last)}.`:'Conectado e sincronizado.'}}
function syncUi(){const st=syncState(),h=document.documentElement;['off','pend','new'].forEach(k=>h.classList.toggle('sync-'+k,st.k===k));
  const b=$('dsync');if(!b)return;b.className='dsync '+st.k;$('dsTxt').textContent=SYNC.msg||st.t;$('dsBtn').disabled=SYNC.busy}
let TT=0;function toast(t,btn,fn,ms=4500){syncCss();let el=$('syncToast');if(!el){el=document.createElement('div');el.id='syncToast';el.setAttribute('role','status');document.body.appendChild(el)}
  el.innerHTML=`<span>${esc(t)}</span>${btn?`<button type="button">${esc(btn)}</button>`:''}`;el.hidden=false;if(btn)el.querySelector('button').onclick=()=>{el.hidden=true;fn()};
  clearTimeout(TT);if(ms)TT=setTimeout(()=>{el.hidden=true},ms)}
function applyNew(){SYNC.msg='Dados novos recebidos. Atualizando o app…';syncUi();setTimeout(()=>location.reload(),600)}
// botão "Sincronizar agora": envia o que está na fila do aparelho, busca versão nova do app e aplica os dados novos do servidor
async function doSync(){if(SYNC.busy)return;SYNC.msg='';SYNC.err='';
  if(!navigator.onLine){SYNC.msg='Sem internet agora. Nada se perde: as alterações ficam no aparelho e são enviadas quando houver conexão (ou toque de novo em Sincronizar).';syncUi();return}
  SYNC.busy=true;syncUi();
  try{await enableNetwork(db).catch(()=>{});
    const ok=await Promise.race([waitForPendingWrites(db).then(()=>true),new Promise(r=>setTimeout(()=>r(false),45000))]);
    try{const rs=navigator.serviceWorker?await navigator.serviceWorker.getRegistrations():[];await Promise.all(rs.map(r=>r.update().catch(()=>{})))}catch(e){}
    SYNC.busy=false;SYNC.queued=!ok;if(ok)SYNC.last=Date.now();
    if(NEWDATA.size){applyNew();return}
    SYNC.msg=ok?`Tudo sincronizado às ${hhmm(Date.now())}.`:'A conexão está lenta: o envio continua em segundo plano.';syncUi()}
  catch(e){SYNC.busy=false;SYNC.msg='Não foi possível sincronizar: '+errTxt(e);syncUi()}}
function syncPanel(d){syncCss();if($('dsync'))return;const b=document.createElement('div');b.id='dsync';b.className='dsync';
  b.innerHTML='<div class="dsst"><i aria-hidden="true"></i><span id="dsTxt" aria-live="polite"></span></div><button type="button" id="dsBtn">Sincronizar agora</button><small>O app funciona sem internet. Registros e alterações ficam guardados no aparelho e são enviados quando houver conexão.</small>';
  // fica no topo do menu, logo abaixo do cabeçalho
  const hd=d.querySelector('.dh');if(hd)hd.after(b);else d.prepend(b);$('dsBtn').onclick=doSync;syncUi()}
window.addEventListener('online',()=>{SYNC.msg='';enableNetwork(db).catch(()=>{});syncUi();if(!window.__appStarted)return;
  toast('Conexão restabelecida: sincronizando…');watchPending();
  waitForPendingWrites(db).then(()=>{SYNC.last=Date.now();syncUi();if(NEWDATA.size)toast('Dados novos do servidor recebidos.','Atualizar agora',applyNew,0);else toast('Sincronizado.')}).catch(()=>{})});
window.addEventListener('offline',()=>{SYNC.msg='';syncUi();if(window.__appStarted)toast('Sem internet: o app continua funcionando com os dados do aparelho.')});
setInterval(syncUi,30000);
// proteção: se o banco local do Firebase travar (erro interno), o app reabre sozinho; a fila de gravações fica guardada
// no aparelho e é enviada na reabertura (no máximo uma vez a cada 2 minutos, para não entrar em repetição)
function fsDead(m){if(!/FIRESTORE .*INTERNAL ASSERTION FAILED/.test(String(m||'')))return;if(window.__fsDead)return;window.__fsDead=true;
  let last=0;try{last=+sessionStorage.getItem('fsRecover')||0}catch(e){}
  if(Date.now()-last<120000){SYNC.msg='O banco local do app teve um erro. Feche e abra o app para continuar a sincronização (nada foi perdido).';syncUi();return}
  try{sessionStorage.setItem('fsRecover',String(Date.now()))}catch(e){}
  SYNC.msg='Reiniciando a conexão com o banco (nada foi perdido)…';syncUi();setTimeout(()=>location.reload(),1500)}
window.addEventListener('error',e=>fsDead(e&&(e.message||(e.error&&e.error.message))));
window.addEventListener('unhandledrejection',e=>fsDead(e&&e.reason&&(e.reason.message||e.reason)));

/* ---------------- permissões ---------------- */
const emptyPerms=()=>({});
async function effectivePerms(u){if(!u)return {};if(u.custom||!u.profile)return u.perms||{};
  try{const p=await fresh(doc(db,'profiles',u.profile),'perfil',s=>s.exists()?JSON.stringify(s.data().perms||{}):'-');return p.exists()?(p.data().perms||{}):{}}catch(e){return {}}}
const anyView=p=>PAGES.some(pg=>p&&p[pg.k]&&p[pg.k].view);

async function ensureUserDoc(user){const ref=doc(db,'users',user.uid);let s;
  s=await fresh(ref,null,sigJson);
  if(s.exists())return s.data();
  const key=normEmail(user.email);let inv=null;try{const i=await getDoc(doc(db,'invites',key));if(i.exists())inv=i.data()}catch(e){}
  const data=inv?{email:user.email,name:inv.name||user.displayName||window.__pendingName||'',profile:inv.profile??null,custom:inv.custom===true,perms:inv.perms||{},active:inv.active===true,invited:true,...(inv.equipe?{equipe:String(inv.equipe)}:{}),createdAt:serverTimestamp()}
    :{email:user.email,name:user.displayName||window.__pendingName||'',profile:null,custom:true,perms:{},active:false,invited:false,createdAt:serverTimestamp()};
  await setDoc(ref,data);return data}

async function loadBase(id='r08'){const s=await fresh(doc(db,'base',id),'base:'+id,sigBase,id==='seriais'?3000:5000);if(!s.exists())return null;const d=s.data();return {data:JSON.parse(d.json),version:d.version||'',updatedAt:d.updatedAt}}
// BR-373 B4: base separada, entregue só a quem tem a aba liberada (ver firestore.rules)
async function loadB4(isAdm,perms){const v=k=>!!(perms[k]&&perms[k].view);if(!isAdm&&!(v('mapab4')||v('calculadora')||v('analise')||v('marcos')||v('localizacao')||v('foto')||v('levbe')||v('levpat')||v('panoreg')))return null;try{return await loadBase('b4')}catch(e){console.log('base B4: '+(e.code||e.message));return null}}
function startApp(){if(window.__appStarted)return;window.__appStarted=true;const s=document.createElement('script');s.src='app.js?v='+(window.APP_BUILD||'');s.onload=()=>{closeGate();decorateDrawer()};
  s.onerror=()=>gate('<div class="gmsg bad">Não foi possível carregar o aplicativo. Verifique a conexão e tente de novo.</div>');document.body.appendChild(s)}
function decorateDrawer(){const d=document.querySelector('#drawer .dfoot');if(!d||$('duser'))return;const a=window.ACL;const box=document.createElement('div');box.id='duser';box.className='duser';
  box.innerHTML=`<div><b>${esc(a.user.name||a.user.email)}</b>${esc(a.user.email)}${a.admin?' · administrador':''}</div><button type="button" id="dOut">Sair</button>`;d.appendChild(box);
  $('dOut').onclick=()=>doSignOut().then(()=>{location.hash='';location.reload()});syncPanel(d)}

async function baseMissing(isAdm){
  if(!isAdm){gate('<div class="gmsg">A base do projeto ainda não foi carregada pelo administrador. Tente mais tarde.</div><button type="button" class="gbtn gsec" id="gOut">Sair</button>');$('gOut').onclick=()=>doSignOut().then(()=>location.reload());return}
  gate(`<div class="gmsg">Base do projeto ainda não carregada no servidor. Envie o arquivo <b>data.json</b> do R08 para liberar o aplicativo.</div>
    <label for="gBase">Arquivo da base (data.json)</label><input id="gBase" type="file" accept=".json,application/json" style="padding-top:12px">
    <div id="gBaseMsg"></div><button type="button" class="gbtn gsec" id="gOut">Sair</button>`);
  $('gOut').onclick=()=>doSignOut().then(()=>location.reload());
  $('gBase').onchange=async e=>{const f=e.target.files[0];if(!f)return;const m=$('gBaseMsg');m.innerHTML='<div class="gmsg">Enviando…</div>';
    try{await uploadBase(f);m.innerHTML='<div class="gmsg ok">Base carregada. Abrindo o aplicativo…</div>';setTimeout(()=>location.reload(),900)}catch(x){m.innerHTML=`<div class="gmsg bad">${esc(errTxt(x))}</div>`}}}
async function uploadBase(file,id='r08'){if(!navigator.onLine)throw new Error('Sem internet: envie a base quando houver conexão.');const txt=await file.text();let d;try{d=JSON.parse(txt)}catch(e){throw new Error('Arquivo não é um JSON válido.')}
  if(!d||!Array.isArray(d.codes)||!Array.isArray(d.rows)||!d.rows.length)throw new Error('O arquivo não tem o formato da base (codes e rows).');
  const isB4=!!(d.src&&Array.isArray(d.src.panos)&&d.base==='BR-373 B4');
  if(id==='b4'&&!isB4)throw new Error('Este não é o arquivo da BR-373 B4 (base-BR373-B4.json).');
  if(id==='r08'&&isB4)throw new Error('Este é o arquivo da BR-373 B4: envie no quadro "Base da BR-373 B4".');
  if(new Blob([txt]).size>1040000)throw new Error('Arquivo grande demais para o servidor (limite de 1 MB).');
  const ver=new Date().toLocaleString('pt-BR');await setDoc(doc(db,'base',id),{json:txt,version:ver,rows:d.rows.length,...(isB4?{panos:d.src.panos.length}:{}),updatedAt:serverTimestamp(),by:auth.currentUser.email});return ver}

/* ---------------- fluxo principal ---------------- */
gate('<div class="gspin" aria-label="Carregando"></div>');
getRedirectResult(auth).catch(e=>{if(!navigator.onLine||/network/.test(e&&e.code||''))return;loginScreen(errTxt(e),'bad')});
let handled=false;
onAuthStateChanged(auth,async user=>{
  if(!user){if(handled){location.reload();return}handled=true;loginScreen();return}
  if(handled&&window.__appStarted)return;handled=true;
  gate('<div class="gspin" aria-label="Carregando"></div><p class="gsub" style="text-align:center">Verificando acesso…</p>');
  try{
    const isAdm=normEmail(user.email)===ADMIN&&user.emailVerified===true;
    let ud=null,perms={};
    if(!isAdm){ud=await ensureUserDoc(user);
      if(ud.active!==true){waitScreen(user,ud.invited?'Usuário desativado.':'Cadastro recebido.',ud.invited?'Fale com o administrador para reativar o acesso.':'Seu acesso aguarda liberação do administrador. Você será liberado assim que ele autorizar.');watchUser(user);return}
      perms=await effectivePerms(ud);
      if(!anyView(perms)){waitScreen(user,'Sem páginas liberadas.','O administrador ainda não autorizou nenhuma página para você.');watchUser(user);return}}
    else if(normEmail(user.email)===ADMIN&&!user.emailVerified){waitScreen(user,'E-mail não verificado.','Entre com o Google para usar o acesso de administrador.');return}
    window.ACL={admin:isAdm,perms:isAdm?Object.fromEntries(PAGES.map(p=>[p.k,Object.fromEntries(p.acts.map(a=>[a,true]))])):perms,
      user:{uid:user.uid,email:user.email,name:(ud&&ud.name)||user.displayName||''},
      // equipe do apontador, marcada pelo administrador no cadastro do usuário (vazia = vê todas as equipes)
      equipe:(!isAdm&&ud&&typeof ud.equipe==='string')?ud.equipe:'',pages:PAGES,renderAdmin,signOut:()=>doSignOut(),
      // seriais dos apontamentos importados pelo administrador: compartilhados com os outros usuários
      saveShared:async(id,obj)=>{if(!isAdm||id!=='seriais')throw new Error('sem permissão');const txt=JSON.stringify(obj);if(new Blob([txt]).size>1000000)throw new Error('arquivo grande demais');await soft(setDoc(doc(db,'base','seriais'),{json:txt,version:new Date().toLocaleString('pt-BR'),rows:(obj.recs||[]).length,updatedAt:serverTimestamp(),by:auth.currentUser.email}))}};
    let base=null;try{base=await loadBase()}catch(e){if(e.code==='permission-denied'){waitScreen(user,'Acesso negado pelo servidor.','Seu usuário não tem permissão para a base do projeto.');return}throw e}
    if(!base){baseMissing(isAdm);return}
    window.PROJECT_DATA=base.data;window.BASE_VERSION=base.version;
    try{const sr=await loadBase('seriais');window.SERIAIS_SHARED=sr?sr.data:null}catch(e){window.SERIAIS_SHARED=null}
    const b4=await loadB4(isAdm,window.ACL.perms);window.PROJECT_DATA_B4=b4?b4.data:null;window.BASE_VERSION_B4=b4?b4.version:'';
    // marcos do trecho: coleção compartilhada, um documento por marco (leitura e gravação conforme a permissão "Marcos do trecho")
    const pm=window.ACL.perms.marcos||{};
    if(isAdm||pm.view){const col=collection(db,'marcos'),rm=o=>{const x={};for(const [k,v] of Object.entries(o))if(v!==undefined&&!k.startsWith('__'))x[k]=v;return x};
      window.MarcosDB={subscribe:cb=>onSnapshot(col,s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb(null,e)),
        save:m=>soft(setDoc(doc(db,'marcos',m.id),{...rm(m),by:user.email,upd:Date.now()})),
        saveMany:async ms=>{for(let i=0;i<ms.length;i+=400){const b=writeBatch(db);ms.slice(i,i+400).forEach(m=>b.set(doc(db,'marcos',m.id),{...rm(m),by:user.email,upd:Date.now()}));await soft(b.commit())}},
        del:id=>soft(deleteDoc(doc(db,'marcos',id)))}}
    // levantamento de bota-espera: coleção nova, um documento por registro (id gerado no aparelho → reenviar não duplica);
    // fotos e áudios comprimidos ficam em outra coleção (um documento por arquivo) e só são lidos quando abertos
    const pl=window.ACL.perms.levbe||{};
    if(isAdm||pl.view){const C='levantamento_bota_espera',CM='levantamento_bota_espera_midia';
      window.LevDB={subscribe:cb=>onSnapshot(collection(db,C),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        save:r=>track(setDoc(doc(db,C,r.id),r)),
        saveMedia:m=>track(setDoc(doc(db,CM,m.id),{...m,criado_por:user.email})),
        getMedia:async id=>{const s=await getDoc(doc(db,CM,id));return s.exists()?s.data():null}}}
    // Histórico de fotos: cada foto da página Foto georreferenciada vai para o Storage (fotogeo/{uid}/…) e os dados + miniatura para fotos_geo
    {const pf=window.ACL.perms.foto||{},ph=window.ACL.perms.fotohist||{},nome=(ud&&ud.name)||user.displayName||user.email;
      if(stg&&(isAdm||pf.create||ph.view))window.FotoDB={ok:true,envia:isAdm||!!pf.create,ver:isAdm||!!ph.view,exclui:isAdm||!!ph.delete,me:{uid:user.uid,email:user.email,nome},
        up:async(blob,meta,th)=>{const id=`${user.uid}_${meta.t}_${meta.lid}`.slice(0,120),path=`fotogeo/${user.uid}/${meta.t}_${meta.lid}.jpg`;
          const url=await stUp(path,blob,{por:user.email});const o={};for(const [k,v] of Object.entries(meta))if(v!==undefined)o[k]=v;
          await setDoc(doc(db,'fotos_geo',id),{...o,id,uid:user.uid,por:user.email,nome,path,url,th,bytes:blob.size,em:Date.now()});return id},
        sub:(cb,de,ate)=>onSnapshot(query(collection(db,'fotos_geo'),where('t','>=',de),where('t','<',ate)),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb(null,e)),
        del:async f=>{if(f.path)try{await deleteObject(sRef(stg,f.path))}catch(e){}await deleteDoc(doc(db,'fotos_geo',f.id))},
        img:stGet,
        // fotos de um período (sugestões de fotos para os segmentos do RDO, só para o administrador)
        periodo:async(de,ate)=>(await getDocs(query(collection(db,'fotos_geo'),where('t','>=',de),where('t','<',ate)))).docs.map(d=>({...d.data(),id:d.id})),
        // contagem por aparelho: fotos em "Fotos do app" e quantas já subiram para o banco geral
        stat:o=>setDoc(doc(db,'fotos_stats',`${user.uid}_${String(o.dev).slice(0,40)}`),{uid:user.uid,por:user.email,nome,dev:String(o.dev).slice(0,40),disp:String(o.disp||'').slice(0,120),total:Math.max(0,Math.round(o.total)),nuvem:Math.max(0,Math.round(o.nuvem)),ult:o.ult||null,em:Date.now()}),
        stats:cb=>onSnapshot(collection(db,'fotos_stats'),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb(null,e)),
        // fotos grandes do RDO ainda no Firestore (para o botão do administrador)
        migrarRdo:()=>isAdm&&window.RdoDB&&window.RdoDB.dia?window.RdoDB.dia.migrar:null}}
    // histórico de programações: resumo (lista) + dados completos (lidos ao abrir), gravados juntos
    const hpp=window.ACL.perms.histprog||{};
    if(isAdm||hpp.view){const C='programacoes',CD='programacoes_dados';
      window.HistDB={subscribe:(cb,since)=>onSnapshot(since?query(collection(db,C),where('data','>=',since)):collection(db,C),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        save:(sum,data)=>{const b=writeBatch(db);b.set(doc(db,C,sum.id),sum);b.set(doc(db,CD,sum.id),data);return track(b.commit())},
        // sem rede: lê direto do cache local do Firestore (sem esperar o tempo-limite do servidor)
        get:async id=>{const r=doc(db,CD,id);let s;if(navigator.onLine===false){try{s=await getDocFromCache(r)}catch(e){return null}}else{try{s=await getDoc(r)}catch(e){try{s=await getDocFromCache(r)}catch(_){throw e}}}return s.exists()?s.data():null},
        remove:(id,patch)=>track(updateDoc(doc(db,C,id),patch)),
        // programações de um dia (busca do RDO do dia), sem assinar a lista inteira
        byDate:async d=>{const q=query(collection(db,C),where('data','==',d));let s;try{s=await getDocs(q)}catch(e){return []}return s.docs.map(x=>({...x.data(),id:x.id}))}}}
    // levantamento de patologias: mesmo modelo do levantamento de bota-espera, coleções próprias
    const pp=window.ACL.perms.levpat||{};
    if(isAdm||pp.view){const C='levantamento_patologias',CM='levantamento_patologias_midia';
      window.PatDB={subscribe:cb=>onSnapshot(collection(db,C),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        save:r=>track(setDoc(doc(db,C,r.id),r)),
        saveMedia:m=>track(setDoc(doc(db,CM,m.id),{...m,criado_por:user.email})),
        getMedia:async id=>{const s=await getDoc(doc(db,CM,id));return s.exists()?s.data():null}}}
    // registros por pano/segmento do projeto: informações + fotos comprimidas (mesmo modelo do levantamento de patologias); nada é apagado
    const pnr=window.ACL.perms.panoreg||{};
    if(isAdm||pnr.view){const C='pano_registros',CM='pano_registros_midia';
      window.PanoDB={subscribe:cb=>onSnapshot(collection(db,C),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        save:r=>track(setDoc(doc(db,C,r.id),r)),
        saveMedia:m=>track(setDoc(doc(db,CM,m.id),{...m,criado_por:user.email})),
        getMedia:async id=>{const r=doc(db,CM,id);let s;try{s=await getDoc(r)}catch(e){try{s=await getDocFromCache(r)}catch(_){throw e}}return s.exists()?s.data():null},
        me:{email:user.email,nome:(ud&&ud.name)||user.displayName||user.email}}}
    // produção executada (planilha "Acompanhamento de produção"): 3 documentos de dados + 1 de status; lê quem usa o app, grava quem pode importar
    {const PIDS=['producao_meta','producao_b23','producao_b4','producao_status','producao_notas'],pcan=isAdm||!!(window.ACL.perms.producao&&window.ACL.perms.producao.create),ncan=pcan||!!(window.ACL.perms.rmp&&window.ACL.perms.rmp.create);
      window.ProdDB={subscribe:cb=>{const us=PIDS.map(id=>onSnapshot(doc(db,'base',id),s=>cb(id,s.exists()?s.data():null),e=>cb(id,null,e)));return ()=>us.forEach(u=>u())},
        save:async parts=>{if(!pcan)throw new Error('sem permissão para importar a planilha de produção');const b=writeBatch(db);
          for(const [k,obj] of Object.entries(parts)){const txt=JSON.stringify(obj),sz=new Blob([txt]).size;if(sz>1000000)throw new Error(`dados "${k}" grandes demais para o servidor (${Math.round(sz/1024)} KB; limite de 1 MB). Nada foi gravado.`);
            b.set(doc(db,'base','producao_'+k),{json:txt,updatedAt:serverTimestamp(),by:user.email})}return track(b.commit())},
        // motivos/observações por segmento (lista acumulada: nada é apagado)
        saveNotas:async all=>{if(!ncan)throw new Error('sem permissão');const txt=JSON.stringify(all);if(new Blob([txt]).size>1000000)throw new Error('observações grandes demais para o servidor');return track(setDoc(doc(db,'base','producao_notas'),{json:txt,updatedAt:serverTimestamp(),by:user.email}))},
        status:st=>pcan?soft(setDoc(doc(db,'base','producao_status'),{...st,by:user.email,updatedAt:serverTimestamp()})):Promise.resolve()}}
    // controle de RMPs: um documento por segmento da produção (id do segmento); fotos comprimidas em outra coleção, lidas ao abrir
    const prm=window.ACL.perms.rmp||{},ppv=window.ACL.perms.producao||{};
    if(isAdm||prm.view||ppv.view){const C='rmp_controle',CM='rmp_controle_midia';
      window.RmpDB={subscribe:cb=>onSnapshot(collection(db,C),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        save:r=>track(setDoc(doc(db,C,r.id),{...r,atualizado_por:user.email,atualizado_em:Date.now()})),
        saveMedia:m=>track(setDoc(doc(db,CM,m.id),{...m,criado_por:user.email})),
        getMedia:async id=>{const s=await getDoc(doc(db,CM,id));return s.exists()?s.data():null},
        // apaga o registro (e as fotos) de um segmento do RDO excluído definitivamente
        delReg:(id,mids)=>{const b=writeBatch(db);b.delete(doc(db,C,id));for(const m of (mids||[]))b.delete(doc(db,CM,m));return track(b.commit())},
        // data de corte do controle de pendências: todos leem, só o administrador altera
        cfg:async()=>{try{const s=await getDoc(doc(db,'rmp_config','app'));return s.exists()?s.data():{}}catch(e){return {}}},
        setCfg:c=>isAdm?track(setDoc(doc(db,'rmp_config','app'),{corte:String(c.corte||''),by:user.email,em:Date.now()})):Promise.reject(new Error('só o administrador')),
        // e-mail dos RMPs (script do Gmail do administrador): endereço, chave e destinatários
        mailCfg:async()=>{try{const s=await getDoc(doc(db,'rmp_config','email'));return s.exists()?s.data():null}catch(e){return null}},
        setMailCfg:c=>isAdm?track(setDoc(doc(db,'rmp_config','email'),{url:String(c.url||'').slice(0,300),chave:String(c.chave||'').slice(0,120),para:(c.para||[]).slice(0,10),auto:!!c.auto,desde:c.auto?(+c.desde||Date.now()):null,
          rdoAuto:!!c.rdoAuto,rdoPara:(c.rdoPara||[]).slice(0,10),rdoFoto:c.rdoFoto!==false,rdoDesde:c.rdoAuto?(+c.rdoDesde||Date.now()):null,by:user.email,em:Date.now()})):Promise.reject(new Error('só o administrador')),
        // e-mail dos RDOs assinados: situação por envio (rdo_mail/{envio}); a reserva evita dois aparelhos enviarem o mesmo RDO
        rdoMailSub:cb=>onSnapshot(collection(db,'rdo_mail'),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb(null,e)),
        claimRdoMail:id=>runTransaction(db,async tx=>{const r=doc(db,'rdo_mail',id),s=await tx.get(r),m=s.exists()?s.data():{};
          if(m.st==='enviado'||(m.st==='enviando'&&Date.now()-(m.em||0)<600000))return false;tx.set(r,{st:'enviando',por:user.email,em:Date.now()});return true}),
        rdoMailSet:(id,o)=>track(setDoc(doc(db,'rdo_mail',id),{...o,por:user.email,em:Date.now()})),
        // reserva o envio do e-mail de um RMP (evita dois aparelhos enviarem o mesmo): só reserva se ainda não foi enviado nem está sendo enviado há menos de 10 min
        claimMail:id=>runTransaction(db,async tx=>{const r=doc(db,C,id),s=await tx.get(r);if(!s.exists())return false;const d=s.data(),m=d.email||{};
          if(m.st==='enviado'||(m.st==='enviando'&&Date.now()-(m.em||0)<600000))return false;
          tx.set(r,{...d,email:{st:'enviando',por:user.email,em:Date.now()},atualizado_por:user.email,atualizado_em:Date.now()});return true}),
        // reserva o envio automático para assinatura de um RMP vindo do RDO (um aparelho só): não reserva se já foi enviado ou outro aparelho reservou há menos de 10 min
        claimAss:id=>runTransaction(db,async tx=>{const r=doc(db,C,id),s=await tx.get(r);if(!s.exists())return false;const d=s.data(),a=d.arq||{},k=d.autoAss||{};
          if(a.env||(k.em&&Date.now()-k.em<600000))return false;
          tx.set(r,{...d,autoAss:{por:user.email,em:Date.now()},atualizado_por:user.email,atualizado_em:Date.now()});return true}),
        // assinaturas do RMP (solicitante → fiscal) na mesma página de assinaturas do RDO
        assSubscribe:cb=>onSnapshot(collection(db,'rdo_assin'),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        assCreate:(docs,pdf)=>{const b=writeBatch(db);for(const o of docs)b.set(doc(db,'rdo_assin',o.tok),{...o,status:'pendente',criado_por:user.email,criado_em:Date.now()});
          for(const o of docs)if(o.pessoa)b.update(doc(db,'assinantes',o.pessoa),{docs:arrayUnion(o.tok)});
          if(pdf)b.set(doc(db,'rdo_pdf',pdf.tok),{pdf:pdf.data,envio:pdf.envio,...(pdf.lay?{lay:+pdf.lay}:{}),criado_por:user.email,criado_em:Date.now()});return track(b.commit())},
        assDel:(toks,pdf)=>{const b=writeBatch(db);for(const t of toks)b.delete(doc(db,'rdo_assin',t));if(pdf)b.delete(doc(db,'rdo_pdf',pdf));return track(b.commit())},
        pesSubscribe:cb=>onSnapshot(collection(db,'assinantes'),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb(null,e)),
        can:isAdm||!!prm.create,admin:isAdm}}
    // RDO de massa: envios do fim do dia (resumo + segmentos compactos) e o arquivo original, separados; nada é alterado depois de enviado
    const prd=window.ACL.perms.rdo||{};
    {// avisos no celular (notificações): para todo usuário ativo (quem não tem a página RDO liga pelo menu do app);
      // cada aparelho guarda o próprio endereço de aviso em push_tokens/{uid};
      // quem envia os avisos são as funções do servidor (pasta firebase/functions), que leem os RDOs e as assinaturas
      const PUSH=doc(db,'rdo_config','push'),PT=doc(db,'push_tokens',user.uid);let msgI=null;
      const msg=async()=>{if(msgI)return msgI;if(!(await msgSupported().catch(()=>false)))throw new Error('Este navegador não recebe avisos. No iPhone, instale o app na tela de início (Compartilhar > Adicionar à Tela de Início) e abra por lá.');msgI=getMessaging(app);return msgI};
      const vapid=async()=>{const s=await getDoc(PUSH).catch(()=>null);const k=s&&s.exists()?String(s.data().vapid||''):'';if(!k)throw new Error('O administrador ainda não colou a chave pública de avisos (Firebase > Configurações do projeto > Cloud Messaging).');return k};
      const tokAtual=async()=>{if(!('serviceWorker' in navigator))throw new Error('Este navegador não recebe avisos.');const reg=await navigator.serviceWorker.ready;return getToken(await msg(),{vapidKey:await vapid(),serviceWorkerRegistration:reg})};
      // APK (Android): a WebView não tem Web Push; os avisos usam o Firebase Cloud Messaging nativo (endereço "app:…")
      const NAT=window.NATIVE||null,NP=NAT&&NAT.push||null,apkVelho=!!NAT&&!NP;
      window.PushDB={
        nativo:!!NP,apkVelho,
        suportado:async()=>NP?true:'Notification' in window&&'serviceWorker' in navigator&&!!(await msgSupported().catch(()=>false)),
        permissao:()=>NP?NP.permissao():('Notification' in window)?Notification.permission:'unsupported',
        cfg:async()=>{try{const s=await getDoc(PUSH);return s.exists()?s.data():{}}catch(e){return {}}},
        setCfg:o=>isAdm?track(setDoc(PUSH,{vapid:String(o.vapid||'').trim().slice(0,200),lembrete_envio:o.lembrete_envio===true,by:user.email,em:Date.now()})):Promise.reject(new Error('só o administrador')),
        meu:async()=>{try{const s=await getDoc(PT);return s.exists()?s.data():null}catch(e){return null}},
        // liga os avisos neste aparelho; avisos = {fis: RDO/RMP liberado para a assinatura do fiscal, apo: RDO da equipe devolvido ou pendente}
        ativar:async avisos=>{let tn=null,p;
          if(NP){try{tn=await NP.token();p='granted'}catch(e){if(e&&e.code!=='denied')throw e;p='denied'}}
          else{if(apkVelho)throw new Error('Esta versão do aplicativo ainda não recebe avisos. Instale a versão nova do APK (os dados e fotos continuam).');
            if(!('Notification' in window))throw new Error('Este navegador não recebe avisos.');
            p=await Notification.requestPermission()}
          // bloqueou: fica registrado para o administrador ver (sem endereço de aviso)
          if(p==='denied'){try{const cur=await window.PushDB.meu();await setDoc(PT,{uid:user.uid,email:user.email,equipe:window.ACL&&window.ACL.equipe||null,avisos:{fis:!!(avisos&&avisos.fis),apo:!!(avisos&&avisos.apo)},tokens:(cur&&cur.tokens)||[],atualizado_em:Date.now(),permissao:'denied'})}catch(e){}}
          if(p!=='granted')throw new Error(NP?'Os avisos foram bloqueados neste aparelho. Libere as notificações do app Localizador de Estacas nas configurações do Android e tente de novo.':'Os avisos foram bloqueados neste aparelho. Libere as notificações do app nas configurações do navegador e tente de novo.');
          const t=tn||await tokAtual();if(NP)try{localStorage.setItem('br277.pushApp',t)}catch(e){}const eq=window.ACL&&window.ACL.equipe||null;
          const cur=await window.PushDB.meu();const toks=[...new Set([t,...((cur&&cur.tokens)||[])])].slice(0,10);
          await setDoc(PT,{uid:user.uid,email:user.email,equipe:eq,avisos:{fis:!!(avisos&&avisos.fis),apo:!!(avisos&&avisos.apo)},tokens:toks,atualizado_em:Date.now(),permissao:'granted'});return true},
        // administrador: cada usuário ativo e a situação dos avisos dele (ligado, bloqueou ou ainda não ativou)
        lista:async()=>{if(!isAdm)return [];const [u,t]=await Promise.all([getDocs(collection(db,'users')),getDocs(collection(db,'push_tokens'))]);const T=new Map(t.docs.map(d=>[d.id,d.data()]));
          return u.docs.map(d=>({uid:d.id,...d.data()})).filter(x=>x.email&&x.active===true).map(x=>{const p=T.get(x.uid)||null,n=p&&Array.isArray(p.tokens)?p.tokens.length:0;
            return {email:normEmail(x.email),nome:x.name||x.email,equipe:x.equipe||'',st:n?'on':p&&p.permissao==='denied'?'neg':'nao',n,avisos:p&&p.avisos||{},em:p&&p.atualizado_em||0}})},
        // desliga só neste aparelho (os outros aparelhos da pessoa continuam recebendo)
        desativar:async()=>{let t=null;if(NP){try{t=localStorage.getItem('br277.pushApp')}catch(e){}await NP.desligar()}else try{t=await tokAtual();await deleteToken(await msg())}catch(e){}
          const cur=await window.PushDB.meu();if(!cur)return true;const toks=(cur.tokens||[]).filter(x=>x!==t);
          if(!toks.length){await deleteDoc(PT);return true}await updateDoc(PT,{tokens:toks,atualizado_em:Date.now()});return true}};
    }
    // controle das placas dos caminhões (página própria, fora do RDO): placas fixas por equipe, placas cadastradas e marcação por dia (1, 0,5 ou 0);
    // o apontador valida o dia (aí ele vale como histórico e fica travado); depois disso só a gerência (Cadastros e assinaturas, ou o administrador) corrige,
    // com registro de quem mudou; o apontador pode pedir alteração e a gerência aprova ou recusa
    if(isAdm||prd.view||ppv.view||!!(perms.rdcad&&perms.rdcad.view)){
      const podeMarcar=isAdm||!!(perms.rdo&&perms.rdo.create),ger=isAdm||!!(perms.rdcad&&perms.rdcad.view),nome=(ud&&ud.name)||user.displayName||user.email;
      const quem=()=>({por:user.email,nome,em:Date.now()});
      window.PlacasDB={adm:isAdm,marca:podeMarcar,ger,me:{email:user.email,nome},
        fixas:cb=>onSnapshot(doc(db,'placas_cfg','fixas'),s=>cb(s.exists()?(s.data().m||{}):{}),e=>cb({},e)),
        setFixas:(slug,l)=>isAdm?track(setDoc(doc(db,'placas_cfg','fixas'),{m:{[slug]:l.slice(0,40)},by:user.email,em:Date.now()},{merge:true})):Promise.reject(new Error('só o administrador')),
        cad:cb=>onSnapshot(collection(db,'placas_cad'),s=>cb(s.docs.map(d=>d.id).sort()),e=>cb([],e)),
        cadastra:pl=>podeMarcar?track(setDoc(doc(db,'placas_cad',pl),{placa:pl,por:user.email,nome,em:Date.now()})):Promise.reject(new Error('sem permissão')),
        dias:(de,ate,cb)=>onSnapshot(query(collection(db,'placas_dia'),where(documentId(),'>=',de+'__'),where(documentId(),'<=',ate+'__~')),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb(null,e)),
        marcaDia:(data,eq,slug,v)=>podeMarcar?track(setDoc(doc(db,'placas_dia',data+'__'+slug),{data,eq,v,por:user.email,nome,em:Date.now()})):Promise.reject(new Error('sem permissão')),
        valida:(data,eq,slug,v)=>podeMarcar?track(setDoc(doc(db,'placas_dia',data+'__'+slug),{data,eq,v,por:user.email,nome,em:Date.now(),val:quem()})):Promise.reject(new Error('sem permissão')),
        corrige:(id,eq,antes,depois,motivo,ped,obs)=>{if(!ger)return Promise.reject(new Error('só a gerência'));const q=quem(),lg=doc(collection(db,'placas_log')),b=writeBatch(db);
          b.set(lg,{dia:id,eq,antes,depois,motivo:String(motivo||'').slice(0,500),ped:ped||null,...q});b.update(doc(db,'placas_dia',id),{v:depois,alt:{...q,log:lg.id}});
          if(ped)b.update(doc(db,'placas_ped',ped),{st:'aprovado',dec:{...q,obs:String(obs||'').slice(0,300)}});return track(b.commit())},
        pede:(id,eq,antes,v,motivo)=>podeMarcar?track(setDoc(doc(collection(db,'placas_ped')),{dia:id,eq,antes,v,motivo:String(motivo||'').slice(0,500),st:'aberto',...quem()})):Promise.reject(new Error('sem permissão')),
        recusa:(ped,obs)=>ger?track(updateDoc(doc(db,'placas_ped',ped),{st:'recusado',dec:{...quem(),obs:String(obs||'').slice(0,300)}})):Promise.reject(new Error('só a gerência')),
        peds:cb=>onSnapshot(query(collection(db,'placas_ped'),orderBy('em','desc'),limit(60)),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb([],e)),
        logs:cb=>onSnapshot(query(collection(db,'placas_log'),orderBy('em','desc'),limit(60)),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb([],e))}}
    if(isAdm||prd.view||ppv.view){
      window.RdoDB={subscribe:cb=>onSnapshot(collection(db,'rdo_envios'),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        save:(sum,raw)=>{const b=writeBatch(db);b.set(doc(db,'rdo_envios',sum.id),{...sum,status:'aguardando',enviado_por:user.email,enviado_em:Date.now()});b.set(doc(db,'rdo_envios_arq',sum.id),{id:sum.id,json:raw,enviado_por:user.email});return track(b.commit())},
        // reenvio do RDO devolvido no mesmo documento: guarda o arquivo da rodada anterior, troca envio e arquivo e cancela os links ainda pendentes da rodada anterior
        resave:async(sum,raw,o)=>{const id=sum.id;let old=null;try{const s=await getDoc(doc(db,'rdo_envios_arq',id));old=s.exists()?s.data():null}catch(e){}
          const b=writeBatch(db),vid=`${id}__r${o.rod-1}`;
          if(old&&old.json)b.set(doc(db,'rdo_envios_arq',vid),{id:vid,json:old.json,enviado_por:user.email,orig_por:old.enviado_por||'',versao_de:id,rodada:o.rod-1});
          b.set(doc(db,'rdo_envios',id),{...sum,rodada:o.rod,status:'aguardando',enviado_por:user.email,enviado_em:Date.now()});
          b.set(doc(db,'rdo_envios_arq',id),{id,json:raw,enviado_por:user.email,rodada:o.rod});
          for(const t of o.cancel||[])b.update(doc(db,'rdo_assin',t),{status:'cancelado',cancelado_em:Date.now(),cancelado_por:user.email});
          // 16/12/2026: os MESMOS links voltam a "pendente" na rodada nova, com o PDF corrigido; o que foi assinado ou devolvido antes fica no histórico do link
          const DF=['assinado_nome','assinado_funcao','assinado_em','assinatura','obs','ua','devolvido_nome','devolvido_funcao','devolvido_em','devolvido_motivo','anulado_em','anulado_por_tok','anulado_motivo','cancelado_em','cancelado_por'];
          for(const r of o.reabrir||[]){const u={status:'pendente',rodada:o.rod,dep:null,pdf:r.pdf,resumo:r.resumo,nome:String(r.nome||'').slice(0,120),grupo:r.grupo,hist:(r.hist||[]).slice(-16),reaberto_em:Date.now(),reaberto_por:user.email};
            if(r.pessoa){u.pessoa=r.pessoa;b.update(doc(db,'assinantes',r.pessoa),{docs:arrayUnion(r.tok)})}for(const k of DF)u[k]=deleteField();b.update(doc(db,'rdo_assin',r.tok),u)}
          return track(b.commit())},
        exists:async id=>{try{return (await getDoc(doc(db,'rdo_envios',id))).exists()}catch(e){return false}},
        cfg:async()=>{try{const s=await getDoc(doc(db,'rdo_config','app'));return s.exists()?s.data():{}}catch(e){return {}}},
        setCfg:c=>isAdm?track(setDoc(doc(db,'rdo_config','app'),{...c,by:user.email,em:Date.now()})):Promise.reject(new Error('só o administrador')),
        validate:(id,st,obs)=>track(updateDoc(doc(db,'rdo_envios',id),{status:st,validado_por:user.email,validado_em:Date.now(),validacao_obs:String(obs||'').slice(0,300)})),
        // exclui (ou restaura) segmentos de um RDO validado da Produção executada; guarda quem e quando
        excl:(id,list,hist)=>track(updateDoc(doc(db,'rdo_envios',id),{excl:list,excl_hist:hist.map(h=>({...h,por:h.por||user.email}))})),
        // exclusão definitiva do RDO inteiro: envio + arquivo original
        delEnvio:id=>{const b=writeBatch(db);b.delete(doc(db,'rdo_envios',id));b.delete(doc(db,'rdo_envios_arq',id));return track(b.commit())},
        // exclusão definitiva: o segmento sai da lista do envio (fica só o registro de quem excluiu)
        delSeg:(id,o)=>track(updateDoc(doc(db,'rdo_envios',id),{segs:o.segs,t:o.t,excl:o.excl||[],excl_hist:(o.excl_hist||[]).map(h=>({...h,por:h.por||user.email}))})),
        // assinaturas do RDO por link (engenheiro → encarregado e fiscal) e PDF para conferência
        assSubscribe:cb=>onSnapshot(collection(db,'rdo_assin'),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        assCreate:(docs,pdf,arq)=>{const b=writeBatch(db);for(const o of docs)b.set(doc(db,'rdo_assin',o.tok),{...o,status:'pendente',criado_por:user.email,criado_em:Date.now()});
          // o documento entra na caixa de assinaturas da pessoa cadastrada (página pessoal de assinaturas)
          for(const o of docs)if(o.pessoa)b.update(doc(db,'assinantes',o.pessoa),{docs:arrayUnion(o.tok)});
          if(pdf)b.set(doc(db,'rdo_pdf',pdf.tok),{pdf:pdf.data,envio:pdf.envio,...(pdf.lay?{lay:+pdf.lay}:{}),criado_por:user.email,criado_em:Date.now()});
          // arquivos do RDO (JSON e Excel) baixados pelos links do PDF
          if(arq)b.set(doc(db,'rdo_arq',arq.tok),{json:arq.json,...(arq.xlsx?{xlsx:arq.xlsx}:{}),nome:arq.nome,envio:arq.envio,criado_por:user.email,criado_em:Date.now()});return track(b.commit())},
        // RMP tirado no card do RDO: fotos (enviadas na hora; sem rede ficam na fila do Firestore) e o registro do segmento, criado no envio
        rmpMedia:m=>track(setDoc(doc(db,'rmp_controle_midia',m.id),{...m,criado_por:user.email})),
        // registro do RMP vindo do card do RDO: só cria; se o segmento já tem registro (ex.: RDO reenviado depois de devolvido), não sobrescreve
        // o que já foi feito no Controle de RMPs (arquivo, fotos e assinaturas)
        rmpReg:async r=>{try{if((await getDoc(doc(db,'rmp_controle',r.id))).exists())return 'existe'}catch(e){}
          return track(setDoc(doc(db,'rmp_controle',r.id),{...r,atualizado_por:user.email,atualizado_em:Date.now()}))},
        // responsáveis pelas assinaturas (cadastro): cada pessoa tem um endereço próprio com as assinaturas pendentes
        pesSubscribe:cb=>onSnapshot(collection(db,'assinantes'),{includeMetadataChanges:true},s=>cb(s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}))),e=>cb(null,e)),
        pesCreate:p=>track(setDoc(doc(db,'assinantes',p.id),{id:p.id,nome:String(p.nome||'').slice(0,120),funcao:String(p.funcao||'').slice(0,80),papel:p.papel,ativo:true,docs:[],...(p.email?{email:String(p.email).trim().toLowerCase()}:{}),criado_por:user.email,criado_em:Date.now()})),
        // e-mail para criar uma nova senha (quem entra na página de assinaturas com e-mail e senha)
        pesReset:em=>sendPasswordResetEmail(auth,String(em||'').trim().toLowerCase()),
        pesUpd:(id,o)=>track(updateDoc(doc(db,'assinantes',id),o)),
        pesDel:id=>track(deleteDoc(doc(db,'assinantes',id))),
        // quem altera os segmentos do RDO compartilhado de cada equipe (apontador e engenheiro); os demais só fotos, RMP e comentários
        eqSubscribe:cb=>onSnapshot(doc(db,'rdo_config','equipes'),s=>cb(s.exists()?(s.data().m||{}):{}),e=>cb(null,e)),
        setEq:m=>isAdm?track(setDoc(doc(db,'rdo_config','equipes'),{id:'equipes',m,by:user.email,em:Date.now()})):Promise.reject(new Error('só o administrador')),
        usuarios:async()=>{if(!isAdm)return [];const s=await getDocs(collection(db,'users'));return s.docs.map(d=>d.data()).filter(u=>u&&u.email).map(u=>({email:normEmail(u.email),nome:u.name||u.email,ativo:u.active===true}))},
        // projetos de massa e densidades (cadastro comum do RDO)
        massSubscribe:cb=>onSnapshot(doc(db,'rdo_config','massas'),s=>cb(s.exists()?(s.data().lista||[]):[]),e=>cb(null,e)),
        setMassas:l=>track(setDoc(doc(db,'rdo_config','massas'),{lista:l.slice(0,30).map(m=>({p:String(m.p||'').slice(0,80),d:m.d>0?+m.d:null})),by:user.email,em:Date.now()})),
        // link de autocadastro (um cadastro por link)
        convCreate:o=>track(setDoc(doc(db,'assin_convites',o.tok),{tok:o.tok,usado:false,papel:o.papel||'',criado_por:user.email,criado_em:Date.now()})),
        convSubscribe:cb=>onSnapshot(collection(db,'assin_convites'),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb(null,e)),
        convDel:tok=>track(deleteDoc(doc(db,'assin_convites',tok))),
        assReset:tok=>track(updateDoc(doc(db,'rdo_assin',tok),{status:'pendente',assinado_nome:null,assinado_em:null,assinatura:null,ua:null})),
        assDel:(toks,pdf,arq)=>{const b=writeBatch(db);for(const t of toks)b.delete(doc(db,'rdo_assin',t));if(pdf)b.delete(doc(db,'rdo_pdf',pdf));if(arq)b.delete(doc(db,'rdo_arq',arq));return track(b.commit())},
        // foto do RMP em tamanho original (aberta ao tocar na miniatura)
        rmpGet:async id=>{const r=doc(db,'rmp_controle_midia',id);let s;try{s=await getDoc(r)}catch(e){try{s=await getDocFromCache(r)}catch(_){throw e}}return s.exists()?s.data():null},
        // RDO compartilhado: um por equipe e dia (rdo_dia/{rid}); cabeçalho no documento, cada segmento/dreno em "itens",
        // miniaturas das fotos em "fotos" e mensagens em "msgs"; a foto grande fica em rdo_fotos e só é lida quando aberta.
        // Sem internet, as gravações ficam na fila do Firestore e seguem quando a conexão voltar.
        dia:(()=>{const F=prd.f||{},canSeg=isAdm||(!!prd.create&&F.seg!==false),canFoto=isAdm||(!!prd.view&&F.foto!==false),canMsg=isAdm||(!!prd.view&&F.coment!==false);
          const R=rid=>doc(db,'rdo_dia',rid),nome=(ud&&ud.name)||user.displayName||user.email;
          const mp=s=>s.docs.map(d=>({...d.data(),id:d.id,__pend:d.metadata.hasPendingWrites}));
          // RDO da aplicação: caminhões de massa lidos pelo QR do ticket da balança (rdo_dia/{rid}/cargas); permissão própria, desmarcada por padrão
          const canApl=isAdm||(!!prd.view&&F.apl===true);
          return {canSeg,canFoto,canMsg,canApl,me:{email:user.email,nome},
            cargaSub:(rid,cb)=>onSnapshot(collection(R(rid),'cargas'),{includeMetadataChanges:true},s=>cb(mp(s)),e=>cb(null,e)),
            cargaSet:(rid,c)=>canApl?track(setDoc(doc(R(rid),'cargas',c.id),{...c,upd:Date.now(),por:user.email,nome})):Promise.reject(new Error('sem permissão para lançar caminhões')),
            cargaDel:(rid,id)=>track(deleteDoc(doc(R(rid),'cargas',id))),
            // foto do ticket da balança (quando o QR não leu e o texto foi lido da foto): fica no Cloud Storage, com o endereço gravado no lançamento
            tkFoto:async(rid,id,blob)=>{if(!canApl)throw new Error('sem permissão para lançar caminhões');if(!stg)throw new Error('Cloud Storage não ativado');
              const path=`rdo/${rid}/ticket_${String(id).replace(/[^\w-]/g,'_').slice(0,80)}.jpg`,url=await stUp(path,blob,{por:user.email});return {url,path}},
            // RDO da aplicação: documento único rdo_dia/{rid}/apl/camadas com a espessura da 1ª camada (cm) de cada pano da fresagem com 8 cm ou mais (e1) e a massa usinada informada pela aplicação (usin)
            aplSub:(rid,cb)=>onSnapshot(doc(R(rid),'apl','camadas'),s=>cb(s.exists()?s.data():{}),e=>cb(null,e)),
            aplSet:(rid,patch)=>canApl?track(setDoc(doc(R(rid),'apl','camadas'),{...patch,upd:Date.now(),por:user.email,nome},{merge:true})):Promise.reject(new Error('sem permissão para lançar caminhões')),
            sub:(rid,cb)=>{const r=R(rid),er=e=>cb('err',e);
              const us=[onSnapshot(r,{includeMetadataChanges:true},s=>cb('h',s.exists()?s.data():null,{pend:s.metadata.hasPendingWrites,cache:s.metadata.fromCache}),er),
                onSnapshot(collection(r,'itens'),{includeMetadataChanges:true},s=>cb('it',mp(s),{cache:s.metadata.fromCache}),er),
                onSnapshot(collection(r,'fotos'),{includeMetadataChanges:true},s=>cb('ft',mp(s),{cache:s.metadata.fromCache}),er),
                onSnapshot(query(collection(r,'msgs'),orderBy('em','desc'),limit(300)),{includeMetadataChanges:true},s=>cb('msg',mp(s),{cache:s.metadata.fromCache}),er)];
              return ()=>us.forEach(u=>u())},
            // ops: {h:{chave:json}, meta:{...}, set:[{id,k,ord,v}], del:[id]}
            write:async(rid,ops)=>{if(!canSeg)return;const r=R(rid),L=[];
              if(ops.h||ops.meta)L.push(b=>b.set(r,{id:rid,...(ops.meta||{}),...(ops.h?{h:ops.h}:{}),upd:Date.now(),por:user.email},{merge:true}));
              for(const it of (ops.set||[]))L.push(b=>b.set(doc(r,'itens',it.id),{...it,upd:Date.now(),por:user.email}));
              for(const id of (ops.del||[]))L.push(b=>b.delete(doc(r,'itens',id)));
              for(let i=0;i<L.length;i+=400){const b=writeBatch(db);L.slice(i,i+400).forEach(f=>f(b));track(b.commit())}},
            // camada do RMP (patologia e fotos) de cada pano: quem pode adicionar fotos grava só este campo
            rmpSet:(rid,list)=>{if(!canSeg&&!canFoto)return;const r=R(rid);for(let i=0;i<list.length;i+=400){const b=writeBatch(db);list.slice(i,i+400).forEach(it=>b.update(doc(r,'itens',it.id),{r:it.r,upd:Date.now(),por:user.email}));track(b.commit())}},
            // foto grande: no Cloud Storage (rdo/{rid}/{id}.jpg) e, no Firestore, só o endereço; sem internet (ou sem Storage) fica no Firestore e é movida depois
            foto:async(rid,meta,img)=>{if(!canFoto)throw new Error('sem permissão para adicionar fotos');const em=Date.now();let big={img};
              if(stg&&navigator.onLine!==false){try{const path=`rdo/${rid}/${meta.id}.jpg`,url=await Promise.race([stUp(path,b64Blob(img),{por:user.email}),new Promise((_,rj)=>setTimeout(()=>rj(new Error('tempo')),45000))]);big={url,path}}catch(e){big={img}}}
              const b=writeBatch(db);b.set(doc(R(rid),'fotos',meta.id),{...meta,por:user.email,nome,em});b.set(doc(db,'rdo_fotos',meta.id),{id:meta.id,rid,...big,por:user.email,em});return track(b.commit())},
            // foto do Histórico de fotos validada pelo administrador: aponta para a mesma foto grande no Storage (não baixa nem copia; dispensa CORS)
            fotoRef:async(rid,meta,g)=>{if(!canFoto)throw new Error('sem permissão para adicionar fotos');if(!g||!g.url||!g.path)throw new Error('foto sem endereço no Storage');const em=Date.now();
              const b=writeBatch(db);b.set(doc(R(rid),'fotos',meta.id),{...meta,por:user.email,nome,em});b.set(doc(db,'rdo_fotos',meta.id),{id:meta.id,rid,url:g.url,path:g.path,geo:g.id||'',por:user.email,em});return track(b.commit())},
            fotoUpd:(rid,id,o)=>track(updateDoc(doc(R(rid),'fotos',id),o)),
            fotoGet:async id=>{const r=doc(db,'rdo_fotos',id);let s;try{s=await getDoc(r)}catch(e){try{s=await getDocFromCache(r)}catch(_){throw e}}if(!s.exists())return null;const d=s.data();
              if(!d.img&&d.url){const u=await stGet(d.url);d.img=u||d.url;d.semCors=!u}return d},
            fotoDel:async(rid,id)=>{let p=null;try{const s=await getDoc(doc(db,'rdo_fotos',id));p=s.exists()&&!s.data().geo?s.data().path:null}catch(e){}
              const b=writeBatch(db);b.delete(doc(R(rid),'fotos',id));b.delete(doc(db,'rdo_fotos',id));const r=track(b.commit());if(p&&stg)deleteObject(sRef(stg,p)).catch(()=>{});return r},
            // administrador: move para o Storage as fotos grandes que ainda estão no Firestore (em lotes; pode ser retomado)
            migrar:async(prog)=>{if(!isAdm||!stg)throw new Error(stg?'só o administrador':'Cloud Storage não ativado');let last=null,n=0,ok=0,er=0;
              for(;;){const q=last?query(collection(db,'rdo_fotos'),orderBy('em'),startAfter(last),limit(15)):query(collection(db,'rdo_fotos'),orderBy('em'),limit(15));const s=await getDocs(q);if(s.empty)break;
                for(const d of s.docs){n++;const x=d.data();if(x.img&&!x.url){try{const path=`rdo/${x.rid||'sem-rdo'}/${d.id}.jpg`,url=await stUp(path,b64Blob(x.img),{por:x.por||''});
                  await updateDoc(d.ref,{url,path,img:deleteField(),mig:Date.now()});ok++}catch(e){er++}}prog&&prog({n,ok,er})}
                last=s.docs[s.docs.length-1]}return {n,ok,er}},
            msg:(rid,m)=>{if(!canMsg)return Promise.reject(new Error('sem permissão para comentar'));return track(setDoc(doc(R(rid),'msgs',m.id),{...m,por:user.email,nome,em:Date.now()}))},
            msgDel:(rid,id)=>track(deleteDoc(doc(R(rid),'msgs',id))),
            // mudança de data da programação: o RDO continua no mesmo documento; o da nova data vira um atalho (ali) para ele
            get:async rid=>{const r=R(rid);let s;try{s=await getDoc(r)}catch(e){s=await getDocFromCache(r)}return s.exists()?s.data():null},
            nItens:async rid=>(await getDocs(query(collection(R(rid),'itens'),limit(1)))).size,
            // leitura avulsa de um RDO do dia (Central de RDOs: relatório fotográfico e ZIP), seguindo o atalho da data mudada
            load:async rid=>{let s=await getDoc(R(rid));if(s.exists()&&s.data().ali)s=await getDoc(R(rid=s.data().ali));if(!s.exists())return null;
              const [it,ft]=await Promise.all([getDocs(collection(R(rid),'itens')),getDocs(collection(R(rid),'fotos'))]);
              return {rid,h:s.data().h||{},itens:it.docs.map(d=>({...d.data(),id:d.id})),fotos:ft.docs.map(d=>({...d.data(),id:d.id}))}},
            // fotos de um segmento (janela do segmento no mapa): só as miniaturas deste segmento e lidas quando o usuário toca em "Ver fotos"
            segFotos:async(rid,sid)=>{let s=await getDoc(R(rid));if(s.exists()&&s.data().ali)s=await getDoc(R(rid=s.data().ali));if(!s.exists())return null;
              const ft=await getDocs(query(collection(R(rid),'fotos'),where('seg','==',String(sid))));return {rid,fotos:ft.docs.map(d=>({...d.data(),id:d.id}))}},
            // "Salvar agora": espera a fila de gravações chegar ao servidor (ou o tempo-limite, sem internet)
            estado:()=>{try{return syncState()}catch(e){return null}},
            sync:async(ms=8000)=>{if(navigator.onLine===false)return false;try{await Promise.race([waitForPendingWrites(db),new Promise((_,rj)=>setTimeout(()=>rj(new Error('tempo')),ms))]);return true}catch(e){return false}},
            mover:(alvo,novo,h)=>{if(!canSeg)return Promise.reject(new Error('sem permissão para alterar o RDO'));const b=writeBatch(db),em=Date.now();
              b.set(R(novo),{id:novo,ali:alvo,upd:em,por:user.email},{merge:true});b.set(R(alvo),{id:alvo,...(h?{h}:{}),upd:em,por:user.email},{merge:true});return track(b.commit())}}})(),
        can:isAdm||!!prd.create,val:isAdm||!!prd.edit,admin:isAdm}}
    // versões do projeto (unifilares) com data de corte: lista leve (metadados) + dados lidos só quando usados
    {const VC=new Map();
      window.VersDB={subscribe:cb=>onSnapshot(collection(db,'base_versoes'),s=>cb(s.docs.map(d=>({...d.data(),id:d.id}))),e=>cb(null,e)),
        get:async id=>{if(VC.has(id))return VC.get(id);const p=getDoc(doc(db,'base_versoes_dados',id)).then(s=>s.exists()?JSON.parse(s.data().json):null);VC.set(id,p);try{return await p}catch(e){VC.delete(id);throw e}}}}
    // último horário de cada equipe (sinalização e equipe): compartilhado entre os aparelhos; o app compara pela data do registro
    const pc=window.ACL.perms.calculadora||{};
    if(isAdm||pc.view){const hid=eq=>String(eq).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w-]+/g,'_').slice(0,80)||'_';
      window.EquipeHorasDB={subscribe:cb=>onSnapshot(collection(db,'equipeHoras'),s=>cb(s.docs.map(d=>d.data())),()=>{}),
        save:(eq,h,at)=>{if(!(isAdm||pc.create))return Promise.resolve();return track(setDoc(doc(db,'equipeHoras',hid(eq)),{equipe:String(eq),h,at:Math.round(at),by:user.email})).catch(()=>{})}}}
    if(!isAdm)watchUser(user,true);
    watchPending();startApp()}
  catch(e){if(e&&(e.code==='offline-nocache'||e.code==='unavailable')){gate(`<div class="gmsg bad">Sem internet e sem os dados do projeto neste aparelho.</div><div class="gmsg">No primeiro acesso (ou depois de sair da conta) é preciso estar conectado uma vez para baixar a base do projeto. Depois disso o app abre e funciona sem internet.</div><button type="button" class="gbtn gsec" id="gRetry">Tentar de novo</button>`);$('gRetry').onclick=()=>location.reload();return}
    gate(`<div class="gmsg bad">${esc(errTxt(e))}</div><button type="button" class="gbtn gsec" id="gRetry">Tentar de novo</button><button type="button" class="gbtn gsec" id="gOut">Sair</button>`);
    $('gRetry').onclick=()=>location.reload();$('gOut').onclick=()=>doSignOut().then(()=>location.reload())}
});
// mudanças feitas pelo administrador (liberar, bloquear, desativar) valem sem precisar sair
let watching=false;
function watchUser(user,running){if(watching)return;watching=true;let first=true;
  onSnapshot(doc(db,'users',user.uid),s=>{if(first){first=false;return}location.reload()},()=>{})}

/* =================== Administração =================== */
let ADM={tab:'users',users:[],invites:[],profiles:[],sel:null};
async function loadAdm(){const [u,i,p]=await Promise.all([getDocs(collection(db,'users')),getDocs(collection(db,'invites')),getDocs(collection(db,'profiles'))]);
  ADM.users=u.docs.map(d=>({id:d.id,...d.data()}));ADM.profiles=p.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name).localeCompare(b.name,'pt'));
  const used=new Set(ADM.users.map(x=>normEmail(x.email)));ADM.invites=i.docs.map(d=>({id:d.id,...d.data()})).filter(x=>!used.has(x.id))}
function stOf(u){if(u.kind==='invite')return ['st-inv','Convite pendente'];if(u.active)return ['st-on','Ativo'];return u.invited?['st-off','Inativo']:['st-wait','Aguardando autorização']}
const profName=id=>{const p=ADM.profiles.find(x=>x.id===id);return p?p.name:''};
function permsSummary(p){const n=PAGES.filter(pg=>p&&p[pg.k]&&p[pg.k].view).length;return n?`${n} de ${PAGES.length} páginas`:'sem páginas'}
function matrix(perms,editable){return `<table class="adm-mx"><thead><tr><th>Página</th>${Object.values(ACTS).map(a=>`<th>${a}</th>`).join('')}</tr></thead><tbody>
  ${PAGES.map(pg=>`<tr><td>${pg.t}<small>${Object.entries(pg.help).map(([a,t])=>`${ACTS[a]}: ${t}`).join(' · ')}</small></td>${Object.keys(ACTS).map(a=>pg.acts.includes(a)?`<td><input type="checkbox" data-pg="${pg.k}" data-a="${a}" ${perms&&perms[pg.k]&&perms[pg.k][a]?'checked':''} ${editable?'':'disabled'} aria-label="${ACTS[a]} — ${pg.t}"></td>`:'<td class="na">—</td>').join('')}</tr>`
    +(pg.feats?`<tr class="adm-fr" data-fpg="${pg.k}"><td colspan="${1+Object.keys(ACTS).length}"><details><summary>Funcionalidades da página (${pg.feats.filter(f=>f.k).length})</summary><div class="adm-feats">${pg.feats.map(f=>f.g?`<b class="adm-fg">${esc(f.g)}</b>`
      :`<label><input type="checkbox" data-pg="${pg.k}" data-f="${f.k}" ${perms&&perms[pg.k]&&perms[pg.k].view&&(f.off?((perms[pg.k].f||{})[f.k]===true):((perms[pg.k].f||{})[f.k]!==false))?'checked':''} ${editable?'':'disabled'}> ${esc(f.t)}</label>`).join('')}</div></details></td></tr>`:'')).join('')}</tbody></table>`}
function readMatrix(root){const p={};root.querySelectorAll('.adm-mx input[data-pg][data-a]').forEach(c=>{const pg=c.dataset.pg,a=c.dataset.a;if(!p[pg])p[pg]={};p[pg][a]=c.checked});
  root.querySelectorAll('.adm-mx input[data-pg][data-f]').forEach(c=>{const o=p[c.dataset.pg]||(p[c.dataset.pg]={});(o.f||(o.f={}))[c.dataset.f]=c.checked});
  for(const k in p){if(!p[k].view)for(const a in p[k]){if(a==='f')for(const f in p[k].f)p[k].f[f]=false;else p[k][a]=false}}return p} // sem visualizar, nenhuma ação nem funcionalidade
function bindMatrix(root){root.querySelectorAll('.adm-mx input[data-pg]').forEach(c=>c.addEventListener('change',()=>{const pg=c.dataset.pg,mx=c.closest('.adm-mx');
  const all=mx.querySelectorAll(`input[data-pg="${pg}"]`),view=mx.querySelector(`input[data-pg="${pg}"][data-a="view"]`);
  if(c.dataset.a==='view'&&!c.checked)all.forEach(x=>x.checked=false);
  else if(c.dataset.a==='view'&&c.checked)mx.querySelectorAll(`input[data-pg="${pg}"][data-f]`).forEach(x=>x.checked=true);
  else if(c.checked&&view)view.checked=true}))}
function msgA(t,k){const m=$('admMsg');if(!m)return;m.className='adm-msg '+(k||'');m.textContent=t;m.hidden=false;clearTimeout(msgA.h);msgA.h=setTimeout(()=>m.hidden=true,6000)}

async function renderAdmin(root){if(!window.ACL||!window.ACL.admin){root.innerHTML='<p>Acesso restrito ao administrador principal.</p>';return}
  injectCss();root.innerHTML='<div class="gspin" style="margin:30px auto;border-color:#ccc;border-top-color:#C8101A"></div>';
  try{await loadAdm()}catch(e){root.innerHTML=`<div class="adm-msg bad">${esc(errTxt(e))}</div>`;return}
  root.innerHTML=`<div class="adm-tabs" role="tablist">${[['users','Usuários'],['profiles','Perfis de acesso'],['base','Base do projeto']].map(([k,t])=>`<button type="button" data-tab="${k}" aria-pressed="${ADM.tab===k}">${t}</button>`).join('')}</div><div class="adm-msg" id="admMsg" hidden></div><div id="admBody"></div>`;
  root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{ADM.tab=b.dataset.tab;ADM.sel=null;renderAdmin(root)});
  const B=$('admBody');
  if(ADM.tab==='users')return usersTab(B,root);if(ADM.tab==='profiles')return profilesTab(B,root);return baseTab(B,root)}

function usersTab(B,root){const rows=[...ADM.users.map(u=>({...u,kind:'user'})),...ADM.invites.map(i=>({...i,kind:'invite',email:i.email||i.id}))].sort((a,b)=>String(a.name||a.email).localeCompare(String(b.name||b.email),'pt'));
  if(ADM.sel)return userEditor(B,root,ADM.sel);
  B.innerHTML=`<div class="adm-card"><h2>Usuários <button type="button" class="adm-btn yel" id="admNew">+ Novo usuário</button></h2>
    <div class="adm-list"><div class="adm-row" style="cursor:default"><div><b>${esc(window.ACL.user.name||'Administrador principal')}</b><small>${esc(ADMIN)} · todas as páginas e o gerenciamento</small></div><span class="adm-st st-adm">Administrador</span></div>
    ${(()=>{// separados por perfil: aguardando autorização primeiro, depois cada perfil (A–Z) e por fim permissões próprias; dentro do grupo, ativos antes dos inativos
      const gOf=u=>u.kind!=='invite'&&!u.active&&!u.invited?'0|Aguardando autorização':u.custom||!u.profile?'2|Permissões próprias':'1|'+(profName(u.profile)||'(perfil excluído)');
      const G=new Map();rows.forEach((u,k)=>{const g=gOf(u);if(!G.has(g))G.set(g,[]);G.get(g).push([u,k])});
      const ord=[...G.keys()].sort((a,b)=>a.localeCompare(b,'pt'));const rk=u=>u.active?0:u.kind==='invite'?1:2;
      return ord.map(g=>{const L=G.get(g).sort((a,b)=>rk(a[0])-rk(b[0])||String(a[0].name||a[0].email).localeCompare(String(b[0].name||b[0].email),'pt')),na=L.filter(x=>x[0].active).length,ni=L.length-na;
        return `<div style="display:flex;align-items:baseline;gap:10px;margin:18px 2px 6px;padding-bottom:4px;border-bottom:2px solid #141715"><b style="font-size:15px;letter-spacing:.02em">${esc(g.slice(2))}</b><small style="color:#667">${L.length} usuário(s) · ${na} ativo(s)${ni?` · ${ni} inativo(s)/convite(s)`:''}</small></div>`
          +L.map(([u,k])=>{const [c,t]=stOf(u);const pr=u.custom||!u.profile?'Permissões próprias · '+permsSummary(u.perms):'';
            return `<button type="button" class="adm-row" data-k="${k}"${u.active?'':' style="opacity:.75"'}><div><b>${esc(u.name||'(sem nome)')}</b><small>${esc(u.email)}</small>${pr?`<small>${esc(pr)}</small>`:''}</div><span class="adm-st ${c}">${t}</span></button>`}).join('')}).join('')})()}
    ${rows.length?'':'<p class="adm-note">Nenhum usuário além do administrador. Toque em "Novo usuário" para cadastrar, ou peça para a pessoa criar a conta: ela aparece aqui aguardando autorização.</p>'}</div></div>`;
  $('admNew').onclick=()=>{ADM.sel={kind:'new'};renderAdmin(root)};
  B.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{ADM.sel=rows[+b.dataset.k];renderAdmin(root)})}

function userEditor(B,root,u){const isNew=u.kind==='new';const custom=isNew?false:(u.custom||!u.profile);const perms=u.perms||{};
  const [c,t]=isNew?['st-wait','Novo']:stOf(u);
  B.innerHTML=`<div class="adm-card"><h2>${isNew?'Novo usuário':'Usuário'} <span class="adm-st ${c}">${t}</span></h2>
    <div class="adm-form"><label>Nome<input id="uName" value="${esc(u.name||'')}" autocomplete="off"></label>
      <label>E-mail<input id="uEmail" type="email" value="${esc(u.email||'')}" ${isNew?'':'disabled'} autocomplete="off"></label>
      <label>Equipe do apontador<select id="uEq"><option value="">Nenhuma (vê todas as equipes)</option>${[...new Set([...(window.__EQUIPES||[]),...(u.equipe?[u.equipe]:[])])].map(q=>`<option ${u.equipe===q?'selected':''}>${esc(q)}</option>`).join('')}</select></label>
      <label>Perfil de acesso<select id="uProf"><option value="">Permissões próprias (definidas abaixo)</option>${ADM.profiles.map(p=>`<option value="${esc(p.id)}" ${!custom&&u.profile===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label></div>
    <label class="adm-toggle"><input type="checkbox" id="uAct" ${u.active?'checked':''}> Usuário ativo (pode entrar no aplicativo)</label>
    <div id="uMx"></div>
    <p class="adm-note">${isNew?'O cadastro fica como convite: quando a pessoa entrar pela primeira vez com este e-mail (Google ou e-mail e senha), recebe exatamente estas permissões.':'Com um perfil escolhido, o usuário segue as permissões do perfil. Escolha "Permissões próprias" para liberar ou bloquear páginas só para ele.'}</p>
    <div class="adm-acts"><button type="button" class="adm-btn" id="uSave">Salvar</button><button type="button" class="adm-btn sec" id="uBack">Voltar</button>
      ${isNew?'':`<button type="button" class="adm-btn ${u.active?'red':'sec'}" id="uTog">${u.active?'Desativar':'Ativar'}</button>`}${u.kind==='invite'?'<button type="button" class="adm-btn red" id="uDel">Excluir convite</button>':''}</div></div>`;
  const drawMx=()=>{const pid=$('uProf').value;const p=pid?(ADM.profiles.find(x=>x.id===pid)||{}).perms:perms;$('uMx').innerHTML=(pid?`<p class="adm-note">Permissões do perfil <b>${esc(profName(pid))}</b> (edite em Perfis de acesso):</p>`:'')+matrix(p,!pid);bindMatrix($('uMx'))};
  $('uProf').onchange=drawMx;drawMx();
  $('uBack').onclick=()=>{ADM.sel=null;renderAdmin(root)};
  $('uSave').onclick=async()=>{const pid=$('uProf').value||null;const data={name:$('uName').value.trim(),profile:pid,custom:!pid,perms:pid?{}:readMatrix($('uMx')),active:$('uAct').checked,equipe:$('uEq').value||null};
    try{if(isNew){const e=normEmail($('uEmail').value);if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)){msgA('Informe um e-mail válido.','bad');return}
        if(e===ADMIN){msgA('Este é o e-mail do administrador principal.','bad');return}
        if(ADM.users.some(x=>normEmail(x.email)===e)){msgA('Já existe um usuário com este e-mail.','bad');return}
        await setDoc(doc(db,'invites',e),{...data,email:e,createdAt:serverTimestamp()})}
      else if(u.kind==='invite')await setDoc(doc(db,'invites',u.id),{...data,email:u.email},{merge:true});
      else await updateDoc(doc(db,'users',u.id),{...data,...(data.active?{invited:true}:{}),updatedAt:serverTimestamp()});
      ADM.sel=null;await renderAdmin(root);msgA('Salvo.','ok')}catch(e){msgA(errTxt(e),'bad')}};
  if($('uTog'))$('uTog').onclick=async()=>{try{const ref=u.kind==='invite'?doc(db,'invites',u.id):doc(db,'users',u.id);await updateDoc(ref,u.kind!=='invite'&&!u.active?{active:true,invited:true}:{active:!u.active});ADM.sel=null;await renderAdmin(root);msgA(u.active?'Usuário desativado.':'Usuário ativado.','ok')}catch(e){msgA(errTxt(e),'bad')}};
  if($('uDel'))$('uDel').onclick=async()=>{if(!confirm('Excluir este convite?'))return;try{await deleteDoc(doc(db,'invites',u.id));ADM.sel=null;await renderAdmin(root);msgA('Convite excluído.','ok')}catch(e){msgA(errTxt(e),'bad')}}}

function profilesTab(B,root){const sel=ADM.sel;
  if(sel){const isNew=sel.kind==='new';const users=ADM.users.filter(u=>!u.custom&&u.profile===sel.id);
    B.innerHTML=`<div class="adm-card"><h2>${isNew?'Novo perfil':'Perfil de acesso'}</h2><div class="adm-form"><label>Nome do perfil<input id="pName" value="${esc(sel.name||'')}" placeholder="ex.: Apontador de campo"></label></div>
      <div id="pMx">${matrix(sel.perms||{},true)}</div>${isNew?'':`<p class="adm-note">${users.length} usuário(s) usam este perfil: ${esc(users.map(u=>u.name||u.email).join(', ')||'nenhum')}. Alterações valem para todos eles.</p>`}
      <div class="adm-acts"><button type="button" class="adm-btn" id="pSave">Salvar</button><button type="button" class="adm-btn sec" id="pBack">Voltar</button>${isNew?'':'<button type="button" class="adm-btn red" id="pDel">Excluir perfil</button>'}</div></div>`;
    bindMatrix($('pMx'));$('pBack').onclick=()=>{ADM.sel=null;renderAdmin(root)};
    $('pSave').onclick=async()=>{const name=$('pName').value.trim();if(!name){msgA('Dê um nome ao perfil.','bad');return}
      const id=isNew?(name.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'perfil')+'-'+Date.now().toString(36):sel.id;
      try{await setDoc(doc(db,'profiles',id),{name,perms:readMatrix($('pMx')),updatedAt:serverTimestamp()});ADM.sel=null;await renderAdmin(root);msgA('Perfil salvo.','ok')}catch(e){msgA(errTxt(e),'bad')}};
    if($('pDel'))$('pDel').onclick=async()=>{if(users.length){msgA('Este perfil está em uso. Troque o perfil desses usuários antes de excluir.','bad');return}if(!confirm('Excluir o perfil?'))return;
      try{await deleteDoc(doc(db,'profiles',sel.id));ADM.sel=null;await renderAdmin(root);msgA('Perfil excluído.','ok')}catch(e){msgA(errTxt(e),'bad')}};return}
  B.innerHTML=`<div class="adm-card"><h2>Perfis de acesso <button type="button" class="adm-btn yel" id="pNew">+ Novo perfil</button></h2><div class="adm-list">
    ${ADM.profiles.map((p,k)=>`<button type="button" class="adm-row" data-k="${k}"><div><b>${esc(p.name)}</b><small>${permsSummary(p.perms)} · ${ADM.users.filter(u=>!u.custom&&u.profile===p.id).length} usuário(s)</small></div><span class="adm-st st-inv">Editar</span></button>`).join('')||'<p class="adm-note">Nenhum perfil criado. Exemplos: "Apontador de campo" (Localização, Mapa e Foto), "Programação" (Calculadora e Relatórios).</p>'}</div></div>`;
  $('pNew').onclick=()=>{ADM.sel={kind:'new',perms:{}};renderAdmin(root)};B.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{ADM.sel=ADM.profiles[+b.dataset.k];renderAdmin(root)})}

const OBRA_N={'277':'BR-277 B2 + B3','B4':'BR-373 B4'};
const vId=(obra,rev)=>(obra+'-'+String(rev||'rev').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+Date.now().toString(36)).slice(0,80);
function checkVersao(txt,obra){let d;try{d=JSON.parse(txt)}catch(e){throw new Error('Arquivo não é um JSON válido.')}
  if(!d||!Array.isArray(d.codes)||!Array.isArray(d.rows)||!d.rows.length)throw new Error('O arquivo não tem o formato da base (codes e rows).');
  const isB4=!!(d.src&&Array.isArray(d.src.panos)&&d.base==='BR-373 B4');if(obra==='B4'&&!isB4)throw new Error('Este não é um arquivo da BR-373 B4.');if(obra==='277'&&isB4)throw new Error('Este é um arquivo da BR-373 B4.');
  if(new Blob([txt]).size>1040000)throw new Error('Arquivo grande demais para o servidor (limite de 1 MB).');return d}
async function versoesHtml(){let vs=[];try{vs=(await getDocs(collection(db,'base_versoes'))).docs.map(d=>({...d.data(),id:d.id}))}catch(e){return `<div class="adm-card"><h2>Versões do projeto</h2><p class="adm-note">${esc(errTxt(e))}</p></div>`}
  return ['277','B4'].map(o=>{const l=vs.filter(v=>v.obra===o).sort((a,b)=>String(a.corte).localeCompare(String(b.corte)));
    return `<div class="adm-card"><h2>Versões do projeto (unifilares) — ${OBRA_N[o]}</h2>
      <p class="adm-note">A data de corte define a partir de quando cada revisão vale para o RMP: um lançamento usa a revisão com a maior data de corte até a data da execução. A versão "atual" é a base que o app usa no mapa e na Calculadora.</p>
      <div class="tscroll"><table class="adm-vt"><thead><tr><th>Arquivo</th><th>Revisão</th><th>Data de corte</th><th>Carregada</th><th>Situação</th></tr></thead><tbody>
      ${l.map(v=>`<tr><td>${esc(v.arquivo||'')}<small>${esc(v.rows||'')} estacas · <span data-vpanos="${esc(v.id)}">${v.panos?esc(v.panos)+' panos':'contando panos…'}</span></small></td><td><input class="adm-vrev" data-vrev="${esc(v.id)}" value="${esc(v.rev||'')}" maxlength="40" aria-label="Revisão"></td>
        <td><input type="date" data-vcorte="${esc(v.id)}" value="${esc(v.corte||'')}" aria-label="Data de corte"></td><td><small>${esc(v.carregado||'')}<br>${esc(v.por||'')}</small></td>
        <td>${v.atual?'<b class="adm-st st-ok">Atual</b>':`<button type="button" class="adm-btn" data-vatual="${esc(v.id)}">Tornar atual</button><button type="button" class="adm-btn adm-del" data-vdel="${esc(v.id)}" title="Excluir esta versão">Excluir</button>`}</td></tr>`).join('')||'<tr><td colspan="5"><small>Nenhuma versão cadastrada. Cadastre a base atual e as revisões anteriores com a data de corte de cada uma.</small></td></tr>'}
      </tbody></table></div>
      <div class="adm-form adm-vf"><label>Arquivo da versão (.json)<input type="file" id="vFile${o}" accept=".json,application/json" style="padding-top:10px"></label>
        <label>Revisão<input id="vRev${o}" maxlength="40" placeholder="ex.: R01"></label><label>Data de corte<input type="date" id="vCorte${o}"></label>
        <label class="adm-ck"><input type="checkbox" id="vAtual${o}"> tornar esta a base atual</label>
        <button type="button" class="adm-btn yel" data-vadd="${o}">Cadastrar versão</button>
        ${l.some(v=>v.atual)?'':`<button type="button" class="adm-btn" data-vcur="${o}">Cadastrar a base atual do servidor como versão</button>`}</div></div>`}).join('')}
async function setAtual(id,obra){const vs=(await getDocs(collection(db,'base_versoes'))).docs.map(d=>({...d.data(),id:d.id})).filter(v=>v.obra===obra);
  const ds=await getDoc(doc(db,'base_versoes_dados',id));if(!ds.exists())throw new Error('Dados da versão não encontrados.');const txt=ds.data().json,d=JSON.parse(txt);
  const ver=new Date().toLocaleString('pt-BR'),b=writeBatch(db);const isB4=obra==='B4';
  b.set(doc(db,'base',isB4?'b4':'r08'),{json:txt,version:ver,rows:d.rows.length,...(isB4?{panos:d.src.panos.length}:{}),updatedAt:serverTimestamp(),by:auth.currentUser.email,versao:id});
  for(const v of vs)b.update(doc(db,'base_versoes',v.id),{atual:v.id===id});await b.commit()}
// panos de uma base: trechos contínuos da mesma solução na mesma faixa e no mesmo km (BR-277 conta pelas linhas; B4 pelo src.panos)
function contaPanos(d){if(d&&d.src&&Array.isArray(d.src.panos))return d.src.panos.length;const R=d.rows||[];let n=0;
  for(let L=0;L<6;L++){let i=0;while(i<R.length){const c=R[i][6]&&R[i][6][L];if(!c){i++;continue}let j=i;while(j+1<R.length&&R[j+1][6][L]===c&&R[j+1][5]===R[i][5])j++;n++;i=j+1}}return n}
function bindVersoes(B,root){
  // versões sem a contagem de panos (cadastradas antes): conta e grava
  B.querySelectorAll('[data-vpanos]').forEach(async el=>{if(!/contando/.test(el.textContent))return;const id=el.dataset.vpanos;
    try{const s=await getDoc(doc(db,'base_versoes_dados',id));if(!s.exists()){el.textContent='sem dados';return}const n=contaPanos(JSON.parse(s.data().json));el.textContent=n+' panos';await updateDoc(doc(db,'base_versoes',id),{panos:n})}catch(x){el.textContent='panos: —'}});
  B.querySelectorAll('[data-vdel]').forEach(b=>b.onclick=async()=>{const id=b.dataset.vdel;const tr=b.closest('tr');const nome=tr?tr.cells[0].firstChild.textContent:id;
    if(!confirm(`Excluir a versão "${nome}"?\n\nEla sai da lista, dos mapas e da comparação do RMP. A base atual do app não muda.`))return;
    try{b.disabled=true;const bt=writeBatch(db);bt.delete(doc(db,'base_versoes',id));bt.delete(doc(db,'base_versoes_dados',id));await bt.commit();msgA('Versão excluída.','ok');baseTab(B,root)}catch(x){msgA(errTxt(x),'bad');b.disabled=false}});
  B.querySelectorAll('[data-vcorte]').forEach(i=>i.onchange=async()=>{try{await updateDoc(doc(db,'base_versoes',i.dataset.vcorte),{corte:i.value});msgA('Data de corte salva.','ok')}catch(x){msgA(errTxt(x),'bad')}});
  B.querySelectorAll('[data-vrev]').forEach(i=>i.onchange=async()=>{try{await updateDoc(doc(db,'base_versoes',i.dataset.vrev),{rev:i.value.trim()});msgA('Revisão salva.','ok')}catch(x){msgA(errTxt(x),'bad')}});
  B.querySelectorAll('[data-vatual]').forEach(b=>b.onclick=async()=>{const id=b.dataset.vatual,obra=id.startsWith('B4-')?'B4':'277';if(!confirm('Tornar esta versão a base atual do app ('+OBRA_N[obra]+')? Os usuários recebem a nova base ao abrir o app.'))return;
    try{b.disabled=true;await setAtual(id,obra);msgA('Base atual trocada.','ok');baseTab(B,root)}catch(x){msgA(errTxt(x),'bad');b.disabled=false}});
  B.querySelectorAll('[data-vadd]').forEach(b=>b.onclick=async()=>{const o=b.dataset.vadd,f=$('vFile'+o).files[0],rev=$('vRev'+o).value.trim(),corte=$('vCorte'+o).value;
    if(!f||!rev||!corte){msgA('Informe o arquivo, a revisão e a data de corte.','bad');return}
    try{b.disabled=true;const txt=await f.text(),d=checkVersao(txt,o);const id=vId(o==='B4'?'B4':'277',rev),bt=writeBatch(db);
      bt.set(doc(db,'base_versoes_dados',id),{json:txt});bt.set(doc(db,'base_versoes',id),{id,obra:o,arquivo:f.name,rev,corte,atual:false,rows:d.rows.length,panos:contaPanos(d),carregado:new Date().toLocaleString('pt-BR'),por:auth.currentUser.email});
      await bt.commit();if($('vAtual'+o).checked)await setAtual(id,o);msgA('Versão cadastrada.','ok');baseTab(B,root)}catch(x){msgA(errTxt(x),'bad');b.disabled=false}});
  B.querySelectorAll('[data-vcur]').forEach(b=>b.onclick=async()=>{const o=b.dataset.vcur;const corte=prompt('Data de corte da base atual (AAAA-MM-DD):','');if(!corte)return;if(!/^\d{4}-\d{2}-\d{2}$/.test(corte)){msgA('Data no formato AAAA-MM-DD.','bad');return}
    const rev=prompt('Revisão da base atual (ex.: R01):','')||'atual';
    try{const s=await getDoc(doc(db,'base',o==='B4'?'b4':'r08'));if(!s.exists())throw new Error('Sem base atual no servidor.');const txt=s.data().json,d=JSON.parse(txt);const id=vId(o==='B4'?'B4':'277',rev),bt=writeBatch(db);
      bt.set(doc(db,'base_versoes_dados',id),{json:txt});bt.set(doc(db,'base_versoes',id),{id,obra:o,arquivo:(o==='B4'?'base-BR373-B4':'data')+'.json (base atual de '+(s.data().version||'')+')',rev,corte,atual:true,rows:d.rows.length,panos:contaPanos(d),carregado:new Date().toLocaleString('pt-BR'),por:auth.currentUser.email});
      await bt.commit();msgA('Base atual cadastrada como versão.','ok');baseTab(B,root)}catch(x){msgA(errTxt(x),'bad')}})}
async function baseTab(B,root){const info={};
  for(const id of ['r08','b4']){try{const s=await getDoc(doc(db,'base',id));if(s.exists()){const d=s.data();info[id]=`Versão carregada em ${esc(d.version)} · ${esc(d.rows||'')} estacas${d.panos?` · ${esc(d.panos)} panos`:''} · por ${esc(d.by||'')}`}}catch(e){info[id]=esc(errTxt(e))}}
  B.innerHTML=`<div class="adm-card"><h2>Base do projeto (R08 + estacas)</h2><p class="adm-note">${info.r08||'Nenhuma base carregada.'}</p>
    <p class="adm-note">A base fica no servidor e só é entregue a usuários ativos com alguma página liberada. Para atualizar, envie um novo arquivo data.json.</p>
    <div class="adm-form"><label>Novo arquivo da base<input type="file" id="bFile" accept=".json,application/json" style="padding-top:10px"></label></div></div>
    <div class="adm-card"><h2>Base da BR-373 B4 (unifilar + KMZ de estacas)</h2><p class="adm-note">${info.b4||'Nenhuma base carregada: a aba Estacas BR-373 B4 fica sem dados até o envio.'}</p>
    <p class="adm-note">Entregue só a usuários ativos com a página "Estacas BR-373 B4" liberada. Arquivo: base-BR373-B4.json.</p>
    <div class="adm-form"><label>Arquivo da base B4<input type="file" id="bFileB4" accept=".json,application/json" style="padding-top:10px"></label></div></div>`+await versoesHtml();
  bindVersoes(B,root);
  $('bFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const v=await uploadBase(f);msgA('Base atualizada ('+v+'). Os usuários recebem a nova versão ao abrir o app.','ok');baseTab(B,root)}catch(x){msgA(errTxt(x),'bad')}};
  $('bFileB4').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const v=await uploadBase(f,'b4');msgA('Base da BR-373 B4 carregada ('+v+'). Reabra o app para ver a aba com os dados.','ok');baseTab(B,root)}catch(x){msgA(errTxt(x),'bad')}}}
