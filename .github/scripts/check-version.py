import json
import os
import re
import sys
from pathlib import Path

root = Path(__file__).parents[2]
versions = {
    "package.blood": re.search(
        r'^    version: "(.+)"', (root / "package.blood").read_text(), re.MULTILINE
    )[1],
    "npm/package.json": json.loads((root / "npm/package.json").read_text())["version"],
    "python/pyproject.toml": re.search(
        r'^version = "(.+)"', (root / "python/pyproject.toml").read_text(), re.MULTILINE
    )[1],
    "CHANGELOG.md": re.search(
        r"^## ([0-9.]+)", (root / "CHANGELOG.md").read_text(), re.MULTILINE
    )[1],
}
if os.environ.get("GITHUB_REF_TYPE") == "tag":
    versions["the tag"] = os.environ["GITHUB_REF_NAME"].removeprefix("v")
if len(set(versions.values())) > 1:
    sys.exit(f"These versions differ: {versions}")
print(versions["package.blood"])
