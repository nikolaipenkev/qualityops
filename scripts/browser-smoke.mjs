import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {openStore,ingest} from '../src/store.js';
import {application} from '../src/server.js';
import {fileURLToPath} from 'node:url';
const db=openStore(':memory:');
for(const status of ['passed','failed'])ingest(db,{label:`Smoke ${status}`,criticalDefects:status==='failed'?1:0,tests:[{id:'payment-retry',title:'Payment retry',status,risk:'Payments'}]});
const server=application(db);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
let browser;try{
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByText('Quality gates blocked',{exact:true}).waitFor();await page.getByRole('button',{name:'Import report'}).click();await page.locator('#file').setInputFiles(fileURLToPath(new URL('../examples/report.json',import.meta.url)));await page.getByRole('button',{name:'Import',exact:true}).click();await page.getByText('Imported 3 cases into Example release smoke.').waitFor();await page.getByRole('button',{name:'Configure'}).click();await page.locator('#minPassRate').fill('40');await page.locator('#maxFlaky').fill('10');await page.getByRole('button',{name:'Save thresholds'}).click();await page.getByText('Quality gate thresholds updated.').waitFor();await page.getByText('Configured thresholds met',{exact:true}).waitFor();const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export summary'}).click()]);assert.equal(download.suggestedFilename(),'qualityops-summary.json');await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);console.log('Browser smoke checks passed: dashboard, import, configurable gates, export and responsive viewport.');
}finally{await browser?.close();await new Promise(r=>server.close(r));db.close()}
