# n8n-ai-agent-delegator

A request to draft an email and a request to schedule a meeting can come through the same form. These n8n examples show how to send each request to a different workflow and flag uncertain decisions for review.

Compare a [sample email request](payloads/command-email-draft.json) with the [routing workflow](workflows/0000-orchestrator.json). **The approval steps do not stop an action.** They only set a status. Implement and test a real approval step before connecting live accounts.

**[Try the offline preview](#preview-review-decisions-offline)** with `node examples/review-decision.mjs`. See why even a 0.94 confidence score still calls for a person. Nothing is sent.

## Who it is for

n8n builders who want a worked example of one entry workflow routing requests to smaller task workflows, with a confidence score and a human review alert for uncertain results.

## Workflows

| File | Webhook path | What it does |
|---|---|---|
| `0000-orchestrator.json` | `POST /orchestrator` | Keyword hint, then a chat completions API call to classify the command, then a Switch to email, calendar, research, content or unknown. Results below 0.70 confidence go to a Slack review alert |
| `1000-agent-email.json` | `POST /agent-email` | `draft` and `summarize` with the chat completions API. `send` passes a placeholder approval step and posts to `api.example.com` |
| `1001-agent-calendar.json` | `POST /agent-calendar` | `check`, `schedule` and `reschedule` against the Google Calendar API, with placeholder approval steps before writes |
| `1002-agent-research.json` | `POST /agent-research` | Web search through a placeholder search API, then a summary with citations |
| `9000-monitor.json` | `POST /monitor` | Combined confidence score, Slack alert when low, audit row in Google Sheets |

Sample requests and responses are in `payloads/`. Make and Zapier notes are in `docs/`.

## What is implemented and what is not

Implemented in the workflow files:

- Routing by intent, with a keyword fallback if the classification call fails.
- A confidence threshold (0.70) that sends uncertain results to a Slack review alert and answers `202` instead of `200`.
- `retryOnFail` (3 tries, 2 seconds apart) on external HTTP Request nodes.
- All workflows ship inactive. No keys are stored in the files.

Not implemented, add before use:

- **Approval.** The "Human Approval" nodes are Code nodes that only add `approval_status: 'pending'` and pass straight on. As shipped, an email send or calendar write runs without anyone approving it. Replace them with a Wait or Form node and route on the answer.
- **Content agent.** The orchestrator has a `content` route but no content workflow exists.
- **Workflow IDs.** The Execute Workflow nodes need the IDs of your imported task workflows.
- **Real endpoints.** `api.example.com`, the search API host, the Slack `PLACEHOLDER` URL and `SPREADSHEET_ID` must be replaced.
- **Error workflow.** There is no error workflow. Failures after the retries stop the run.
- **Testing.** The files were checked for valid JSON and placeholder values only. They were not imported or run in n8n here.

## Preview review decisions offline

Run both sample responses with Node.js, without installing packages or connecting to n8n:

```bash
node examples/review-decision.mjs
```

The research score (0.45) falls below 0.70. The draft (0.94) meets the threshold but still asks for approval (`requires_approval: true`). A non-boolean approval flag also prompts review. The preview ignores case and surrounding spaces when checking the `human_review` route and the `send`, `schedule` and `reschedule` actions.

Pass a response JSON file or `-` for standard input to try another case. The preview uses only the agent's `confidence`: missing scores and anything other than a number from 0 to 1 prompt review. **No review flag is not approval.** The command takes no action, and the templates do not wait for a person.

## Prerequisites

- An n8n instance (self-hosted or cloud)
- An API key for a chat completions API. The request bodies are written for the OpenAI endpoint and the `gpt-4o` model name; change both if you use another provider
- Google Calendar and Google Sheets access, a Slack incoming webhook, and a web search API

## Quick start

Check the files (these commands were run):

```bash
git clone https://github.com/lorenzespinosa/n8n-ai-agent-delegator.git
cd n8n-ai-agent-delegator
for f in workflows/*.json payloads/*.json; do python3 -m json.tool "$f" > /dev/null || echo "Invalid JSON: $f"; done
grep -n '"active": true' workflows/*.json || echo "all workflows inactive"
```

Expected: no "Invalid JSON" lines and `all workflows inactive`.

Import into n8n (not run here):

1. Import `1000` to `1002` and `9000-monitor.json` first.
2. Import `0000-orchestrator.json` last and paste each task workflow ID into its Execute Workflow node.
3. Create header-auth credentials for the APIs and attach them. Replace the placeholder URLs.
4. Every Webhook node requires Header Auth. Create one Header Auth credential (for example header `X-Webhook-Token` with a long random value) and attach it to each Webhook node. Requests without the header get 403, so callers must send it.
5. Replace the placeholder approval nodes (see above).
6. Test with the files in `payloads/` while the workflows are inactive, for example:

```bash
curl -X POST https://<your-n8n-host>/webhook-test/orchestrator \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Token: $N8N_WEBHOOK_TOKEN" \
  -d '{ "command": "Research guidance on reliable API error handling" }'
```

## Safe use

- Keep a person in the loop for every send or write. The shipped placeholders do not do this for you.
- Commands, email text and calendar details are sent to the classification API. Check that this is allowed for your data.
- Confidence scores come from the API's own answer. Treat them as a hint, not a guarantee.
- Keep keys in n8n credentials, never in the workflow JSON.

## Running tests

Run `node --test test/review-decision.test.mjs` for the offline preview. These tests do not run n8n.

CI (`.github/workflows/validate-json.yml`) checks JSON changes for valid syntax, credential or instance ID fields and active workflows. The quick start runs the JSON and active checks locally.

## Related projects

- [n8n-error-handling-pattern](https://github.com/lorenzespinosa/n8n-error-handling-pattern): retry, fallback and dead-letter examples. Not wired into these files.

## License

MIT, see [LICENSE](LICENSE).

## Implementation and support

[Discuss a similar workflow](https://lorenzespinosa.com/#contact). Please leave out client names, matter details and confidential information.
