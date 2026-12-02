# 大模型入门学习路线：从 NumPy 到 nanoGPT

> 书籍 + 免费网课 + 代码资料合集。主线：NumPy 矩阵运算 → 机器学习基础 → 深度学习网络 → NLP / Token / BPE → nanoGPT。
> 选材原则：**优先免费在线资源 + 动手写代码，书籍用来查漏补缺**。

## 学习路线

| 阶段 | 学什么 | 核心资源 | 建议时长 |
| --- | --- | --- | --- |
| 1. NumPy | 数组、矩阵乘法、广播、axis | 北理工 MOOC + 100 numpy exercises | 1~2 周 |
| 2. 机器学习基础 | 梯度下降、损失函数、优化器 | Karpathy micrograd + 李沐 D2L 前几章 | 1~2 周 |
| 3. 深度学习 | 神经网络、激活函数、Dropout、Embedding | 鱼书 + 李沐 D2L + makemore 系列 | 2~3 周 |
| 4. NLP 基础 | token、词向量、BPE、序列建模 | Karpathy Tokenizer 视频 + D2L NLP 章节 | 1 周 |
| 5. 上手实战 | 完整训练一个小型 GPT | nanoGPT | 持续 |

**执行顺序（衔接 nanoGPT 的最短路径）**：

1. 北理工 MOOC numpy，配合 100 numpy 习题（1~2 周）
2. Karpathy micrograd 视频：理解梯度、反向传播（2~3 天）
3. 《鱼书》/ 李沐 D2L：神经网络、激活、Dropout、Embedding
4. Karpathy makemore 系列：序列建模，字符级语言模型
5. Karpathy Tokenizer 视频：吃透 BPE、token
6. 然后直接上手 [nanoGPT](https://github.com/karpathy/nanoGPT)

## 1. Python + NumPy 矩阵运算

### 书籍

1. **《Python数据科学手册》（Python Data Science Handbook）** Jake VanderPlas
    国内经典，NumPy 章节专门讲数组、矩阵乘法、广播机制，jupyter 代码全部可跑；[英文原版在线免费](https://jakevdp.github.io/PythonDataScienceHandbook/)。
2. **《Python数据分析基础》** 适合快速上手 numpy、matplotlib。

### 免费在线资料

- NumPy 官方教程：[Quickstart](https://numpy.org/doc/stable/user/quickstart.html)、[绝对新手指南](https://numpy.org/doc/stable/user/absolute_beginners.html)；另有 NumPy Illustrated（可视化图解，非常友好）
- 中国大学 MOOC：北理工《Python数据分析与展示》，专门讲 numpy 数组、矩阵运算，中文免费
- 练习：[100 numpy exercises](https://github.com/rougier/numpy-100)，github 上的习题集，边写代码练矩阵、广播

> 重点练：矩阵乘法、广播、reshape、axis 维度操作；这是后面 Embedding、Transformer 矩阵计算的基础。

## 2. 机器学习基础：梯度下降、损失函数、优化器

### 书籍

1. **《机器学习实战》**（Peter Harrington）
    代码导向，手动实现梯度下降，数学不会写得特别晦涩，适合工程向。
2. **《机器学习》周志华（西瓜书）**
    理论完备，适合作为参考书，不用从头啃；遇到损失函数、梯度、正则翻对应章节。

### 免费网课

- 李沐[《动手学深度学习》](https://zh-v2.d2l.ai/)前几章：梯度下降、SGD、Adam、MSE/交叉熵损失，**网页免费 + 可运行 notebook**
- Karpathy Zero to Hero 第一课 micrograd：从零手写反向传播，直观理解梯度，**强烈推荐**，完美衔接后面大模型学习（[视频入口](https://karpathy.ai/zero-to-hero.html) · [代码](https://github.com/karpathy/micrograd)）

## 3. 深度学习基础：神经网络、Embedding、激活函数、Dropout

### 书籍

1. **《深度学习入门：基于Python的理论与实现》斋藤康毅（鱼书）⭐首选**
    只用原生 Python，不依赖框架，从零实现神经网络、反向传播、激活函数、Dropout，概念讲得很通俗。适合把底层原理吃透。
2. **《动手学深度学习（PyTorch版）》李沐**
    [在线网页版免费](https://zh-v2.d2l.ai/)，B站配套视频。MLP、激活函数、Dropout、Embedding 层都有可直接运行代码。是学习深度学习工程实践最好的中文资料。

### 免费视频

- Karpathy Zero to Hero 系列 makemore：一步步搭建 MLP，讲解 tanh、relu、batchnorm、dropout，**和语言模型任务绑定，刚好衔接 LLM**（[视频入口](https://karpathy.ai/zero-to-hero.html) · [代码](https://github.com/karpathy/makemore) · [配套 notebook](https://github.com/karpathy/nn-zero-to-hero)）

## 4. NLP 基础：token、词向量、BPE 分词、序列建模

### 书籍

1. **《动手学深度学习》NLP 章节**：词嵌入、RNN、序列预测、BPE 介绍，代码可直接跑。
2. **《从第一个Token开始：从零构建语言模型》（From the First Token）**：开源中文书稿，专门讲 BPE、tokenizer、语言建模，非常贴合 nanoGPT 学习路线
3. **《自然语言处理实战》**：传统 NLP、词向量、分词，适合基础概念。

### 王牌视频（必看）

- Karpathy：**Let's build the GPT Tokenizer**，从零手写 BPE，完整讲清楚 token、subword 合并，是全网讲 BPE 最好的教程，代码开源。看完就懂 GPT 怎么把文本转 token id（[视频入口](https://karpathy.ai/zero-to-hero.html) · [配套 notebook](https://github.com/karpathy/nn-zero-to-hero)）

### 工具 & 代码资料

- HuggingFace [tokenizers](https://huggingface.co/docs/tokenizers) 库文档
- [tiktoken](https://github.com/openai/tiktoken) 源码（OpenAI 的 BPE 分词器）
- [SentencePiece](https://github.com/google/sentencepiece)：BPE / Unigram 分词实战

## 资源优先级推荐（工程向，目标大模型）

1. **首选免费**：李沐《动手学深度学习》网页 + B站视频，Karpathy Zero to Hero 全套视频 + notebook 代码
2. **纸质书**：鱼书《深度学习入门》（打底），《动手学深度学习》（工程实践），西瓜书当工具书备查
3. **代码仓库**：[karpathy/nn-zero-to-hero](https://github.com/karpathy/nn-zero-to-hero)，里面所有 jupyter notebook 可以直接跑，和课程一一对应

## 附录：全部链接汇总

| 资源 | 链接 |
| --- | --- |
| 《动手学深度学习》中文官网 | <https://zh-v2.d2l.ai/> |
| Karpathy Zero to Hero 主页（全部视频入口） | <https://karpathy.ai/zero-to-hero.html> |
| nn-zero-to-hero（课程配套 notebook） | <https://github.com/karpathy/nn-zero-to-hero> |
| micrograd（从零手写反向传播） | <https://github.com/karpathy/micrograd> |
| makemore（字符级语言模型系列） | <https://github.com/karpathy/makemore> |
| nanoGPT | <https://github.com/karpathy/nanoGPT> |
| NumPy 官方 Quickstart | <https://numpy.org/doc/stable/user/quickstart.html> |
| NumPy 绝对新手指南 | <https://numpy.org/doc/stable/user/absolute_beginners.html> |
| 100 numpy exercises | <https://github.com/rougier/numpy-100> |
| 《Python数据科学手册》英文原版在线 | <https://jakevdp.github.io/PythonDataScienceHandbook/> |
| HuggingFace tokenizers 文档 | <https://huggingface.co/docs/tokenizers> |
| tiktoken（OpenAI 的 BPE 分词器） | <https://github.com/openai/tiktoken> |
| SentencePiece（BPE / Unigram 分词） | <https://github.com/google/sentencepiece> |
