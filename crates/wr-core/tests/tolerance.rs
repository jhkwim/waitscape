//! 처음 보는 훅 이벤트(#269): CLI가 새 이벤트·필드를 보내도 판정이 그대로여야 한다.
//! 같은 입력을 두 번 stage하고 한쪽 events.jsonl에만 모르는 줄을 덧붙여 sessions를 비교한다.
//! `last`(마지막 이벤트 시각)만 달라도 된다. (커밋된 fixtures/input은 그대로 — server.py 동등성 스냅샷과 무관)

include!("support/runner.rs");

fn sessions_at(work: &Path, root: &Path) -> Value {
    let cfg = load(&root.join("fixtures/fixture.json"));
    std::env::set_var("TZ", cfg["tz"].as_str().unwrap());
    let now = cfg["now"].as_f64().unwrap();
    let mut e = engine(work, cfg["home"].as_str().unwrap(), now, SourceMode::Hooks);
    serde_json::to_value(e.state_at(now)).unwrap()["sessions"].clone()
}

#[test]
fn unknown_hook_events_are_ignored() {
    let root = repo_root();
    let secrets = fake_secrets(&root);
    let now = load(&root.join("fixtures/fixture.json"))["now"].as_f64().unwrap();
    let (a, b) = (temp_dir("tol-a"), temp_dir("tol-b"));
    stage(&root.join("fixtures/input"), &a, &secrets);
    stage(&root.join("fixtures/input"), &b, &secrets);

    let t = now - 1.0;
    let odd = [
        json!({"ts": t, "sid": "fx-flow", "cwd": "/Users/alex/dev/shop-api", "event": "PreCompact", "trigger": "auto"}),
        json!({"ts": t, "sid": "fx-done", "cwd": "/Users/alex/dev/blog", "event": "FutureEvent", "payload": {"x": 1}}),
        json!({"ts": t, "sid": "fx-flow", "event": "PostCompact"}),
        json!({"ts": t, "event": "FutureEvent"}),
        json!({"ts": "어제", "sid": "fx-done", "event": "FutureEvent"}),
        json!({"ts": t, "sid": 42, "event": ["FutureEvent"]}),
        json!(["배열 줄"]),
    ];
    let mut raw = std::fs::read(b.join("events.jsonl")).unwrap();
    for v in &odd {
        raw.extend_from_slice(v.to_string().as_bytes());
        raw.push(b'\n');
    }
    raw.extend_from_slice(b"JSON \xec\x95\x84\xeb\x8b\x98 {\n");
    std::fs::write(b.join("events.jsonl"), raw).unwrap();

    let (sa, sb) = (sessions_at(&a, &root), sessions_at(&b, &root));
    assert!(sa.as_array().is_some_and(|v| !v.is_empty()));
    let text = sb.to_string();
    assert!(secrets.iter().all(|(_, v)| !text.contains(v.as_str())), "가짜 시크릿 노출");
    let by_sid = |s: &Value| -> std::collections::BTreeMap<String, Value> {
        s.as_array()
            .unwrap()
            .iter()
            .map(|x| (x["sid"].as_str().unwrap_or("").to_string(), x.clone()))
            .collect()
    };
    let (ma, mb) = (by_sid(&sa), by_sid(&sb));
    let mut bad = vec![];
    for k in ma.keys().chain(mb.keys()).collect::<std::collections::BTreeSet<_>>() {
        match (ma.get(k), mb.get(k)) {
            (Some(x), Some(y)) if x != y => {
                let mut out = vec![];
                diff(x, y, k, &mut out, &["last"]); // last = 마지막 이벤트 시각(모르는 이벤트도 활동으로 본다)
                bad.extend(out.into_iter().take(5));
            }
            (Some(_), None) => bad.push(format!("{k}: 사라짐")),
            (None, Some(_)) => bad.push(format!("{k}: 새로 생김")),
            _ => {}
        }
    }
    std::fs::remove_dir_all(&a).ok();
    std::fs::remove_dir_all(&b).ok();
    assert!(bad.is_empty(), "모르는 훅 이벤트가 판정을 바꿈:\n{}", bad.join("\n"));
}
