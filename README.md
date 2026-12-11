# Call QA Tracker

A dashboard for **failed support calls**. Upload an Excel sheet of failed calls, call records (text transcripts), or both. Each call is scored on the **TRUST** framework (Take ownership, Relate, Understand, Set expectations, Think forward), and the dashboard shows why calls failed and what to change:

- whether customers called back, and after how many days
- how calls failed (Unresolved, Broken promise, Wrong fix, Handoff, Tone) and who must change (Agent, Process, Product/policy)
- which TRUST pillar broke, and how customers reacted
- Claude's findings and fix cards
- a breakdown of every call with first and second call notes and a recommendation
- Excel and CSV export, backup and restore, and light and dark themes

## Files

| Path | What it is |
|---|---|
| `index.html` | The whole app: one page, no build step |
| `api/analyze.js` | Vercel function that sends analysis prompts to Claude using your API key |
| `templates/failed-calls-template.xlsx` | The Excel input template (one row per failed call) |
| `templates/demo-failed-calls.xlsx`, `templates/demo-call-records.txt` | 6 demo failed calls to try the upload. They are synthetic, not real customers. |
| `vercel.json` | Function time limit and security headers |
| `vendor/exceljs.min.js` | ExcelJS 4.4.0 (MIT licence), used to build the formatted Excel export |

## Deploy on Vercel

1. Go to [vercel.com](https://vercel.com) and **sign in with GitHub**, using the account that owns this repo.
2. Click **Add New… → Project**, find **FCR_Call_Analaysis** and click **Import**.
3. Leave the framework preset as **Other**, with no build command and no output directory. Click **Deploy**.
4. Your link appears when the deploy finishes, for example `https://fcr-call-analaysis.vercel.app`.

From then on, every push to `main` redeploys the site automatically.

### Claude analysis

On Vercel, Claude analysis works with no setup. `api/analyze.js` calls Claude Sonnet 5.5 through **Vercel AI Gateway**, signing in with the deployment's own OIDC token, so no API key is stored anywhere. Usage is billed to the Vercel team's AI Gateway credits (roughly one to two US cents per analysed call).

Claude rates TRUST from call records, writes the per-call notes and advice, and builds the findings and fix cards. Without it, the site still works: charts, failure types from built-in rules, exports and backups.

To check the connection, open `/api/analyze?check=1`. It makes one tiny test call and reports whether it worked.

Optional environment variables (Vercel → Project → Settings → Environment Variables, then redeploy):
- `ACCESS_CODE` (recommended): a code people enter once in their browser before analysis runs, so strangers with the link can't spend the credits.
- `AI_GATEWAY_MODEL`: another model, for example `anthropic/claude-haiku-5.5` for cheaper runs.
- `ANTHROPIC_API_KEY`: use your own Anthropic account instead of the gateway.

## Where data is kept

Calls are saved **in the browser on the device you use**. Nothing is stored on the server. Use **Back up** in "Calls & notes" to download a backup file, and **Restore** to load it on another computer. When Claude analysis is on, the call data being analysed is sent through `api/analyze.js` to Anthropic's API.

## Excel template

One row per failed call. Required columns: Date, Call ID / Ref, First Call Reason, Customer Reaction / End Tone, and Agent Actions & Promises Made. The five TRUST pillars (Yes / Partial / No) can be rated in the sheet or left blank for Claude to rate from the call record; the dashboard calculates the TRUST score. "What Would Have Been Better (Your View)" is shown next to Claude's own analysis and advice. "Transferred To" records the team the call went to. All other columns are optional. The "How to fill" sheet inside the template explains each column.

Call records: upload `.txt`, `.vtt` or `.srt` transcripts, either one file per call or several calls in one file separated by a line of `---`. Start each call with `Call ID: …` so it matches its sheet row. Audio files can't be read; export the transcript from your phone system instead.
