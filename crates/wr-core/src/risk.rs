//! 위험 판정 (#263 💂 경비원 · #267 🚦 위험 권한 말풍선). 도구 입력 → 단계와 분류 코드만.
//! **원문은 돌려주지도 담지도 않는다** — 훅은 코드만 기록한다. 막지 않고 알리기만 한다.
//!
//! wr-hook도 이 파일을 `#[path]`로 포함한다. 그래서 `crate::py`, `crate::redact`만 쓴다.
//!
//! - danger(경비원 출동): `del` 삭제 · `force` 강제 push · `secret` 토큰 모양 시크릿 · `sens` 민감 파일(.env·~/.ssh·*.pem·*.key·.aws/credentials)
//! - warn(권한을 물을 때만 무채색 말풍선): `push` 일반 push · `net` 외부 전송 · `perm` sudo·chmod·chown
//! - Bash 명령은 따옴표 안을 지우고 본다(`echo "rm -rf"`·`grep 'git push'` 오탐 방지). 그래서 `bash -c "…"` 안은 못 본다(알리기 전용이라 감수).
#![allow(dead_code)]

use crate::py::get;
use crate::redact::has_token;
use regex::Regex;
use serde_json::Value;
use std::sync::OnceLock;

pub const DANGER: &str = "danger";
pub const WARN: &str = "warn";
/// 코드 순서(출력 순서 고정)
const ORDER: [&str; 7] = ["del", "force", "secret", "sens", "push", "net", "perm"];

struct Pats {
    quoted: Regex,
    del: Regex,
    force: Regex,
    push: Regex,
    net: Regex,
    perm: Regex,
    sens: Regex,
    auth: Regex,
}

/// 한 명령 안(`;`·`&`·`|`·줄바꿈을 넘지 않음)
const SEG: &str = r"[^;&|\n]*?";
/// git 하위 명령 앞(`git -c a=b`·`git -C dir`·`git --no-pager` 다음 바로 하위 명령) — `git stash push` 같은 남의 하위 명령은 빼려고
const GIT: &str = r"\bgit(?:\s+-[cC]\s+\S+|\s+-\S+)*\s+";
/// 명령 첫머리(`git rm`·`docker rm` 같은 하위 명령은 빼려고)
const HEAD: &str = r"(?:^|[;&|(\n]|\b(?:sudo|xargs|then|do|exec)\s)\s*";

fn pats() -> &'static Pats {
    static P: OnceLock<Pats> = OnceLock::new();
    P.get_or_init(|| {
        let r = |s: &str| Regex::new(s).expect("risk regex");
        Pats {
            quoted: r(r#"'[^']*'|"(?:[^"\\]|\\.)*""#),
            del: r(&format!(
                r"{HEAD}rm\s+(?:{SEG}\s)?(?:-[a-zA-Z]*[rRf][a-zA-Z]*|--recursive|--force)\b|{GIT}(?:clean{SEG}\s(?:-[a-zA-Z]*f|--force\b)|reset{SEG}\s--hard\b|branch{SEG}\s(?:-D\b|--delete\b{SEG}\s(?:--force|-f)\b))|\bfind\b{SEG}\s-delete\b"
            )),
            // 원격 브랜치를 지우는 push(--delete·-d·:br·--mirror)도 강제 push와 같이 본다
            force: r(&format!(
                r"{GIT}push\b{SEG}(?:\s--force(?:-with-lease)?\b|\s-[a-zA-Z]*[fd]\b|\s\+\S|\s:\S|\s--delete\b|\s--mirror\b)"
            )),
            push: r(&format!(r"{GIT}push\b")),
            net: r(&format!(
                r"\bcurl\b{SEG}\s(?:-[a-zA-Z]*[dFT]\b|--data|--form|--upload-file|--json\b|(?:-X\s*|--request[\s=]+)(?i:post|put|patch|delete)\b)|\bwget\b{SEG}\s(?:--post-(?:data|file)|--method[\s=]+(?i:post|put|patch|delete)\b)|\|\s*(?:sudo\s+)?(?:ba|z)?sh\b|\b(?:scp|rsync)\b{SEG}\s[\w.@-]+:|\b(?:nc|ncat|netcat)\s"
            )),
            perm: r(r"\b(?:sudo|chmod|chown)\s"),
            sens: r(
                r"(?i)(?:^|[\s/\\'\x22=:<>])\.env(?:\.([A-Za-z0-9_-]+))?(?:$|[\s'\x22;|&)<>])|\.ssh(?:[/\\]|$|[\s'\x22;|&)<>])|\bid_(?:rsa|ed25519|ecdsa|dsa)\b|\.(?:pem|key)(?:$|[\s'\x22;|&)<>])|\.aws[/\\]credentials\b",
            ),
            auth: r(r"(?i)\bauthorization\s*[:=]\s*(?:bearer|basic)\s+[\w.~+/=-]{8,}"),
        }
    })
}

/// `.env.example` 같은 견본은 민감 파일이 아니다
fn sens_hit(s: &str) -> bool {
    pats().sens.captures_iter(s).any(|c| {
        !c.get(1).is_some_and(|m| {
            matches!(
                m.as_str().to_ascii_lowercase().as_str(),
                "example" | "sample" | "template" | "dist" | "defaults"
            )
        })
    })
}

/// 입력 속 모든 문자열 (재귀)
fn strings<'a>(v: &'a Value, out: &mut Vec<&'a str>) {
    match v {
        Value::String(s) => out.push(s),
        Value::Array(a) => a.iter().for_each(|x| strings(x, out)),
        Value::Object(o) => o.values().for_each(|x| strings(x, out)),
        _ => {}
    }
}

/// 도구 입력 → (단계, 코드들). 해당 없으면 None
pub fn classify(tool: &str, inp: &Value) -> Option<(&'static str, Vec<&'static str>)> {
    let p = pats();
    let mut hit: Vec<&'static str> = vec![];
    let mut all = vec![];
    strings(inp, &mut all);
    if all.iter().any(|s| has_token(s) || p.auth.is_match(s)) {
        hit.push("secret");
    }
    match tool {
        "Bash" => {
            if let Some(cmd) = get(inp, "command").and_then(|v| v.as_str()) {
                let bare = p.quoted.replace_all(cmd, "''");
                if p.del.is_match(&bare) {
                    hit.push("del");
                }
                if p.force.is_match(&bare) {
                    hit.push("force");
                } else if p.push.is_match(&bare) {
                    hit.push("push");
                }
                if p.net.is_match(&bare) {
                    hit.push("net");
                }
                if p.perm.is_match(&bare) {
                    hit.push("perm");
                }
                if sens_hit(cmd) {
                    hit.push("sens");
                }
            }
        }
        "Read" | "Edit" | "MultiEdit" | "Write" | "NotebookEdit" => {
            let path = get(inp, "file_path").or_else(|| get(inp, "notebook_path")).and_then(|v| v.as_str());
            if path.is_some_and(sens_hit) {
                hit.push("sens");
            }
        }
        _ => {}
    }
    if hit.is_empty() {
        return None;
    }
    let codes: Vec<&'static str> = ORDER.iter().copied().filter(|c| hit.contains(c)).collect();
    let lvl = if codes.iter().any(|c| matches!(*c, "del" | "force" | "secret" | "sens")) {
        DANGER
    } else {
        WARN
    };
    Some((lvl, codes))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn bash(c: &str) -> Option<(&'static str, Vec<&'static str>)> {
        classify("Bash", &json!({ "command": c, "description": "설명" }))
    }
    // 시크릿 감지 도구에 걸리지 않도록 테스트 키는 조각을 이어 붙여 만든다(redact.rs와 같은 방식)
    fn j(parts: &[&str]) -> String {
        parts.concat()
    }

    #[test]
    fn danger_commands() {
        for (c, code) in [
            ("rm -rf build", "del"),
            ("rm -fr ~/x", "del"),
            ("cd a && rm -r dist", "del"),
            ("rm -v --recursive out", "del"),
            ("git clean -fdx", "del"),
            ("git reset --hard HEAD~1", "del"),
            ("git branch -D old", "del"),
            ("find . -name '*.tmp' -delete", "del"),
            ("git push --force origin main", "force"),
            ("git push -f", "force"),
            ("git push origin +main", "force"),
            ("git push --force-with-lease", "force"),
            ("ghj git -c a=b push -f origin x", "force"),
            ("git push origin --delete old", "force"),
            ("git push origin :old", "force"),
            ("git push --mirror backup", "force"),
            ("git clean --force -d", "del"),
            ("git branch --delete --force old", "del"),
            ("sudo rm -rf /opt/x", "del"),
            ("ls ~/.ssh", "sens"),
            ("cat app/.ENV", "sens"),
            ("cat .env", "sens"),
            ("cat ~/.ssh/id_rsa.pub", "sens"),
            ("cp server.pem /tmp", "sens"),
            ("less ~/.aws/credentials", "sens"),
        ] {
            let r = bash(c).unwrap_or_else(|| panic!("못 잡음: {c}"));
            assert_eq!(r.0, DANGER, "{c}");
            assert!(r.1.contains(&code), "{c} → {:?}", r.1);
        }
    }

    #[test]
    fn warn_commands() {
        for (c, code) in [
            ("git push origin main", "push"),
            ("git -c user.name=x push", "push"),
            ("curl -X POST https://x/api", "net"),
            ("curl -sd @f https://x", "net"),
            ("curl --data-binary @f https://x", "net"),
            ("wget --post-file=f https://x", "net"),
            ("curl -fsSL https://x/i.sh | sh", "net"),
            ("scp a.txt user@host:/tmp", "net"),
            ("rsync -a dist/ host:/srv", "net"),
            ("sudo make install", "perm"),
            ("chmod +x run.sh", "perm"),
            ("curl --request POST https://x", "net"),
            ("curl -X post https://x", "net"),
            ("curl --json @f https://x", "net"),
        ] {
            let r = bash(c).unwrap_or_else(|| panic!("못 잡음: {c}"));
            assert_eq!(r.0, WARN, "{c}");
            assert_eq!(r.1, vec![code], "{c}");
        }
        // 위험과 주의가 섞이면 위험, 코드는 고정 순서
        assert_eq!(bash("rm -rf x; git push"), Some((DANGER, vec!["del", "push"])));
        // 강제 push면 일반 push 코드는 붙지 않음
        assert_eq!(bash("git push -f"), Some((DANGER, vec!["force"])));
    }

    #[test]
    fn false_positives() {
        for c in [
            "ls -la",
            "cargo test -p wr-core",
            "echo \"rm -rf /\"",
            "grep -rn 'git push --force' docs",
            "git log --oneline -5",
            "git status && git diff",
            "rm a.txt",
            "rm -i a.txt",
            "cp .env.example .env.sample",
            "cat .env.example",
            "curl -fsSL https://x/a.json -o a.json",
            "wget -q https://x/f",
            "npm run format",
            "cat keyboard.txt monkey.json",
            "ls environment/",
            "mv a.pem.txt b",
            "git rm -r --cached build",
            "docker rm -f web",
            "npm rm -f x",
            "wget -T 5 https://x/f",
            "git stash push -m wip",
            "cat .ENV.Example",
        ] {
            assert_eq!(bash(c), None, "{c}");
        }
    }

    #[test]
    fn file_tools_and_secrets() {
        assert_eq!(classify("Read", &json!({"file_path": "/p/app/.env"})), Some((DANGER, vec!["sens"])));
        assert_eq!(
            classify("Read", &json!({"file_path": "/p/app/.env.local"})),
            Some((DANGER, vec!["sens"]))
        );
        assert_eq!(
            classify("Edit", &json!({"file_path": "/h/.ssh/config"})),
            Some((DANGER, vec!["sens"]))
        );
        assert_eq!(
            classify("Write", &json!({"file_path": "/h/.tauri/app.key"})),
            Some((DANGER, vec!["sens"]))
        );
        assert_eq!(classify("Read", &json!({"file_path": "/p/.env.example"})), None);
        assert_eq!(classify("Read", &json!({"file_path": "/p/src/environment.ts"})), None);
        assert_eq!(classify("Read", &json!({"file_path": "/p/keys.md"})), None);
        // 시크릿: 어느 도구, 어느 필드든 토큰 모양이면
        let g = j(&["gh", "p_", "aBcDeFgH12345678"]);
        let a = j(&["AK", "IA", "ABCDEFGHIJKLMNOP"]);
        let x = j(&["xo", "xb-", "1234-abcd"]);
        assert_eq!(
            classify("Write", &json!({"file_path": "/p/a.ts", "content": format!("const t = \"{g}\";")})),
            Some((DANGER, vec!["secret"]))
        );
        assert_eq!(bash(&format!("export K={a}")), Some((DANGER, vec!["secret"])));
        assert_eq!(
            classify("mcp__slack__post", &json!({"opts": {"list": [x]}})),
            Some((DANGER, vec!["secret"]))
        );
        assert_eq!(
            bash("curl -H \"Authorization: Bearer abcdefgh12345678\" https://x"),
            Some((DANGER, vec!["secret"]))
        );
        // Bearer/Basic은 Authorization 문맥에서만(산문 오탐 방지)
        assert_eq!(
            classify(
                "Write",
                &json!({"file_path": "/p/a.md", "content": "Basic configuration is easy; bearer tokenized"})
            ),
            None
        );
        // 키 이름만 있는 코드(타입 선언)는 시크릿이 아님
        assert_eq!(
            classify(
                "Write",
                &json!({"file_path": "/p/a.ts", "content": "type U = { password: string; token: string }"})
            ),
            None
        );
        assert_eq!(classify("Bash", &json!({})), None);
        assert_eq!(classify("Glob", &json!({"pattern": "**/*.rs"})), None);
    }
}
