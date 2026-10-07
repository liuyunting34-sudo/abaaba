"""Local path adapter for the existing visible-interval and diary implementations."""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import sys
from pathlib import Path
from types import SimpleNamespace


def load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["capture", "view", "read", "entries", "save"])
    parser.add_argument("--settings", type=Path, required=True)
    args = parser.parse_args()
    settings = json.loads(args.settings.read_text(encoding="utf-8"))
    root = Path(__file__).resolve().parent
    library = Path(settings["library_dir"])
    session_id = settings.get("session_id")
    if args.action == "capture":
        if not session_id:
            raise ValueError("conversation binding is missing")
        capture = load("visible_capture", root / "capture.py")
        code = capture.capture(SimpleNamespace(
            session_id=session_id, archive_dir=Path(settings["archive_dir"]),
            event_log=Path(settings["event_log"]), max_marker_age_seconds=300,
        ))
        json.dump({"ok": code == 0}, sys.stdout)
        return code
    request = json.load(sys.stdin)
    if args.action == "save":
        # Never inherit the canonical V0.4 profile or its fallback library.
        os.environ.pop("V04_PROFILE_DIR", None)
        os.environ["V04_LIBRARY_DIR"] = str(library)
        diary = load("local_diary", root / "bridges/diary.py")
        for name in ["write_diary", "finish_daily_period_only"]:
            original = getattr(diary, name)
            def local_write(_original=original, **kwargs):
                return _original(**{**kwargs, "entry": "小网页", "library_dir": library})
            setattr(diary, name, local_write)
        import io
        sys.stdin = io.StringIO(json.dumps(request, ensure_ascii=False))
        return diary.main()
    if args.action == "entries":
        entries = load("local_entries", root / "bridges/entries.py")
        if request.get("scope", "writing") != "writing":
            raise ValueError("only the writing entry rack is available")
        result = {"ok": True, "nothing_required": True, "entries": [
            {key: entry[key] for key in ["id", "name", "purpose", "note"]}
            for entry in entries.ENTRIES
        ]}
    else:
        if not session_id:
            raise ValueError("conversation binding is missing")
        review = load("local_review", root / "bridges/review.py")
        profile = SimpleNamespace(library_dir=library,
            continuity_archive_dir=Path(settings["archive_dir"]),
            continuity_session_id=session_id.lower())
        if args.action == "view":
            result = review.build_map(profile)
            result["text"] = review.render_map(result)
        else:
            result = review.read_ranges(profile, request.get("range_ids"))
    json.dump(result, sys.stdout, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        json.dump({"ok": False, "error_type": getattr(exc, "code", type(exc).__name__)}, sys.stdout)
        raise SystemExit(1)
