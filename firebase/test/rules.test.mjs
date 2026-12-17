// Testes das regras do Firestore (rodam no emulador, no GitHub Actions)
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {writeBatch,doc,getDoc,setDoc,updateDoc,getDocs,collection,deleteDoc,query,where,deleteField,serverTimestamp} from 'firebase/firestore';
import {readFileSync,writeFileSync} from 'node:fs';

const ADMIN='igordalmolin.eng@gmail.com';
const env=await initializeTestEnvironment({projectId:'demo-estacas',firestore:{rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8'),host:'127.0.0.1',port:8080}});
const results=[];
async function t(name,fn){try{await fn();results.push(['OK',name])}catch(e){results.push(['FALHOU',name+' — '+(e.message||e)])}}
const ctx=(uid,email,verified=true)=>env.authenticatedContext(uid,{email,email_verified:verified}).firestore();
const admin=ctx('admin',ADMIN,true),fakeAdmin=ctx('fake',ADMIN,false),anon=env.unauthenticatedContext().firestore();
const P_MAPA={mapa:{view:true}};

await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  await setDoc(doc(d,'profiles','campo'),{name:'Campo',perms:{localizacao:{view:true},foto:{view:true,create:true}}});
  await setDoc(doc(d,'profiles','vazio'),{name:'Vazio',perms:{}});
  await setDoc(doc(d,'users','ativo'),{email:'ativo@x.com',name:'Ativo',profile:null,custom:true,perms:P_MAPA,active:true,invited:true});
  await setDoc(doc(d,'users','perfil'),{email:'perfil@x.com',name:'Perfil',profile:'campo',custom:false,perms:{},active:true,invited:true});
  await setDoc(doc(d,'users','perfilvazio'),{email:'pv@x.com',name:'PV',profile:'vazio',custom:false,perms:{},active:true,invited:true});
  await setDoc(doc(d,'users','inativo'),{email:'inativo@x.com',name:'Inativo',profile:null,custom:true,perms:P_MAPA,active:false,invited:true});
  await setDoc(doc(d,'users','semperm'),{email:'semperm@x.com',name:'Sem',profile:null,custom:true,perms:{},active:true,invited:false});
  await setDoc(doc(d,'invites','convidado@x.com'),{email:'convidado@x.com',name:'Conv',profile:'campo',custom:false,perms:{},active:true});
  await setDoc(doc(d,'invites','apont@x.com'),{email:'apont@x.com',name:'Ap',profile:'campo',custom:false,perms:{},active:true,equipe:'Equipe de Dreno Sandro'});
  await setDoc(doc(d,'base','r08'),{json:'{"codes":[],"rows":[]}',version:'t'});
});

// base do projeto
await t('sem login não lê a base',()=>assertFails(getDoc(doc(anon,'base','r08'))));
await t('administrador lê e grava a base',async()=>{await assertSucceeds(getDoc(doc(admin,'base','r08')));await assertSucceeds(setDoc(doc(admin,'base','r08'),{json:'{}',version:'2'}))});
await t('e-mail do admin sem verificação não grava a base',()=>assertFails(setDoc(doc(fakeAdmin,'base','r08'),{json:'x'})));
await t('usuário ativo com página liberada lê a base',()=>assertSucceeds(getDoc(doc(ctx('ativo','ativo@x.com'),'base','r08'))));
await t('usuário com perfil liberado lê a base',()=>assertSucceeds(getDoc(doc(ctx('perfil','perfil@x.com'),'base','r08'))));
await t('usuário com perfil sem páginas não lê a base',()=>assertFails(getDoc(doc(ctx('perfilvazio','pv@x.com'),'base','r08'))));
await t('usuário inativo não lê a base',()=>assertFails(getDoc(doc(ctx('inativo','inativo@x.com'),'base','r08'))));
await t('usuário sem permissões não lê a base',()=>assertFails(getDoc(doc(ctx('semperm','semperm@x.com'),'base','r08'))));
await t('usuário sem cadastro não lê a base',()=>assertFails(getDoc(doc(ctx('novo','novo@x.com'),'base','r08'))));
await t('usuário comum não grava a base',()=>assertFails(setDoc(doc(ctx('ativo','ativo@x.com'),'base','r08'),{json:'x'})));

// base da BR-373 B4
await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  await setDoc(doc(d,'base','b4'),{json:'{"codes":[],"rows":[]}',version:'t'});
  await setDoc(doc(d,'users','b4user'),{email:'b4@x.com',name:'B4',profile:null,custom:true,perms:{mapab4:{view:true}},active:true,invited:true});
  await setDoc(doc(d,'users','b4inativo'),{email:'b4i@x.com',name:'B4i',profile:null,custom:true,perms:{mapab4:{view:true}},active:false,invited:true});
  await setDoc(doc(d,'users','anauser'),{email:'ana@x.com',name:'Ana',profile:null,custom:true,perms:{analise:{view:true}},active:true,invited:true});
  await setDoc(doc(d,'users','mkver'),{email:'mkv@x.com',name:'MV',profile:null,custom:true,perms:{marcos:{view:true}},active:true,invited:true});
  await setDoc(doc(d,'users','mkedit'),{email:'mke@x.com',name:'ME',profile:null,custom:true,perms:{marcos:{view:true,create:true,edit:true}},active:true,invited:true});
  await setDoc(doc(d,'marcos','m1'),{id:'m1',cat:'bota',rod:'BR-277',km:'233+700'});
  await setDoc(doc(d,'users','admcalc'),{email:'ac@x.com',name:'AC',profile:null,custom:true,perms:{calculadora:{view:true,create:true}},active:true,invited:true});
  await setDoc(doc(d,'users','calcver'),{email:'cv@x.com',name:'CV',profile:null,custom:true,perms:{calculadora:{view:true}},active:true,invited:true});
  await setDoc(doc(d,'users','locuser'),{email:'loc@x.com',name:'Loc',profile:null,custom:true,perms:{localizacao:{view:true}},active:true,invited:true});
  await setDoc(doc(d,'users','fotouser'),{email:'foto@x.com',name:'Foto',profile:null,custom:true,perms:{foto:{view:true,create:true}},active:true,invited:true});
  await setDoc(doc(d,'users','outracoisa'),{email:'oc@x.com',name:'OC',profile:null,custom:true,perms:{mapa:{view:true}},active:true,invited:true});
  await setDoc(doc(d,'base','zz'),{json:'x'})});
await t('B4: usuário com a aba BR-373 B4 lê a base B4',()=>assertSucceeds(getDoc(doc(ctx('b4user','b4@x.com'),'base','b4'))));
await t('B4: usuário com a aba B4 lê a base BR-277 (o app precisa dela para abrir)',()=>assertSucceeds(getDoc(doc(ctx('b4user','b4@x.com'),'base','r08'))));
await t('B4: usuário só com a aba BR-277 não lê a base B4',()=>assertFails(getDoc(doc(ctx('outracoisa','oc@x.com'),'base','b4'))));
await t('Análise por km: usuário só com o painel lê a base B4',()=>assertSucceeds(getDoc(doc(ctx('anauser','ana@x.com'),'base','b4'))));
await t('Análise por km: usuário só com o painel lê a base BR-277',()=>assertSucceeds(getDoc(doc(ctx('anauser','ana@x.com'),'base','r08'))));
await t('Marcos: quem tem a página lê os marcos',()=>assertSucceeds(getDoc(doc(ctx('mkver','mkv@x.com'),'marcos','m1'))));
await t('Marcos: quem não tem a página não lê',()=>assertFails(getDoc(doc(ctx('outracoisa','oc@x.com'),'marcos','m1'))));
await t('Marcos: só visualizar não grava',()=>assertFails(setDoc(doc(ctx('mkver','mkv@x.com'),'marcos','m2'),{id:'m2',cat:'rot',rod:'BR-373',km:'200+000'})));
await t('Marcos: com permissão de criar, grava',()=>assertSucceeds(setDoc(doc(ctx('mkedit','mke@x.com'),'marcos','m3'),{id:'m3',cat:'ent',rod:'BR-373',km:'200+000'})));
await t('Marcos: tipo desconhecido é recusado',()=>assertFails(setDoc(doc(ctx('mkedit','mke@x.com'),'marcos','m4'),{id:'m4',cat:'xyz',rod:'BR-373',km:'200+000'})));
await t('Marcos: sem permissão de excluir não exclui',()=>assertFails(deleteDoc(doc(ctx('mkedit','mke@x.com'),'marcos','m1'))));
await t('Marcos: quem tem a página lê a base B4',()=>assertSucceeds(getDoc(doc(ctx('mkver','mkv@x.com'),'base','b4'))));
await t('Horário da equipe: quem emite programação grava',()=>assertSucceeds(setDoc(doc(ctx('admcalc','ac@x.com'),'equipeHoras','Equipe_A'),{equipe:'Equipe A',h:{eCafe:'07:00'},at:1760000000000,by:'ac@x.com'})));
await t('Horário da equipe: sem a Calculadora não lê',()=>assertFails(getDoc(doc(ctx('outracoisa','oc@x.com'),'equipeHoras','Equipe_A'))));
await t('Horário da equipe: só visualizar a Calculadora não grava',()=>assertFails(setDoc(doc(ctx('calcver','cv@x.com'),'equipeHoras','Equipe_A'),{equipe:'Equipe A',h:{},at:1,by:'cv@x.com'})));
await t('Lote 04: quem tem Localização estaca lê a base B4',()=>assertSucceeds(getDoc(doc(ctx('locuser','loc@x.com'),'base','b4'))));
await t('Lote 04: quem tem Foto georreferenciada lê a base B4',()=>assertSucceeds(getDoc(doc(ctx('fotouser','foto@x.com'),'base','b4'))));
await t('B4: usuário inativo não lê a base B4',()=>assertFails(getDoc(doc(ctx('b4inativo','b4i@x.com'),'base','b4'))));
await t('B4: sem login não lê a base B4',()=>assertFails(getDoc(doc(anon,'base','b4'))));
await t('B4: usuário comum não grava a base B4',()=>assertFails(setDoc(doc(ctx('b4user','b4@x.com'),'base','b4'),{json:'x'})));
await t('B4: administrador grava a base B4',()=>assertSucceeds(setDoc(doc(admin,'base','b4'),{json:'{}',version:'2'})));
await t('outros documentos da coleção base ficam bloqueados',()=>assertFails(getDoc(doc(ctx('ativo','ativo@x.com'),'base','zz'))));

await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'base','seriais'),{json:'{}'})});
await t('seriais: usuário ativo lê',()=>assertSucceeds(getDoc(doc(ctx('ativo','ativo@x.com'),'base','seriais'))));
await t('seriais: sem login não lê',()=>assertFails(getDoc(doc(anon,'base','seriais'))));
await t('seriais: usuário comum não grava',()=>assertFails(setDoc(doc(ctx('ativo','ativo@x.com'),'base','seriais'),{json:'x'})));
await t('seriais: administrador grava',()=>assertSucceeds(setDoc(doc(admin,'base','seriais'),{json:'{}'})));

// cadastro e autoatribuição
const nu=ctx('novo','novo@x.com');
await t('novo usuário cria o próprio cadastro sem acesso',()=>assertSucceeds(setDoc(doc(nu,'users','novo'),{email:'novo@x.com',name:'Novo',profile:null,custom:true,perms:{},active:false,invited:false})));
const nu2=ctx('novo2','novo2@x.com');
await t('novo usuário não se cria ativo',()=>assertFails(setDoc(doc(nu2,'users','novo2'),{email:'novo2@x.com',name:'N',profile:null,custom:true,perms:{},active:true,invited:false})));
await t('novo usuário não se dá permissões',()=>assertFails(setDoc(doc(nu2,'users','novo2'),{email:'novo2@x.com',name:'N',profile:null,custom:true,perms:P_MAPA,active:false,invited:false})));
await t('novo usuário não escolhe perfil',()=>assertFails(setDoc(doc(nu2,'users','novo2'),{email:'novo2@x.com',name:'N',profile:'campo',custom:false,perms:{},active:false,invited:false})));
await t('não cria cadastro de outra pessoa',()=>assertFails(setDoc(doc(nu2,'users','outro'),{email:'novo2@x.com',name:'N',profile:null,custom:true,perms:{},active:false,invited:false})));
const cv=ctx('conv','convidado@x.com');
await t('convidado cria cadastro com o perfil do convite',()=>assertSucceeds(setDoc(doc(cv,'users','conv'),{email:'convidado@x.com',name:'Conv',profile:'campo',custom:false,perms:{},active:true,invited:true})));
const cv2=ctx('conv2','convidado@x.com');
await t('convidado não altera o perfil do convite',()=>assertFails(setDoc(doc(cv2,'users','conv2'),{email:'convidado@x.com',name:'Conv',profile:'vazio',custom:true,perms:{relatorios:{view:true}},active:true,invited:true})));
const ap=ctx('apont','apont@x.com');
await t('apontador convidado recebe a equipe marcada no convite',()=>assertSucceeds(setDoc(doc(ap,'users','apont'),{email:'apont@x.com',name:'Ap',profile:'campo',custom:false,perms:{},active:true,invited:true,equipe:'Equipe de Dreno Sandro'})));
await t('convidado não escolhe outra equipe',()=>assertFails(setDoc(doc(ctx('apont2','apont@x.com'),'users','apont2'),{email:'apont@x.com',name:'Ap',profile:'campo',custom:false,perms:{},active:true,invited:true,equipe:'Equipe Pavimentação Raimundo'})));
await t('novo usuário sem convite não se põe numa equipe',()=>assertFails(setDoc(doc(nu2,'users','novo2'),{email:'novo2@x.com',name:'N',profile:null,custom:true,perms:{},active:false,invited:false,equipe:'Equipe de Dreno Sandro'})));
await t('usuário não troca a própria equipe',()=>assertFails(updateDoc(doc(ctx('ativo','ativo@x.com'),'users','ativo'),{equipe:'Equipe de Dreno Sandro'})));
await t('administrador marca a equipe do apontador',()=>assertSucceeds(updateDoc(doc(admin,'users','ativo'),{equipe:'Equipe de Dreno Sandro'})));
await t('usuário não altera o próprio cadastro',()=>assertFails(updateDoc(doc(ctx('ativo','ativo@x.com'),'users','ativo'),{perms:{relatorios:{view:true}}})));
await t('usuário não se reativa',()=>assertFails(updateDoc(doc(ctx('inativo','inativo@x.com'),'users','inativo'),{active:true})));

// leitura e gerenciamento
await t('usuário lê o próprio cadastro',()=>assertSucceeds(getDoc(doc(ctx('ativo','ativo@x.com'),'users','ativo'))));
await t('usuário não lê cadastro de outro',()=>assertFails(getDoc(doc(ctx('ativo','ativo@x.com'),'users','perfil'))));
await t('usuário não lista usuários',()=>assertFails(getDocs(collection(ctx('ativo','ativo@x.com'),'users'))));
await t('usuário não cria perfis',()=>assertFails(setDoc(doc(ctx('ativo','ativo@x.com'),'profiles','x'),{name:'x',perms:{}})));
await t('usuário não cria convites',()=>assertFails(setDoc(doc(ctx('ativo','ativo@x.com'),'invites','a@b.com'),{active:true})));
await t('administrador lista e altera usuários',async()=>{await assertSucceeds(getDocs(collection(admin,'users')));await assertSucceeds(updateDoc(doc(admin,'users','semperm'),{active:false}))});
await t('administrador cria perfis e convites',async()=>{await assertSucceeds(setDoc(doc(admin,'profiles','p2'),{name:'P2',perms:P_MAPA}));await assertSucceeds(setDoc(doc(admin,'invites','z@z.com'),{email:'z@z.com',profile:null,custom:true,perms:P_MAPA,active:true}))});
await t('e-mail do admin sem verificação não gerencia',()=>assertFails(getDocs(collection(fakeAdmin,'users'))));
await t('coleções desconhecidas bloqueadas',()=>assertFails(setDoc(doc(admin,'outra','x'),{a:1})));


// Levantamento de Bota-Espera (coleção nova)
await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  const U=(id,email,perms)=>setDoc(doc(d,'users',id),{email,name:id,profile:null,custom:true,perms,active:true,invited:true});
  await U('lvreg','lvreg@x.com',{levbe:{view:true,create:true}});await U('lvreg2','lvreg2@x.com',{levbe:{view:true,create:true}});
  await U('lved','lved@x.com',{levbe:{view:true,edit:true}});await U('lvdel','lvdel@x.com',{levbe:{view:true,delete:true}});await U('lvver','lvver@x.com',{levbe:{view:true}});
});
const LREC=(id,by,o={})=>({id,v:1,criado_em:1760000000000,criado_por:by,usuario:'U',lat:-25.1,lon:-50.1,precisao_m:4,rodovia:'BR-373/PR',contrato:'VIAR-GDA-470/2026',lote:4,
  estaca:'225+080',offset_m:3,estaca_txt:'225+083',odometro_m:225243,dist_eixo_m:1.2,fora_trecho:false,sentido_desloc:'CRESCENTE',sentido_modo:'AUTO',pista:'CRESCENTE',tipo:'EXISTENTE',ocupacao:'LOTADO',
  obs:'',fotos:[],audios:[],complemento_ok:false,excluido:false,excluido_em:null,excluido_por:null,excluido_motivo:null,atualizado_em:1760000000000,atualizado_por:by,area_m2:null,dmt_fresado_km:null,...o});
const lv=(u)=>ctx(u,u+'@x.com');
await t('Levantamento: quem registra cria o próprio registro',()=>assertSucceeds(setDoc(doc(lv('lvreg'),'levantamento_bota_espera','r1'),LREC('r1','lvreg@x.com'))));
await t('Levantamento: não cria em nome de outro usuário',()=>assertFails(setDoc(doc(lv('lvreg'),'levantamento_bota_espera','r2'),LREC('r2','lvreg2@x.com'))));
await t('Levantamento: só visualizar não cria',()=>assertFails(setDoc(doc(lv('lvver'),'levantamento_bota_espera','r3'),LREC('r3','lvver@x.com'))));
await t('Levantamento: local possível não aceita ocupação',()=>assertFails(setDoc(doc(lv('lvreg'),'levantamento_bota_espera','r4'),LREC('r4','lvreg@x.com',{tipo:'LOCAL_POSSIVEL',ocupacao:'LOTADO'}))));
await t('Levantamento: existente exige ocupação válida',()=>assertFails(setDoc(doc(lv('lvreg'),'levantamento_bota_espera','r5'),LREC('r5','lvreg@x.com',{ocupacao:'CHEIO'}))));
await t('Levantamento: quem tem a página lê',()=>assertSucceeds(getDoc(doc(lv('lvver'),'levantamento_bota_espera','r1'))));
await t('Levantamento: sem a página não lê',()=>assertFails(getDoc(doc(ctx('outracoisa','oc@x.com'),'levantamento_bota_espera','r1'))));
await t('Levantamento: o autor complementa e desfaz o próprio registro',async()=>{await assertSucceeds(setDoc(doc(lv('lvreg'),'levantamento_bota_espera','r1'),LREC('r1','lvreg@x.com',{obs:'portão fechado'})));
  await assertSucceeds(setDoc(doc(lv('lvreg'),'levantamento_bota_espera','r1'),LREC('r1','lvreg@x.com',{obs:'portão fechado',excluido:true,excluido_motivo:'DESFEITO'})));
  await assertSucceeds(setDoc(doc(lv('lvreg'),'levantamento_bota_espera','r1'),LREC('r1','lvreg@x.com',{obs:'portão fechado'})))});
await t('Levantamento: outro usuário só com "registrar" não altera o registro alheio',()=>assertFails(setDoc(doc(lv('lvreg2'),'levantamento_bota_espera','r1'),LREC('r1','lvreg@x.com',{obs:'x'}))));
await t('Levantamento: "editar" corrige registro alheio',()=>assertSucceeds(setDoc(doc(lv('lved'),'levantamento_bota_espera','r1'),LREC('r1','lvreg@x.com',{ocupacao:'PELA_METADE'}))));
await t('Levantamento: "editar" não exclui',()=>assertFails(setDoc(doc(lv('lved'),'levantamento_bota_espera','r1'),LREC('r1','lvreg@x.com',{ocupacao:'PELA_METADE',excluido:true}))));
await t('Levantamento: ninguém troca o autor do registro',()=>assertFails(setDoc(doc(lv('lved'),'levantamento_bota_espera','r1'),LREC('r1','lved@x.com',{ocupacao:'PELA_METADE'}))));
await t('Levantamento: "excluir" só marca a exclusão',async()=>{await assertFails(setDoc(doc(lv('lvdel'),'levantamento_bota_espera','r1'),LREC('r1','lvreg@x.com',{ocupacao:'VAZIO',excluido:true})));
  await assertSucceeds(updateDoc(doc(lv('lvdel'),'levantamento_bota_espera','r1'),{excluido:true,excluido_em:1760000001000,excluido_por:'lvdel@x.com',excluido_motivo:'EXCLUIDO',atualizado_em:1760000001000,atualizado_por:'lvdel@x.com'}))});
await t('Levantamento: o documento nunca é apagado',()=>assertFails(deleteDoc(doc(admin,'levantamento_bota_espera','r1'))));
await t('Levantamento: foto comprimida do registro é gravada e lida',async()=>{await assertSucceeds(setDoc(doc(lv('lvreg'),'levantamento_bota_espera_midia','m1'),{id:'m1',reg:'r1',tipo:'foto',mime:'image/jpeg',data:'data:image/jpeg;base64,AAAA',bytes:3,criado_em:1,criado_por:'lvreg@x.com'}));
  await assertSucceeds(getDoc(doc(lv('lvver'),'levantamento_bota_espera_midia','m1')))});
await t('Levantamento: só visualizar não grava foto',()=>assertFails(setDoc(doc(lv('lvver'),'levantamento_bota_espera_midia','m2'),{id:'m2',reg:'r1',tipo:'foto',mime:'image/jpeg',data:'x',bytes:1,criado_em:1,criado_por:'lvver@x.com'})));

// Levantamento de Patologias (coleção nova)
await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  const U=(id,email,perms)=>setDoc(doc(d,'users',id),{email,name:id,profile:null,custom:true,perms,active:true,invited:true});
  await U('lpreg','lpreg@x.com',{levpat:{view:true,create:true}});await U('lpreg2','lpreg2@x.com',{levpat:{view:true,create:true}});
  await U('lped','lped@x.com',{levpat:{view:true,edit:true}});await U('lpdel','lpdel@x.com',{levpat:{view:true,delete:true}});await U('lpver','lpver@x.com',{levpat:{view:true}});
});
const PREC=(id,by,o={})=>({id,v:1,criado_em:1760000000000,criado_por:by,usuario:'U',lat:-25.1,lon:-50.1,precisao_m:4,rodovia:'BR-277/PR',contrato:'VIAR-GDA-430/2026',lote:2,
  estaca:'200+000',offset_m:3,estaca_txt:'200+003',odometro_m:35303,dist_eixo_m:1.2,fora_trecho:false,sentido_desloc:'CRESCENTE',sentido_modo:'AUTO',pista:'CRESCENTE',faixa:'F1',patologia:'PANELA',
  obs:'',fotos:[],audios:[],complemento_ok:false,excluido:false,excluido_em:null,excluido_por:null,excluido_motivo:null,atualizado_em:1760000000000,atualizado_por:by,...o});
const lp=(u)=>ctx(u,u+'@x.com');
await t('Patologias: quem registra cria a própria ocorrência',()=>assertSucceeds(setDoc(doc(lp('lpreg'),'levantamento_patologias','p1'),PREC('p1','lpreg@x.com'))));
await t('Patologias: não cria em nome de outro usuário',()=>assertFails(setDoc(doc(lp('lpreg'),'levantamento_patologias','p2'),PREC('p2','lpreg2@x.com'))));
await t('Patologias: só visualizar não cria',()=>assertFails(setDoc(doc(lp('lpver'),'levantamento_patologias','p3'),PREC('p3','lpver@x.com'))));
await t('Patologias: faixa inválida não grava',()=>assertFails(setDoc(doc(lp('lpreg'),'levantamento_patologias','p4'),PREC('p4','lpreg@x.com',{faixa:'F3'}))));
await t('Patologias: patologia desconhecida não grava',()=>assertFails(setDoc(doc(lp('lpreg'),'levantamento_patologias','p5'),PREC('p5','lpreg@x.com',{patologia:'TRINCA'}))));
await t('Patologias: quem tem a página lê',()=>assertSucceeds(getDoc(doc(lp('lpver'),'levantamento_patologias','p1'))));
await t('Patologias: só com a bota-espera não lê',()=>assertFails(getDoc(doc(lv('lvver'),'levantamento_patologias','p1'))));
await t('Patologias: o autor complementa e desfaz',async()=>{await assertSucceeds(setDoc(doc(lp('lpreg'),'levantamento_patologias','p1'),PREC('p1','lpreg@x.com',{obs:'panela grande'})));
  await assertSucceeds(setDoc(doc(lp('lpreg'),'levantamento_patologias','p1'),PREC('p1','lpreg@x.com',{obs:'panela grande',excluido:true,excluido_motivo:'DESFEITO'})));
  await assertSucceeds(setDoc(doc(lp('lpreg'),'levantamento_patologias','p1'),PREC('p1','lpreg@x.com',{obs:'panela grande'})))});
await t('Patologias: outro usuário só com "registrar" não altera a alheia',()=>assertFails(setDoc(doc(lp('lpreg2'),'levantamento_patologias','p1'),PREC('p1','lpreg@x.com',{faixa:'F2'}))));
await t('Patologias: "editar" corrige a faixa de ocorrência alheia',()=>assertSucceeds(setDoc(doc(lp('lped'),'levantamento_patologias','p1'),PREC('p1','lpreg@x.com',{faixa:'F2'}))));
await t('Patologias: "excluir" só marca a exclusão',async()=>{await assertFails(setDoc(doc(lp('lpdel'),'levantamento_patologias','p1'),PREC('p1','lpreg@x.com',{faixa:'F1',excluido:true})));
  await assertSucceeds(updateDoc(doc(lp('lpdel'),'levantamento_patologias','p1'),{excluido:true,excluido_em:1760000001000,excluido_por:'lpdel@x.com',excluido_motivo:'EXCLUIDO',atualizado_em:1760000001000,atualizado_por:'lpdel@x.com'}))});
await t('Patologias: o documento nunca é apagado',()=>assertFails(deleteDoc(doc(admin,'levantamento_patologias','p1'))));
await t('Patologias: foto da ocorrência é gravada e lida',async()=>{await assertSucceeds(setDoc(doc(lp('lpreg'),'levantamento_patologias_midia','pm1'),{id:'pm1',reg:'p1',tipo:'foto',mime:'image/jpeg',data:'data:image/jpeg;base64,AAAA',bytes:3,criado_em:1,criado_por:'lpreg@x.com'}));
  await assertSucceeds(getDoc(doc(lp('lpver'),'levantamento_patologias_midia','pm1')))});
await t('Patologias: só com a página lê as estacas do Lote 04',()=>assertSucceeds(getDoc(doc(lp('lpver'),'base','b4'))));


// Registros por pano (coleção nova)
await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  const U=(id,email,perms)=>setDoc(doc(d,'users',id),{email,name:id,profile:null,custom:true,perms,active:true,invited:true});
  await U('prreg','prreg@x.com',{panoreg:{view:true,create:true}});await U('prreg2','prreg2@x.com',{panoreg:{view:true,create:true}});
  await U('pred','pred@x.com',{panoreg:{view:true,edit:true}});await U('prdel','prdel@x.com',{panoreg:{view:true,delete:true}});await U('prver','prver@x.com',{panoreg:{view:true}});
});
const PNR=(id,by,o={})=>({id,v:1,k:'277',obra:'BR-277',pano:'200-F1-C-3',sol:'FR5',sentido:'C',faixa:'F1',est_ini:'200+000',est_fim:'200+100',tipo:'INSPECAO',texto:'',data:'2026-12-12',
  estaca:'200+040',lat:-25.1,lon:-50.1,acc:4,fotos:[],criado_em:1760000000000,criado_por:by,criado_por_nome:'U',excluido:false,excluido_em:null,excluido_por:null,excluido_motivo:null,atualizado_em:1760000000000,atualizado_por:by,...o});
const pr=(u)=>ctx(u,u+'@x.com');
await t('Registros por pano: quem registra cria o próprio registro',()=>assertSucceeds(setDoc(doc(pr('prreg'),'pano_registros','r1'),PNR('r1','prreg@x.com'))));
await t('Registros por pano: não cria em nome de outro usuário',()=>assertFails(setDoc(doc(pr('prreg'),'pano_registros','r2'),PNR('r2','prreg2@x.com'))));
await t('Registros por pano: só visualizar não cria',()=>assertFails(setDoc(doc(pr('prver'),'pano_registros','r3'),PNR('r3','prver@x.com'))));
await t('Registros por pano: tipo desconhecido não grava',()=>assertFails(setDoc(doc(pr('prreg'),'pano_registros','r4'),PNR('r4','prreg@x.com',{tipo:'QUALQUER'}))));
await t('Registros por pano: quem tem a página lê',()=>assertSucceeds(getDoc(doc(pr('prver'),'pano_registros','r1'))));
await t('Registros por pano: só com Patologias não lê',()=>assertFails(getDoc(doc(lp('lpver'),'pano_registros','r1'))));
await t('Registros por pano: o autor corrige',()=>assertSucceeds(setDoc(doc(pr('prreg'),'pano_registros','r1'),PNR('r1','prreg@x.com',{texto:'trinca na borda'}))));
await t('Registros por pano: outro usuário só com "registrar" não altera',()=>assertFails(setDoc(doc(pr('prreg2'),'pano_registros','r1'),PNR('r1','prreg@x.com',{texto:'x'}))));
await t('Registros por pano: "editar" corrige registro alheio',()=>assertSucceeds(setDoc(doc(pr('pred'),'pano_registros','r1'),PNR('r1','prreg@x.com',{texto:'corrigido'}))));
await t('Registros por pano: "excluir" só marca a exclusão',async()=>{await assertFails(setDoc(doc(pr('prdel'),'pano_registros','r1'),PNR('r1','prreg@x.com',{texto:'y',excluido:true})));
  await assertSucceeds(updateDoc(doc(pr('prdel'),'pano_registros','r1'),{excluido:true,excluido_em:1760000001000,excluido_por:'prdel@x.com',excluido_motivo:'EXCLUIDO',atualizado_em:1760000001000,atualizado_por:'prdel@x.com'}))});
await t('Registros por pano: o documento nunca é apagado',()=>assertFails(deleteDoc(doc(admin,'pano_registros','r1'))));
await t('Registros por pano: foto é gravada e lida',async()=>{await assertSucceeds(setDoc(doc(pr('prreg'),'pano_registros_midia','rm1'),{id:'rm1',reg:'r1',tipo:'foto',mime:'image/jpeg',data:'data:image/jpeg;base64,AAAA',bytes:3,criado_em:1,criado_por:'prreg@x.com'}));
  await assertSucceeds(getDoc(doc(pr('prver'),'pano_registros_midia','rm1')))});
await t('Registros por pano: foto não é apagada',()=>assertFails(deleteDoc(doc(pr('prreg'),'pano_registros_midia','rm1'))));
await t('Registros por pano: só com a página lê a base e as estacas do Lote 04',async()=>{await assertSucceeds(getDoc(doc(pr('prver'),'base','r08')));await assertSucceeds(getDoc(doc(pr('prver'),'base','b4')))});
await t('Registros por pano: correção guarda a versão anterior (revisão)',async()=>{await assertSucceeds(setDoc(doc(pr('prreg'),'pano_registros','r5'),PNR('r5','prreg@x.com')));
  await assertSucceeds(setDoc(doc(pr('pred'),'pano_registros','r5'),PNR('r5','prreg@x.com',{texto:'novo',revs:[{em:1,por:'pred@x.com',mot:'qualidade',antes:{tipo:'INSPECAO',data:'2026-12-12',texto:'',fotos:[]}}]})))});
await t('Registros por pano: o histórico de revisões não é apagado',async()=>{await assertFails(setDoc(doc(pr('pred'),'pano_registros','r5'),PNR('r5','prreg@x.com',{texto:'sem histórico'})));
  await assertFails(setDoc(doc(pr('pred'),'pano_registros','r5'),PNR('r5','prreg@x.com',{texto:'x',revs:[]})))});
// Histórico de programações
await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  const U=(id,email,perms)=>setDoc(doc(d,'users',id),{email,name:id,profile:null,custom:true,perms,active:true,invited:true});
  await U('hpreg','hpreg@x.com',{histprog:{view:true,create:true},calculadora:{view:true,create:true}});await U('hpreg2','hpreg2@x.com',{histprog:{view:true,create:true}});
  await U('hped','hped@x.com',{histprog:{view:true,edit:true}});await U('hpdel','hpdel@x.com',{histprog:{view:true,delete:true}});await U('hpver','hpver@x.com',{histprog:{view:true}});
});
const HS=(id,by,upd,o={})=>({id,v:1,obra:'Restauração BR-277 – Blocos 02 e 03',srck:'277',data:'2026-11-10',equipe:'Pavimentação Johonatan',encarregado:'Johonatan',kmA:'236+000',kmB:'237+000',pista:'ALL',sent:'ALL',
  nSeg:3,nDrn:0,servicos:[{code:'FF',desc:'Fresagem',tipo:'pav',n:3,len:120,area:432,t:65.5}],totais:{t:65.5,len:120,area:432,vol:25.9,perdaT:0,drnLen:0},busca:'x',status:'VALIDADA',revisao:1,
  criado_em:1760000000000,criado_por:by,criado_por_nome:by,atualizado_em:1760000000000,atualizado_por:upd||by,atualizado_por_nome:upd||by,excluido:false,excluido_em:null,excluido_por:null,excluido_por_nome:null,...o});
const HD=(id)=>({id,v:1,info:{data:'2026-11-10',equipe:'Pavimentação Johonatan'},repType:'full',calc:{params:{kmA:'236+000'},src:{rowW:{},manual:[]}},rows:[{k:'pav',tag:'236-F1-C-01',len:40}],atualizado_em:1760000000000});
const hp=u=>ctx(u,u+'@x.com');
await t('Histórico: quem tem "salvar" grava resumo e dados juntos',async()=>{const db=hp('hpreg');const b=writeBatch(db);b.set(doc(db,'programacoes','h1'),HS('h1','hpreg@x.com'));b.set(doc(db,'programacoes_dados','h1'),HD('h1'));await assertSucceeds(b.commit())});
await t('Histórico: não grava em nome de outro usuário',()=>assertFails(setDoc(doc(hp('hpreg'),'programacoes','h2'),HS('h2','hpreg2@x.com'))));
await t('Histórico: só visualizar não grava',()=>assertFails(setDoc(doc(hp('hpver'),'programacoes','h3'),HS('h3','hpver@x.com'))));
await t('Histórico: data em formato errado não grava',()=>assertFails(setDoc(doc(hp('hpreg'),'programacoes','h4'),HS('h4','hpreg@x.com',null,{data:'10/11/2026'}))));
await t('Histórico: quem tem a página lê a lista e os dados',async()=>{await assertSucceeds(getDoc(doc(hp('hpver'),'programacoes','h1')));await assertSucceeds(getDoc(doc(hp('hpver'),'programacoes_dados','h1')))});
await t('Histórico: sem a página não lê',()=>assertFails(getDoc(doc(lp('lpver'),'programacoes_dados','h1'))));
await t('Histórico: o autor atualiza a própria (mesmo registro)',async()=>{const db=hp('hpreg');const b=writeBatch(db);b.set(doc(db,'programacoes','h1'),HS('h1','hpreg@x.com',null,{revisao:2,status:'ATUALIZADA',atualizado_em:1760000100000}));b.set(doc(db,'programacoes_dados','h1'),HD('h1'));await assertSucceeds(b.commit())});
await t('Histórico: outro usuário só com "salvar" não altera a alheia',async()=>{await assertFails(setDoc(doc(hp('hpreg2'),'programacoes','h1'),HS('h1','hpreg@x.com','hpreg2@x.com',{revisao:3})));await assertFails(setDoc(doc(hp('hpreg2'),'programacoes_dados','h1'),HD('h1')))});
await t('Histórico: "editar" altera a de qualquer usuário, sem trocar o autor',async()=>{await assertSucceeds(setDoc(doc(hp('hped'),'programacoes','h1'),HS('h1','hpreg@x.com','hped@x.com',{revisao:3})));await assertSucceeds(setDoc(doc(hp('hped'),'programacoes_dados','h1'),HD('h1')));
  await assertFails(setDoc(doc(hp('hped'),'programacoes','h1'),HS('h1','hped@x.com','hped@x.com',{revisao:4})))});
await t('Histórico: "excluir" só marca a exclusão',async()=>{await assertFails(updateDoc(doc(hp('hpdel'),'programacoes','h1'),{excluido:true,equipe:'Outra'}));
  await assertSucceeds(updateDoc(doc(hp('hpdel'),'programacoes','h1'),{excluido:true,excluido_em:1760000200000,excluido_por:'hpdel@x.com',excluido_por_nome:'hpdel'}))});
await t('Histórico: sem a permissão de excluir não exclui',()=>assertFails(updateDoc(doc(hp('hped'),'programacoes','h1'),{excluido:true,excluido_em:1,excluido_por:'hped@x.com',excluido_por_nome:'x'})));
await t('Histórico: nada é apagado do servidor',async()=>{await assertFails(deleteDoc(doc(admin,'programacoes','h1')));await assertFails(deleteDoc(doc(admin,'programacoes_dados','h1')))});
await t('Levantamento: quem tem a página lê a base B4 (estacas do Lote 04)',()=>assertSucceeds(getDoc(doc(lv('lvver'),'base','b4'))));
// Controle de RMPs
await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  const U=(id,email,perms)=>setDoc(doc(d,'users',id),{email,name:id,profile:null,custom:true,perms,active:true,invited:true});
  await U('rmreg','rmreg@x.com',{rmp:{view:true,create:true}});await U('rmver','rmver@x.com',{rmp:{view:true}});await U('rmpv','rmpv@x.com',{producao:{view:true}});
});
const RM=(id,by)=>({id,seg:id,k:'B23',data:'2026-08-01',fotos:{assinado:['f1'],patologia:[],espessura:[]},patologias:['Sola'],completo:false,falta:['patologia','espessura'],atualizado_por:by,atualizado_em:1760000000000});
await t('RMP: quem tem "criar" registra o controle do segmento',()=>assertSucceeds(setDoc(doc(lp('rmreg'),'rmp_controle','B23-abc'),RM('B23-abc','rmreg@x.com'))));
await t('RMP: não grava em nome de outro usuário',()=>assertFails(setDoc(doc(lp('rmreg'),'rmp_controle','B23-abd'),RM('B23-abd','outro@x.com'))));
await t('RMP: só "ver" não grava',()=>assertFails(setDoc(doc(lp('rmver'),'rmp_controle','B23-abe'),RM('B23-abe','rmver@x.com'))));
await t('RMP: quem vê a Produção executada lê o controle',()=>assertSucceeds(getDoc(doc(lp('rmpv'),'rmp_controle','B23-abc'))));
await t('RMP: foto é gravada e não pode ser apagada',async()=>{await assertSucceeds(setDoc(doc(lp('rmreg'),'rmp_controle_midia','rf1'),{id:'rf1',reg:'B23-abc',cat:'assinado',tipo:'foto',mime:'image/jpeg',data:'data:image/jpeg;base64,AAAA',bytes:3,criado_em:1,criado_por:'rmreg@x.com'}));
  await assertFails(deleteDoc(doc(lp('rmreg'),'rmp_controle_midia','rf1')))});
await t('RMP: data de corte só o administrador grava',()=>assertFails(setDoc(doc(lp('rmreg'),'rmp_config','app'),{corte:'2026-10-01'})));
await t('RMP: quem vê o controle lê a data de corte',()=>assertSucceeds(getDoc(doc(lp('rmver'),'rmp_config','app'))));
await t('RMP: quem registra RMP grava o motivo (producao_notas), mas não os dados da planilha',async()=>{await assertSucceeds(setDoc(doc(lp('rmreg'),'base','producao_notas'),{json:'{}'}));await assertFails(setDoc(doc(lp('rmreg'),'base','producao_b23'),{json:'{}'}))});
// RDO de massa
await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  const U=(id,email,perms)=>setDoc(doc(d,'users',id),{email,name:id,profile:null,custom:true,perms,active:true,invited:true});
  await U('rdoc','rdoc@x.com',{rdo:{view:true,create:true}});await U('rdov','rdov@x.com',{rdo:{view:true}});
});
const RDO=(id,by)=>({id,data:'2026-11-22',obra:'BR-277',equipe:'Equipe Pavimentação Johonatan',resp:'A',segs:[{ini:'236+000',fim:'236+100',side:'C',lane:1,len:100,w:3.6,e:0.06,t:54.6}],t:54.6,arquivo:'a.json',enviado_por:by,enviado_em:1});
await t('RDO: quem tem "criar" envia o RDO do dia',()=>assertSucceeds(setDoc(doc(lp('rdoc'),'rdo_envios','r1'),RDO('r1','rdoc@x.com'))));
await t('RDO: envio não pode ser alterado depois',()=>assertFails(setDoc(doc(lp('rdoc'),'rdo_envios','r1'),RDO('r1','rdoc@x.com'))));
await t('RDO: só "ver" não envia, mas lê',async()=>{await assertFails(setDoc(doc(lp('rdov'),'rdo_envios','r2'),RDO('r2','rdov@x.com')));await assertSucceeds(getDoc(doc(lp('rdov'),'rdo_envios','r1')))});
await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'users','rdoval'),{email:'rdoval@x.com',name:'v',profile:null,custom:true,perms:{rdo:{view:true,edit:true}},active:true,invited:true})});
await t('RDO: quem valida muda só a situação',()=>assertSucceeds(updateDoc(doc(lp('rdoval'),'rdo_envios','r1'),{status:'validado',validado_por:'rdoval@x.com',validado_em:1,validacao_obs:''})));
await t('RDO: validação não altera os segmentos enviados',()=>assertFails(updateDoc(doc(lp('rdoval'),'rdo_envios','r1'),{status:'validado',validado_por:'rdoval@x.com',validado_em:2,t:1})));
await t('RDO: quem só envia não valida',()=>assertFails(updateDoc(doc(lp('rdoc'),'rdo_envios','r1'),{status:'validado',validado_por:'rdoc@x.com',validado_em:3,validacao_obs:''})));
await t('RDO: quem valida exclui segmento validado (só excl/histórico)',()=>assertSucceeds(updateDoc(doc(lp('rdoval'),'rdo_envios','r1'),{excl:[1],excl_hist:[{sid:1,acao:'excluir',em:1,por:'rdoval@x.com'}]})));
await t('RDO: exclusão não altera os dados enviados',()=>assertFails(updateDoc(doc(lp('rdoval'),'rdo_envios','r1'),{excl:[],excl_hist:[],t:0})));
await t('RDO: quem só envia não exclui segmento',()=>assertFails(updateDoc(doc(lp('rdoc'),'rdo_envios','r1'),{excl:[2],excl_hist:[]})));
await t('RDO: quem só envia não apaga segmento',()=>assertFails(updateDoc(doc(lp('rdoc'),'rdo_envios','r1'),{segs:[],t:0,excl:[],excl_hist:[]})));
await t('RDO: quem valida apaga segmento definitivamente (lista diminui)',()=>assertSucceeds(updateDoc(doc(lp('rdoval'),'rdo_envios','r1'),{segs:[],t:0,excl:[],excl_hist:[{sid:1,acao:'excluir_definitivo',em:1,por:'rdoval@x.com'}]})));
await t('RDO: apagar segmento não muda outros dados do envio',()=>assertFails(updateDoc(doc(lp('rdoval'),'rdo_envios','r1'),{segs:[],data:'2000-01-01'})));
await t('RDO: quem só envia não exclui o RDO inteiro',()=>assertFails(deleteDoc(doc(lp('rdoc'),'rdo_envios','r1'))));
await t('RDO: quem valida exclui o RDO inteiro (envio e arquivo)',async()=>{await assertSucceeds(deleteDoc(doc(lp('rdoval'),'rdo_envios','r1')));await assertSucceeds(deleteDoc(doc(lp('rdoval'),'rdo_envios_arq','r1')))});
await t('RMP: quem valida RDO só apaga registro de segmento do RDO',()=>assertFails(deleteDoc(doc(lp('rdoval'),'rmp_controle','B23-123'))));
await t('RDO: configuração só o administrador grava',()=>assertFails(setDoc(doc(lp('rdoc'),'rdo_config','app'),{url:'https://x'})));
// assinatura do RDO por link: abrir exige login com e-mail confirmado; só a pessoa cadastrada no documento (e-mail do cadastro) assina
{const TE='e'.repeat(32),TC='c'.repeat(32),TP='p'.repeat(32),PNG='data:image/png;base64,iVBORw0KGgo=';
  const PE='q'.repeat(32),PC='r'.repeat(32),PID='a'.repeat(32),TF='f'.repeat(32);
  const A=(tok,papel,dep,pessoa)=>({tok,papel,dep,envio:'r9',nome:'N',pdf:TP,resumo:{numero:'1'},status:'pendente',criado_por:'rdoc@x.com',criado_em:1,...(pessoa?{pessoa}:{})});
  const QID={eng:['s-eng','eng@obra.com'],enc:['s-enc','enc@obra.com'],bruno:['s-bruno','bruno@obra.com']};
  const SIG=(n,w='eng')=>({status:'assinado',assinado_nome:n,assinado_em:2,assinatura:PNG,ua:'t',assinado_email:QID[w][1],assinado_uid:QID[w][0],assinado_srv:serverTimestamp()});
  const PS=(id,nome,papel,email)=>({id,nome,funcao:'F',papel,ativo:true,docs:[],criado_por:'rdoval@x.com',criado_em:1,...(email?{email}:{})});
  // contas de quem assina (no emulador): e-mail confirmado; o encarregado com maiúsculas no login
  const eng=ctx('s-eng','eng@obra.com'),enc=ctx('s-enc','Enc@Obra.com'),outro=ctx('s-outro','outro@obra.com'),engNv=ctx('s-engnv','eng@obra.com',false),bruno=ctx('s-bruno','bruno@obra.com');
  await t('Responsáveis: quem valida cadastra com o e-mail da pessoa',async()=>{await assertSucceeds(setDoc(doc(lp('rdoval'),'assinantes',PE),PS(PE,'Eng','eng','eng@obra.com')));await assertSucceeds(setDoc(doc(lp('rdoval'),'assinantes',PC),PS(PC,'Enc','enc','enc@obra.com')))});
  await t('Responsáveis: e-mail inválido no cadastro é recusado',()=>assertFails(setDoc(doc(lp('rdoval'),'assinantes','s'.repeat(32)),PS('s'.repeat(32),'Xis','fis','sem-arroba'))));
  await t('Responsáveis: e-mail com maiúsculas no cadastro é recusado',()=>assertFails(setDoc(doc(lp('rdoval'),'assinantes','s'.repeat(32)),PS('s'.repeat(32),'Xis','fis','Xis@obra.com'))));
  await t('Assinatura RDO: quem envia o RDO cria os links e o PDF',async()=>{await assertSucceeds(setDoc(doc(lp('rdoc'),'rdo_assin',TE),A(TE,'eng',null,PE)));await assertSucceeds(setDoc(doc(lp('rdoc'),'rdo_assin',TC),A(TC,'enc',TE,PC)));
    await assertSucceeds(setDoc(doc(lp('rdoc'),'rdo_pdf',TP),{pdf:'data:application/pdf;base64,AAAA',envio:'r9',criado_por:'rdoc@x.com',criado_em:1}))});
  await t('Assinatura RDO: só "ver" não cria link',()=>assertFails(setDoc(doc(lp('rdov'),'rdo_assin','x'.repeat(32)),A('x'.repeat(32),'eng',null))));
  await t('Assinatura RDO: sem login o link não abre (documento e PDF)',async()=>{await assertFails(getDoc(doc(anon,'rdo_assin',TE)));await assertFails(getDoc(doc(anon,'rdo_pdf',TP)))});
  await t('Assinatura RDO: com e-mail não confirmado o link não abre',()=>assertFails(getDoc(doc(engNv,'rdo_assin',TE))));
  await t('Assinatura RDO: com login e e-mail confirmado o link abre (documento e PDF)',async()=>{await assertSucceeds(getDoc(doc(eng,'rdo_assin',TE)));await assertSucceeds(getDoc(doc(eng,'rdo_pdf',TP)))});
  await t('Assinatura RDO: quem vê o RDO no app abre o link',()=>assertSucceeds(getDoc(doc(lp('rdov'),'rdo_assin',TE))));
  await t('Assinatura RDO: sem login não lista os links',()=>assertFails(getDocs(collection(anon,'rdo_assin'))));
  await t('Assinatura RDO: quem só assina não lista os links',()=>assertFails(getDocs(collection(eng,'rdo_assin'))));
  await t('Assinatura RDO: sem login não assina',()=>assertFails(updateDoc(doc(anon,'rdo_assin',TE),SIG('Eng'))));
  await t('Assinatura RDO: outra pessoa com o link não assina',()=>assertFails(updateDoc(doc(outro,'rdo_assin',TE),SIG('Eng'))));
  await t('Assinatura RDO: e-mail certo mas não confirmado não assina',()=>assertFails(updateDoc(doc(engNv,'rdo_assin',TE),SIG('Eng'))));
  await t('Assinatura RDO: o encarregado não assina o documento do engenheiro',()=>assertFails(updateDoc(doc(enc,'rdo_assin',TE),SIG('Enc'))));
  await t('Assinatura RDO: encarregado não assina antes do engenheiro',()=>assertFails(updateDoc(doc(enc,'rdo_assin',TC),SIG('Enc'))));
  await t('Assinatura RDO: assinatura não muda os outros dados',()=>assertFails(updateDoc(doc(eng,'rdo_assin',TE),{...SIG('Eng'),papel:'fis'})));
  await t('Assinatura RDO: não assina sem gravar a conta que assinou',()=>{const s=SIG('Eng');delete s.assinado_email;delete s.assinado_uid;delete s.assinado_srv;return assertFails(updateDoc(doc(eng,'rdo_assin',TE),s))});
  await t('Assinatura RDO: não assina gravando outra conta',()=>assertFails(updateDoc(doc(eng,'rdo_assin',TE),{...SIG('Eng'),assinado_email:'outro@obra.com'})));
  await t('Assinatura RDO: não assina com hora inventada no lugar da hora do servidor',()=>assertFails(updateDoc(doc(eng,'rdo_assin',TE),{...SIG('Eng'),assinado_srv:5})));
  await t('Assinatura RDO: o engenheiro assina entrando com o e-mail dele',()=>assertSucceeds(updateDoc(doc(eng,'rdo_assin',TE),SIG('Eng'))));
  await t('Assinatura RDO: o mesmo link não assina de novo',()=>assertFails(updateDoc(doc(eng,'rdo_assin',TE),SIG('Outro'))));
  await t('Assinatura RDO: depois do engenheiro, o encarregado assina (e-mail sem diferença de maiúsculas)',()=>assertSucceeds(updateDoc(doc(enc,'rdo_assin',TC),SIG('Enc','enc'))));
  await t('Assinatura RDO: PDF não é alterado pelo link',()=>assertFails(setDoc(doc(eng,'rdo_pdf',TP),{pdf:'x'})));
  {const TN='n'.repeat(32);await assertSucceeds(setDoc(doc(lp('rdoc'),'rdo_assin',TN),A(TN,'fis',TE)));
    await t('Assinatura RDO: documento sem responsável cadastrado não é assinado pelo link',async()=>{await assertFails(updateDoc(doc(eng,'rdo_assin',TN),SIG('Fis')));await assertFails(updateDoc(doc(anon,'rdo_assin',TN),SIG('Fis')))})}
  // responsáveis cadastrados: página pessoal de assinaturas
  const P0={id:PID,nome:'Bruno',funcao:'Encarregado',papel:'enc',ativo:true,docs:[],email:'bruno@obra.com',criado_por:'rdoval@x.com',criado_em:1};
  await t('Responsáveis: quem só envia RDO não cadastra',()=>assertFails(setDoc(doc(lp('rdoc'),'assinantes',PID),P0)));
  await t('Responsáveis: quem valida RDO cadastra',()=>assertSucceeds(setDoc(doc(lp('rdoval'),'assinantes',PID),P0)));
  await t('Responsáveis: o endereço não abre sem login',()=>assertFails(getDoc(doc(anon,'assinantes',PID))));
  await t('Responsáveis: outra pessoa com login não abre o endereço',()=>assertFails(getDoc(doc(outro,'assinantes',PID))));
  await t('Responsáveis: a própria pessoa abre o endereço',()=>assertSucceeds(getDoc(doc(bruno,'assinantes',PID))));
  await t('Responsáveis: a pessoa acha o próprio cadastro pelo e-mail',()=>assertSucceeds(getDocs(query(collection(bruno,'assinantes'),where('email','==','bruno@obra.com')))));
  await t('Responsáveis: a pessoa não lista o cadastro dos outros',()=>assertFails(getDocs(collection(bruno,'assinantes'))));
  await t('Responsáveis: sem login não lista o cadastro',()=>assertFails(getDocs(collection(anon,'assinantes'))));
  await t('Responsáveis: sem login não altera o cadastro',()=>assertFails(updateDoc(doc(anon,'assinantes',PID),{nome:'Bruno Carvalho Lima',funcao:'Encarregado de obras',assinatura:PNG,perfil_em:3})));
  await t('Responsáveis: outra pessoa não altera o cadastro',()=>assertFails(updateDoc(doc(outro,'assinantes',PID),{nome:'Bruno Carvalho Lima',funcao:'Encarregado de obras',assinatura:PNG,perfil_em:3})));
  await t('Responsáveis: a pessoa completa nome, função e assinatura padrão',()=>assertSucceeds(updateDoc(doc(bruno,'assinantes',PID),{nome:'Bruno Carvalho Lima',funcao:'Encarregado de obras',assinatura:PNG,perfil_em:3})));
  await t('Responsáveis: a pessoa não troca o e-mail do cadastro',()=>assertFails(updateDoc(doc(bruno,'assinantes',PID),{email:'outro@obra.com'})));
  await t('Responsáveis: a pessoa não mexe na caixa de documentos',()=>assertFails(updateDoc(doc(bruno,'assinantes',PID),{docs:['x'.repeat(32)]})));
  await t('Responsáveis: a pessoa não muda o papel nem reativa',()=>assertFails(updateDoc(doc(bruno,'assinantes',PID),{papel:'eng'})));
  await t('Responsáveis: quem envia RDO acrescenta o documento na caixa',()=>assertSucceeds(updateDoc(doc(lp('rdoc'),'assinantes',PID),{docs:[TF]})));
  await t('Responsáveis: quem envia RDO não tira documentos da caixa',()=>assertFails(updateDoc(doc(lp('rdoc'),'assinantes',PID),{docs:[]})));
  await t('Responsáveis: quem envia RDO não altera o cadastro',()=>assertFails(updateDoc(doc(lp('rdoc'),'assinantes',PID),{nome:'Outro Nome'})));
  await t('Responsáveis: RDO ligado à pessoa e assinado com a função',async()=>{await assertSucceeds(setDoc(doc(lp('rdoc'),'rdo_assin',TF),{...A(TF,'fis',TE,PID),tipo:'RDO'}));
    await assertSucceeds(updateDoc(doc(bruno,'rdo_assin',TF),{...SIG('Bruno Carvalho Lima','bruno'),assinado_funcao:'Encarregado de obras'}))});
  {const TD='d'.repeat(32),TX='9'.repeat(32);
    await t('Assinatura RDO: assina com observação',async()=>{await assertSucceeds(setDoc(doc(lp('rdoc'),'rdo_assin',TX),A(TX,'fis',TE,PE)));await assertSucceeds(updateDoc(doc(eng,'rdo_assin',TX),{...SIG('Fis'),obs:'Conferir a espessura no km 236.'}))});
    await assertSucceeds(setDoc(doc(lp('rdoc'),'rdo_assin',TD),A(TD,'eng',null,PE)));
    await t('Assinatura RDO: devolver exige o motivo',()=>assertFails(updateDoc(doc(eng,'rdo_assin',TD),{status:'devolvido',devolvido_nome:'Eng',devolvido_em:3,devolvido_motivo:''})));
    await t('Assinatura RDO: devolver não muda outros dados',()=>assertFails(updateDoc(doc(eng,'rdo_assin',TD),{status:'devolvido',devolvido_nome:'Eng',devolvido_em:3,devolvido_motivo:'Horários errados',papel:'fis'})));
    await t('Assinatura RDO: outra pessoa não devolve',()=>assertFails(updateDoc(doc(outro,'rdo_assin',TD),{status:'devolvido',devolvido_nome:'Eng',devolvido_em:3,devolvido_motivo:'Horários errados'})));
    await t('Assinatura RDO: a pessoa devolve para correção pelo link',()=>assertSucceeds(updateDoc(doc(eng,'rdo_assin',TD),{status:'devolvido',devolvido_nome:'Eng',devolvido_em:3,devolvido_motivo:'Horários errados',devolvido_email:'eng@obra.com',devolvido_uid:'s-eng',devolvido_srv:serverTimestamp()})));
    await t('Assinatura RDO: devolvido não é assinado depois',()=>assertFails(updateDoc(doc(eng,'rdo_assin',TD),SIG('Eng'))))}
  {const TS='7'.repeat(32),TQ='8'.repeat(32),TPR='6'.repeat(32);const R=(tok,papel,dep,pessoa)=>({...A(tok,papel,dep,pessoa),tipo:'RMP',envio:'RMP:B23-1:1',pdf:TPR});
    await t('RMP: quem só vê não cria link de assinatura',()=>assertFails(setDoc(doc(lp('rdov'),'rdo_assin',TS),R(TS,'sol',null,PC))));
    await t('RMP: quem registra RMP cria os links (solicitante → fiscal) e o PDF',async()=>{await assertSucceeds(setDoc(doc(lp('rmreg'),'rdo_assin',TS),R(TS,'sol',null,PC)));await assertSucceeds(setDoc(doc(lp('rmreg'),'rdo_assin',TQ),R(TQ,'fis',TS,PE)));
      await assertSucceeds(setDoc(doc(lp('rmreg'),'rdo_pdf',TPR),{pdf:'data:application/pdf;base64,AAAA',envio:'RMP:B23-1:1',criado_por:'rmreg@x.com',criado_em:1}))});
    await t('RMP: fiscal não assina antes do solicitante',()=>assertFails(updateDoc(doc(eng,'rdo_assin',TQ),SIG('Fis'))));
    await t('RMP: outra pessoa não assina como solicitante',()=>assertFails(updateDoc(doc(outro,'rdo_assin',TS),SIG('Sol'))));
    await t('RMP: solicitante assina entrando com o e-mail dele',()=>assertSucceeds(updateDoc(doc(enc,'rdo_assin',TS),SIG('Sol','enc'))));
    await t('RMP: outra pessoa não assina como fiscal',()=>assertFails(updateDoc(doc(enc,'rdo_assin',TQ),SIG('Fis'))));
    await t('RMP: o fiscal assina entrando com o e-mail dele',()=>assertSucceeds(updateDoc(doc(eng,'rdo_assin',TQ),SIG('Fis'))));
    await t('RMP: quem registra RMP cancela os links da versão anterior',async()=>{await assertSucceeds(deleteDoc(doc(lp('rmreg'),'rdo_assin',TQ)));await assertSucceeds(deleteDoc(doc(lp('rmreg'),'rdo_pdf',TPR)))});
    await t('RMP: quem registra RMP não apaga link de RDO',()=>assertFails(deleteDoc(doc(lp('rmreg'),'rdo_assin',TE))));
    await t('RMP: e-mail — quem registra RMP não altera a configuração',()=>assertFails(setDoc(doc(lp('rmreg'),'rmp_config','email'),{url:'https://script.google.com/x',chave:'k',para:['a@b.co'],auto:true})));
    await t('RMP: quem usa o controle lê a configuração do e-mail',()=>assertSucceeds(getDoc(doc(lp('rmreg'),'rmp_config','email'))))}
  {const CV='c'.repeat(32),NID='n'.repeat(32)+'1',N2='m'.repeat(32);const diego=ctx('s-diego','diego@obra.com'),carlos=ctx('s-carlos','carlos@obra.com');
    const NP=(id,conv,email)=>({id,nome:'Diego Souza',funcao:'Fiscal',papel:'fis',ativo:true,docs:[],assinatura:PNG,perfil_em:5,convite:conv,email,criado_por:'autocadastro',criado_em:5});
    const cad=(c,id,email)=>{const b=writeBatch(c);b.set(doc(c,'assinantes',id),NP(id,CV,email));b.update(doc(c,'assin_convites',CV),{usado:true,usado_por:id,usado_em:6});return b.commit()};
    await t('Convite: quem só envia RDO não cria link de cadastro',()=>assertFails(setDoc(doc(lp('rdoc'),'assin_convites',CV),{tok:CV,usado:false,papel:''})));
    await t('Convite: quem valida RDO cria link de cadastro',()=>assertSucceeds(setDoc(doc(lp('rdoval'),'assin_convites',CV),{tok:CV,usado:false,papel:'fis',criado_por:'rdoval@x.com',criado_em:1})));
    await t('Convite: sem consumir o link não cria cadastro',()=>assertFails(setDoc(doc(diego,'assinantes',NID),NP(NID,CV,'diego@obra.com'))));
    await t('Convite: sem login não se cadastra',()=>assertFails(cad(anon,NID,'diego@obra.com')));
    await t('Convite: não se cadastra com o e-mail de outra pessoa',()=>assertFails(cad(diego,NID,'carlos@obra.com')));
    await t('Convite: a pessoa se cadastra pelo link com o próprio e-mail (cadastro + link usado no mesmo envio)',()=>assertSucceeds(cad(diego,NID,'diego@obra.com')));
    await t('Convite: link usado não cadastra outra pessoa',()=>{const b=writeBatch(carlos);b.set(doc(carlos,'assinantes',N2),NP(N2,CV,'carlos@obra.com'));b.update(doc(carlos,'assin_convites',CV),{usado_por:N2,usado_em:7});return assertFails(b.commit())});
    await t('Convite: quem valida edita nome, função e papel',()=>assertSucceeds(updateDoc(doc(lp('rdoval'),'assinantes',NID),{nome:'Diego Fiscal Souza',funcao:'Fiscal de campo',papel:'fis'})))}
  await t('Projetos de massa: quem só envia RDO não altera',()=>assertFails(setDoc(doc(lp('rdoc'),'rdo_config','massas'),{lista:[{p:'Projeto 928 – sem RAP',d:2.5}]})));
  await t('Projetos de massa: quem valida RDO altera e quem envia lê',async()=>{await assertSucceeds(setDoc(doc(lp('rdoval'),'rdo_config','massas'),{lista:[{p:'Projeto 928 – sem RAP',d:null}],by:'rdoval@x.com',em:1}));await assertSucceeds(getDoc(doc(lp('rdoc'),'rdo_config','massas')))});
  await t('Responsáveis: quem valida desativa',()=>assertSucceeds(updateDoc(doc(lp('rdoval'),'assinantes',PID),{ativo:false})));
  await t('Responsáveis: desativado não altera o próprio cadastro',()=>assertFails(updateDoc(doc(bruno,'assinantes',PID),{nome:'Bruno C. Lima',funcao:'x1',assinatura:PNG,perfil_em:4})));
  await t('Responsáveis: quem valida exclui',()=>assertSucceeds(deleteDoc(doc(lp('rdoval'),'assinantes',PID))))}
// RDO compartilhado (um por equipe e dia): apontador altera; qualidade só fotos e comentários
{await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
    await setDoc(doc(d,'users','rdapt'),{email:'apt@x.com',name:'Apt',profile:null,custom:true,perms:{rdo:{view:true,create:true}},active:true,invited:true});
    await setDoc(doc(d,'users','rdqual'),{email:'qual@x.com',name:'Qual',profile:null,custom:true,perms:{rdo:{view:true}},active:true,invited:true});
    await setDoc(doc(d,'users','rdsemfoto'),{email:'sf@x.com',name:'SF',profile:null,custom:true,perms:{rdo:{view:true,f:{foto:false,coment:false}}},active:true,invited:true});
    await setDoc(doc(d,'users','rdsemseg'),{email:'ss@x.com',name:'SS',profile:null,custom:true,perms:{rdo:{view:true,create:true,f:{seg:false}}},active:true,invited:true})});
  const A=ctx('rdapt','apt@x.com'),Q=ctx('rdqual','qual@x.com'),SF=ctx('rdsemfoto','sf@x.com'),SS=ctx('rdsemseg','ss@x.com'),RID='2026-12-07__Equipe_X';
  await t('RDO compartilhado: apontador cria o RDO do dia e grava segmentos',async()=>{await assertSucceeds(setDoc(doc(A,'rdo_dia',RID),{id:RID,data:'2026-12-07',h:{usinado:'10'}},{merge:true}));await assertSucceeds(setDoc(doc(A,'rdo_dia',RID,'itens','p1'),{id:'p1',k:'pav',ord:0,v:'{}'}))});
  await t('RDO compartilhado: qualidade lê, mas não altera segmentos',async()=>{await assertSucceeds(getDoc(doc(Q,'rdo_dia',RID,'itens','p1')));await assertFails(setDoc(doc(Q,'rdo_dia',RID,'itens','p1'),{id:'p1',k:'pav',ord:0,v:'{"x":1}'}))});
  await t('RDO compartilhado: quem adiciona fotos edita a camada do RMP (campo r) do pano',()=>assertSucceeds(updateDoc(doc(Q,'rdo_dia',RID,'itens','p1'),{r:'{"patologias":["Trincas"]}',upd:2,por:'qual@x.com'})));
  await t('RDO compartilhado: quem só adiciona fotos não muda os dados do pano junto com o RMP',()=>assertFails(updateDoc(doc(Q,'rdo_dia',RID,'itens','p1'),{r:'{}',v:'{"width":9}',upd:3,por:'qual@x.com'})));
  await t('RDO compartilhado: sem "foto" não edita a camada do RMP',()=>assertFails(updateDoc(doc(SF,'rdo_dia',RID,'itens','p1'),{r:'{}',upd:4,por:'sf@x.com'})));
  await t('RMP do RDO: quem adiciona fotos grava a foto do RMP',()=>assertSucceeds(setDoc(doc(Q,'rmp_controle_midia','mq1'),{id:'mq1',reg:'RDO-x',tipo:'foto',data:'data:x',mime:'image/jpeg',bytes:1,criado_por:'qual@x.com'})));
  await t('RDO compartilhado: sem a funcionalidade "seg" não altera segmentos',()=>assertFails(setDoc(doc(SS,'rdo_dia',RID,'itens','p2'),{id:'p2',k:'pav',ord:1,v:'{}'})));
  // controle das placas dos caminhões
  await t('Placas: apontador marca o dia da equipe (1, meia, 0)',()=>assertSucceeds(setDoc(doc(A,'placas_dia','2026-12-14__Equipe_X'),{data:'2026-12-14',eq:'Equipe X',v:{ABC1D23:1,XYZ9K88:0.5,QWE1R11:0},por:'apt@x.com',em:1})));
  await t('Placas: qualidade (sem criar RDO) só lê o controle',async()=>{await assertSucceeds(getDoc(doc(Q,'placas_dia','2026-12-14__Equipe_X')));await assertFails(setDoc(doc(Q,'placas_dia','2026-12-14__Equipe_X'),{data:'2026-12-14',eq:'Equipe X',v:{},por:'qual@x.com'}))});
  await t('Placas: a data do documento tem de bater com o dia',()=>assertFails(setDoc(doc(A,'placas_dia','2026-12-14__Equipe_X'),{data:'2026-12-15',eq:'Equipe X',v:{},por:'apt@x.com'})));
  await t('Placas: apontador cadastra placa avulsa na hora',()=>assertSucceeds(setDoc(doc(A,'placas_cad','ABC1D23'),{placa:'ABC1D23',por:'apt@x.com',em:1})));
  await t('Placas: placa com formato inválido é recusada',()=>assertFails(setDoc(doc(A,'placas_cad','abc-1'),{placa:'abc-1',por:'apt@x.com',em:1})));
  await t('Placas: só o administrador grava as placas fixas',async()=>{await assertFails(setDoc(doc(A,'placas_cfg','fixas'),{m:{Equipe_X:['ABC1D23']}}));await assertSucceeds(setDoc(doc(admin,'placas_cfg','fixas'),{m:{Equipe_X:['ABC1D23']}}));await assertSucceeds(getDoc(doc(A,'placas_cfg','fixas')))});
  // validação do dia: depois de validado o apontador não altera; a gerência corrige com registro; o apontador pede alteração
  await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'users','rdger'),{email:'ger@x.com',name:'Ger',profile:null,custom:true,perms:{rdcad:{view:true}},active:true,invited:true})});
  {const G=ctx('rdger','ger@x.com'),D='2026-12-14__Equipe_X';
  await t('Placas: qualidade não valida o dia',()=>assertFails(updateDoc(doc(Q,'placas_dia',D),{val:{por:'qual@x.com',em:2,nome:'Q'},por:'qual@x.com'})));
  await t('Placas: apontador valida o dia',()=>assertSucceeds(updateDoc(doc(A,'placas_dia',D),{val:{por:'apt@x.com',em:2,nome:'Apt'},por:'apt@x.com',em:2})));
  await t('Placas: dia validado fica travado para o apontador',async()=>{await assertFails(updateDoc(doc(A,'placas_dia',D),{v:{ABC1D23:0},por:'apt@x.com'}));await assertFails(setDoc(doc(A,'placas_dia',D),{data:'2026-12-14',eq:'Equipe X',v:{},por:'apt@x.com',em:3}))});
  await t('Placas: gerência não corrige sem deixar registro',()=>assertFails(updateDoc(doc(G,'placas_dia',D),{v:{ABC1D23:0.5},alt:{por:'ger@x.com',em:3,log:'semlog'}})));
  await t('Placas: gerência corrige o dia validado com registro de quem mudou',()=>{const b=writeBatch(G);b.set(doc(G,'placas_log','L1'),{dia:D,antes:{ABC1D23:1},depois:{ABC1D23:0.5},motivo:'teste',por:'ger@x.com',nome:'Ger',em:3});b.update(doc(G,'placas_dia',D),{v:{ABC1D23:0.5},alt:{por:'ger@x.com',em:3,log:'L1'}});return assertSucceeds(b.commit())});
  await t('Placas: correção da gerência não mexe na validação',()=>{const b=writeBatch(G);b.set(doc(G,'placas_log','L2'),{dia:D,antes:{},depois:{},por:'ger@x.com',em:4});b.update(doc(G,'placas_dia',D),{v:{},val:{por:'ger@x.com',em:4},alt:{por:'ger@x.com',em:4,log:'L2'}});return assertFails(b.commit())});
  await t('Placas: apontador não grava registro de correção',()=>assertFails(setDoc(doc(A,'placas_log','L3'),{dia:D,antes:{},depois:{},por:'apt@x.com',em:4})));
  await t('Placas: apontador pede alteração do dia validado',()=>assertSucceeds(setDoc(doc(A,'placas_ped','P1'),{dia:D,v:{ABC1D23:1},motivo:'caminhão rodou o dia todo',st:'aberto',por:'apt@x.com',nome:'Apt',em:5})));
  await t('Placas: pedido sem motivo ou de dia não validado é recusado',async()=>{await assertFails(setDoc(doc(A,'placas_ped','P2'),{dia:D,v:{},motivo:'',st:'aberto',por:'apt@x.com',em:5}));await assertSucceeds(setDoc(doc(A,'placas_dia','2026-12-13__Equipe_X'),{data:'2026-12-13',eq:'Equipe X',v:{},por:'apt@x.com',em:1}));await assertFails(setDoc(doc(A,'placas_ped','P3'),{dia:'2026-12-13__Equipe_X',v:{},motivo:'abc',st:'aberto',por:'apt@x.com',em:5}))});
  await t('Placas: apontador não decide o próprio pedido',()=>assertFails(updateDoc(doc(A,'placas_ped','P1'),{st:'aprovado',dec:{por:'apt@x.com',em:6}})));
  await t('Placas: gerência lê o controle e decide o pedido uma vez só',async()=>{await assertSucceeds(getDoc(doc(G,'placas_dia',D)));await assertSucceeds(updateDoc(doc(G,'placas_ped','P1'),{st:'recusado',dec:{por:'ger@x.com',em:6,obs:'não confere'}}));await assertFails(updateDoc(doc(G,'placas_ped','P1'),{st:'aprovado',dec:{por:'ger@x.com',em:7}}))});
  await t('Placas: administrador também corrige com registro',()=>{const b=writeBatch(admin);b.set(doc(admin,'placas_log','L4'),{dia:D,antes:{ABC1D23:0.5},depois:{ABC1D23:1},por:ADMIN,em:8});b.update(doc(admin,'placas_dia',D),{v:{ABC1D23:1},alt:{por:ADMIN,em:8,log:'L4'}});return assertSucceeds(b.commit())});}
  await t('RDO compartilhado: qualidade adiciona foto (miniatura + foto grande)',()=>{const b=writeBatch(Q);b.set(doc(Q,'rdo_dia',RID,'fotos','f1'),{id:'f1',seg:'p1',cls:'durante',sub:'Fresagem',th:'data:x',por:'qual@x.com'});b.set(doc(Q,'rdo_fotos','f1'),{id:'f1',rid:RID,img:'data:y',por:'qual@x.com'});return assertSucceeds(b.commit())});
  await t('RDO compartilhado: foto com classificação inválida é recusada',()=>assertFails(setDoc(doc(Q,'rdo_dia',RID,'fotos','f2'),{id:'f2',seg:'p1',cls:'outra',th:'x',por:'qual@x.com'})));
  await t('RDO compartilhado: sem a funcionalidade "foto" não adiciona foto',()=>assertFails(setDoc(doc(SF,'rdo_dia',RID,'fotos','f3'),{id:'f3',seg:'p1',cls:'antes',th:'x',por:'sf@x.com'})));
  await t('RDO compartilhado: foto em nome de outra pessoa é recusada',()=>assertFails(setDoc(doc(Q,'rdo_dia',RID,'fotos','f4'),{id:'f4',seg:'p1',cls:'antes',th:'x',por:'apt@x.com'})));
  await t('RDO compartilhado: qualidade comenta; sem "coment" não comenta',async()=>{await assertSucceeds(setDoc(doc(Q,'rdo_dia',RID,'msgs','m1'),{id:'m1',txt:'ok',por:'qual@x.com',em:1}));await assertFails(setDoc(doc(SF,'rdo_dia',RID,'msgs','m2'),{id:'m2',txt:'ok',por:'sf@x.com',em:1}))});
  await t('RDO compartilhado: apontador exclui foto de outra pessoa',async()=>{await assertSucceeds(deleteDoc(doc(A,'rdo_dia',RID,'fotos','f1')));await assertSucceeds(deleteDoc(doc(A,'rdo_fotos','f1')))});
  await t('RDO compartilhado: sem permissão do RDO não lê',()=>assertFails(getDoc(doc(ctx('outracoisa','oc@x.com'),'rdo_dia',RID))));
  // quem altera os segmentos por equipe (rdo_config/equipes): só os escolhidos; os demais seguem com fotos, RMP e comentários
  await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();await setDoc(doc(d,'users','rdapt2'),{email:'apt2@x.com',name:'Apt2',profile:null,custom:true,perms:{rdo:{view:true,create:true}},active:true,invited:true});
    await setDoc(doc(d,'rdo_config','equipes'),{id:'equipes',m:{Equipe_X:['apt@x.com'],Equipe_Y:[]}})});
  const A2=ctx('rdapt2','apt2@x.com');
  await t('Equipes do RDO: apontador escolhido para a equipe altera segmentos',()=>assertSucceeds(setDoc(doc(A,'rdo_dia',RID,'itens','p3'),{id:'p3',k:'pav',ord:2,v:'{}'})));
  await t('Equipes do RDO: outro usuário com "Criar" não altera segmentos da equipe',async()=>{await assertFails(setDoc(doc(A2,'rdo_dia',RID,'itens','p4'),{id:'p4',k:'pav',ord:3,v:'{}'}));await assertFails(deleteDoc(doc(A2,'rdo_dia',RID,'itens','p3')));await assertFails(setDoc(doc(A2,'rdo_dia',RID),{id:RID,h:{x:'1'}},{merge:true}))});
  await t('Equipes do RDO: o não escolhido ainda adiciona foto e comenta',async()=>{await assertSucceeds(setDoc(doc(A2,'rdo_dia',RID,'fotos','f9'),{id:'f9',seg:'p3',cls:'antes',th:'x',por:'apt2@x.com'}));await assertSucceeds(setDoc(doc(A2,'rdo_dia',RID,'msgs','m9'),{id:'m9',txt:'ok',por:'apt2@x.com',em:1}))});
  await t('Equipes do RDO: equipe sem ninguém escolhido segue o perfil',()=>assertSucceeds(setDoc(doc(A2,'rdo_dia','2026-12-07__Equipe_Y','itens','p1'),{id:'p1',k:'pav',ord:0,v:'{}'})));
  await t('Equipes do RDO: só o administrador altera a lista',()=>assertFails(setDoc(doc(A,'rdo_config','equipes'),{id:'equipes',m:{Equipe_X:['apt@x.com','apt2@x.com']}})));
  await t('RDO: foto grande no Storage (url + path) é aceita',()=>assertSucceeds(setDoc(doc(Q,'rdo_fotos','fs1'),{id:'fs1',rid:RID,url:'https://x/y.jpg',path:'rdo/'+RID+'/fs1.jpg',por:'qual@x.com',em:1})));
  await t('RDO: usuário comum não troca a foto grande depois de gravada',()=>assertFails(updateDoc(doc(Q,'rdo_fotos','fs1'),{url:'https://x/z.jpg'})))}
// Histórico de fotos (fotos_geo): grava quem tira fotos, vê quem tem "Histórico de fotos"
{await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
    await setDoc(doc(d,'users','fgcam'),{email:'cam@x.com',name:'Cam',profile:null,custom:true,perms:{foto:{view:true,create:true}},active:true,invited:true});
    await setDoc(doc(d,'users','fgver'),{email:'ver@x.com',name:'Ver',profile:null,custom:true,perms:{fotohist:{view:true}},active:true,invited:true});
    await setDoc(doc(d,'users','fgdel'),{email:'del@x.com',name:'Del',profile:null,custom:true,perms:{fotohist:{view:true,delete:true}},active:true,invited:true})});
  const C=ctx('fgcam','cam@x.com'),V=ctx('fgver','ver@x.com'),X=ctx('fgdel','del@x.com'),F=id=>({id,uid:'fgcam',por:'cam@x.com',t:1765400000000,th:'data:x',url:'https://x/a.jpg',path:'fotogeo/fgcam/a.jpg',stake:'234+900'});
  await t('Histórico de fotos: quem tira fotos grava a própria foto',()=>assertSucceeds(setDoc(doc(C,'fotos_geo','fgcam_1'),F('fgcam_1'))));
  await t('Histórico de fotos: não grava em nome de outro usuário',()=>assertFails(setDoc(doc(V,'fotos_geo','fgver_1'),{...F('fgver_1'),uid:'fgver',por:'ver@x.com'})));
  await t('Histórico de fotos: quem tem a página vê as fotos de todos',async()=>{await assertSucceeds(getDoc(doc(V,'fotos_geo','fgcam_1')));await assertSucceeds(getDocs(query(collection(V,'fotos_geo'),where('t','>=',0))))});
  await t('Histórico de fotos: sem a página não lista as fotos dos outros',()=>assertFails(getDocs(query(collection(C,'fotos_geo'),where('t','>=',0)))));
  await t('Histórico de fotos: só "excluir" (ou o autor) apaga',async()=>{await assertFails(deleteDoc(doc(V,'fotos_geo','fgcam_1')));await assertSucceeds(deleteDoc(doc(X,'fotos_geo','fgcam_1')))});
  const S=o=>({uid:'fgcam',por:'cam@x.com',nome:'Cam',dev:'d1',disp:'iPhone',total:10,nuvem:7,em:1,...o});
  await t('Fotos por usuário: o aparelho grava a própria contagem',()=>assertSucceeds(setDoc(doc(C,'fotos_stats','fgcam_d1'),S({}))));
  await t('Fotos por usuário: não grava a contagem de outro usuário',()=>assertFails(setDoc(doc(V,'fotos_stats','fgcam_d2'),S({}))));
  await t('Fotos por usuário: quem tem "Histórico de fotos" lê; quem não tem, não',async()=>{await assertSucceeds(getDocs(collection(V,'fotos_stats')));await assertFails(getDocs(collection(C,'fotos_stats')))})}
// Avisos no celular (push_tokens)
await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  await setDoc(doc(d,'users','pusha'),{email:'pusha@x.com',name:'PA',profile:null,custom:true,perms:{rdo:{view:true,create:true}},active:true,invited:true,equipe:'Equipe de Dreno Sandro'});
  await setDoc(doc(d,'users','pushf'),{email:'pushf@x.com',name:'PF',profile:null,custom:true,perms:{rdo:{view:true}},active:true,invited:true});
  await setDoc(doc(d,'users','pushx'),{email:'pushx@x.com',name:'PX',profile:null,custom:true,perms:{mapa:{view:true}},active:true,invited:true});
  await setDoc(doc(d,'users','pushi'),{email:'pushi@x.com',name:'PI',profile:null,custom:true,perms:{mapa:{view:true}},active:false,invited:true});
  await setDoc(doc(d,'rdo_config','push'),{vapid:'BKey'})});
{const pa=ctx('pusha','pusha@x.com'),pf=ctx('pushf','pushf@x.com'),px=ctx('pushx','pushx@x.com');
  const T=(uid,email,eq,av)=>({uid,email,equipe:eq,avisos:av||{fis:false,apo:true},tokens:['tok-'+uid],atualizado_em:1});
  await t('apontador liga os avisos da própria equipe',()=>assertSucceeds(setDoc(doc(pa,'push_tokens','pusha'),T('pusha','pusha@x.com','Equipe de Dreno Sandro'))));
  await t('apontador não se inscreve nos avisos de outra equipe',()=>assertFails(setDoc(doc(pa,'push_tokens','pusha'),T('pusha','pusha@x.com','Equipe Pavimentação Raimundo'))));
  await t('fiscal sem equipe liga os avisos de assinatura',()=>assertSucceeds(setDoc(doc(pf,'push_tokens','pushf'),T('pushf','pushf@x.com',null,{fis:true,apo:false}))));
  await t('quem não tem equipe não se põe numa equipe nos avisos',()=>assertFails(setDoc(doc(pf,'push_tokens','pushf'),T('pushf','pushf@x.com','Equipe de Dreno Sandro'))));
  await t('não grava o endereço de aviso de outra pessoa',()=>assertFails(setDoc(doc(pa,'push_tokens','pushf'),T('pushf','pushf@x.com',null))));
  await t('não lê os avisos de outra pessoa',()=>assertFails(getDoc(doc(pa,'push_tokens','pushf'))));
  // desde 13/12/2026: quem não tem a página RDO liga os avisos pelo menu do app (usuário ativo)
  await t('usuário ativo sem a página RDO liga os avisos',()=>assertSucceeds(setDoc(doc(px,'push_tokens','pushx'),T('pushx','pushx@x.com',null,{fis:true,apo:false}))));
  await t('usuário ativo sem a página RDO lê a chave pública dos avisos',()=>assertSucceeds(getDoc(doc(px,'rdo_config','push'))));
  await t('usuário ativo sem a página RDO não lê outras configurações do RDO',()=>assertFails(getDoc(doc(px,'rdo_config','app'))));
  {const pi=ctx('pushi','pushi@x.com');
    await t('usuário inativo não liga avisos',()=>assertFails(setDoc(doc(pi,'push_tokens','pushi'),T('pushi','pushi@x.com',null))));
    await t('usuário inativo não lê a chave dos avisos',()=>assertFails(getDoc(doc(pi,'rdo_config','push'))))}
  await t('usuário sem a página RDO não se põe numa equipe nos avisos',()=>assertFails(setDoc(doc(px,'push_tokens','pushx'),T('pushx','pushx@x.com','Equipe de Dreno Sandro'))));
  await t('apontador que bloqueou fica registrado sem endereço',()=>assertSucceeds(setDoc(doc(pa,'push_tokens','pusha'),{...T('pusha','pusha@x.com','Equipe de Dreno Sandro'),tokens:[],permissao:'denied'})));
  await t('situação de permissão inválida é recusada',()=>assertFails(setDoc(doc(pa,'push_tokens','pusha'),{...T('pusha','pusha@x.com','Equipe de Dreno Sandro'),permissao:'talvez'})));
  await t('administrador vê os avisos de todos',()=>assertSucceeds(getDoc(doc(admin,'push_tokens','pushf'))));
  await t('administrador lista os avisos',()=>assertSucceeds(getDocs(collection(admin,'push_tokens'))));
  await t('apontador não lista os avisos dos outros',()=>assertFails(getDocs(collection(pa,'push_tokens'))));
  await t('administrador não grava avisos no lugar de outra pessoa',()=>assertFails(setDoc(doc(admin,'push_tokens','pushf'),T('pushf','pushf@x.com',null))));
  await t('desliga os próprios avisos',()=>assertSucceeds(deleteDoc(doc(pa,'push_tokens','pusha'))));}
// RDO devolvido → reenviado no MESMO documento (rodada nova)
{await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
    await setDoc(doc(d,'users','rsap'),{email:'rsap@x.com',name:'RA',profile:null,custom:true,perms:{rdo:{view:true,create:true}},active:true,invited:true});
    await setDoc(doc(d,'rdo_envios','rsE1'),{id:'rsE1',data:'2026-12-14',segs:[],status:'aguardando',enviado_por:'x@x.com'});
    await setDoc(doc(d,'rdo_envios_arq','rsE1'),{id:'rsE1',json:'{}',enviado_por:'x@x.com'});
    await setDoc(doc(d,'rdo_assin','rsTokFis0000000000000000000'),{tok:'rsTokFis0000000000000000000',envio:'rsE1',papel:'fis',status:'devolvido'});
    await setDoc(doc(d,'rdo_assin','rsTokEnc0000000000000000000'),{tok:'rsTokEnc0000000000000000000',envio:'rsE1',papel:'enc',status:'pendente'});
    await setDoc(doc(d,'rdo_envios','rsE2'),{id:'rsE2',data:'2026-12-14',segs:[],status:'aguardando',enviado_por:'x@x.com'})});
  const ra=ctx('rsap','rsap@x.com'),N=(id,o)=>({id,data:'2026-12-14',segs:[],status:'aguardando',enviado_por:'rsap@x.com',rodada:1,...o});
  await t('Reenvio: RDO não devolvido não é sobrescrito',()=>assertFails(setDoc(doc(ra,'rdo_envios','rsE2'),N('rsE2',{}))));
  await t('Reenvio: com ficha de outro envio não passa',()=>assertFails(setDoc(doc(ra,'rdo_envios','rsE2'),N('rsE2',{devTok:'rsTokFis0000000000000000000'}))));
  await t('Reenvio: devolvido pelo fiscal volta no mesmo RDO (envio, arquivo, versão anterior e links cancelados)',()=>{const b=writeBatch(ra);
    b.set(doc(ra,'rdo_envios_arq','rsE1__r0'),{id:'rsE1__r0',json:'{}',enviado_por:'rsap@x.com',versao_de:'rsE1',rodada:0});
    b.set(doc(ra,'rdo_envios','rsE1'),N('rsE1',{devTok:'rsTokFis0000000000000000000'}));b.set(doc(ra,'rdo_envios_arq','rsE1'),{id:'rsE1',json:'{"a":1}',enviado_por:'rsap@x.com',rodada:1});
    b.update(doc(ra,'rdo_assin','rsTokEnc0000000000000000000'),{status:'cancelado',cancelado_em:1,cancelado_por:'rsap@x.com'});return assertSucceeds(b.commit())});
  await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
    await setDoc(doc(d,'users','aplOk'),{email:'aplok@x.com',name:'AO',profile:null,custom:true,perms:{rdo:{view:true,create:true,f:{apl:true}}},active:true,invited:true});
    await setDoc(doc(d,'users','aplNo'),{email:'aplno@x.com',name:'AN',profile:null,custom:true,perms:{rdo:{view:true,create:true}},active:true,invited:true})});
  const CG=(por)=>({id:'tk_1',peso:22.82,placa:'AMH5C96',saida:'2026-12-11T15:04',panos:[{seg:'p1',m:40}],ini:'15:30',fim:'',por});
  await t('Aplicação: com a permissão marcada lança o caminhão',()=>assertSucceeds(setDoc(doc(ctx('aplOk','aplok@x.com'),'rdo_dia','r1','cargas','tk_1'),CG('aplok@x.com'))));
  await t('Aplicação: sem a permissão (vem desmarcada) não lança',()=>assertFails(setDoc(doc(ctx('aplNo','aplno@x.com'),'rdo_dia','r1','cargas','tk_2'),{...CG('aplno@x.com'),id:'tk_2'})));
  await t('Aplicação: peso fora do normal é recusado',()=>assertFails(setDoc(doc(ctx('aplOk','aplok@x.com'),'rdo_dia','r1','cargas','tk_3'),{...CG('aplok@x.com'),id:'tk_3',peso:500})));
  await t('Aplicação: camadas (1ª camada) gravadas por quem lança caminhões',()=>assertSucceeds(setDoc(doc(ctx('aplOk','aplok@x.com'),'rdo_dia','r1','apl','camadas'),{e1:{f1:5},por:'aplok@x.com'})));
  await t('Aplicação: camadas sem a permissão é recusado',()=>assertFails(setDoc(doc(ctx('aplNo','aplno@x.com'),'rdo_dia','r1','apl','camadas'),{e1:{f1:5},por:'aplno@x.com'})));
  await t('Aplicação: outro documento em apl é recusado',()=>assertFails(setDoc(doc(ctx('aplOk','aplok@x.com'),'rdo_dia','r1','apl','outro'),{e1:{},por:'aplok@x.com'})));
  await t('Aplicação: massa usinada gravada por quem lança caminhões',()=>assertSucceeds(setDoc(doc(ctx('aplOk','aplok@x.com'),'rdo_dia','r1','apl','camadas'),{usin:{v:120.5,em:1},por:'aplok@x.com'},{merge:true})));
  await t('Aplicação: massa usinada que não é número é recusada',()=>assertFails(setDoc(doc(ctx('aplOk','aplok@x.com'),'rdo_dia','r1','apl','camadas'),{usin:{v:'x'},por:'aplok@x.com'},{merge:true})));
  await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
    await setDoc(doc(d,'rdo_assin','anEng000000000000000000000'),{tok:'anEng000000000000000000000',envio:'rsAn',papel:'eng',status:'assinado',dep:null});
    await setDoc(doc(d,'rdo_assin','anEnc000000000000000000000'),{tok:'anEnc000000000000000000000',envio:'rsAn',papel:'enc',status:'pendente',dep:null});
    await setDoc(doc(d,'rdo_assin','anFis000000000000000000000'),{tok:'anFis000000000000000000000',envio:'rsAn',papel:'fis',status:'pendente',dep:null,pessoa:'q'.repeat(32)});
    await setDoc(doc(d,'rdo_assin','anOut000000000000000000000'),{tok:'anOut000000000000000000000',envio:'outro',papel:'eng',status:'assinado',dep:null})});
  {const an=ctx('s-eng','eng@obra.com'),DV={status:'devolvido',devolvido_nome:'Fiscal X',devolvido_em:1,devolvido_motivo:'corrigir estacas',devolvido_email:'eng@obra.com',devolvido_uid:'s-eng',devolvido_srv:serverTimestamp()},AN={status:'anulado',anulado_em:1,anulado_por_tok:'anFis000000000000000000000',anulado_motivo:'devolvido pelo fiscal'};
    await t('Assinaturas: sem a devolução do fiscal não derruba a assinatura do engenheiro',()=>assertFails(updateDoc(doc(an,'rdo_assin','anEng000000000000000000000'),AN)));
    await t('Assinaturas: a devolução do fiscal derruba as do engenheiro e do encarregado',()=>{const b=writeBatch(an);b.update(doc(an,'rdo_assin','anFis000000000000000000000'),DV);
      b.update(doc(an,'rdo_assin','anEng000000000000000000000'),AN);b.update(doc(an,'rdo_assin','anEnc000000000000000000000'),AN);return assertSucceeds(b.commit())});
    await t('Assinaturas: a devolução não derruba assinatura de outro documento',()=>assertFails(updateDoc(doc(an,'rdo_assin','anOut000000000000000000000'),AN)));}
  // 16/12/2026: reenvio com os MESMOS links (voltam a "pendente" na rodada nova, sem a assinatura anterior)
  await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
    await setDoc(doc(d,'rdo_envios','rsE3'),{id:'rsE3',data:'2026-12-16',segs:[],status:'aguardando',enviado_por:'x@x.com'});
    await setDoc(doc(d,'rdo_envios_arq','rsE3'),{id:'rsE3',json:'{}',enviado_por:'x@x.com'});
    await setDoc(doc(d,'rdo_assin','reFis000000000000000000000'),{tok:'reFis000000000000000000000',tipo:'RDO',envio:'rsE3',papel:'fis',status:'devolvido',dep:null,devolvido_nome:'Fiscal',devolvido_em:1,devolvido_motivo:'corrigir'});
    await setDoc(doc(d,'rdo_assin','reEng000000000000000000000'),{tok:'reEng000000000000000000000',tipo:'RDO',envio:'rsE3',papel:'eng',status:'anulado',dep:null,assinado_nome:'Eng',assinado_em:1,assinatura:'data:image/png;base64,AA',anulado_em:2,anulado_por_tok:'reFis000000000000000000000',pessoa:'q'.repeat(32)})});
  {const RA=(rod,o)=>({status:'pendente',rodada:rod,dep:null,pdf:'pdfNovo0000000000000000000',resumo:{n:1},nome:'X',hist:[{rodada:0,status:'devolvido'}],reaberto_em:1,reaberto_por:'rsap@x.com',
      assinado_nome:deleteField(),assinado_em:deleteField(),assinatura:deleteField(),devolvido_nome:deleteField(),devolvido_em:deleteField(),devolvido_motivo:deleteField(),anulado_em:deleteField(),anulado_por_tok:deleteField(),...o});
    await t('Mesmo link: sem o reenvio do RDO o link não volta a pendente',()=>assertFails(updateDoc(doc(ra,'rdo_assin','reEng000000000000000000000'),RA(1,{}))));
    await t('Mesmo link: não volta a pendente mantendo a assinatura anterior',()=>{const b=writeBatch(ra);b.set(doc(ra,'rdo_envios','rsE3'),N('rsE3',{devTok:'reFis000000000000000000000'}));
      b.update(doc(ra,'rdo_assin','reEng000000000000000000000'),RA(1,{assinatura:'data:image/png;base64,AA',assinado_em:1}));return assertFails(b.commit())});
    await t('Mesmo link: no reenvio os links do fiscal e do engenheiro voltam a pendente para assinar a versão corrigida',()=>{const b=writeBatch(ra);
      b.set(doc(ra,'rdo_envios_arq','rsE3__r0'),{id:'rsE3__r0',json:'{}',enviado_por:'rsap@x.com',versao_de:'rsE3',rodada:0});
      b.set(doc(ra,'rdo_envios','rsE3'),N('rsE3',{devTok:'reFis000000000000000000000'}));b.set(doc(ra,'rdo_envios_arq','rsE3'),{id:'rsE3',json:'{"a":1}',enviado_por:'rsap@x.com',rodada:1});
      b.update(doc(ra,'rdo_assin','reFis000000000000000000000'),RA(1,{}));b.update(doc(ra,'rdo_assin','reEng000000000000000000000'),RA(1,{}));return assertSucceeds(b.commit())});
    await t('Mesmo link: depois do reenvio o link é assinado de novo',()=>assertSucceeds(updateDoc(doc(ctx('s-eng','eng@obra.com'),'rdo_assin','reEng000000000000000000000'),{status:'assinado',assinado_nome:'Eng Novo',assinado_em:3,assinatura:'data:image/png;base64,BB',assinado_email:'eng@obra.com',assinado_uid:'s-eng',assinado_srv:serverTimestamp()})));}
  await t('Reenvio: não reenvia de novo sem nova devolução',()=>assertFails(setDoc(doc(ra,'rdo_envios','rsE1'),N('rsE1',{rodada:2,devTok:'rsTokFis0000000000000000000'}))));}
await env.cleanup();
const ok=results.filter(r=>r[0]==='OK').length;
const txt=`Regras do Firestore: ${ok}/${results.length} testes OK\n\n`+results.map(r=>r.join('  ')).join('\n')+'\n';
console.log(txt);writeFileSync(process.env.REPORT||'rules-report.txt',txt);
process.exit(ok===results.length?0:1);
