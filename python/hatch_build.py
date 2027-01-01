import os
from pathlib import Path
from typing import Any

from hatchling.builders.hooks.plugin.interface import BuildHookInterface


class EngineHook(BuildHookInterface):
    def initialize(self, version: str, build_data: dict[str, Any]) -> None:
        engine = Path(os.environ["BLOOD_DOCX_ENGINE"])
        build_data["tag"] = f"py3-none-{os.environ['BLOOD_DOCX_PLATFORM']}"
        build_data["pure_python"] = engine.suffix == ".wasm"
        build_data["force_include"][str(engine)] = f"blood_docx/engine{engine.suffix}"
