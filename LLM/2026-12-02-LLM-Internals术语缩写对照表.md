# 《大模型原理与架构》术语缩写对照表(零基础版)

> 配套书目:[大模型原理与架构 | LLM Internals](https://yeasy.gitbook.io/llm_internals)
> 目标读者:**没有 PyTorch 与 Transformer 基础**的初学者。读书时遇到不认识的术语、缩写、符号,先查本表。
> 用法建议:先读第 1 节「零基础必读」,再按书的章节顺序读;正文里遇到黑话随时回来查。表格大致按「数学 → 网络基础 → 分词 → Transformer → 位置编码 → 预训练 → 训练 → 分布式 → 对齐 → 解码 → 推理优化 → 服务 → 硬件 → 模型家族 → 数学符号」排列,与书的篇章顺序基本一致。

---

## 1. 零基础必读:先搞懂这 10 个概念

读这本书之前,下面 10 个词如果看不懂,后面每一章都会卡住。建议先把这节读两遍。

| # | 概念 | 一句话理解 |
| --- | --- | --- |
| 1 | **张量(Tensor)** | 就是"多维数字表格"。一个数是标量,一排数是向量,一张表是矩阵,一堆表就是张量。代码里写 `x.shape = (2, 3, 4)` 意思是 2 块、每块 3 行、每行 4 列。 |
| 2 | **参数(Parameters / Weights)** | 模型里所有可调的数字。GPT 这类模型有几十亿到几万亿个这样的数,训练就是不断微调它们。"7B 模型"= 有 70 亿个参数。 |
| 3 | **前向传播(Forward)** | 输入数据进去,一层层算出来一个预测。比如输入"今天天气真",模型算出下一个词的概率表。 |
| 4 | **损失(Loss)** | 衡量"模型预测得有多差"的一个数,越小越好。预测越准,损失越低。 |
| 5 | **反向传播(Backpropagation)** | 从损失出发,倒着算出"每个参数该往哪个方向调一点,能让损失变小"。这个"方向"叫**梯度**。 |
| 6 | **训练循环** | 重复三步:①前向算损失 → ②反向算梯度 → ③按梯度更新参数。跑几十万上百万次,模型就"学会"了。 |
| 7 | **词元(Token)** | 模型眼里文本的最小单位。不是"字"也不是"词",而是分词器切出来的小片段,如 `今天` / `天气` / `真` / `好`。模型每次预测"下一个词元"。 |
| 8 | **嵌入(Embedding)** | 把离散的词元变成一串连续数字(向量),比如每个词元变成 4096 个小数。这样词才能做数学运算。 |
| 9 | **注意力(Attention)** | 模型在处理当前词时,"回头看"前面哪些词最重要,并按重要程度加权汇总信息。这是 Transformer 的核心部件。 |
| 10 | **上下文窗口(Context Window)** | 模型一次能"看见"的最大词元数。超过就装不下。上下文越长,KV 缓存越大,推理越贵。 |

**一句话串起来**:文本切成**词元** → 查表变**向量(嵌入)** → 过几十层**注意力 + 前馈网络**的**前向**计算 → 预测下一个词元的概率 → 和真实答案比算**损失** → **反向传播**改**参数** → 循环百万次 = 训练;训练完逐个词元往外吐 = 推理。

---

## 2. 数学与信息论

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 标量 / 向量 / 矩阵 | Scalar / Vector / Matrix | 一个数 / 一排数 / 一张数表。张量是它们的统称。 |
| 张量 | Tensor | 多维数组,深度学习里所有数据和参数的载体。 |
| 点积 | Dot Product | 两个等长向量逐位相乘再求和,衡量方向是否一致。注意力打分就是点积。 |
| 转置 | Transpose | 矩阵行列互换,记作 `Wᵀ`。 |
| 范数 | Norm | 向量的"长度"。L2 范数最常见(各分量平方和开根号)。 |
| 余弦相似度 | Cosine Similarity | 两个向量夹角的余弦,取值 −1~1,越大越相似。 |
| Softmax | — | 把一排任意实数变成"非负、和为 1"的概率分布。差 1 的两个分数,权重比恰好是 e 倍(≈2.72)。 |
| Sigmoid | Logistic Function | 把一个数压到 0~1 之间,常用来当"门"(开多少、放多少)。 |
| 归一化 | Normalization | 把数字拉回统一尺度,防止越算越大或越算越小。 |
| 梯度 | Gradient | "损失对参数的导数",即参数往哪边动一点能让损失下降最快。 |
| 反向传播 | Backpropagation | 从损失倒着逐层算梯度的算法,简称 BP。 |
| 雅可比矩阵 | Jacobian | 一堆输出对一堆输入的偏导数排成的矩阵,用于链式法则求梯度。 |
| 损失函数 | Loss Function | 衡量预测与答案差距的函数。 |
| 交叉熵 | Cross-Entropy | 分类任务的标准损失:模型给正确答案的概率越低,交叉熵越大。语言模型的训练损失就是它。 |
| 熵 | Entropy | 一个分布自身的不确定性。语言的熵 > 0,所以损失永远降不到 0(不是 bug)。 |
| KL 散度 | Kullback-Leibler Divergence | 衡量两个概率分布的差距。最小化交叉熵等价于让模型分布逼近真实分布。 |
| 困惑度 | Perplexity, PPL | 交叉熵取指数,可读作"模型平均在几个候选之间犹豫"。越低越好。 |
| 期望 | Expectation | 随机变量按概率加权的平均值。 |
| 方差 / 标准差 | Variance / Standard Deviation | 衡量数字分散程度;标准差 = 方差开根号。 |
| 幂律 | Power Law | 形如 `y = a·x^b` 的规律。规模定律说:损失随参数/数据/算力按幂律下降。 |
| argmax | Argument of Maximum | 取最大值所在的位置。用在选词上就是"挑概率最大的词元"(贪心解码)。 |
| one-hot | One-Hot Encoding | 只有一位是 1、其余全 0 的向量,用来表示一个类别。 |
| logits | — | Softmax **之前**的原始分数(可正可负),Softmax 之后才是概率。API 参数 `logit_bias` 改的就是它。 |
| nat / bit | — | 信息量的单位。以 e 为底是 nat,以 2 为底是 bit。跨模型比较损失要用 bit/字节。 |
| 拟合 / 过拟合 | Fitting / Overfitting | 学会规律 / 把训练数据背下来了但不会举一反三。 |

---

## 3. 神经网络与 PyTorch 基础

> 这一节专门照顾零基础:PyTorch 是写模型最常用的 Python 库,书附录 A.2 的示例全是它。

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 神经元 | Neuron | 一个小计算单元:输入加权求和 → 过激活函数 → 输出。 |
| 层 | Layer | 一排神经元。深度学习 = 很多层叠起来。 |
| 权重 / 偏置 | Weight / Bias | 层里的可调参数。`y = Wx + b` 里的 `W` 和 `b`。 |
| 激活函数 | Activation Function | 给非线性能力的函数(否则堆再多层也等于一层)。常见:ReLU、GELU、SwiGLU。 |
| MLP | Multi-Layer Perceptron | 多层感知机,即最普通的"全连接前馈网络"。 |
| FFN | Feed-Forward Network | 前馈网络。Transformer 每层里"注意力之后的那个大 MLP",参数占每层约八成。 |
| 优化器 | Optimizer | 负责"按梯度更新参数"的算法,如 SGD、Adam、AdamW。 |
| 学习率 | Learning Rate, LR | 每次参数更新的步长。太大震荡发散,太小学不动。 |
| 批 / 批大小 | Batch / Batch Size | 一次前向+反向同时处理的样本数。 |
| epoch | — | 把整个训练数据集完整过一遍叫一个 epoch。 |
| 训练/验证/测试集 | Train / Val / Test | 学参数用的数据 / 调参时评估用的 / 最终只考一次的数据。 |
| Dropout | — | 训练时随机让一部分神经元输出置 0,防止过拟合。 |
| 初始化 | Initialization | 训练开始前给参数赋初值(如标准差 0.02 的正态分布)。 |
| **PyTorch** | — | Meta 开源的深度学习框架,Python 写法,书附录 A.2 示例用它。 |
| `torch.Tensor` | — | PyTorch 里的张量对象,可放在 CPU 或 GPU 上。 |
| `nn.Module` | — | PyTorch 里"层/模型"的基类,自定义模型都继承它。 |
| `forward()` | — | 定义前向计算的方法。 |
| `backward()` | — | 触发反向传播、算出梯度。 |
| `optimizer.step()` | — | 按已有梯度更新一次参数。 |
| `zero_grad()` | — | 清空上一轮梯度(梯度默认累加)。 |
| `autograd` | — | PyTorch 的自动求导引擎,自动记录运算并算梯度。 |
| `state_dict` | — | 模型所有参数的字典,用于保存/加载权重。 |
| `DataLoader` | — | 按批喂数据的工具,负责打乱、分批、多进程读取。 |
| `device` / `.to()` | — | 指定张量在 CPU 还是 GPU 上。`model.cuda()` = 搬到 GPU。 |
| `dtype` | — | 数字精度类型,如 `float32`、`bfloat16`。精度越低越省显存越快,但可能损失精度。 |
| GEMM | General Matrix Multiply | 通用矩阵乘法,GPU 上最主要、最被优化的运算。 |
| 广播 | Broadcasting | 形状不同的张量按规则自动对齐运算(如给矩阵每行加同一个向量)。 |

---

## 4. 分词与文本表示(第 3.1–3.2 节)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 词元 | Token | 模型处理文本的最小单位,可能是字、词的一部分、或整个词。 |
| 分词器 | Tokenizer | 把字符串切成词元序列、也能把词元还原成文本的工具。 |
| 词表 | Vocabulary / Vocab | 全部合法词元的列表。Llama 3 词表 128,000 个;GPT-2 是 50,257。 |
| BPE | Byte Pair Encoding | 字节对编码:从字符开始,反复把最常见的相邻对合并成新词元。目前主流分词算法。 |
| 字节级 BPE | Byte-Level BPE | 从字节(0–255)出发做 BPE。好处:任何文本(含生僻字、emoji)都能切开,不会出现"切不了"。 |
| 压缩率 | Compression Ratio | 平均一个词元对应多少字符。Llama 3 英文约 3.94 字符/词元。 |
| 嵌入 / 词嵌入 | Embedding / Word Embedding | 查表把词元 ID 变成向量(如 4096 维)。是模型的"输入端字典"。 |
| 隐藏维 / 隐藏状态 | Hidden Size / Hidden State | 每个位置的向量宽度(如 4096)。书里记 `d_model`。 |
| 上下文表示 | Contextualized Representation | 深层网络输出的向量,已融合上下文;它与静态词嵌入不同,方差里 95% 以上来自上下文。 |
| 特殊词元 | Special Tokens | 标记结构的词元。`[CLS]` 首位、`[SEP]` 分隔、`[MASK]` 遮盖、`[PAD]` 补齐;自回归侧 `<s>` 开始、`</s>`/`EOS` 结束。 |
| EOS | End Of Sequence | 结束词元。模型选中它即停止生成。 |
| 聊天模板 | Chat Template | 把系统提示、用户、助手消息包装成带角色标记的词元序列。模板错 = 模型看到没见过的格式。 |
| prompt / 提示词 | Prompt | 交给模型的输入文本。 |
| 序列 | Sequence | 一串词元。`T` 常表示序列长度(词元数)。 |
| LM head | Language Model Head | 最后把隐藏向量投影成"每个词元一个分数"的输出层,形状 `[d_model, n_vocab]`。 |
| logits 行 | — | LM head 输出的一行分数,长度 = 词表大小(Llama 3 8B 为 128,256)。 |
| 各向同性 | Isotropic | 向量在各方向均匀分布。语言模型隐状态不是各向同性,余弦相似度不能直接当语义距离。 |

---

## 5. Transformer 结构(第 2–3 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| Transformer | — | 2017 年提出的架构,核心是注意力机制,现代 LLM 的统一骨架。 |
| 注意力 | Attention | 让每个位置"回头看"上下文,按相关性加权汇总信息的机制。 |
| 自注意力 | Self-Attention | 序列自己内部做注意力(每个位置看同一条序列的其他位置)。 |
| 缩放点积注意力 | Scaled Dot-Product Attention | `softmax(QKᵀ/√d)·V`。除以 √d 是为了防止分数过大导致梯度消失。 |
| Q / K / V | Query / Key / Value | 查询="我在找什么";键="我能被怎么匹配";值="匹配上后读走的内容"。类比查字典。 |
| 头 | Head | 一次注意力运算。多头 = 并行做多次,各看不同方面的关系。 |
| MHA | Multi-Head Attention | 多头注意力:每个头都有独立的 Q、K、V 投影。 |
| MQA | Multi-Query Attention | 多查询注意力:所有查询头共用**一组** K、V。省缓存最多,质量略降。 |
| GQA | Grouped-Query Attention | 分组查询注意力:MHA 与 MQA 的折中,每 n 个查询头共用一组 K/V(常见 8 个 KV 头)。Llama 3 用它。 |
| MLA | Multi-head Latent Attention | 多头隐向量注意力(DeepSeek-V2/V3):把所有头的 K/V 压成一个低维隐向量再缓存,推理时把上投影"吸收"进 Q 和输出。缓存最小,代价是 decode 计算变大。 |
| KV 头 | KV Head | 专门存 K、V 的头数,记 `n_kv`。决定 KV 缓存大小。 |
| 因果掩码 | Causal Mask | 让位置只能看见自己和之前的词元(不能偷看未来),记 `M`,把未来位置分数置 −∞。 |
| 编码器 | Encoder | 双向读输入的模块(BERT 用)。 |
| 解码器 | Decoder | 从左到右逐词生成的模块(GPT 用)。 |
| 编码器-解码器 | Encoder-Decoder, Enc-Dec | 一边读一边写的架构(T5、BART)。 |
| 仅解码器 | Decoder-Only | 只用解码器的架构,今天 LLM 的默认形态。 |
| 残差连接 | Residual Connection | `输出 = 输入 + 子层输出`。让深层网络好训练,信息可直接"抄近道"。 |
| 残差流 | Residual Stream | 沿残差连接一路流通的主干向量,宽度即 `d_model`,可看作"信息高速公路"。 |
| 层归一化 | LayerNorm | 对每个位置的向量按层做归一化,稳定训练。 |
| RMSNorm | Root Mean Square Norm | 只用均方根缩放、不减均值的简化归一化,更快。Llama 系列默认。 |
| 前置归一化 | Pre-Norm | 归一化放在子层**之前**(残差支路上)。GPT-2 起的默认,深层更稳。 |
| GELU | Gaussian Error Linear Unit | 常用激活函数,平滑版 ReLU。 |
| SwiGLU | SwiGLU | 门控前馈激活:`Swish(xW₁) ⊙ (xW₃)` 再乘 `W₂`。Llama 系列默认,比 GELU 效果好。 |
| FFN 中间宽度 | `d_ff` | 前馈层中间层的宽度,通常为 `d_model` 的 8/3~3.5 倍(如 4096 → 14,336)。 |
| 升维 / 降维矩阵 | `W_up` / `W_down` | FFN 里先升到 `d_ff` 再降回 `d_model` 的两个矩阵。 |
| 输出投影 | `W_O` | 把各头拼接结果投回 `d_model` 的矩阵。 |
| 块 | Block / Layer | Transformer 的一个重复单元(注意力 + FFN + 残差 + 归一化)。Llama 3 8B 有 32 层。 |
| 左起对齐 | Shifted Labels | 自回归训练时,用位置 i 的输出预测位置 i+1 的词元。 |

---

## 6. 位置编码(第 4 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 位置编码 | Positional Encoding, PE | 给词元注入"你在第几位"的信息。注意力本身不区分顺序,必须显式告诉它。 |
| 正弦位置编码 | Sinusoidal PE | 用不同频率的 sin/cos 生成位置向量,无需训练(原始 Transformer)。 |
| 可学习位置编码 | Learned PE | 给每个位置存一个可训练向量(GPT-2、BERT)。超出训练长度直接报错。 |
| 注入方式 | — | 加到嵌入上(绝对)/ 乘到每层 Q、K 上 / 加到注意力分数上,三类。 |
| RoPE | Rotary Position Embedding | 旋转位置编码:把 Q、K 按位置做二维旋转,内积天然只依赖**相对距离**。今天新模型的默认。 |
| 旋转 | Rotation | 在每对相邻维度上转一个角度。位置越远转得越多,角度差即相对距离。 |
| 底数 | Base | RoPE 频率公式里的 θ 基数(默认 10,000)。Llama 3 取 500,000 以支持长上下文。 |
| 相对位置 | Relative Position | 只关心"隔多远",不关心"各自在哪"。 |
| 绝对位置 | Absolute Position | 明确第几位。可学习位置表是绝对的。 |
| 外推 | Extrapolation | 输入比训练时更长时模型是否还能工作。所有 PE 方案的核心考题。 |
| 位置内插 | Position Interpolation, PI | 把位置"压一压"塞进训练长度,需要续训;高频分辨率会损失。 |
| NTK 感知缩放 | NTK-aware Scaling | 只把低频部分内插、高频保留的长度扩展法。 |
| YaRN | Yet another RoPE extensioN | 分频段处理的 RoPE 扩展方案(DeepSeek 用),效果比 PI 稳。 |
| ALiBi | Attention with Linear Biases | 给注意力分数加线性距离惩罚,相当于给每个头一扇固定宽度的"软窗"。 |
| 频率 | Frequency | RoPE 里不同维度对旋转的快慢。高频管近距离、低频管远距离。 |

---

## 7. 预训练(第 5 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 预训练 | Pre-training | 用海量无标注文本做"预测下一个词元"的初始训练,最贵的一步。 |
| 自回归 | Autoregressive, AR | 从左到右逐个预测下一个词元。GPT 系列的目标。 |
| 因果语言模型 | Causal LM, CLM | 自回归语言模型的别称(只能看左边)。 |
| 掩码语言模型 | Masked LM, MLM | 把一部分词元遮住,用双向上下文猜它是什么(BERT 的目标,即"完形填空")。 |
| 下一句预测 | Next Sentence Prediction, NSP | BERT 的辅助任务:判断两句话是否相邻。后被证明用处不大。 |
| 目标函数 | Objective Function | 训练要最小化的那个损失。决定模型"学什么"。 |
| 监督位置 | Supervised Position | 一次前向里产生损失的位置数。自回归 T 个序列给 T−1 个,MLM 只给约 15%。 |
| 规模定律 | Scaling Law | 损失随参数量、数据量、算力按幂律下降的统计规律,可外推。 |
| Kaplan | — | OpenAI 2020 年的规模定律论文(参数多比数据多更重要)。 |
| Chinchilla | — | DeepMind 2022 年修正:算力最优配比约 20 词元/参数。今天实际训练远超它。 |
| 计算最优 | Compute-Optimal | 给定算力,参数量与数据量的最佳分配点。 |
| 词元/参数比 | Tokens-per-Parameter | 训练数据量 ÷ 参数量。Llama 3 8B 约 1,900(服务量大时该训到远超算力最优)。 |
| 语料 | Corpus | 训练用的文本集合。 |
| 数据管线 | Data Pipeline | 从原始网页到可训练数据的流水线:抽取 → 语言识别 → 质量过滤 → 去重 → 混合配比。 |
| 去重 | Deduplication | 去掉重复文档。MinHash/模糊哈希找近似重复;**不是越狠越好**,过度去重会伤成绩。 |
| MinHash | — | 用随机哈希签名快速找近似重复文档对的算法。 |
| 配比 | Data Mix | 不同来源(网页/代码/书/论文)的数据按什么比例混合。 |
| 无损压缩 | Lossless Compression | 语言建模等价于压缩:损失越低,同一段文本压得越短。 |
| 训练步数 | Steps | 参数更新的次数。 |
| 打包 | Packing | 把短文档拼成满长序列训练,省算力、让位置表各行受训均匀。 |

---

## 8. 训练技术与优化器(第 6 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 优化器 | Optimizer | 更新参数的算法。 |
| SGD | Stochastic Gradient Descent | 最基础的随机梯度下降。 |
| Adam | — | 自适应学习率优化器,给每个参数单独调步长。 |
| AdamW | Adam with Decoupled Weight Decay | Adam + 解耦权重衰减,当前 LLM 训练默认。 |
| 权重衰减 | Weight Decay | 每步把参数往 0 拉一点点,防止过拟合。 |
| 学习率调度 | LR Schedule | 训练过程中学习率随步数变化的曲线。 |
| 预热 | Warmup | 开头几百~几千步把学习率从小升到峰值,防止初期震荡。 |
| 余弦退火 | Cosine Annealing | 学习率按余弦曲线从中段高位降到末尾。 |
| WSD | Warmup-Stable-Decay | 预热 → 长时间平稳 → 最后 10% 快速衰减(MiniCPM 提出),方便随时早停。 |
| 逆平方根衰减 | Inverse Square Root | 原始 Transformer 的调度:1/√step 缓慢下降。 |
| 梯度裁剪 | Gradient Clipping | 梯度太大时按范数截断,防止一次坏批次毁掉模型。 |
| 梯度累积 | Gradient Accumulation | 小批多次前向反向后才更新一次,模拟大批。 |
| 混合精度 | Mixed Precision | 前向反向用低精度(BF16/FP16)算,参数更新保留 FP32。省显存、提速。 |
| FP32 | 32-bit Float | 单精度浮点,训练的"基准精度"。 |
| FP16 | 16-bit Float | 半精度。数值范围小,易溢出/下溢。 |
| BF16 | Brain Float 16 | 与 FP32 同指数范围的 16 位格式,大模型训练主流。 |
| FP8 | 8-bit Float | 8 位浮点。Hopper 及之后 GPU 支持,推理量化常用。 |
| INT8 / INT4 | 8/4-bit Integer | 整数量化。4 位 weight-only 是端侧部署常用。 |
| Tensor Core | — | GPU 里专做矩阵乘加的硬件单元,对低精度矩阵乘有加速。 |
| 激活检查点 | Activation Checkpointing / Gradient Checkpointing | 只存少数层的激活,反向用到时重算。省显存、费时间。 |
| 重算 | Recomputation | 用计算换显存:丢掉中间结果,需要时重新前向算一遍。 |
| 超参数 | Hyperparameter | 人工设定的旋钮:学习率、批大小、层数等(不是学出来的)。 |
| z-loss | — | 约束输出层 Softmax 配分函数的正则项,防止 logits 整体漂移。 |
| QK-Norm / QK-clip | — | 控制注意力分数尺度的手段:打分前归一化 Q/K,或更新后回缩。 |
| logit soft-cap | — | 用 tanh 把注意力分数压进固定区间,防失控。 |
| μP | Maximal Update Parametrization | 让超参数能从小模型直接迁移到大模型的初始化方案。 |
| 检查点 | Checkpoint | 存到磁盘的训练状态(参数+优化器+步数),用于断点续训。 |
| 故障词元 | Glitch Token | 学坏的词元,遇到就异常(如重复输出)。 |

---

## 9. 分布式训练(第 7 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 显存 | VRAM / GPU Memory | GPU 上的内存(HBM)。放权重、梯度、优化器、激活、KV 缓存。 |
| 模型状态 | Model States | 训练时参数 + 梯度 + 优化器状态的合称,显存大头。 |
| 激活 | Activation | 前向各层的中间输出,反向传播要用。训练显存的另一大头。 |
| 并行策略 | Parallelism Strategy | 把模型/数据切到多张卡上的方法。 |
| DP | Data Parallelism | 数据并行:每卡一份完整模型,各吃不同的数据,梯度同步。 |
| DDP | Distributed Data Parallel | PyTorch 官方的数据并行实现。 |
| FSDP | Fully Sharded Data Parallel | 全切片数据并行:参数、梯度、优化器状态也切到各卡。 |
| ZeRO | Zero Redundancy Optimizer | DeepSpeed 的显存优化,按 Stage 1/2/3 依次切分优化器状态/梯度/参数。 |
| TP | Tensor Parallelism | 张量并行:把每层的大矩阵按列/行切到多卡,每层两次 all-reduce。 |
| PP | Pipeline Parallelism | 流水线并行:按层切到多卡,引入微批流水与"气泡"。 |
| EP | Expert Parallelism | 专家并行(MoE):把不同专家放到不同卡,词元按路由结果发过去。 |
| CP / SP | Context / Sequence Parallelism | 上下文/序列并行:把长序列切到多卡(长上下文训练必需)。 |
| 微批 | Micro-batch | 流水线并行里把大批再切小的小批,用于填流水。 |
| 气泡 | Bubble | 流水线里卡在等待的时间空洞,越少越好。 |
| AllReduce | — | 集合通信:各卡数据求和后每卡都拿到总和(梯度同步、TP 拼结果)。 |
| AllGather | — | 每卡拼出全体数据(FSDP 用前收集完整参数)。 |
| ReduceScatter | — | 求和后按卡切开分发(AllReduce 的等价拆分)。 |
| All-to-All | — | 每张卡向其他每张卡各发不同内容(MoE 专家分发/合并用)。 |
| NCCL | NVIDIA Collective Communications Library | NVIDIA 的 GPU 集合通信库,实现上面这些原语。 |
| 通信步 | Communication Step | 一次集合通信的轮次。消息小时,耗时 ≈ 步数 × 固定开销。 |
| Megatron-Core | — | NVIDIA 的大规模训练框架,张量/流水线并行的参考实现。 |
| DeepSpeed | — | 微软的训练加速库,ZeRO 的出处。 |
| TRL | Transformer Reinforcement Learning | Hugging Face 的后训练库(SFT/DPO/PPO)。 |
| PEFT | Parameter-Efficient Fine-Tuning | 参数高效微调的统称(LoRA 等)。 |
| 断点续训 | Resume from Checkpoint | 从检查点恢复训练,需验证恢复前后一致。 |

---

## 10. 对齐与后训练(第 8 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 后训练 | Post-training | 预训练之后的所有训练:让模型听指令、符合人类偏好。 |
| 对齐 | Alignment | 让模型行为符合人类意图与价值观。 |
| SFT | Supervised Fine-Tuning | 监督微调:用"指令 + 高质量示范答案"教模型。后训练第一步。 |
| 指令微调 | Instruction Tuning | SFT 的常见形态:教模型按指令作答。 |
| 监督掩码 | Loss Mask | 只对回答部分算损失(题目部分不算),SFT 的关键细节。 |
| RLHF | Reinforcement Learning from Human Feedback | 人类反馈强化学习:训练奖励模型 → 用 PPO 优化策略。 |
| PPO | Proximal Policy Optimization | 近端策略优化,经典 RLHF 算法,需要 4 个模型(策略/参考/奖励/价值)。 |
| DPO | Direct Preference Optimization | 直接偏好优化:用现成"偏好答案对"直接优化,省掉奖励模型与在线采样。 |
| 偏好对 | Preference Pair | 同一题的两条回答 + 人工标注哪条更好(优选/拒绝)。 |
| 奖励模型 | Reward Model, RM | 学会给回答打分的模型。 |
| Bradley-Terry | BT Model | 把"回答好坏"表示为分数之差的偏好模型,RLHF 打分的基础。 |
| GRPO | Group Relative Policy Optimization | 组相对策略优化:同题生成一组回答互作参照算优势,省掉价值网络(DeepSeek-R1 用)。 |
| RLVR | RL with Verifiable Rewards | 可验证奖励的强化学习:答案对错直接当奖励(数学、代码)。 |
| 优势 | Advantage | "这条回答比同组平均好多少"的归一化分数,策略梯度的权重。 |
| GAE | Generalized Advantage Estimation | 广义优势估计,PPO 里算优势的标准方法。 |
| 裁剪 | Clipping | PPO/DPO 里限制单步更新幅度,防止策略跑太远。 |
| KL 惩罚 | KL Penalty | 约束新模型别离参考模型太远,防止"刷奖励但学傻"。 |
| 参考模型 | Reference Model | 对齐时用来算 KL 的冻结副本。 |
| 奖励过优化 | Reward Overoptimization | 一味提高奖励反而让真实质量下降的现象。 |
| 可验证奖励 | Verifiable Reward | 能程序化判定对错的奖励(答案正确、代码通过测试)。 |
| LoRA | Low-Rank Adaptation | 低秩适配:冻结原权重,只训练低秩增量矩阵。省显存,常接近全参微调效果。 |
| 适配器 | Adapter | 插在原模型上的小可训练模块,LoRA 是主流形态。 |
| 秩 | Rank, r | LoRA 增量矩阵的低秩维度(如 r=16)。越大容量越大、越贵。 |
| 全参数微调 | Full Fine-Tuning | 更新所有参数。比 LoRA 强但费显存。 |
| 灾难性遗忘 | Catastrophic Forgetting | 学新任务时把旧能力忘掉。持续学习的核心障碍。 |
| 回归集 | Regression Set | 微调前后都要考的通用能力题(安全拒答、开放问答),防止能力退化。 |
| 标准误 | Standard Error | 衡量成绩差异是否"统计上可信",比较模型时必须报。 |
| 蒸馏 | Distillation | 让小模型学大模型的输出分布(见第 10 章)。 |

---

## 11. 解码与采样(第 9 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 解码 | Decoding | 从 logits 一步步生成词元序列的过程。 |
| 自回归生成 | Autoregressive Generation | 每次预测一个词元,拼回输入,再预测下一个。 |
| 贪心解码 | Greedy Decoding | 每步取概率最大的词元。快但容易重复、短视。 |
| 束搜索 | Beam Search | 同时保留 W 条最优候选序列。翻译常见,对话少见(不能流式输出)。 |
| 采样 | Sampling | 按概率分布随机抽取词元,输出更多样。 |
| 温度 | Temperature | Softmax 前除以的系数 T。T<1 更确定、T>1 更随机、T=0 即贪心。 |
| Top-k | — | 只在概率最高的 k 个词元里采样,其余置 −∞。 |
| Top-p / 核采核 | Top-p / Nucleus Sampling | 只在累计概率达 p 的最小词元集合里采样(如 p=0.9)。 |
| min_p | — | 概率低于"最高概率 × 系数"的词元剔除,比 top-p 更稳。 |
| 重复惩罚 | Repetition Penalty | 调低已出现词元的 logit,抑制复读。 |
| frequency/presence penalty | — | 按出现次数 / 是否出现过加惩罚,OpenAI 风格 API 参数。 |
| logprobs | Log Probabilities | 词元的对数概率,常用于置信度评估(注意它取自处理链哪一环)。 |
| 流式输出 | Streaming | 边生成边返回词元,用户看到"打字机"效果。 |
| 约束解码 | Constrained Decoding | 用语法掩码把不合法词元置 −∞,保证输出必合 JSON Schema 等语法。 |
| 结构化输出 | Structured Output | 输出固定格式(JSON 等),靠约束解码实现。 |
| 语法掩码 | Grammar Mask | 每步按当前语法状态算出的"哪些词元合法"的位图。 |
| DFA | Deterministic Finite Automaton | 确定有限自动机,正则表达式的执行机器。 |
| CFG | Context-Free Grammar | 上下文无关文法,描述嵌套结构(如任意层 JSON)。 |
| 词表索引 | Vocabulary Index | 预计算"每个语法状态 × 每个词元 → 落点状态"的表,运行时查表(Outlines 提出)。 |
| 跳跃前进 | Jump-forward | 语法已确定输出内容时直接跳过前向(SGLang 的优化)。 |
| max_tokens | — | 最多生成多少词元。 |
| seed | — | 随机种子,固定它可复现采样结果。 |

---

## 12. 推理优化(第 10 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 推理 | Inference | 训练完的模型跑前向、生成输出。 |
| Prefill | — | 把整个 prompt 一次并行算完(算力受限),生成第一个词元。 |
| Decode | — | 之后每步只算一个新词元(带宽受限),逐个往外吐。 |
| KV 缓存 | KV Cache | 把已算过的每个词元的 K、V 存起来,下一步直接复用,避免重复计算。 |
| 每词元 KV | KV per Token | 一个词元占多少缓存字节 = 2 × 层数 × KV 头数 × 头宽 × 字节数。Llama 3 8B 为 128 KiB。 |
| 算术强度 | Arithmetic Intensity | 计算量 ÷ 访存量(FLOPs/Byte)。低 = 带宽受限(decode),高 = 算力受限(prefill)。 |
| Roofline | Roofline Model | 用算力与带宽两条线定位性能瓶颈的图。拐点 = 算力带宽比。 |
| 访存受限 | Memory-Bound | 时间花在搬数据上(decode 单请求)。 |
| 算力受限 | Compute-Bound | 时间花在算术上(prefill、大 batch)。 |
| 带宽 | Bandwidth | 每秒能搬多少字节(如 H100 HBM 3.35 TB/s)。decode 速度的天花板。 |
| FLOPs | Floating Point Operations | 浮点运算次数,衡量计算量。FLOPS = 每秒运算数(算力)。 |
| FlashAttention | — | 不落盘 `[T,T]` 注意力矩阵的分块算法,省显存读写(非省 FLOPs)。 |
| 分块 | Tiling | 把大矩阵切成小块放进 SRAM,减少 HBM 读写。 |
| 在线 Softmax | Online Softmax | 分块时边算边归一化的技巧,让 Softmax 不必等全行算完。 |
| 内核 | Kernel | GPU 上跑的一小段并行程序。decode 一步有数百个内核。 |
| 融合 | Kernel Fusion | 把多个小内核合成一个,省掉中间读写。 |
| CUDA Graph | — | 把一串内核提交录成图一次回放,省 CPU 提交开销。 |
| 量化 | Quantization | 用更少比特表示权重/激活/KV,省显存与带宽。 |
| weight-only | — | 只量化权重,加速 decode 访存;激活仍高精度。 |
| W8A8 / FP8 | Weight-8bit Activation-8bit | 权重与激活都 8 位,算力上限也提高。 |
| 分组量化 | Group Quantization | 每 g 个数共用一个缩放因子(g=128 常见)。 |
| GPTQ / AWQ | — | 两种主流的训练后权重量化方法。 |
| 激活离群值 | Activation Outlier | 少数通道数值特别大,量化误差主要来源。 |
| 剪枝 | Pruning | 删掉一部分权重。非结构化不提速;2:4 有硬件支持但质量损失大;结构化需重训。 |
| 2:4 稀疏 | 2:4 Sparsity | 每 4 个权重留 2 个,靠硬件稀疏 Tensor Core 提速。 |
| 知识蒸馏 | Knowledge Distillation | 小模型(学生)学大模型(教师)的输出分布,含"暗知识"(次优词元的相对关系)。 |
| 教师 / 学生 | Teacher / Student | 蒸馏里提供软标签的大模型 / 学习的小模型。 |
| 温度软化 | Temperature Softening | 蒸馏时用高温度 Softmax 让小概率候选显形。 |
| 投机解码 | Speculative Decoding | 小草稿模型猜多个词元,大模型一次验证。不改变输出分布,纯提速。 |
| 草稿模型 | Draft Model | 投机解码里负责快速猜词的小模型(也可用 n-gram、MTP 头)。 |
| 接受率 | Acceptance Rate | 草稿被大模型接受的比例,决定加速比(比草稿长度更重要)。 |
| MTP | Multi-Token Prediction | 多词元预测:模型自带的"一次预测多个未来词元"模块,可当草稿头(DeepSeek-V3)。 |
| 批摊薄 | Batch Amortization | decode 一步固定读一遍权重,批越大每个请求摊到的读权重成本越低。 |
| 临界批大小 | Critical Batch Size | 约等于 Roofline 拐点,超过它批处理收益递减。 |
| 显存池 | Memory Pool | 引擎启动时把剩余显存一次性划给 KV 缓存的区域。 |
| 抢占 | Preemption | 显存不够时挂起请求(当前引擎多用重算恢复)。 |

---

## 13. 服务系统与指标(第 11 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| 推理引擎 | Inference Engine | 管调度、批处理、KV 缓存的运行时。主流:vLLM、SGLang、TensorRT-LLM。 |
| vLLM | — | UC Berkeley 开源引擎,PagedAttention 与连续批处理的推广者。 |
| SGLang | — | LMSYS 的引擎,RadixAttention(前缀树缓存)的出处。 |
| TensorRT-LLM | — | NVIDIA 的高性能推理库。 |
| PagedAttention | — | 把 KV 缓存按"块/页"分页管理,消除碎片,提升并发。 |
| 连续批处理 | Continuous Batching | 请求随到随进、随完随退,不再等一批全结束。吞吐关键。 |
| 迭代级调度 | Iteration-Level Scheduling | 每一步(而非每一批)重新决定谁进谁出。 |
| 分块 Prefill | Chunked Prefill | 把长 prompt 的 Prefill 切成小块与 Decode 混排,避免长请求卡住整批。 |
| 前缀缓存 | Prefix Caching | 复用相同前缀(如系统提示)的 KV,跳过重复 Prefill。 |
| RadixAttention | — | 用基数树(压缩前缀树)管理可任意处分叉/淘汰的前缀缓存。 |
| 引用计数 | Reference Counting | 标记哪些缓存块正被使用,防止被淘汰。 |
| 块 / 页 | Block / Page | KV 缓存的分配单位(如 16 词元一块)。 |
| 块表 | Block Table | 逻辑序列 → 物理块号的映射表。 |
| 调度器 | Scheduler | 每步决定给每个请求几个词元预算的部件。 |
| 词元预算 | Token Budget | 一步里允许 Prefill 的词元数上限(约 340 以下白付读权重时间)。 |
| 多 LoRA | Multi-LoRA | 一份基座同时挂多个适配器、同批服务不同任务。 |
| PD 分离 | Prefill-Decode Disaggregation | 把 Prefill 与 Decode 放到不同机器池,避免 Prefill 干扰 Decode 的流畅度。 |
| 缓存感知路由 | Cache-Aware Routing | 网关把请求送到已缓存该前缀的实例,提高命中率。 |
| TTFT | Time To First Token | 首词元延迟:发请求到收到第一个词元的时间。负载高时由排队主导。 |
| TPOT | Time Per Output Token | 请求内除首词元外的平均出词间隔。总时长 ≈ TTFT + (N−1)×TPOT。 |
| TBT / ITL | Time Between Tokens / Inter-Token Latency | 相邻两次输出的间隔(逐个样本)。**流畅度要看它的高分位**,TPOT 会抹平卡顿。 |
| 吞吐 | Throughput | 每秒处理的请求数或词元数。衡量"机器忙不忙"。 |
| Goodput | Good Throughput | **满足 SLO 前提下**的最大到达率。比较架构/配置应看它,不是裸吞吐。 |
| SLO | Service Level Objective | 服务目标,如 TTFT ≤ 1 秒、达标率 90%。 |
| 分位数 | Percentile, P95/P99 | 95%/99% 的样本比这个值好。尾延迟看 P99。 |
| 排队 | Queueing | 请求等资源。利用率没到 100% 时延迟目标也可能失守。 |
| Little 定律 | Little's Law | 在途请求数 = 到达率 × 平均驻留时间。容量规划的基本公式。 |
| 到达率 | Arrival Rate, λ | 每秒到达多少个请求。 |
| 并发 | Concurrency | 同时在服务的请求数(= 到达率 × 驻留时间)。 |
| QPS | Queries Per Second | 每秒请求数。 |
| 限流 | Rate Limiting | 超载时入口拒绝/排队,保护系统。 |
| 开环压测 | Open-Loop Load Test | 按固定到达率发压(而非"完成一个再发一个"),测真实排队行为。 |
| 复杂度 | Complexity | 算量随规模增长的阶,如注意力 O(T²)、线性注意力 O(T)。 |

---

## 14. 硬件与通信

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| GPU | Graphics Processing Unit | 大模型训练推理的主力硬件。 |
| CPU | Central Processing Unit | 通用处理器。推理里 CPU 段负责调度/采样,必须藏进 GPU 段。 |
| HBM | High Bandwidth Memory | GPU 上的高带宽显存(如 H100 80GB)。 |
| 显存带宽 | Memory Bandwidth | HBM 每秒读写字节数(H100 约 3.35 TB/s),decode 速度的天花板。 |
| CUDA | Compute Unified Device Architecture | NVIDIA 的 GPU 编程平台/运行时。 |
| Triton | — | OpenAI 的 GPU 内核编写语言,比 CUDA 好上手。 |
| NVLink | — | NVIDIA 的卡间高速互连(节点内),带宽远高于 PCIe。 |
| PCIe | Peripheral Component Interconnect Express | CPU↔GPU、卡间的通用总线,带宽低于 NVLink。 |
| InfiniBand / RDMA | IB / Remote Direct Memory Access | 跨节点高速网络,大模型集群标配。 |
| NCCL | NVIDIA Collective Communications Library | 跨卡通信库(AllReduce 等),见第 9 节。 |
| α (alpha) | Latency Per Step | 每个通信步的固定开销,小消息时是主要成本。 |
| H100 / H200 / A100 | — | NVIDIA 数据中心 GPU 型号,书中算例常用 H100。 |
| 节点 / 集群 | Node / Cluster | 一台多卡服务器 / 一堆节点连成的训练集群。 |
| 400 Gb/s | — | 网卡带宽单位,跨节点通信的常见规格。 |
| 算力 | Compute | 每秒浮点运算数(FLOPS),如 BF16 约 1000 TFLOPS。 |
| KiB / MiB / GiB | — | 1 KiB = 1024 字节。注意:GB(10⁹) 与 GiB(2³⁰) 不同,书里混用时要看清。 |

---

## 15. 模型与架构家族(第 12–14 章)

| 缩写/术语 | 英文全称 | 一句话解释 |
| --- | --- | --- |
| GPT | Generative Pre-trained Transformer | OpenAI 的仅解码器系列,GPT-1/2/3/4。 |
| BERT | Bidirectional Encoder Representations from Transformers | Google 的双向编码器模型,MLM 预训练,擅长理解类任务。 |
| T5 | Text-to-Text Transfer Transformer | 编码器-解码器架构的代表。 |
| Llama | Large Language Model Meta AI | Meta 的开放权重系列,Llama 3 是当前开源事实标准配方(RMSNorm+SwiGLU+RoPE+GQA)。 |
| Qwen | 通义千问 | 阿里的开源模型系列。 |
| DeepSeek | — | 深度求索:V2/V3 用 MLA+MoE,R1 是推理模型。 |
| Mistral / Mixtral | — | Mistral AI:7B 稠密模型 / 8×7B MoE 模型。 |
| ChatGPT / InstructGPT | — | 指令对齐的对话模型,1.3B InstructGPT 胜过 175B GPT-3。 |
| ELECTRA | — | 判别式预训练目标,监督位置铺满全序列,效率更高。 |
| DistilBERT | — | BERT 的蒸馏小模型,参数少 40%、快 60%、保留 97% 性能。 |
| MoE | Mixture of Experts | 混合专家:每层放多份 FFN"专家",每个词元只算选中的几个。 |
| 专家 | Expert | MoE 里的一份 FFN(如 7168×2048 的三个矩阵)。 |
| 路由器 | Router | 给每个词元打分、决定它去哪几个专家的小线性层。 |
| Top-k 路由 | Top-k Routing | 每个词元选 k 个专家(如 Mixtral 选 2、DeepSeek-V3 选 8)。 |
| 共享专家 | Shared Expert | 对所有词元都生效的固定专家,兜底通用能力。 |
| 负载均衡 | Load Balancing | 防止词元全挤到少数专家。手段:辅助损失、偏置调整。 |
| 路由坍塌 | Routing Collapse | 大部分词元只走少数专家,其余专家"饿死"。 |
| 容量因子 | Capacity Factor | 每个专家每批可接收的词元上限系数,超了要丢弃。 |
| 总参数 / 激活参数 | Total / Active Parameters | MoE 的两个数:前者定显存,后者定计算(Mixtral 46.7B / 12.9B)。 |
| SSM | State Space Model | 状态空间模型,用固定大小状态递推处理序列,推理不随长度变慢。 |
| Mamba | — | 主流 SSM 架构,选择性状态空间。 |
| 线性注意力 | Linear Attention | 把注意力复杂度从 O(T²) 降到 O(T) 的一类方法。 |
| 混合架构 | Hybrid Architecture | 线性/SSM 层与全注意力层交替(如 3:1),省 KV 缓存。 |
| 长上下文 | Long Context | 支持更长输入(几万到百万词元),靠 RoPE 缩放 + 长序列续训。 |
| 推理模型 | Reasoning Model | 生成"思考过程"再作答的模型(如 o1、R1),推理时计算更多。 |
| 思维链 | Chain-of-Thought, CoT | 让模型先一步步想再答的提示/训练方式。 |
| 推理时计算扩展 | Inference-Time Scaling | 用更多生成时计算(思考、搜索、投票)换更高准确率。 |
| RAG | Retrieval-Augmented Generation | 检索增强生成:先把外部资料塞进上下文再回答。 |
| Agent | 智能体 | 模型在约束下选择工具、多步执行任务的系统。 |
| 工具调用 | Tool Calling | 模型输出结构化请求,由宿主执行(查库、跑代码)并回传结果。 |
| 多模态 | Multimodal | 同时处理文本、图像、音频等。 |
| 开放权重 | Open Weights | 公开模型参数,可私有部署与复现(如 Llama)。 |

---

## 16. 书中常用数学符号(第 3.8 节符号表)

> 读公式时对照这一节;大写表全部位置,小写表单个位置。

| 符号 | 含义 |
| --- | --- |
| `L` | Transformer 层数(Llama 3 8B 为 32) |
| `d_model` | 每个位置的向量宽度(隐藏维,如 4096) |
| `d_h` / `d_k` | 每个注意力头的宽度(常见 128) |
| `n_h` | 查询头总数(Llama 3 8B 为 32) |
| `n_kv` | K/V 头总数(GQA 下小于 `n_h`,Llama 3 8B 为 8) |
| `d_ff` | 前馈中间宽度(如 14,336) |
| `n_vocab` | 词表大小(Llama 3 为 128,000 / 发布权重 128,256) |
| `T` | 当前序列的词元数 |
| `i, s, t` | 通用位置 / 正在预测的位置 / 第 t 个输出词元 |
| `Q, K, V` | 查询、键、值矩阵;小写 `q, k, v` 是单个位置的行 |
| `A` | Softmax 之后的注意力权重 |
| `W_Q,h, W_K,h, W_V,h` | 第 h 个头的三个投影矩阵,形状 `[d_model, d_h]` |
| `W_O` | 输出投影,把各头拼接结果投回 `d_model` |
| `W_vocab, b_vocab` | LM head 的词表投影 `[d_model, n_vocab]` 与偏置 |
| `W_up, W_down` | FFN 升维 `[d_model, d_ff]` 与降维 `[d_ff, d_model]` |
| `M` | 因果掩码,把未来位置分数置 −∞ |
| `X⁽ˡ⁾, xₛ⁽ˡ⁾` | 第 ℓ 层全部位置的表示 / 其中位置 s 的向量 |
| `E[idᵢ], pᵢ` | 词元 ID 的嵌入 / 位置 i 的位置向量 |
| `zₛ, yₜ` | 位置 s 的 logits / 已选的第 t 个输出词元 |
| `α, β, γ` | 书里常用于:通信固定开销 / 步长系数 / 草稿长度(看上下文) |
| `λ` | 请求到达率(服务章) |
| `ρ` | 利用率 / KV 读取占用带宽的比例 |
| `θ` | RoPE 的底数(默认 10,000) |
| `B` | 同批请求数(服务章) |
| `P` | Prompt 长度(词元数) |

---

## 附:快速索引——读书卡住时按主题查

| 你在哪一章卡住 | 先看本表哪一节 |
| --- | --- |
| 第 1 章 技术全景里全是名词 | §14 硬件、§15 模型家族 |
| 第 2 章 注意力公式看不懂 | §2 数学 → §5 Transformer |
| 第 3 章 组件、词元、嵌入 | §4 分词 → §5 Transformer → §16 符号 |
| 第 4 章 位置编码 | §6 位置编码 |
| 第 5 章 预训练 | §7 预训练 → §2 数学(交叉熵/困惑度) |
| 第 6 章 训练技术 | §8 训练技术 → §3 PyTorch |
| 第 7 章 分布式 | §9 分布式 → §14 硬件 |
| 第 8 章 对齐 | §10 对齐 |
| 第 9 章 解码 | §11 解码 |
| 第 10 章 推理优化 | §12 推理优化 → §2 数学(算术强度) |
| 第 11 章 服务系统 | §13 服务指标 → §12 推理优化 |
| 第 12–14 章 模型与前沿 | §15 模型家族 |

---

> 维护说明:本表按书的四篇结构组织,新增章节术语时按对应小节追加即可。术语解释以书内定义为准;发现对不上的表述,以原文小节为准。
