"""Produce a separate n8n test workflow with fictional inputs and no network calls."""
import json,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
w=json.loads((root/'workflows/market-research-agent.json').read_text())
w.update(id='MarketFixture001',name='Offline check - fictional research')
w['nodes']=[n for n in w['nodes'] if not n['name'].startswith('Gemini') and n['name']!='Private website']
rivals=[dict(name=x,website='https://'+x.lower()+'.org',evidence_url='https://example.org/list') for x in ['Pebble','Folio','Atlas']]
for n in w['nodes']:
 name=n['name']
 if name=='Chat Trigger':n.update(type='n8n-nodes-base.manualTrigger',typeVersion=1,parameters={})
 elif name=='Normalize Request':n['parameters']['jsCode']=n['parameters']['jsCode'].replace('$input.first().json',"{chatInput:'Paperdesk'}")
 elif name=='Rate Limit Pause':n['parameters']['amount']=1
 elif name.startswith(('You.com','Agent ','Orchestrator - Synthesize')):
  expr={
   'You.com - Additional alternatives':"{results:{web:[]}}",
   'You.com - Discover Competitors':"{results:{web:[{url:'https://example.org/list',title:'Pebble Folio Atlas'}]}}",
   'Agent 1 - Competitor Discovery':json.dumps({'text':json.dumps({'competitors':rivals})}),
   'You.com - Product Evidence':"{results:{web:[{url:$('Loop Competitors').item.json.website+'/pricing',description:'$5 monthly'}]}}",
   'You.com - Official Features':"{results:{web:[]}}",
   'You.com - Recent News':"{error:'simulated failure'}",
   'Agent 2 - Research Triage':"{text:'{}'}",
   'Agent 3 - Structured Analysis':"{text:JSON.stringify({pricing:{source_url:$('Loop Competitors').item.json.website+'/pricing',description:$runIndex===1?'$999':'$5 monthly'}})}",
   'Orchestrator - Synthesize Report':"{error:'simulated failure'}"}[name]
  n.update(type='n8n-nodes-base.code',typeVersion=2,parameters={'jsCode':'return [{json:'+expr+'}]'})
w['connections']={k:v for k,v in w['connections'].items() if not k.startswith('Gemini') and k!='Private website'}
print(json.dumps(w))
