import {test} from 'node:test'
import assert from 'node:assert/strict'
import app from './worker/index.js'

const origin='https://private.example'
const env={N8N_WEBHOOK_URL:'https://workflow.example/webhook/test',FIELDWORK_ACCESS:'fixture-value'}
function search(company,headers={},config=env){
 return app.fetch(new Request(origin+'/research',{method:'POST',headers:{
  Origin:origin,'Content-Type':'application/json','oai-authenticated-user-id':'fixture',...headers
 },body:JSON.stringify({company})}),config)
}

test('browser code parses and contains no site access value',async()=>{
 const html=await (await app.fetch(new Request(origin),env)).text()
 assert.match(html,/Run research/)
 assert.ok(!html.includes(env.FIELDWORK_ACCESS)&&!html.includes(env.N8N_WEBHOOK_URL))
 new Function(html.split('<script>')[1].split('</script>')[0])
})
test('rejects anonymous, cross-origin and malformed requests',async()=>{
 assert.equal((await search('IKEA',{'oai-authenticated-user-id':''})).status,403)
 assert.equal((await search('IKEA',{Origin:'https://other.example'})).status,403)
 assert.equal((await search('<bad>')).status,400)
 assert.equal((await search('IKEA',{},{...env,N8N_WEBHOOK_URL:'http://example.org/webhook/x'})).status,503)
})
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
 status='unavailable'
 assert.equal((await search('Example')).status,503)
})
