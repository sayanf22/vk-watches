// Unit test for src/server/ipkey.ts. Needs Node with TypeScript type stripping (22.18+):
//   & "$env:TEMP\vk-node22\node.exe" --test e2e/ipkey_test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { limitKey } from "../src/server/ipkey.ts";

test("IPv4 and unknown stay as they are", () => {
  assert.equal(limitKey("203.0.113.9"), "203.0.113.9");
  assert.equal(limitKey(" 203.0.113.9 "), "203.0.113.9");
  assert.equal(limitKey("unknown"), "unknown");
});

test("IPv6 is grouped by /64", () => {
  assert.equal(limitKey("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2::/64");
  assert.equal(limitKey("2001:0db8:0001:0002::1"), "2001:db8:1:2::/64");
  assert.equal(limitKey("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(limitKey("::1"), "0:0:0:0::/64");
  assert.equal(limitKey("::"), "0:0:0:0::/64");
  assert.equal(limitKey("2001:DB8:1:2::ABCD"), "2001:db8:1:2::/64");
  assert.equal(limitKey("2001:db8:1:2:3:4:1.2.3.4"), "2001:db8:1:2::/64");
});

test("two addresses in one /64 share a key, other /64s don't", () => {
  assert.equal(limitKey("2400:1a00:b1:4f2c::1"), limitKey("2400:1a00:b1:4f2c:9e2:77ff:fe10:1"));
  assert.notEqual(limitKey("2400:1a00:b1:4f2c::1"), limitKey("2400:1a00:b1:4f2d::1"));
});

test("IPv4-mapped IPv6 is the IPv4 address", () => {
  assert.equal(limitKey("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(limitKey("::FFFF:203.0.113.9"), "203.0.113.9");
});

test("unparsable input is returned as is (lowercased)", () => {
  assert.equal(limitKey("1::2::3"), "1::2::3");
  assert.equal(limitKey("zz::1"), "zz::1");
  assert.equal(limitKey("1:2:3"), "1:2:3");
});
