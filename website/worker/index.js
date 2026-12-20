const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
export default { async fetch(req,env){
 const u=new URL(req.url)
 if(u.pathname==='/'&&req.method==='GET')return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'"}})
 if(u.pathname!='/research'||req.method!=='POST')return new Response('Not found',{status:404})
 const error=(message,status)=>Response.json({message},{status,headers})
 if(!env.FIELDWORK_ACCESS||!env.DB)return error('Live research is paused. Open a snapshot below.',503)
 if(Number(req.headers.get('content-length')||0)>1024)return error('Use a short public company name.',413)
 if(req.headers.get('Origin')!==u.origin||req.headers.get('Content-Type')!=='application/json')return error('Reopen Fieldwork to submit this request.',403)
 const reader=req.body?.getReader()
 if(!reader)return error('Enter a public company name.',400)
 let input
 try{
  let bytes=0,raw=''
  const decoder=new TextDecoder()
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   bytes+=value.byteLength
   if(bytes>1024){await reader.cancel();return error('Use a short public company name.',413)}
   raw+=decoder.decode(value,{stream:true})
  }
  input=JSON.parse(raw+decoder.decode())
 }catch{return error('Enter a public company name.',400)}
 const company=typeof input?.company==='string'?input.company.trim().replace(/^https?:\/\/(?:www\.)?/i,'').replace(/\/$/,'').replace(/\s+/g,' '):''
 if(typeof company!=='string'||!/^([\p{L}\d][\p{L}\d &.,+’'()_-]{0,79})$/u.test(company))return error('Company, product or domain name, up to 80 characters.',400)
 let endpoint
 try{
  endpoint=new URL(env.N8N_WEBHOOK_URL)
  if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||!endpoint.pathname.includes('/webhook/'))throw Error()
 }catch{return error('Configure the production n8n webhook URL.',503)}
 // Atomically reserve before any provider call. Failed requests also count.
 const now=Math.floor(Date.now()/1000)
 const day=now-now%86400
 try{
  const slot=await env.DB.prepare(`INSERT OR IGNORE INTO research_slots (started)
   SELECT ?1 WHERE (SELECT COUNT(*) FROM research_slots)<200
   AND (SELECT COUNT(*) FROM research_slots WHERE started>=?2)<40
   AND NOT EXISTS (SELECT 1 FROM research_slots WHERE started>?1-60)`).bind(now,day).run()
  if(slot.meta?.changes!==1){
   const counts=await env.DB.prepare('SELECT count(*) AS total, sum(started>=?1) AS today, max(started) AS last FROM research_slots').bind(day).first()
   if(counts?.total>=200)return error('This demo has reached its free search limit. Explore the report snapshots below.',429)
   if(counts?.today>=40)return error('Today’s 40 shared searches have been used. Try after midnight UTC or open a snapshot.',429)
   return error('The cohort shares one live search per minute. Try again in '+Math.max(1,60-(now-(counts?.last||now)))+' seconds.',429)
  }
 }catch{return error('Live research is paused while the quota check is unavailable. Try a report snapshot.',503)}
 let r
 try{
  r=await fetch(endpoint,{method:'POST',headers:{'X-Fieldwork-Access':env.FIELDWORK_ACCESS,'Content-Type':'application/json'},body:JSON.stringify({company}),redirect:'manual'})
 }catch(e){
  console.error('Workflow transport',e.name)
  return error('The research service could not be reached. Try again shortly.',502)
 }
 if(!r.ok){
  console.error('Workflow HTTP status',r.status)
  return error(r.status===429?'The free research quota is temporarily full. Try again later.':'The workflow could not run (HTTP '+r.status+'). Try again shortly.',502)
 }
 const data=await r.json().catch(()=>null)
 if(data?.status==='unavailable')return error('The research providers are temporarily unavailable. Please try again later.',503)
 if(!data?.companies?.length||!data.output){
  console.error('Workflow response',r.status,r.headers.get('content-type'),Object.keys(data||{}).slice(0,8))
  return error('No competitors confirmed. Add a market or region, such as “Mercury (banking)”, and try again.',422)
 }
 const companies=data.companies.slice(0,3).map(c=>({
  company_name:c.company_name,reason:c.reason,discovery_source_url:c.discovery_source_url,
  pricing:{description:c.pricing?.description,source_url:c.pricing?.source_url},
  official_pages:c.official_pages,features:(c.features||[]).map(({name,source_url})=>({name,source_url})),
  positioning:{description:c.positioning?.description,source_url:c.positioning?.source_url},
  developments:(c.developments||[]).map(({headline,event_date,source_url})=>({headline,event_date,source_url})),limitations:c.limitations
 }))
 const json=JSON.stringify({target:data.target,summary:data.summary,output:data.output,companies,at:Date.now()})
 if(json.includes(env.FIELDWORK_ACCESS)||json.includes(env.N8N_WEBHOOK_URL)||/AIza[0-9A-Za-z_-]{30,}/.test(json))return error('The response was withheld for review.',502)
 return new Response(json,{headers:{...headers,'Content-Type':'application/json'}})
}}
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fieldwork · Competitor research</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#19182b;background:#fafafd;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}button,input,a{font:inherit;color:inherit}button,a{cursor:pointer}button{border:0;background:none}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #8266ed;outline-offset:3px}a{color:#5842c7;text-decoration:none}a:hover{text-decoration:underline}.wrap{width:min(1120px,91%);margin:auto}header{background:white;border-bottom:1px solid #e7e7f0}nav,.line,.brand,.run,form,.badge{display:flex;align-items:center}nav,.line{justify-content:space-between}nav{height:76px}.brand{padding:0;gap:10px;font-size:23px;font-weight:700;letter-spacing:-.9px}.brand svg{width:35px}nav a{font-size:14px;color:#514e67;font-weight:500}.badge{background:#ece8ff;color:#5141ad;border-radius:50%;font-weight:600;font-size:14px;width:36px;height:36px;justify-content:center}.line{gap:18px}.hero{margin:38px 0 42px;background:linear-gradient(117deg,#171933 0%,#272150 49%,#5543a2);border-radius:24px;color:white;position:relative;isolation:isolate;overflow:hidden;padding:53px 5% 49px}.art{position:absolute;inset:0;z-index:-1;width:100%;height:100%}.eyebrow{display:flex;align-items:center;gap:9px;font-size:12px;letter-spacing:1.8px;font-weight:600;text-transform:uppercase;color:#d4cbff}.eyebrow:before{content:'';width:20px;height:2px;background:#b3a4ff}h1{font-size:clamp(36px,4.25vw,59px);letter-spacing:-.055em;line-height:1.05;margin:18px 0 14px;font-weight:620}p{margin:0}.hero p{color:#e0def1;font-size:17px;max-width:520px}form{border-radius:14px;padding:7px 7px 7px 17px;background:#fff;gap:12px;max-width:641px;margin:30px 0 18px;box-shadow:0 10px 30px #110c372b}form:focus-within{box-shadow:0 0 0 3px #b3aaff}input{background:transparent;flex:1;min-width:0;border:none;color:#19182b;outline:none!important}input::placeholder{color:#747487}form svg{width:22px;stroke:#777489}.run,.solid{background:#6344db;color:white;font-weight:600;justify-content:center;gap:9px;padding:14px 22px;border-radius:10px;font-size:15px}.run:hover,.solid:hover{background:#4d33bf}.run:disabled{opacity:.75;cursor:wait}.suggest{display:flex;align-items:center;gap:8px;font-size:14px;color:#cdcbe2}.suggest button{color:white;padding:4px 13px;border-radius:18px;border:1px solid #ffffff47;background:#ffffff0a}.suggest button:hover{background:#ffffff24}.suggest span{margin-right:4px}.section{margin-bottom:20px}h2{font-size:25px;letter-spacing:-.75px;margin:0}small,.muted{color:#69677e;font-size:14px}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:19px}.card{background:white;border:1px solid #e3e3ed;border-radius:18px;padding:23px;text-align:left;box-shadow:0 3px 5px #16143503;transition:transform .18s,border-color .18s}.card:hover{transform:translateY(-3px);border-color:#afa1ee}.card .line{gap:10px}.card h3{font-size:22px;margin:20px 0 5px;letter-spacing:-.5px}.card p{font-size:15px;color:#5b5971;min-height:46px;overflow-wrap:anywhere}.card .bottom{margin-top:21px;border-top:1px solid #edecf2;padding-top:16px;font-size:14px;color:#5c43ca;font-weight:600}.logo{display:grid;place-items:center;width:48px;height:48px;border-radius:13px;background:#f7f7fc;font-weight:bold;font-size:24px}.logo svg{width:32px;height:32px}.tag{background:#f3f2f9;color:#625e7b;border-radius:6px;padding:4px 9px;font-size:13px;font-weight:500}footer{padding:25px 0 32px;margin-top:46px;border-top:1px solid #e4e4ed;font-size:14px;color:#64617a}.link{padding:0;color:#5b41c5;font-size:14px;font-weight:600}#status{font-size:15px;margin-top:16px;color:white;max-width:540px}#status:empty{display:none}#report{padding-top:32px}#report h1{font-size:44px;overflow-wrap:anywhere}.sheet{margin:20px 0;background:white;border:1px solid #e3e3ed;border-radius:17px;padding:26px}.sheet h3{font-size:23px;margin:0 0 12px}.sheet p{margin:10px 0;overflow-wrap:anywhere}.sheet a{font-weight:500}.facts{display:grid;grid-template-columns:135px 1fr;border-top:1px solid #edecf3;padding:14px 0 5px;gap:10px}.facts b{font-size:14px;color:#68657e}.facts p{margin:0 0 9px}.sheet summary{cursor:pointer;color:#5842c7}.memo{white-space:pre-line;line-height:1.65}.spin{border:2px solid #ffffff55;border-top-color:white;border-radius:50%;width:16px;height:16px;animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}[hidden]{display:none!important}
@media(max-width:900px){.cards{grid-template-columns:repeat(2,1fr)}.art{opacity:.55}.hero{margin-top:24px}.hero p{max-width:400px}}
@media(max-width:640px){nav{height:64px}.brand{font-size:20px}.brand svg{width:29px}.line{gap:10px}.hero{padding:32px 20px 26px;margin:19px 0 29px;border-radius:18px}.hero p{font-size:16px}.art{opacity:.32}form{display:grid;grid-template-columns:22px 1fr;gap:10px;padding:8px;margin:22px 0 16px}form svg{margin-left:5px}input{width:100%;padding:8px 0}.run{grid-column:span 2;padding:12px}.cards{grid-template-columns:1fr}.suggest{gap:5px}.suggest button{padding:4px 9px}.section small{display:none}.card p{min-height:0}.sheet{padding:18px}.facts{display:block}.facts p{margin-top:6px}.solid{font-size:14px;padding:11px}.section h2{font-size:22px}footer.line{flex-wrap:wrap}.badge{display:none}#report h1{font-size:35px}}
@media print{header,footer,.tools,button{display:none!important}.sheet{break-inside:avoid}body{background:white}}
</style></head><body><header><nav class="wrap"><button class="brand" id="home"><svg viewBox="0 0 36 36" fill="none"><rect width="36" height="36" rx="10" fill="#6444dd"/><path stroke="#fff" stroke-width="3.5" stroke-linejoin="round" d="M7 14 18 8l11 6-11 6zM7 20l11 6 11-6"/></svg>Fieldwork</button><div class="line"><a href="https://github.com/sarthakagrawal9128/market-research-agent" rel="noopener noreferrer" target="_blank">View on GitHub</a></div></nav></header>
<main class="wrap"><div id="dashboard"><section class="hero"><svg class="art" id="art" viewBox="0 0 1100 400" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"></svg><div class="eyebrow">Market intelligence</div><h1>Competitor research</h1><p>Compare pricing, product features and recent moves across three competitors, with links to the sources.</p><form id="search"><svg viewBox="0 0 24 24" fill="none" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input required maxlength="80" aria-label="Company or product" placeholder="Company, product or domain" autocomplete="off" id="company"><button class="run" id="run">Run research</button></form><div class="suggest"><span>Try</span><button>Notion</button><button>Slack</button><button>Asana</button></div><div id="status" role="status"></div><div style="font-size:14px;color:#f0edff;margin-top:16px;max-width:560px">Use public names only. Searches go to n8n, You.com and Gemini. Reports stay in this browser. Shared limit of one live search per minute and 40 per day.</div></section>
<div class="line section"><h2>Research library</h2><button class="link" id="clear" hidden>Clear saved reports</button></div><section class="cards" id="cards"></section></div><article id="report" hidden></article><footer class="line"><span>Fieldwork · Cohort demo</span><span>Powered by n8n, You.com and Gemini</span></footer></main><script>(${client.toString()})();</script></body></html>`
function client(){
const $=id=>document.getElementById(id),esc=x=>String(x??'').replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';')
let svg='<defs><linearGradient id="fade"><stop stop-color="white" stop-opacity="0" offset="0.35"/><stop stop-color="white" offset=".8"/></linearGradient><mask id="veil"><rect width="1100" height="400" fill="url(#fade)"/></mask><linearGradient id="sun" x2="0" y2="1"><stop stop-color="#f6caff"/><stop offset="1" stop-color="#b288fe"/></linearGradient></defs><g mask="url(#veil)"><circle cx="901" cy="165" r="98" fill="url(#sun)"/>'
for(let r=123;r<440;r+=44)svg+='<circle cx="901" cy="165" r="'+r+'" fill="none" stroke="#dfd5ff" opacity=".14"/>'
for(let i=0;i<87;i++)svg+='<circle cx="'+(490+i*179%610)+'" cy="'+(i*117%240)+'" r="'+(i%9===0?1.5:.8)+'" fill="#eeeaff" opacity=".65"/>'
for(let i=0;i<80;i++){
 const a=i/79;let d='M 360 430'
 for(let x=360;x<1110;x+=5){
 const y=282+160*a-134*Math.exp(-Math.pow((x-762-210*a)/112,2))-96*Math.exp(-Math.pow((x-1105+300*a)/120,2))+30*Math.sin(x/74+a*9)+16*Math.sin(x/42+a*4)
 d+='L'+x+' '+y.toFixed(1)
 }
 svg+='<path d="'+d+'V440Z" fill="hsl('+(254-a*13)+' 54% '+(54-34*a)+'%)" stroke="#d5c9ff" stroke-opacity="'+(.82-a*.42)+'" stroke-width=".95"/>'
}
$('art').innerHTML=svg+'</g>'
const click=['ClickUp','Free Forever, Core, Business, MAX and Enterprise. Check current billing terms on the vendor FAQ.','https://clickup.com/faqs','ClickUp Brain² AI layer','https://clickup.com/ai-llm-info-page']
const samples=[
 ['Notion',[
 ['Airtable','Free, Team, Business and Enterprise Scale plans.','https://airtable.com/pricing','No-code application building and AI workflows','https://www.airtable.com/'],
 ['Atlassian Confluence','Exact price unverified. Check Atlassian’s plan calculator.','https://www.atlassian.com/software/confluence/pricing','Team wikis and knowledge management','https://www.atlassian.com/software/confluence/use-cases/wiki'],click]],
 ['Slack',[
 ['Microsoft Teams','Exact price unverified. Compare the business options directly.','https://www.microsoft.com/en-us/microsoft-teams/compare-microsoft-teams-business-options'],
 ['Mattermost','Commercial subscriptions are annual. Exact amounts were unavailable.','https://docs.mattermost.com/administration-guide/manage/admin/self-hosted-billing.html','Secure messaging and workflow automation','https://mattermost.com/platform/'],
 ['Rocket.Chat','Exact price unverified. See the plan guide.','https://docs.rocket.chat/docs/our-plans.md','On-premises, cloud and air-gapped deployments','https://docs.rocket.chat/docs/our-plans.md']]],
 ['Asana',[
 ['monday.com','Free, Basic, Standard, Pro and Enterprise tiers.','https://monday.com/blog/project-management/productivity-software/','Embedded AI assistants and agents','https://monday.com/w/ai-info'],click,
 ['Wrike','Free, Team and Business plans, with custom pricing on higher tiers.','https://www.wrike.com/price-vah/','AI agents and a visual automation builder','https://www.wrike.com/features/']]]].map(([target,rows])=>({target,sample:true,companies:rows.map(([company_name,description,source_url,name,url])=>({company_name,pricing:{description,source_url},features:name?[{name,source_url:url}]:[]}))}))
const icons={
Notion:'<path fill="white" stroke="#161623" stroke-width="2" d="M2 3 26 1 30 5V28L7 31 2 26Z"/><path stroke="#161623" fill="none" stroke-width="2" d="M2 3 7 8 30 5M7 8V30"/><text x="10" y="25" font-size="21" font-family="Georgia" font-weight="bold">N</text>',
Slack:['#36c5f0','#2eb67d','#ecb22e','#e01e5a'].map((c,i)=>'<g fill="'+c+'" transform="rotate('+i*90+' 16 16)"><rect x="1" y="9" width="14" height="6.5" rx="3.25"/><path d="M15 7H12a3.25 3.25 0 1 1 3-3Z"/></g>').join(''),
Asana:'<g fill="#f45a6b"><circle cx="16" cy="9" r="6.8"/><circle cx="8" cy="23" r="6.8"/><circle cx="24" cy="23" r="6.8"/></g>'}
let saved=[]
try{saved=JSON.parse(localStorage.getItem('fieldwork.v2')||'[]')}catch{}
const link=(url,label)=>/^https:\/\/[^\s<>]+$/i.test(url||'')?'<a target="_blank" rel="noreferrer noopener" href="'+esc(url)+'">'+esc(label)+'</a>':esc(label)
function library(){
 const cards=$('cards');cards.replaceChildren();$('clear').hidden=!saved.length
 for(const r of [...saved,...samples]){
 const card=document.createElement('button');card.className='card'
 const symbol=Object.hasOwn(icons,r.target)?'<svg viewBox="0 0 32 32">'+icons[r.target]+'</svg>':esc(r.target[0].toUpperCase())
 card.innerHTML='<div class="line"><span class="logo">'+symbol+'</span><span class="tag">'+(r.sample?'Test snapshot':new Date(r.at).toLocaleDateString())+'</span></div><h3>'+esc(r.target)+'</h3><p>'+r.companies.map(c=>esc(c.company_name)).join(' · ')+'</p><div class="line bottom"><span>View report</span><small>'+r.companies.length+(r.companies.length===1?' competitor':' competitors')+'</small></div>'
 card.onclick=()=>show(r);cards.append(card)
 }
}
const facts=(k,v)=>'<div class="facts"><b>'+k+'</b><div>'+v+'</div></div>',para=v=>'<p>'+v+'</p>'
function show(r){
 $('dashboard').hidden=true;$('report').hidden=false
 let body='<div class="line tools"><button id="back" class="link">Research library</button><div class="line"><button class="link" id="print">Print</button><button id="fresh" class="solid">New research</button></div></div><h1>'+esc(r.target)+'</h1><p class="muted">'+(r.sample?'Test snapshot · Condensed from the December 2026 n8n run. Run new research for a full report.':esc(new Date(r.at).toLocaleString())+' · '+r.companies.length+' of 3 competitors · Draft for human review')+'</p>'
 if(r.companies.length<3)body+='<p class="sheet">Only '+r.companies.length+' of 3 competitors could be confirmed. Add a country or industry to the company name to narrow the search.</p>'
 if(!r.sample)body+='<section class="sheet"><div class="line"><h2>Strategy notes</h2><button id="save" class="link">Download report</button></div><p class="memo">'+esc(String(r.summary||'').replace(/\*\*|^#+ /gm,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1'))+'</p></section>'
 for(const c of r.companies){
 const p=c.pricing||{},url=p.source_url||c.official_pages?.[0]
 body+='<section class="sheet"><h3>'+esc(c.company_name)+'</h3>'+(c.reason?facts('Why they compete',para(esc(c.reason))+(c.discovery_source_url?para(link(c.discovery_source_url,'Comparison source')):'')):'')+facts('Pricing',para(esc(p.description||'Unverified'))+(url?para(link(url,'Check vendor pricing')):''))+facts('Features',para(c.features.map(f=>link(f.source_url,f.name)).join(' · ')||'Unverified'))
 if(!r.sample){
 body+=facts('Positioning',para(link(c.positioning?.source_url,c.positioning?.description||'Unverified')))+facts('Recent updates',(c.developments||[]).map(d=>para(link(d.source_url,d.headline)+' <small>'+esc(d.event_date==='unknown'?'Date unverified':d.event_date)+'</small>')).join('')||'No matching update verified')
 if(c.limitations?.length)body+='<details><summary>Evidence gaps</summary>'+c.limitations.map(t=>para(esc(t))).join('')+'</details>'
 }
 body+='</section>'
 }
 $('report').innerHTML=body;$('back').onclick=home;$('print').onclick=()=>window.print();$('fresh').onclick=()=>{home();$('company').value=r.target;$('company').focus()}
 if($('save'))$('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([r.output],{type:'text/markdown'}));a.download=r.target+' research.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 window.scrollTo(0,0)
}
function home(){$('report').hidden=true;$('dashboard').hidden=false;window.scrollTo(0,0)}
$('home').onclick=home
$('clear').onclick=()=>{if(confirm('Remove all saved reports from this browser?')){localStorage.removeItem('fieldwork.v2');saved=[];$('report').replaceChildren();library()}}
document.querySelectorAll('.suggest button').forEach(b=>b.onclick=()=>{$('company').value=b.textContent;$('company').focus()})
$('search').onsubmit=async e=>{
 e.preventDefault();const name=$('company').value.trim();if(!name||$('run').disabled)return
 const run=$('run'),status=$('status');run.disabled=true;run.innerHTML='<span class="spin"></span>Researching'
 const start=Date.now(),update=()=>status.textContent='Researching '+name+' · '+Math.round((Date.now()-start)/1000)+'s elapsed. Keep this tab open.'
 update();const timer=setInterval(update,1000)
 try{
 const res=await fetch('/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({company:name})})
 const data=await res.json().catch(()=>({message:'The site could not connect. Refresh and check your sign-in.'}))
 if(!res.ok||!data.companies?.length)throw Error(data.message||'No results returned. Try a more specific name.')
 saved=[data,...saved].slice(0,20);status.textContent=''
 try{localStorage.setItem('fieldwork.v2',JSON.stringify(saved))}catch{status.textContent='Browser storage unavailable. Download your report to keep it.'}
 library();show(data)
 }catch(err){status.textContent=err.message}finally{clearInterval(timer);run.disabled=false;run.textContent='Run research'}
}
library()
}
