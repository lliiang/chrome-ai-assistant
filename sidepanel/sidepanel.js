// AI Chat Assistant - Side Panel Logic v3
// Features: Multi-model list, encrypted API keys, adaptive textarea, model switcher

// ====== Provider Presets ======
const PROVIDER_PRESETS = {
  openai:    { baseUrl: 'https://api.openai.com/v1', name: 'OpenAI' },
  openrouter:{ baseUrl: 'https://openrouter.ai/api/v1', name: 'OpenRouter' },
  siliconflow:{ baseUrl: 'https://api.siliconflow.cn/v1', name: 'SiliconFlow' },
  deepseek:  { baseUrl: 'https://api.deepseek.com/v1', name: 'DeepSeek' },
  gemini:    { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', name: 'Google Gemini' },
  azure:     { baseUrl: 'https://{resource}.openai.azure.com/openai/deployments/{deployment}', name: 'Azure OpenAI' },
  custom:    { baseUrl: '', name: 'Custom' }
};

// Built-in model suggestions per provider
const BUILTIN_MODELS = {
  openai: ['gpt-4.1','gpt-4.1-mini','gpt-4.1-nano','gpt-4o','gpt-4o-mini','o1','o3-mini'],
  openrouter: [
    'anthropic/claude-sonnet-4-20250514','anthropic/claude-3.7-sonnet',
    'openai/gpt-4o','openai/gpt-4.1',
    'deepseek/deepseek-chat-v3-0324','deepseek/deepseek-r1',
    'google/gemini-2.5-pro-preview-03-25',
    'meta-llama/llama-4-scout',
    'qwen/qwq-32b'
  ],
  siliconflow: [
    'Qwen/QwQ-32B','Qwen/Qwen2.5-72B-Instruct',
    'deepseek-ai/DeepSeek-V3','deepseek-ai/DeepSeek-R1',
    'internlm/internlm2_5-20b-chat'
  ],
  deepseek: ['deepseek-chat','deepseek-reasoner'],
  gemini: ['gemini-2.5-pro-exp-03-25','gemini-2.0-flash','gemini-1.5-pro'],
  azure: ['gpt-4o','gpt-4o-mini'],
  custom: []
};

// ====== State ======
const state = {
  messages: [],
  files: [],
  images: [],
  isTyping: false,
  models: [],
  activeModelIndex: 0,
  settingsOpen: false,
  editingModelId: null,
  theme: 'obsidian'
};

// ====== DOM Refs ======
let $ = {};

// ====== Init ======
document.addEventListener('DOMContentLoaded', async () => {
  cacheDOM();
  await loadTheme();
  await loadModels();
  await loadChatHistory();
  renderModelSwitcher();
  setupEventListeners();
  setupAdaptiveTextarea();
  setupCodeHighlighting();
  setupThemeSelector();
  renderMessages();
});

function cacheDOM() {
  const ids = [
    'chat-messages','message-input','send-btn','upload-btn','file-input',
    'file-preview-area','file-previews','screenshot-btn','screenshot-menu',
    'screenshot-viewport','screenshot-fullpage',
    'images-preview','images-list',
    'typing-indicator','settings-btn','settings-panel',
    'clear-chat-btn','stitch-canvas','model-switcher','model-bar',
    // Settings - model list
    'model-list-container','add-model-btn','model-edit-form',
    'edit-model-name','edit-model-provider','edit-model-model',
    'edit-model-apikey','edit-model-baseurl','edit-model-headers',
    'edit-model-temperature','edit-model-maxtokens','save-model-btn',
    'cancel-model-btn','model-form-title','temperature-edit-value',
    // Settings - tabs
    'models-tab','appearance-tab','models-panel','appearance-panel',
    // Settings - appearance
    'theme-selector','default-temp','default-max-tokens','default-temp-value'
  ];
  ids.forEach(id => { $[id.replace(/-/g,'_')] = document.getElementById(id); });
}

// ====== Model Management ======

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

async function loadModels() {
  try {
    const result = await chrome.storage.local.get(['model_list_v3', 'active_model_index', 'general_settings']);

    if (result.model_list_v3 && result.model_list_v3.length > 0) {
      // Decrypt all model API keys
      const decrypted = [];
      for (const m of result.model_list_v3) {
        decrypted.push(await CRYPTO.decryptModel(m));
      }
      state.models = decrypted;
    } else {
      // Migration: check for old v2 config
      const old = await chrome.storage.local.get([
        'openai_api_key','provider','model_name','api_base_url',
        'custom_headers','temperature','max_tokens'
      ]);
      if (old.openai_api_key) {
        state.models = [{
          id: generateId(),
          name: old.provider || 'Default',
          provider: old.provider || 'openai',
          model: old.model_name || 'gpt-4o-mini',
          apiKey: old.openai_api_key,
          baseUrl: old.api_base_url || '',
          customHeaders: old.custom_headers || '',
          temperature: old.temperature ?? 0.7,
          maxTokens: old.max_tokens ?? 4096
        }];
        await saveModels();
      } else {
        // Default model
        state.models = [{
          id: generateId(),
          name: 'GPT-4o Mini',
          provider: 'openai',
          model: 'gpt-4o-mini',
          apiKey: '',
          baseUrl: '',
          customHeaders: '',
          temperature: 0.7,
          maxTokens: 4096
        }];
      }
    }

    state.activeModelIndex = result.active_model_index || 0;
    if (state.activeModelIndex >= state.models.length) {
      state.activeModelIndex = 0;
    }

    // General settings
    if (result.general_settings) {
      const gs = result.general_settings;
      if ($.default_temp) $.default_temp.value = gs.defaultTemp ?? 0.7;
      if ($.default_max_tokens) $.default_max_tokens.value = gs.defaultMaxTokens ?? 4096;
      if ($.default_temp_value) $.default_temp_value.textContent = gs.defaultTemp ?? 0.7;
    }
  } catch (e) {
    console.error('Load models error:', e);
  }
}

async function saveModels() {
  try {
    const encrypted = [];
    for (const m of state.models) {
      encrypted.push(await CRYPTO.encryptModel(m));
    }
    await chrome.storage.local.set({
      model_list_v3: encrypted,
      active_model_index: state.activeModelIndex
    });
  } catch (e) {
    console.error('Save models error:', e);
  }
}

async function saveGeneralSettings() {
  try {
    await chrome.storage.local.set({
      general_settings: {
        defaultTemp: parseFloat($.default_temp?.value ?? 0.7),
        defaultMaxTokens: parseInt($.default_max_tokens?.value ?? 4096)
      }
    });
  } catch (e) {
    console.error('Save general settings error:', e);
  }
}

function getActiveModel() {
  return state.models[state.activeModelIndex] || state.models[0];
}

// ====== Model List UI in Settings ======

function renderModelList() {
  const container = $.model_list_container;
  if (!container) return;

  if (state.models.length === 0) {
    container.innerHTML = '<div class="empty-list">暂无模型，点击添加</div>';
    return;
  }

  container.innerHTML = state.models.map((m, i) => `
    <div class="model-list-item ${i === state.activeModelIndex ? 'active' : ''}" data-index="${i}">
      <div class="model-list-info">
        <div class="model-list-name">${escapeHtml(m.name)}</div>
        <div class="model-list-meta">${PROVIDER_PRESETS[m.provider]?.name || m.provider} / ${escapeHtml(m.model)}</div>
      </div>
      <div class="model-list-actions">
        <button class="model-action-btn edit" data-index="${i}" title="编辑">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
        </button>
        <button class="model-action-btn delete" data-index="${i}" title="删除">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
          </svg>
        </button>
      </div>
    </div>
  `).join('');

  // Click to select as active
  container.querySelectorAll('.model-list-item').forEach(el => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('.model-action-btn')) return;
      const idx = parseInt(el.dataset.index);
      state.activeModelIndex = idx;
      saveModels();
      renderModelList();
      renderModelSwitcher();
      showToast(`已切换到: ${state.models[idx].name}`);
    });
  });

  // Edit button
  container.querySelectorAll('.model-action-btn.edit').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.index);
      showModelEditForm(idx);
    });
  });

  // Delete button
  container.querySelectorAll('.model-action-btn.delete').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.index);
      if (state.models.length <= 1) {
        showToast('至少保留一个模型', 'error');
        return;
      }
      if (confirm(`确定删除模型 "${state.models[idx].name}" 吗？`)) {
        state.models.splice(idx, 1);
        if (state.activeModelIndex >= idx && state.activeModelIndex > 0) {
          state.activeModelIndex--;
        }
        saveModels();
        renderModelList();
        renderModelSwitcher();
      }
    });
  });
}

function showModelEditForm(index) {
  const form = $.model_edit_form;
  const isEdit = typeof index === 'number';
  const model = isEdit ? state.models[index] : null;

  state.editingModelId = isEdit ? model.id : null;

  $.model_form_title.textContent = isEdit ? '编辑模型' : '添加模型';
  $.edit_model_name.value = model?.name || '';
  $.edit_model_provider.value = model?.provider || 'openai';
  $.edit_model_model.value = model?.model || '';
  $.edit_model_apikey.value = model?.apiKey || '';
  $.edit_model_baseurl.value = model?.baseUrl || '';
  $.edit_model_headers.value = model?.customHeaders || '';
  $.edit_model_temperature.value = model?.temperature ?? 0.7;
  $.temperature_edit_value.textContent = model?.temperature ?? 0.7;
  $.edit_model_maxtokens.value = model?.maxTokens || 4096;

  // Show/hide base URL for custom provider
  updateEditFormVisibility();

  // Populate model suggestions
  populateModelSuggestions(model?.provider || 'openai');

  form.classList.remove('hidden');
  if (!isEdit) $.add_model_btn.classList.add('hidden');
}

function hideModelEditForm() {
  $.model_edit_form.classList.add('hidden');
  $.add_model_btn.classList.remove('hidden');
  state.editingModelId = null;
}

function updateEditFormVisibility() {
  const provider = $.edit_model_provider.value;
  const baseUrlGroup = document.getElementById('edit-baseurl-group');
  if (baseUrlGroup) {
    baseUrlGroup.classList.toggle('hidden', provider !== 'custom' && provider !== 'azure');
  }
}

function populateModelSuggestions(provider) {
  const datalist = document.getElementById('model-suggestions');
  if (!datalist) return;
  const models = BUILTIN_MODELS[provider] || [];
  datalist.innerHTML = models.map(m => `<option value="${m}">`).join('');
}

async function saveModelFromForm() {
  const name = $.edit_model_name.value.trim();
  const provider = $.edit_model_provider.value;
  const modelName = $.edit_model_model.value.trim();
  const apiKey = $.edit_model_apikey.value.trim();

  if (!name) { showToast('请输入模型名称', 'error'); return; }
  if (!modelName) { showToast('请输入模型 ID', 'error'); return; }
  if (!apiKey) { showToast('请输入 API Key', 'error'); return; }

  const modelData = {
    id: state.editingModelId || generateId(),
    name,
    provider,
    model: modelName,
    apiKey,
    baseUrl: $.edit_model_baseurl.value.trim(),
    customHeaders: $.edit_model_headers.value.trim(),
    temperature: parseFloat($.edit_model_temperature.value) || 0.7,
    maxTokens: parseInt($.edit_model_maxtokens.value) || 4096
  };

  if (state.editingModelId) {
    const idx = state.models.findIndex(m => m.id === state.editingModelId);
    if (idx >= 0) state.models[idx] = modelData;
  } else {
    state.models.push(modelData);
    state.activeModelIndex = state.models.length - 1;
  }

  await saveModels();
  hideModelEditForm();
  renderModelList();
  renderModelSwitcher();
  showToast(state.editingModelId ? '模型已更新' : '模型已添加');
}

// ====== Model Switcher Bar (below input) ======

function renderModelSwitcher() {
  const bar = $.model_bar;
  const select = $.model_switcher;
  if (!bar || !select) return;

  if (state.models.length === 0) {
    bar.classList.add('hidden');
    return;
  }

  bar.classList.remove('hidden');

  // Rebuild options
  select.innerHTML = state.models.map((m, i) => {
    const preset = PROVIDER_PRESETS[m.provider];
    return `<option value="${i}" ${i === state.activeModelIndex ? 'selected' : ''}>
      ${escapeHtml(m.name)} (${preset?.name || m.provider})
    </option>`;
  }).join('');

  select.value = state.activeModelIndex;

  // Update model indicator text
  const active = getActiveModel();
  const indicator = document.getElementById('current-model-indicator');
  if (indicator && active) {
    indicator.textContent = active.name;
  }
}

// ====== Chat History ======

async function loadChatHistory() {
  try {
    const result = await chrome.storage.local.get(['chat_history_v3']);
    if (result.chat_history_v3?.length) {
      state.messages = result.chat_history_v3;
    }
  } catch (e) {
    console.error(e);
  }
}

async function saveChatHistory() {
  try {
    await chrome.storage.local.set({
      chat_history_v3: state.messages.slice(-100)
    });
  } catch (e) {
    console.error(e);
  }
}

function clearChat() {
  if (!confirm('确定清空所有对话？')) return;
  state.messages = []; state.files = []; state.images = [];
  saveChatHistory();
  renderMessages();
  clearFilePreview();
  clearImages();
}

// ====== Message Rendering ======

function renderMessages() {
  if (!state.messages.length) {
    $.chat_messages.innerHTML = renderWelcome();
    setupQuickButtons();
    return;
  }
  $.chat_messages.innerHTML = '';
  state.messages.forEach(msg => {
    $.chat_messages.appendChild(createMessageEl(msg));
  });
  scrollToBottom();
}

// Role definitions for each skill category
const ROLE_DEFINITIONS = {
  code: '你是一位拥有 15 年经验的资深软件工程师，曾就职于顶级科技公司，精通多种编程语言、设计模式和工程实践。你以代码质量、可维护性和性能优化为核心追求。请用专业、严谨的态度帮助用户完成以下任务：\n\n',
  architect: '你是一位资深系统架构师，主导过多个千万级用户量的大型分布式系统设计。你擅长技术选型、性能调优和可扩展架构设计，能够从全局视角给出最优方案。请基于你的专业经验帮助用户：\n\n',
  write: '你是一位技术写作专家，曾在多家知名科技企业担任技术文档负责人。你擅长将复杂技术概念用清晰、准确的语言表达，注重文档的完整性和可读性。请帮助用户：\n\n',
  data: '你是一位数据工程专家，精通 SQL 优化、数据建模和正则表达式。你擅长处理复杂的数据转换需求，能够编写高效、可维护的数据处理脚本。请帮助用户：\n\n',
  vision: '你是一位资深前端工程师兼 UI/UX 设计师，对网页设计规范、用户体验和前端工程化有深入研究。你能够从截图中精准识别设计问题和改进空间。请基于你的专业视角分析：\n\n',
  learn: '你是一位技术布道师和资深导师，擅长将复杂知识系统化拆解，帮助学习者建立完整的知识体系。你的讲解深入浅出，善于用类比和实例让抽象概念变得易懂。请帮助用户：\n\n'
};

// Professional Skill Cards - each is a crafted system-level prompt
const SKILL_CARDS = [
  {
    id: 'code',
    title: '编程开发',
    desc: '代码生成、重构、Review、Debug',
    icon: '<path d="M18 16l4-4-4-4"/><path d="M6 8l-4 4 4 4"/><path d="M14.5 4l-5 16"/>',
    skills: [
      { name: '生成代码', prompt: '请根据以下需求，生成高质量的代码实现，包含必要的注释和错误处理：\n\n需求：\n' },
      { name: '重构优化', prompt: '请对以下代码进行重构，要求：\n1. 提升性能和可读性\n2. 遵循最佳实践和设计模式\n3. 添加类型注解（如适用）\n4. 保持原有功能不变\n\n代码：\n```\n\n```' },
      { name: 'Code Review', prompt: '请对以下代码进行专业级 Code Review，从以下维度分析：\n- 代码质量和可维护性\n- 潜在 bug 和安全风险\n- 性能优化建议\n- 设计模式运用\n- 命名和注释规范\n\n代码：\n```\n\n```' },
      { name: '调试修复', prompt: '请帮我分析并修复以下代码的问题。如果有报错信息请一并提供：\n\n代码：\n```\n\n```' },
      { name: '编写测试', prompt: '请为以下代码编写完整的单元测试，覆盖正常路径和边界情况：\n\n代码：\n```\n\n```' },
      { name: '解释代码', prompt: '请逐行详细解释以下代码的执行逻辑和设计意图：\n\n```\n\n```' }
    ]
  },
  {
    id: 'architect',
    title: '架构设计',
    desc: '系统设计、技术选型、方案评估',
    icon: '<path d="M2 20h20"/><path d="M5 20v-8l7-4 7 4v8"/><path d="M12 4L5 8l7 4 7-4-7-4z"/>',
    skills: [
      { name: '架构设计', prompt: '请帮我设计以下系统的技术架构，包含：\n1. 整体架构图（用文字描述）\n2. 核心模块划分\n3. 数据流转设计\n4. 技术选型及理由\n5. 扩展性考虑\n\n系统描述：\n' },
      { name: '技术选型', prompt: '请对比以下技术方案，从性能、生态、维护成本、团队学习曲线等维度给出选型建议：\n\n场景：\n方案A：\n方案B：\n' },
      { name: '数据库设计', prompt: '请为以下业务场景设计数据库表结构，包含：\n1. ER 关系描述\n2. 各表字段及类型\n3. 索引设计\n4. 关键约束\n\n业务场景：\n' },
      { name: 'API 设计', prompt: '请为以下资源设计 RESTful API 接口，包含：\n1. 接口路径及方法\n2. 请求/响应格式\n3. 状态码设计\n4. 认证方式\n\n资源描述：\n' }
    ]
  },
  {
    id: 'write',
    title: '写作创作',
    desc: '技术文档、翻译润色、邮件写作',
    icon: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    skills: [
      { name: '技术文档', prompt: '请帮我编写一份专业的技术文档，要求结构清晰、术语准确、示例充分：\n\n主题：\n' },
      { name: '翻译润色', prompt: '请将以下内容翻译成目标语言，要求：\n1. 保持专业术语准确\n2. 符合目标语言表达习惯\n3. 保留原文的语气和风格\n\n原文：\n' },
      { name: '工作邮件', prompt: '请帮我写一封专业的工作邮件，要求：\n- 语气：专业得体\n- 结构：主题-背景-诉求-结尾\n- 收件人：\n\n内容要点：\n' },
      { name: '总结汇报', prompt: '请帮我将以下内容整理为结构化的工作汇报/周报：\n\n原始内容：\n' },
      { name: 'Markdown排版', prompt: '请将以下内容整理为规范的 Markdown 格式，包含适当的标题层级、列表、代码块等：\n\n' }
    ]
  },
  {
    id: 'data',
    title: '数据分析',
    desc: 'SQL、正则、数据转换、可视化',
    icon: '<path d="M3 3v18h18"/><path d="M7 16l4-8 4 4 4-6"/><circle cx="19" cy="5" r="2"/>',
    skills: [
      { name: 'SQL查询', prompt: '请帮我编写 SQL 查询语句，要求：\n1. 考虑性能优化\n2. 处理边界情况\n3. 必要时使用索引提示\n\n需求：\n表结构：\n' },
      { name: '正则表达式', prompt: '请帮我编写正则表达式，要求：\n1. 说明每部分的含义\n2. 提供测试用例\n3. 考虑性能影响\n\n匹配规则：\n' },
      { name: '数据转换', prompt: '请将以下数据转换为指定格式，保持数据完整性：\n\n目标格式：[JSON / YAML / CSV / XML]\n原始数据：\n' },
      { name: 'Shell脚本', prompt: '请编写 Shell 脚本实现以下功能，包含错误处理和日志输出：\n\n需求：\n' },
      { name: '配置文件', prompt: '请生成 [Nginx / Docker / Kubernetes / Nginx] 配置文件，说明每个配置项的作用：\n\n需求：\n' }
    ]
  },
  {
    id: 'vision',
    title: '视觉分析',
    desc: '截图分析、UI评审、信息提取',
    icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
    skills: [
      { name: '页面分析', prompt: '请分析这张网页截图，从以下维度给出专业评估：\n1. 整体布局和视觉层次\n2. 信息架构和导航设计\n3. 色彩和排版运用\n4. 可用性和交互设计\n5. 改进建议\n\n（请先发送截图）' },
      { name: 'UI评审', prompt: '请对这张 UI 设计稿进行专业评审，包含：\n1. 设计规范符合度\n2. 视觉一致性问题\n3. 响应式适配考量\n4. 可访问性评估\n5. 优化建议\n\n（请先发送截图）' },
      { name: 'Bug定位', prompt: '请检查这张截图中的网页，找出可能存在的问题：\n1. UI 显示异常\n2. 布局错位\n3. 功能可见性问题\n4. 文字/数据错误\n\n（请先发送截图）' },
      { name: '竞品分析', prompt: '请对比分析这两张截图的产品设计差异，从用户体验角度给出评估：\n\n（请先发送截图）' }
    ]
  },
  {
    id: 'learn',
    title: '学习研究',
    desc: '知识梳理、概念解析、面试准备',
    icon: '<path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/>',
    skills: [
      { name: '知识体系', prompt: '请帮我系统梳理 [主题] 的完整知识体系，包含：\n1. 核心概念和定义\n2. 关键原理和机制\n3. 常见应用场景\n4. 最佳实践\n5. 学习路径推荐\n\n主题：' },
      { name: '原理解析', prompt: '请深入解析 [概念/技术] 的底层原理，要求：\n1. 由浅入深的讲解\n2. 配合类比和示例\n3. 关键源码/流程分析\n\n概念：' },
      { name: '对比分析', prompt: '请从多维度对比 [A] 和 [B]，给出选型建议：\n\n对比维度：\n- 架构设计\n- 性能表现\n- 生态成熟度\n- 适用场景\n- 维护成本\n' },
      { name: '面试辅导', prompt: '请帮我准备 [岗位] 的技术面试，生成高质量的面试题：\n1. 基础概念题\n2. 场景设计题\n3. 开放思考题\n4. 附参考答案和评分要点\n\n岗位：' }
    ]
  }
];

function renderWelcome() {
  let cardsHtml = '';
  for (const card of SKILL_CARDS) {
    const skillsHtml = card.skills.map((s, idx) =>
      `<button class="skill-tag" data-card="${card.id}" data-skill="${idx}">${escapeHtml(s.name)}</button>`
    ).join('');
    cardsHtml += `
      <div class="skill-card" data-card="${card.id}">
        <div class="skill-card-header">
          <div class="skill-card-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">${card.icon}</svg>
          </div>
          <div class="skill-card-meta">
            <div class="skill-card-title">${card.title}</div>
            <div class="skill-card-desc">${card.desc}</div>
          </div>
        </div>
        <div class="skill-card-body">${skillsHtml}</div>
      </div>`;
  }

  const html = `
    <div class="welcome-message">
      <div class="welcome-hero">
        <div class="welcome-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
          </svg>
        </div>
        <h3>AI 聊天助手</h3>
        <p class="welcome-subtitle">选择专业工具，让 AI 成为你的高效协作伙伴</p>
      </div>
      <div class="skill-cards-grid">
        ${cardsHtml}
      </div>
    </div>`;

  // Defer event binding until DOM insertion
  requestAnimationFrame(() => {
    $.chat_messages.querySelectorAll('.skill-tag').forEach(btn => {
      btn.addEventListener('click', () => {
        const cardId = btn.dataset.card;
        const skillIdx = parseInt(btn.dataset.skill);
        const card = SKILL_CARDS.find(c => c.id === cardId);
        if (card && card.skills[skillIdx]) {
          const rolePrefix = ROLE_DEFINITIONS[cardId] || '';
          $.message_input.value = rolePrefix + card.skills[skillIdx].prompt;
          $.message_input.focus();
          $.message_input.dispatchEvent(new Event('input'));
        }
      });
    });
  });

  return html;
}

function createMessageEl(msg) {
  const div = document.createElement('div');
  div.className = `message ${msg.role}`;
  const avatar = msg.role === 'user' ? 'U' : 'AI';
  const sender = msg.role === 'user' ? '你' : 'AI 助手';
  const content = formatMarkdown(msg.content);

  let filesHtml = '';
  if (msg.files?.length) {
    filesHtml = '<div class="message-files">' + msg.files.map(f => fileAttachmentHtml(f)).join('') + '</div>';
  }

  let imgHtml = '';
  if (msg.images && msg.images.length > 0) {
    imgHtml = '<div class="message-images" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">' +
      msg.images.map((img, i) => `<img src="${img.url}" class="message-image" title="${img.type === 'fullpage' ? '滚动截图' : '截图'}" alt="img-${i}"/>`).join('') +
      '</div>';
  }

  let modelBadge = '';
  if (msg.role === 'ai' && msg.modelName) {
    modelBadge = `<span class="model-badge">${escapeHtml(msg.modelName)}</span>`;
  }

  div.innerHTML = `
    <div class="message-avatar">${avatar}</div>
    <div class="message-content-wrapper">
      <div class="message-sender">${sender}${modelBadge}</div>
      <div class="message-content">${content}</div>
      ${filesHtml}${imgHtml}
    </div>`;

  div.querySelector('.message-image')?.addEventListener('click', (e) => enlargeImage(e.target.src));
  div.querySelectorAll('.copy-code-btn').forEach(b => b.addEventListener('click', handleCopyCode));

  return div;
}

function formatMarkdown(content) {
  if (!content) return '';
  if (typeof marked !== 'undefined') {
    try {
      const html = marked.parse(content);
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      tmp.querySelectorAll('pre').forEach(pre => {
        const code = pre.querySelector('code');
        if (!code) return;
        const wrap = document.createElement('div');
        wrap.className = 'code-block-wrapper';
        const hdr = document.createElement('div');
        hdr.className = 'code-header';
        let lang = '';
        const m = (code.className || '').match(/language-(\w+)/);
        if (m) lang = m[1];
        else {
          const m2 = (code.className || '').match(/\blang-(\w+)/);
          if (m2) lang = m2[1];
        }
        hdr.innerHTML = `<span class="code-lang">${lang || 'code'}</span><button class="copy-code-btn">复制</button>`;
        wrap.appendChild(hdr);
        pre.parentNode.insertBefore(wrap, pre);
        wrap.appendChild(pre);
      });
      return tmp.innerHTML;
    } catch (e) { console.error(e); }
  }
  return escapeHtml(content).replace(/\n/g, '<br>');
}

function fileAttachmentHtml(file) {
  return `<div class="file-attachment">
    <div class="file-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M13 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V9z"/><polyline points="13 2 13 9 20 9"/>
    </svg></div>
    <div class="file-info"><span class="file-name">${escapeHtml(file.name)}</span>
    <span class="file-size">${formatFileSize(file.size)}</span></div>
  </div>`;
}

function appendMessage(msg) {
  state.messages.push(msg);
  saveChatHistory();
  if (state.messages.length === 1) {
    renderMessages();
  } else {
    const empty = $.chat_messages.querySelector('.welcome-message');
    if (empty) empty.remove();
    $.chat_messages.appendChild(createMessageEl(msg));
    scrollToBottom();
  }
}

// ====== Send Message ======

async function sendMessage() {
  const text = $.message_input.value.trim();
  const hasFiles = state.files.length > 0;
  const hasImages = state.images.length > 0;

  if (!text && !hasFiles && !hasImages) return;
  if (state.isTyping) return;

  const model = getActiveModel();
  if (!model || !model.apiKey) {
    showToast('请先配置模型和 API Key', 'error');
    toggleSettings();
    return;
  }

  const userMsg = {
    role: 'user',
    content: text || (hasImages ? '[Images]' : '[File]'),
    files: state.files.map(f => ({ name: f.name, size: f.size, type: f.type })),
    images: state.images.map(img => ({ url: img.url, type: img.type }))
  };
  appendMessage(userMsg);

  $.message_input.value = '';
  $.message_input.style.height = 'auto';
  clearFilePreview();
  clearImages();

  setTyping(true);

  try {
    const response = await callAIAPI(text, model);
    appendMessage({
      role: 'ai',
      content: response,
      modelName: model.name
    });
  } catch (error) {
    console.error(error);
    appendMessage({
      role: 'ai',
      content: `抱歉，请求出错了：**${escapeHtml(error.message)}**\n\n请检查 API Key 和网络连接`,
      modelName: model.name
    });
  } finally {
    setTyping(false);
  }
}

// ====== AI API Calls ======

function getApiBaseUrl(model) {
  if (model.baseUrl) return model.baseUrl;
  return PROVIDER_PRESETS[model.provider]?.baseUrl || '';
}

async function callAIAPI(textContent, model) {
  if (model.provider === 'gemini') {
    return callGeminiAPI(textContent, model);
  }
  return callOpenAICompatibleAPI(textContent, model);
}

async function callOpenAICompatibleAPI(textContent, model) {
  const base = getApiBaseUrl(model);
  const endpoint = `${base}/chat/completions`;

  const apiMessages = [{
    role: 'system',
    content: 'You are a helpful AI assistant. Use markdown code blocks with language tags. Respond in the user\'s language.'
  }];

  for (const msg of state.messages.slice(-20, -1)) {
    apiMessages.push({ role: msg.role === 'ai' ? 'assistant' : 'user', content: msg.content });
  }

  const userContent = [];
  if (textContent) userContent.push({ type: 'text', text: textContent });

  for (const img of state.images) {
    const b64 = img.url.split(',')[1];
    userContent.push({ type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } });
  }

  if (state.files.length) {
    for (const f of state.files) {
      const fc = await readFileAsText(f);
      userContent.push({ type: 'text', text: `\n\n--- File: ${f.name} ---\n\`\`\`\n${fc}\n\`\`\`` });
    }
  }

  if (userContent.length === 1 && userContent[0].type === 'text') {
    apiMessages.push({ role: 'user', content: userContent[0].text });
  } else {
    apiMessages.push({ role: 'user', content: userContent });
  }

  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${model.apiKey}`
  };

  if (model.customHeaders) {
    try { Object.assign(headers, JSON.parse(model.customHeaders)); }
    catch (e) { console.warn('Invalid headers'); }
  }

  if (model.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://chrome-extension-ai-chat';
    headers['X-Title'] = 'AI Chat Assistant';
  }

  const body = {
    model: model.model,
    messages: apiMessages,
    temperature: model.temperature,
    max_tokens: model.maxTokens
  };

  const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const d = await res.json(); msg = d.error?.message || JSON.stringify(d); } catch(e){}
    throw new Error(msg);
  }
  const data = await res.json();
  return data.choices[0].message.content;
}

async function callGeminiAPI(textContent, model) {
  const base = getApiBaseUrl(model);
  const endpoint = `${base}/models/${model.model}:generateContent?key=${model.apiKey}`;

  const contents = [];
  for (const msg of state.messages.slice(-10, -1)) {
    contents.push({ role: msg.role === 'ai' ? 'model' : 'user', parts: [{ text: msg.content }] });
  }

  const parts = [];
  if (textContent) parts.push({ text: textContent });
  for (const img of state.images) {
    parts.push({ inlineData: { mimeType: 'image/png', data: img.url.split(',')[1] } });
  }
  if (state.files.length) {
    for (const f of state.files) {
      const fc = await readFileAsText(f);
      parts.push({ text: `\n\n--- File: ${f.name} ---\n\`\`\`\n${fc}\n\`\`\`` });
    }
  }
  contents.push({ role: 'user', parts });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents,
      generationConfig: { temperature: model.temperature, maxOutputTokens: model.maxTokens }
    })
  });

  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const d = await res.json(); msg = d.error?.message || JSON.stringify(d); } catch(e){}
    throw new Error(msg);
  }
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '无响应';
}

// ====== Screenshot ======

async function captureScreenshot(mode = 'viewport') {
  try {
    setScreenshotLoading(true);
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('无法获取当前标签页');

    if (mode === 'fullpage') {
      await doScrollingScreenshot();
    } else {
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png', quality: 100 });
      state.images.push({ url: dataUrl, type: 'viewport' });
      renderImagesPreview();
      showToast(`截图已添加 (${state.images.length})`);
    }
  } catch (e) {
    showToast('截图失败: ' + e.message, 'error');
  } finally {
    setScreenshotLoading(false);
  }
}

async function doScrollingScreenshot() {
  showToast('正在进行滚动截图，请稍候...', 'info');
  const response = await chrome.runtime.sendMessage({ action: 'captureScrollingScreenshot' });
  if (!response?.success) throw new Error(response?.error || '滚动截图失败');

  const { segments, pageInfo } = response;
  const stitched = await stitchScreenshots(segments, pageInfo);

  state.images.push({ url: stitched, type: 'fullpage' });
  renderImagesPreview();
  showToast(`滚动截图已添加 (${state.images.length})`);
}

async function stitchScreenshots(segments, pageInfo) {
  const canvas = $.stitch_canvas;
  const ctx = canvas.getContext('2d');
  const firstImg = await loadImage(segments[0].dataUrl);
  const cw = firstImg.width, ch = firstImg.height;

  canvas.width = cw;
  const lastRemaining = Math.max(0, pageInfo.fullHeight - (segments.length - 1) * pageInfo.viewportHeight);
  const lastH = Math.min(ch, Math.round((lastRemaining / pageInfo.viewportHeight) * ch));
  canvas.height = (segments.length - 1) * ch + lastH;

  for (let i = 0; i < segments.length; i++) {
    const img = await loadImage(segments[i].dataUrl);
    const y = i * ch;
    if (i === segments.length - 1) {
      const h = Math.min(img.height, canvas.height - y);
      ctx.drawImage(img, 0, 0, img.width, h, 0, y, cw, h);
    } else {
      ctx.drawImage(img, 0, y);
    }
  }
  return canvas.toDataURL('image/png');
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function setScreenshotLoading(loading) {
  $.screenshot_btn.disabled = loading;
  const icon = loading
    ? `<circle cx="12" cy="12" r="10" stroke-dasharray="4 4" opacity="0.5"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="1s" repeatCount="indefinite"/></circle>`
    : `<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>`;
  $.screenshot_btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${icon}</svg>`;
}

function clearImages() {
  state.images = [];
  renderImagesPreview();
}

function renderImagesPreview() {
  if (!state.images.length) {
    $.images_preview.classList.add('hidden');
    $.images_list.innerHTML = '';
    return;
  }
  $.images_preview.classList.remove('hidden');
  $.images_list.innerHTML = state.images.map((img, i) => `
    <div class="image-thumb-item">
      <img src="${img.url}" alt="img-${i}" />
      <span class="image-thumb-badge">${img.type === 'fullpage' ? '整页' : '截图'}</span>
      <button class="remove-btn" data-img-idx="${i}">&times;</button>
    </div>
  `).join('');
  // Bind remove events
  $.images_list.querySelectorAll('.remove-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.dataset.imgIdx);
      state.images.splice(idx, 1);
      renderImagesPreview();
    });
  });
}

// ====== File Upload ======

function handleFileSelect(e) {
  const files = Array.from(e.target.files);
  if (!files.length) return;
  if (state.files.length + files.length > 5) { showToast('最多5个文件', 'error'); return; }
  for (const f of files) {
    if (f.size > 5 * 1024 * 1024) { showToast(`${f.name} 超过5MB`, 'error'); return; }
  }
  state.files = [...state.files, ...files];
  renderFilePreviews();
  $.file_input.value = '';
}

function renderFilePreviews() {
  if (!state.files.length) { $.file_preview_area.classList.add('hidden'); return; }
  $.file_preview_area.classList.remove('hidden');
  $.file_previews.innerHTML = state.files.map((f, i) => `
    <div class="file-preview-item">
      <span class="file-preview-name">${escapeHtml(f.name)} (${formatFileSize(f.size)})</span>
      <button class="file-preview-remove" data-i="${i}">&times;</button>
    </div>`).join('');
  $.file_previews.querySelectorAll('.file-preview-remove').forEach(b => {
    b.addEventListener('click', () => { state.files.splice(parseInt(b.dataset.i), 1); renderFilePreviews(); });
  });
}

function clearFilePreview() { state.files = []; $.file_preview_area.classList.add('hidden'); }

function readFileAsText(file) {
  return new Promise(resolve => {
    const exts = ['.js','.ts','.jsx','.tsx','.json','.xml','.yaml','.yml','.md','.txt','.py','.java','.c','.cpp','.h','.hpp','.css','.scss','.html','.htm','.sql','.sh','.go','.rs','.php','.rb','.swift','.kt','.dart','.vue','.svelte','.dockerfile','.env','.ini','.conf','.log','.csv'];
    const isText = file.type.startsWith('text/') || file.type === 'application/json' || exts.some(e => file.name.toLowerCase().endsWith(e));
    if (!isText) { resolve(`[Binary: ${file.name}]`); return; }
    const r = new FileReader();
    r.onload = e => {
      let c = e.target.result;
      if (c.length > 8000) c = c.substring(0, 8000) + '\n... [truncated]';
      resolve(c);
    };
    r.onerror = () => resolve(`[Error: ${file.name}]`);
    r.readAsText(file);
  });
}

// ====== Adaptive Textarea ======

function setupAdaptiveTextarea() {
  const ta = $.message_input;
  if (!ta) return;

  function adjust() {
    ta.style.height = 'auto';
    const maxH = 200;
    const newH = Math.min(ta.scrollHeight, maxH);
    ta.style.height = newH + 'px';
    ta.style.overflowY = ta.scrollHeight > maxH ? 'auto' : 'hidden';
  }

  ta.addEventListener('input', adjust);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Initial adjust
  adjust();
}

// ====== Theme System ======

const THEME_NAMES = { obsidian: '暗夜', light: '白昼', midnight: '午夜', forest: '森林', sunset: '日落' };

async function loadTheme() {
  try {
    const result = await chrome.storage.local.get(['theme']);
    state.theme = result.theme || 'obsidian';
    applyTheme(state.theme);
  } catch (e) { console.error(e); }
}

async function saveTheme(theme) {
  state.theme = theme;
  applyTheme(theme);
  try { await chrome.storage.local.set({ theme }); } catch (e) { console.error(e); }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
}

function setupThemeSelector() {
  const container = $.theme_selector;
  if (!container) return;

  container.querySelectorAll('.theme-option').forEach(el => {
    el.addEventListener('click', () => {
      const theme = el.dataset.theme;
      container.querySelectorAll('.theme-option').forEach(o => o.classList.remove('active'));
      el.classList.add('active');
      saveTheme(theme);
      showToast(`主题已切换: ${THEME_NAMES[theme]}`, 'info');
    });
  });

  // Set initial active
  container.querySelectorAll('.theme-option').forEach(el => {
    el.classList.toggle('active', el.dataset.theme === state.theme);
  });
}

// ====== Event Listeners ======

function setupEventListeners() {
  // Send
  $.send_btn.addEventListener('click', sendMessage);

  // Upload
  $.upload_btn.addEventListener('click', () => $.file_input.click());
  $.file_input.addEventListener('change', handleFileSelect);

  // Screenshot dropdown
  $.screenshot_btn.addEventListener('click', () => $.screenshot_menu.classList.toggle('hidden'));
  $.screenshot_viewport.addEventListener('click', () => { $.screenshot_menu.classList.add('hidden'); captureScreenshot('viewport'); });
  $.screenshot_fullpage.addEventListener('click', () => { $.screenshot_menu.classList.add('hidden'); captureScreenshot('fullpage'); });
  document.addEventListener('click', e => { if (!e.target.closest('.screenshot-dropdown')) $.screenshot_menu.classList.add('hidden'); });
  // Image remove buttons are bound dynamically in renderImagesPreview

  // Settings toggle
  $.settings_btn.addEventListener('click', toggleSettings);
  $.clear_chat_btn.addEventListener('click', clearChat);

  // Model switcher in chat
  if ($.model_switcher) {
    $.model_switcher.addEventListener('change', () => {
      state.activeModelIndex = parseInt($.model_switcher.value);
      saveModels();
      renderModelSwitcher();
      const m = getActiveModel();
      showToast(`已切换到: ${m.name}`);
    });
  }

  // Settings tabs
  if ($.models_tab) {
    $.models_tab.addEventListener('click', () => {
      $.models_tab.classList.add('active');
      $.appearance_tab.classList.remove('active');
      $.models_panel.classList.remove('hidden');
      $.appearance_panel.classList.add('hidden');
    });
  }
  if ($.appearance_tab) {
    $.appearance_tab.addEventListener('click', () => {
      $.appearance_tab.classList.add('active');
      $.models_tab.classList.remove('active');
      $.appearance_panel.classList.remove('hidden');
      $.models_panel.classList.add('hidden');
    });
  }

  // Model list actions
  if ($.add_model_btn) {
    $.add_model_btn.addEventListener('click', () => showModelEditForm());
  }
  if ($.save_model_btn) {
    $.save_model_btn.addEventListener('click', saveModelFromForm);
  }
  if ($.cancel_model_btn) {
    $.cancel_model_btn.addEventListener('click', hideModelEditForm);
  }

  // Provider change in edit form
  if ($.edit_model_provider) {
    $.edit_model_provider.addEventListener('change', () => {
      updateEditFormVisibility();
      populateModelSuggestions($.edit_model_provider.value);
    });
  }

  // Temperature slider in edit form
  if ($.edit_model_temperature) {
    $.edit_model_temperature.addEventListener('input', () => {
      $.temperature_edit_value.textContent = $.edit_model_temperature.value;
    });
  }

  // General settings
  if ($.default_temp) {
    $.default_temp.addEventListener('input', () => {
      $.default_temp_value.textContent = $.default_temp.value;
    });
  }

  // Drag & drop
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length) {
      if (state.files.length + files.length > 5) { showToast('最多5个文件', 'error'); return; }
      state.files = [...state.files, ...files];
      renderFilePreviews();
    }
  });

  // Paste images
  document.addEventListener('paste', e => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          const r = new FileReader();
          r.onload = ev => {
            state.images.push({ url: ev.target.result, type: 'pasted' });
            renderImagesPreview();
            showToast(`图片已粘贴 (${state.images.length})`);
          };
          r.readAsDataURL(file);
        }
      }
    }
  });
}

function setupCodeHighlighting() {
  if (typeof hljs !== 'undefined') {
    hljs.configure({ languages: ['javascript','python','java','cpp','c','html','css','json','typescript','go','rust','sql','bash','yaml','xml'] });
  }
}

// ====== UI Helpers ======

function toggleSettings() {
  state.settingsOpen = !state.settingsOpen;
  $.settings_panel.classList.toggle('hidden', !state.settingsOpen);
  if (state.settingsOpen) {
    renderModelList();
  }
}

function setTyping(typing) {
  state.isTyping = typing;
  $.typing_indicator.classList.toggle('hidden', !typing);
  $.send_btn.disabled = typing;
  if (typing) scrollToBottom();
}

function scrollToBottom() {
  requestAnimationFrame(() => { $.chat_messages.scrollTop = $.chat_messages.scrollHeight; });
}

function enlargeImage(src) {
  const m = document.createElement('div');
  m.className = 'image-modal';
  m.innerHTML = `<img src="${src}"/>`;
  m.addEventListener('click', () => m.remove());
  document.body.appendChild(m);
}

function handleCopyCode(e) {
  const btn = e.target;
  const code = btn.closest('.code-block-wrapper').querySelector('code').textContent;
  navigator.clipboard.writeText(code).then(() => {
    btn.textContent = '已复制!';
    btn.classList.add('copied');
    setTimeout(() => { btn.textContent = '复制'; btn.classList.remove('copied'); }, 2000);
  }).catch(() => {
    const t = document.createElement('textarea');
    t.value = code; document.body.appendChild(t); t.select();
    document.execCommand('copy'); document.body.removeChild(t);
    btn.textContent = '已复制!'; setTimeout(() => btn.textContent = '复制', 2000);
  });
}

function showToast(message, type = 'success') {
  document.querySelectorAll('.toast-notification').forEach(t => t.remove());
  const colors = { success: '#10a37f', error: '#ef4444', info: '#3b82f6', warning: '#f59e0b' };
  const t = document.createElement('div');
  t.className = 'toast-notification';
  t.textContent = message;
  t.style.cssText = `position:fixed;top:16px;left:50%;transform:translateX(-50%);padding:10px 18px;background:${colors[type]||colors.success};color:white;border-radius:8px;font-size:13px;font-weight:500;z-index:10001;animation:fadeIn 0.3s;box-shadow:0 4px 16px rgba(0,0,0,0.3);pointer-events:none;max-width:300px;text-align:center;`;
  document.body.appendChild(t);
  setTimeout(() => { t.style.transition='opacity 0.3s'; t.style.opacity='0'; setTimeout(()=>t.remove(),300); }, 3000);
}

function escapeHtml(t) { if(!t)return''; const d=document.createElement('div'); d.textContent=t; return d.innerHTML; }
function formatFileSize(b){ if(b===0)return'0 B'; const k=1024,s=['B','KB','MB','GB']; const i=Math.floor(Math.log(b)/Math.log(k)); return parseFloat((b/Math.pow(k,i)).toFixed(1))+' '+s[i]; }

if (typeof marked !== 'undefined') {
  try { marked.setOptions({ breaks: true, gfm: true, headerIds: false, mangle: false }); }
  catch(e){}
}