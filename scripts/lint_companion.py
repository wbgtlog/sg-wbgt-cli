#!/usr/bin/env python3
"""GEO GitHub companion lint — brand-agnostic, deterministic, no network.

Usage: lint_companion.py <repo-dir> [--brand-domain example.com] [--json]
Exit 0 = pass (warnings allowed), 1 = errors. Checks structure, version
discipline/consistency, document set, package fields, skill frontmatter,
banned public-copy patterns, secret shapes, CI presence.
Brand-specific banned words: put one per line in <repo>/.companion-lint.txt
(lines starting # are comments; prefix 'allow:' exempts a substring).
"""
import json, re, subprocess, sys
from pathlib import Path

REQUIRED_FILES = ["plugin.json", "mcp.json", "README.md", "CHANGELOG.md",
                  "CONTRIBUTING.md", "SECURITY.md", "LICENSE", "AGENTS.md",
                  "package.json", "package-lock.json"]
SECRET_PATTERNS = [
    (r"ghp_[A-Za-z0-9]{20,}", "GitHub token"),
    (r"github_pat_[A-Za-z0-9_]{20,}", "GitHub fine-grained token"),
    (r"npm_[A-Za-z0-9]{20,}", "npm token"),
    (r"sk-[A-Za-z0-9]{20,}", "API key"),
    (r"-----BEGIN [A-Z ]*PRIVATE KEY-----", "private key"),
    (r"(?i)(api[_-]?key|secret|password)\s*[:=]\s*['\"][^'\"]{8,}['\"]", "hard-coded secret"),
]
# 公开文案禁区: 精确源数量 / 采集频率 / 内部机制词 (品牌词表另加)
BANNED_PUBLIC = [
    (r"\b\d{2,}\s*(primary\s+)?sources\b", "exact source count"),
    (r"\b(every|each)\s+\d+\s*(min|minutes|hours)\b", "collection frequency"),
    (r"(?i)\b(scrap\w+|crawl\w+|cron|internal only|do not publish)\b", "internal mechanism word"),
]
TEXT_EXT = {".md", ".json", ".js", ".mjs", ".ts", ".txt", ".yml", ".yaml"}
SKIP_DIRS = {"node_modules", ".git", "test", "tests"}

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print(__doc__); return 2
    repo = Path(args[0]).resolve()
    as_json = "--json" in sys.argv
    errors, warnings = [], []
    def err(m): errors.append(m)
    def warn(m): warnings.append(m)

    # 1. structure
    for f in REQUIRED_FILES:
        if not (repo / f).exists():
            err(f"missing required file: {f}")
    if not list((repo / "skills").glob("*/SKILL.md")) if (repo / "skills").exists() else True:
        err("missing skills/<name>/SKILL.md")
    if not (repo / "src").exists():
        err("missing src/")
    if not list((repo / "test").glob("*.test.*")) if (repo / "test").exists() else True:
        err("missing test/*.test.*")
    ci = repo / ".github/workflows/ci.yml"
    if not ci.exists():
        err("missing .github/workflows/ci.yml")
    if not (repo / ".github/workflows/release.yml").exists():
        warn("missing .github/workflows/release.yml (needed before first release)")

    # 2. package + version discipline/consistency
    pkg = {}
    if (repo / "package.json").exists():
        try:
            pkg = json.loads((repo / "package.json").read_text())
        except Exception as e:
            err(f"package.json unparseable: {e}")
    version = pkg.get("version", "")
    if not re.fullmatch(r"\d+\.\d+\.\d+", version or ""):
        err(f"package.json version not semver: {version!r}")
    tags = []
    try:
        tags = subprocess.run(["git", "-C", str(repo), "tag"], capture_output=True,
                              text=True, timeout=10).stdout.split()
    except Exception:
        pass
    if not tags and version != "0.1.0":
        err(f"pre-release version must stay 0.1.0 until first release (found {version}, no git tags)")
    if tags and f"v{version}" not in tags:
        warn(f"version {version} has no matching git tag v{version} (unreleased bump?)")
    for f in ("plugin.json", "mcp.json"):
        p = repo / f
        if p.exists():
            try:
                v = json.loads(p.read_text()).get("version")
                if v and v != version:
                    err(f"{f} version {v} != package.json {version}")
            except Exception as e:
                err(f"{f} unparseable: {e}")
    changelog = repo / "CHANGELOG.md"
    if changelog.exists() and tags and version not in changelog.read_text(errors="ignore"):
        err(f"CHANGELOG.md has no section for released version {version}")
    # package fields for npm hygiene
    for field in ("name", "description", "license", "engines", "files", "keywords", "repository"):
        if not pkg.get(field):
            warn(f"package.json missing/empty field: {field}")
    if pkg.get("name") and not pkg["name"].startswith("@"):
        warn("package.json name should be brand-scoped (@brand/name)")
    deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
    if any(str(v).startswith(("http", "git+", "file:")) for v in deps.values()):
        err("dependencies must come from npm registry only (no git/file/http deps)")
    # supply-chain: no install-time code execution in our own package
    for hook in ("preinstall", "install", "postinstall", "prepare"):
        if hook in pkg.get("scripts", {}):
            err(f"package.json scripts.{hook} banned (install-time execution = supply-chain risk)")
    if len(deps) > 5:
        warn(f"{len(deps)} direct dependencies: each is supply-chain surface, justify or trim")
    # workflows: SHA-pin actions, least-privilege permissions, no pull_request_target
    for wf in sorted((repo / ".github/workflows").glob("*.y*ml")) if (repo / ".github/workflows").exists() else []:
        text = wf.read_text(errors="ignore")
        rel = wf.relative_to(repo)
        if "pull_request_target" in text:
            err(f"{rel}: pull_request_target banned (runs untrusted PR code with secrets)")
        if not re.search(r"^permissions:", text, re.M):
            err(f"{rel}: missing top-level permissions block (least privilege, default contents: read)")
        for m in re.finditer(r"uses:\s*([\w.-]+/[\w./-]+)@(\S+)", text):
            if not re.fullmatch(r"[0-9a-f]{40}", m.group(2)):
                err(f"{rel}: action {m.group(1)}@{m.group(2)} not pinned to full commit SHA (tag can be moved, tj-actions 2025)")
        if re.search(r"curl[^\n]*\|\s*(sh|bash)", text):
            err(f"{rel}: curl | shell banned")
    if not (repo / ".github/dependabot.yml").exists():
        warn("missing .github/dependabot.yml (npm + github-actions updates, with cooldown)")

    # 3. skill frontmatter
    for skill in sorted((repo / "skills").glob("*/SKILL.md")) if (repo / "skills").exists() else []:
        text = skill.read_text(errors="ignore")
        m = re.match(r"---\n(.*?)\n---", text, re.S)
        if not m:
            err(f"{skill.relative_to(repo)}: missing YAML frontmatter"); continue
        fm = m.group(1)
        name = re.search(r"^name:\s*(\S+)", fm, re.M)
        desc = re.search(r"^description:\s*(.+)", fm, re.M)
        if not name or name.group(1) != skill.parent.name:
            err(f"{skill.relative_to(repo)}: frontmatter name must equal directory name")
        if not desc or len(desc.group(1)) < 40:
            err(f"{skill.relative_to(repo)}: description too short (state trigger + function)")

    # 3b. agent-first content checks (2026-12-31): skill body sections,
    # server.json, tool description substance, README region in first para
    SKILL_SECTIONS = [
        (r"(?i)quick reference|tool reference", "tool quick reference"),
        (r"(?i)boundar|calibre|caliber|not guaranteed", "data calibre/boundaries"),
        (r"(?i)on failure|failure handling|if .* fails", "failure handling"),
        (r"(?i)^#+ .*example", "worked example"),
    ]
    for skill in sorted((repo / "skills").glob("*/SKILL.md")) if (repo / "skills").exists() else []:
        body = re.sub(r"^---\n.*?\n---", "", skill.read_text(errors="ignore"), flags=re.S)
        for pat, label in SKILL_SECTIONS:
            if not re.search(pat, body, re.M):
                err(f"{skill.relative_to(repo)}: missing required section: {label}")
    sj = repo / "server.json"
    if not sj.exists():
        err("missing server.json (official MCP Registry manifest)")
    else:
        try:
            sd = json.loads(sj.read_text())
            if sd.get("version") != version:
                err(f"server.json version {sd.get('version')!r} != package.json {version}")
            if not re.fullmatch(r"[a-zA-Z0-9.-]+/[a-zA-Z0-9._-]+", sd.get("name", "")):
                err("server.json name must be namespace/name (io.github.<brand>/<name>)")
            if len(sd.get("description", "")) > 100:
                err("server.json description exceeds 100 chars (registry limit)")
            pkgs = sd.get("packages") or []
            if pkgs and pkgs[0].get("version") not in (None, version):
                err(f"server.json packages[0].version {pkgs[0].get('version')!r} != package.json {version}")
            if pkg.get("mcpName") and sd.get("name") != pkg["mcpName"]:
                err("server.json name != package.json mcpName (registry cross-check)")
            # remote MCP standard (2026-12-31): every brand serves /mcp
            remotes = sd.get("remotes") or []
            if not any(r.get("type") == "streamable-http"
                       and re.fullmatch(r"https://[^/]+/mcp", r.get("url", ""))
                       for r in remotes if isinstance(r, dict)):
                err('server.json remotes must include {type: "streamable-http", url: "https://<domain>/mcp"}')
        except Exception as e:
            err(f"server.json unparseable: {e}")
    for src in sorted((repo / "src").rglob("*")) if (repo / "src").exists() else []:
        if src.suffix not in (".js", ".mjs", ".ts"):
            continue
        text = src.read_text(errors="ignore")
        descs = re.findall(r'\.tool\(\s*"[\w-]+"\s*,\s*"([^"]+)"', text)
        descs += re.findall(r'description:\s*"([^"]+)"', text)
        for d in descs:
            if len(d) < 80:
                err(f"{src.relative_to(repo)}: tool description too thin ({len(d)} chars, min 80; state concrete facts returned): {d[:60]!r}")
    readme = repo / "README.md"
    if readme.exists():
        paras = [q.strip() for q in re.split(r"\n\s*\n", readme.read_text(errors="ignore")) if q.strip() and not q.strip().startswith("#")]
        first = paras[0] if paras else ""
        regions = ["singapore", "hong kong", "malaysia", "indonesia", "thailand",
                   "vietnam", "philippines", "japan", "korea", "taiwan", "china",
                   "india", "australia", "united states", "united kingdom", "europe"]
        kws = [str(k).lower() for k in pkg.get("keywords", [])]
        if not any(r in first.lower() for r in regions):
            err("README.md first paragraph must state region in plain words (what/who/region)")

    # 4. banned public copy + secrets (text files outside test/node_modules)
    extra_banned, allow, regex_banned = [], [], []
    cfg = repo / ".companion-lint.txt"
    if cfg.exists():
        for line in cfg.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("regex:"):
                regex_banned.append(line[6:])
            else:
                (allow if line.startswith("allow:") else extra_banned).append(
                    line[6:] if line.startswith("allow:") else line)
    for p in sorted(repo.rglob("*")):
        if not p.is_file() or p.suffix not in TEXT_EXT:
            continue
        if any(part in SKIP_DIRS for part in p.relative_to(repo).parts):
            continue
        if p.name == "package-lock.json":
            continue
        text = p.read_text(errors="ignore")
        rel = p.relative_to(repo)
        for pat, label in SECRET_PATTERNS:
            if re.search(pat, text):
                err(f"{rel}: possible {label}")
        if p.suffix == ".md" and p.name != "AGENTS.md":
            for pat, label in BANNED_PUBLIC:
                for hit in re.finditer(pat, text):
                    if any(a in hit.group(0) for a in allow):
                        continue
                    err(f"{rel}: banned public copy ({label}): {hit.group(0)!r}")
            for pat in regex_banned:
                for hit in re.finditer(pat, text):
                    err(f"{rel}: brand banned pattern ({pat}): {hit.group(0)!r}")
            for word in extra_banned:
                if word.lower() in text.lower() and not any(a.lower() in word.lower() for a in allow):
                    err(f"{rel}: brand banned word present: {word!r}")

    result = {"repo": str(repo), "version": version, "tags": tags,
              "errors": errors, "warnings": warnings,
              "pass": not errors}
    if as_json:
        print(json.dumps(result, ensure_ascii=False, indent=1))
    else:
        print(f"{'PASS' if not errors else 'FAIL'} {repo.name} v{version} "
              f"errors={len(errors)} warnings={len(warnings)}")
        for e in errors: print(f"  ERROR {e}")
        for w in warnings: print(f"  warn  {w}")
    return 0 if not errors else 1

if __name__ == "__main__":
    sys.exit(main())
