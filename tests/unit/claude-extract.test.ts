import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { extractWithClaude, EXTRACT_MODEL, OPENROUTER_URL } from "@/import/claude-extract";

const recorded = (name: string) =>
  JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../fixtures/openrouter", `${name}.json`), "utf8"));

type Reply = { status?: number; body: unknown } | Error;

/** A fetch mock that answers with the given replies in turn (the last one repeats). */
function mockFetch(...replies: Reply[]) {
  let i = 0;
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    void url;
    void init;
    const reply = replies[Math.min(i++, replies.length - 1)]!;
    if (reply instanceof Error) throw reply;
    const text = typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body);
    return new Response(text, { status: reply.status ?? 200, headers: { "Content-Type": "application/json" } });
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose view of the request body for assertions
  const sent = (n = 0): Record<string, any> => JSON.parse(fetch.mock.calls[n]![1].body as string);
  return { fetch, sent };
}

const env = { OPENROUTER_API_KEY: "sk-or-test" };
const ok = (body: unknown) => mockFetch({ body });
const withAnswer = (answer: unknown) => {
  const r = recorded("found");
  r.choices[0].message.content = JSON.stringify(answer);
  return r;
};

describe("extractWithClaude via OpenRouter (AC-12, AC-19)", () => {
  it("maps a found recipe to a RawRecipe, trimming text and dropping blank lines", async () => {
    const { fetch } = ok(recorded("found"));
    const res = await extractWithClaude({ kind: "text", text: "side tekst" }, { fetch, env });
    expect(res).toEqual({
      ok: true,
      recipe: {
        title: "Mormors kødboller i karry",
        servings: 4,
        lines: ["500 g hakket svinekød", "1 æg", "1 dl mælk", "2 spsk karry", "1 dåse kokosmælk"],
      },
    });
  });

  it("sends the agreed request: model, low effort, strict JSON schema, no data collection", async () => {
    const { fetch, sent } = ok(recorded("found"));
    await extractWithClaude({ kind: "text", text: "500 g kartofler", url: "https://example.com/r" }, { fetch, env });
    expect(fetch.mock.calls[0]![0]).toBe(OPENROUTER_URL);
    const init = fetch.mock.calls[0]![1];
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-or-test");
    const body = sent();
    expect(body.model).toBe("anthropic/claude-opus-5.5");
    expect(EXTRACT_MODEL).toBe("anthropic/claude-opus-5.5");
    expect(body.reasoning).toEqual({ effort: "low" });
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema.required).toEqual(["found", "title", "servings", "ingredient_lines"]);
    expect(body.provider).toEqual({ require_parameters: true, data_collection: "deny" });
    expect(body.max_tokens).toBeGreaterThanOrEqual(2000);
    expect(body.messages[0].role).toBe("system");
    const text = JSON.stringify(body.messages);
    expect(text).toContain("500 g kartofler");
    expect(text).toContain("https://example.com/r");
  });

  it("uses OPENROUTER_MODEL when set", async () => {
    const { fetch, sent } = ok(recorded("found"));
    await extractWithClaude({ kind: "text", text: "x" }, { fetch, env: { ...env, OPENROUTER_MODEL: "anthropic/claude-sonnet-5.5" } });
    expect(sent().model).toBe("anthropic/claude-sonnet-5.5");
  });

  it("sends a photo as a base64 data URL", async () => {
    const { fetch, sent } = ok(recorded("found"));
    await extractWithClaude({ kind: "image", data: "aGVq", mediaType: "image/jpeg" }, { fetch, env });
    expect(sent().messages[1].content).toContainEqual({ type: "image_url", image_url: { url: "data:image/jpeg;base64,aGVq" } });
  });

  it("returns not-found when Claude finds no recipe", async () => {
    const { fetch } = ok(recorded("not-found"));
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env })).toEqual({ ok: false, error: "not-found" });
  });

  it("returns not-found when found=true but there are no ingredient lines", async () => {
    const { fetch } = ok(withAnswer({ found: true, title: "T", servings: 2, ingredient_lines: ["", "  "] }));
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env })).toEqual({ ok: false, error: "not-found" });
  });

  it("checks why it stopped before reading content: a refusal is reported", async () => {
    const r = recorded("refusal");
    r.choices[0].message.content = JSON.stringify({ found: true, title: "should not be read", servings: 2, ingredient_lines: ["1 æg"] });
    const { fetch } = ok(r);
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env })).toEqual({ ok: false, error: "refused" });
  });

  it("treats a cut-off answer as unavailable", async () => {
    const { fetch } = ok(recorded("max-tokens"));
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env })).toEqual({ ok: false, error: "unavailable" });
  });

  it("treats an answer that breaks the schema as unavailable", async () => {
    const { fetch } = ok(withAnswer({ found: "yes", title: 3 }));
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env })).toEqual({ ok: false, error: "unavailable" });
  });

  it("treats an error inside a 200 response as unavailable", async () => {
    const { fetch } = ok({ error: { code: 502, message: "provider down" } });
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env })).toEqual({ ok: false, error: "unavailable" });
  });

  it("retries a busy or failed request, then succeeds", async () => {
    const { fetch } = mockFetch({ status: 429, body: { error: { message: "rate limited" } } }, new TypeError("network"), { body: recorded("found") });
    const res = await extractWithClaude({ kind: "text", text: "x" }, { fetch, env, retryDelayMs: 0 });
    expect(res.ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("gives up after three attempts", async () => {
    const { fetch } = mockFetch({ status: 503, body: "down" });
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env, retryDelayMs: 0 })).toEqual({ ok: false, error: "unavailable" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it.each([401, 402, 400])("does not retry HTTP %i and reports unavailable", async (status) => {
    const { fetch } = mockFetch({ status, body: { error: { message: "nope" } } });
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env, retryDelayMs: 0 })).toEqual({ ok: false, error: "unavailable" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("returns no-key without calling the API when OPENROUTER_API_KEY is missing", async () => {
    const { fetch } = ok(recorded("found"));
    expect(await extractWithClaude({ kind: "text", text: "x" }, { fetch, env: { ANTHROPIC_API_KEY: "old" } })).toEqual({ ok: false, error: "no-key" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rounds odd servings and drops non-positive ones", async () => {
    const answer = { found: true, title: "T", servings: 3.5, ingredient_lines: ["1 æg"] };
    const a = await extractWithClaude({ kind: "text", text: "x" }, { fetch: ok(withAnswer(answer)).fetch, env });
    expect(a.ok && a.recipe.servings).toBe(4);
    const b = await extractWithClaude({ kind: "text", text: "x" }, { fetch: ok(withAnswer({ ...answer, servings: 0 })).fetch, env });
    expect(b.ok && b.recipe.servings).toBeNull();
  });

  it("reports token usage and cost", async () => {
    const usage: unknown[] = [];
    await extractWithClaude({ kind: "text", text: "x" }, { fetch: ok(recorded("found")).fetch, env, onUsage: (u) => usage.push(u) });
    expect(usage).toEqual([{ model: "anthropic/claude-opus-5.5", inputTokens: 1650, outputTokens: 120, costUsd: 0.0090 }]);
  });
});
