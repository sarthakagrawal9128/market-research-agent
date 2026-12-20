# Fieldwork · Competitor research agent

Enter a company, product, or domain and get a draft comparison of up to three competitors. Fieldwork pairs a 26-node n8n workflow with a public cohort demo. Each report explains why the companies compete, links to supporting sources, and flags missing pricing or product evidence.

**[Try Fieldwork](https://fieldwork-research-sarthak.branchingpeacock256.chatgpt.site)** · **[Import the n8n workflow](workflows/market-research-agent.json)** · **[Review live test results](examples/live-tests.md)** · **[Set up the website](website/README.md)**

## Video demo

**[Watch the 3-minute 59-second walkthrough](https://sarthakagrawal9128.github.io/market-research-agent/)** · [Download the MP4](https://github.com/sarthakagrawal9128/market-research-agent/raw/refs/heads/main/docs/Fieldwork-Demo.mp4)

Follow a live Notion search through the n8n workflow, inspect the sources and see how the report flags missing pricing. At 2:40, an offline test shows what happens when two tools fail. At 3:11, I explain how I used Codex to build and test Fieldwork. English captions are available in the player.

## API keys for your own installation

**Bring your own You.com and Google Gemini API keys.** Create both credentials in your own n8n account and [connect them to the workflow](#run-live-research). A fork includes no working keys or access to the hosted backend. For a website deployment, generate a separate webhook secret and keep it on the server. Never paste secrets into the workflow JSON, browser code, GitHub or screenshots.

The hosted demo needs no login or personal keys. Open a saved example to use zero live credits. Each new search draws from the owner’s shared, limited allowance. For free-only use on your own installation, leave billing and automatic top-ups disabled and check provider limits before publishing.

## Try it without API keys

1. Run `python3 tests/demo.py > fieldwork-demo.json` from the repository root.
2. In a new n8n workflow, choose **Import JSON** and select the generated file.
3. Click **Execute workflow** and open **Human Review - Final Output**.

The demo uses fictional companies and simulated responses. It intentionally fails the news search and final synthesis. The report should still contain Pebble, Folio and Atlas, reject Folio’s unsupported price, and ask for human review. No provider calls are made.

## How research works

```mermaid
flowchart TD
    A[Chat or authenticated website] --> B[Normalize the company name]
    B --> C[Combine two You.com searches]
    C --> D[Gemini ranks up to eight candidates]
    D --> E{Evidence for direct rivals?}
    E -->|No| F[Ask for company context or flag provider failure]
    E -->|Yes| G[Select up to three distinct vendors]
    G --> H[Search vendor pricing, features and recent news]
    H --> I[Filter domains and namesakes]
    I --> J[Triage, extract and verify citations]
    J -->|Next rival| H
    J -->|Done| K[Compile the current run and write strategy notes]
    K --> L[Return a draft for human review]
```

Each run has its own identifier. Discovery checks retrieved text for candidate names and removes duplicate vendors. Product and pricing claims must cite a result on the selected vendor domain. The workflow also checks numbers in pricing descriptions against the cited text. These checks cannot guarantee the domain is correct or that the price applies to the right region, billing period and plan. Review the linked sources before making decisions.

## Run live research

Import [the production export](workflows/market-research-agent.json) into a new n8n workflow. The export is inactive and contains no account credentials. Configure these in n8n’s credential manager.

| Credential | Configuration | Where to use it |
| --- | --- | --- |
| You.com | [Create a search key](https://you.com/platform). Use Header Auth with header `X-API-Key`. Restrict requests to `ydc-index.io`. | All five You.com HTTP nodes |
| Gemini | [Create a key in Google AI Studio](https://aistudio.google.com/api-keys) for a Free tier project. Select a model available to your project. The tested model was `gemini-3.1-flash-lite`. | All four Gemini model nodes |
| Website | Separate Header Auth with name `X-Fieldwork-Access` and a new random value shared only with your site server. | Private website trigger only |

For chat-only use, remove the **Private website** trigger from your imported copy. Keep the chat private, open **Chat** in the n8n editor, and enter `Notion`. Check the report, source links and any verification gaps. If a name is ambiguous, add its market or country.

For website use, configure the separate inbound credential before publishing. Follow the [website setup guide](website/README.md). The public demo accepts anonymous searches. Requests to n8n still require a dedicated server credential. Forks need their own hosting and provider accounts.

## Costs and privacy

A complete three-rival run normally makes 11 search requests and 8 model calls before retries. Provider quotas and n8n Cloud trial limits apply. Keep billing and automatic top-up disabled if using free allowances only. Self-hosted n8n Community Edition is an alternative after the Cloud trial.

Use public company names. Queries go to You.com and research evidence goes to Gemini. The export disables saving execution data on success, failure and manual runs. The public demo permits one live search per minute, 40 per UTC day and 200 in total across all visitors. Attempts count even if a provider fails. The server stores reservation times, while the web app retains up to 20 recent reports in browser storage. Clear saved reports before leaving a shared computer. The final review is a warning for the reader. There is no automatic external publication, email or CRM write.

## Verify a change

Use Python 3.12 and Node.js 22.14 or newer with the built-in SQLite module. The tests use standard libraries and simulated data.

```sh
# Stage intended changes first. The credential check scans the Git index.
python3 -m unittest discover -s tests -v
node --test website/tests.mjs
```

See [the test fixtures](tests/) for source filtering, partial failures, duplicate candidates and cross-run isolation. The [report template](examples/sample-output-template.md) shows a suggested review structure.
