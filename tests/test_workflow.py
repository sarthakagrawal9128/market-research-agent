import json
import pathlib
import re
import unittest

ROOT=pathlib.Path(__file__).resolve().parents[1]
WF=json.loads((ROOT/'workflows'/'market-research-agent.json').read_text())
N={n['name']:n for n in WF['nodes']}

class WorkflowTests(unittest.TestCase):
    def test_json_structure(self):
        self.assertTrue(WF['name'])
        self.assertEqual(len(N),len(WF['nodes']))
        self.assertEqual(len({n['id'] for n in WF['nodes']}),len(N))
        for parent,conn in WF['connections'].items():
            self.assertIn(parent,N)
            for typ,outputs in conn.items():
                for links in outputs:
                    for link in links:
                        self.assertIn(link['node'],N)
                        self.assertEqual(typ,link['type'])

    def test_project_agents_and_trigger(self):
        for name in ['Chat Trigger','Agent 1 - Competitor Discovery','Agent 2 - Research Triage',
                     'Agent 3 - Structured Analysis','Orchestrator - Validate & Delegate',
                     'Orchestrator - Gather Run State','Orchestrator - Synthesize Report','Human Review - Final Output']:
            self.assertIn(name,N)
        self.assertEqual(len([x for x in N if x.startswith('Gemini -')]),4)

    def test_search_uses_live_you_com_and_secure_credentials(self):
        http=[n for n in WF['nodes'] if n['type']=='n8n-nodes-base.httpRequest']
        self.assertEqual(len(http),5)
        for node in http:
            p=node['parameters']
            self.assertEqual(p['url'],'https://ydc-index.io/v1/search')
            self.assertEqual(p['method'],'POST')
            self.assertEqual(p['authentication'],'genericCredentialType')
            self.assertEqual(p['genericAuthType'],'httpHeaderAuth')
            self.assertTrue(p['sendBody'])
            self.assertEqual(p['specifyBody'],'json')
            self.assertIn('highlights',p['jsonBody'])
            self.assertEqual(p['jsonBody'].count('}}'),1)
            self.assertTrue(node['retryOnFail'])
        data=json.dumps(WF)
        self.assertNotIn('serpapi.com',data.lower())
        self.assertNotIn('YOUR_SERPAPI_KEY',data)
        self.assertNotIn('api_key=',data)
        for node in WF['nodes']:
            self.assertNotIn('credentials',node)
            self.assertNotIn('webhookId',node)
        self.assertNotIn('instanceId',data)

    def test_loop_wiring(self):
        self.assertEqual(N["Rate Limit Pause"]["parameters"]["resume"],"timeInterval")
        outputs=WF['connections']['Loop Competitors']['main']
        self.assertEqual(outputs[0][0]['node'],'Orchestrator - Gather Run State')
        self.assertEqual(outputs[1][0]['node'],'You.com - Product Evidence')
        self.assertEqual(WF['connections']['Rate Limit Pause']['main'][0][0]['node'],'Loop Competitors')
        self.assertEqual(N['Loop Competitors']['parameters']['batchSize'],1)

    def test_run_isolation_and_review(self):
        self.assertIn('run_id',N['Normalize Request']['parameters']['jsCode'])
        self.assertIn('run_id===state.run_id',N['Orchestrator - Gather Run State']['parameters']['jsCode'])
        self.assertIn('review_required:true',N['Human Review - Final Output']['parameters']['jsCode'])
        self.assertIn('Not verified',N['Orchestrator - Verify Evidence']['parameters']['jsCode'])
        self.assertNotIn('news 2026',json.dumps(WF))
        self.assertNotIn('Google Sheets',json.dumps(WF))

    def test_evidence_and_date_tracking(self):
        script=N['Orchestrator - Verify Evidence']['parameters']['jsCode']
        for value in ('prodURLs.has','newsURLs.has','page_age','event_date','limitations'):
            self.assertIn(value,script)
        self.assertIn('date',N['Agent 3 - Structured Analysis']['parameters']['text'])
        self.assertIn('untrusted',N['Agent 3 - Structured Analysis']['parameters']['text'].lower())

if __name__=='__main__': unittest.main()
