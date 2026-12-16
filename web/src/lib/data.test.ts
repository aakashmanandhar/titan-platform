import { describe, expect, it } from "vitest";
import { shardOf } from "./data";

// Reference values from ml/titan_ml/export.py::shard_of; the app and the exporter must agree.
describe("shardOf (parity with Python)", () => {
  it.each([
    ["3017620422003", "21"],
    ["12345678", "37"],
    ["0", "35"],
    ["5060469985879", "00"],
  ])("%s -> %s", (code, shard) => expect(shardOf(code)).toBe(shard));
});
