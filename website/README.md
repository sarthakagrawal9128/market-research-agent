# Deploy the Fieldwork website

The Worker serves the interface and forwards signed-in research requests to n8n. This portable copy reads the webhook URL from the environment and omits the original owner’s editor link.

1. In n8n, configure the [workflow and credentials](../README.md#run-live-research). Generate a dedicated random secret for the inbound Header Auth credential. For example, use a password manager to generate 64 random characters. Keep both provider API keys in n8n.
2. Publish the workflow and copy the **Production URL** from **Private website**. Use the HTTPS URL with the `/webhook/` path.
3. Create a private ChatGPT Site with a Worker backend. Set `N8N_WEBHOOK_URL` to the production URL and store `FIELDWORK_ACCESS` as a server secret matching the inbound credential. The [configuration example](../.env.example) lists the names.
4. Inside this directory, create `.openai/hosting.json` with your new Site identity, for example `{"project_id":"YOUR_SITE_ID"}`. Leave static hosting disabled. The manifest is ignored by Git.
5. From this directory run `npm test` and `npm run build`. There are no runtime dependencies. Deploy the Worker bundle in `dist/` using your Site publishing tools. Keep access owner-only.
6. Sign in, search for a company, then verify the competitor list, comparison sources and **Download report** action. The three included snapshots are condensed examples. New searches call n8n.

## Authentication and troubleshooting

The server requires an authenticated identity supplied by trusted Sites ingress, same-origin JSON requests and a server-side webhook secret. Other hosting environments need equivalent authenticated ingress that strips untrusted identity headers. Never accept a visitor-supplied identity as proof of sign-in.

| Symptom | Check |
| --- | --- |
| Sign-in required | Sign in as an authorized Site user and reload. |
| Webhook unavailable | Confirm the production URL, published version and inbound Header Auth value. |
| Free quota exhausted | Wait for quota renewal. Check the provider dashboards before retrying. |
| Few or no verified rivals | Add an industry, country or official domain to identify the target. |
| Missing price | Read the vendor page for plan, country, seat count and billing period. |

Keep local manifests, API credentials, raw execution logs and browser history out of Git. Export a report before clearing site data if you want to keep it.
