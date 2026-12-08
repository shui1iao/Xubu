#!/bin/sh
# 把 css/ 下的分段按顺序拼成 static/style.css（改样式请改 css/ 再运行本脚本）
set -eu
cd "$(dirname "$0")/.."
cat css/10-base.css css/21-overview.css css/22-pages.css css/30-modal.css css/40-retained.css css/45-stable.css \
    css/50-responsive.css css/52-noring.css css/60-system.css css/70-popups.css > static/style.css
