# Verificación

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals. This repo has no test runner, so the closing
criteria are the ones in README.md and docs/ROADMAP.md:
- "Add a section" → "`npx tsc --noEmit` + `next build` clean, the section renders with
  real data for the default tournament, and the numbers match a hand-counted case"
- "Fix the bug" → "Reproduce it against the real data first, then show the same query
  returning the corrected figure"
- "Refactor X" → "Same output before and after, verified on real data"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.
