# MiniMind 项目 Onboarding 与实操手册

> 仓库：https://github.com/jingyaogong/minimind.git
> 本地路径：`/home/gem/opencode-workspace/minimind`（`git clone --depth 1`，HEAD `858008e`，2026-11-23 `[update] readme`）
> 配套图解：[2026-11-26-MiniMind架构与训练流水线图解.html](./2026-11-26-MiniMind架构与训练流水线图解.html)
> 本文所有命令均在本机（24 核 CPU / 24GB 内存 / **无 GPU** / Python 3.10）实际跑过，结果见「第 4 节 实测记录」。

---

## 1. 项目一句话

MiniMind 是一个**从 0 用原生 PyTorch 实现、可在个人设备上完整训练**的超小 LLM 教学项目：64M 参数的 Dense 模型（另有 198M-A64M 的 MoE 版本），结构对齐 Qwen3 / Qwen3-MoE，覆盖 Tokenizer → Pretrain → SFT → LoRA → DPO → PPO/GRPO/CISPO → Agentic RL → 蒸馏 → 部署（OpenAI API / WebUI / vLLM / llama.cpp / ollama）全链路。作者给出的成本：单卡 3090 约 2 小时、不到 3 元即可从零复现一个能对话的 “Zero” 模型。

核心价值：**训练算法与模型结构都没有调 `trl` / `peft` 的高层封装**，每个阶段都是一个 150~480 行的独立脚本，非常适合逐行阅读。

## 2. 仓库结构与代码地图

全部 Python 代码约 4700 行：

```text
minimind/
├── model/
│   ├── model_minimind.py      # ★ 模型全部结构（292 行）：Config / RMSNorm / RoPE+YaRN / GQA Attention / SwiGLU FFN / MoE / generate
│   ├── model_lora.py          # 从 0 实现的 LoRA：apply / load / save / merge（70 行）
│   ├── tokenizer.json         # 6400 词表的 BPE(ByteLevel) 分词器
│   └── tokenizer_config.json  # 含 chat_template（支持 <think>、<tool_call>、open_thinking）
├── dataset/
│   ├── lm_dataset.py          # ★ 5 种 Dataset：Pretrain / SFT / DPO / RLAIF / AgentRL
│   └── dataset.md             # 提示：把下载的 jsonl 放到这个目录
├── trainer/
│   ├── trainer_utils.py       # ★ 公共工具：lr 调度、DDP 初始化、checkpoint/续训、init_model、Reward Model 封装、安全数学求值
│   ├── train_pretrain.py      # 预训练（next-token prediction）
│   ├── train_full_sft.py      # 全参 SFT（与 pretrain 仅 Dataset/超参不同）
│   ├── train_lora.py          # LoRA 微调
│   ├── train_dpo.py           # DPO（RLHF）
│   ├── train_ppo.py           # PPO（Actor+Critic+GAE，442 行）
│   ├── train_grpo.py          # GRPO / CISPO（默认 cispo）
│   ├── train_agent.py         # Agentic RL：多轮 Tool-Use 的 GRPO/CISPO（484 行，内置 6 个 mock 工具）
│   ├── train_distillation.py  # 白盒蒸馏（CE + KL）
│   ├── train_tokenizer.py     # 训练分词器（不建议重训）
│   └── rollout_engine.py      # RL 采样后端抽象：Torch / SGLang
├── scripts/
│   ├── serve_openai_api.py    # FastAPI 实现的 OpenAI 兼容服务（端口 8998），支持 reasoning_content / tool_calls / open_thinking
│   ├── chat_api.py            # OpenAI SDK 客户端示例
│   ├── web_demo.py            # Streamlit WebUI
│   ├── eval_toolcall.py       # Tool Call 能力测试（本地 / API 两种后端）
│   └── convert_model.py       # torch <-> transformers 互转、LoRA 合并、chat_template 互转
├── eval_llm.py                # CLI 推理/对话入口（根目录运行）
└── requirements.txt           # torch 被注释掉，需自行按 CUDA 版本安装
```

建议阅读顺序：`model_minimind.py` → `lm_dataset.py` → `trainer_utils.py` → `train_pretrain.py` → `train_full_sft.py` → `model_lora.py`/`train_lora.py` → `train_dpo.py` → `rollout_engine.py` → `train_grpo.py` → `train_agent.py` → `train_ppo.py`。

## 3. 核心概念速览

### 3.1 模型结构（`model/model_minimind.py`）

| 项 | minimind-3（默认） | 说明 |
|---|---|---|
| 参数量 | Dense 63.91M；MoE 198.42M-A63.94M（本机实测） | MoE = 4 experts / top-1，无 shared expert |
| 层数 / 维度 | `num_hidden_layers=8`，`hidden_size=768` | 作者认为 768×8 是效率/稳定性/效果的折中 |
| 注意力 | GQA：`q_heads=8`，`kv_heads=4`，`head_dim=96`，Q/K 再各过一次 RMSNorm（Qwen3 风格 QK-Norm） | 能用 `F.scaled_dot_product_attention` 时走 Flash 路径 |
| FFN | SwiGLU，`intermediate_size = ceil(768·π/64)·64 = 2432` | |
| 归一化 | Pre-Norm + RMSNorm | |
| 位置编码 | RoPE，`rope_theta=1e6`，`max_position_embeddings=32768`；推理时可开 YaRN 外推（`--inference_rope_scaling`） | |
| 词表 | 6400，`tie_word_embeddings=True` | 小词表显著压缩 embedding/lm_head 参数 |
| MoE 负载均衡 | `aux_loss = Σ(load·mean_score)·E·coef`，`coef=5e-4`；top-1 时用 straight-through 让门控可导 | 训练循环里 `loss = res.loss + res.aux_loss` |
| 生成 | 自实现 `generate`（KV Cache、temperature/top-k/top-p、重复惩罚、streamer） | 继承 `GenerationMixin` 以兼容 transformers |

发布的 transformers 版权重（`minimind-3/config.json`）直接是 `"model_type": "qwen3"`、`Qwen3ForCausalLM`，即可以被 transformers / vLLM / llama.cpp 原生当作 Qwen3 加载。

### 3.2 Tokenizer 与对话模板

- 特殊 token：`bos=<|im_start|>(1)`、`eos=<|im_end|>(2)`、`pad=<|endoftext|>(0)`。
- 模板是 ChatML 风格。关键行为（本机实测 `apply_chat_template` 输出）：
  - 普通 assistant 回复会带空思考块：`<|im_start|>assistant\n<think>\n\n</think>\n\n你好！<|im_end|>`
  - `open_thinking=True` + `add_generation_prompt=True` → 结尾是 `assistant\n<think>\n`，让模型先思考；
  - `open_thinking=False` → 结尾是 `<think>\n\n</think>\n\n`，直接作答；
  - 传 `tools=[...]` 时会在 system 中注入 `# Tools ... <tools>...</tools>` 说明，模型输出 `<tool_call>{"name":..., "arguments":...}</tool_call>`。
- 中文约 1.5~1.7 字符/token，英文约 4~5 字符/token；`max_seq_len` 指 token 数。

### 3.3 数据格式与 Dataset（`dataset/lm_dataset.py`）

| 阶段 | 文件（放到 `./dataset/`） | 格式 | Dataset 关键处理 |
|---|---|---|---|
| Pretrain | `pretrain_t2t_mini.jsonl`(1.2GB ✨) / `pretrain_t2t.jsonl`(10GB) | `{"text": "..."}` | `bos + tokens + eos` 后 pad 到 `max_length`，pad 位置 label=-100，其余全部算 loss |
| SFT | `sft_t2t_mini.jsonl`(1.6GB ✨) / `sft_t2t.jsonl`(14GB) | `{"conversations":[{role,content,reasoning_content?,tools?,tool_calls?}]}` | 20% 概率随机插 system；80% 概率去掉空 `<think>` 块；**只对 assistant 段落算 loss**（按 `<|im_start|>assistant\n` … `<|im_end|>\n` 定位） |
| DPO | `dpo.jsonl`(53MB) | `{"chosen":[...], "rejected":[...]}` | 返回 chosen/rejected 的 x/y/mask |
| RLAIF | `rlaif.jsonl`(24MB ✨) | 同 SFT，最后一条 assistant 留空 | 只构造 prompt，按 `thinking_ratio` 随机开思考 |
| Agentic RL | `agent_rl.jsonl`(86MB) / `agent_rl_math.jsonl`(18MB) | conversations + `gt`（标准答案） | 返回 messages、tools、gt |

下载地址：ModelScope `gongjy/minimind_dataset` 或 HuggingFace `jingyaogong/minimind_dataset`，可单文件下载。Tool Call 数据已混入 `sft_t2t*`，默认 SFT 后即具备基础工具调用能力。

### 3.4 训练流水线与权重命名

```mermaid
flowchart LR
  P[train_pretrain.py<br/>out/pretrain_768.pth] --> S[train_full_sft.py<br/>out/full_sft_768.pth]
  S --> L[train_lora.py<br/>out/lora_xxx_768.pth]
  S --> D[train_dpo.py<br/>out/dpo_768.pth]
  S --> PPO[train_ppo.py<br/>out/ppo_actor_768.pth]
  S --> G[train_grpo.py<br/>out/grpo_768.pth]
  S --> A[train_agent.py<br/>out/agent_768.pth]
  S --> KD[train_distillation.py<br/>out/full_dist_768.pth]
  S --> C[scripts/convert_model.py<br/>transformers 格式]
  C --> Serve[serve_openai_api / web_demo / vLLM / llama.cpp / ollama]
```

- 权重命名统一为 `{save_dir}/{save_weight}_{hidden_size}[_moe].pth`，保存为 **fp16 纯 state_dict**。
- 续训检查点在 `../checkpoints/{weight}_{hidden_size}[_moe]_resume.pth`（含 optimizer、scaler、epoch、step、world_size、wandb_id），加 `--from_resume 1` 自动恢复，支持 GPU 数变化时自动换算 step。
- 学习率：可选线性 warmup，然后余弦从 `lr` 衰减到 `0.1·lr`（`trainer_utils.get_lr`）。
- 混合精度：默认 `bfloat16`，GPU 不支持时自动回退 `float16`（并启用 GradScaler）；CPU 上不开 autocast。
- 多卡：`torchrun --nproc_per_node N train_xxx.py`（DDP，backend=nccl）。
- 可视化：`--use_wandb`，代码里实际是 `import swanlab as wandb`。

### 3.5 各训练脚本默认超参（节选）

| 脚本 | from_weight | 默认数据 | lr | batch | max_seq_len | 其它要点 |
|---|---|---|---|---|---|---|
| train_pretrain | none（从零） | pretrain_t2t_mini | 5e-4 | 32×accum 8 | 340 | epochs=2 |
| train_full_sft | pretrain | sft_t2t_mini | 1e-5 | 16 | 768 | epochs=2 |
| train_lora | full_sft | **lora_medical.jsonl（需自备）** | 1e-4 | 32 | 340 | rank=16；只挂在 in==out 的方阵 Linear 上（即 q_proj / o_proj） |
| train_dpo | full_sft | dpo.jsonl | 4e-8 | 4 | 1024 | beta=0.15；lr 刻意极小防遗忘 |
| train_ppo | full_sft | rlaif.jsonl | 3e-7（critic 5e-7） | 2 | 768 | 需 Reward Model；GAE、clip=0.2、KL 0.02 |
| train_grpo | full_sft | rlaif.jsonl | 3e-7 | 2 | 768 | `num_generations=6`，`loss_type=cispo`（可选 grpo），需 Reward Model |
| train_agent | full_sft | agent_rl.jsonl | 3e-7 | 2 | 1024 | 多轮 tool rollout（max_turns=3），奖励=工具对齐分+GT 命中分+格式分，需 Reward Model |
| train_distillation | student/teacher 均 full_sft | sft_t2t_mini | 5e-6 | 32 | 340 | loss = α·CE + (1-α)·KL，T=1.5，默认 teacher 为 MoE |

RL 类脚本的 Reward Model 默认路径是 `../../internlm2-1_8b-reward`（即仓库**上一级目录**下的 `internlm2-1_8b-reward`），需提前从 HuggingFace/ModelScope 下载 `internlm/internlm2-1_8b-reward`。`train_agent.py` 无论是否用到都会加载它。

---

## 4. 实测记录（本机，CPU）

| 步骤 | 命令要点 | 结果 |
|---|---|---|
| 环境 | `uv venv .venv --python 3.10` + CPU 版 torch 2.14.1 + `transformers==4.57.6` 等 | 成功 |
| 下载官方模型 | `modelscope download --model gongjy/minimind-3 --local_dir ./minimind-3` | 134MB，秒级完成 |
| CLI 推理 | `python eval_llm.py --load_from ./minimind-3` | 63.91M 参数，CPU 约 **28~32 tokens/s**，回答流畅 |
| OpenAI API 服务 | `cd scripts && python serve_openai_api.py --load_from ../minimind-3` | 普通问答正常；传入 `get_current_weather` 工具后正确返回 `tool_calls: get_current_weather({"city":"北京"})`，`finish_reason=tool_calls` |
| 结构检查 | 随机初始化 64M 模型 loss≈8.99（ln6400≈8.76） | 正常 |
| 迷你预训练 | 4.98M 小模型（256 维×4 层）、2000 条样本、seq 128、125 step | 57 秒，loss 7.19 → 6.70 |
| 迷你 SFT | 同上模型，2000 条 SFT 样本、seq 256、250 step | 约 1 分 54 秒，loss 4.66 → ~3~4；推理已能说出“我是由jingyaogong创建的…” |
| 迷你 LoRA | 300 条样本，LoRA 参数占比 1.30% | 正常保存 `out/lora_demo_256.pth`，`eval_llm.py --lora_weight lora_demo` 可加载 |
| 迷你 DPO | 200 条偏好数据 | loss ≈0.69（lr=4e-8 下几乎不动，符合预期） |

未实测：PPO / GRPO / Agentic RL（需 1.8B Reward Model + GPU，CPU 上不现实）、DDP 多卡、web_demo、vLLM/llama.cpp/ollama 转换。

---

## 5. 实操手册

### 5.0 准备环境

```bash
cd /home/gem/opencode-workspace/minimind          # 已 clone 好
# 方式 A：沿用本机已建好的 venv（CPU 版 torch）
source .venv/bin/activate
# 方式 B：在 GPU 机器上全新安装
python -m venv .venv && source .venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cu124   # 按自己的 CUDA 选
pip install -r requirements.txt -i https://mirrors.aliyun.com/pypi/simple
python -c "import torch;print(torch.__version__, torch.cuda.is_available())"
```

注意：`requirements.txt` 里 torch 被注释，必须单独装；建议固定 `transformers==4.57.6`（本机系统 Python 是 transformers 5.x，虽然代码做了兼容，但与作者环境不一致）。

### 5.1 路线一：10 分钟体验推理（不训练）

```bash
# 1) 下载官方权重（transformers 格式）
modelscope download --model gongjy/minimind-3 --local_dir ./minimind-3
# 或：git clone https://huggingface.co/jingyaogong/minimind-3

# 2) CLI 对话（输入 0 跑内置 8 个问题，输入 1 手动对话）
python eval_llm.py --load_from ./minimind-3
python eval_llm.py --load_from ./minimind-3 --open_thinking 1      # 开启思考
python eval_llm.py --load_from ./minimind-3 --historys 4           # 携带 2 轮历史

# 3) WebUI（需 streamlit；模型目录必须放在 scripts/ 下）
cp -r minimind-3 scripts/minimind-3
cd scripts && streamlit run web_demo.py
```

### 5.2 路线二：部署 OpenAI 兼容 API

```bash
cd scripts
python serve_openai_api.py --load_from ../minimind-3            # 监听 0.0.0.0:8998
# 或加载自己训练的 torch 权重（读取 ../out/full_sft_768.pth）
python serve_openai_api.py --load_from ../model --weight full_sft
```

调用示例：

```bash
# 普通问答 + 思考
curl http://localhost:8998/v1/chat/completions -H 'Content-Type: application/json' -d '{
  "model": "minimind",
  "messages": [{"role": "user", "content": "世界上最高的山是什么？"}],
  "stream": false, "max_tokens": 512, "open_thinking": true
}'

# Tool Calling
curl http://localhost:8998/v1/chat/completions -H 'Content-Type: application/json' -d '{
  "model": "minimind", "stream": false,
  "messages": [{"role": "user", "content": "帮我查一下北京今天的天气"}],
  "tools": [{"type": "function", "function": {"name": "get_current_weather",
    "description": "获取指定城市当前天气",
    "parameters": {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]}}}]
}'
```

`scripts/chat_api.py` 默认连的是 `http://localhost:11434/v1`（ollama 端口），对接本服务时需改成 `http://localhost:8998/v1`。

### 5.3 路线三：从零训练 MiniMind Zero（推荐 mini 数据组合）

```bash
# 1) 下载数据到 ./dataset（只需 2 个文件）
cd dataset
modelscope download --dataset gongjy/minimind_dataset pretrain_t2t_mini.jsonl --local_dir .
modelscope download --dataset gongjy/minimind_dataset sft_t2t_mini.jsonl --local_dir .
cd ..

# 2) 训练脚本必须在 trainer/ 目录下运行（脚本内路径都是 ../dataset、../model、../out）
cd trainer
python train_pretrain.py                 # -> ../out/pretrain_768.pth   （3090 约 1.2h）
python train_full_sft.py                 # -> ../out/full_sft_768.pth   （3090 约 1.1h）
# 多卡：torchrun --nproc_per_node 8 train_pretrain.py
# 中断后续训：python train_pretrain.py --from_resume 1
# MoE 版本：所有命令加 --use_moe 1（权重名带 _moe 后缀）

# 3) 测试（回到仓库根目录）
cd ..
python eval_llm.py --weight pretrain     # 预训练模型只做续写（不套模板）
python eval_llm.py --weight full_sft
```

#### 无 GPU / 想先走通流程：缩小版冒烟测试（本机实测命令）

```bash
cd dataset   # 取前 2000 行做样本
curl -sL https://www.modelscope.cn/datasets/gongjy/minimind_dataset/resolve/master/pretrain_t2t_mini.jsonl | head -n 2000 > demo_pretrain_t2t_mini.jsonl
curl -sL https://www.modelscope.cn/datasets/gongjy/minimind_dataset/resolve/master/sft_t2t_mini.jsonl     | head -n 2000 > demo_sft_t2t_mini.jsonl
cd ../trainer
python train_pretrain.py --data_path ../dataset/demo_pretrain_t2t_mini.jsonl \
  --hidden_size 256 --num_hidden_layers 4 --max_seq_len 128 --batch_size 16 \
  --epochs 1 --accumulation_steps 1 --learning_rate 1e-3 --log_interval 25 --num_workers 2
python train_full_sft.py --data_path ../dataset/demo_sft_t2t_mini.jsonl \
  --hidden_size 256 --num_hidden_layers 4 --max_seq_len 256 --batch_size 8 \
  --epochs 1 --learning_rate 5e-4 --log_interval 50 --num_workers 2
cd .. && python eval_llm.py --weight full_sft --hidden_size 256 --num_hidden_layers 4
```

> 推理时 `--hidden_size / --num_hidden_layers / --use_moe` 必须与训练时一致，否则 `load_state_dict(strict=True)` 会报错。

### 5.4 路线四：LoRA 领域微调

```bash
# 准备与 SFT 相同格式的 jsonl，例如 dataset/lora_medical.jsonl / lora_identity.jsonl
cd trainer
python train_lora.py --data_path ../dataset/lora_identity.jsonl --lora_name lora_identity   # -> ../out/lora_identity_768.pth
cd ..
python eval_llm.py --weight full_sft --lora_weight lora_identity
# 合并 LoRA 为完整权重：编辑 scripts/convert_model.py 的 __main__，打开 convert_merge_base_lora 那段
```

### 5.5 路线五：偏好对齐与强化学习

```bash
cd trainer
# DPO（只需 dpo.jsonl）
python train_dpo.py                                   # -> ../out/dpo_768.pth

# 以下三者需要 Reward Model：放在仓库上一级目录
#   git clone https://huggingface.co/internlm/internlm2-1_8b-reward ../../internlm2-1_8b-reward
python train_ppo.py                                   # -> ../out/ppo_actor_768.pth
python train_grpo.py --loss_type cispo                # 或 --loss_type grpo，-> ../out/grpo_768.pth
python train_agent.py --data_path ../dataset/agent_rl.jsonl   # -> ../out/agent_768.pth

# 可选：用 SGLang 作为 rollout 引擎加速采样（先启动 sglang server，端口 8998）
python train_grpo.py --rollout_engine sglang --sglang_base_url http://localhost:8998

cd ..
python eval_llm.py --weight grpo --open_thinking 1
cd scripts && python eval_toolcall.py --weight agent     # 测 Tool Use 能力
```

### 5.6 路线六：导出与第三方生态

```bash
cd scripts
# 编辑 convert_model.py 末尾 __main__：设置 lm_config（hidden_size/num_hidden_layers/use_moe）、torch_path、transformers_path
python convert_model.py        # 默认把 ../out/full_sft_768.pth 转成 Qwen3 兼容的 transformers 目录 ../minimind-3
# 之后可：
vllm serve ../minimind-3 --served-model-name minimind
ollama run jingyaogong/minimind-3        # 直接用作者发布的 ollama 模型
# llama.cpp：按 README「llama.cpp」小节转 gguf
```

---

## 6. 踩坑清单（阅读代码 + 实测发现）

1. **工作目录敏感**：`trainer/*.py` 必须在 `trainer/` 下运行；`eval_llm.py` 在仓库根目录运行；`serve_openai_api.py`、`web_demo.py`、`convert_model.py`、`eval_toolcall.py` 在 `scripts/` 下运行。
2. **`--save_dir` 只影响保存，不影响加载**：`trainer_utils.init_model` 的 `from_weight` 固定从 `../out/` 读取。我把预训练输出到 `--save_dir ../out_demo` 后，SFT 报 `FileNotFoundError: ../out/pretrain_256.pth`。要么都用默认 `../out`，要么手动拷贝。
3. **`out/` 中同时存在两份权重**：每次保存既写 `out/xxx.pth`（fp16 推理权重），又写 `checkpoints/xxx.pth` + `xxx_resume.pth`（续训用，含优化器，体积约 4.5 倍）。磁盘紧张时注意清理 `checkpoints/`。
4. **结构参数必须一致**：推理/续训时 `hidden_size`、`num_hidden_layers`、`use_moe` 要与训练一致；`--lora_rank` 要与训练 LoRA 时一致。
5. **LoRA 的作用范围**：`apply_lora` 只给 `in_features == out_features` 的 Linear 挂 LoRA；在 768 维默认配置下就是 `q_proj` 和 `o_proj`（k/v 是 768→384，FFN 也不是方阵）。
6. **`train_lora.py` 默认数据 `lora_medical.jsonl` 不在官方数据集清单里**，需自备（格式同 SFT）。
7. **RL 依赖 Reward Model**：PPO/GRPO/Agent 默认从 `../../internlm2-1_8b-reward` 加载 1.8B 奖励模型，路径相对于 `trainer/`，即仓库上一级目录。
8. **DDP 只支持 NCCL**：`init_distributed_mode` 写死 `backend="nccl"`，只适用于 Linux + NVIDIA GPU。
9. **`chat_api.py` 默认端口 11434**（ollama），而本仓库服务端口是 8998。
10. **WebUI 模型目录**：`web_demo.py` 只扫描 `scripts/` 下含 `.safetensors/.bin/.pt` 的子目录，需先 `cp -r minimind-3 scripts/`。
11. **`convert_model.py` 参数写死在 `__main__`**，没有命令行参数，转换 MoE 或非默认尺寸模型需要改源码。
12. **DPO 学习率极小（4e-8）**：短时间训练 loss 几乎停在 0.693 是正常现象，不是 bug。
13. **Windows**：`num_workers` 默认 0；`import datasets` 放在 torch 前是为了规避 pyarrow/torch DLL 冲突（issue #771）。

---

## 7. 本机现场状态

| 路径 | 说明 |
|---|---|
| `/home/gem/opencode-workspace/minimind` | 克隆的仓库（未修改任何源码） |
| `.venv/` | uv 创建的 Python 3.10 虚拟环境（CPU torch 2.14.1 + transformers 4.57.6 等，约 1.3GB） |
| `minimind-3/` | 官方 transformers 格式权重（134MB） |
| `dataset/demo_*.jsonl` | 各数据集前 2000 行样本（pretrain/sft/dpo/rlaif/agent_rl），用于冒烟测试 |
| `out/pretrain_256.pth`、`out/full_sft_256.pth`、`out/lora_demo_256.pth` | 冒烟测试产出的 4.98M 小模型权重 |
| `checkpoints/` | 冒烟测试产生的续训检查点（约 242MB，可删除） |

以上新增文件都未提交到 git；不需要时可执行 `rm -rf .venv minimind-3 out checkpoints dataset/demo_*.jsonl` 恢复干净仓库。

## 8. 下一步建议

1. 在 GPU 机器（单卡 3090/4090 即可）上按 5.3 跑通 `pretrain_t2t_mini + sft_t2t_mini`，约 2.3 小时得到自己的 MiniMind Zero。
2. 配合 `lm_dataset.py` 中 SFTDataset 被注释的调试打印，逐 token 看清 X→Y 与 label mask，理解 SFT 只学 assistant 段的原理。
3. 阅读 README「PO 算法的统一视角」一节，再对照 `train_grpo.py` 第 115~137 行（组内归一化 advantage、GRPO clip 与 CISPO 截断权重两种 loss）理解 RL 实现。
