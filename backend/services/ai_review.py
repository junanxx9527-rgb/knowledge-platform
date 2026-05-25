"""AI 模块评审服务（provider 无关）。

通过 OpenAI 兼容协议接入任意大模型：只需在后台「AI 接入设置」里填
  base_url + api_key + model（三者都存 Setting 表，可随时切换厂商/模型）。
本模块只负责"打分"，不触碰押金/奖励/图谱——评分结果写回申请记录，
最终 approve / reject 仍由管理员在审核界面人工决定。
"""
import json
import re
from sqlalchemy.orm import Session
from .. import models

# settings 表中的键名
KEY_AI_BASE_URL = "ai_base_url"
KEY_AI_API_KEY = "ai_api_key"
KEY_AI_MODEL = "ai_model"
KEY_REVIEW_RUBRIC = "review_rubric"

REQUEST_TIMEOUT = 40  # 秒；后台评分不应无限等待

# 默认评审标准（后台可在「评审标准」面板覆盖）。
# 占位符 {module_type} / {intro} / {content} 在运行时用 str.replace 注入，
# 因此下面 JSON 示例里的花括号无需任何转义。
DEFAULT_RUBRIC = """你是知识平台的模块质量评审员。本模块的类型是「{module_type}」（tool=工具 / skill=技能 / principle=原理）。
请依据以下标准客观、严格地为它打分，并给出可执行的简短理由。

【通用维度】每项 0-10 分：
- 准确性：内容是否正确，有无事实或逻辑错误
- 完整性：是否自成一体，有无明显缺口
- 清晰度：结构与表达是否清楚易懂
- 增量价值：是否提供真实、有用的信息；若申请说明表明这是一次迭代改进，请据此判断改动是否带来价值

【类型专属维度】只评与本模块类型对应的一组，每项 0-10 分：
- 类型为 tool（工具）：可操作性（是否有明确、可照做的步骤）、可复现性（照做能否得到一致结果）
- 类型为 skill（技能）：可迁移性（是否给出可复用的方法而非孤例）、适用场景（是否说明适用与不适用的边界）
- 类型为 principle（原理）：解释深度（是否讲清"为什么"而不仅是"是什么"）、例证支撑（是否有例子或依据支撑论点）

【申请人填写的说明】
{intro}

【模块正文】
{content}

【输出要求】严格只返回一个 JSON 对象，不要输出任何额外文字，不要用 markdown 代码块包裹。
- dimensions：各维度名（中文）到 {"score": 0-10 整数, "reason": "简短中文理由"} 的映射，含通用四项 + 本类型专属两项；
- score：0-100 的总分，由各维度分综合得出；
- summary：一句话总评；
- suggestion：取 approve / review / reject 之一（总分≥75 取 approve，50-74 取 review，<50 取 reject）。
示例：{"dimensions":{"准确性":{"score":8,"reason":"无明显错误"}},"score":80,"summary":"内容扎实","suggestion":"approve"}
"""


def _setting(db: Session, key: str, default: str = "") -> str:
    s = db.query(models.Setting).filter(models.Setting.key == key).first()
    return s.value if (s and s.value is not None) else default


def get_ai_config(db: Session) -> dict:
    """读取后台配置的 AI 接入三件套。"""
    return {
        "base_url": _setting(db, KEY_AI_BASE_URL).strip(),
        "api_key": _setting(db, KEY_AI_API_KEY).strip(),
        "model": _setting(db, KEY_AI_MODEL).strip(),
    }


def get_rubric(db: Session) -> str:
    """当前评审标准；后台未自定义时回退到内置默认。"""
    return _setting(db, KEY_REVIEW_RUBRIC) or DEFAULT_RUBRIC


def is_configured(db: Session) -> bool:
    c = get_ai_config(db)
    return bool(c["base_url"] and c["api_key"] and c["model"])


def coerce_score(result: dict):
    """从模型返回里取出 0-100 的总分，拿不到则 None。"""
    try:
        return float(result.get("score"))
    except (TypeError, ValueError, AttributeError):
        return None


def tiptap_to_text(node, _out=None) -> str:
    """把 Tiptap 富文本 JSON 抽成纯文本（块级节点之间换行）。
    目标是喂给模型打分，够读即可，不追求排版还原。"""
    top = _out is None
    out: list = [] if top else _out
    if isinstance(node, dict):
        if node.get("type") == "text" and isinstance(node.get("text"), str):
            out.append(node["text"])
        for child in node.get("content") or []:
            tiptap_to_text(child, out)
        if node.get("type") in ("paragraph", "heading", "listItem", "blockquote", "codeBlock"):
            out.append("\n")
    elif isinstance(node, list):
        for n in node:
            tiptap_to_text(n, out)
    if top:
        return re.sub(r"\n{3,}", "\n\n", "".join(out)).strip()
    return ""


def _parse_json(raw: str) -> dict:
    """容错解析：先直接 loads，失败再从文本里抠出第一个 {...} 块。"""
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw, re.S)
        if not m:
            raise ValueError(f"模型未返回可解析的 JSON：{raw[:200]}")
        return json.loads(m.group())


def review_module(*, content_text, intro, module_type, rubric,
                  base_url, api_key, model) -> dict:
    """调用 OpenAI 兼容接口给单个模块打分，返回解析后的结果 dict。
    任何网络/解析错误都向上抛，由调用方决定如何降级。"""
    from openai import OpenAI  # 延迟导入：未安装 openai 时不影响应用启动

    client = OpenAI(base_url=base_url, api_key=api_key, timeout=REQUEST_TIMEOUT)
    prompt = (
        rubric
        .replace("{module_type}", module_type or "tool")
        .replace("{intro}", intro or "（无）")
        .replace("{content}", content_text or "（空）")
    )
    resp = client.chat.completions.create(
        model=model,
        temperature=0,
        messages=[
            {"role": "system", "content": "你是严格、客观的知识模块质量评审员。只返回 JSON，不要任何多余文字。"},
            {"role": "user", "content": prompt},
        ],
    )
    raw = (resp.choices[0].message.content or "").strip()
    return _parse_json(raw)


def score_content(db: Session, *, content, intro, module_type) -> dict | None:
    """编排：读后台配置 → 调用模型 → 返回结果 dict。未配置完整则返回 None。"""
    cfg = get_ai_config(db)
    if not (cfg["base_url"] and cfg["api_key"] and cfg["model"]):
        return None
    return review_module(
        content_text=tiptap_to_text(content),
        intro=intro,
        module_type=module_type,
        rubric=get_rubric(db),
        **cfg,
    )
