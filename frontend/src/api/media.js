// 原型模式：所有接口在前端本地模拟，不发起真实后端请求。
// 返回结构与后端一致：{ code: 0, message, data }。
import dayjs from 'dayjs';
import { mockOk, mockDb } from '../mock/data';

const clone = (v) => JSON.parse(JSON.stringify(v));

// 巨量账户授权域（原型模拟）
export const mediaApi = {
  async startAuth() {
    // 原型：不跳转真实 OAuth，返回模拟授权链接占位
    return mockOk({ auth_url: '#', state: 'mock-state-0001' });
  },
  async accounts() {
    return mockOk({ list: clone(mockDb.accounts), total: mockDb.accounts.length });
  },
  async douyinAccounts() {
    return mockOk({ list: clone(mockDb.douyinAccounts), total: mockDb.douyinAccounts.length });
  },
  async bind(payload) {
    return mockOk({ ok: true, account: payload });
  },
  async unbind(id) {
    return mockOk({ ok: true, id });
  },
};

// 素材资产域
export const assetApi = {
  async list(params = {}) {
    let list = clone(mockDb.assets);
    if (params.type) list = list.filter((a) => a.type === params.type);
    const page = params.page || 1;
    const pageSize = params.page_size || 20;
    return mockOk({ list: list.slice((page - 1) * pageSize, page * pageSize), total: list.length });
  },
  async upload(formData) {
    return mockOk({ id: Date.now(), type: formData.get('type'), title: formData.get('title') || '未命名素材' });
  },
  async register(payload) {
    return mockOk({ id: Date.now(), ...payload });
  },
  async remove(id) {
    return mockOk({ ok: true, id });
  },
  // 素材/资产分类清单：kind 对应不同 mock 集合
  async byKind(kind) {
    const map = {
      copywrite: mockDb.copywrites,
      deep_link: mockDb.deepLinks,
      component: mockDb.adComponents,
      comment: mockDb.commentMgmt,
      audience: mockDb.audiencePackages,
      orientation: mockDb.orientationPackages,
      monitor: mockDb.monitorActivities,
      event: mockDb.eventAssets,
      landing_page: mockDb.landingPages,
      asset_group: mockDb.assetGroups,
      product: mockDb.products,
      app: mockDb.apps,
      mini_game: mockDb.miniGames,
      drama_link: mockDb.dramaLinks,
      csj_package: mockDb.csjPackages,
      interactive: mockDb.interactiveMaterials,
      anchor: mockDb.anchors,
      album: mockDb.albums,
    };
    return mockOk({ list: clone(map[kind] || []) });
  },
  // 资产组抽屉用到的辅助清单
  async miniComponents() {
    return mockOk({ list: clone(mockDb.miniComponents) });
  },
  async productLibraries() {
    return mockOk({ list: clone(mockDb.productLibraries) });
  },
  async miniLinks() {
    return mockOk({ list: clone(mockDb.miniLinks) });
  },
  async siteTemplates() {
    return mockOk({ list: clone(mockDb.siteTemplates) });
  },
  async importTasks() {
    return mockOk({ list: clone(mockDb.importTasks) });
  },
};

// 批量搭建域
export const buildApi = {
  async preview(plan) {
    // 本地模拟组合预览：与 PRD 7.4 的 G/P/M/N/E 口径一致，不再按素材笛卡尔积估算。
    const groups = Math.max(1, (plan.materials?.creative_groups || []).length);
    const packs = Math.max(1, (plan.ad?.title_packs || []).length);
    const accounts = plan.account_ids || [];
    const projectsPerAccount = Math.max(1, Number(plan.projects_per_account) || 1);
    const adsPerProject = Math.max(1, Number(plan.ads_per_project) || 1);
    const adsLimitPerProject = Math.max(1, Number(plan.ads_limit_per_project) || 1);
    const existingByAccount = new Map();
    (plan.existing_projects || []).forEach((x) => {
      const key = String(x.account_id);
      existingByAccount.set(key, (existingByAccount.get(key) || 0) + 1);
    });

    const countForAccount = (accountId) => {
      const existingCount = existingByAccount.get(String(accountId)) || 0;
      const isExist = plan.create_mode === 'EXIST' && existingCount > 0;
      let projects = 0;
      let ads = 0;
      if (isExist) {
        projects = existingCount;
        if (plan.ad_rule === 'BY_CREATIVE') ads = groups * existingCount;
        else if (plan.ad_rule === 'BY_CREATIVE_TITLE') ads = groups * packs * existingCount;
        else if (plan.ad_rule === 'BY_PROJECT_CREATIVE') ads = groups * existingCount;
        else if (plan.ad_rule === 'BY_COUNT') ads = existingCount * adsPerProject;
        else ads = groups * existingCount;
      } else {
        if (plan.ad_rule === 'BY_CREATIVE') ads = groups;
        else if (plan.ad_rule === 'BY_CREATIVE_TITLE') ads = groups * packs;
        else if (plan.ad_rule === 'BY_PROJECT_CREATIVE') ads = groups * projectsPerAccount;
        else if (plan.ad_rule === 'BY_COUNT') ads = projectsPerAccount * adsPerProject;
        else ads = groups;

        if (plan.project_rule === 'BY_TOTAL') projects = ads ? Math.ceil(ads / adsLimitPerProject) : 0;
        else if (plan.project_rule === 'BY_CREATIVE') projects = groups;
        else if (plan.project_rule === 'BY_TITLE') projects = packs;
        else if (plan.project_rule === 'BY_COUNT') projects = projectsPerAccount;
        else projects = groups;

        if (plan.ad_rule === 'BY_COUNT') ads = projects * adsPerProject;
      }
      return { projects, ads };
    };

    const accountStats = (accounts.length ? accounts : ['']).map((id) => {
      const { projects, ads } = countForAccount(id);
      return { id, projects, ads };
    });
    const total = accountStats.reduce((sum, a) => sum + a.ads, 0);
    const totalProjects = accountStats.reduce((sum, a) => sum + a.projects, 0);
    const precheck = [
      { level: 'ok', item: '授权', message: '所选账户在原型中均视为已授权' },
      { level: accounts.length ? 'ok' : 'error', item: '账户', message: accounts.length ? `已选 ${accounts.length} 个账户` : '未选择账户' },
      { level: (plan.materials?.creative_groups || []).length ? 'ok' : 'error', item: '创意素材', message: (plan.materials?.creative_groups || []).length ? `已选 ${groups} 个创意组` : '未选择素材' },
      { level: (plan.ad?.title_packs || []).length ? 'ok' : 'error', item: '标题包', message: (plan.ad?.title_packs || []).length ? `已选 ${packs} 个标题包` : '未选择标题包' },
      { level: 'ok', item: '预算出价', message: '原型预检通过，未连接真实账户校验' },
    ];
    // PRD 7.4：预览最多保留前 5000 条，超出部分不进入前端
    const combinations = Array.from({ length: Math.min(total, 5000) }, (_, i) => ({
      name: `${plan.ad?.name_template || '{date}_{title}'}`.replace('{date}', '1112').replace('{time}', '1200').replace('{index}', `${i + 1}`),
    }));
    /* 线上预览区结构：账户 → 项目 → 广告 */
    const projectInfo = {
      name: plan.project?.name || '新建项目',
      budget: plan.project?.budget ?? 9999999,
      bid: plan.project?.bid ?? 39,
      deep_bid: '无',
      callback: '应用API回传',
      goal: '激活-无',
      link_group: 'YG9EX-安卓-短剧-单激活-50户',
      related_product: '江先生，别太野',
      asset_name: '红果免费短剧',
      conversion: '激活-无',
      ad_position: '通投智选',
      targeting: plan.targeting_name || '定向包名称：红果短剧-定向',
      assets: '落地页1：https://ugh5.cn/ug/app/armor/dynamich5/csr/CC3I6KpRUM?page_id=914f51b1-e4b9-11f1-a072-e89e49dfda7d_8662&hide_web_button=1&template_id=wJ375jJEpV'
        + ' 抖音号：0个抖音号 原生锚点：无 创意组件：无 产品名称：红果免费短剧 试玩落地页：无',
    };
    const accountList = accountStats.map((a) => ({
      id: a.id,
      projects: a.projects,
      groups: groups,
      ads: a.ads,
      project: projectInfo,
      ads_detail: Array.from({ length: Math.min(a.ads, 20) }, (_, i) => ({
        name: `YG9EX-and-纯短剧-江先生，别太野-16-7647494655688313880-央广-<广告创建日期>${i + 1}`,
        materials: `已选：${groups}个创意组`,
        title_pack: '红果',
        assets: projectInfo.assets,
        status: '待提交',
      })),
    }));
    const adCount = total;
    return mockOk({
      total: adCount,
      truncated: adCount > 5000,
      warnings: [],
      precheck,
      combinations,
      accounts: accountList,
      stats: {
        project_count: totalProjects,
        ad_count: adCount,
        selected_project: `${totalProjects}/200`,
        new_ad_count: `${adCount}/500`,
        ad_quota: `${adCount}/40`,
      },
    });
  },
  async submit(payload) {
    const total = payload?.plan ? (payload.plan.account_ids?.length || 1) * 12 : 12;
    return mockOk({ task_id: Date.now(), task_no: `BT${Date.now()}`, total, succeeded: 0, failed: 0, status: 'QUEUED' });
  },
  async tasks(params = {}) {
    let list = clone(mockDb.tasks);
    if (params.status) list = list.filter((t) => t.status === params.status);
    const page = params.page || 1;
    const pageSize = params.page_size || 20;
    return mockOk({ list: list.slice((page - 1) * pageSize, page * pageSize), total: list.length });
  },
  async taskDetail(id) {
    return mockOk({ items: clone(mockDb.taskItems[id] || []) });
  },
  async cancelTask(id) {
    return mockOk({ ok: true, id });
  },
  async retryItem(id) {
    return mockOk({ ok: true, id });
  },
  async templates() {
    return mockOk({ list: [] });
  },
  async saveTemplate(payload) {
    return mockOk({ id: Date.now(), ...payload });
  },
  async templateDetail(id) {
    return mockOk({ id, content: {} });
  },
  async plans(params = {}) {
    let list = clone(mockDb.plans);
    if (params.status) list = list.filter((p) => p.status === params.status);
    return mockOk({ list, total: list.length });
  },
  async projects(params = {}) {
    let list = clone(mockDb.projects);
    if (params.status) list = list.filter((p) => p.status === params.status);
    if (params.media) list = list.filter((p) => (p.media || 'upgrade') === params.media);
    return mockOk({ list, total: list.length });
  },
  async ads(params = {}) {
    let list = clone(mockDb.ads);
    if (params.status) list = list.filter((a) => a.status === params.status);
    return mockOk({ list, total: list.length });
  },
};

// 托管方案域（原型模拟）
export const autoApi = {
  async list(params = {}) {
    let list = clone(mockDb.autoPlans);
    if (params.status) list = list.filter((a) => a.status === params.status);
    return mockOk({ list, total: list.length });
  },
  async save(payload) {
    return mockOk({ id: Date.now(), ...payload });
  },
};

// 铺剧助手域（原型模拟）
export const dramaApi = {
  async list(params = {}) {
    let list = clone(mockDb.dramaRules);
    if (params.status) list = list.filter((d) => d.status === params.status);
    return mockOk({ list, total: list.length });
  },
  async saveRule(payload) {
    return mockOk({ id: Date.now(), ...payload });
  },
};

// 运营域
export const operationApi = {
  async batchStatus(payload) {
    return mockOk({ succeeded: payload.plan_ids || [], failed: [] });
  },
  async quota(params = {}) {
    return mockOk({
      advertiser_id: params.account_id || mockDb.accounts[0].advertiser_id,
      used_quota: 128,
      sum_quota: 500,
      max_cost: 200000,
      in_learning: true,
    });
  },
};

// 用户域（原型模拟）
export const userApi = {
  async list(params = {}) {
    const page = params.page || 1;
    const pageSize = params.page_size || 10;
    const list = clone(mockDb.users);
    return mockOk({ list: list.slice((page - 1) * pageSize, page * pageSize), total: list.length });
  },
  async create(payload) {
    return mockOk({ id: Date.now(), ...payload });
  },
};

// 报表域
export const reportApi = {  async accountSummary() {
    const rows = clone(mockDb.reportRows);
    const totals = rows.reduce(
      (acc, r) => ({
        stat_cost: +(acc.stat_cost + r.stat_cost).toFixed(2),
        show_cnt: acc.show_cnt + r.show_cnt,
        click_cnt: acc.click_cnt + r.click_cnt,
        convert_cnt: acc.convert_cnt + r.convert_cnt,
      }),
      { stat_cost: 0, show_cnt: 0, click_cnt: 0, convert_cnt: 0 }
    );
    return mockOk({ rows, totals });
  },
  async materialRanking() {
    return mockOk({ rows: clone(mockDb.ranking) });
  },
  async dimensionReport(dim) {
    const map = {
      project: mockDb.projectReportRows,
      ad: mockDb.adReportRows,
      material: mockDb.materialReportRows,
      component: mockDb.componentReportRows,
    };
    const rows = clone(map[dim] || mockDb.reportRows);
    const totals = rows.reduce(
      (acc, r) => ({
        stat_cost: +(acc.stat_cost + (r.stat_cost || 0)).toFixed(2),
        show_cnt: acc.show_cnt + (r.show_cnt || 0),
        click_cnt: acc.click_cnt + (r.click_cnt || 0),
        convert_cnt: acc.convert_cnt + (r.convert_cnt || 0),
      }),
      { stat_cost: 0, show_cnt: 0, click_cnt: 0, convert_cnt: 0 }
    );
    return mockOk({ rows, totals });
  },
  async createAsyncTask(payload) {
    return mockOk({ task_id: `RPT${Date.now()}`, task_status: 'CREATED', task_name: payload.task_name });
  },
  async pollAsyncTask() {
    return mockOk({ task_status: 'SUCCESS', rows: clone(mockDb.reportRows) });
  },
  async snapshots() {
    return mockOk({ list: [] });
  },
};

// ---------- 首页看板域（原型模拟） ----------
const { dashMediaList, dashMediaBase, dashCompare, dashHourly, dashDaily7, dashDaily7Prev, dashProjectList, dashOptimizerList, dashEditorList } = mockDb.dashboard;

// 看板指标定义：good 表示「上涨为正向」，用于环比箭头的着色
const DASH_METRICS = [
  { key: 'cost', label: '消耗(元)', short: '消耗', digits: 2, good: 'up', tone: 'green' },
  { key: 'show', label: '展示数', short: '展示数', digits: 0, good: 'up', tone: 'cream' },
  { key: 'cpm', label: '千次展示均价(CPM)(元)', short: 'CPM', digits: 2, good: 'down', tone: 'blue' },
  { key: 'convert', label: '转化数', short: '转化数', digits: 0, good: 'up', tone: 'blue' },
  { key: 'convertCost', label: '转化成本(元)', short: '转化成本', digits: 2, good: 'down', tone: 'blue' },
  { key: 'rate', label: '转化率', short: '转化率', digits: 2, good: 'up', tone: 'blue', suffix: '%' },
];

const DASH_ALL_COST = dashMediaList.reduce((s, m) => s + dashMediaBase[m.key].cost, 0);
// 配色与参考系统一致：蓝 / 绿 / 黄 / 红 / 紫 / 青
const DASH_COLORS = ['#6098FC', '#4BCB76', '#F2D84A', '#ED6D7D', '#A157E1', '#6DEFD8'];

function dashBaseOf(media) {
  if (!media || media === 'all') {
    return dashMediaList.reduce(
      (acc, m) => {
        const b = dashMediaBase[m.key];
        acc.cost += b.cost; acc.show += b.show; acc.click += b.click; acc.convert += b.convert;
        return acc;
      },
      { cost: 0, show: 0, click: 0, convert: 0 }
    );
  }
  return dashMediaBase[media] || { cost: 0, show: 0, click: 0, convert: 0 };
}

function dashMetricsOf(base) {
  const { cost, show, click, convert } = base;
  return {
    cost: +cost.toFixed(2),
    show,
    cpm: show ? +(cost / show * 1000).toFixed(2) : 0,
    convert,
    convertCost: convert ? +(cost / convert).toFixed(2) : 0,
    rate: click ? +(convert / click * 100).toFixed(2) : 0,
  };
}

// 等比缩放到目标合计（保证曲线合计与概览口径一致）
function dashScaleTo(values, total) {
  const sum = values.reduce((s, v) => s + v, 0);
  if (!sum) return values.map(() => 0);
  const k = total / sum;
  return values.map((v) => +(v * k).toFixed(2));
}

function dashHourLabels(dateStr) {
  return Array.from({ length: 24 }, (_, h) => `${dateStr} ${String(h).padStart(2, '0')}:00:00`);
}

function dashRangeLabel(dateStr) {
  return `${dateStr} 00:00:00 ~ 23:00:00`;
}

// 查询周期 → 本期 / 上期日期范围（口径与首页各分布卡片的周期选项一致）
// hourly=true 表示单日（今天 / 昨天），趋势按小时展示；其余按天展示
// 上期默认是本期整体往前平移相同天数；「本月 / 上月」按自然月对齐
function dashPeriodRange(date) {
  const today = dayjs().startOf('day');
  const range = (start, end, prevStart, prevEnd) => {
    const days = end.diff(start, 'day') + 1;
    return {
      start,
      end,
      days,
      hourly: false,
      prevStart: prevStart || start.subtract(days, 'day'),
      prevEnd: prevEnd || end.subtract(days, 'day'),
    };
  };
  // 周一为一周起点
  const monday = today.subtract((today.day() + 6) % 7, 'day');
  if (date === 'yesterday') {
    const d = today.subtract(1, 'day');
    return { start: d, end: d, days: 1, hourly: true, prevStart: d.subtract(1, 'day'), prevEnd: d.subtract(1, 'day') };
  }
  if (date === 'past7') return range(today.subtract(7, 'day'), today.subtract(1, 'day'));
  if (date === 'past30') return range(today.subtract(30, 'day'), today.subtract(1, 'day'));
  if (date === 'thisWeek') return range(monday, today);
  if (date === 'lastWeek') return range(monday.subtract(7, 'day'), monday.subtract(1, 'day'));
  if (date === 'thisMonth') {
    // 上期 = 上月同期（1 号起同样天数，上月天数不足时截到月末）
    const start = today.startOf('month');
    const prevStart = start.subtract(1, 'month');
    const prevEnd = prevStart.add(today.date() - 1, 'day');
    return range(start, today, prevStart, prevEnd.isAfter(prevStart.endOf('month')) ? prevStart.endOf('month') : prevEnd);
  }
  if (date === 'lastMonth') {
    const start = today.startOf('month').subtract(1, 'month');
    const prevStart = start.subtract(1, 'month');
    return range(start, start.endOf('month'), prevStart, prevStart.endOf('month'));
  }
  const y = today.subtract(1, 'day');
  return { start: today, end: today, days: 1, hourly: true, prevStart: y, prevEnd: y }; // 今天
}

// 字符串哈希 → [0,1) 的确定性伪随机，保证同一天每次刷新取值一致
function dashHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

// 日粒度消耗：近 14 天用固定值，更早的日期按日期哈希生成（38,000 ~ 64,000）
function dashDailyCost(d) {
  const daysAgo = dayjs().startOf('day').diff(d.startOf('day'), 'day');
  const idx = 13 - daysAgo;
  if (idx >= 0) return [...dashDaily7Prev, ...dashDaily7][idx];
  return Math.round(38000 + dashHash(d.format('YYYY-MM-DD')) * 26000);
}

function dashDaysBetween(start, end) {
  const n = end.diff(start, 'day') + 1;
  return Array.from({ length: n }, (_, i) => start.add(i, 'day'));
}

// 单日小时曲线：今天按概览口径等比缩放，昨天 / 前天用固定值
function dashHourlyOf(d) {
  const today = dayjs().startOf('day');
  if (d.isSame(today)) return dashScaleTo(dashHourly.today, DASH_ALL_COST);
  if (d.isSame(today.subtract(1, 'day'))) return dashHourly.yesterday;
  return dashHourly.dayBefore;
}

function dashProjectFactor(projectId) {
  if (!projectId || projectId === 'all') return 1;
  const p = mockDb.projects.find((x) => String(x.id) === String(projectId));
  if (!p) return 1;
  const total = mockDb.projects
    .filter((x) => !x.media)
    .reduce((s, x) => s + (x.stat_cost || 0), 0);
  return total ? (p.stat_cost || 0) / total : 1;
}

// 指标换算系数：把消耗口径折算成展示数 / 转化数等
function dashMetricRatio(metric) {
  const m = dashMetricsOf(dashBaseOf('all'));
  if (!metric || metric === 'cost' || !m.cost) return 1;
  return m[metric] / m.cost;
}

// 项目分布周期系数：以「上周」（7 天）为基线，按各周期覆盖天数折算
function dashProjectPeriodFactor(date) {
  return dashPeriodDays(date) / 7;
}

// 各周期覆盖的天数（分布类卡片按周期折算用）
function dashPeriodDays(date) {
  return dashPeriodRange(date).days;
}

// 金额保留 2 位小数，计数类指标取整
function dashDigits(metric) {
  return metric === 'cost' ? 2 : 0;
}

function dashDist(items, metricKey) {
  const total = items.reduce((s, it) => s + it.value, 0);
  const digits = dashDigits(metricKey);
  return {
    total: +total.toFixed(digits),
    digits,
    items: items.map((it, i) => ({
      ...it,
      color: DASH_COLORS[i % DASH_COLORS.length],
      pct: total ? (it.value / total) * 100 : 0,
    })),
  };
}

export const dashboardApi = {
  // 看板整体数据（概览 + 趋势 + 项目分布 + 媒体分布）
  async load(params = {}) {
    const {
      media = 'all',
      date = 'today',
      overviewDate = date,
      metric = 'cost',
      project = 'all',
      projectDate = 'lastWeek',
      mediaDate = 'today',
    } = params;
    const base = dashBaseOf(media);
    const cmp = dashCompare[media] || dashCompare.all;
    // 概览与趋势的查询日期互相独立：概览用 overviewDate，趋势用 date
    const overviewPeriod = dashPeriodRange(overviewDate);
    const period = dashPeriodRange(date);

    // 概览指标（含环比 / 同时段环比，mock 固定值）：
    // 计数类指标（消耗 / 展示 / 点击 / 转化）按周期天数累加，比率类（CPM / 转化成本 / 转化率）不随天数变化
    const m = dashMetricsOf({
      cost: base.cost * overviewPeriod.days,
      show: base.show * overviewPeriod.days,
      click: base.click * overviewPeriod.days,
      convert: base.convert * overviewPeriod.days,
    });
    const overview = DASH_METRICS.map((def) => ({
      ...def,
      value: m[def.key],
      mom: cmp[def.key].mom,
      same: cmp[def.key].same,
    }));

    // 趋势：本期 vs 上期（范围见 dashPeriodRange）
    const mediaFactor = media === 'all' || !dashMediaBase[media] ? 1 : dashMediaBase[media].cost / DASH_ALL_COST;
    const baseMetrics = dashMetricsOf(base);
    const metricFactor = metric === 'cost' || !baseMetrics.cost ? 1 : baseMetrics[metric] / baseMetrics.cost;
    const projectFactor = dashProjectFactor(project);
    const seriesFactor = mediaFactor * projectFactor * metricFactor;

    let curLabels = [];
    let prevLabels = [];
    let curName = '';
    let prevName = '';
    let curRaw = [];
    let prevRaw = [];
    if (period.hourly) {
      const curDate = period.start;
      const prevDate = period.prevStart;
      curLabels = dashHourLabels(curDate.format('YYYY-MM-DD'));
      prevLabels = dashHourLabels(prevDate.format('YYYY-MM-DD'));
      curName = dashRangeLabel(curDate.format('YYYY-MM-DD'));
      prevName = dashRangeLabel(prevDate.format('YYYY-MM-DD'));
      curRaw = dashHourlyOf(curDate);
      prevRaw = dashHourlyOf(prevDate);
    } else {
      const curDays = dashDaysBetween(period.start, period.end);
      const prevDays = dashDaysBetween(period.prevStart, period.prevEnd);
      curLabels = curDays.map((d) => d.format('MM-DD'));
      prevLabels = prevDays.map((d) => d.format('MM-DD'));
      curName = `${period.start.format('YYYY-MM-DD')} ~ ${period.end.format('YYYY-MM-DD')}`;
      prevName = `${prevDays[0].format('YYYY-MM-DD')} ~ ${prevDays[prevDays.length - 1].format('YYYY-MM-DD')}`;
      // 本期等比缩放，使曲线合计等于「全部媒体」该周期的消耗口径
      curRaw = dashScaleTo(curDays.map(dashDailyCost), DASH_ALL_COST * period.days);
      prevRaw = prevDays.map(dashDailyCost);
    }

    const curData = curRaw.map((v) => +(v * seriesFactor).toFixed(2));
    const prevData = prevRaw.map((v) => +(v * seriesFactor).toFixed(2));
    const trendMax = Math.max(...curData, ...prevData, 0);

    // 项目分布（mock 项目口径：未知项目 / 知乎小说 / soul / 百度文库）
    const projectDistFactor = dashProjectPeriodFactor(projectDate) * dashMetricRatio(metric);
    const projectDist = dashDist(
      dashProjectList.map((p2) => ({
        name: p2.name,
        value: +(p2.cost * projectDistFactor).toFixed(2),
      })),
      metric
    );

    // 媒体分布（按媒体拆分该指标，基线为「今天」口径，按周期天数折算）
    const mediaPeriod = dashPeriodDays(mediaDate);
    const mediaDist = dashDist(
      dashMediaList.map((mm) => ({
        name: mm.label,
        value: +((dashMetricsOf(dashMediaBase[mm.key] || {})[metric] || 0) * mediaPeriod).toFixed(2),
      })),
      metric
    );

    return mockOk({
      overview,
      trend: {
        curLabels,
        prevLabels,
        curName,
        prevName,
        max: trendMax,
        metric,
        series: [
          { key: 'prev', name: prevName, data: prevData },
          { key: 'cur', name: curName, data: curData },
        ],
      },
      projectDist,
      mediaDist,
      mediaOptions: [{ key: 'all', label: '全部媒体' }, ...dashMediaList],
      projectOptions: [
        { key: 'all', label: '全部项目' },
        ...mockDb.projects.filter((p2) => !p2.media).map((p2) => ({ key: String(p2.id), label: p2.name })),
      ],
      metricOptions: DASH_METRICS.map((d) => ({ key: d.key, label: d.short || d.label })),
    });
  },

  // 分布类看板：type=optimizer|editor|project|media
  // R110：首页「项目分布」「媒体分布」是两个独立板块，指标/日期各自独立，
  //      所以这里拆成两个 type 单独取数（原来 load() 用同一个 metric 算两个分布，会联动）。
  async distribution(params = {}) {
    const { type = 'optimizer', metric = 'cost', date = 'yesterday' } = params;
    // 基线均为「昨天」（1 天）口径，按所选周期覆盖天数折算
    const period = dashPeriodDays(date);
    if (type === 'editor') {
      const items = dashEditorList.map((it) => ({
        name: it.name,
        value: +(it[metric] * period).toFixed(2),
      }));
      return mockOk(dashDist(items, metric));
    }
    if (type === 'project') {
      const factor = dashProjectPeriodFactor(date) * dashMetricRatio(metric);
      const items = dashProjectList.map((p2) => ({
        name: p2.name,
        value: +(p2.cost * factor).toFixed(2),
      }));
      return mockOk(dashDist(items, metric));
    }
    if (type === 'media') {
      const items = dashMediaList.map((mm) => ({
        name: mm.label,
        value: +((dashMetricsOf(dashMediaBase[mm.key] || {})[metric] || 0) * period).toFixed(2),
      }));
      return mockOk(dashDist(items, metric));
    }
    const ratio = dashMetricRatio(metric);
    const items = dashOptimizerList.map((o) => ({
      name: o.name,
      value: +(o.cost * period * ratio).toFixed(2),
    }));
    return mockOk(dashDist(items, metric));
  },
};

