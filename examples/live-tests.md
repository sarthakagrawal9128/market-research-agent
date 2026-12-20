# Live test results

These are summaries of observed runs. Rankings and pricing can change as search results change. They demonstrate workflow behavior and do not constitute independently verified market rankings.

| Target | Where tested | Rivals returned |
| --- | --- | --- |
| Notion | Fieldwork v3 website | ClickUp, Coda, Airtable |
| Tata Motors | Fieldwork v3 website | Maruti Suzuki, Mahindra & Mahindra, Hyundai Motor Company |
| IKEA | n8n v3 editor | Wayfair, JYSK, Ashley Furniture |
| Canva | Website before the expanded discovery update | Adobe Express, Visme, Figma |

The Notion and Tata Motors reports each displayed three comparison links and a download control. Some individual claims still lacked evidence. For example, the Tata Motors report did not show a vendor pricing link for Maruti Suzuki.

## Source review example

An earlier Notion run cited a third-party article for ClickUp. After adding domain filters, the agent found [ClickUp’s FAQ](https://clickup.com/faqs), [Airtable pricing](https://airtable.com/pricing) and [Atlassian’s Confluence pricing](https://www.atlassian.com/software/confluence/pricing). It marked the exact Confluence price unverified. A source URL alone does not establish a precise quote.

## Failure handling

The offline demo simulates a news outage and a failed synthesis. It also supplies a fictional price of $999 where the fixture only supports $5. The verification stage rejects the unsupported value. The final node assembles a review draft from the remaining evidence.
