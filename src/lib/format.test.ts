/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { dateOnly, localDay, parseMoney } from "./format.ts";

// Fixa o fuso do Brasil, onde os erros de data aparecem (a máquina de teste costuma estar em UTC).
process.env["TZ"] = "America/Fortaleza";
test("uma venda feita à noite conta no dia local, não no dia de Londres", () => {
  assert.equal(localDay("2026-12-09T01:30:00Z"), "2026-12-08");
  assert.equal(localDay("2026-12-08T12:00:00Z"), "2026-12-08");
});

test("um vencimento sem horário é mostrado no próprio dia", () => {
  assert.equal(dateOnly("2030-01-31"), "31/01/2030");
});

test("valores digitados com vírgula ou ponto viram o mesmo número", () => {
  assert.equal(parseMoney("10,50"), 10.5);
  assert.equal(parseMoney("10.50"), 10.5);
  assert.equal(parseMoney("1.234,56"), 1234.56);
  assert.equal(parseMoney("1.234"), 1234);
  assert.equal(parseMoney("R$ 80"), 80);
  assert.equal(parseMoney(""), 0);
});
