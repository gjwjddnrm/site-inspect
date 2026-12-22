"""화면 테스트용: 진짜 중계 서버 코드에 '가짜 Claude'를 끼워 실행합니다. (API 키·과금 없음)
  python tests/fake_ai_server.py <포트> <작업폴더>
  작업폴더/replies.json : 다음 응답들 (목록). 객체=정상 JSON, "REFUSE"=AI 거절
  작업폴더/calls.txt    : 지금까지 AI 호출 수"""
import json
import sys
from http.server import ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "server"))
import ai_server as srv  # noqa: E402

port, work = int(sys.argv[1]), Path(sys.argv[2])


def create(**kw):
    calls = work / "calls.txt"
    calls.write_text(str(int(calls.read_text() or 0) + 1) if calls.exists() else "1")
    q = json.loads((work / "replies.json").read_text(encoding="utf-8"))
    r = q.pop(0) if q else {"text": "기본 응답", "status": "ok", "issue": "", "action": "", "place": "", "item": "", "full": False, "trade": ""}
    (work / "replies.json").write_text(json.dumps(q, ensure_ascii=False), encoding="utf-8")
    (work / "last_prompt.txt").write_text(kw["messages"][0]["content"][1]["text"], encoding="utf-8")
    if r == "REFUSE":
        return SimpleNamespace(stop_reason="refusal", content=[], model="claude-opus-5-6")
    return SimpleNamespace(stop_reason="end_turn", model="claude-opus-5-6",
                           content=[SimpleNamespace(type="text", text=json.dumps(r, ensure_ascii=False))])


client = SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(create=create)))
h = srv.make_handler(client=client, model="claude-opus-5-6", codes=["e2e-team-code-1"], limits=srv.Limits(1000, 1000))
print("fake AI server", port, flush=True)
ThreadingHTTPServer(("127.0.0.1", port), h).serve_forever()
