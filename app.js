/* ============================================================
   设计案例知识库 · 前端逻辑（纯原生，零依赖）
   分区：1 常量 / 2 工具 / 3 配置与鉴权 / 4 API / 5 路由
        6 提示条 / 7 列表渲染 / 8 详情渲染 / 9 编辑器
        10 设置面板 / 11 图片预览 / 12 启动
   契约来源：docs/site-spec.md §5 §6；文案来源：docs/content-plan.md
   ============================================================ */

(function () {
  'use strict';

  /* ============ 1. 常量 ============ */

  var API_BASE = 'https://api.github.com';
  var API_VERSION = '2022-11-28';
  var USER_AGENT = 'design-kb-site';
  var SCHEMA_VERSION = '1.0';
  var MAX_IMAGE_BYTES = 2 * 1024 * 1024;
  var CONFIG_KEY = 'dkb.config';
  var TOKEN_KEY = 'dkb.token';
  var DRAFT_PREFIX = 'dkb.draft.';
  var DEFAULT_BRANCH = 'main';
  var DEFAULT_OWNER = 'aamoooxuan-code';
  var DEFAULT_REPO = 'my-design-cases';
  var DEFAULT_PROMPT_NOTE = '参考 Youdao Ads 品牌规范、英文文案长度或投放场景调整';
  var CONCURRENCY = 6;

  var LIST_TITLE = '设计案例知识库｜收集、拆解与归档你的设计参考';
  var LIST_DESC = '设计案例知识库把散落的参考图、来源链接和拆解笔记收在一处。按品牌或设计类型快速翻找，每个案例都能顺着信息层级、视觉、商业表达逐项复盘。';
  var SHARE_DESC = '把散落的设计参考收在一处，按信息层级、视觉、商业表达逐项拆解，下次做海报直接翻出来用。';

  var MSG = {
    network: '没能连上 GitHub，检查网络或仓库地址后重试。',
    rateLimit: 'API 限流，请稍后重试。',
    tokenInvalid: 'Token 无效或没有仓库写权限，请到设置里检查后重试。',
    tokenMissing: '还没连接 GitHub。先去设置里填 Token。',
    repoNotFound: '仓库或分支不存在，请到设置里核对仓库地址后重试。',
    conflict: '内容已被改动，请重新载入后再保存。',
    fileExists: '仓库里已有同名案例。',
    parse: '这条案例的数据已损坏，无法读取。',
    validation: '内容没有通过校验，请检查必填项后重试。',
    saved: '案例已保存到你的 GitHub 仓库。',
    saving: '正在写入 GitHub…',
    noTokenBanner: '还没有连接 GitHub。连接后，新建的案例才会写进你自己的仓库。',
    readOnly: '当前为只读模式，无法写入案例。请到设置面板连接 GitHub。',
    deleteConfirm: '确定删除这个案例吗？删除后无法恢复。',
    disconnectConfirm: '确定要清除本机的 Token 吗？清除后无法向仓库写入案例。',
    overwriteConfirm: '这会更新仓库里已有的案例文件，确定继续？',
    imageTooLarge: '单张图片不能超过 2MB，请改用外链。',
    imageRequired: '至少添加一张设计图，再保存。',
    nameRequired: '请填写案例名称和品牌名称。',
    urlInvalid: '原始来源链接需要以 http:// 或 https:// 开头。',
    notFoundTitle: '这个案例不在库里了。',
    notFoundBody: '可能是链接错了，或者它已经从仓库里删除。',
    configRequired: '请填写仓库所有者和仓库名称。',
    readFailed: '案例读取失败。',
    saveFailed: '提交失败，请稍后重试。'
  };

  /* 26 个模板字段 + promptNote；字段名严格使用 §6 契约键（camelCase） */
  var FIELD_GROUPS = [
    {
      key: 'basic', title: '基础信息',
      fields: [
        { path: 'title', label: '案例名称', placeholder: '例：NoiseFree 降噪耳机 618 主视觉', help: '给这个案例起个能在列表里一眼认出的名字。', required: true, wide: true },
        { path: 'brandName', label: '品牌名称', placeholder: '例：NoiseFree', required: true },
        { path: 'designType', label: '设计类型', placeholder: '例：电商大促主视觉 / 信息流广告图' },
        { path: 'targetAudience', label: '目标人群', placeholder: '例：25–35 岁通勤族、常出差的城市白领' },
        { path: 'usageScenario', label: '使用场景', placeholder: '例：官网 / 社交媒体 / 展会 / 活动', help: '官网、社交媒体、展会或活动等，可多选或自由填写。' }
      ]
    },
    {
      key: 'hierarchy', title: '信息层级',
      intro: '先按实际阅读顺序还原，再判断信息主次。',
      fields: [
        { path: 'infoHierarchy.readingOrder.first', label: '第一眼看到', placeholder: '例：居中的黑色耳机产品大图', help: '先记录实际阅读顺序，别急着评价好坏。', area: true, wide: true },
        { path: 'infoHierarchy.readingOrder.second', label: '第二眼看到', placeholder: '例：产品图右侧的标题「把地铁调成静音」', area: true, wide: true },
        { path: 'infoHierarchy.readingOrder.next', label: '接着看到', placeholder: '例：标题下方的橙色价格按钮', area: true, wide: true },
        { path: 'infoHierarchy.salienceReason', label: '视线顺序成因', placeholder: '例：产品图面积最大、与白底对比最强；标题加粗且周围留白多。', help: '是什么让你先看到它们？可以从字号、颜色对比、位置或周围留白找原因。', area: true, wide: true },
        { path: 'infoHierarchy.infoPriority.mustKnow', label: '客户最需要知道什么', placeholder: '例：618 直降 300 元，到手价 1299 元', help: '再判断信息主次。', area: true, wide: true },
        { path: 'infoHierarchy.infoPriority.supplementary', label: '哪些是补充信息', placeholder: '例：技术参数、品牌 slogan、版权小字', area: true, wide: true },
        { path: 'infoHierarchy.infoPriority.rationale', label: '为什么这样安排', placeholder: '例：把价格和主标题放在同一视线带，用户看完判断立刻看到代价。', area: true, wide: true },
        { path: 'infoHierarchy.infoPriority.clarity', label: '顺序是否清晰', placeholder: '例：清晰。产品图→大标题→价格是一条直线，右上角按钮承接下一步。', help: '说说现在的顺序是否清晰，客户能否顺着看懂重点并找到下一步。', area: true, wide: true }
      ]
    },
    {
      key: 'visual', title: '视觉设计拆解',
      intro: '按色彩、字体、排版、图片与元素、整体风格五项逐一拆。',
      fields: [
        { path: 'visualBreakdown.color', label: '色彩', placeholder: '例：主色深灰呼应「安静」，强调色荧光橙只出现在价格按钮上。', help: '主色和强调色用在哪里？为什么使用这个色调？给人什么感觉？', area: true, wide: true },
        { path: 'visualBreakdown.typography', label: '字体', placeholder: '例：标题用无衬线粗体 48px，正文同族常规 16px。', help: '标题和正文怎样用大小、粗细或字形区分？', area: true, wide: true },
        { path: 'visualBreakdown.layout', label: '排版', placeholder: '例：左图右文两栏，文字左对齐；产品图下方留一行空白。', help: '内容怎样分组和对齐？哪里留白？读起来是否顺畅？', area: true, wide: true },
        { path: 'visualBreakdown.imagery', label: '图片与元素', placeholder: '例：一张产品图说明主体；三个线性图标对应降噪、续航、便携。', help: '用了照片、产品图、图标还是其他图形？它们分别帮助说明什么？', area: true, wide: true },
        { path: 'visualBreakdown.overallStyle', label: '整体风格', placeholder: '例：克制、科技。依据是纯白底、无渐变、只有一处高亮色。', help: '用一两个词描述，如专业、科技、简洁或活泼，再指出画面中支持判断的细节。', area: true, wide: true }
      ]
    },
    {
      key: 'commercial', title: '商业表达',
      fields: [
        { path: 'commercialExpression.strengths', label: '优点', placeholder: '例：「直降 300」与大标题在同一视线高度；产品图占 60% 面积。', help: '这张作品好的地方在哪里？想传达什么、希望客户记住什么；核心优势有没有被突出，它出现在画面哪里。', area: true, wide: true },
        { path: 'commercialExpression.weaknesses', label: '缺点', placeholder: '例：「立即购买」和「了解详情」同宽同色，下一步不明确。', help: '有哪些需要改进的地方？', area: true, wide: true }
      ]
    },
    {
      key: 'future', title: '对未来设计工作的借鉴',
      intro: '写清能用在哪、放在哪，以及哪些要按品牌规范调整。',
      fields: [
        { path: 'futureLearning.practice', label: '值得学习的做法', placeholder: '例：把唯一强调色只留给行动按钮，其余信息全用黑白灰。', help: '写出一个值得学习的做法。', area: true, wide: true },
        { path: 'futureLearning.practiceUsage', label: '用在哪张海报/哪类产品宣传、放在哪里', placeholder: '例：可直接用在下一张耳机类活动海报的右下角价格区。', help: '说明能用在哪张活动海报或哪类产品宣传中、具体放在哪里。', area: true, wide: true },
        { path: 'futureLearning.directReference', label: '可直接参考的部分', placeholder: '例：单强调色原则、左图右文的信息分组、图标配 6 字短说明。', help: '写明哪些方法可以直接参考。', area: true, wide: true },
        { path: 'futureLearning.adaptations', label: '需按规范调整的部分', placeholder: '例：若用到 Youdao Ads 物料，需换品牌主色、把英文文案压到 12 词以内。', help: '哪些要根据 Youdao Ads 的品牌规范、英文文案长度或投放场景调整。此句为可编辑提示语，非站点专用。', area: true, wide: true }
      ]
    }
  ];

  var SOURCE_FIELD = { path: 'sourceUrl', label: '原始来源链接', placeholder: 'https://…', help: '原作品出处，方便日后回溯。' };
  var PROMPT_FIELD = { path: 'promptNote', label: '提示语（可编辑）', help: '模板参考，可以根据自己的调研偏好自己修改，每个案例单独填写。', area: true, wide: true };

  /* 参考活动行的首页结构：频道 Tab + 分类图标栏 + 分区卡片网格 */
  var CHANNELS = [
    { key: 'featured', label: '精选' },
    { key: 'all', label: '全部案例' },
    { key: 'recent', label: '最近收录' }
  ];
  var CATEGORY_ICONS = ['icon-image', 'icon-edit', 'icon-folder', 'icon-link', 'icon-search', 'icon-plus', 'icon-check', 'icon-info'];
  var CATEGORY_FALLBACKS = ['全部', '海报', '品牌视觉', '包装', 'UI 界面', '电商', '插画', '其他'];
  var TIME_FILTERS = [
    { key: 'all', label: '全部时间' },
    { key: '30d', label: '近 30 天' },
    { key: '90d', label: '近 90 天' },
    { key: 'year', label: '今年' }
  ];

  /* ============ 2. 工具函数 ============ */

  function $(selector, root) { return (root || document).querySelector(selector); }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (value === null || value === undefined || value === false) return;
      if (key === 'text') node.textContent = String(value);
      else if (key === 'className') node.className = value;
      else if (key === 'htmlFor') node.setAttribute('for', value);
      else if (key === 'dataset') Object.keys(value).forEach(function (dataKey) { node.dataset[dataKey] = value[dataKey]; });
      else if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'hidden') node[key] = value;
      else node.setAttribute(key, value === true ? '' : String(value));
    });
    (Array.isArray(children) ? children : children ? [children] : []).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function icon(symbolId, className) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', className || 'icon');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#' + symbolId);
    svg.appendChild(use);
    return svg;
  }

  function clearNode(node) { if (node) node.replaceChildren(); }

  function encodePath(path) {
    return String(path || '').split('/').map(function (part) { return encodeURIComponent(part); }).join('/');
  }

  /* F10：TextEncoder -> 二进制串 -> btoa；atob -> Uint8Array -> TextDecoder */
  function encodeUtf8Base64(text) {
    var bytes = new TextEncoder().encode(String(text));
    var binary = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function decodeUtf8Base64(base64) {
    var clean = String(base64 || '').replace(/[\r\n\s]/g, '');
    var binary = atob(clean);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function safeUrl(value) {
    var text = String(value || '').trim();
    return /^https?:\/\//i.test(text) ? text : null;
  }

  function getImageUrl(item) {
    if (!item || !item.url) return '';
    if (item.source === 'repo') return /^assets\//i.test(item.url) ? item.url : '';
    return safeUrl(item.url) || '';
  }

  function formatTime(iso) {
    if (!iso) return '—';
    var date = new Date(iso);
    if (isNaN(date.getTime())) return String(iso).slice(0, 10);
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
      ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function makeId(title) {
    var slug = String(title || '').trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
    return slug || ('case-' + Date.now());
  }

  function makeAssetName(originalName) {
    var safe = String(originalName || '').replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(-60);
    if (!safe || safe === '-') safe = 'image.png';
    return Date.now() + '-' + safe;
  }

  function getByPath(obj, path) {
    return String(path || '').split('.').reduce(function (acc, key) {
      return acc && typeof acc === 'object' ? acc[key] : undefined;
    }, obj);
  }

  function setByPath(obj, path, value) {
    var parts = String(path).split('.');
    var target = obj;
    for (var i = 0; i < parts.length - 1; i += 1) {
      if (!target[parts[i]] || typeof target[parts[i]] !== 'object') target[parts[i]] = {};
      target = target[parts[i]];
    }
    target[parts[parts.length - 1]] = value;
  }

  function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function deepMerge(base, extra) {
    Object.keys(extra || {}).forEach(function (key) {
      if (key.charAt(0) === '_') return;
      var value = extra[key];
      if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
        deepMerge(base[key], value);
      } else if (value !== undefined) {
        base[key] = value;
      }
    });
    return base;
  }

  /* 写入前剥离全部下划线开头的内存字段 */
  function stripInternal(value) {
    if (Array.isArray(value)) return value.map(stripInternal);
    if (value && typeof value === 'object') {
      var out = {};
      Object.keys(value).forEach(function (key) {
        if (key.charAt(0) !== '_') out[key] = stripInternal(value[key]);
      });
      return out;
    }
    return value;
  }

  /* 每个分析部分（section）的可选配图，键为 section key，值为图片数组。全部选填 */
  var SECTION_KEYS = ['basic', 'hierarchy', 'visual', 'commercial', 'future', 'source'];

  function sectionImageList(form, key) {
    if (!form.sectionImages || typeof form.sectionImages !== 'object') form.sectionImages = {};
    if (!Array.isArray(form.sectionImages[key])) form.sectionImages[key] = [];
    return form.sectionImages[key];
  }

  function normalizeSectionImages(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    SECTION_KEYS.forEach(function (key) {
      if (!Array.isArray(raw[key])) return;
      var list = raw[key].filter(function (item) { return item && typeof item === 'object'; })
        .map(function (item) {
          return { url: String(item.url || ''), source: item.source === 'repo' ? 'repo' : 'url', alt: String(item.alt || '') };
        })
        .filter(function (item) { return !!item.url; });
      if (list.length) out[key] = list;
    });
    return out;
  }

  function createEmptyCase() {
    return {
      id: '',
      schemaVersion: SCHEMA_VERSION,
      title: '',
      brandName: '',
      designType: '',
      targetAudience: '',
      usageScenario: '',
      sourceUrl: '',
      images: [],
      sectionImages: {},
      infoHierarchy: {
        readingOrder: { first: '', second: '', next: '' },
        salienceReason: '',
        infoPriority: { mustKnow: '', supplementary: '', rationale: '', clarity: '' }
      },
      visualBreakdown: { color: '', typography: '', layout: '', imagery: '', overallStyle: '' },
      commercialExpression: { strengths: '', weaknesses: '' },
      futureLearning: { practice: '', practiceUsage: '', directReference: '', adaptations: '' },
      promptNote: DEFAULT_PROMPT_NOTE,
      createdAt: '',
      updatedAt: ''
    };
  }

  function normalizeCase(raw) {
    var out = deepMerge(createEmptyCase(), raw && typeof raw === 'object' ? raw : {});
    out.images = Array.isArray(out.images) ? out.images.filter(function (item) {
      return item && typeof item === 'object';
    }).map(function (item) {
      return {
        url: String(item.url || ''),
        source: item.source === 'repo' ? 'repo' : 'url',
        alt: String(item.alt || '')
      };
    }) : [];
    out.sectionImages = normalizeSectionImages(out.sectionImages);
    ['_sha', '_rawUrl', '_path'].forEach(function (key) {
      if (raw && raw[key]) out[key] = raw[key];
    });
    if (raw && raw._corrupt) out._corrupt = true;
    return out;
  }

  function setDocumentMeta(title, description) {
    document.title = title;
    function apply(selector, content) {
      var node = document.querySelector(selector);
      if (node && content) node.setAttribute('content', content);
    }
    apply('meta[name="description"]', description);
    apply('meta[property="og:title"]', title);
    apply('meta[property="og:description"]', description);
    apply('meta[name="twitter:title"]', title);
    apply('meta[name="twitter:description"]', description);
  }

  function trapTab(event, container) {
    var focusable = Array.prototype.slice.call(
      container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(function (node) { return node.getClientRects().length > 0; });
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function mapWithConcurrency(items, limit, worker) {
    var results = new Array(items.length);
    var index = 0;
    var size = Math.min(limit, items.length);
    var runners = [];
    for (var r = 0; r < size; r += 1) {
      runners.push((async function () {
        while (index < items.length) {
          var current = index;
          index += 1;
          try { results[current] = await worker(items[current], current); }
          catch (error) { results[current] = null; }
        }
      })());
    }
    return Promise.all(runners).then(function () { return results; });
  }

  /* ============ 3. 配置与鉴权 ============ */

  function storageGet(key) { try { return window.localStorage.getItem(key); } catch (error) { return null; } }
  function storageSet(key, value) { try { window.localStorage.setItem(key, value); return true; } catch (error) { return false; } }
  function storageRemove(key) { try { window.localStorage.removeItem(key); return true; } catch (error) { return false; } }

  function getConfig() {
    var config = { owner: DEFAULT_OWNER, repo: DEFAULT_REPO, branch: DEFAULT_BRANCH };
    try {
      var raw = storageGet(CONFIG_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          config.owner = String(parsed.owner || DEFAULT_OWNER);
          config.repo = String(parsed.repo || DEFAULT_REPO);
          config.branch = String(parsed.branch || DEFAULT_BRANCH);
        }
      }
    } catch (error) { /* 配置损坏时按未配置处理 */ }
    config.token = storageGet(TOKEN_KEY) || '';
    if (!config.branch) config.branch = DEFAULT_BRANCH;
    return config;
  }

  function saveConfig(config) {
    storageSet(CONFIG_KEY, JSON.stringify({ owner: config.owner, repo: config.repo, branch: config.branch }));
    if (config.token) storageSet(TOKEN_KEY, config.token);
  }

  /* 一次性连接链接：#connect=<token>
     token 只放在 URL 片段（不会随请求发到服务器），读取后立即从地址栏清除。 */
  function consumeConnectHash() {
    try {
      var hash = window.location.hash || '';
      var prefix = '#connect=';
      if (hash.indexOf(prefix) !== 0) return false;
      var token = decodeURIComponent(hash.slice(prefix.length)).trim();
      var clean = window.location.pathname + window.location.search + '#/';
      if (!/^(ghp_|github_pat_)/.test(token)) {
        try { history.replaceState(null, '', clean); } catch (e) { window.location.hash = '#/'; }
        return false;
      }
      saveConfig({
        owner: DEFAULT_OWNER,
        repo: DEFAULT_REPO,
        branch: DEFAULT_BRANCH,
        token: token
      });
      try { history.replaceState(null, '', clean); } catch (e) { window.location.hash = '#/'; }
      return true;
    } catch (error) {
      return false;
    }
  }

  function hasToken() { return !!getConfig().token; }
  function hasRepoConfig() { var c = getConfig(); return !!(c.owner && c.repo); }
  function canWrite() { return hasToken() && hasRepoConfig(); }

  function refreshWriteControls() {
    var writable = canWrite();
    Array.prototype.forEach.call(document.querySelectorAll('.write-only'), function (node) {
      node.hidden = !writable;
    });
    var connect = $('#btn-hero-connect');
    if (connect) connect.textContent = hasToken() ? 'GitHub 已连接' : '连接 GitHub';
    var disconnect = $('#btn-disconnect');
    if (disconnect) disconnect.hidden = !hasToken();
  }

  /* ============ 4. API 封装（GitHub Contents API） ============ */

  function ApiError(code, message, action) {
    var error = new Error(message);
    error.code = code;
    error.action = action || null;
    return error;
  }

  function toApiError(status, remaining, context, payload) {
    if (status === 401) return ApiError('401', MSG.tokenInvalid, 'settings');
    if (status === 403) return remaining === '0'
      ? ApiError('403', MSG.rateLimit, null)
      : ApiError('403', MSG.tokenInvalid, 'settings');
    if (status === 404) return context === 'write'
      ? ApiError('404', MSG.repoNotFound, 'settings')
      : ApiError('404', MSG.notFoundTitle, null);
    if (status === 409) return context === 'update'
      ? ApiError('409', MSG.conflict, 'reload')
      : ApiError('409', MSG.fileExists, null);
    if (status === 422) {
      var detail = payload && payload.message ? '（' + String(payload.message).slice(0, 100) + '）' : '';
      return ApiError('422', MSG.validation + detail, null);
    }
    return ApiError(String(status), MSG.network, 'retry');
  }

  /* 所有请求固定发往 API_BASE；token 只进 Authorization 头；绝不拼接进 URL 或日志 */
  async function ghRequest(path, options) {
    var opts = options || {};
    var config = getConfig();
    var url = new URL(API_BASE + path);
    if (opts.query) {
      Object.keys(opts.query).forEach(function (key) {
        if (opts.query[key]) url.searchParams.set(key, opts.query[key]);
      });
    }
    var headers = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': API_VERSION,
      'User-Agent': USER_AGENT
    };
    if (config.token) headers.Authorization = 'Bearer ' + config.token;
    var init = { method: opts.method || 'GET', headers: headers };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    var response;
    try {
      response = await fetch(url.toString(), init);
    } catch (error) {
      throw ApiError('NETWORK', MSG.network, 'retry');
    }
    if (!response.ok) {
      var payload = null;
      try { payload = await response.json(); } catch (error) { /* 忽略非 JSON 错误体 */ }
      throw toApiError(response.status, response.headers.get('X-RateLimit-Remaining'), opts.context || 'read', payload);
    }
    if (response.status === 204) return null;
    try { return await response.json(); }
    catch (error) { throw ApiError('PARSE', MSG.parse, null); }
  }

  function repoContentsPath(config, suffix) {
    return '/repos/' + encodeURIComponent(config.owner) + '/' + encodeURIComponent(config.repo) + '/contents/' + encodePath(suffix);
  }

  async function listCaseFiles() {
    var config = getConfig();
    try {
      var data = await ghRequest(repoContentsPath(config, 'cases'), { query: { ref: config.branch } });
      if (!Array.isArray(data)) return [];
      return data.filter(function (entry) {
        return entry && entry.type === 'file' && /\.json$/i.test(entry.name || '');
      });
    } catch (error) {
      if (error.code === '404') return [];
      throw error;
    }
  }

  async function fetchCaseById(id) {
    var config = getConfig();
    var data = await ghRequest(repoContentsPath(config, 'cases/' + id + '.json'), { query: { ref: config.branch } });
    var text = decodeUtf8Base64(data.content || '');
    var parsed;
    try { parsed = JSON.parse(text); }
    catch (error) { throw ApiError('PARSE', MSG.parse, null); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw ApiError('PARSE', MSG.parse, null);
    parsed._sha = data.sha;
    parsed._rawUrl = data.download_url;
    parsed._path = data.path;
    return parsed;
  }

  async function putFileRaw(path, base64Content, message, sha) {
    var config = getConfig();
    var body = { message: message, content: base64Content, branch: config.branch };
    if (sha) body.sha = sha;
    return ghRequest(repoContentsPath(config, path), {
      method: 'PUT', body: body, context: sha ? 'update' : 'write'
    });
  }

  async function putCase(id, payload, sha) {
    var content = encodeUtf8Base64(JSON.stringify(stripInternal(payload)));
    return putFileRaw('cases/' + id + '.json', content, 'case: ' + (sha ? 'update' : 'create') + ' ' + id, sha);
  }

  async function putAsset(asset) {
    var message = 'asset: upload ' + asset.filename;
    try {
      return await putFileRaw('assets/' + asset.filename, asset.content, message, null);
    } catch (error) {
      if (error.code !== '409') throw error;
      var config = getConfig();
      var existing = await ghRequest(repoContentsPath(config, 'assets/' + asset.filename), { query: { ref: config.branch } });
      return putFileRaw('assets/' + asset.filename, asset.content, message, existing.sha);
    }
  }

  async function deleteCase(id, sha) {
    var config = getConfig();
    return ghRequest(repoContentsPath(config, 'cases/' + id + '.json'), {
      method: 'DELETE',
      body: { message: 'case: delete ' + id, sha: sha, branch: config.branch },
      context: 'write'
    });
  }

  /* ============ 5. 路由 ============ */

  var state = {
    view: 'list',
    mode: 'existing',
    editing: false,
    currentId: null,
    currentCase: null,
    cases: [],
    query: '',
    typeFilter: '',
    timeFilter: 'all',
    channel: 'all',
    sort: 'updated',
    loading: false,
    encodingOk: true,
    form: null,
    pendingUploads: [],
    draftRestored: false,
    flash: null,
    retryFn: null,
    lastFocused: null,
    lastLightboxFocus: null
  };

  function parseRoute() {
    var hash = String(location.hash || '').replace(/^#\/?/, '');
    if (!hash) return { name: 'list' };
    if (hash === 'case/new') return { name: 'new' };
    if (hash.indexOf('case/') === 0) {
      var id = hash.slice(5);
      try { id = decodeURIComponent(id); } catch (error) { /* 保留原值 */ }
      return { name: 'detail', id: id };
    }
    return { name: 'list' };
  }

  function setView(name) {
    state.view = name;
    document.body.dataset.view = name;
    $('#view-list').hidden = name !== 'list';
    $('#view-detail').hidden = name !== 'detail';
  }

  function route() {
    state.editing = false;
    var target = parseRoute();
    refreshWriteControls();
    if (target.name === 'list') {
      setView('list');
      clearNode($('#view-detail'));
      setDocumentMeta(LIST_TITLE, LIST_DESC);
      renderListNotices();
      loadCases();
      return;
    }
    setView('detail');
    if (target.name === 'new') {
      state.mode = 'new';
      state.currentId = 'new';
      state.currentCase = createEmptyCase();
      setDocumentMeta('新建案例｜设计案例分析', SHARE_DESC);
      renderEditor();
      return;
    }
    state.mode = 'existing';
    state.currentId = target.id;
    setDocumentMeta('设计案例分析｜设计案例知识库', SHARE_DESC);
    renderDetail(target.id);
  }

  /* ============ 6. 提示条 ============ */

  function showNotice(box, type, text, actions) {
    if (!box) return null;
    var notice = el('div', { className: 'notice notice-' + type, role: type === 'error' || type === 'warning' ? 'alert' : 'status' });
    var iconId = type === 'success' ? 'icon-check' : (type === 'error' || type === 'warning' ? 'icon-alert' : 'icon-info');
    notice.appendChild(icon(iconId));
    notice.appendChild(el('div', { className: 'notice-body', text: text }));
    if (actions && actions.length) {
      var actionBox = el('div', { className: 'notice-actions' });
      actions.forEach(function (action) {
        var button;
        if (action.href) {
          button = el('a', { className: 'btn-text', href: action.href, target: '_blank', rel: 'noopener noreferrer', text: action.label });
        } else {
          button = el('button', { type: 'button', className: 'btn-text', text: action.label });
          button.addEventListener('click', function () { handleNoticeAction(action); });
        }
        actionBox.appendChild(button);
      });
      notice.appendChild(actionBox);
    }
    box.appendChild(notice);
    if (type === 'success') {
      window.setTimeout(function () { if (notice.parentNode) notice.parentNode.removeChild(notice); }, 3000);
    }
    return notice;
  }

  function clearNotices(box) { clearNode(box); }

  function consumeFlash(box) {
    if (!state.flash) return;
    var flash = state.flash;
    state.flash = null;
    showNotice(box, flash.type, flash.text, flash.actions || []);
  }

  function handleNoticeAction(action) {
    if (action.name === 'settings') openSettings($('#btn-settings'));
    else if (action.name === 'retry' && state.retryFn) state.retryFn();
    else if (action.name === 'reload') reloadCurrentCase();
    else if (action.name === 'switch-url') switchRowToUrl();
  }

  /* ============ 7. 列表渲染 ============ */

  function renderListNotices() {
    var box = $('#list-notices');
    clearNotices(box);
    if (!state.encodingOk) showNotice(box, 'error', '当前浏览器无法正确处理中文编码，请不要保存案例。');
    if (!hasToken()) showNotice(box, 'info', MSG.noTokenBanner, [{ label: '去设置', name: 'settings' }]);
    consumeFlash(box);
    refreshWriteControls();
  }

  function withinTimeFilter(item) {
    if (state.timeFilter === 'all') return true;
    var raw = item.updatedAt || item.createdAt || '';
    var time = Date.parse(raw);
    if (isNaN(time)) return true;
    if (state.timeFilter === 'year') return new Date(time).getFullYear() === new Date().getFullYear();
    var days = state.timeFilter === '30d' ? 30 : 90;
    return Date.now() - time <= days * 24 * 60 * 60 * 1000;
  }

  function filteredCases() {
    var query = state.query.trim().toLowerCase();
    var list = state.cases.filter(function (item) {
      if (!item) return false;
      if (state.typeFilter && String(item.designType || '') !== state.typeFilter) return false;
      if (!withinTimeFilter(item)) return false;
      if (!query) return true;
      return [item.title, item.brandName, item.designType].some(function (value) {
        return String(value || '').toLowerCase().indexOf(query) !== -1;
      });
    });
    list.sort(function (a, b) {
      if (state.sort === 'title') return String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN');
      if (state.sort === 'created') return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    if (state.channel === 'featured') {
      list = list.filter(function (item) { return (item.images || []).length > 0; });
    }
    return list;
  }

  function buildChannelTabs() {
    var box = $('#channel-tabs');
    clearNode(box);
    CHANNELS.forEach(function (channel) {
      var button = el('button', {
        type: 'button', className: 'channel-tab',
        text: channel.label,
        'aria-pressed': state.channel === channel.key ? 'true' : 'false'
      });
      button.addEventListener('click', function () {
        state.channel = channel.key;
        state.sort = channel.key === 'recent' ? 'created' : (channel.key === 'featured' ? 'updated' : state.sort);
        var select = $('#sort-select');
        if (select) select.value = state.sort;
        buildChannelTabs();
        applyChannelCopy();
        renderCaseGrid();
      });
      box.appendChild(button);
    });
  }

  function applyChannelCopy() {
    var title = $('#cases-title');
    var caption = $('#cases-caption');
    if (!title || !caption) return;
    if (state.channel === 'featured') {
      title.textContent = '为你推荐';
      caption.textContent = '带设计图的精选案例，按最近更新排序。点开一张卡片查看完整拆解。';
    } else if (state.channel === 'recent') {
      title.textContent = '最近收录';
      caption.textContent = '按收录顺序排列，带序号方便回看。';
    } else {
      title.textContent = '全部案例';
      caption.textContent = '共 ' + state.cases.length + ' 条。可按分类、时间筛选，或换个排序。';
    }
  }

  function buildTimeTags() {
    var box = $('#time-tags');
    clearNode(box);
    TIME_FILTERS.forEach(function (item) {
      var button = el('button', {
        type: 'button', className: 'tag', text: item.label,
        'aria-pressed': state.timeFilter === item.key ? 'true' : 'false'
      });
      button.addEventListener('click', function () {
        state.timeFilter = item.key;
        buildTimeTags();
        renderCaseGrid();
      });
      box.appendChild(button);
    });
  }

  function buildCategoryItems() {
    var box = $('#category-items');
    clearNode(box);
    var types = [];
    state.cases.forEach(function (item) {
      var value = item && String(item.designType || '').trim();
      if (value && types.indexOf(value) === -1) types.push(value);
    });

    var all = el('button', {
      type: 'button', className: 'category-item',
      'aria-pressed': state.typeFilter === '' ? 'true' : 'false',
      'aria-label': '全部案例，' + state.cases.length + ' 个'
    });
    all.appendChild(icon('icon-folder', 'category-icon'));
    all.appendChild(el('span', { className: 'category-name', text: '全部' }));
    all.appendChild(el('span', { className: 'category-count micro', text: String(state.cases.length) }));
    all.addEventListener('click', function () {
      state.typeFilter = '';
      state.channel = 'all';
      buildChannelTabs();
      applyChannelCopy();
      buildFilterTags();
      buildCategoryItems();
      renderCaseGrid();
    });
    box.appendChild(all);

    var categories = types.length ? types : CATEGORY_FALLBACKS.slice(1);
    categories.slice(0, 7).forEach(function (name, index) {
      var count = state.cases.filter(function (item) { return String(item.designType || '').trim() === name; }).length;
      var button = el('button', {
        type: 'button', className: 'category-item',
        'aria-pressed': state.typeFilter === name ? 'true' : 'false',
        'aria-label': name + '，' + count + ' 个案例'
      });
      button.appendChild(icon(CATEGORY_ICONS[index % CATEGORY_ICONS.length], 'category-icon'));
      button.appendChild(el('span', { className: 'category-name', text: name }));
      button.appendChild(el('span', { className: 'category-count micro', text: String(count) }));
      button.addEventListener('click', function () {
        state.typeFilter = state.typeFilter === name ? '' : name;
        state.channel = 'all';
        buildChannelTabs();
        applyChannelCopy();
        buildFilterTags();
        buildCategoryItems();
        renderCaseGrid();
      });
      box.appendChild(button);
    });
  }

  function buildFilterTags() {
    var box = $('#filter-tags');
    clearNode(box);
    var types = [];
    state.cases.forEach(function (item) {
      var value = item && String(item.designType || '').trim();
      if (value && types.indexOf(value) === -1) types.push(value);
    });
    if (!types.length) types = CATEGORY_FALLBACKS.slice(1);
    var values = [''].concat(types);
    values.forEach(function (value) {
      var button = el('button', {
        type: 'button',
        className: 'tag',
        text: value || '全部',
        'aria-pressed': (state.typeFilter === value) ? 'true' : 'false'
      });
      button.addEventListener('click', function () {
        state.typeFilter = value;
        buildFilterTags();
        buildCategoryItems();
        renderCaseGrid();
      });
      box.appendChild(button);
    });
  }

  function replaceImageWithFallback(image, originalUrl, altText) {
    var holder = el('div', { className: 'image-fallback' }, [el('span', { text: '图片暂时无法显示' })]);
    if (originalUrl) holder.appendChild(externalLink(altText ? altText + '（查看原始链接）' : '查看原始链接', originalUrl));
    if (image.parentNode) image.parentNode.replaceChild(holder, image);
  }

  function externalLink(text, href, className) {
    return el('a', {
      className: className || '', href: href,
      target: '_blank', rel: 'noopener noreferrer', text: text || href
    });
  }

  function detailTitle(title) {
    var chars = Array.from(String(title || '设计案例'));
    return (chars.length > 18 ? chars.slice(0, 18).join('') + '…' : chars.join('')) + '｜设计案例分析';
  }

  function buildCard(item, position, rank) {
    var card = el('article', { className: 'card' });
    var href = '#/case/' + encodeURIComponent(item.id || '');
    if (rank) card.appendChild(el('span', { className: 'card-rank', text: String(rank).padStart(2, '0') }));
    var cover = el('a', { className: 'card-cover', href: href, 'aria-label': '查看案例：' + (item.title || '') });
    var coverItem = item.images && item.images[0];
    var coverUrl = getImageUrl(coverItem);
    if (coverUrl) {
      var image = el('img', {
        src: coverUrl,
        alt: coverItem && coverItem.alt ? coverItem.alt : '',
        loading: position < 3 ? 'eager' : 'lazy',
        decoding: 'async'
      });
      image.addEventListener('error', function () {
        replaceImageWithFallback(image, coverUrl, coverItem && coverItem.alt ? coverItem.alt : '');
      });
      cover.appendChild(image);
    } else {
      cover.appendChild(el('span', { className: 'cover-placeholder' }, [icon('icon-image'), el('span', { text: '暂无封面' })]));
    }
    card.appendChild(cover);

    var body = el('div', { className: 'card-body' });
    body.appendChild(el('h3', { className: 'card-title' }, [el('a', { href: href, text: item.title || '未命名案例' })]));
    var meta = el('div', { className: 'card-meta' });
    if (item.designType) meta.appendChild(el('span', { className: 'tag', text: item.designType }));
    if (item.brandName) meta.appendChild(el('span', { className: 'card-brand', text: item.brandName }));
    if (item._corrupt) meta.appendChild(el('span', { className: 'card-corrupt', text: '数据损坏' }));
    body.appendChild(meta);
    var footer = el('div', { className: 'card-footer' });
    footer.appendChild(el('span', { className: 'card-time', text: '更新于 ' + formatTime(item.updatedAt) }));
    if (canWrite()) {
      var edit = el('button', { type: 'button', className: 'btn-text', text: '编辑' });
      edit.addEventListener('click', function () {
        state.currentId = item.id;
        state.mode = 'existing';
        enterEdit();
      });
      footer.appendChild(edit);
    }
    body.appendChild(footer);
    card.appendChild(body);
    return card;
  }

  function renderCaseGrid() {
    var grid = $('#case-grid');
    var empty = $('#list-empty');
    clearNode(grid);
    var list = filteredCases();
    empty.hidden = list.length > 0 || state.loading;
    if (!list.length) return;
    var fragment = document.createDocumentFragment();
    list.forEach(function (item, index) {
      fragment.appendChild(buildCard(item, index, state.channel === 'recent' ? index + 1 : null));
    });
    grid.appendChild(fragment);
  }

  function renderListError(error) {
    var box = $('#list-notices');
    state.retryFn = loadCases;
    showNotice(box, 'error', error.message || MSG.network, [{ label: '重试', name: 'retry' }]);
    clearNode($('#case-grid'));
    $('#list-empty').hidden = true;
  }

  function renderListChrome() {
    buildChannelTabs();
    applyChannelCopy();
    buildTimeTags();
    buildFilterTags();
    buildCategoryItems();
  }

  async function loadCases() {
    if (!hasRepoConfig()) {
      state.cases = [];
      renderListChrome();
      renderCaseGrid();
      return;
    }
    state.loading = true;
    $('#list-loading').hidden = false;
    clearNode($('#case-grid'));
    $('#list-empty').hidden = true;
    try {
      var files = await listCaseFiles();
      var loaded = await mapWithConcurrency(files, CONCURRENCY, async function (file) {
        try {
          var raw = await fetchCaseById(file.name.replace(/\.json$/i, ''));
          return normalizeCase(raw);
        } catch (error) {
          var broken = normalizeCase({ title: file.name.replace(/\.json$/i, '') });
          broken.id = file.name.replace(/\.json$/i, '');
          broken._corrupt = true;
          broken._sha = file.sha;
          broken._path = file.path;
          return broken;
        }
      });
      state.cases = loaded.filter(Boolean);
      renderListChrome();
      renderCaseGrid();
    } catch (error) {
      renderListError(error);
    } finally {
      state.loading = false;
      $('#list-loading').hidden = true;
      renderCaseGrid();
    }
  }

  /* ============ 8. 详情渲染 ============ */

  function fieldBlock(label, value) {
    var block = el('div', { className: 'field-block' });
    block.appendChild(el('h3', { text: label }));
    var text = String(value === undefined || value === null ? '' : value).trim();
    block.appendChild(el('p', {
      className: 'long-text' + (text ? '' : ' empty-value'),
      text: text || '—'
    }));
    return block;
  }

  function detailSection(title, intro) {
    var section = el('section', { className: 'detail-section' });
    section.appendChild(el('h2', { text: title }));
    if (intro) section.appendChild(el('p', { className: 'detail-section-intro', text: intro }));
    return section;
  }

  var SECTION_LABELS = {
    basic: '基础信息', hierarchy: '信息层级', visual: '视觉设计拆解',
    commercial: '商业表达', future: '对未来设计工作的借鉴', source: '来源与原始链接'
  };

  /* 详情页：把某个部分的可选配图追加到该区块末尾 */
  function appendSectionImages(section, caseData, key) {
    var list = (caseData.sectionImages || {})[key] || [];
    if (!list.length) return;
    var wrap = el('div', { className: 'section-gallery' });
    wrap.appendChild(el('p', { className: 'section-gallery-label micro', text: SECTION_LABELS[key] + ' · 配图' }));
    wrap.appendChild(buildGallery(list));
    section.appendChild(wrap);
  }

  function buildGallery(images) {
    var gallery = el('div', { className: 'gallery' });
    (images || []).forEach(function (item) {
      var url = getImageUrl(item);
      var figure = el('figure', { className: 'gallery-item' });
      if (url) {
        var image = el('img', {
          className: 'gallery-img', src: url,
          alt: item.alt || '', loading: 'lazy', decoding: 'async'
        });
        image.addEventListener('error', function () { replaceImageWithFallback(image, url, item.alt || ''); });
        image.addEventListener('click', function () { openLightbox(url, item.alt || ''); });
        figure.appendChild(image);
      } else {
        figure.appendChild(el('div', { className: 'image-fallback', text: '图片暂时无法显示' }));
      }
      if (item.alt) figure.appendChild(el('figcaption', { className: 'caption', text: item.alt }));
      gallery.appendChild(figure);
    });
    return gallery;
  }

  function renderReadView(caseData) {
    var view = $('#view-detail');
    clearNode(view);
    setDocumentMeta(
      detailTitle(caseData.title),
      '拆解' + (caseData.brandName || '该品牌') + '的' + (caseData.designType || '设计作品') +
      '：从信息层级、色彩字体排版到商业表达逐项分析，记下可直接借鉴的做法和需要按品牌规范调整的地方。'
    );
    var notices = el('div', { className: 'notice-stack' });
    view.appendChild(notices);
    consumeFlash(notices);

    var breadcrumb = el('nav', { className: 'breadcrumb', 'aria-label': '面包屑' });
    breadcrumb.appendChild(el('a', { href: '#/', text: '案例列表' }));
    breadcrumb.appendChild(el('span', { className: 'sep', text: '/' }));
    breadcrumb.appendChild(el('span', { className: 'current', text: caseData.title || '未命名案例' }));
    view.appendChild(breadcrumb);

    if ((caseData.images || []).length) {
      var gallerySection = detailSection('设计图', '查看这一案例对应的设计稿，可放大。');
      gallerySection.appendChild(buildGallery(caseData.images));
      view.appendChild(gallerySection);
    }

    var head = el('div', { className: 'detail-head' });
    var headRow = el('div', { className: 'detail-head-row' });
    headRow.appendChild(el('h1', { text: caseData.title || '未命名案例' }));
    var actions = el('div', { className: 'detail-actions' });
    if (canWrite()) {
      var editButton = el('button', { type: 'button', className: 'btn btn-secondary', text: '继续编辑' });
      editButton.appendChild(icon('icon-edit'));
      editButton.addEventListener('click', enterEdit);
      actions.appendChild(editButton);
      var deleteButton = el('button', { type: 'button', className: 'btn btn-danger', text: '删除' });
      deleteButton.appendChild(icon('icon-trash'));
      deleteButton.addEventListener('click', deleteCurrentCase);
      actions.appendChild(deleteButton);
    }
    var sourceUrl = safeUrl(caseData.sourceUrl);
    if (sourceUrl) {
      var sourceButton = el('button', { type: 'button', className: 'btn btn-secondary', text: '打开原始来源' });
      sourceButton.appendChild(icon('icon-external'));
      sourceButton.addEventListener('click', function () { window.open(sourceUrl, '_blank', 'noopener,noreferrer'); });
      actions.appendChild(sourceButton);
    }
    headRow.appendChild(actions);
    head.appendChild(headRow);
    head.appendChild(el('p', {
      className: 'detail-meta micro',
      text: [caseData.brandName, caseData.designType].filter(Boolean).join(' · ') +
        (caseData.updatedAt ? ' · 更新于 ' + formatTime(caseData.updatedAt) : '')
    }));
    view.appendChild(head);

    var basic = detailSection('基础信息');
    var kv = el('dl', { className: 'kv-grid' });
    [
      ['品牌名称', caseData.brandName],
      ['设计类型', caseData.designType],
      ['目标人群', caseData.targetAudience],
      ['使用场景', caseData.usageScenario]
    ].forEach(function (pair) {
      kv.appendChild(el('dt', { text: pair[0] }));
      kv.appendChild(el('dd', { text: String(pair[1] || '').trim() || '—' }));
    });
    basic.appendChild(kv);
    appendSectionImages(basic, caseData, 'basic');
    view.appendChild(basic);

    /* 基础信息已在上方键值区完整呈现，这里只渲染其余四组，避免重复区块 */
    FIELD_GROUPS.slice(1).forEach(function (group) {
      var section = detailSection(group.title, group.intro);
      group.fields.forEach(function (field) {
        section.appendChild(fieldBlock(field.label, getByPath(caseData, field.path)));
      });
      appendSectionImages(section, caseData, group.key);
      view.appendChild(section);
    });

    var sourceSection = detailSection('来源与原始链接');
    if (sourceUrl) {
      sourceSection.appendChild(el('p', {}, [externalLink(sourceUrl, sourceUrl, 'source-link')]));
    } else {
      sourceSection.appendChild(el('p', { className: 'long-text empty-value', text: '—' }));
    }
    appendSectionImages(sourceSection, caseData, 'source');
    view.appendChild(sourceSection);

    view.appendChild(el('div', { className: 'prompt-note', text: caseData.promptNote || '' }));
  }

  function renderDetailEmpty() {
    var view = $('#view-detail');
    clearNode(view);
    var empty = el('div', { className: 'empty-state' }, [
      icon('icon-folder', 'empty-icon'),
      el('h3', { text: MSG.notFoundTitle }),
      el('p', { text: MSG.notFoundBody })
    ]);
    var back = el('button', { type: 'button', className: 'btn btn-primary', text: '返回案例列表' });
    back.addEventListener('click', function () { location.hash = '#/'; });
    empty.appendChild(back);
    view.appendChild(empty);
  }

  function renderDetailError(error) {
    var view = $('#view-detail');
    clearNode(view);
    state.retryFn = function () { renderDetail(state.currentId); };
    var box = el('div', { className: 'notice-stack' });
    showNotice(box, 'error', error.message || MSG.readFailed, [{ label: '重试', name: 'retry' }]);
    view.appendChild(box);
    var back = el('button', { type: 'button', className: 'btn btn-secondary', text: '返回案例列表' });
    back.addEventListener('click', function () { location.hash = '#/'; });
    view.appendChild(back);
  }

  async function renderDetail(id) {
    var view = $('#view-detail');
    clearNode(view);
    view.appendChild(el('p', { className: 'caption', text: '正在读取案例…' }));
    try {
      var raw = await fetchCaseById(id);
      state.currentCase = normalizeCase(raw);
      renderReadView(state.currentCase);
    } catch (error) {
      if (error.code === '404') renderDetailEmpty();
      else renderDetailError(error);
    }
  }

  async function reloadCurrentCase() {
    try {
      var raw = await fetchCaseById(state.currentId);
      state.currentCase = normalizeCase(raw);
      state.editing = false;
      renderReadView(state.currentCase);
    } catch (error) {
      if (error.code === '404') renderDetailEmpty();
      else renderDetailError(error);
    }
  }

  async function enterEdit() {
    if (!canWrite()) {
      var view = $('#view-detail');
      showNotice(view ? view : $('#list-notices'), 'error', MSG.tokenMissing, [{ label: '去设置', name: 'settings' }]);
      return;
    }
    try {
      var raw = await fetchCaseById(state.currentId);
      state.currentCase = normalizeCase(raw);
      state.mode = 'existing';
      state.editing = true;
      renderEditor();
    } catch (error) {
      renderDetailError(error);
    }
  }

  /* ============ 9. 编辑器 ============ */

  function buildField(field, form) {
    var wrap = el('div', { className: 'field' + (field.wide ? ' field--wide' : '') });
    var fieldId = 'f-' + field.path.replace(/\./g, '-');
    var label = el('label', { className: 'field-label', htmlFor: fieldId, text: field.label });
    if (field.required) label.appendChild(el('span', { text: '（必填）' }));
    wrap.appendChild(label);

    var value = getByPath(form, field.path);
    var control;
    if (field.area) {
      control = el('textarea', {
        className: 'input', id: fieldId, rows: 4,
        placeholder: field.placeholder || '', 'data-path': field.path
      });
      control.value = value === undefined || value === null ? '' : String(value);
    } else {
      control = el('input', {
        className: 'input', id: fieldId, type: field.type || 'text',
        value: value === undefined || value === null ? '' : String(value),
        placeholder: field.placeholder || '', 'data-path': field.path, autocomplete: 'off', spellcheck: 'false'
      });
    }
    if (field.required) control.setAttribute('aria-required', 'true');
    if (field.help) {
      var helpId = fieldId + '-help';
      control.setAttribute('aria-describedby', helpId);
    }
    wrap.appendChild(control);
    if (field.help) wrap.appendChild(el('p', { className: 'help', id: helpId, text: field.help }));
    return wrap;
  }

  function makeSection(titleText) {
    var section = el('section', { className: 'form-section' });
    var head = el('div', { className: 'section-head' });
    head.appendChild(el('h2', { text: titleText }));
    var toggle = el('button', {
      type: 'button', className: 'btn-text collapse-btn', 'aria-expanded': 'true', text: '收起'
    });
    toggle.appendChild(icon('icon-chevron-down', 'icon collapse-icon'));
    var body = el('div', { className: 'form-grid form-two-col' });
    toggle.addEventListener('click', function () {
      var collapsed = body.hidden;
      body.hidden = !collapsed;
      toggle.setAttribute('aria-expanded', collapsed ? 'true' : 'false');
      toggle.textContent = collapsed ? '收起' : '展开';
      toggle.appendChild(icon('icon-chevron-down', 'icon collapse-icon'));
    });
    head.appendChild(toggle);
    section.appendChild(head);
    section.appendChild(body);
    return { section: section, body: body };
  }

  function renderImageList(listElement) {
    var list = listElement || $('#image-list');
    if (!list) return;
    clearNode(list);
    (state.form.images || []).forEach(function (item, index) { list.appendChild(buildImageRow(item, index)); });
  }

  function buildImageRow(item, index) {
    var row = el('div', { className: 'image-row', dataset: { imgIndex: String(index) } });
    var url = getImageUrl(item);
    if (url) {
      var preview = el('img', { className: 'image-preview', src: url, alt: '' });
      preview.addEventListener('error', function () {
        var holder = el('div', { className: 'image-preview-empty' }, [icon('icon-image')]);
        if (preview.parentNode) preview.parentNode.replaceChild(holder, preview);
      });
      row.appendChild(preview);
    } else {
      row.appendChild(el('div', { className: 'image-preview-empty' }, [icon('icon-image')]));
    }

    var fields = el('div', { className: 'image-fields' });
    var urlLabel = el('label', { className: 'sr-only', htmlFor: 'img-url-' + index, text: '第 ' + (index + 1) + ' 张设计图的外链地址' });
    var urlInput = el('input', {
      className: 'input', id: 'img-url-' + index, type: 'text',
      value: item.source === 'url' ? item.url : '',
      placeholder: 'https://…', 'data-img-field': 'url', autocomplete: 'off'
    });
    var altLabel = el('label', { className: 'sr-only', htmlFor: 'img-alt-' + index, text: '第 ' + (index + 1) + ' 张设计图的说明' });
    var altInput = el('input', {
      className: 'input', id: 'img-alt-' + index, type: 'text',
      value: item.alt || '', placeholder: '图片说明（alt，可留空）', 'data-img-field': 'alt', autocomplete: 'off'
    });
    fields.appendChild(urlLabel);
    fields.appendChild(urlInput);
    fields.appendChild(altLabel);
    fields.appendChild(altInput);
    row.appendChild(fields);

    var meta = el('div', { className: 'image-meta' });
    var sourceLabel = el('label', { className: 'sr-only', htmlFor: 'img-source-' + index, text: '第 ' + (index + 1) + ' 张设计图的来源方式' });
    var select = el('select', { className: 'input select-input', id: 'img-source-' + index, 'data-img-field': 'source' });
    [['url', '外链地址'], ['repo', '本地图片']].forEach(function (pair) {
      var option = el('option', { value: pair[0], text: pair[1] });
      if (item.source === pair[0]) option.setAttribute('selected', 'selected');
      select.appendChild(option);
    });
    meta.appendChild(sourceLabel);
    meta.appendChild(select);
    row.appendChild(meta);

    var remove = el('button', {
      type: 'button', className: 'icon-btn image-remove',
      'aria-label': '移除第 ' + (index + 1) + ' 张设计图', 'data-img-action': 'remove'
    });
    remove.appendChild(icon('icon-trash'));
    row.appendChild(remove);
    return row;
  }

  function switchRowToUrl() {
    var list = $('#image-list');
    if (!list) return;
    var row = list.querySelector('.image-row');
    if (!row) {
      state.form.images.push({ url: '', source: 'url', alt: '' });
      renderImageList();
      row = list.querySelector('.image-row');
    }
    var index = Number(row.dataset.imgIndex);
    state.form.images[index].source = 'url';
    state.form.images[index].url = '';
    renderImageList();
    var input = $('#img-url-' + index);
    if (input) input.focus();
    var errorBox = $('#image-error');
    if (errorBox) clearNode(errorBox);
  }

  function showImageError(message) {
    var box = $('#image-error');
    if (!box) return;
    clearNode(box);
    var notice = el('div', { className: 'notice notice-error', role: 'alert' }, [icon('icon-alert'), el('div', { className: 'notice-body', text: message })]);
    var actions = el('div', { className: 'notice-actions' });
    var button = el('button', { type: 'button', className: 'btn-text', text: '改用外链' });
    button.addEventListener('click', switchRowToUrl);
    actions.appendChild(button);
    notice.appendChild(actions);
    box.appendChild(notice);
  }

  function handleImageFile(file, index) {
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) { showImageError(MSG.imageTooLarge); return; }
    if (!/^image\//i.test(file.type) && !/\.(png|jpe?g|gif|webp|svg)$/i.test(file.name || '')) {
      showImageError('请选择图片文件（PNG、JPG、GIF、WebP 或 SVG）。');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = String(reader.result || '');
      var comma = dataUrl.indexOf(',');
      var base64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
      if (!base64) { showImageError('图片读取失败，请重试。'); return; }
      var filename = makeAssetName(file.name);
      var relativePath = 'assets/' + filename;
      var item = state.form.images[index];
      item.source = 'repo';
      item.url = relativePath;
      state.pendingUploads = state.pendingUploads.filter(function (asset) { return asset.path !== relativePath; });
      state.pendingUploads.push({ filename: filename, path: relativePath, content: base64 });
      renderImageList();
      scheduleDraftSave();
    };
    reader.onerror = function () { showImageError('图片读取失败，请重试。'); };
    reader.readAsDataURL(file);
  }

  /* ===== 每个部分的可选配图（全部选填，独立于顶部设计图） ===== */

  function showSectionImageError(box, message) {
    var slot = box.querySelector('.section-image-error');
    if (!slot) return;
    clearNode(slot);
    slot.appendChild(el('p', { className: 'inline-error micro', text: message, role: 'alert' }));
  }

  function buildSectionImageRow(item, index) {
    var row = el('div', { className: 'image-row section-image-row', dataset: { secIndex: String(index) } });
    var previewUrl = item._preview || getImageUrl(item);
    if (previewUrl) {
      var preview = el('img', { className: 'image-preview', src: previewUrl, alt: '' });
      preview.addEventListener('error', function () {
        var holder = el('div', { className: 'image-preview-empty' }, [icon('icon-image')]);
        if (preview.parentNode) preview.parentNode.replaceChild(holder, preview);
      });
      row.appendChild(preview);
    } else {
      row.appendChild(el('div', { className: 'image-preview-empty' }, [icon('icon-image')]));
    }

    var fields = el('div', { className: 'image-fields' });
    var urlLabel = el('label', { className: 'sr-only', text: '配图的外链地址' });
    var urlInput = el('input', {
      className: 'input', type: 'text', value: item.source === 'url' ? item.url : '',
      placeholder: item.source === 'repo' ? '本地图片已选择' : 'https://…',
      'data-sec-field': 'url', autocomplete: 'off'
    });
    if (item.source === 'repo') urlInput.disabled = true;
    var altLabel = el('label', { className: 'sr-only', text: '配图说明' });
    var altInput = el('input', {
      className: 'input', type: 'text', value: item.alt || '',
      placeholder: '图片说明（可留空）', 'data-sec-field': 'alt', autocomplete: 'off'
    });
    fields.appendChild(urlLabel);
    fields.appendChild(urlInput);
    fields.appendChild(altLabel);
    fields.appendChild(altInput);
    row.appendChild(fields);

    var remove = el('button', {
      type: 'button', className: 'icon-btn image-remove',
      'aria-label': '移除这张配图', 'data-sec-action': 'remove'
    });
    remove.appendChild(icon('icon-trash'));
    row.appendChild(remove);
    return row;
  }

  function renderSectionImageList(box, key) {
    var list = box.querySelector('.section-image-list');
    if (!list) return;
    clearNode(list);
    var items = sectionImageList(state.form, key);
    items.forEach(function (item, index) { list.appendChild(buildSectionImageRow(item, index)); });
    var empty = box.querySelector('.section-image-empty');
    if (empty) empty.hidden = items.length > 0;
  }

  function handleSectionImageFile(file, box, key, index) {
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) { showSectionImageError(box, MSG.imageTooLarge); return; }
    if (!/^image\//i.test(file.type) && !/\.(png|jpe?g|gif|webp|svg)$/i.test(file.name || '')) {
      showSectionImageError(box, '请选择图片文件（PNG、JPG、GIF、WebP 或 SVG）。');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = String(reader.result || '');
      var comma = dataUrl.indexOf(',');
      var base64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
      if (!base64) { showSectionImageError(box, '图片读取失败，请重试。'); return; }
      var filename = makeAssetName(file.name);
      var relativePath = 'assets/' + filename;
      var item = sectionImageList(state.form, key)[index];
      if (!item) return;
      item.source = 'repo';
      item.url = relativePath;
      item._preview = dataUrl;
      state.pendingUploads = state.pendingUploads.filter(function (asset) { return asset.path !== relativePath; });
      state.pendingUploads.push({ filename: filename, path: relativePath, content: base64 });
      renderSectionImageList(box, key);
      scheduleDraftSave();
    };
    reader.onerror = function () { showSectionImageError(box, '图片读取失败，请重试。'); };
    reader.readAsDataURL(file);
  }

  function buildSectionImageBox(key, label) {
    var box = el('div', { className: 'section-image-box field field--wide', dataset: { secKey: key } });
    var head = el('div', { className: 'section-image-head' });
    head.appendChild(el('span', { className: 'section-image-label', text: (label || '配图') + '（选填）' }));
    var tools = el('div', { className: 'section-image-tools' });

    var addUrl = el('button', { type: 'button', className: 'btn btn-secondary section-image-btn', text: '插入外链图片' });
    addUrl.appendChild(icon('icon-image'));
    addUrl.addEventListener('click', function () {
      sectionImageList(state.form, key).push({ url: '', source: 'url', alt: '' });
      renderSectionImageList(box, key);
      scheduleDraftSave();
      var inputs = box.querySelectorAll('[data-sec-field="url"]:not([disabled])');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });

    var fileInput = el('input', {
      type: 'file', className: 'file-input',
      accept: 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml'
    });
    var pickLabel = el('label', { className: 'btn btn-secondary section-image-btn' }, [icon('icon-upload'), document.createTextNode('插入本地图片'), fileInput]);
    tools.appendChild(addUrl);
    tools.appendChild(pickLabel);
    head.appendChild(tools);
    box.appendChild(head);
    box.appendChild(el('p', { className: 'section-image-hint micro', text: '选填：可为这个部分补充参考图、局部截图或标注图。外链填 http(s) 地址，本地图片 ≤ 2MB。' }));

    box.appendChild(el('p', { className: 'section-image-empty micro', text: '这个部分还没有配图，直接留空也可以。', hidden: true }));
    var list = el('div', { className: 'section-image-list' });
    box.appendChild(list);
    var errorSlot = el('div', { className: 'section-image-error' });
    box.appendChild(errorSlot);

    list.addEventListener('input', function (event) {
      var field = event.target.dataset && event.target.dataset.secField;
      if (!field) return;
      var row = event.target.closest('.section-image-row');
      if (!row) return;
      var item = sectionImageList(state.form, key)[Number(row.dataset.secIndex)];
      if (item) { item[field] = event.target.value; scheduleDraftSave(); }
    });
    list.addEventListener('change', function (event) {
      var field = event.target.dataset && event.target.dataset.secField;
      if (!field) return;
      var row = event.target.closest('.section-image-row');
      if (!row) return;
      var item = sectionImageList(state.form, key)[Number(row.dataset.secIndex)];
      if (item) { item[field] = event.target.value; scheduleDraftSave(); }
    });
    list.addEventListener('click', function (event) {
      var button = event.target.closest('[data-sec-action="remove"]');
      if (!button) return;
      var row = button.closest('.section-image-row');
      var index = Number(row.dataset.secIndex);
      var items = sectionImageList(state.form, key);
      var removed = items[index];
      if (removed && /^assets\//.test(removed.url || '')) {
        state.pendingUploads = state.pendingUploads.filter(function (asset) { return asset.path !== removed.url; });
      }
      items.splice(index, 1);
      renderSectionImageList(box, key);
      scheduleDraftSave();
    });
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      var items = sectionImageList(state.form, key);
      items.push({ url: '', source: 'repo', alt: '' });
      var index = items.length - 1;
      renderSectionImageList(box, key);
      handleSectionImageFile(file, box, key, index);
    });

    renderSectionImageList(box, key);
    return box;
  }

  function buildImageSection() {
    var made = makeSection('图片与来源');
    var body = made.body;
    body.appendChild(el('h3', { text: '设计图（至少 1 张）' }));
    var list = el('div', { className: 'image-list', id: 'image-list' });
    body.appendChild(list);

    var errorBox = el('div', { className: 'notice-stack', id: 'image-error' });
    body.appendChild(errorBox);

    var addUrl = el('button', { type: 'button', className: 'btn btn-secondary', text: '添加外链图片' });
    addUrl.appendChild(icon('icon-link'));
    addUrl.addEventListener('click', function () {
      state.form.images.push({ url: '', source: 'url', alt: '' });
      renderImageList();
      scheduleDraftSave();
      var inputs = list.querySelectorAll('[data-img-field="url"]');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });

    var fileInput = el('input', {
      type: 'file', className: 'file-input', id: 'local-image-input',
      accept: 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml'
    });
    var pickLabel = el('label', { className: 'btn btn-secondary' }, [icon('icon-upload'), document.createTextNode('选择本地图片'), fileInput]);
    var tools = el('div', { className: 'image-tools' }, [addUrl, pickLabel]);
    body.appendChild(tools);
    body.appendChild(el('p', {
      className: 'help', text: '至少 1 张。图片会随案例一起写入你的 GitHub 仓库。单图 ≤ 2MB，超过请改用外链。'
    }));

    var sourceWrap = buildField(SOURCE_FIELD, state.form);
    var promptWrap = buildField(PROMPT_FIELD, state.form);
    body.appendChild(sourceWrap);
    body.appendChild(buildSectionImageBox('source', '来源与原始链接配图'));
    body.appendChild(promptWrap);

    list.addEventListener('input', handleImageInput);
    list.addEventListener('change', handleImageInput);
    list.addEventListener('click', function (event) {
      var button = event.target.closest('[data-img-action="remove"]');
      if (!button) return;
      var row = button.closest('.image-row');
      var index = Number(row.dataset.imgIndex);
      var removed = state.form.images[index];
      if (removed && /^assets\//.test(removed.url || '')) {
        state.pendingUploads = state.pendingUploads.filter(function (asset) { return asset.path !== removed.url; });
      }
      state.form.images.splice(index, 1);
      renderImageList();
      scheduleDraftSave();
    });
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      var index = Math.max(0, state.form.images.length - 1);
      if (!state.form.images.length || state.form.images[index].source !== 'url' || state.form.images[index].url) {
        state.form.images.push({ url: '', source: 'repo', alt: '' });
        index = state.form.images.length - 1;
      }
      handleImageFile(file, index);
      fileInput.value = '';
    });
    renderImageList(list);
    return made.section;
  }

  function handleImageInput(event) {
    var field = event.target.dataset && event.target.dataset.imgField;
    if (!field) return;
    var row = event.target.closest('.image-row');
    if (!row) return;
    var index = Number(row.dataset.imgIndex);
    var item = state.form.images[index];
    if (!item) return;
    if (field === 'source') item.source = event.target.value === 'repo' ? 'repo' : 'url';
    else item[field] = event.target.value;
    scheduleDraftSave();
  }

  function scheduleDraftSave() {
    var marker = $('#draft-marker');
    if (marker) marker.textContent = '正在暂存…';
    window.clearTimeout(scheduleDraftSave.timer);
    scheduleDraftSave.timer = window.setTimeout(function () {
      var key = DRAFT_PREFIX + (state.mode === 'new' ? 'new' : state.currentId);
      /* 剥离 _preview 等内存态（本地图片的 base64 预览不写入草稿，避免撑爆 localStorage） */
      var ok = storageSet(key, JSON.stringify(stripInternal(state.form)));
      if (marker) marker.textContent = ok ? '草稿已暂存' : '草稿暂存失败（浏览器限制）';
    }, 500);
  }

  function clearDraft(id) {
    storageRemove(DRAFT_PREFIX + (id === 'new' ? 'new' : id));
  }

  function validateForm() {
    var errors = [];
    var form = state.form;
    if (!String(form.title || '').trim() || !String(form.brandName || '').trim()) {
      errors.push({ message: MSG.nameRequired, focus: '#f-title' });
    }
    if (!Array.isArray(form.images) || form.images.length < 1) {
      errors.push({ message: MSG.imageRequired, focus: '#image-list' });
    } else {
      form.images.forEach(function (item, index) {
        if (item.source === 'url' && !safeUrl(item.url)) {
          errors.push({ message: '第 ' + (index + 1) + ' 张设计图需要填写完整的 http(s) 外链。', focus: '#image-list' });
        }
        if (item.source === 'repo') {
          var uploaded = state.pendingUploads.some(function (asset) { return asset.path === item.url; });
          if (!/^assets\//i.test(item.url || '') || (!uploaded && state.mode === 'new')) {
            errors.push({ message: '第 ' + (index + 1) + ' 张设计图请选择本地图片。', focus: '#image-list' });
          }
        }
      });
    }
    if (form.sourceUrl && !safeUrl(form.sourceUrl)) {
      errors.push({ message: MSG.urlInvalid, focus: '#f-sourceUrl' });
    }
    /* 配图全部选填；只校验已填写的项，空行直接忽略 */
    SECTION_KEYS.forEach(function (key) {
      (form.sectionImages && form.sectionImages[key] || []).forEach(function (item) {
        if (item.source === 'url') {
          if (String(item.url || '').trim() && !safeUrl(item.url)) {
            errors.push({ message: (SECTION_LABELS[key] || '配图') + '有一张外链图片需要完整的 http(s) 地址。' });
          }
        }
      });
    });
    return errors;
  }

  function setSaving(isSaving) {
    var save = $('#editor-save');
    var cancel = $('#editor-cancel');
    if (save) {
      save.disabled = isSaving;
      save.textContent = isSaving ? MSG.saving : (state.mode === 'new' ? '保存到 GitHub' : '保存修改');
    }
    if (cancel) cancel.disabled = isSaving;
  }

  function buildCasePayload(isNew) {
    var now = new Date().toISOString();
    var form = state.form;
    var payload = {
      id: isNew ? makeId(form.title) : form.id,
      schemaVersion: SCHEMA_VERSION,
      title: String(form.title || '').trim(),
      brandName: String(form.brandName || '').trim(),
      designType: String(form.designType || '').trim(),
      targetAudience: String(form.targetAudience || '').trim(),
      usageScenario: String(form.usageScenario || '').trim(),
      sourceUrl: String(form.sourceUrl || '').trim(),
      images: (form.images || []).map(function (item) {
        return { url: String(item.url || ''), source: item.source === 'repo' ? 'repo' : 'url', alt: String(item.alt || '') };
      }),
      sectionImages: normalizeSectionImages(form.sectionImages),
      infoHierarchy: {
        readingOrder: {
          first: String(form.infoHierarchy.readingOrder.first || ''),
          second: String(form.infoHierarchy.readingOrder.second || ''),
          next: String(form.infoHierarchy.readingOrder.next || '')
        },
        salienceReason: String(form.infoHierarchy.salienceReason || ''),
        infoPriority: {
          mustKnow: String(form.infoHierarchy.infoPriority.mustKnow || ''),
          supplementary: String(form.infoHierarchy.infoPriority.supplementary || ''),
          rationale: String(form.infoHierarchy.infoPriority.rationale || ''),
          clarity: String(form.infoHierarchy.infoPriority.clarity || '')
        }
      },
      visualBreakdown: {
        color: String(form.visualBreakdown.color || ''),
        typography: String(form.visualBreakdown.typography || ''),
        layout: String(form.visualBreakdown.layout || ''),
        imagery: String(form.visualBreakdown.imagery || ''),
        overallStyle: String(form.visualBreakdown.overallStyle || '')
      },
      commercialExpression: {
        strengths: String(form.commercialExpression.strengths || ''),
        weaknesses: String(form.commercialExpression.weaknesses || '')
      },
      futureLearning: {
        practice: String(form.futureLearning.practice || ''),
        practiceUsage: String(form.futureLearning.practiceUsage || ''),
        directReference: String(form.futureLearning.directReference || ''),
        adaptations: String(form.futureLearning.adaptations || '')
      },
      promptNote: String(form.promptNote || ''),
      createdAt: isNew ? now : (form.createdAt || now),
      updatedAt: now
    };
    return { id: payload.id, payload: payload };
  }

  async function saveCurrentCase() {
    if (!canWrite()) {
      showNotice($('#editor-notices'), 'error', MSG.tokenMissing, [{ label: '去设置', name: 'settings' }]);
      return;
    }
    var errors = validateForm();
    if (errors.length) {
      clearNode($('#editor-notices'));
      errors.forEach(function (error) { showNotice($('#editor-notices'), 'error', error.message); });
      var target = $(errors[0].focus);
      if (target) target.focus();
      return;
    }

    var isNew = state.mode === 'new';
    var built = buildCasePayload(isNew);
    var id = built.id;
    var savingNotice = showNotice($('#editor-notices'), 'info', MSG.saving);
    setSaving(true);
    try {
      for (var i = 0; i < state.pendingUploads.length; i += 1) {
        await putAsset(state.pendingUploads[i]);
      }
      if (isNew) {
        try {
          await putCase(id, built.payload, null);
        } catch (error) {
          if (error.code !== '409') throw error;
          var existing = await fetchCaseById(id);
          if (!window.confirm(MSG.overwriteConfirm)) return;
          built.payload.createdAt = existing.createdAt || built.payload.createdAt;
          await putCase(id, built.payload, existing._sha);
        }
      } else {
        await putCase(id, built.payload, state.currentCase._sha);
      }
      clearDraft(id);
      state.pendingUploads = [];
      state.flash = { type: 'success', text: MSG.saved, actions: [] };
      state.editing = false;
      var target = '#/case/' + encodeURIComponent(id);
      /* 编辑态与该详情 URL 相同，直接赋值不会触发 hashchange，需主动重渲染 */
      if (location.hash === target) route();
      else location.hash = target;
    } catch (error) {
      var actions = [];
      if (error.code === '401' || error.code === '403') actions.push({ label: '去设置', name: 'settings' });
      if (error.code === '409') actions.push({ label: '重新载入', name: 'reload' });
      if (error.code === 'NETWORK') actions.push({ label: '重试', name: 'retry' });
      state.retryFn = saveCurrentCase;
      showNotice($('#editor-notices'), 'error', error.message || MSG.saveFailed, actions);
    } finally {
      if (savingNotice && savingNotice.parentNode) savingNotice.parentNode.removeChild(savingNotice);
      setSaving(false);
    }
  }

  async function deleteCurrentCase() {
    if (!canWrite()) return;
    if (!window.confirm(MSG.deleteConfirm)) return;
    try {
      await deleteCase(state.currentId, state.currentCase && state.currentCase._sha);
    } catch (error) {
      if (error.code === '404') { /* 已不存在，视为成功 */ }
      else if (error.code === '409') {
        showNotice($('#view-detail'), 'error', MSG.conflict, [{ label: '重新载入', name: 'reload' }]);
        return;
      } else {
        showNotice($('#view-detail'), 'error', error.message || MSG.saveFailed, [{ label: '重试', name: 'retry' }]);
        state.retryFn = deleteCurrentCase;
        return;
      }
    }
    clearDraft(state.currentId);
    location.hash = '#/';
  }

  function renderEditor() {
    var view = $('#view-detail');
    clearNode(view);

    var form = deepClone(state.currentCase);
    var draftKey = DRAFT_PREFIX + (state.mode === 'new' ? 'new' : state.currentId);
    var restored = false;
    try {
      var rawDraft = storageGet(draftKey);
      if (rawDraft) {
        form = normalizeCase(Object.assign({}, form, JSON.parse(rawDraft)));
        restored = true;
      }
    } catch (error) { restored = false; }
    state.form = form;
    state.pendingUploads = [];
    state.draftRestored = restored;

    var head = el('div', { className: 'editor-head' });
    head.appendChild(el('h1', {
      text: state.mode === 'new' ? '新建案例' : '编辑案例 · ' + (state.currentCase.title || '')
    }));
    head.appendChild(el('span', {
      className: 'draft-marker', id: 'draft-marker', text: restored ? '已恢复上次草稿' : ''
    }));
    view.appendChild(head);
    view.appendChild(el('div', { className: 'notice-stack', id: 'editor-notices' }));

    view.appendChild(buildImageSection());
    FIELD_GROUPS.forEach(function (group) {
      var made = makeSection(group.title);
      if (group.intro) made.body.appendChild(el('p', { className: 'detail-section-intro field--wide', text: group.intro }));
      group.fields.forEach(function (field) { made.body.appendChild(buildField(field, state.form)); });
      made.body.appendChild(buildSectionImageBox(group.key, group.title + '配图'));
      view.appendChild(made.section);
    });

    var actions = el('div', { className: 'sticky-actions' });
    var cancel = el('button', { type: 'button', className: 'btn btn-secondary', id: 'editor-cancel', text: '取消' });
    cancel.addEventListener('click', function () {
      if (state.mode === 'new') location.hash = '#/';
      else { state.editing = false; renderReadView(state.currentCase); }
    });
    var save = el('button', {
      type: 'button', className: 'btn btn-primary', id: 'editor-save',
      text: state.mode === 'new' ? '保存到 GitHub' : '保存修改'
    });
    save.addEventListener('click', saveCurrentCase);
    actions.appendChild(cancel);
    actions.appendChild(save);
    view.appendChild(actions);

    view.addEventListener('input', function (event) {
      var path = event.target.dataset && event.target.dataset.path;
      if (!path) return;
      setByPath(state.form, path, event.target.value);
      scheduleDraftSave();
    });
    window.setTimeout(function () {
      var first = $('#f-title');
      if (first && document.contains(first)) first.focus();
    }, 0);
  }

  /* ============ 10. 设置面板 ============ */

  function openSettings(trigger) {
    var config = getConfig();
    state.lastFocused = trigger || document.activeElement;
    $('#cfg-owner').value = config.owner;
    $('#cfg-repo').value = config.repo;
    $('#cfg-branch').value = config.branch || DEFAULT_BRANCH;
    $('#cfg-token').value = '';
    $('#cfg-token-state').hidden = !config.token;
    $('#btn-disconnect').hidden = !config.token;
    clearNotices($('#settings-notices'));
    $('#settings-overlay').hidden = false;
    window.setTimeout(function () {
      if (!$('#settings-overlay').hidden) $('#cfg-token').focus();
    }, 0);
  }

  function closeSettings() {
    $('#settings-overlay').hidden = true;
    $('#cfg-token').value = '';
    if (state.lastFocused && document.contains(state.lastFocused)) state.lastFocused.focus();
    state.lastFocused = null;
  }

  function submitSettings(event) {
    event.preventDefault();
    var owner = $('#cfg-owner').value.trim();
    var repo = $('#cfg-repo').value.trim();
    var branch = $('#cfg-branch').value.trim() || DEFAULT_BRANCH;
    var token = $('#cfg-token').value;
    if (!owner || !repo) {
      showNotice($('#settings-notices'), 'error', MSG.configRequired);
      (owner ? $('#cfg-repo') : $('#cfg-owner')).focus();
      return;
    }
    saveConfig({ owner: owner, repo: repo, branch: branch, token: token || getConfig().token });
    closeSettings();
    route();
  }

  function disconnect() {
    if (!window.confirm(MSG.disconnectConfirm)) return;
    storageRemove(TOKEN_KEY);
    state.lastFocused = $('#btn-settings');
    closeSettings();
    refreshWriteControls();
    route();
  }

  /* ============ 11. 图片放大预览 ============ */

  function openLightbox(url, alt) {
    state.lastLightboxFocus = document.activeElement;
    var image = $('#lightbox-img');
    image.src = url;
    image.alt = alt || '';
    $('#lightbox').hidden = false;
    $('#lightbox-close').focus();
  }

  function closeLightbox() {
    $('#lightbox').hidden = true;
    $('#lightbox-img').removeAttribute('src');
    if (state.lastLightboxFocus && document.contains(state.lastLightboxFocus)) state.lastLightboxFocus.focus();
    state.lastLightboxFocus = null;
  }

  /* ============ 12. 启动与事件绑定 ============ */

  function bindEvents() {
    function bindNewButton(selector) {
      var button = $(selector);
      if (button) button.addEventListener('click', function () { location.hash = '#/case/new'; });
    }
    bindNewButton('#btn-new');
    bindNewButton('#btn-hero-new');
    bindNewButton('#btn-empty-new');

    $('#btn-settings').addEventListener('click', function () { openSettings(this); });
    $('#btn-hero-connect').addEventListener('click', function () { openSettings(this); });
    $('#settings-close').addEventListener('click', closeSettings);
    $('#settings-cancel').addEventListener('click', closeSettings);
    $('#btn-disconnect').addEventListener('click', disconnect);
    $('#settings-form').addEventListener('submit', submitSettings);
    $('#settings-overlay').addEventListener('click', function (event) {
      if (event.target === this) closeSettings();
    });

    var searchInput = $('#search-input');
    var searchClear = $('#search-clear');
    searchInput.addEventListener('input', function () {
      state.query = searchInput.value;
      searchClear.hidden = !searchInput.value;
      renderCaseGrid();
    });
    searchClear.addEventListener('click', function () {
      searchInput.value = '';
      state.query = '';
      searchClear.hidden = true;
      renderCaseGrid();
      searchInput.focus();
    });
    $('#btn-search-toggle').addEventListener('click', function () {
      var opening = !document.body.classList.contains('search-open');
      document.body.classList.toggle('search-open', opening);
      this.setAttribute('aria-expanded', opening ? 'true' : 'false');
      $('#toolbar-search').classList.toggle('is-open', opening);
      if (opening) searchInput.focus();
      else { searchInput.value = ''; state.query = ''; searchClear.hidden = true; renderCaseGrid(); }
    });
    $('#sort-select').addEventListener('change', function () {
      state.sort = this.value;
      if (state.channel !== 'all') {
        state.channel = 'all';
        buildChannelTabs();
        applyChannelCopy();
      }
      renderCaseGrid();
    });

    $('#lightbox-close').addEventListener('click', closeLightbox);
    $('#lightbox').addEventListener('click', function (event) {
      if (event.target === this) closeLightbox();
    });

    document.addEventListener('keydown', function (event) {
      var settings = $('#settings-overlay');
      var lightbox = $('#lightbox');
      if (!lightbox.hidden) {
        if (event.key === 'Escape') { event.preventDefault(); closeLightbox(); }
        else if (event.key === 'Tab') trapTab(event, lightbox);
        return;
      }
      if (!settings.hidden) {
        if (event.key === 'Escape') { event.preventDefault(); closeSettings(); }
        else if (event.key === 'Tab') trapTab(event, settings.querySelector('.panel'));
      }
    });

    window.addEventListener('hashchange', route);
  }

  function utf8SelfTest() {
    try {
      var sample = '中文往返测试 · 设计案例';
      state.encodingOk = decodeUtf8Base64(encodeUtf8Base64(sample)) === sample;
    } catch (error) {
      state.encodingOk = false;
    }
    return state.encodingOk;
  }

  function init() {
    utf8SelfTest();
    var justConnected = consumeConnectHash();
    bindEvents();
    route();
    if (justConnected) {
      state.flash = { type: 'success', text: '连接成功！这台设备以后会自动连接 GitHub，不用再重新设置。' };
      consumeFlash($('#list-notices'));
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
