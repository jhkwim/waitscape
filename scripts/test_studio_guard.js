#!/usr/bin/env node
// 💂 경비원(#263) · 🚦 위험 권한 말풍선(#267) 테스트 (Node만): node scripts/test_studio_guard.js
// core-lib.js의 riskOf·riskAsk·riskText와 studio mode.js의 GUARD·guardNew를 떼어 실행한다(DOM 없이).
const fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const lib = fs.readFileSync(path.join(root, "web/core/core-lib.js"), "utf8");
const src = fs.readFileSync(path.join(root, "web/modes/studio/mode.js"), "utf8");
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, "못 찾음: " + a); return s.slice(i, j); };

// core-lib: RISK_CODES ~ riskText (lang은 바깥에서 줌)
const RK = lib.slice(lib.indexOf("const RISK_CODES"), lib.indexOf("\n", lib.indexOf("const riskText =")));
assert.ok(RK.startsWith("const RISK_CODES") && RK.includes("const riskAsk"), "core-lib 위험 함수");
const mk = lang => new Function("lang", RK + "\nreturn { riskOf, riskAsk, riskText };")(lang);
const C = mk("ko"), E = mk("en");
const R = (lvl, codes, n = 5, ts = 100) => ({ lvl, codes, n, ts });

assert.deepStrictEqual(C.riskOf({ risk: R("danger", ["del"]) }), R("danger", ["del"]));
assert.strictEqual(C.riskOf({ risk: R("info", ["del"]) }), null);       // 모르는 단계
assert.strictEqual(C.riskOf({ risk: R("danger", ["zzz"]) }), null);     // 모르는 코드뿐
assert.strictEqual(C.riskOf({ risk: R("danger", "del") }), null);       // 배열 아님
assert.strictEqual(C.riskOf({}), null);
assert.strictEqual(C.riskOf(null), null);
// riskAsk: 권한 질문이 바로 그 도구일 때만
const ask = (o) => Object.assign({ status: "needs_input", ask: "permission", tools: 5, risk: R("warn", ["push"]) }, o);
assert.ok(C.riskAsk(ask({})));
assert.strictEqual(C.riskAsk(ask({ tools: 6 })), null);                 // 지난 도구의 판정
assert.strictEqual(C.riskAsk(ask({ ask: "question" })), null);
assert.strictEqual(C.riskAsk(ask({ status: "working" })), null);
// riskText: 아는 코드만, 언어별
assert.strictEqual(C.riskText(R("danger", ["del", "zzz", "push"])), "🗑️ 삭제 명령 · ⬆️ push");
assert.strictEqual(E.riskText(R("danger", ["force"]), ", "), "⏩ Force push");
assert.strictEqual(C.riskText(null), "");

// studio: GUARD·guardNew (C.riskOf에 의존)
const g = new Function("C", cut(src, "const GUARD =", "\n") + "\n" + cut(src, "const guardNew =", "return out; };") + "return out; };\nreturn { GUARD, guardNew };")(C);
const { GUARD, guardNew } = g;
const S = (sid, r) => ({ sid, risk: r });
const seen = new Map();
assert.deepStrictEqual(guardNew([S("a", R("danger", ["del"], 3, 100))], 105, seen).map(x => x.sid), ["a"]);
assert.strictEqual(guardNew([S("a", R("danger", ["del"], 3, 100))], 106, seen).length, 0);           // 같은 판정은 한 번
assert.strictEqual(guardNew([S("a", R("danger", ["del"], 4, 120))], 125, seen).length, 0);           // 같은 세션 60초 안 반복은 생략
assert.strictEqual(guardNew([S("a", R("danger", ["del"], 5, 170))], 170, seen).length, 1);           // 60초 뒤엔 다시
assert.strictEqual(guardNew([S("b", R("danger", ["sens"], 1, 0))], 0 + GUARD.FRESH + 1, seen).length, 0);   // 오래된 판정(다시 연 화면)
assert.strictEqual(guardNew([S("c", R("warn", ["push"], 1, 10))], 10, seen).length, 0);              // 주의 단계는 출동 안 함
assert.strictEqual(guardNew([S("d", R("danger", ["force"], 1, 10)), S("e", R("danger", ["secret"], 2, 10))], 11, seen).length, 2);
assert.deepStrictEqual(guardNew(null, 0, new Map()), []);

// 본체 연결: 말풍선은 riskAsk·cfg.guard, 표지판·말풍선 글은 txt·esc로만
assert.ok(GUARD.STALE > GUARD.FRESH && src.includes("now - gQ[0].r.ts > GUARD.STALE"), "기다린 알림 버림");
assert.ok(src.includes("same = it => !!akR && it.sid === ak && it.r.n === akR.n"), "말풍선이 바로 그 도구를 물을 때만 넘김");
assert.ok(src.includes("const rk = cfg.guard !== false && C.riskAsk(s)"), "말풍선 조건");
assert.ok(src.includes("${esc(C.riskText(rk))}"), "말풍선 글은 esc");
assert.ok(/txt\(c\.sign\.firstChild, "🚨 " \+ what\)/.test(src), "표지판 글은 txt");
assert.ok(src.includes('chime(L.riskAsk(s) ? "risk" : "input")') || fs.readFileSync(path.join(root, "web/core/core.js"), "utf8").includes('chime(L.riskAsk(s) ? "risk" : "input")'), "알림음");
assert.ok(/data-act="guardcfg"/.test(src) && src.includes('act === "guardcfg"'), "끄기 토글");
console.log("ok · studio guard");
