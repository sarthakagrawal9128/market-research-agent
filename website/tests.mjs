import {test} from 'node:test'
import assert from 'node:assert/strict'
import app from './worker/index.js'

import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
const origin='https://public.example'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync(new URL('./drizzle/0000_public_budget.sql',import.meta.url),'utf8'))
const DB={prepare(query){const stmt=sql.prepare(query);return {bind(...args){
 const params=Object.fromEntries(args.map((value,index)=>['?'+(index+1),value]))
 return {run:()=>({meta:stmt.run(params)}),first:()=>stmt.get(params)}
}}}}

const env={DB,N8N_WEBHOOK_URL:'https://workflow.example/webhook/test',FIELDWORK_ACCESS:'fixture-value'}
function search(company,headers={},config=env){
 return app.fetch(new Request(origin+'/research',{method:'POST',headers:{
  Origin:origin,'Content-Type':'application/json',...headers
 },body:JSON.stringify({company})}),config)
}

test('browser code parses and contains no site access value',async()=>{
 const html=await (await app.fetch(new Request(origin),env)).text()
 assert.match(html,/Run research/)
 assert.ok(!html.includes(env.FIELDWORK_ACCESS)&&!html.includes(env.N8N_WEBHOOK_URL))
 new Function(html.split('<script>')[1].split('</script>')[0])
})
test('rejects missing quota binding, cross-origin and malformed requests',async()=>{
 assert.equal((await search('IKEA',{},{...env,DB:null})).status,503)
 assert.equal((await search('IKEA',{Origin:'https://other.example'})).status,403)
 assert.equal((await search('<bad>')).status,400)
 assert.equal((await search('IKEA',{},{...env,N8N_WEBHOOK_URL:'http://example.org/webhook/x'})).status,503)
})
test.beforeEach(()=>sql.exec('DELETE FROM research_slots'))
test('sends a normalized name to the authenticated production webhook',async t=>{
 let request
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  request={url:String(url),...options}
  return Response.json({target:'notion.com',companies:[{company_name:'Example'}],output:'Draft',internal:'omit'})
 })
 const response=await search('https://www.notion.com/')
 assert.equal(response.status,200)
 assert.equal(request.url,env.N8N_WEBHOOK_URL)
 assert.equal(request.headers['X-Fieldwork-Access'],env.FIELDWORK_ACCESS)
 assert.equal(request.redirect,'manual')
 assert.deepEqual(JSON.parse(request.body),{company:'notion.com'})
 assert.equal((await response.json()).internal,undefined)
})
test('distinguishes an ambiguous name from an unavailable provider',async t=>{
 let status='clarify'
 t.mock.method(globalThis,'fetch',async()=>Response.json({status,companies:[]}))
 assert.equal((await search('Example')).status,422)
 sql.exec('DELETE FROM research_slots')
 status='unavailable'
 assert.equal((await search('Example')).status,503)
})
test('atomic reservation permits only one call per minute',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({target:'IKEA',companies:[{}],output:'Draft'}))
 const results=await Promise.all([search('IKEA'),search('Canva')])
 assert.deepEqual(results.map(r=>r.status).sort(),[200,429])
 assert.equal(mock.mock.callCount(),1)
})
test('daily and lifetime limits stop upstream usage',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error()})
 const add=sql.prepare('INSERT INTO research_slots VALUES (?)')
 const now=Math.floor(Date.now()/1000)
 for(let i=0;i<40;i++)add.run(now-now%86400+i)
 assert.match((await (await search('IKEA')).json()).message,/midnight/)
 for(let i=0;i<160;i++)add.run(i)
 assert.match((await (await search('IKEA')).json()).message,/free search limit/)
 assert.equal(mock.mock.callCount(),0)
})
test('withholds a reflected service credential',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({companies:[{}],output:env.FIELDWORK_ACCESS}))
 const response=await search('IKEA')
 assert.equal(response.status,502)
 assert.ok(!(await response.text()).includes(env.FIELDWORK_ACCESS))
})
