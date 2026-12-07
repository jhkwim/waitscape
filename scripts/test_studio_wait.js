#!/usr/bin/env node
// ⏳ 명령 기다리는 중(#271) 테스트 (Node만): node scripts/test_studio_wait.js
// web/modes/studio/mode.js에서 waitTool만 떼어 실행한다(DOM 없이).
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "web/modes/studio/mode.js"), "utf8");
const i = src.indexOf("const waitTool = s =>"), j = src.indexOf("\n", i);
assert.ok(i > 0, "waitTool을 못 찾음");
const waitTool = new Function(src.slice(i, j) + "\nreturn waitTool;")();

// 2~10분째 도는 도구(slow + tool)만 ⏳ — 도구 이름
assert.strictEqual(waitTool({ health: { level: "slow", tool: "Bash", secs: 190 } }), "Bash");
assert.strictEqual(waitTool({ health: { level: "slow", tool: "mcp__x__y", secs: 300 } }), "mcp__x__y");
// 도구 없이 조용함(AI가 생각 중) → 지금처럼 "생각이 길어요"
assert.strictEqual(waitTool({ health: { level: "slow", tool: null, secs: 200 } }), null);
assert.strictEqual(waitTool({ health: { level: "slow", secs: 200 } }), null);
// 10분↑(stall)은 그대로 💤
assert.strictEqual(waitTool({ health: { level: "stall", tool: "Bash", secs: 700 } }), null);
// 이상한 값
assert.strictEqual(waitTool({ health: null }), null);
assert.strictEqual(waitTool({}), null);
assert.strictEqual(waitTool(null), null);
assert.strictEqual(waitTool({ health: { level: "slow", tool: 3 } }), null);
assert.strictEqual(waitTool({ health: { level: "slow", tool: "" } }), null);

// 본체 연결: 칩과 자리 연출이 waitTool을 씀, 도구 이름은 esc·cut으로만
assert.ok(/waitTool\(f\.s\) \? \[X\("⏳ 명령 기다리는 중"/.test(src), "칩");
assert.ok(/const wt = waitTool\(f\.s\);\s*\n\s*if \(wt\) \{/.test(src), "자리 연출");
assert.ok(src.includes("esc(X(`${cut(wt, 10)}"), "도구 이름은 esc·cut");
console.log("ok · studio wait");
