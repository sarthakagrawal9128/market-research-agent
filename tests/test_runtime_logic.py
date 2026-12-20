"""Offline behavioral checks for n8n Code nodes via Node.js mocks (no API keys)."""
import json
import pathlib
import subprocess
import unittest

ROOT=pathlib.Path(__file__).resolve().parents[1]
WF=json.loads((ROOT/'workflows'/'market-research-agent.json').read_text())
SCRIPTS={n['name']:n['parameters']['jsCode'] for n in WF['nodes'] if n['type']=='n8n-nodes-base.code'}

def run(name, input_json, refs, all_items=None):
    js=r'''
      const cfg=JSON.parse(process.argv[1]);
      const $input={first:()=>({json:cfg.input}),all:()=>cfg.items.map(i=>({json:i}))};
      const $=(name)=>{
        if(!(name in cfg.refs))throw Error('Mock missing node: '+name);
        const obj={json:cfg.refs[name]};
        return {first:()=>obj,get item(){return obj;}};
      };
      const result=(new Function('$input','$',cfg.script))($input,$);
      process.stdout.write(JSON.stringify(result));
    '''
    payload={'script':SCRIPTS[name],'input':input_json,'refs':refs,'items':all_items or [input_json]}
    r=subprocess.run(['node','-e',js,json.dumps(payload)],capture_output=True,text=True,timeout=5)
    if r.returncode: raise AssertionError(r.stderr)
    return json.loads(r.stdout)

class RuntimeLogicTests(unittest.TestCase):
    def test_discovery_filters_missing_evidence_and_duplicate(self):
        state={'company_name':'Target','run_id':'run_test','requested_at':'2026-12-19T00:00:00Z'}
        source={'results':{'web':[{'url':'https://example.org/article-a','title':'First'},{'url':'https://example.org/article-b'}]}}
        ai={'competitors':[
            {'name':'First','website':'https://first.org','reason':'Overlap','evidence_url':'https://example.org/article-a'},
            {'name':'Second','website':'https://second.org','reason':'Overlap','evidence_url':'https://fabricated.example/article'},
            {'name':'First','website':'https://first.org','reason':'Overlap','evidence_url':'https://example.org/article-a'},
            {'name':'Third','website':'http://localhost','reason':'Overlap','evidence_url':'https://example.org/article-b'}]}
        out=run('Orchestrator - Validate & Delegate',{'response':json.dumps(ai)},
                {'Combine discovery sources':{'sources':source['results']['web']},'Normalize Request':state})
        self.assertEqual(len(out),1)
        self.assertEqual(out[0]['json']['competitor_name'],'First')
        self.assertEqual(out[0]['json']['run_id'],'run_test')

    def test_evidence_gate_rejects_fabricated_pricing_and_news(self):
        competitor={'competitor_name':'First','website':'https://first.org','reason':'overlap',
                    'target_company':'Target','run_id':'run_test','market':'category',
                    'discovery_source_url':'https://example.org/discovery'}
        product={'results':{'web':[{'url':'https://first.org/pricing','description':'Features'}]}}
        news={'results':{'web':[{'url':'https://publication.org/news','page_age':'2026-12-18T10:00:00Z'}]}}
        ai={'pricing':{'description':'$999','source_url':'https://made-up.org/pricing'},
            'features':[{'name':'Good feature','source_url':'https://first.org/pricing'},
                        {'name':'Made up','source_url':'https://made-up.org/pricing'}],
            'recent_news':[{'headline':'Actual reported','event_date':'unknown','source_url':'https://publication.org/news'},
                           {'headline':'Fabricated','source_url':'https://made-up.org/news'}],
            'positioning':{'description':'Position','source_url':'https://first.org/pricing'}}
        out=run('Orchestrator - Verify Evidence',{'response':json.dumps(ai)},{
             'Loop Competitors':competitor,'Match vendor and product':{'product':product['results']['web'],'news':news['results']['web']}})
        row=out[0]['json']
        self.assertFalse(row['pricing']['verified_by_source'])
        self.assertEqual(row['pricing']['description'],'Not verified from sources')
        self.assertEqual(len(row['features']),1)
        self.assertEqual(len(row['developments']),1)
        self.assertEqual(row['developments'][0]['published_date'],'2026-12-18T10:00:00Z')
        self.assertEqual(row['run_id'],'run_test')

    def test_run_aggregation_excludes_unrelated_runs(self):
        ctx={'company_name':'Target','run_id':'run_test','requested_at':'2026-12-19'}
        rows=[{'run_id':'run_test','company_name':'First','source_urls':['https://first.org'], 'limitations':[]},
              {'run_id':'run_different','company_name':'Other','source_urls':['https://other.org'],'limitations':[]}]
        out=run('Orchestrator - Gather Run State',{}, {'Normalize Request':ctx}, rows)
        r=out[0]['json']
        self.assertEqual(r['competitors_completed'],1)
        self.assertEqual(r['source_urls'],['https://first.org'])

    def test_final_review_gate_strips_unknown_link(self):
        ctx={'target_company':'Target','run_id':'run_test','competitors_completed':1,
             'competitors_requested':3,'source_urls':['https://valid.org'], 'issues':['Pricing unknown']}
        md='Report source https://valid.org and fabricated https://fabricated.org'
        r=run('Human Review - Final Output',{'response':md},{'Orchestrator - Gather Run State':ctx})[0]['json']
        self.assertNotIn('https://fabricated.org',r['output'])
        self.assertIn('https://valid.org',r['output'])
        self.assertTrue(r['review_required'])

if __name__=='__main__':unittest.main()

class SourceTests(unittest.TestCase):
    def test_reject_namesakes_and_spoof_domains(self):
        def results(*rows):return {'results':{'web':list(rows)}}
        pricing={'url':'https://www.atlassian.com/software/confluence/pricing','title':'Confluence Standard pricing'}
        refs={'Loop Competitors':{'domain':'atlassian.com','competitor_name':'Atlassian Confluence'},
              'You.com - Product Evidence':results(pricing,{'url':'https://atlassian.com.example.org/pricing'}),
              'You.com - Official Features':results({'url':'https://community.atlassian.com/post'})}
        news=results({'url':'https://news.org/1','title':'Confluence Financial Partners software'},
                     {'url':'https://news.org/2','title':'Atlassian Confluence update'})
        r=run('Match vendor and product',news,refs)[0]['json']
        self.assertEqual([v['url'] for v in r['product']],[pricing['url']])
        self.assertEqual([v['url'] for v in r['news']],['https://news.org/2'])

class BroaderDiscovery(unittest.TestCase):
    def test_replacements_cross_sector_and_accent(self):
        first={'error':'timeout'}
        more={'results':{'web':[{'title':'Shoe rivals','url':'https://news.org/rivals','description':'Nike, Adidas, Puma and Hóka'}]}}
        merged=run('Combine discovery sources',more,{'You.com - Discover Competitors':first})[0]['json']
        rivals=[{'name':name,'website':'https://'+host+'.com','source_id':1} for name,host in [('Nike','nike'),('Missing','bogus'),('Adidas','adidas'),('Adidas','other'),('Puma','puma'),('Hoka','hoka')]]
        result=run('Orchestrator - Validate & Delegate',{'text':json.dumps({'competitors':rivals})},{'Normalize Request':{'company_name':'Nike'},'Combine discovery sources':merged})
        self.assertEqual([r['json']['competitor_name'] for r in result],['Adidas','Puma','Hoka'])
    def test_unknown_target(self):
        out=run('Orchestrator - Validate & Delegate',{'text':'{"competitors":[]}'},{'Normalize Request':{'company_name':'Zzzz'},'Combine discovery sources':{'sources':[]}})
        self.assertEqual(out[0]['json']['status'],'clarify')
