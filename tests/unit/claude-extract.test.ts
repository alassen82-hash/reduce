import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { extractWithClaude, EXTRACT_MODEL, type ParseClient } from "@/import/claude-extract";

const recorded = (name: string) =>
  JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../fixtures/claude", `${name}.json`), "utf8"));

function mockClient(response: unknown | (() => Promise<unknown>)) {
  const respond = typeof response === "function" ? (response as () => Promise<unknown>) : async () => response;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose view of the request for assertions
  const parse = vi.fn((params: Record<string, any>) => {
    void params;
    return respond();
  });
  return { client: { beta: { messages: { parse } } } as unknown as ParseClient, parse };
}

const env = { ANTHROPIC_API_KEY: "sk-test" };

describe("extractWithClaude (AC-12, AC-19)", () => {
  it("maps a found recipe to a RawRecipe, trimming text and dropping blank lines", async () => {
    const { client } = mockClient(recorded("found"));
    const res = await extractWithClaude({ kind: "text", text: "side tekst" }, { client, env });
    expect(res).toEqual({
      ok: true,
      recipe: {
        title: "Mormors kødboller i karry",
        servings: 4,
        lines: ["500 g hakket svinekød", "1 æg", "1 dl mælk", "2 spsk karry", "1 dåse kokosmælk"],
      },
    });
  });

  it("sends the agreed request: model, low effort, fallbacks, structured output", async () => {
    const { client, parse } = mockClient(recorded("found"));
    await extractWithClaude({ kind: "text", text: "500 g kartofler", url: "https://example.com/r" }, { client, env });
    const params = parse.mock.calls[0]![0];
    expect(params.model).toBe("claude-opus-5-5");
    expect(EXTRACT_MODEL).toBe("claude-opus-5-5");
    expect(params.output_config.effort).toBe("low");
    expect(params.output_config.format).toBeDefined();
    expect(params.betas).toContain("server-side-fallback-2026-07-01");
    expect(params.fallbacks).toBe("default");
    expect(params.max_tokens).toBeGreaterThanOrEqual(2000);
    expect(params.thinking).toBeUndefined(); // Opus 5.5: thinking is always on; effort controls depth
    const text = JSON.stringify(params.messages);
    expect(text).toContain("500 g kartofler");
    expect(text).toContain("https://example.com/r");
  });

  it("sends a photo as a base64 image block", async () => {
    const { client, parse } = mockClient(recorded("found"));
    await extractWithClaude({ kind: "image", data: "aGVq", mediaType: "image/jpeg" }, { client, env });
    const content = parse.mock.calls[0]![0].messages[0].content;
    expect(content).toContainEqual({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "aGVq" } });
  });

  it("returns not-found when Claude finds no recipe", async () => {
    const { client } = mockClient(recorded("not-found"));
    expect(await extractWithClaude({ kind: "text", text: "x" }, { client, env })).toEqual({ ok: false, error: "not-found" });
  });

  it("returns not-found when found=true but there are no ingredient lines", async () => {
    const r = recorded("found");
    r.parsed_output.ingredient_lines = ["", "  "];
    const { client } = mockClient(r);
    expect(await extractWithClaude({ kind: "text", text: "x" }, { client, env })).toEqual({ ok: false, error: "not-found" });
  });

  it("checks stop_reason before reading content: a refusal is reported", async () => {
    const r = recorded("refusal");
    r.parsed_output = { found: true, title: "should not be read", servings: 2, ingredient_lines: ["1 æg"] };
    const { client } = mockClient(r);
    expect(await extractWithClaude({ kind: "text", text: "x" }, { client, env })).toEqual({ ok: false, error: "refused" });
  });

  it("treats a cut-off answer as unavailable", async () => {
    const { client } = mockClient(recorded("max-tokens"));
    expect(await extractWithClaude({ kind: "text", text: "x" }, { client, env })).toEqual({ ok: false, error: "unavailable" });
  });

  it("maps an API error to unavailable", async () => {
    const { client } = mockClient(async () => {
      throw new Anthropic.APIError(529, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, "Overloaded", new Headers());
    });
    expect(await extractWithClaude({ kind: "text", text: "x" }, { client, env })).toEqual({ ok: false, error: "unavailable" });
  });

  it("returns no-key without calling the API when ANTHROPIC_API_KEY is missing", async () => {
    const res = await extractWithClaude({ kind: "text", text: "x" }, { env: {} });
    expect(res).toEqual({ ok: false, error: "no-key" });
  });

  it("rounds odd servings and drops non-positive ones", async () => {
    const r = recorded("found");
    r.parsed_output.servings = 3.5;
    const a = await extractWithClaude({ kind: "text", text: "x" }, { client: mockClient(r).client, env });
    expect(a.ok && a.recipe.servings).toBe(4);
    r.parsed_output.servings = 0;
    const b = await extractWithClaude({ kind: "text", text: "x" }, { client: mockClient(r).client, env });
    expect(b.ok && b.recipe.servings).toBeNull();
  });

  it("reports token usage for cost tracking", async () => {
    const usage: unknown[] = [];
    await extractWithClaude({ kind: "text", text: "x" }, { client: mockClient(recorded("found")).client, env, onUsage: (u) => usage.push(u) });
    expect(usage).toEqual([{ model: "claude-opus-5-5", inputTokens: 1650, outputTokens: 120 }]);
  });
});
