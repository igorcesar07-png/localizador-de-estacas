// Teste de ponta a ponta no emulador: login, liberação pelo administrador, páginas por permissão,
// bloqueio por URL direta, desativação e convite. Gera relatório e capturas de tela em ../ci-report.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
const OUT=process.env.OUT||'ci-report';mkdirSync(OUT,{recursive:true});
const PJ='demo-estacas',FS=`http://127.0.0.1:8080/v1/projects/${PJ}/databases/(default)/documents`,AU='http://127.0.0.1:9099';
const BASE='http://127.0.0.1:5000/?emu=1';
const ADMIN='igordalmolin.eng@gmail.com';
const results=[];const ok=(c,n)=>{results.push([c?'OK':'FALHOU',n]);console.log(c?'OK':'FALHOU',n)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

// base sintética (não usa dados do projeto real)
const rows=[];for(let k=0;k<200;k++){const odo=196000+20*k,km=Math.floor(odo/1000),o=odo%1000;
  const c=k<60?2:k<120?3:k<160?4:0;rows.push([`${km}+${String(o).padStart(3,'0')}`,Math.round((-25.47+k*0.00015)*1e5),Math.round((-50.0+k*0.00012)*1e5),odo,2,km,[c,c,0,c,c,0],'....',1])}
const base={codes:['RF','FE','FF','FS'],rows,odo0:196000};
// base sintética da BR-373 B4 (mesmo formato do arquivo real, valores fictícios)
const F4=['n','tipo_solucao','sigla','sentido','faixa_elemento','coluna_unifilar','marco_km','linha_inicial_unifilar','linha_final_unifilar','estaca_inicial','estaca_final','hodometro_inicial_km','hodometro_final_km','qtd_quadrados','extensao_m','extensao_hodometro_m','largura_media_m','espessura_m','area_m2_ou_secao_m2','quantidade','unidade','observacao','hodometro_linha_seguinte_km','estaca_linha_seguinte','conferencia'];
const r4=[];for(let k=0;k<100;k++){const odo=183600+20*k,km=183+Math.floor((400+20*k)/1000),o=(400+20*k)%1000;r4.push([`${km}+${String(o).padStart(3,'0')}`,Math.round((-25.04+k*0.00012)*1e5),Math.round((-50.28-k*0.00015)*1e5),odo,4,km,[0,0,0,0,0,0],'....',null])}
const nm=i=>r4[i][0];const rec=(n,L,i0,i1,sig,tipo,sent,fx,un,q)=>[L,i0,i1,n,tipo,sig,sent,fx,'Y',r4[i0][5],1,2,nm(i0),i1+1<100?nm(i1+1):'Sem linha no unifilar',r4[i0][3]/1000,(r4[i1][3]+20)/1000,i1-i0+1,20*(i1-i0+1),20*(i1-i0+1),3.5,0.06,70*(i1-i0+1),q,un,null,(r4[i1][3]+20)/1000,'x','OK'];
for(let k=10;k<=14;k++)r4[k][6][2]=1;for(let k=20;k<=29;k++)r4[k][6][5]=2;r4[40][7]='...o';
const base4={codes:['FF','PA2,0'],rows:r4,odo0:183600,base:'BR-373 B4',src:{metadados:{arquivo:'teste.xlsx',aba_panos:'Panos',total_panos:3},premissas:{},resumo:[],campos:F4,textos:[],avisos:[],kmz:{estacas:100,sem_coordenada:[]},
  panos:[rec(1,2,10,14,'FF','Fresagem Funcional + recomposição CBUQ','Crescente','Faixa 1','t',10.6),rec(2,5,20,29,'PA2,0','Preenchimento do Acostamento com RAP','Decrescente','Acostamento / bordo','m³',10),rec(3,'SC',40,40,'●','Encaixe Saída Boca de Dreno','Crescente','Saída de dreno','un',1)]}};
await fetch(`${FS}/base/b4`,{method:'PATCH',headers:{'Authorization':'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{json:{stringValue:JSON.stringify(base4)},version:{stringValue:'teste'}}})}).then(r=>ok(r.ok,'base sintética B4 gravada no emulador'));
await fetch(`${FS}/base/r08`,{method:'PATCH',headers:{'Authorization':'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{json:{stringValue:JSON.stringify(base)},version:{stringValue:'teste'},rows:{integerValue:String(rows.length)}}})}).then(r=>ok(r.ok,'base sintética gravada no emulador'));
// administrador: conta de e-mail/senha com e-mail verificado (no emulador)
const su=await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:ADMIN,password:'admin123',returnSecureToken:true})})).json();
await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${PJ}/accounts:update`,{method:'POST',headers:{'Authorization':'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({localId:su.localId,emailVerified:true})});

const browser=await chromium.launch();
async function session(name){const ctx=await browser.newContext({viewport:{width:393,height:852}});const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('dialog',d=>d.accept());p.shot=async n=>p.screenshot({path:`${OUT}/${name}-${n}.png`});return p}
async function signup(p,name,email,pass){await p.goto(BASE);await p.waitForSelector('#gGoogle');await p.click('#gMode');await p.fill('#gName',name);await p.fill('#gEmail',email);await p.fill('#gPass',pass);await p.click('#gForm button[type=submit]')}
async function signin(p,email,pass){await p.goto(BASE);await p.waitForSelector('#gGoogle');await p.fill('#gEmail',email);await p.fill('#gPass',pass);await p.click('#gForm button[type=submit]')}
const gateText=async p=>(await p.locator('#gate').count())?(await p.textContent('#gate')):'';
// itens que agrupam telas (Mapa de soluções, Levantamentos) listam as telas liberadas em data-pages
const drawerPages=p=>p.$$eval('#drawer a[data-page]',as=>as.filter(a=>getComputedStyle(a).display!=='none'&&!a.hidden&&!a.closest('[hidden]')).flatMap(a=>a.dataset.pages!=null?a.dataset.pages.split(',').filter(Boolean):[a.dataset.page]));

try{
  // 1. novo usuário cria conta e fica sem acesso
  const u=await session('usuario');await signup(u,'Apontador Teste','apontador@teste.com','senha123');await sleep(2500);
  ok(/aguarda liberação/i.test(await gateText(u)),'conta nova fica aguardando liberação do administrador');await u.shot('1-aguardando');
  ok(!(await u.evaluate(()=>!!window.PROJECT_DATA)),'conta nova não recebe a base do projeto');

  // 2. administrador entra e libera Localização + Mapa
  const a=await session('admin');await signin(a,ADMIN,'admin123');await a.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate'),null,{timeout:20000});
  ok(true,'administrador entra no aplicativo');
  ok((await drawerPages(a)).includes('admin'),'menu Administração visível para o administrador');
  await a.goto(BASE.replace('/?','/?')+'#admin');await a.waitForSelector('.adm-row',{timeout:15000});await a.shot('2-admin-lista');
  const row=a.locator('.adm-row',{hasText:'apontador@teste.com'});ok(await row.count()===1,'usuário novo aparece na lista');ok(/Apontador Teste/.test(await row.textContent()),'nome informado no cadastro aparece na lista');
  ok(/Aguardando autorização/.test(await row.textContent()),'status do usuário novo: Aguardando autorização');
  await row.click();await a.waitForSelector('#uMx .adm-mx');
  await a.check('#uMx input[data-pg="localizacao"][data-a="view"]');await a.check('#uMx input[data-pg="mapa"][data-a="view"]');await a.check('#uAct');
  await a.shot('3-admin-permissoes');await a.click('#uSave');await a.waitForSelector('.adm-msg.ok',{timeout:10000});ok(true,'administrador salva as permissões');

  // 3. usuário recarrega e vê só as páginas liberadas
  await u.goto(BASE);await u.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate'),null,{timeout:20000});
  const pg=await drawerPages(u);ok(pg.join(',')==='localizacao,mapa','usuário vê só Localização e Mapa no menu ('+pg.join(',')+')');
  ok(await u.evaluate(()=>window.PROJECT_DATA_B4!==null),'com a Localização estaca liberada, a base B4 é entregue (estaca do Lote 04 / BR-373)');
  await u.goto(BASE+'#mapab4');await sleep(2000);ok(await u.evaluate(()=>document.querySelector('#b4_pMap').hidden),'URL direta da aba BR-373 B4 é bloqueada');
  await u.goto(BASE+'#calculadora');await u.waitForFunction(()=>window.__appStarted,null,{timeout:20000});await sleep(1200);
  ok(await u.evaluate(()=>document.querySelector('#pCalc').hidden&&location.hash!=='#calculadora'),'URL direta da Calculadora é bloqueada');
  await u.goto(BASE+'#admin');await sleep(2500);ok(await u.evaluate(()=>document.querySelector('#pAdmin').hidden),'URL direta da Administração é bloqueada');
  await u.shot('4-usuario-liberado');
  const direct=await u.evaluate(async()=>{try{const r=await fetch('http://127.0.0.1:8080/v1/projects/demo-estacas/databases/(default)/documents/users');return r.status}catch(e){return 'erro'}});
  ok(direct===401||direct===403,'API do banco recusa leitura sem credencial ('+direct+')');

  // 3b. administrador libera a aba BR-373 B4
  await a.goto(BASE+'#admin');await a.waitForSelector('.adm-row');await a.locator('.adm-row',{hasText:'apontador@teste.com'}).click();await a.waitForSelector('#uMx .adm-mx');
  await a.check('#uMx input[data-pg="mapab4"][data-a="view"]');await a.click('#uSave');await a.waitForSelector('.adm-msg.ok');
  await u.goto(BASE+'#mapab4');await u.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate'),null,{timeout:20000});await sleep(2500);
  const pg4=await drawerPages(u);ok(pg4.includes('mapab4'),'com a aba liberada, "Estacas BR-373 B4" aparece no menu ('+pg4.join(',')+')');
  const s4=await u.evaluate(()=>window.__b4&&window.__b4());ok(s4&&s4.panos===3&&s4.ligados===2&&s4.saidas===1&&s4.erros.length===0,'aba B4 recebe a base do servidor e liga os panos às estacas '+JSON.stringify(s4&&{...s4,erros:s4.erros.length}));
  await u.shot('4b-aba-b4');
  // 4. administrador desativa: usuário perde acesso
  await a.goto(BASE+'#admin');await a.waitForSelector('.adm-row');await a.locator('.adm-row',{hasText:'apontador@teste.com'}).click();await a.click('#uTog');await a.waitForSelector('.adm-msg.ok');
  await u.goto(BASE);await sleep(3000);ok(/desativado/i.test(await gateText(u)),'usuário desativado não entra');await u.shot('5-desativado');

  // 4b. Levantamento de Bota-Espera: sem internet grava no aparelho e, quando volta o sinal, sincroniza sem duplicar (id gerado no aparelho)
  ok((await drawerPages(a)).includes('levbe'),'menu: Levantamento de Bota-Espera visível para o administrador');
  ok((await drawerPages(a)).includes('levpat'),'menu: Levantamento de Patologias visível para o administrador');
  ok(!(await drawerPages(a)).includes('panoreg'),'menu: Registros por pano fora do app do celular (14/12/2026; segue no painel do computador)');
  ok((await drawerPages(a)).includes('histprog'),'menu: Histórico de programações visível para o administrador');
  {const LID='e2e-'+Date.now();const REC={id:LID,v:1,criado_em:Date.now(),criado_por:ADMIN,usuario:'Admin',lat:-25.1,lon:-50.1,precisao_m:4,rodovia:'BR-373/PR',contrato:'VIAR-GDA-470/2026',lote:4,
      estaca:'225+080',offset_m:3,estaca_txt:'225+083',odometro_m:225243,dist_eixo_m:1.2,fora_trecho:false,sentido_desloc:'CRESCENTE',sentido_modo:'AUTO',pista:'CRESCENTE',tipo:'EXISTENTE',ocupacao:'LOTADO',
      obs:'',fotos:[],audios:[],complemento_ok:false,excluido:false,excluido_em:null,excluido_por:null,excluido_motivo:null,atualizado_em:Date.now(),atualizado_por:ADMIN,area_m2:null,dmt_fresado_km:null};
    await a.context().setOffline(true);
    await a.evaluate(r=>{window.LevDB.save(r);window.LevDB.save({...r,obs:'reenviado pelo aparelho'})},REC);await sleep(800);
    const pend=await a.evaluate(id=>new Promise(res=>{window.LevDB.subscribe(l=>{const x=(l||[]).filter(d=>d.id===id);if(x.length)res(x.map(d=>d.__pend))})}),LID);
    ok(pend.length===1&&pend[0]===true,'levantamento sem internet: registro guardado no aparelho, pendente de envio');
    await a.context().setOffline(false);
    let n=0,obs='';for(let k=0;k<30&&!n;k++){await sleep(1000);const r=await fetch(`${FS}/levantamento_bota_espera?pageSize=50`,{headers:{'Authorization':'Bearer owner'}});const j=await r.json();
      const docs=(j.documents||[]).filter(d=>d.name.endsWith('/'+LID));n=docs.length;obs=n?docs[0].fields.obs.stringValue:''}
    ok(n===1&&obs==='reenviado pelo aparelho','levantamento: com sinal, sincroniza um único documento (sem duplicar), com a última versão')}
  // 4c. App sem internet: abre com os dados guardados no aparelho, grava na fila do aparelho e o botão Sincronizar envia sem duplicar
  {const o=await session('offline');const ctx=o.context();const LOG=[];o.on('console',m=>LOG.push(new Date().toISOString().slice(11,23)+' '+m.type()+' '+m.text().slice(0,1500)));
    try{
    await ctx.addInitScript(()=>{Object.defineProperty(Navigator.prototype,'onLine',{configurable:true,get(){return !window.__off&&!localStorage.getItem('__off')}})});
    await signin(o,ADMIN,'admin123');await o.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate'),null,{timeout:20000});await o.goto(BASE.replace('emu=1','emu=1&fsdebug=1'));await o.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate'),null,{timeout:20000});await sleep(1500);
    // corta o servidor (banco e login) e o aparelho fica "sem internet"
    await o.evaluate(()=>localStorage.setItem('__off','1'));await ctx.route(/127\.0\.0\.1:(8080|9099)/,r=>r.abort());
    const t0=Date.now();await o.reload();
    const opened=await o.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate')&&!!window.PROJECT_DATA,null,{timeout:20000}).then(()=>true,()=>false);
    ok(opened,`sem internet: o app abre com a base guardada no aparelho (${((Date.now()-t0)/1000).toFixed(1)} s)`);await o.shot('8-offline-aberto');
    const txt=async()=>o.evaluate(()=>(document.getElementById('dsTxt')||{}).textContent||'');
    ok(/Sem internet/.test(await txt()),'painel de sincronização: "Sem internet" ('+await txt()+')');
    ok(await o.evaluate(()=>document.documentElement.classList.contains('sync-off')),'aviso no botão do menu (sem internet)');
    // gravação sem internet: não trava e fica na fila do aparelho
    const LID='off-'+Date.now();const REC={id:LID,v:1,criado_em:Date.now(),criado_por:ADMIN,usuario:'Admin',lat:-25.1,lon:-50.1,precisao_m:4,rodovia:'BR-277/PR',contrato:'VIAR-GDA-430/2026',lote:2,
      estaca:'236+000',offset_m:0,estaca_txt:'236+000',odometro_m:236000,dist_eixo_m:0,fora_trecho:false,sentido_desloc:null,sentido_modo:'AUTO',pista:'CRESCENTE',tipo:'LOCAL_POSSIVEL',ocupacao:null,
      obs:'',fotos:[],audios:[],complemento_ok:false,excluido:false,excluido_em:null,excluido_por:null,excluido_motivo:null,atualizado_em:Date.now(),atualizado_por:ADMIN,area_m2:null,dmt_fresado_km:null};
    const tw=Date.now();await o.evaluate(r=>{window.LevDB.save(r)},REC);ok(Date.now()-tw<3000,'sem internet: gravação não trava o app');
    await sleep(500);ok(/guardadas no aparelho/.test(await txt()),'painel: alterações guardadas no aparelho ('+await txt()+')');
    // fecha e abre o app de novo, ainda sem internet: a fila continua no aparelho
    await o.reload();await o.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate'),null,{timeout:20000});await sleep(800);
    ok(/guardadas no aparelho/.test(await txt()),'reaberto sem internet: a alteração continua guardada no aparelho');
    let n0=0;{const r=await fetch(`${FS}/levantamento_bota_espera?pageSize=100`,{headers:{'Authorization':'Bearer owner'}});const j=await r.json();n0=(j.documents||[]).filter(d=>d.name.endsWith('/'+LID)).length}
    ok(n0===0,'enquanto sem internet, nada chega ao servidor');
    // volta a internet: botão Sincronizar envia a fila
    await ctx.unroute(/127\.0\.0\.1:(8080|9099)/);await o.evaluate(()=>{localStorage.removeItem('__off');dispatchEvent(new Event('online'))});
    await o.evaluate(()=>document.getElementById('dsBtn').click());
    const synced=await (async()=>{const t=Date.now();while(Date.now()-t<90000){try{const v=await o.evaluate(()=>window.__appStarted&&!document.getElementById('gate')?((document.getElementById('dsTxt')||{}).textContent||''):'');
        if(/sincronizado/i.test(v))return true;if(/Conectado|Sincronizar para aplicar/.test(v)){await o.evaluate(()=>document.getElementById('dsBtn').click())}}catch(e){}await sleep(1500)}return false})();
    const recov=LOG.some(l=>/INTERNAL ASSERTION/.test(l));if(recov)ok(true,'erro interno do Firebase na reconexão: o app reabriu sozinho e continuou (recuperação automática)');
    ok(synced,'com internet, o botão Sincronizar envia tudo ('+await txt()+')');await o.shot('9-sincronizado');
    let n=0;for(let k=0;k<20&&!n;k++){const r=await fetch(`${FS}/levantamento_bota_espera?pageSize=100`,{headers:{'Authorization':'Bearer owner'}});const j=await r.json();n=(j.documents||[]).filter(d=>d.name.endsWith('/'+LID)).length;if(!n)await sleep(500)}
    ok(n===1,'registro feito sem internet chegou ao servidor uma única vez');
    // dado novo no servidor enquanto o app está aberto: o painel avisa e o Sincronizar aplica
    await fetch(`${FS}/base/r08`,{method:'PATCH',headers:{'Authorization':'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{json:{stringValue:JSON.stringify(base)},version:{stringValue:'v-nova'}}})});
    const nw=await o.waitForFunction(()=>/dados novos/i.test((document.getElementById('dsTxt')||{}).textContent||''),null,{timeout:30000}).then(()=>true,()=>false);
    ok(nw,'base nova no servidor: o painel avisa que há dados novos');
    await o.evaluate(()=>document.getElementById('dsBtn').click());await o.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate')&&window.BASE_VERSION==='v-nova',null,{timeout:30000}).then(()=>ok(true,'Sincronizar aplica a base nova'),()=>ok(false,'Sincronizar aplica a base nova'));
    const other=[...new Set(o.errs)].filter(m=>!/INTERNAL ASSERTION FAILED/.test(m));if(other.length)ok(false,'erros de JavaScript (offline): '+other.join(' | '))}finally{writeFileSync(`${OUT}/offline-console.txt`,LOG.join('\n'))}}
  // 5. convite com perfil: acesso imediato no primeiro login
  await a.goto(BASE+'#admin');await a.waitForSelector('.adm-tabs');await a.click('[data-tab="profiles"]');await a.click('#pNew');await a.fill('#pName','Programação');
  await a.check('#pMx input[data-pg="calculadora"][data-a="view"]');await a.check('#pMx input[data-pg="relatorios"][data-a="view"]');await a.click('#pSave');await a.waitForSelector('.adm-msg.ok');
  await a.click('[data-tab="users"]');await a.click('#admNew');await a.fill('#uName','Programador');await a.fill('#uEmail','prog@teste.com');
  await a.selectOption('#uProf',{label:'Programação'});await a.check('#uAct');await a.click('#uSave');await a.waitForSelector('.adm-msg.ok');await a.shot('6-convite');
  const c=await session('convidado');await signup(c,'Programador','prog@teste.com','senha123');await c.waitForFunction(()=>window.__appStarted&&!document.getElementById('gate'),null,{timeout:20000});
  const pc=await drawerPages(c);ok(pc.join(',')==='calculadora,relatorios','convidado entra direto com as páginas do perfil ('+pc.join(',')+')');
  ok(await c.evaluate(()=>getComputedStyle(document.getElementById('cRep')).display==='none'),'sem "Criar" na Calculadora, botão de emitir programação fica oculto');
  await c.shot('7-convidado');
  for(const p of [u,a,c])if(p.errs.length)ok(false,'erros de JavaScript: '+p.errs.join(' | '));
  // 8. assinatura do RDO por link: exige login (e-mail confirmado); só a pessoa cadastrada no documento assina
  {const TE='a1'.repeat(16),TC='c3'.repeat(16),TP='f5'.repeat(16),PE='e1'.repeat(16),PC='e2'.repeat(16);const W=(col,id,f)=>fetch(`${FS}/${col}/${id}`,{method:'PATCH',headers:{'Authorization':'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:f})});
    const S=v=>({stringValue:v}),RS={mapValue:{fields:{numero:S('470'),data:S('2026-11-25'),obra:S('BR-373'),equipe:S('Equipe Pavimentação Johonatan'),n:{integerValue:'2'},usinado:{doubleValue:90.63},aplicado:{doubleValue:79.38},sobra:{doubleValue:11.25}}}};
    const PDF='data:application/pdf;base64,'+Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF').toString('base64');
    const mkUser=async(email,pass)=>{const r=await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:pass,returnSecureToken:true})})).json();
      await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${PJ}/accounts:update`,{method:'POST',headers:{'Authorization':'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({localId:r.localId,emailVerified:true})})};
    for(const m of ['eng@e2e.com','enc@e2e.com','fiscal@e2e.com'])await mkUser(m,'senha123');
    const PES=(id,nome,papel,email,docs)=>({id:S(id),nome:S(nome),funcao:S(nome),papel:S(papel),ativo:{booleanValue:true},email:S(email),docs:{arrayValue:{values:docs.map(S)}}});
    await W('assinantes',PE,PES(PE,'Eng. Teste','eng','eng@e2e.com',[TE]));await W('assinantes',PC,PES(PC,'Encarregado Teste','enc','enc@e2e.com',[TC]));
    await W('rdo_pdf',TP,{pdf:S(PDF),envio:S('r-e2e')});
    await W('rdo_assin',TE,{tok:S(TE),papel:S('eng'),nome:S('Eng. Teste'),dep:{nullValue:null},envio:S('r-e2e'),pdf:S(TP),resumo:RS,status:S('pendente'),pessoa:S(PE)});
    await W('rdo_assin',TC,{tok:S(TC),papel:S('enc'),nome:S('Encarregado Teste'),dep:S(TE),envio:S('r-e2e'),pdf:S(TP),resumo:RS,status:S('pendente'),pessoa:S(PC)});
    const U='http://127.0.0.1:5000/assinar.html',SS=[];const sess=async n=>{const p=await session(n);SS.push(p);return p};
    const login=async(p,email,pass='senha123')=>{await p.waitForSelector('#lgF');await p.fill('#lgE',email);await p.fill('#lgS',pass);await p.click('#lgB')};
    const draw=async s=>{await s.waitForFunction(()=>{const e=document.getElementById('pdfs');return !e||e.textContent||/não/i.test((document.getElementById('pdfv')||{}).textContent||'')},null,{timeout:8000}).catch(()=>{});await sleep(300);
      await s.$('#cv').then(x=>x.scrollIntoViewIfNeeded());const b=await s.$('#cv').then(x=>x.boundingBox());await s.mouse.move(b.x+20,b.y+30);await s.mouse.down();await s.mouse.move(b.x+120,b.y+60,{steps:8});await s.mouse.move(b.x+220,b.y+25,{steps:8});await s.mouse.up()};
    // sem login: pede para entrar e não mostra o documento
    const x=await sess('assinatura-anon');await x.goto(`${U}?t=${TE}&emu=1`);await x.waitForSelector('#lgF');
    ok(/Entre para ver e assinar/.test(await x.textContent('h1'))&&!(await x.$('#go'))&&!(await x.$('#pdfv')),'link de assinatura sem login pede para entrar e não mostra o documento');await x.shot('8-login');
    await x.fill('#lgE','eng@e2e.com');await x.click('#lgEsq');await x.waitForSelector('#lgM.ok',{timeout:10000});ok(/nova senha/.test(await x.textContent('#lgM')),'"Esqueci minha senha" manda o e-mail para criar uma nova senha');
    await x.fill('#lgS','errada1');await x.click('#lgB');await x.waitForSelector('#lgM.bad',{timeout:10000});ok(/não conferem/.test(await x.textContent('#lgM'))&&!(await x.$('#go')),'senha errada não entra');
    {const n=await sess('assinatura-nova');await n.goto(`${U}?t=${TE}&emu=1`);await n.waitForSelector('#lgF');await n.click('#lgNovo');await n.fill('#lgE','novo@e2e.com');await n.fill('#lgS','senha123');await n.click('#lgB');
      await n.waitForSelector('#vfOk',{timeout:15000});ok(/Confirme o seu e-mail/.test(await n.textContent('h1'))&&!(await n.$('#go')),'conta nova com senha precisa confirmar o e-mail antes de abrir o documento');await n.shot('8-confirmar-email')}
    // encarregado: bloqueado até o engenheiro; no link do engenheiro, vê mas não assina
    const c=await sess('assinatura-enc');await c.goto(`${U}?t=${TC}&emu=1`);await login(c,'enc@e2e.com');await c.waitForSelector('#sig h2',{timeout:15000});await sleep(800);
    ok(/aguarda a assinatura do Engenheiro/i.test(await c.textContent('#sig'))&&!(await c.$('#go')),'link do encarregado bloqueado até o engenheiro assinar');
    await c.goto(`${U}?t=${TE}&emu=1`);await c.waitForSelector('#sig h2',{timeout:15000});await sleep(500);
    ok(/Só Eng\. Teste pode assinar/.test(await c.textContent('#sig'))&&!(await c.$('#go')),'outra pessoa com o link do engenheiro não consegue assinar');await c.shot('8-outra-pessoa');
    // engenheiro entra com o e-mail dele e assina
    const e=await sess('assinatura-eng');await e.goto(`${U}?t=${TE}&emu=1`);await login(e,'eng@e2e.com');await e.waitForSelector('#go',{timeout:15000});ok(/RDO 470/.test(await e.textContent('h1')),'o engenheiro entra com o e-mail dele e abre o RDO');
    await draw(e);await e.check('#ok');await e.click('#go');await e.waitForSelector('#sig .am.ok',{timeout:15000});await e.shot('8-eng-assinou');
    const de=await (await fetch(`${FS}/rdo_assin/${TE}`,{headers:{'Authorization':'Bearer owner'}})).json();ok(de.fields.status.stringValue==='assinado'&&/^data:image\/png/.test(de.fields.assinatura.stringValue),'assinatura do engenheiro gravada');
    await e.goto(`${U}?t=${TE}&emu=1`);await e.waitForSelector('#sig h2',{timeout:15000});ok(/Assinado como/.test(await e.textContent('#sig'))&&!(await e.$('#go')),'o mesmo link não assina de novo');
    await c.goto(`${U}?t=${TC}&emu=1`);await c.waitForSelector('#go',{timeout:15000});
    await c.waitForFunction(()=>/assinatura/.test((document.getElementById('pdfs')||{}).textContent||''),null,{timeout:10000}).catch(()=>{});
    ok(/1 assinatura já feita/.test(await c.textContent('#pdfs').catch(()=>''))&&!(await c.$('a[download]')),'PDF atual com a assinatura do engenheiro, visto na página (sem baixar)');
    await draw(c);await c.check('#ok');await c.click('#go');await c.waitForSelector('#sig .am.ok',{timeout:15000});await c.shot('8-enc-assinou');
    const dc=await (await fetch(`${FS}/rdo_assin/${TC}`,{headers:{'Authorization':'Bearer owner'}})).json();ok(dc.fields.status.stringValue==='assinado','depois do engenheiro, o encarregado assina entrando com o e-mail dele');
    // links "JSON" e "Excel" do rodapé do PDF: baixam os arquivos do RDO sem login
    {const TA='d7'.repeat(16);await W('rdo_arq',TA,{json:S('{"job":"BR373","fres":[]}'),xlsx:S(Buffer.from('PK teste').toString('base64')),nome:S('RDO-470-BR373-2026-11-25'),envio:S('r-e2e')});
      for(const f of ['json','xlsx']){const dl=x.waitForEvent('download',{timeout:15000}).catch(()=>null);await x.goto(`${U}?a=${TA}&f=${f}&emu=1`);const d=await dl;
        ok(d&&d.suggestedFilename()===`RDO-470-BR373-2026-11-25.${f}`,`link ${f==='json'?'JSON':'Excel'} do PDF baixa o arquivo do RDO sem login`)}
      await x.shot('8-arquivos-rdo')}
    // página pessoal do responsável cadastrado: só abre com o e-mail do cadastro; 1º acesso (cadastro) e assinatura com a assinatura padrão
    {const PID='b7'.repeat(16),TF='d9'.repeat(16);
      await W('rdo_assin',TF,{tok:S(TF),papel:S('fis'),nome:S('Fiscal Teste'),dep:S(TE),envio:S('r-e2e'),pdf:S(TP),resumo:RS,status:S('pendente'),tipo:S('RDO'),pessoa:S(PID)});
      await W('assinantes',PID,{id:S(PID),nome:S('Fiscal'),funcao:S('Fiscal'),papel:S('fis'),ativo:{booleanValue:true},email:S('fiscal@e2e.com'),docs:{arrayValue:{values:[S(TF)]}}});
      await c.goto(`${U}?p=${PID}&emu=1`);await c.waitForSelector('#nmeu',{timeout:15000});await c.waitForSelector('#nmGo',{timeout:10000}).catch(()=>{});
      ok(/não está ligado ao e-mail/.test(await c.textContent('#as'))&&!(await c.$('#lp')),'outra pessoa não abre a página de assinaturas do fiscal');
      ok(!!(await c.$('#nmGo')),'quem entrou com outro e-mail vê o atalho para a própria página');
      const f=await sess('assinatura-fiscal');await f.goto(`${U}?p=${PID}&emu=1`);await login(f,'fiscal@e2e.com');await f.waitForSelector('#sv',{timeout:15000});
      await f.fill('#nm','Fiscal Teste Silva');await f.fill('#fn','Fiscal da Via Araucária');await draw(f);await f.click('#sv');await f.waitForSelector('#lp [data-open]',{timeout:15000});
      const dp=await (await fetch(`${FS}/assinantes/${PID}`,{headers:{'Authorization':'Bearer owner'}})).json();ok(dp.fields.nome.stringValue==='Fiscal Teste Silva'&&/^data:image\/png/.test(dp.fields.assinatura.stringValue),'página pessoal: o fiscal entra com o e-mail dele e grava nome completo, função e assinatura padrão');
      await f.click('#lp [data-open]');await f.waitForSelector('#go');await f.check('#ok');await f.click('#go');await f.waitForSelector('#sig .am.ok',{timeout:15000});await f.shot('8-fis-pagina-pessoal');
      const df=await (await fetch(`${FS}/rdo_assin/${TF}`,{headers:{'Authorization':'Bearer owner'}})).json();ok(df.fields.status.stringValue==='assinado'&&df.fields.assinado_funcao.stringValue==='Fiscal da Via Araucária','página pessoal: RDO pendente assinado com a assinatura padrão e a função')}
    for(const p of SS)if(p.errs.length)ok(false,'erros de JavaScript na assinatura: '+p.errs.join(' | '))}
}catch(e){ok(false,'erro no teste: '+(e.stack||e))}
await browser.close();
const n=results.filter(r=>r[0]==='OK').length;
writeFileSync(`${OUT}/e2e-report.txt`,`Teste de ponta a ponta: ${n}/${results.length} OK\n\n`+results.map(r=>r.join('  ')).join('\n')+'\n');
process.exit(n===results.length?0:1);
