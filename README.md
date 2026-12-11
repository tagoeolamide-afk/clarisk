# Clarisk — clickable prototype

Front-end prototype for the Intelligent Incident Management Module (deliverable 5). There is no backend: all data is fictional and stored in the browser.

## Run locally

```
npm install
npm run dev        # http://localhost:5173
```

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Starts the local dev server |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm test` | Runs the unit tests for the lifecycle, permissions, seed figures and data integrity (vitest) |
| `npm run e2e` | Runs the end-to-end flow, accessibility (axe, WCAG 2.2 AA) and keyboard tests (Playwright, uses installed Chrome) |
| `npm run qa` | Both test suites |
| `npm run tokens` | Regenerates `src/tokens/*.css` from `scripts/figma-tokens.json` (exported from the Figma variables) |

## Walking through it

1. **Sign in.** Pick a demo account in the dashed "Prototype testing" box; it fills the shared demo password (`clarisk-demo`). Type a different password to see the errors: tries left, then a locked account.
2. **Follow the flow, report to closure.** Employee reports → risk & compliance officer triages (with the AI suggestions) and assigns an investigator → investigator adds a corrective action → action owner submits evidence → reviewer approves → risk & compliance closes → executive monitors the dashboard.
3. **Switch user** from the profile menu (your name, top right). It lists the people in the flow and marks who is next; it follows whoever you picked as investigator and owner.
4. **Owner status and more time.** Open ACT-0021-2 (seeded as Blocked) as Amaka to see the flag, the reason and her notification. As an owner, use *Start work*, *Update status* (On track, At risk, Blocked) and *Request more time*; the reviewer decides from the same page.
5. **Search.** Type at least 2 characters in the top search for suggestions; press Enter for all results.
6. **Errors and access.** The profile menu also has *Try a restricted page*, *Fail the next save*, *Fail at each key step*, *Slow connection*, *Offline* and *Reset demo*.

All of this is prototype-only and sits in dashed boxes so it isn't mistaken for product UI.

## Notes

- **Design reference:** `/dev/tokens` and `/dev/components` show every colour role, text style, spacing step, icon and component, for comparison with the Figma Design System page.
- **Hosting:** a static build; `vercel.json` sends every address to `index.html` so deep links work.
