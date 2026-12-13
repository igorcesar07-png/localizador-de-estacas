// Descobre a região do banco Firestore do projeto e escreve functions/.env (REGIAO=...).
// Uso: GOOGLE_APPLICATION_CREDENTIALS=sa.json node scripts/regiao-firestore.mjs <projeto>
import {GoogleAuth} from 'google-auth-library';import {writeFileSync} from 'node:fs';
const pj=process.argv[2];if(!pj){console.error('informe o projeto');process.exit(1)}
const auth=new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']});
const c=await auth.getClient();
const r=await c.request({url:`https://firestore.googleapis.com/v1/projects/${pj}/databases/(default)`}).catch(e=>{console.error('Não foi possível ler o banco Firestore:',e.message);process.exit(1)});
const loc=String(r.data.locationId||'');
// bancos multirregionais: as funções ficam na região principal deles
const MULTI={nam5:'us-central1',nam7:'us-central1',eur3:'europe-west1'};
const regiao=MULTI[loc]||loc;
if(!/^[a-z]+-[a-z]+\d+$/.test(regiao)){console.error('Região do banco não reconhecida: '+loc);process.exit(1)}
writeFileSync(new URL('../functions/.env',import.meta.url),`REGIAO=${regiao}\n`);
console.log(`Banco Firestore em ${loc}; avisos publicados em ${regiao}.`);
