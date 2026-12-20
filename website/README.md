# Deploy the Fieldwork website

**Use your own credentials.** Add your own You.com and Gemini API keys directly in n8n. Generate a separate webhook secret for your deployment. Keep the example file unchanged and never commit a populated configuration or put keys in browser code.

The Worker serves the interface and forwards rate-limited research requests to n8n. This portable copy reads the webhook URL from the environment and keeps the n8n endpoint and access credential on the server.

1. In n8n, configure the [workflow and credentials](../README.md#run-live-research). Generate a dedicated random secret for the inbound Header Auth credential. For example, use a password manager to generate 64 random characters. Keep both provider API keys in n8n.
2. Publish the workflow and copy the **Production URL** from **Private website**. Use the HTTPS URL with the `/webhook/` path.
3. Start with a private ChatGPT Site with a Worker backend. Set `N8N_WEBHOOK_URL` to the production URL and store `FIELDWORK_ACCESS` as a server secret matching the inbound credential. The [configuration example](../.env.example) lists the names.
4. Inside this directory, create `.openai/hosting.json` with your new Site identity, for example `{"project_id":"YOUR_SITE_ID","d1":"DB"}`. Leave static hosting disabled. The manifest is ignored by Git.
5. From this directory run `npm test` and `npm run build`. There are no runtime dependencies. Deploy the Worker bundle in `dist/` using your Site publishing tools. The package includes the D1 migration in `drizzle/`. Verify the quota table and both server settings before selecting public access.
6. Open a signed-out session, search for a company, then verify the competitor list, comparison sources and **Download report** action. The three included snapshots are condensed examples. New searches call n8n.

## Authentication and troubleshooting

The public page accepts same-origin JSON requests without a login. A single atomic SQLite statement reserves a slot before the Worker can call the authenticated webhook. D1 stores timestamps only. All visitors share a 60-second cooldown, 40 starts per UTC day and 200 starts over the life of the database. Failed requests consume their reserved slots. Keep the same database across deployments. If the quota check fails, the app pauses live research. Snapshots are static and do not consume provider credits.

Public users can exhaust the shared quota. Keep provider billing disabled and do not expose the n8n editor, webhook credential or provider keys. If a free trial ends, the site can still display the included examples, but live requests require a working backend.

| Symptom | Check |
| --- | --- |
| Sign-in required | Verify the Site audience and deployment version. |
| Webhook unavailable | Confirm the production URL, published version and inbound Header Auth value. |
| Free quota exhausted | Wait for quota renewal. Check the provider dashboards before retrying. |
| Few or no verified rivals | Add an industry, country or official domain to identify the target. |
| Missing price | Read the vendor page for plan, country, seat count and billing period. |

Keep local manifests, API credentials, raw execution logs and browser history out of Git. Export a report before clearing site data if you want to keep it.
