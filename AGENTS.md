# Documentation

`README.md` contains the user-facing documentation (`projects/ngx-urlik/README.md` is a symlink to
it, so the package ships the same file). Put every fact about the library's behavior in `README.md`
so developers find it in one place.

`skills/ngx-urlik/SKILL.md` ships with the package. It states the agent workflow, rules, and
completion checks, and points to `README.md` sections for behavior facts. A rule can appear in both
(as an explanation in the README and an instruction in the skill); facts that only explain behavior
belong in `README.md` alone.

`docs/` contains contributor notes: read [`docs/decisions.md`](docs/decisions.md) before revisiting
design trade-offs, [`docs/implementation.md`](docs/implementation.md) before changing router
internals or state machines, and [`docs/releasing.md`](docs/releasing.md) before preparing a
release.

Docs, comments, and error messages describe the library as it works now, in the present tense, so
every sentence stands on its own without prior design context. Record historical changes (“before”,
“used to”, “was removed”, “replaced X”) in
[`docs/development-history.md`](docs/development-history.md) instead.

Before writing or editing documentation, code comments, or error messages, read
[Plainspoken Engineering](docs/writing-style.md) (“Use Plainspoken Engineering” refers to that
guide). Match every example and behavior claim to the implementation.

# Tests

Every test must fail when the behavior it covers breaks. Rewrite any test that still passes with the
implementation deleted or broken. Watch for:

- an expected value computed by the code under test
- `every()` on a list that may be empty
- a value the test passed in, read back
- an end state that also holds if nothing ran

When unsure, break the code, run the test, and restore the file.

Tests must produce the same result on every run regardless of machine load, with zero reliance on
real timers:

- Run timers on Vitest's fake clock (`vi.useFakeTimers()`) and advance by exact amounts, as
  `elapse(200)` does in `query-forms.spec.ts`. To test a 200 ms debounce, assert at 199 ms and again
  at 200 ms.
- Wait for a write by awaiting its returned promise (`patchQuery()` or `write()`) or by advancing the
  fake clock. Avoid polling with `vi.waitFor()` under fake timers because it advances the clock and
  can fire unintended debounces.
- Prove that a write did not run with a `patchQuery` spy or `NavigationStart` events checked after
  the work finishes; an unchanged URL alone does not rule out an in-flight write.
- Set any timer the test must not fire to a delay that outlasts the test, such as `10_000`.
