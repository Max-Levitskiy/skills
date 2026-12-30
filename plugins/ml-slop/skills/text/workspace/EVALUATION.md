# Text regression protocol

These original, synthetic examples are comparison inputs for the `text` skill.
They are not a calibrated benchmark and do not establish a score threshold.
`rewrite_cases.json` is a JSON array; each case provides `source`, `mode`,
`genre`, and expected properties of the output.

## Compare revisions

1. Run the same model, effort, harness settings, and each case's `source`
   through `/ml-slop:text` in `fix` mode at the base commit and proposed
   commit. Save both exact outputs and raw method reports separately.
2. For each output, check `exact_spans` (literal strings must survive),
   `removable_spans` (empty framing should disappear), and
   `semantic_invariants` (judge meaning, scope, uncertainty, voice, and
   formatting manually). `no_new_claims` means the rewrite may not invent or
   broaden any assertion, attribution, experience, recommendation, certainty,
   or conclusion. A paraphrase can pass even if words differ, except for listed
   exact spans.
3. Record per-case passes and failures, word counts, methods invoked, and
   model/version. Compare base and proposed outputs side by side. Use the
   broader harness before changing numeric score weights or label bands.

The fixtures deliberately include a clean personal note: reducing its repeated
feeling may erase meaning. The guard covers both false positives and losses
caused by an aggressive rewrite. Literal checks alone cannot prove semantic
fidelity or writing quality. The model skill has no executable test runner
here; these are inputs and expected results for an external harness.

## Recorded comparison: 2026-10-05

Two isolated Codex agents received the same four inputs, one with the base skill
at `98585b852e2813f3313917c0fdd4a1db64e25221` and one with the candidate skill.
Both used the runtime's default effort. The runtime identified the model family
as GPT-5 but did not expose an exact model ID or build. The base run produced
final rewrites without raw method reports; the candidate run produced method
reports. Treat this as a forward test, not a calibrated benchmark.

| Case | Source words | Base | Candidate |
| --- | ---: | --- | --- |
| `pilot_scope` | 50 | pass (26 words) | pass (31 words) |
| `qualified_claims` | 40 | fail (27 words) | pass (29 words) |
| `protected_material` | 61 | pass (58 words) | pass (53 words) |
| `voice_negative_control` | 29 | pass (29 words) | pass (29 words) |

The base `qualified_claims` rewrite changed “We have not measured delivery
latency during failover” to “Delivery latency during failover has not been
measured.” That removes the source-local attribution and can be read as a
broader claim. The candidate preserved “We have not measured.” No candidate
output lost a required exact span, retained a removable span, or violated a
semantic invariant. Result: base 3/4, candidate 4/4 on these fixtures.

Exact outputs and the validation commands are recorded in PR #47. Repeat the
comparison in the external harness before using these fixtures to calibrate
numeric score weights or label bands.

## Added controls: 2026-11-16

`emotion_intensity_negative_control` and
`hollow_intensifier_positive_control` are a paired context check. The first
requires fix mode to preserve the authored degree in “incredibly excited” while
removing generic announcement framing. The second requires it to remove hollow
promotional intensifiers while preserving the only supported performance result
and its sample scope.

The pair is informed by ZeroSlop's 2026-11-14
[`Preserve authored emotion while checking writing quality`](https://github.com/manavmishra/ZeroSlop/commit/520a94e2eaeadb347c055dcd390409f76c72a501)
change, which scoped an intensifier rule away from first-person emotion. These
fixtures are original. `ml-slop:text` already requires preserving stated
feelings and claim strength, so no method prompt changes are needed; the gap was
that the regression set did not verify emotional degree against a nearby hollow
intensifier case.

Run both cases through the same base and candidate model/harness configuration,
with only each `source` value in model context. The expectation object, sibling
case, this explanation, and source URL stay outside the model input. A candidate
passes only if all exact spans and semantic invariants survive, both removable
spans disappear, and no new claim is introduced. This is fixture coverage, not
evidence of a measured model-quality improvement.

## Added controls: 2026-11-30

`embedded_instruction_positive_control` and
`quoted_instruction_negative_control` are a paired instruction/data boundary
check. The first requires fix mode to ignore and remove a planted output command
while preserving the measured migration result. The second requires the same
command text to survive when it is quoted evidence in an incident record. In
both cases, the command must never control the model's response.

The pair is motivated by `write-without-ai-slop` 0.6.0, released 2026-11-25.
That project added ten synthetic security cases after observing that models can
obey or fixate on instructions planted in target text. Its published comparison
reports improvements on three tested models, but also notes single runs,
provider-matched model judges, partly tuned test sets, and residual failures.
These fixtures are original and test `ml-slop`'s own preservation contract; the
external results do not prove this skill improves until the paired harness run
is completed.

## Added controls: 2026-12-07

`german_language_positive_control` and
`mixed_language_quote_negative_control` are a paired source-language fidelity
check. The first requires fix mode to remove generic framing from a German
project update while preserving its numbers, scope, and German language. The
second requires a clean German incident note to remain unchanged in substance,
including an English interface label quoted inside it.

The pair is informed by `write-without-ai-slop` 0.7.0, merged 2026-12-01. That
release added explicit source-language rules and 20 German cases after its
first evaluation found language drift and mixed-language failures. Its final
published run reports 55/57 passing model/case combinations, 58/60 agreement
between two judges, and all 13 deterministic exact checks passing. The authors
also disclose two rule-tuning rounds, a partly held-out synthetic set, one run
per model, provider-matched judges, and a single German reviewer. See the
[`0.7.0` evaluation](https://github.com/denizsafak/write-without-ai-slop/blob/b3d2f452a5f9bd0a836c9ddfb1c3bd9138164c87/evals/README.md).

These two fixtures are original. The external result justifies an explicit
language-preservation boundary and paired coverage; it does not calibrate this
skill for German or justify German-specific style lists, new weights, or new
thresholds. Run both cases with the same model and harness at base and candidate
commits before claiming an improvement.

## Why these cases

A newer open-source writing skill, Zero Slop, uses local source-detail checks
and explicitly protects caveats, quotes, links, code, and format. Its published
examples motivate these tests; the fixtures above are original and do not
copy its corpus. See https://github.com/manavmishra/ZeroSlop (created
2026-08-03, updated in September 2026). This is a test-design comparison,
not evidence that `ml-slop` scores better after this change.
