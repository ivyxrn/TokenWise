# TokenWise Customer Conversations & Discovery Plan (`CUSTOMER_CONVERSATIONS.md`)

> **Honest Disclosure:** **Zero live customer interviews or formal user discovery calls have been conducted for TokenWise yet.** This repository was designed, built, and verified during the solo Credex Web Development Intern assignment window.
>
> Rather than fabricating transcripts or testimonials, this document records the **product assumptions baked into the current UX** and the **structured discovery script prepared to validate or falsify them with real engineering teams**.

---

## 1. Key Product Assumptions Currently Unvalidated by Real Users

Every assumption below shaped TokenWise's current UI and calculation defaults (`lib/cost-engine/`, `features/workload/`), and remains to be tested in customer conversations:

1. **Plain-English Intake vs. Manual Forms:** Do engineers prefer typing an architecture paragraph into Gemini (`AiIntakeSection`) or jumping straight into structured token/volume fields?
2. **Assumed 20% / 80% Routing Split:** When traffic complexity isn't instrumented yet, is a disclosed default `20%` simple / `80%` complex split helpful as a starting estimate, or do reviewers distrust any unmeasured routing percentage?
3. **Quality Tier Framing:** Do `"Must stay frontier"`, `"Good enough is fine"`, and `"Cheapest that works"` map cleanly onto how product engineers make real downgrade decisions, or do they need per-metric eval/latency thresholds?
4. **Guest Bearer Links vs. Accounts:** Is frictionless guest report sharing (`/report/[id]?token=...` without signup) strongly preferred for one-off architecture reviews, and how often does losing `managementToken` on tab close become an issue?
5. **Conservative Explicit-Cache Caveats:** Does flagging missing cache-write / hourly storage assumptions as `"incomplete"` build trust, or do users want guided presets (e.g., "1 write/hour, 24h/day")?

---

## 2. Target Discovery Participants *(Proposed Cohort: 8–12 Interviews)*

1. **4–6 Startup AI / Full-Stack Engineers:** Actively shipping RAG, support automation, extraction pipelines, or coding assistants on OpenAI, Anthropic, or Gemini.
2. **2–3 Technical Founders / CTOs:** Reviewing monthly inference spend across multiple features before Series A or margin reviews.
3. **2–3 Platform / FinOps Leads:** Auditing caching, batch eligibility, and open-weight migration (`Groq`, `Together AI`, `DeepSeek`) across multiple teams.

---

## 3. Proposed Discovery & Live Usability Script (25 Minutes)

### Part A — Problem Discovery (10 mins, Before Showing TokenWise)
1. *"Walk me through the last time you estimated or audited what an LLM feature would cost before scaling it. What tools or spreadsheets did you use?"*
2. *"Which line items surprised you most afterward — output tokens, long-context cliffs, cache writes, or something else?"*
3. *"Have you considered downgrading a flagship model or routing simple queries? What stopped you from doing it?"*
4. *"Who else inside your company reviews AI cost estimates before approval?"*

### Part B — Live Task Walkthrough on TokenWise (10 mins, Unprompted Observation)
1. Ask the participant to open `/workload` and configure one real or recent AI feature (without telling them whether to pick Gemini AI intake or manual input).
2. Observe where they hesitate: provider/model selection, token counts, repeated prefix %, 24h batch %, or `CalculationOptionsPanel`.
3. Watch their reaction to `"Must stay frontier"` no-fallback behavior, `"Compliance upgrade"` warnings, or `"Incomplete caching assumptions"` notices.
4. Have them click **Save & Generate Report** and open the shareable link — ask: *"Would you paste this link in Slack for your founder/EM? What's missing for them to act on it?"*

### Part C — Debrief & Prioritization (5 mins)
1. *"If this ran automatically every week or in CI, what single input would you want imported instead of typed manually?"*
2. *"On a scale of 'nice bookmark' to 'would pay $19/mo for a team workspace', where does this sit — and why?"*

---

## 4. Validation Criteria *(Proposed Exit Bar Before Building Team Accounts / Billing)*

- At least **5 of 8 engineers** successfully complete a multi-workload analysis without help on `/workload`.
- At least **4 participants** organically use or request shareable links for an internal stakeholder review.
- Clear signal on the top 1–2 missing inputs (e.g., tokenizer differences, CSV/observability import, or custom model pricing overrides) to prioritize next.
