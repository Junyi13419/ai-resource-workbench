# -*- coding: utf-8 -*-
"""把 6 张页面截图拼成一张带标题的效果图长图。"""
from PIL import Image, ImageDraw, ImageFont
import os

BASE = os.path.dirname(os.path.abspath(__file__))
PAGES = [
    ("home",      "01  首页 · Hero / 统计概览 / 热门标签"),
    ("resources", "02  资源库 · 多维筛选 / 搜索 / 资源卡片"),
    ("screen",    "03  数据大屏 · 指标卡 / 分布图表"),
    ("agent",     "04  AI 助手 · 对话式检索"),
    ("admin",     "05  管理后台 · 资源审核视图"),
    ("claims",    "06  领取记录 · 领取流水"),
    ("screen-drill", "07  图表下钻 · 点击查看真实资源明细（交互演示）"),
]

CANVAS_W = 1480
PAD = 30
HEADER_H = 150
BLOCK_GAP = 46
TITLE_H = 44
SCREEN_W = 1440

def load_font(size, bold=False):
    candidates = [
        "C:/Windows/Fonts/msyhbd.ttc" if bold else "C:/Windows/Fonts/msyh.ttc",
        "C:/Windows/Fonts/simhei.ttf",
        "C:/Windows/Fonts/arial.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

font_title = load_font(38, bold=True)
font_sub = load_font(20)
font_block = load_font(24, bold=True)

# 读取截图并等比缩放
imgs = []
for key, label in PAGES:
    path = os.path.join(BASE, f"{key}.png")
    im = Image.open(path).convert("RGB")
    if im.width != SCREEN_W:
        h = int(im.height * SCREEN_W / im.width)
        im = im.resize((SCREEN_W, h), Image.LANCZOS)
    imgs.append((im, label))

# 画布高度
total_h = HEADER_H
for im, _ in imgs:
    total_h += TITLE_H + im.height + BLOCK_GAP
total_h += 40

canvas = Image.new("RGB", (CANVAS_W, total_h), "#f4f6f9")
d = ImageDraw.Draw(canvas)

# 顶部 header
d.rectangle([0, 0, CANVAS_W, HEADER_H], fill="#16283c")
d.rectangle([0, HEADER_H - 5, CANVAS_W, HEADER_H], fill="#f0b429")
d.text((PAD + 6, 30), "全网AI资源聚合平台社区•神☯机SHENJI · 全站效果图", font=font_title, fill="#ffffff")
d.text((PAD + 8, 92), "演示站实景截图 · 数据取自项目数据库真实种子（15 平台 / 7 资源）", font=font_sub, fill="#c8d3de")

y = HEADER_H + 20
for im, label in imgs:
    # 区块标题
    d.rounded_rectangle([PAD, y, PAD + 8, y + 30], radius=4, fill="#f0b429")
    d.text((PAD + 22, y - 2), label, font=font_block, fill="#16283c")
    y += TITLE_H
    # 截图（带白底 + 细边框）
    canvas.paste(im, (PAD, y))
    d.rectangle([PAD, y, PAD + im.width - 1, y + im.height - 1], outline="#d7dee6", width=1)
    y += im.height + BLOCK_GAP

out = os.path.join(BASE, "全站效果图.png")
canvas.save(out, "PNG", optimize=True)
print(f"saved: {out}  size={canvas.width}x{canvas.height}  bytes={os.path.getsize(out)}")
