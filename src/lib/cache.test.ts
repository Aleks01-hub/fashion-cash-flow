/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { saveCache } from "./cache.ts";

test("a cópia local é gravada como JSON", () => {
  const saved = new Map<string, string>();
  saveCache("chave", [1, 2], { setItem: (key, value) => void saved.set(key, value) });
  assert.equal(saved.get("chave"), "[1,2]");
});

test("navegador sem espaço não derruba a tela", () => {
  const full = {
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  assert.doesNotThrow(() => saveCache("chave", ["foto"], full));
});
