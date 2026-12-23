"""tools/vision_reason.py — 视觉推理入口脚本

通过 sys.path 引用 .codeartsdoer/skills/vision-reasoning/scripts/ 下的模块。
主 Agent 直接调用此脚本：python tools/vision_reason.py --image <path> ...
"""

import os
import sys

# 将 Skill scripts 目录加入 sys.path
_SKILL_SCRIPTS_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    ".codeartsdoer",
    "skills",
    "vision-reasoning",
    "scripts",
)
if _SKILL_SCRIPTS_DIR not in sys.path:
    sys.path.insert(0, _SKILL_SCRIPTS_DIR)

# 导入并运行主入口
from vision_reason import main

if __name__ == "__main__":
    sys.exit(main())
