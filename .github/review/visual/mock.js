/* 화면 검수(visual_review.sh)용 가짜 Tauri 백엔드 — 세션·한도·퇴근 일보 모두 **가짜 데이터**(실제 기기·계정 정보 없음). capture.js가 index.html <head>에 끼운다.
   쿼리: ?mode=studio(모드) · ?five=70(5시간 한도 %, none=한도 없음, 100=정전) · ?rs=2.6(리셋까지 시간) · ?wk=20(주간 %) · ?lang=en
   ?old=1(세션 시작 70분 앞당김, ?old=N → N분) · ?noask=1(질문 없이 모두 작업) · ?ask2=1(질문 두 명) · ?stall=1(로봇 멈춤 의심) · ?slowtool=1(로봇 ⏳ 명령 기다리는 중)
   ?risk=1(landing이 위험한 권한 요청 🗑️ + 로봇이 방금 강제 push → 💂 경비원, &tiny=guard면 계속) · ?risk=warn(landing이 주의할 권한 요청 ⬆️ push) · ?risk=guard(질문 없이 로봇 강제 push만)
   ?tools=N(도구 수 N부터 1초에 1씩) · ?turn=1(30초마다 새 턴) · ?daylog=1(퇴근 일보 fixture) · ?role=widget(미니 보기 창)
   ?idle=N(일하던 두 세션이 N분째 쉼, &done=1이면 완료 뒤 쉼으로 바뀐 세션) · ?wake=S(S초 뒤 다시 일함)
   ?upd=1(새 버전 0.7.0 있음 — 배너·미니 보기 🎁 · [지금 업데이트]는 내려받기 42%에서 멈춤) · ?just=1(방금 이 버전으로 올린 뒤 「올랐어요」 카드)
   ?askkind=permission|question(질문 세션의 종류 · permission이면 note = 허락받을 도구 설명) · ?guess=1(그 질문이 추정) · ?hooks=partial(훅 일부만 등록 → 재설치 안내 창, #120)
   ?inbox=1(관제 인박스: 🔑 권한(cmux 세션) · ❓ 질문 · 💤 멈춤 · ✉️ 확인 안 한 완료 2 — 다음 칩·눈치·업무 모드 "다음에 볼 것") · ?inbox=2(질문 없이 멈춤 1 · 완료 4 — 전광판·결재함) · 두 장면 모두 🧪 테스트 통과·실패 완료 하나씩
   ?nunchi=1(🙈 눈치 모드로 시작) · ?nxlong=1(눈치 모드 긴 연출 — B 키로 퇴근·출근) · ?m=work(모드 덮어쓰기 — --extra는 mode=studio가 앞에 붙으므로)
   ?seed=shop(스튜디오 상점·꾸미기 저장 fixture, #197: 자금 4,200 · Lv.5 · 사장실 화분·커피머신(옛 상점) · 2F 사장실 사옥 소품 4개 · 1F 로비 소파·정수기·시계 · 뽑기 5종·🧩 조각 7·⭐ 천장 31/40 · waitscape 층 포스터·화분·선인장 · api-server 층 러그 — 열 때마다 덮어씀) */
(() => {
  const q = new URLSearchParams(location.search);
  if (q.get("seed") === "shop") try {
    const now = Math.floor(Date.now() / 1000), ns = "mode:studio:";
    localStorage.setItem(ns + "save", JSON.stringify({ funds: 4200, earned: 30000, dones: { "1d18e2": 20, "4ddee2": 12, "8bbce2": 8 }, doneN: 40, shop: { plant: 1, coffee: 1 } }));
    localStorage.setItem(ns + "decor", JSON.stringify({ v: 1, fl: {
      waitscape: { s: { W1: "poster", F1: "plant", D1: "cactus" }, at: { W1: now - 86400, F1: now - 3 * 86400, D1: now - 3600 }, seen: now },
      "api-server": { s: { F2: "rug" }, at: { F2: now - 86400 }, seen: now },
      ":boss": { s: { W1: "of_portrait", W2: "of_motto", F1: "of_coffee", F2: "of_trophy" }, at: { W1: now - 86400, W2: now - 86400, F1: now - 3 * 86400, F2: now - 86400 }, seen: now },
      ":lobby": { s: { W1: "clock", F1: "of_sofa", F2: "of_water" }, at: { W1: now - 86400, W2: now - 86400, F1: now - 86400, F2: now - 86400 }, seen: now } }, wh: {}, last: null, sp: "" }));
    localStorage.setItem(ns + "gacha", JSON.stringify({ v: 1, own: { cone: { n: 3, t: now - 9e4 }, ribbon: { n: 2, t: now - 8e4 }, phones: { n: 1, t: now - 7e4 }, ga_duck: { n: 4, t: now - 6e4 }, ga_globe: { n: 1, t: now - 5e4 } },
      wear: {}, n: 11, spent: 1650, back: 0, last: null, pity: 31, sh: 7 }));   // 🧩 조각 7(흔함·드묾 하나 교환 가능) · ⭐ 전설까지 9번
  } catch {}
  const ROLE = q.get("role") === "widget" ? "widget" : "main";
  const T0 = Date.now() / 1000;
  function mkState(now) {
    const S = [];
    const OLD = q.has("old") ? (+q.get("old") > 1 ? +q.get("old") : 70) * 60 : 0;   // ?old=1 → 70분 더 일찍 시작(?old=N → N분)
    /* ?turn=1: 일하는 세션은 30초마다 새 턴(started = 이번 턴 시작 · tools = 40부터 1초에 3씩, 턴이 바뀌면 다시 40). 첫 턴은 원래 started(?old 반영) */
    const TURN = (st, t) => { if (!q.has("turn") || (st !== "working" && st !== "needs_input")) return {}; const el = t - T0, k = Math.floor(el / 30), ph = el % 30; return Object.assign({ tools: 40 + Math.floor(ph * 3) }, k > 0 ? { started: t - ph, _turnK: k } : {}); };
    const add = (sid, project, provider, status, extra) => S.push((o => (OLD && !o._turnK && (o.started -= OLD), o))(Object.assign({ sid, project, provider, status, since: now - 60, started: now - 600, run: 0, agents: [], activity: [], kinds: { edit: 4, read: 3, bash: 2 }, tools: 12, todos: [], trail: [], cwd: "/x/" + project }, extra, q.has("tools") ? { tools: +q.get("tools") + Math.floor(now - T0) } : {}, TURN(status, now))));
    add("8bbce2", "landing", "claude", q.has("noask") ? "working" : "needs_input", { note: "배포 전에 DB 마이그레이션 실행해도 될까요?", since: T0 - 48, started: T0 - 900, ctx: 31 });
    add("1d18e2", "waitscape", "claude", "working", { started: T0 - 1520, since: T0 - 1520, ctx: 87, activity: [{ icon: "✏️", text: "web/modes/studio/mode.js 수정", ts: now - 3 }] });
    add("4ddee2", "api-server", "codex", "working", { started: T0 - 760, since: T0 - 760, ctx: 54, activity: [{ icon: "⚡", text: "cargo test --workspace", ts: now - 2 }] });
    add("1000e2", "docs", "gemini", "done", { started: T0 - 562, since: T0 - 150, run: 412 });
    if (q.has("many")) for (let i = 0; i < (+q.get("many") || 8); i++) add("7a" + String(i).padStart(4, "0"), "proj-" + (i + 1), ["claude", "codex", "gemini"][i % 3], "working", { started: T0 - 300 - i * 40, since: T0 - 300 - i * 40, ctx: 20 + i * 5 });   // ?many=N: 일하는 세션 N개 더(층 수 설정 #201)
    if (q.has("answer")) { const x = S.find(x => x.sid === "8bbce2"), qa = T0 + 2, an = qa + +q.get("answer"); Object.assign(x, now < qa ? { status: "working", since: T0 - 30 } : now < an ? { status: "needs_input", since: qa } : { status: "working", since: an }); }   // ?answer=N: 일하다 2초 뒤 질문 → N초 뒤 답함(N ≤ 60이면 ⚡ 빠른 답장)
    if (q.has("team")) {   // ?team=N: 1d18e2가 서브에이전트 3명과 회의 → #1이 페이지를 연 뒤 N초에 끝남(✉️ 결과 봉투 전달, 소수 가능) · &all=1이면 셋 다 N초 간격으로 끝남(만세까지)
      const x = S.find(x => x.sid === "1d18e2"), n = +q.get("team") || 3, all = q.has("all");
      const el = performance.now() / 1000;   // 경과는 performance 시계로(화면 검수는 Date를 고정함)
      const ag = (j, desc, end) => { const done = end != null && el >= end; return { aid: "a" + j, type: j ? "Explore" : "general-purpose", desc, bg: false, status: done ? "done" : "running", since: T0 - 40, ...(done ? { ended: now } : {}), tools: 5 + j, now: done ? null : { icon: "🔎", text: "Grep scan.rs", kind: "read" }, recent: [], last: now - 1 }; };
      x.agents = [ag(0, "스튜디오 봉투 연출 찾기", n), ag(1, "목업 장면 확인", all ? 2 * n : null), ag(2, "문서 갱신 위치", all ? 3 * n : null)];
      x.status = x.agents.some(a => a.status === "running") ? "agents" : "done";
    }
    if (q.has("fin")) { const x = S.find(x => x.sid === "4ddee2"), at = T0 + +q.get("fin"); if (now >= at) Object.assign(x, { status: "done", since: at, run: 700 }); }   // ?fin=N: api-server가 N초 뒤 완료(🤝 층 너머 하이파이브)
    if (q.has("askkind")) { const x = S.find(x => x.sid === "8bbce2"), k = q.get("askkind"); x.ask = k; x.source = "hook"; if (k === "permission") x.note = "DB 마이그레이션 실행"; }   // #120 질문 종류
    if (q.has("guess")) Object.assign(S.find(x => x.sid === "8bbce2"), { confidence: "guess" });
    if (q.has("ask2")) Object.assign(S.find(x => x.sid === "4ddee2"), { status: "needs_input", since: T0 - 30, note: "테스트 먼저 돌려도 될까요?" });   // ?ask2=1: 질문 두 명(뒷사람은 자기 층에서 순서 대기)
    /* ?idle=N: 일하던 두 세션(waitscape·api-server)이 N분째 쉬는 중 · ?wake=S: 페이지를 연 지 S초 뒤 다시 일함(😴 졸음·❗ 화들짝 확인, #106) */
    if (q.has("idle")) S.filter(x => x.sid === "1d18e2" || x.sid === "4ddee2").forEach(x => { const w = q.has("wake") && now - T0 >= +q.get("wake"); Object.assign(x, w ? { status: "working", since: T0 + +q.get("wake") } : q.has("done") ? { status: "done", since: T0 - (+q.get("idle") || 15) * 60 - 300 } : { status: "idle", since: T0 - (+q.get("idle") || 15) * 60 }); });   // &done=1: 완료 뒤 5분이 지나 쉼이 된 세션(since = 완료 시각)
    if (q.has("inbox") && q.get("inbox") === "2") {   // ?inbox=2: 질문 없이 💤 멈춤 1 · ✉️ 확인 안 한 완료 4(오래 걸린 일 1) — 🎫 사장님 모니터 전광판·📥 결재함이 말풍선에 안 가린 모습
      Object.assign(S.find(x => x.sid === "1d18e2"), { health: { level: "stall", secs: 420, tool: "Bash" }, last: T0 - 420 });
      add("5eaa01", "notes", "claude", "done", { started: T0 - 2400, since: T0 - 1800, run: 600, prompt: "회의록 정리" });
      add("5eaa02", "blog", "claude", "done", { started: T0 - 900, since: T0 - 700, run: 200, prompt: "오타 고치기", test: "pass" });
      add("5eaa03", "infra", "claude", "done", { started: T0 - 800, since: T0 - 500, run: 300, prompt: "로그 정리", test: "fail" });
      S.find(x => x.sid === "1000e2").test = "pass";   // 🧪 테스트 배지(#138)
    } else if (q.has("inbox")) {   // ?inbox=1: 권한 1(cmux에서 연 세션) · 질문 1 · 멈춤 1 · 확인 안 한 완료 2
      Object.assign(S.find(x => x.sid === "8bbce2"), { status: "needs_input", ask: "permission", source: "hook", note: "Bash: npm run migrate", since: T0 - 400, jump: { mux: { kind: "cmux", workspace: "workspace:2" } } });
      Object.assign(S.find(x => x.sid === "4ddee2"), { status: "needs_input", ask: "question", since: T0 - 95, note: "테스트 먼저 돌려도 될까요?" });
      Object.assign(S.find(x => x.sid === "1d18e2"), { health: { level: "stall", secs: 420, tool: "Bash" }, last: T0 - 420 });
      add("5eaa01", "notes", "claude", "done", { started: T0 - 2400, since: T0 - 1800, run: 600, prompt: "회의록 정리", test: "fail" });
      S.find(x => x.sid === "1000e2").test = "pass";   // 🧪 테스트 배지(#138)
    }
    if (q.has("stall")) S.find(x => x.sid === "4ddee2").health = { level: "stall", secs: 420, tool: "Bash" };
    if (q.has("slowtool")) S.find(x => x.sid === "4ddee2").health = { level: "slow", secs: 190, tool: "Bash" };   // ?slowtool=1: 로봇이 Bash 3분째(⏳ #271)   // ?stall=1: 로봇(api-server)이 멈춤 의심
    if (q.has("risk")) {   // 💂🚦 위험 판정(#263·#267) — 분류 코드만(원문 없음)
      const w = q.get("risk") === "warn", g = q.get("risk") === "guard", x = S.find(x => x.sid === "8bbce2"), r = S.find(x => x.sid === "4ddee2");
      x.tools = x.tools || 57; if (!g) Object.assign(x, { status: "needs_input", ask: "permission", source: "hook", note: w ? "Bash: git push origin main" : "Bash: rm -rf dist", since: T0 - 20,
        risk: w ? { lvl: "warn", codes: ["push"], n: x.tools, ts: T0 - 20 } : { lvl: "danger", codes: ["del"], n: x.tools, ts: T0 - 20 } });
      if (!w) { r.tools = r.tools || 120; r.risk = { lvl: "danger", codes: ["force"], n: r.tools, ts: T0 - 5 }; }
    }
    const five = q.get("five");
    const rs = +(q.get("rs") || 2.6) * 3600;
    return { now, sessions: S, done_today: 3, today_agents: 2, hooks: { installed: true, last_event_age: 3 },
      limits: five === "none" ? {} : { five_hour: { used_percentage: +(five || 70), resets_at: T0 + rs }, seven_day: { used_percentage: +(q.get("wk") || 20), resets_at: T0 + 4.2 * 86400 } },
      limits_src: "statusline", limits_ts: now - 10, poll: { on: false, err: null },
      providers: [{ id: "claude", name: "Claude", capabilities: { subagents: true, limits: true, todos: true, tokens: true } }, { id: "codex", name: "Codex", capabilities: {} }, { id: "gemini", name: "Gemini", capabilities: {} }] };
  }
  const DAYLOG = {"big": [{"job": "큰 리팩터링", "project": "bigrepo", "provider": "claude", "run": 2900, "sid": "fx-big", "t": 1792519100}, {"job": "API 구조 조사해줘", "project": "api-server", "provider": "claude", "run": 890, "sid": "fx-party", "t": 1792519190}, {"by_ai": true, "job": "환불 로직 분리", "project": "shop-api", "provider": "codex", "run": 770, "sid": "codex-4821-1792518300000-0a1b2c3d", "t": 1792519080}, {"job": "어제 하던 것", "project": "yesterday", "provider": "claude", "run": 600, "sid": "fx-yday", "t": 1792505400}, {"by_ai": true, "job": "로그인 버그 고쳐줘", "project": "report-cheer", "provider": "claude", "run": 360, "sid": "fx-mcp-cheer", "t": 1792518860}], "big_count": 5, "cheers": [{"provider": "claude", "sid": "fx-mcp-cheer", "t": 1792518860, "text": "세션 만료까지 깔끔히 정리했어요"}, {"provider": "codex", "sid": "codex-4821-1792518300000-0a1b2c3d", "t": 1792519080, "text": "환불 버그까지 잡았어요"}], "day": "2026-10-20", "done": 12, "end": 1792522800.0, "first": 1792504800, "last": 1792519195, "last_call": {"project": "login-app", "provider": "claude", "sid": "fx-read", "t": 1792519195}, "limits": {"peak": 63.0, "resets": [], "samples": [{"five_hour": 63.0, "five_hour_resets": 1792530600.0, "seven_day": 27.0, "seven_day_resets": 1792929600.0, "t": 1792519200}], "weekly": {"from": 27.0, "to": 27.0}}, "mvp": {"done": 2, "project": "shop-api", "provider": "claude", "sid": "fx-flow", "work": 110}, "now": 1792519260, "outage_count": 0, "outages": [], "prev": {"day": "2026-10-19", "done": 0, "ready": false, "ready_at": null, "seen": null, "unseen": false}, "quiet": 65, "ready": false, "ready_at": null, "reason": null, "rule": {"after_hour": 12, "big_min": 10, "day_hour": 4, "keep_days": 14, "quiet_min": 45}, "seen": null, "start": 1792436400.0, "today": true, "unseen": false, "v": 1, "wait": {"avg": 51.5, "n": 2}, "work": 5980, "workers": [{"done": 2, "project": "shop-api", "provider": "claude", "sid": "fx-flow", "work": 110}, {"done": 1, "project": "bigrepo", "provider": "claude", "sid": "fx-big", "work": 2900}, {"done": 1, "project": "api-server", "provider": "claude", "sid": "fx-party", "work": 890}, {"done": 1, "project": "shop-api", "provider": "codex", "sid": "codex-4821-1792518300000-0a1b2c3d", "work": 770}, {"done": 1, "project": "yesterday", "provider": "claude", "sid": "fx-yday", "work": 600}, {"done": 1, "project": "report-cheer", "provider": "claude", "sid": "fx-mcp-cheer", "work": 360}, {"done": 1, "project": "notes", "provider": "claude", "sid": "fx-idle", "work": 200}, {"done": 1, "project": "blog", "provider": "claude", "sid": "fx-done", "work": 70}, {"done": 1, "project": "cmux-app", "provider": "claude", "sid": "fx-cmux", "work": 50}, {"done": 1, "project": "ghosts", "provider": "claude", "sid": "fx-stale", "work": 20}, {"done": 1, "project": "cmd", "provider": "claude", "sid": "fx-cmd", "work": 10}]};
  const cbs = {}; let nid = 1; const L = {};
  const UPD = q.has("upd") || q.has("just");
  const lang = q.get("lang") || "ko";
  const settings = { usageLookup: false, notify: { done: true, input: true, stall: true, memo: true }, quiet: false, langPref: lang, lang, autostart: false,
    terminal: "auto", modes: {}, widget: false, hideProjects: [], hideBuiltin: true, activeOnly: true, recentMinutes: 30, updateCheck: false, nunchi: q.has("nunchi"), nunchiKey: "Control+KeyQ", nunchiLong: q.has("nxlong"), nunchiTheme: "system", nunchiGlobal: true, inboxKey: "Control+Shift+KeyN", inboxGlobal: true };
  const fire = (event, payload) => (L[event] || []).forEach(h => cbs[h] && cbs[h]({ event, payload }));
  setInterval(() => fire("state", mkState(Date.now() / 1000)), 1000);
  async function listModes() {
    const idx = await (await fetch("modes/index.json")).json(), modes = [];
    for (const d of idx.builtin) modes.push({ dir: d, source: "builtin", manifest: await (await fetch(`modes/${d}/mode.json`)).json() });
    return { modes, userDir: "~/modes", devDirs: [] };
  }
  const H = {
    get_state: () => mkState(Date.now() / 1000),
    get_settings: () => settings, set_settings: ({ patch }) => { Object.assign(settings, patch); return { ...settings }; },
    get_brand: () => ({ name: "Waitscape", identifier: "io.github.jhkwim.waitscape" }), list_modes: listModes,
    app_info: () => ({ version: "0.4.2", features: { updater: UPD, terminalJump: true }, updateReady: UPD }),
    nunchi_status: ({ which }) => which === "inbox" ? { key: settings.inboxKey, ok: true, err: null } : { key: settings.nunchiKey, ok: true, err: null },
    update_status: () => UPD && q.has("upd") ? { compiled: true, ready: true, current: "0.4.2", phase: "", available: { version: "0.7.0", notes: "🎰 가짜 요약 한 줄이에요.\n🦊 두 번째 줄이에요.\n\n자세한 내용은 GitHub 릴리스 페이지에서 볼 수 있어요." } } : { compiled: UPD, ready: UPD, current: "0.4.2", available: null },
    update_install: () => { setTimeout(() => fire("update-progress", { phase: "downloading", pct: 42, got: 4, total: 10 }), 0); return new Promise(() => {}); }, notify: () => null, set_tray_modes: () => null, usage_status: () => ({}), hooks_status: () => q.get("hooks") === "partial" ? { status: { installed: true, complete: false, stale: false, legacy: false, count: 9 } } : { status: { installed: true, complete: true, stale: false, legacy: false, count: 10 } },
    open_terminal: () => ({ result: "opened" }), open_widget: () => null, close_widget: () => null, widget_resize: () => null,
    get_daylog: () => { if (!q.has("daylog")) return { error: "off" };   // ?daylog=1: 저장소 fixtures/expected/daylog.today.json 본문을 오늘 날짜로(📋 퇴근 일보 연출 시험)
      const n = Date.now() / 1000, d = new Date((n - 4 * 3600) * 1000), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, st = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 4).getTime() / 1000;
      return Object.assign(JSON.parse(JSON.stringify(DAYLOG)), { day, today: true, start: st, end: st + 86400, now: n, prev: null }); }, daylog_seen: () => null, mcp_status: () => ({}),
    context_menu: () => null, menu_action: () => null, return_mini: () => true, clear_return_mini: () => null,
    "plugin:event|listen": ({ event, handler }) => { (L[event] ||= []).push(handler); return nid++; },
    "plugin:event|unlisten": () => null, "plugin:window|start_dragging": () => null,
  };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: ROLE } },
    transformCallback: fn => { const id = nid++; cbs[id] = fn; return id; },
    invoke: async (cmd, args) => { if (cmd in H) return H[cmd](args || {}); console.warn("[mock] 모르는 명령", cmd); return null; },
  };
  if (q.has("just")) try { localStorage.setItem("update:just", JSON.stringify({ to: "0.4.2", from: "0.4.1", notes: "🎰 가짜 요약 한 줄이에요.\n🦊 두 번째 줄이에요.\n\n자세한 내용은 GitHub 릴리스 페이지에서 볼 수 있어요." })); } catch {}
  try { localStorage.setItem("onboarded", "1"); localStorage.setItem("onb:hooks", "1"); localStorage.setItem("mode", q.get("m") || q.get("mode") || "studio"); } catch {}
})();
