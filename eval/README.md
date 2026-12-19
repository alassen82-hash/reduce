# Import eval (manual)

`npm run eval:import` runs real Claude calls (through OpenRouter) against your own test cases and reports how many
ingredient lines came back right, and what each import cost. It is **not** run in CI, because every
run costs money. Run it before changing the extraction prompt or model (plan §6, task T51).

## Set up the cases

1. Put about 20 photos of Danish recipes (cookbook pages, recipe cards) in `eval/photos/`.
2. Copy `import-cases.example.json` to `import-cases.json` and add one entry per photo, plus about
   10 recipe URLs whose pages have no JSON-LD. For each, write the expected ingredient lines exactly
   as printed, and the number of servings if the recipe states it.
3. Make sure `.env.local` holds `OPENROUTER_API_KEY`.

`eval/photos/` and `eval/import-cases.json` are git-ignored, since cookbook photos usually can't be shared.

## Run

```
npm run eval:import
npm run eval:import -- path/to/other-cases.json
```

A line counts as a match when the app's parser reads the same quantity, unit and item from the
expected line and the extracted line. **Recall** is the share of expected lines that were found, and
**precision** is the share of extracted lines that were expected. Prices use Claude Opus 5.5 list
prices ($4 / $20 per million input / output tokens).
