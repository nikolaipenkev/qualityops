import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {openStore,ingest,overview,setGates} from './store.js';
const assets={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8']};
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body))}
async function readJson(req){let bytes=0;const chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>2_500_000)throw new Error('Request too large');chunks.push(chunk)}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new Error('Invalid JSON body')}}
export function application(db){return createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'");const url=new URL(req.url,'http://localhost');try{
 if(req.method==='GET'&&assets[url.pathname]){const [file,type]=assets[url.pathname];const body=await readFile(new URL('../public/'+file,import.meta.url));res.writeHead(200,{'Content-Type':type});res.end(body);return}
 if(req.method==='GET'&&url.pathname==='/api/overview')return json(res,200,overview(db));
 if(req.method==='GET'&&url.pathname==='/api/health')return json(res,200,{status:'ok'});
 if(req.method==='POST'&&url.pathname==='/api/runs'){const body=await readJson(req);return json(res,201,ingest(db,body));}
 if(req.method==='POST'&&url.pathname==='/api/junit'){const body=await readJson(req);if(typeof body.xml!=='string')throw new Error('Expected XML text');const result=spawnSync(process.env.PYTHON ?? (process.platform==='win32'?'python':'python3'),[fileURLToPath(new URL('./junit.py',import.meta.url))],{input:body.xml,encoding:'utf8',timeout:8000,maxBuffer:4_000_000});if(result.error||result.status!==0)throw new Error('Invalid JUnit report or Python parser unavailable');return json(res,201,ingest(db,{label:body.label,source:'junit',criticalDefects:body.criticalDefects,tests:JSON.parse(result.stdout)}));}
 if(req.method==='PUT'&&url.pathname==='/api/gates')return json(res,200,setGates(db,await readJson(req)));
 return json(res,404,{error:'Not found'});
 }catch(error){return json(res,400,{error:error.message})}})};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const db=openStore(process.env.QUALITYOPS_DB);const port=Number(process.env.PORT??3000);const host=process.env.HOST??'127.0.0.1';application(db).listen(port,host,()=>console.log(`QualityOps listening at http://${host}:${port}`));}
