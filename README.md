# AI Chat Assistant - Chrome 扩展 v3

支持多模型列表管理、API Key 加密存储、对话中切换模型、滚动全页截图的 Chrome 浏览器插件。

## 核心功能

### 1. 多模型列表管理

**添加任意数量的 AI 模型配置**，每个模型独立保存：
- 模型显示名称（如 "GPT-4o"、"Claude Sonnet"）
- API 提供商（OpenAI / OpenRouter / SiliconFlow / DeepSeek / Gemini / Azure / 自定义）
- 模型 ID
- API Key（加密存储）
- 自定义 Base URL（可选）
- 自定义请求头（可选）
- Temperature / Max Tokens 独立配置

**在对话中随时切换模型** — 输入框下方显示模型选择器，一键切换当前使用的模型。

### 2. API Key 加密存储

所有 API Key 使用 **AES-256-GCM** 加密后存储：
- 加密密钥由 Web Crypto API 随机生成，存储在浏览器本地
- API Key 永不以明文形式保存在磁盘上
- 即使浏览器本地存储被读取，也无法直接获取原始 API Key

### 3. 自适应高度输入框

- 输入框根据内容自动扩展高度（最多 200px）
- 超过最大高度后自动出现滚动条
- Shift+Enter 换行，Enter 直接发送

### 4. 滚动截图

- 视口截图：截取当前可见区域
- 滚动截图：自动滚动拼接完整长截图
- 截图可发送到 AI 进行视觉分析

### 5. 文件上传与代码高亮

- 支持拖拽/选择上传代码文件、文本文件
- AI 回复中的代码块自动语法高亮 + 一键复制

## 安装

1. 下载 `chrome-ai-chat-extension.zip` 并解压
2. 打开 Chrome `chrome://extensions/`
3. 开启「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择解压后的文件夹

## 使用指南

### 首次配置

1. 点击扩展图标打开侧边栏
2. 点击右上角齿轮图标打开设置
3. 进入「模型列表」标签
4. 点击「添加模型」，填写：
   - 模型名称（显示用，如 "GPT-4o"）
   - API 提供商
   - 模型 ID（如 `gpt-4o`）
   - API Key
5. 点击「保存」

### 添加更多模型

重复上述步骤添加任意数量的模型。常用组合：
- GPT-4o（通用对话）
- Claude Sonnet（长文本处理）
- GPT-4o Mini（快速响应）
- DeepSeek（代码任务）

### 对话中切换模型

在输入框下方的模型选择器中，直接下拉选择其他模型即可切换。切换后发送的下一条消息会使用新模型。

### 滚动截图

1. 点击截图按钮旁的下拉箭头
2. 选择「滚动截图 (整页)」
3. 等待自动拼接完成
4. 截图会附在消息中发送给 AI

## 技术架构

```
sidepanel/
  crypto.js          # AES-256-GCM 加密模块
  sidepanel.js       # 核心逻辑（模型管理/多厂商API/截图拼接）
  sidepanel.html     # 侧边栏界面
  sidepanel.css      # 样式
background/
  background.js      # Service Worker（滚动截图调度）
content_scripts/
  screenshot.js      # 页面滚动控制
```

### 加密方案

```
+-------------+     AES-256-GCM      +------------------+
|  API Key    |  ----------------->  |  Encrypted Data  |
|  (明文)      |    (随机 IV)        |  (存储)           |
+-------------+                      +------------------+
       ^                                      |
       |         Web Crypto API               |
       +--------------+   +-------------------+
                      |   |
              +-------+---+--------+
              |  Encryption Key    |
              |  (存储在 chrome    |
              |   storage.local)   |
              +--------------------+
```

## 隐私说明

- API Key 经 AES-256-GCM 加密后存储，密钥保存在浏览器本地
- 对话历史保存在本地，不上传任何服务器
- 所有 API 请求直接从浏览器发送到对应的 AI 服务商
- 扩展不收集任何用户数据或使用统计

## 版本历史

### v3.0.0
- 新增多模型列表管理（添加/编辑/删除任意数量模型）
- 新增对话中模型切换下拉框
- 新增 API Key AES-256-GCM 加密存储
- 输入框自适应高度
- 设置面板分「模型列表」和「通用设置」标签

### v2.0.0
- 多厂商模型支持（OpenAI / OpenRouter / SiliconFlow / DeepSeek / Gemini / 自定义）
- 滚动截图功能
- 自定义 API Base URL / 请求头 / 参数

### v1.0.0
- 初始版本：AI 聊天、文件上传、代码高亮、视口截图

## 许可证

MIT License