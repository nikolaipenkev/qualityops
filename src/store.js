import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
export const DEFAULT_GATES={minPassRate:95,maxFlaky:0,maxCriticalDefects:0};
export function openStore(path='data/qualityops.db') {
 if(path!==':memory:') mkdirSync(dirname(path),{recursive:true});
 const db=new DatabaseSync(path);
 db.exec(`PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, label TEXT NOT NULL, created TEXT NOT NULL, source TEXT NOT NULL, criticalDefects INTEGER, risks TEXT NOT NULL); CREATE TABLE IF NOT EXISTS cases(runId TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,id TEXT NOT NULL,title TEXT NOT NULL,status TEXT NOT NULL,durationMs INTEGER NOT NULL,risk TEXT NOT NULL,PRIMARY KEY(runId,id)); CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);`);
 return db;
}
const str=(v,name,max=200)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw new Error(`Invalid ${name}`);return v.trim()};
export function ingest(db,report) {
 if(!report||typeof report!=='object')throw new Error('Expected report object');
 const label=str(report.label,'run label'); const source=str(report.source??'manual','source',80);
 const created=report.created??new Date().toISOString(); if(typeof created!=='string'||!Number.isFinite(Date.parse(created)))throw new Error('Invalid timestamp');
 const criticalDefects=report.criticalDefects??null; if(criticalDefects!==null&&(!Number.isInteger(criticalDefects)||criticalDefects<0))throw new Error('Invalid critical defect count');
 if(!Array.isArray(report.tests)||report.tests.length===0||report.tests.length>10000)throw new Error('Provide 1–10000 tests');
 const ids=new Set(); const tests=report.tests.map(t=>{const id=str(t.id,'test ID',400);if(ids.has(id))throw new Error(`Duplicate test ID: ${id}`);ids.add(id);const status=t.status;if(!['passed','failed','skipped'].includes(status))throw new Error('Invalid test status');const durationMs=t.durationMs??0;if(!Number.isSafeInteger(durationMs)||durationMs<0)throw new Error('Invalid duration');return {id,title:str(t.title??id,'test title',400),status,durationMs,risk:str(t.risk??'unmapped','risk',100)}});
 const risks=report.risks??[]; if(!Array.isArray(risks)||risks.length>100||risks.some(x=>typeof x!=='string'||!x.trim()||x.length>100))throw new Error('Invalid declared risks');
 const id=randomUUID(); db.exec('BEGIN'); try {db.prepare('INSERT INTO runs VALUES(?,?,?,?,?,?)').run(id,label,new Date(created).toISOString(),source,criticalDefects,JSON.stringify([...new Set(risks)]));const insert=db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?)');for(const t of tests)insert.run(id,t.id,t.title,t.status,t.durationMs,t.risk);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return {id,label,count:tests.length};
}
export function gates(db){const row=db.prepare("SELECT value FROM settings WHERE key='gates'").get();return row?JSON.parse(row.value):DEFAULT_GATES}
export function setGates(db,g){if(!g||!Number.isFinite(g.minPassRate)||g.minPassRate<0||g.minPassRate>100||!Number.isInteger(g.maxFlaky)||g.maxFlaky<0||!Number.isInteger(g.maxCriticalDefects)||g.maxCriticalDefects<0)throw new Error('Invalid thresholds');const out={minPassRate:g.minPassRate,maxFlaky:g.maxFlaky,maxCriticalDefects:g.maxCriticalDefects};db.prepare("INSERT INTO settings VALUES('gates',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(out));return out}
export function overview(db){
 const runs=db.prepare('SELECT * FROM runs ORDER BY created DESC,rowid DESC LIMIT 50').all().map(row=>({...row,risks:JSON.parse(row.risks),counts:db.prepare('SELECT status,COUNT(*) n FROM cases WHERE runId=? GROUP BY status').all(row.id)}));
 const latest=runs[0]??null;const config=gates(db);if(!latest)return {runs,latest:null,gates:config,flaky:[],riskCoverage:[],checks:[],decision:'insufficient evidence'};
 const cases=db.prepare('SELECT id,title,status,durationMs,risk FROM cases WHERE runId=? ORDER BY id').all(latest.id);
 const historical=db.prepare('SELECT c.id,c.title, SUM(c.status=\'passed\') passes,SUM(c.status=\'failed\') failures FROM cases c JOIN (SELECT id FROM runs ORDER BY created DESC,rowid DESC LIMIT 10) r ON c.runId=r.id GROUP BY c.id HAVING passes>0 AND failures>0 ORDER BY failures DESC,c.id').all();
 const currentIds=new Set(cases.map(c=>c.id));const flaky=historical.filter(x=>currentIds.has(x.id));
 const passed=cases.filter(x=>x.status==='passed').length,failed=cases.filter(x=>x.status==='failed').length,skipped=cases.length-passed-failed;
 const passRate=passed+failed?Math.round(passed/(passed+failed)*10000)/100:null;
 const categories=[...new Set([...latest.risks,...cases.map(x=>x.risk).filter(x=>x!=='unmapped')])];const riskCoverage=categories.map(risk=>{const matched=cases.filter(x=>x.risk===risk);return {risk,total:matched.length,passed:matched.filter(x=>x.status==='passed').length,failed:matched.filter(x=>x.status==='failed').length,skipped:matched.filter(x=>x.status==='skipped').length}});
 const checks=[{name:'Pass rate',actual:passRate,threshold:config.minPassRate,operator:'≥',status:passRate===null?'unknown':passRate>=config.minPassRate?'pass':'fail'},{name:'Mixed-outcome candidates',actual:flaky.length,threshold:config.maxFlaky,operator:'≤',status:runs.length<2?'unknown':flaky.length<=config.maxFlaky?'pass':'fail'},{name:'Open critical defects',actual:latest.criticalDefects,threshold:config.maxCriticalDefects,operator:'≤',status:latest.criticalDefects===null?'unknown':latest.criticalDefects<=config.maxCriticalDefects?'pass':'fail'}];
 return {runs,latest:{...latest,passed,failed,skipped,passRate,total:cases.length,cases},gates:config,flaky,riskCoverage,checks,decision:checks.some(c=>c.status==='fail')?'blocked':checks.some(c=>c.status==='unknown')?'insufficient evidence':'thresholds met'};
}
