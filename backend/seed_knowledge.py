# -*- coding: utf-8 -*-
"""一次性播种脚本：清空现有公共模块/连线，铺设 Python / AI / 区块链 三大域知识树。

设计要点
  - 父子关系 = 容器嵌套（子模块坐标相对父框），用于"包含/分类"语义。
  - 连线(ModuleEdge) = 有向依赖（source 是 target 的前置），跨父子、表达"学这个要先会那个"。
  - 坐标不手摆：layout() 用与前端一致的尺寸公式（叶子 180x70；
    父框 = max(320, 子节点右边界 + 60) x max(220, 子节点下边界 + 60)）自动网格排布。
  - 内容是次要的：每个节点给一段 heading + 简介 + 要点的 Tiptap 文档占位。

运行：  python backend/seed_knowledge.py
"""
import json
import math
import shutil
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path

DB = Path(__file__).resolve().parent.parent / "knowledge.db"

# ── 与前端一致的布局常量 ────────────────────────────────────────────────
LEAF_W, LEAF_H = 180, 70
PAD_X, PAD_Y = 40, 34          # 同级节点之间的间距
TITLE_SPACE = 96               # 父框顶部给标题徽标留的空间
SIDE_PAD = 28                  # 父框左/上内边距
GROUP_PAD = 60                 # 右/下外扩（与前端 computeSize 一致）
DOMAIN_GAP = 320               # 三大域之间的水平间距
COL_CAP = 4                    # 单行最多列数

T, S, P = "tool", "skill", "principle"


def M(key, title, typ, level, desc="", children=None):
    return {
        "key": key, "title": title, "type": typ, "level": level,
        "desc": desc, "children": children or [],
    }


# ════════════════════════════════════════════════════════════════════════
#  知识树定义
# ════════════════════════════════════════════════════════════════════════

PYTHON = M("py", "Python", T, 3, "通用编程语言；数据科学与 AI 工程的主力工具。", [
    M("py_basics", "语言基础", T, 2, "Python 的语法骨架：数据类型、控制流、函数与面向对象。", [
        M("py_var", "变量与数据类型", T, 1, "动态类型；int/float/bool/str 等内置类型与类型转换。"),
        M("py_str", "字符串 str", T, 1, "不可变序列；切片、格式化(f-string)、常用方法(split/join/strip)。"),
        M("py_list", "列表 list", T, 1, "可变有序序列；增删改查、切片、列表推导式。"),
        M("py_tuple", "元组 tuple", T, 1, "不可变有序序列；可作字典键、用于多值返回与解包。"),
        M("py_set", "集合 set", T, 1, "无序不重复元素；交并差运算、去重。"),
        M("py_dict", "字典 dict", T, 1, "键值映射；哈希查找 O(1)、items/keys/values 遍历。"),
        M("py_flow", "控制流", T, 1, "if/elif/else、for、while、break/continue。"),
        M("py_func", "函数", T, 1, "def 定义、参数(默认/可变/关键字)、返回值、lambda、作用域。"),
        M("py_oop", "面向对象", T, 1, "class、实例/类属性、继承与多态、魔术方法。"),
        M("py_exc", "异常处理", T, 1, "try/except/finally、抛出与自定义异常。"),
        M("py_mod", "模块与包", T, 1, "import 机制、标准库与第三方包、__name__。"),
    ]),
    M("py_adv", "进阶语法", T, 2, "写出地道、高效 Python 的关键特性。", [
        M("py_comp", "推导式与解包", T, 1, "列表/字典/集合推导式、*args/**kwargs 解包。"),
        M("py_iter", "迭代器与生成器", T, 1, "iter/next 协议、yield 惰性产出，省内存处理大数据流。"),
        M("py_deco", "装饰器与闭包", T, 1, "闭包捕获状态，@decorator 在不改原函数下增强行为。"),
        M("py_ctx", "上下文管理器", T, 1, "with 语句与 __enter__/__exit__，安全管理文件/连接等资源。"),
        M("py_type", "类型注解", T, 1, "typing 标注参数/返回类型，配合 mypy 静态检查。"),
        M("py_async", "并发与异步", S, 1, "threading/multiprocessing 与 asyncio(async/await)，IO 密集提速。"),
    ]),
    M("py_std", "标准库常用", T, 2, "开箱即用的内置库，覆盖文件、时间、文本、数据结构。", [
        M("py_os", "os / sys / pathlib", T, 1, "路径、环境变量、进程参数与文件系统操作。"),
        M("py_dt", "datetime", T, 1, "日期时间的创建、格式化与时间差计算。"),
        M("py_json", "json", T, 1, "序列化与反序列化，Python 对象 ↔ JSON 文本。"),
        M("py_re", "re 正则", T, 1, "模式匹配、查找替换、分组提取。"),
        M("py_coll", "collections / itertools", T, 1, "Counter/defaultdict/deque 与高效迭代器组合。"),
    ]),
    M("py_ds", "数据科学三件套", T, 2, "数值计算、数据处理与可视化的核心库栈。", [
        M("np", "NumPy", T, 1, "N 维数组与向量化运算，科学计算的基石。", [
            M("np_create", "创建数组/矩阵", T, 1, "array/zeros/ones/arange/linspace/eye 创建 ndarray。"),
            M("np_ops", "运算与广播", T, 1, "元素级运算、广播机制、矩阵乘法(dot/@)。"),
            M("np_index", "索引与切片", T, 1, "布尔索引、花式索引、维度变换(reshape)。"),
        ]),
        M("pd", "pandas", T, 1, "表格数据处理，DataFrame 是数据分析的主结构。", [
            M("pd_series", "创建 Series", T, 1, "带标签的一维数组，从 list/dict 构造。"),
            M("pd_df", "创建 DataFrame", T, 1, "二维表；从 dict/列表/ndarray 构造，行列标签。"),
            M("pd_clean", "数据清洗", T, 1, "缺失值(dropna/fillna)、去重、类型转换。"),
            M("pd_group", "分组聚合 groupby", T, 1, "split-apply-combine：分组后求和/均值/计数。"),
            M("pd_io", "读写文件", T, 1, "read_csv/read_excel 与 to_csv/to_excel。"),
        ]),
        M("plt", "Matplotlib", T, 1, "基础绘图库，可视化的底座。", [
            M("plt_basic", "基础图表", T, 1, "折线图/柱状图/散点图/直方图。"),
            M("plt_layout", "子图与样式", T, 1, "subplots、标题/坐标轴/图例、配色。"),
            M("plt_adv", "可视化进阶 Seaborn", T, 1, "统计图表的高层封装，更美观的默认样式。"),
        ]),
    ]),
    M("py_eng", "工程实践", S, 2, "把脚本变成可维护工程的工程化能力。", [
        M("py_venv", "虚拟环境", S, 1, "venv/conda 隔离依赖，避免版本冲突。"),
        M("py_pip", "包管理 pip", S, 1, "安装/卸载/锁定依赖(requirements.txt)。"),
        M("py_debug", "调试与日志", S, 1, "断点调试、logging 分级输出。"),
        M("py_test", "单元测试", S, 1, "pytest/unittest 编写可回归的测试用例。"),
    ]),
])

AI = M("ai", "人工智能", P, 3, "从机器学习到大模型与生成式 AI 的完整脉络。", [
    M("ai_math", "数学与基础概念", P, 2, "支撑模型的数学地基。", [
        M("ai_linalg", "线性代数", P, 1, "向量、矩阵、张量运算，神经网络的语言。"),
        M("ai_prob", "概率与统计", P, 1, "分布、期望、最大似然，建模不确定性。"),
        M("ai_grad", "梯度与导数", P, 1, "导数、偏导、链式法则，优化的核心工具。"),
    ]),
    M("ml", "机器学习", P, 2, "从数据中自动学习规律的范式。", [
        M("ml_sup", "监督学习", P, 1, "有标签数据：回归(预测数值)与分类(预测类别)。"),
        M("ml_unsup", "无监督学习", P, 1, "无标签数据：聚类、降维(PCA)。"),
        M("ml_rl", "强化学习", P, 1, "智能体在环境中试错，按奖励信号学习最优策略。"),
        M("ml_eval", "模型评估", P, 1, "训练/验证/测试集划分、过拟合与欠拟合、交叉验证。"),
        M("ml_opt", "损失函数与梯度下降", P, 1, "用损失衡量误差，沿梯度反方向迭代优化参数。"),
    ]),
    M("dl", "神经网络与深度学习", P, 2, "用多层网络自动学习特征表示。", [
        M("dl_neuron", "神经元与感知机", P, 1, "加权求和 + 激活，神经网络的最小单元。"),
        M("dl_act", "激活函数", P, 1, "ReLU/Sigmoid/Softmax 引入非线性。"),
        M("dl_backprop", "反向传播", P, 1, "用链式法则把误差逐层回传，计算梯度更新权重。"),
        M("dl_cnn", "卷积神经网络 CNN", P, 1, "局部感受野 + 权值共享，擅长图像。"),
        M("dl_rnn", "循环神经网络 RNN", P, 1, "带记忆的序列模型，处理文本/时序(LSTM/GRU)。"),
        M("dl_embed", "词嵌入 Embedding", P, 1, "把词/token 映射成稠密向量，语义相近则向量相近。"),
        M("dl_attn", "注意力机制", P, 1, "动态加权关注序列中相关部分，突破 RNN 长依赖瓶颈。"),
        M("dl_transformer", "Transformer 架构", P, 1, "纯注意力堆叠 + 并行训练，现代大模型的底座。"),
    ]),
    M("llm", "大模型 LLM", P, 2, "在海量文本上预训练的大规模语言模型。", [
        M("llm_token", "分词 Tokenization", P, 1, "文本切成 token 再转 id，是模型的输入单位。"),
        M("llm_pretrain", "预训练", P, 1, "海量语料上自监督学习「预测下一个 token」的通用能力。"),
        M("llm_finetune", "微调 SFT / LoRA", P, 1, "在预训练模型上用少量数据适配具体任务；LoRA 省显存。"),
        M("llm_rlhf", "对齐 RLHF / DPO", P, 1, "用人类偏好训练，让输出更有用、更安全。"),
        M("llm_mm", "多模态", P, 1, "把图像/音频也编码进模型，统一理解与生成。"),
        M("llm_scaling", "Scaling Law 缩放定律", P, 1, "模型/数据/算力按幂律放大，性能可预测提升。"),
        M("llm_models", "主流模型", P, 1, "Claude / GPT / Gemini / 开源 Llama 等及其定位。"),
        M("llm_size", "规模与参数量", P, 1, "参数量(B)、上下文长度、不同档位模型的取舍。"),
        M("llm_train", "训练数据与算力", P, 1, "语料规模与质量、GPU 集群、训练成本。"),
        M("llm_tradeoff", "优势与劣势", P, 1, "强泛化/对话 vs 幻觉、时效、可控性。"),
        M("llm_deploy", "部署与推理", T, 1, "API 调用 vs 本地部署、量化、推理成本与延迟。"),
    ]),
    M("aigc", "AIGC 生成式内容", S, 2, "用模型生成文本、图像、音视频。", [
        M("aigc_text", "文本生成", S, 1, "写作、摘要、翻译、代码生成。"),
        M("aigc_diffusion", "扩散模型", P, 1, "从噪声逐步去噪生成图像的原理(Diffusion)。"),
        M("aigc_image", "图像生成", S, 1, "文生图/图生图；模型选型与什么场景用什么模型。"),
        M("aigc_video", "视频生成", S, 1, "文生视频；分镜与一致性、多段拼接衔接。"),
        M("aigc_prompt", "提示词工程", S, 1, "用结构化提示约束输出，生成有逻辑的内容。"),
        M("aigc_select", "模型选型", S, 1, "按内容类型/质量/成本匹配最合适的模型。"),
    ]),
    M("ai_app", "AI 工具与应用", T, 2, "把模型能力落到日常生产力。", [
        M("agent", "Agent 智能体", P, 1, "让模型自主规划、调用工具、多步执行完成任务。"),
        M("rag", "检索增强 RAG", S, 1, "先检索知识库再让模型作答，缓解幻觉、补足时效。"),
        M("vecdb", "向量数据库", T, 1, "存储 embedding 并按相似度检索，是 RAG 的记忆层。"),
        M("mcp", "MCP 工具协议", T, 1, "统一标准让 Agent 接入外部工具与数据源。"),
        M("tool_cc", "Claude Code (cc)", T, 1, "终端里的智能体编码助手，可读写代码、跑命令。"),
        M("tool_trae", "Trae", T, 1, "AI 原生 IDE 形态的编码智能体。"),
        M("tool_codex", "Codex", T, 1, "代码生成/智能体工具，自动化编码任务。"),
        M("vibe", "Vibe Coding", S, 1, "用自然语言驱动 AI 写代码的新工作方式。"),
        M("gap", "普通人 vs 程序员", P, 1, "vibe coding 缩小差距，但仍需补：工程思维、调试、系统认知。"),
    ]),
])

CHAIN = M("chain", "区块链", P, 3, "从比特币的去中心化账本，到以太坊智能合约与多链生态。", [
    M("crypto", "密码学基础", P, 2, "支撑区块链不可篡改与所有权的数学工具。", [
        M("hash", "哈希函数 SHA-256", P, 1, "任意输入 → 固定长度指纹；雪崩效应、抗碰撞。"),
        M("hash_oneway", "哈希为何不可逆/随机", P, 1, "单向性来自信息压缩，输出近似随机、无法反推输入。"),
        M("asym", "非对称加密", P, 1, "公钥/私钥成对；私钥签名、公钥验证。"),
        M("merkle", "默克尔树", P, 1, "交易两两哈希成树，根哈希一值校验整批交易。"),
        M("sign", "数字签名", P, 1, "用私钥对交易签名，证明所有权且不可抵赖。"),
    ]),
    M("btc_arch", "比特币架构", P, 2, "区块、链、节点与脚本如何组成账本。", [
        M("block", "区块结构", P, 1, "区块头(前块哈希/默克尔根/nonce) + 交易列表。"),
        M("genesis", "创世区块", P, 1, "高度 0 的第一个区块，整条链的锚点。"),
        M("block_link", "区块如何连接", P, 1, "每块嵌入前块哈希形成链，改一处全链作废。"),
        M("node", "节点", P, 1, "全节点存全账本并校验，轻节点只存区块头。"),
        M("script", "比特币脚本", T, 1, "基于栈的非图灵完备脚本，定义解锁条件。"),
        M("utxo", "UTXO 模型", P, 1, "未花费输出；余额 = 所有可花费 UTXO 之和。"),
    ]),
    M("mining", "共识与挖矿", P, 2, "全网如何就同一本账达成一致。", [
        M("consensus", "共识机制是什么", P, 1, "无中心时让分布式节点对账本顺序达成一致的规则。"),
        M("pow", "工作量证明 PoW", P, 1, "反复试 nonce 求满足难度的哈希，算力即投票权。"),
        M("miner", "矿工做什么", P, 1, "打包交易、争夺记账权、广播新区块。"),
        M("difficulty", "挖矿难度与调整", P, 1, "每 2016 块按出块速度自动调整目标难度。"),
        M("asic", "挖矿工具", T, 1, "从 CPU/GPU 到专用 ASIC 矿机的算力演进。"),
        M("pool", "矿池", T, 1, "矿工联合算力、按贡献分配奖励，降低收益波动。"),
        M("reward", "出块奖励与减半", P, 1, "每出块铸新币奖励矿工，每 21 万块减半一次。"),
        M("total", "BTC 总量 2100 万", P, 1, "减半等比数列求和收敛到约 2100 万枚上限。"),
        M("pos", "权益证明 PoS", P, 1, "以质押代币而非算力竞争记账，省能耗(以太坊已转 PoS)。"),
    ]),
    M("btc_app", "钱包与交易", T, 2, "用户侧如何持有与转移资产。", [
        M("wallet", "地址与钱包", T, 1, "私钥 → 公钥 → 地址的派生；钱包管理密钥。"),
        M("tx", "交易与手续费", P, 1, "输入引用 UTXO、输出指定收款，手续费激励打包。"),
        M("seed", "助记词与私钥安全", S, 1, "12/24 词助记词派生私钥；丢失即丢币，须离线备份。"),
    ]),
    M("eth", "以太坊与智能合约", P, 2, "可编程的「世界计算机」，区块链从记账走向应用。", [
        M("eth_intro", "以太坊是什么", P, 1, "在账本上加一层可编程虚拟机，支持任意去中心化应用。"),
        M("eth_account", "账户模型", P, 1, "用余额账户(对比比特币 UTXO)记录状态，更适合合约。"),
        M("evm", "EVM 虚拟机", P, 1, "全网一致执行合约字节码的图灵完备运行环境。"),
        M("gas", "Gas 费", P, 1, "按计算/存储量计费，防止死循环滥用网络。"),
        M("contract", "智能合约", P, 1, "部署在链上、条件触发即自动执行的不可篡改代码。"),
        M("solidity", "Solidity 语言", T, 1, "编写以太坊智能合约的主流编程语言。"),
        M("token", "代币标准", P, 1, "ERC-20 同质化代币、ERC-721 NFT 等合约规范。"),
        M("dapp", "去中心化应用 dApp", S, 1, "前端 + 智能合约组成的链上应用。"),
    ]),
    M("multichain", "多链与扩容", P, 2, "为什么有这么多条链，它们如何取舍。", [
        M("trilemma", "不可能三角", P, 1, "去中心化/安全/可扩展三者难兼得，是分链与扩容的根因。"),
        M("l1l2", "L1 与 L2", P, 1, "L1 是主链(负责结算与安全)，L2 在其上扩容、提速降费。"),
        M("rollup", "Rollup 扩容", P, 1, "把大量交易在链下计算、压缩后回主链结算。"),
        M("arb", "Arbitrum (ARB)", T, 1, "以太坊头部 L2，Optimistic Rollup，低 gas、继承以太坊安全。"),
        M("tron", "波场 TRON", T, 1, "高吞吐 DPoS 公链，手续费低，是 USDT 转账的主力网络。"),
        M("compare", "公链对比", P, 1, "按 TPS/费用/去中心化/生态，权衡比特币/以太坊/L2/Tron。"),
    ]),
    M("defi", "代币与去中心化金融", S, 2, "资产如何在链上流通与增值。", [
        M("stablecoin", "稳定币 USDT/USDC", P, 1, "锚定美元的代币；同一 USDT 有 ERC-20(以太坊)/TRC-20(波场)等多链版本。"),
        M("dex", "去中心化交易所 DEX", S, 1, "用 AMM 自动做市与流动性池撮合，无需中心化撮合方。"),
        M("defi_lend", "借贷与质押", S, 1, "超额抵押借出资产、质押赚息，全程无需许可。"),
        M("bridge", "跨链桥", T, 1, "锁定一条链资产、在另一条链铸等额映射币，实现跨链流通。"),
        M("web3wallet", "Web3 钱包与签名", S, 1, "MetaMask/TronLink 连接 dApp，用私钥签名授权交易。"),
    ]),
])

ROOTS = [PYTHON, AI, CHAIN]

# ── 跨父子的依赖连线 (source 前置 → target) ──────────────────────────────
#   规则：要学 target，必须先掌握 source 作为基础，二者之间才连线。
EDGES = [
    # ── Python 内部：基础是一切的前置 ──
    ("py_basics", "py_adv"), ("py_basics", "py_std"),
    ("py_basics", "py_ds"), ("py_basics", "py_eng"),
    ("py_func", "py_iter"), ("py_func", "py_deco"), ("py_oop", "py_ctx"),
    ("py_iter", "py_async"),
    ("np", "pd"),
    # ── Python → AI：数据栈是 AI 的工程前置 ──
    ("py_ds", "ml"),
    # ── AI 主干：数学 → 机器学习 → 深度学习 → 大模型 ──
    ("ai_math", "ml"), ("ai_linalg", "dl"), ("ml", "dl"),
    ("ai_grad", "dl_backprop"), ("ml_opt", "dl_backprop"),
    ("dl_neuron", "dl_act"), ("dl_act", "dl_backprop"),
    ("dl_backprop", "dl_cnn"), ("dl_backprop", "dl_rnn"),
    ("ai_linalg", "dl_embed"),
    ("dl_rnn", "dl_attn"), ("dl_embed", "dl_attn"), ("dl_attn", "dl_transformer"),
    ("dl_transformer", "llm"),
    # ── LLM 训练流水线：分词 → 预训练 → 微调 / 对齐 / 多模态 ──
    ("llm_token", "llm_pretrain"), ("llm_pretrain", "llm_finetune"),
    ("llm_pretrain", "llm_rlhf"), ("ml_rl", "llm_rlhf"), ("llm_pretrain", "llm_mm"),
    # ── LLM → 应用层 ──
    ("llm", "aigc"), ("llm", "agent"), ("llm", "rag"),
    ("aigc_diffusion", "aigc_image"), ("aigc_diffusion", "aigc_video"),
    ("aigc_prompt", "aigc_text"), ("aigc_prompt", "aigc_image"), ("aigc_prompt", "aigc_video"),
    ("dl_embed", "vecdb"), ("vecdb", "rag"),
    ("agent", "mcp"), ("agent", "tool_cc"), ("agent", "tool_trae"), ("agent", "tool_codex"),
    ("agent", "vibe"), ("vibe", "gap"),
    # ── 区块链：密码学地基 ──
    ("hash", "merkle"), ("hash", "block_link"), ("hash", "pow"),
    ("merkle", "block"), ("block", "block_link"), ("block_link", "genesis"),
    ("asym", "sign"), ("sign", "wallet"), ("asym", "wallet"), ("wallet", "seed"),
    ("utxo", "tx"), ("script", "tx"),
    # ── 共识与挖矿 ──
    ("consensus", "pow"), ("pow", "miner"), ("miner", "difficulty"), ("pow", "difficulty"),
    ("pow", "reward"), ("reward", "total"), ("miner", "pool"), ("pow", "asic"),
    ("consensus", "pos"), ("pow", "pos"),
    # ── 比特币 → 以太坊：先懂账本，再懂可编程账本 ──
    ("block_link", "eth_intro"), ("utxo", "eth_account"),
    ("eth_intro", "eth_account"), ("eth_intro", "evm"),
    ("evm", "gas"), ("evm", "contract"),
    ("contract", "solidity"), ("contract", "token"), ("contract", "dapp"),
    # ── 多链与扩容 ──
    ("trilemma", "l1l2"), ("eth_intro", "l1l2"),
    ("l1l2", "rollup"), ("rollup", "arb"),
    ("eth_intro", "tron"), ("pos", "tron"),
    ("l1l2", "bridge"),
    ("trilemma", "compare"), ("l1l2", "compare"), ("arb", "compare"), ("tron", "compare"),
    # ── 代币与 DeFi ──
    ("token", "stablecoin"), ("tron", "stablecoin"),
    ("token", "dex"), ("contract", "dex"),
    ("token", "defi_lend"), ("contract", "defi_lend"),
    ("wallet", "web3wallet"), ("dapp", "web3wallet"),
]


# ════════════════════════════════════════════════════════════════════════
#  布局：递归计算每个节点尺寸 + 子节点相对坐标（镜像前端 computeSize 公式）
# ════════════════════════════════════════════════════════════════════════

def layout(node):
    children = node["children"]
    if not children:
        node["w"], node["h"] = LEAF_W, LEAF_H
        return
    for c in children:
        layout(c)
    n = len(children)
    cols = max(1, min(COL_CAP, math.ceil(math.sqrt(n))))
    rows = math.ceil(n / cols)
    grid = [children[i * cols:(i + 1) * cols] for i in range(rows)]

    col_w = [0] * cols
    row_h = [0] * rows
    for i, row in enumerate(grid):
        for j, c in enumerate(row):
            col_w[j] = max(col_w[j], c["w"])
            row_h[i] = max(row_h[i], c["h"])

    col_x, x = [], SIDE_PAD
    for j in range(cols):
        col_x.append(x)
        x += col_w[j] + PAD_X
    row_y, y = [], TITLE_SPACE
    for i in range(rows):
        row_y.append(y)
        y += row_h[i] + PAD_Y

    for i, row in enumerate(grid):
        for j, c in enumerate(row):
            c["pos_x"] = float(col_x[j])
            c["pos_y"] = float(row_y[i])

    max_r = max(c["pos_x"] + c["w"] for c in children)
    max_b = max(c["pos_y"] + c["h"] for c in children)
    node["w"] = max(320, max_r + GROUP_PAD)
    node["h"] = max(220, max_b + GROUP_PAD)


def place_roots():
    x = 0.0
    for root in ROOTS:
        layout(root)
        root["pos_x"] = x
        root["pos_y"] = 0.0
        x += root["w"] + DOMAIN_GAP


# ════════════════════════════════════════════════════════════════════════
#  内容：每个节点生成一段 Tiptap doc 占位
# ════════════════════════════════════════════════════════════════════════

def make_content(node):
    blocks = [{
        "type": "heading", "attrs": {"level": 2},
        "content": [{"type": "text", "text": node["title"]}],
    }]
    if node["desc"]:
        blocks.append({
            "type": "paragraph",
            "content": [{"type": "text", "text": node["desc"]}],
        })
    blocks.append({
        "type": "paragraph",
        "content": [{"type": "text", "text": "（占位内容，待补充：用法、示例、与相邻模块的关系。）"}],
    })
    return {"type": "doc", "content": blocks}


# ════════════════════════════════════════════════════════════════════════
#  写库
# ════════════════════════════════════════════════════════════════════════

def main():
    if not DB.exists():
        raise SystemExit(f"找不到数据库：{DB}")

    backup = DB.with_name(f"knowledge.backup-{datetime.now():%Y%m%d-%H%M%S}.db")
    shutil.copy2(DB, backup)
    print(f"已备份数据库 → {backup.name}")

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    admin = cur.execute("SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1").fetchone()
    if not admin:
        raise SystemExit("没有 admin 用户，无法创建公共模块")
    admin_id = admin[0]
    print(f"admin id = {admin_id}")

    # ── 清空现有公共模块 / 连线及其依赖行 ──────────────────────────────
    pub_ids = [r[0] for r in cur.execute(
        "SELECT id FROM modules WHERE owner_user_id IS NULL").fetchall()]
    print(f"将删除 {len(pub_ids)} 个旧公共模块")
    if pub_ids:
        qs = ",".join("?" * len(pub_ids))
        # 任何一端指向被删公共模块的连线（含他人的私有连线）一并清掉，避免悬挂
        cur.execute(f"DELETE FROM module_edges WHERE source_id IN ({qs}) OR target_id IN ({qs})",
                    pub_ids * 2)
        for tbl in ("user_module_positions", "user_module_seen", "purchases",
                    "iteration_requests", "submit_requests"):
            cur.execute(f"DELETE FROM {tbl} WHERE module_id IN ({qs})", pub_ids)
        # 私有模块若把公共模块当父，断开父子避免悬挂
        cur.execute(f"UPDATE modules SET parent_id=NULL WHERE parent_id IN ({qs})", pub_ids)
        cur.execute(f"DELETE FROM module_edges WHERE owner_user_id IS NULL")
        cur.execute(f"DELETE FROM modules WHERE id IN ({qs})", pub_ids)

    # ── 布局 + 分配 id ───────────────────────────────────────────────
    place_roots()
    key2id = {}

    def assign_ids(node):
        node["id"] = str(uuid.uuid4())
        key2id[node["key"]] = node["id"]
        for c in node["children"]:
            assign_ids(c)

    for root in ROOTS:
        assign_ids(root)

    # 取 UTC 后去掉时区标记，保持与全项目一致的 naive 时间字符串(无 +00:00 后缀)
    now = str(datetime.now(timezone.utc).replace(tzinfo=None))
    rows = []

    def collect(node, parent_id):
        rows.append((
            node["id"], node["title"], node["type"], node["level"], parent_id,
            json.dumps(make_content(node), ensure_ascii=False), 0.0, admin_id,
            1, 1, float(node["pos_x"]), float(node["pos_y"]), None, now, now,
        ))
        for c in node["children"]:
            collect(c, node["id"])

    for root in ROOTS:
        collect(root, None)

    cur.executemany(
        """INSERT INTO modules
           (id, title, module_type, level, parent_id, content, price, created_by,
            version, is_published, pos_x, pos_y, owner_user_id, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", rows)
    print(f"已插入 {len(rows)} 个模块")

    # ── 连线 ─────────────────────────────────────────────────────────
    edge_rows = []
    for src, tgt in EDGES:
        if src not in key2id or tgt not in key2id:
            raise SystemExit(f"连线引用了不存在的 key: {src} -> {tgt}")
        edge_rows.append((str(uuid.uuid4()), key2id[src], key2id[tgt], None, now))
    cur.executemany(
        "INSERT INTO module_edges (id, source_id, target_id, owner_user_id, created_at) VALUES (?,?,?,?,?)",
        edge_rows)
    print(f"已插入 {len(edge_rows)} 条连线")

    conn.commit()
    conn.close()
    print("完成。")


if __name__ == "__main__":
    main()
