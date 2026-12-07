# Contact form backend

The static site stays on GitHub Pages. Only the form POST goes here:
`HTTP API (throttled, CORS-locked) → Lambda → SES → contact@bioronna.ai`

## One-time setup

1. **Verify the domain in SES** (same region you deploy to): SES console → Identities →
   Create identity → Domain → `bioronna.ai`. Add the 3 DKIM CNAME records to your DNS.
2. You can **stay in the SES sandbox**. The recipient is fixed and on the verified domain,
   and the sandbox's 200/day cap works as a free spam ceiling.
3. Install SAM: `brew install aws-sam-cli`

## Deploy

```sh
cd api
sam build
sam deploy --guided   # first time; accept defaults or override ToAddress/FromAddress
```

Copy the `ContactEndpoint` output into `CONTACT_API` in `../main.js` and push.
Until that's set, the form falls back to opening a mail draft.

## Anti-spam layers

- Stage throttle: 1 req/s, burst 2 (applies to everyone combined, not per IP)
- CORS lock, plus an Origin check in the Lambda (because CORS only constrains browsers)
- Honeypot field and a minimum time to fill the form (3s). Filtered requests get a fake 200
- Fixed recipient. User input never goes into To/From, and the sender's address only goes into Reply-To
- Daily cap (`DailyCap`, default 50) counted via a CloudWatch metric; over the cap the site falls back to mailto
- Field length limits, a whitelisted `way`, and CR/LF stripped from single-line fields

Logs: CloudWatch `/aws/lambda/<function>` (30-day retention). Look for `dropped:` lines.
