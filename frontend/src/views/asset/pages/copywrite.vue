<template>
  <div class="cw-page">
    <!-- ① 页面标题（智投资产页统一标题条） -->
    <div class="asset-title-bar cw-title-bar">
      <span class="asset-title">文案库</span>
    </div>

    <!-- ② 二级页签（线上：标题库 / 标题包 / 文本换词） -->
    <div class="asset-sub-tabs cw-tabs">
      <div
        v-for="t in TABS"
        :key="t.key"
        class="asset-sub-tab"
        :class="{ active: tab === t.key }"
        @click="switchTab(t.key)"
      >{{ t.label }}</div>
    </div>

    <!-- ================= 标题库 ================= -->
    <template v-if="tab === 'title'">
      <!-- ③ 查询条件（线上：分类 / 拒审次数 / 建议次数 / 标题搜索 + 清空） -->
      <div class="filter-row cw-filter-row">
        <div class="filter-left">
          <!-- 分类 -->
          <div class="filter-cell">
            <label class="filter-label">分类：</label>
            <el-select
              v-model="query.category"
              class="filter-select cw-cat-select"
              size="small"
              placeholder="全部"
              @change="onFilterChange"
            >
              <el-option label="全部" value="" />
              <el-option v-for="c in CATEGORIES" :key="c" :label="c" :value="c" />
            </el-select>
          </div>

          <!-- 拒审次数 -->
          <div class="filter-cell">
            <label class="filter-label">拒审次数：</label>
            <el-select
              v-model="query.rejectOp"
              class="filter-select cw-op-select"
              size="small"
              @change="onFilterChange"
            >
              <el-option label="小于或等于" value="lte" />
              <el-option label="大于或等于" value="gte" />
              <el-option label="等于" value="eq" />
            </el-select>
            <el-input
              v-model="query.rejectValue"
              class="cw-num"
              size="small"
              placeholder="次数"
              @change="onFilterChange"
            />
            <span class="cw-sep"></span>
            <el-icon class="cw-close" title="清空" @click="clearCount('reject')"><Close /></el-icon>
          </div>

          <!-- 建议次数 -->
          <div class="filter-cell">
            <label class="filter-label">建议次数：</label>
            <el-select
              v-model="query.suggestOp"
              class="filter-select cw-op-select"
              size="small"
              @change="onFilterChange"
            >
              <el-option label="小于或等于" value="lte" />
              <el-option label="大于或等于" value="gte" />
              <el-option label="等于" value="eq" />
            </el-select>
            <el-input
              v-model="query.suggestValue"
              class="cw-num"
              size="small"
              placeholder="次数"
              @change="onFilterChange"
            />
            <span class="cw-sep"></span>
            <el-icon class="cw-close" title="清空" @click="clearCount('suggest')"><Close /></el-icon>
          </div>

          <!-- 标题搜索（线上只有一个输入框 + 🔍，无字段类型下拉） -->
          <div class="cw-search">
            <el-input
              v-model="query.keyword"
              class="cw-search-input"
              size="small"
              placeholder="请输入标题"
              @keyup.enter="onSearch"
              @clear="onSearch"
            >
              <template #append>
                <el-button class="cw-search-btn" title="搜索" @click="onSearch">
                  <el-icon><Search /></el-icon>
                </el-button>
              </template>
            </el-input>
          </div>

          <a class="filter-clear cw-clear" @click="clearFilters">清空</a>
        </div>
      </div>

      <!-- ④ 工具栏 + 列表 + 分页 -->
      <div class="cw-table-card">
        <div class="table-toolbar cw-toolbar">
          <el-button type="primary" size="small" class="tool-btn cw-add-btn" @click="openCreate">+ 添加标题</el-button>
          <el-button
            size="small"
            class="tool-btn"
            :disabled="!selectedTitles.length"
            :title="selectedTitles.length ? '把勾选的标题生成标题包' : '请先勾选要生成标题包的标题'"
            @click="openCreatePack"
          >生成标题包</el-button>
          <el-button size="small" class="tool-btn" @click="openChangeCategory">修改分类</el-button>
          <el-button size="small" class="tool-btn" @click="removeSelected">删除</el-button>
          <el-button size="small" class="tool-btn cw-export-btn" @click="exportTitles">导出数据</el-button>
        </div>

        <el-table
          ref="titleTableRef"
          :data="pagedTitles"
          row-key="id"
          border
          class="asset-table cw-table"
          empty-text="暂无数据"
          @selection-change="onSelectionChange"
          @sort-change="onSortChange"
        >
          <el-table-column type="selection" width="40" reserve-selection />
          <el-table-column prop="text" label="标题名称" min-width="180" show-overflow-tooltip />
          <el-table-column prop="category" label="标题分类" width="90">
            <template #default="{ row }">{{ row.category || '' }}</template>
          </el-table-column>
          <el-table-column prop="reject_count" label="拒审次数" width="85" align="right">
            <template #default="{ row }">{{ row.reject_count === null ? '--' : row.reject_count }}</template>
          </el-table-column>
          <el-table-column prop="suggest_count" label="建议次数" width="85" align="right">
            <template #default="{ row }">{{ row.suggest_count === null ? '--' : row.suggest_count }}</template>
          </el-table-column>
          <el-table-column prop="creator" label="创建者" width="120" show-overflow-tooltip />
          <el-table-column prop="created_at" label="创建时间" width="145" sortable="custom" />
          <el-table-column label="操作" width="105">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button link type="primary" size="small" @click="removeTitle(row)">删除</el-button>
            </template>
          </el-table-column>
          <el-table-column prop="d3_ctr" label="近3日点击率" width="115" align="right" sortable="custom">
            <template #default="{ row }">{{ row.d3_ctr.toFixed(2) }}%</template>
          </el-table-column>
          <el-table-column prop="d3_cost" label="近3日消耗" width="110" align="right" sortable="custom">
            <template #default="{ row }">{{ row.d3_cost.toFixed(2) }}</template>
          </el-table-column>
          <el-table-column prop="d90_ctr" label="近90天点击率" width="120" align="right" sortable="custom">
            <template #default="{ row }">{{ row.d90_ctr.toFixed(2) }}%</template>
          </el-table-column>
          <el-table-column prop="d90_cost" label="近90天消耗" width="115" align="right" sortable="custom">
            <template #default="{ row }">{{ row.d90_cost.toFixed(2) }}</template>
          </el-table-column>
          <el-table-column prop="ad_count" label="关联广告数" width="110" align="right" sortable="custom">
            <template #default="{ row }">{{ row.ad_count }}</template>
          </el-table-column>
        </el-table>

        <div class="pager-card cw-pager">
          <el-pagination
            v-model:current-page="pageNo"
            v-model:page-size="pageSize"
            :total="sortedTitles.length"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            background
          />
        </div>
      </div>
    </template>

    <!-- ================= 标题包 ================= -->
    <template v-else-if="tab === 'pack'">
      <div class="filter-row cw-filter-row">
        <div class="filter-left">
          <div class="cw-search">
            <el-input
              v-model="packQuery.keyword"
              class="cw-search-input"
              size="small"
              placeholder="请输入标题包名称"
              @keyup.enter="onSearch"
              @clear="onSearch"
            >
              <template #append>
                <el-button class="cw-search-btn" title="搜索" @click="onSearch">
                  <el-icon><Search /></el-icon>
                </el-button>
              </template>
            </el-input>
          </div>
          <a class="filter-clear cw-clear" @click="packQuery.keyword = ''; onSearch()">清空</a>
        </div>
      </div>

      <div class="cw-table-card">
        <div class="table-toolbar cw-toolbar">
          <el-button type="primary" size="small" class="tool-btn cw-add-btn" @click="openCreatePack">+ 新建标题包</el-button>
          <el-button size="small" class="tool-btn" @click="removeSelectedPacks">删除</el-button>
          <el-button size="small" class="tool-btn cw-export-btn" @click="exportPacks">导出数据</el-button>
        </div>

        <el-table
          ref="packTableRef"
          :data="pagedPacks"
          row-key="id"
          border
          class="asset-table cw-table"
          empty-text="暂无数据"
          @selection-change="onPackSelectionChange"
        >
          <el-table-column type="selection" width="46" reserve-selection />
          <el-table-column prop="name" label="标题包名称" min-width="300" show-overflow-tooltip />
          <el-table-column prop="title_count" label="标题数量" width="120" align="right" />
          <el-table-column prop="creator" label="创建者" width="140" />
          <el-table-column prop="created_at" label="创建时间" width="180" />
          <el-table-column label="操作" width="110">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="openEditPack(row)">编辑</el-button>
              <el-button link type="primary" size="small" @click="removePack(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="pager-card cw-pager">
          <el-pagination
            v-model:current-page="packPageNo"
            v-model:page-size="packPageSize"
            :total="filteredPacks.length"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            background
          />
        </div>
      </div>
    </template>

    <!-- 添加 / 编辑标题（复用线上「添加标题 / 编辑标题」弹窗，含分类下拉与动态词包） -->
    <AdTitleEditorDialog
      ref="editorRef"
      v-model="editorVisible"
      :mode="editorMode"
      :title-text="editorText"
      @confirm="onEditorConfirm"
      @wordpack="wordpackVisible = true"
    />
    <AdWordPackDialog v-model="wordpackVisible" @insert="onWordPackInsert" />

    <!-- 添加 / 编辑标题包（线上同款弹窗：每组标题数量 / 动态标号 / 标题编辑区） -->
    <TitlePackDialog
      v-model="packDialogVisible"
      :mode="packDialogMode"
      :pack="packDialogPack"
      :preset-titles="packDialogPreset"
      @confirm="onPackDialogConfirm"
    />

    <!-- 修改分类（批量） -->
    <el-dialog
      v-model="categoryVisible"
      title="修改分类"
      width="480px"
      :close-on-click-modal="false"
      class="cw-dialog"
    >
      <div class="cw-dialog__tip">将选中的 {{ selectedTitles.length }} 个标题修改为指定分类：</div>
      <el-select v-model="categoryForm.value" class="cw-dialog__select" placeholder="请选择分类" filterable allow-create>
        <el-option v-for="c in CATEGORIES" :key="c" :label="c" :value="c" />
      </el-select>
      <template #footer>
        <el-button @click="categoryVisible = false">取消</el-button>
        <el-button type="primary" :disabled="!categoryForm.value" @click="submitCategory">确定</el-button>
      </template>
    </el-dialog>

  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Close, Search } from '@element-plus/icons-vue';
import AdTitleEditorDialog from '@/views/build/components/AdTitleEditorDialog.vue';
import AdWordPackDialog from '@/views/build/components/AdWordPackDialog.vue';
import TitlePackDialog from './copywrite/TitlePackDialog.vue';

const props = defineProps({ kind: { type: String, default: '' } });

/* ------------------------------------------------------------------
 * 智投「资产 → 通用资产 → 文案库」（对应巨量广告平台「文案库」板块）
 * 采集依据：巨量广告平台「文案库 → 标题库」线上页面截图
 *   - 二级页签：标题库 / 标题包
 *   - 查询条件：分类 / 拒审次数 / 建议次数 / 标题关键词（🔍）+ 清空
 *   - 工具栏：+ 添加标题 / 生成标题包 / 修改分类 / 删除 / 导出数据
 *   - 列表 12 列：标题名称 / 标题分类 / 拒审次数 / 建议次数 / 创建者 /
 *     创建时间(可排序) / 操作(编辑 删除) / 近3日点击率 / 近3日消耗 /
 *     近90天点击率 / 近90天消耗 / 关联广告数（后 5 项均可排序）
 *   - 分页：共 678 条、10 条/页、68 页
 * ------------------------------------------------------------------ */

const TABS = [
  { key: 'title', label: '标题库' },
  { key: 'pack', label: '标题包' },
];

/** 标题分类（线上分类可搜索、可新建） */
const CATEGORIES = ref(['短剧', '小说', '通用']);

/** 标题库总量（线上 678 条 → 68 页） */
const TOTAL_TITLES = 678;
/** 一个标题包最多包含的标题数 */
const PACK_MAX = 10;

const tab = ref('title');

/* ------------------------------ mock 数据 ------------------------------ */

/** 线上截图前 10 条标题原文 */
const SEED_TITLES = [
  '绑定抽奖系统后，我每天随机获得神技,这部短剧太有毒，看完还想再看一遍!',
  '这谁顶得住啊！2025年超火的国产精彩短剧，你看过吗?',
  '寂寞无聊？来这里，看到停不下来!',
  '修仙界的秘密，2分钟一集的短剧，一定要看第25集，真的以牙还牙，爽翻天!',
  '一口气看完！结尾太意外，反复看了 3 遍',
  '她用尽心思讨好男友和闺蜜，却发现自己才是那个被算计的人。然而，就在她心灰意冷的时候...',
  '"离婚 6 个月，总裁陪初恋孕检，意外撞见前妻独自一人医院产子，他当场崩溃了。"',
  '题材新颖，看完前几集，就停不下来了！别再找了，这才是你想看的短剧，内容太精彩了，不...',
  '9.9! 9.9! 9.9! 只要9.9!',
  '一键1.99元起……一键2.99不起……一键5.99元起...',
];

/** 其余标题的素材池 */
const TITLE_POOL = [
  '霸总追妻火葬场，前妻转身嫁高冷影帝',
  '重生之我在都市当大佬',
  '古风言情虐恋来袭，一口气看到停不下来',
  '穿越王妃爆笑日常，王爷被王妃带偏了',
  '末世求生囤货指南，别人还在抢粮她已经开超市',
  '悬疑推理不容错过，真凶就在身边',
  '萌宝助攻甜妻上位，全网都磕疯了',
  '逆袭归来打脸渣男，前夫跪求复婚',
  '神医下山救都市，一针见效',
  '玄学大佬在线算命，被直播观众疯狂刷屏',
  '都市修仙高手下山，师父让我下山历练',
  '重生之豪门弃女归来，昔日亲戚集体沉默',
  '被裁那天，我签下了竞争对手的offer',
  '离婚当天她继承了千亿家产',
  '龙王归来，血染都市风云',
  '天才萌宝俏娇妻，一个眼神就哄好',
  '穿书后我成了炮灰反派，直接躺赢',
  '山村小医仙下山，救治疑难杂症',
  '总裁夫人她只想种田，却被宠上天',
  '护国战神退役后开小店，顾客全是大佬',
  '天才小药师，人人都想拜师',
  '替嫁新娘当天，她把豪门玩坏了',
  '重生九零，她靠一手厨艺发家致富',
  '冷面阎王的心尖宠，撩一下就红了',
  '神医下山，医界震动',
  '落魄千金归来，一路打脸虐渣',
  '隐婚三年，出差丈夫竟是首富',
  '天师下山，邪祟见我就是跪',
  '一纸婚书，她成了豪门唯一的救赎',
  '回到1998，这次我要先发家',
  '被读退学当天，她拿了国际大奖',
  '离婚后前夫追妻火葬场，她成了国民女神',
  '穿成恶毒女配，我摆烂躺赢',
  '玄学小道士下山，直播算命爆火全网',
  '开局一座荒山，我种出了神药',
  '真假千金同时回国，她成了团宠',
  '闪婚老公竟是隐形首富',
  '穿越乱世，我靠一手医术打天下',
  '被背叛后重生，这次她只做赢家',
  '医妃归来，虐哭渣渣王爷',
  '深海直播，我钓到了一艘沉船',
  '萌娃心声被听见，全家都宠翻了',
  '退婚后，她成了大佬的未婚妻',
  '开局被退婚，我转身继承千亿家产',
  '我的老婆是女帝，每天都在线吃醋',
  '退役特种兵，开局救了落魄千金',
  '算命摊摆到巷口，卦卦灵验',
  '被卖到山村，她转身成了首富',
  '这个杀手有点冷，却只对我笑',
];

/** 标题后缀（组合出足量不重复的标题） */
const TITLE_SUFFIX = [
  '',
  '，全集免费观看',
  '，短剧全集在线看',
  '，一口气看完停不下来',
  '，爽点密集值得二刷',
  '，新人也能看懂',
  '，每天更新两集',
  '，已更新至第100集',
  '，正版授权同步播',
  '，热门榜第一',
  '，口碑零差评',
  '，追更人数破万',
];

/** 创建者（线上展示为创建人账号 ID） */
const CREATORS = ['3012376168', '3012376168', '3012376168', '3012376168', '3012376168', '3012376168', '3012376168', '3012376168', '1861811345880074', '1866877399870663'];

/** 关联广告数取值（线上为正整数） */
const AD_COUNTS = [227, 227, 227, 227, 227, 227, 227, 339, 362, 118, 254];

/** 稳定的伪随机数（保证每次刷新数据一致） */
function seeded(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 生成创建时间：2026-11-20 ~ 2026-12-04 */
function makeCreatedAt(rand) {
  const day = 20 + Math.floor(rand() * 15);
  const hh = String(8 + Math.floor(rand() * 10)).padStart(2, '0');
  const mm = String(Math.floor(rand() * 60)).padStart(2, '0');
  const ss = String(Math.floor(rand() * 60)).padStart(2, '0');
  return `2026-11-${day < 31 ? day : 30} ${hh}:${mm}:${ss}`;
}

/** 生成标题库数据（线上 678 条） */
function buildTitles() {
  const rand = seeded(20261204);
  const rows = [];
  for (let i = 0; i < TOTAL_TITLES; i += 1) {
    let text;
    if (i < SEED_TITLES.length) {
      text = SEED_TITLES[i];
    } else {
      const base = TITLE_POOL[i % TITLE_POOL.length];
      const suffix = TITLE_SUFFIX[Math.floor(i / TITLE_POOL.length) % TITLE_SUFFIX.length];
      text = `${base}${suffix}`;
    }
    // 线上前 10 条的统计数据（截图实读），其余按稳定伪随机生成
    const seedMetric = [
      [0, 0, 0, 0, 227],
      [0, 0, 0, 0, 227],
      [0, 0, 0, 0, 227],
      [0, 0, 0, 0, 227],
      [3.7, 2.04, 3.7, 2.04, 227],
      [0, 0, 0, 0, 227],
      [0, 0, 0, 0, 227],
      [33.33, 0.03, 25, 0.3, 362],
      [7.32, 3.82, 7.32, 3.82, 227],
      [0, 0, 0, 17.86, 339],
    ][i];
    const d3ctr = seedMetric ? seedMetric[0] : +(rand() * 36).toFixed(2);
    const d3cost = seedMetric ? seedMetric[1] : +(rand() * 24).toFixed(2);
    const d90ctr = seedMetric ? seedMetric[2] : +(rand() * 32).toFixed(2);
    const d90cost = seedMetric ? seedMetric[3] : +(rand() * 180).toFixed(2);
    const adCount = seedMetric ? seedMetric[4] : AD_COUNTS[Math.floor(rand() * AD_COUNTS.length)];
    rows.push({
      id: `T${100000 + i}`,
      text,
      // 线上前 10 条「标题分类」为空，其余部分标题已归类
      category: i < SEED_TITLES.length ? '' : (i % 5 === 0 ? CATEGORIES.value[i % CATEGORIES.value.length] : ''),
      reject_count: null,
      suggest_count: null,
      creator: CREATORS[i % CREATORS.length],
      created_at: i < 9 ? '2026-12-04 13:33:34' : (i === 9 ? '2026-12-04 13:33:14' : makeCreatedAt(rand)),
      d3_ctr: d3ctr,
      d3_cost: d3cost,
      d90_ctr: d90ctr,
      d90_cost: d90cost,
      ad_count: adCount,
    });
  }
  return rows;
}

/** 标题包 mock（每个包内含若干条标题，编辑弹窗按行展示） */
function buildPacks(titleRows) {
  const rand = seeded(881204);
  const names = [
    '漫剧爽点-通用标题包', '短剧留资-高转化标题包', '小说推文-悬念标题包',
    '口播引流-通用标题包', '品牌种草-口碑标题包', '游戏预约-福利标题包',
    '教育留资-试听标题包', '本地生活-到店标题包', '3C数码-促销标题包', '母婴亲子-好物标题包',
    '健康养生-科普标题包', '汽车试驾-对比标题包',
  ];
  return names.map((name, i) => {
    const titles = [];
    for (let k = 0; k < 6 + (i % 4); k += 1) {
      const t = titleRows[(i * 3 + k) % titleRows.length];
      if (t) titles.push(t.text);
    }
    return {
      id: `TP${200 + i}`,
      name,
      title_count: titles.length,
      creator: CREATORS[i % CREATORS.length],
      created_at: makeCreatedAt(rand),
      titles,
    };
  });
}

const titles = ref(buildTitles());
const packs = ref(buildPacks(titles.value));

/* ------------------------------ 状态 ------------------------------ */

/** 标题库查询条件 */
const query = ref({
  category: '',
  rejectOp: 'lte',
  rejectValue: '0',
  suggestOp: 'lte',
  suggestValue: '0',
  keyword: '',
});

/** 表格勾选 */
const titleTableRef = ref(null);
const packTableRef = ref(null);
const selectedTitles = ref([]);
const selectedPacks = ref([]);

/** 分页 */
const pageNo = ref(1);
const pageSize = ref(10);
const packPageNo = ref(1);
const packPageSize = ref(10);

/** 排序（线上：创建时间 + 4 个统计指标 + 关联广告数可排序） */
const sortState = ref({ prop: '', order: '' });

/** 标题包 / 换词的关键词 */
const packQuery = ref({ keyword: '' });

/** 添加 / 编辑标题弹窗 */
const editorRef = ref(null);
const editorVisible = ref(false);
const editorMode = ref('create');
const editorText = ref('');
const editingId = ref('');
const wordpackVisible = ref(false);

/** 修改分类弹窗 */
const categoryVisible = ref(false);
const categoryForm = ref({ value: '' });

/** 标题包弹窗（新建 / 编辑） */
const packDialogVisible = ref(false);
const packDialogMode = ref('create');
const packDialogPack = ref(null);
const packDialogPreset = ref([]);
/* ------------------------------ 计算 ------------------------------ */

/** 按操作符比较次数（空值视为 0） */
function matchCount(value, op, target) {
  const n = Number(target);
  if (!Number.isFinite(n)) return true;
  const v = value === null || value === undefined ? 0 : Number(value);
  if (op === 'gte') return v >= n;
  if (op === 'eq') return v === n;
  return v <= n;
}

/** 标题库过滤（媒体账户 / 分类 / 拒审次数 / 建议次数 / 关键词） */
const filteredTitles = computed(() => {
  const kw = String(query.value.keyword || '').trim();
  return titles.value.filter((r) => {
    if (query.value.category && r.category !== query.value.category) return false;
    if (!matchCount(r.reject_count, query.value.rejectOp, query.value.rejectValue)) return false;
    if (!matchCount(r.suggest_count, query.value.suggestOp, query.value.suggestValue)) return false;
    if (kw && r.text.indexOf(kw) === -1) return false;
    return true;
  });
});

/** 标题库排序（线上排序作用于全量结果） */
const sortedTitles = computed(() => {
  const { prop, order } = sortState.value;
  const rows = filteredTitles.value.slice();
  if (!prop || !order) return rows;
  const dir = order === 'ascending' ? 1 : -1;
  return rows.sort((a, b) => {
    const x = a[prop];
    const y = b[prop];
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
    return String(x).localeCompare(String(y), 'zh-CN') * dir;
  });
});

const pagedTitles = computed(() => {
  const start = (pageNo.value - 1) * pageSize.value;
  return sortedTitles.value.slice(start, start + pageSize.value);
});

/** 标题包过滤 */
const filteredPacks = computed(() => {
  const kw = String(packQuery.value.keyword || '').trim();
  if (!kw) return packs.value;
  return packs.value.filter((p) => p.name.indexOf(kw) !== -1);
});

const pagedPacks = computed(() => {
  const start = (packPageNo.value - 1) * packPageSize.value;
  return filteredPacks.value.slice(start, start + packPageSize.value);
});

watch(pageSize, () => { pageNo.value = 1; });
watch(packPageSize, () => { packPageNo.value = 1; });

/* ------------------------------ 方法 ------------------------------ */

function switchTab(key) {
  tab.value = key;
}

function onFilterChange() {
  pageNo.value = 1;
}

function onSearch() {
  pageNo.value = 1;
}

function clearCount(which) {
  if (which === 'reject') {
    query.value.rejectOp = 'lte';
    query.value.rejectValue = '';
  } else {
    query.value.suggestOp = 'lte';
    query.value.suggestValue = '';
  }
  pageNo.value = 1;
}

function clearFilters() {
  query.value = {
    category: '',
    rejectOp: 'lte',
    rejectValue: '0',
    suggestOp: 'lte',
    suggestValue: '0',
    keyword: '',
  };
  pageNo.value = 1;
}

function onSelectionChange(rows) {
  selectedTitles.value = rows;
}

function onPackSelectionChange(rows) {
  selectedPacks.value = rows;
}

function onSortChange({ prop, order }) {
  sortState.value = { prop, order };
  pageNo.value = 1;
}

/* ------------------------------ 添加 / 编辑标题 ------------------------------ */

function openCreate() {
  editorMode.value = 'create';
  editorText.value = '';
  editingId.value = '';
  editorVisible.value = true;
}

function openEdit(row) {
  editorMode.value = 'edit';
  editorText.value = row.text;
  editingId.value = row.id;
  editorVisible.value = true;
}

function onEditorConfirm({ text, category }) {
  const id = editingId.value;
  // 新建的分类同步到「分类」筛选项
  if (category && !CATEGORIES.value.includes(category)) CATEGORIES.value.push(category);
  if (id) {
    const hit = titles.value.find((r) => r.id === id);
    if (hit) {
      hit.text = text;
      if (category) hit.category = category;
      // 线上提示：编辑后标题数据将清零，按照新标题重新统计
      hit.d3_ctr = 0; hit.d3_cost = 0; hit.d90_ctr = 0; hit.d90_cost = 0; hit.ad_count = 0;
      ElMessage.success('标题已更新（原型：仅本地生效）');
    }
    return;
  }
  // 一次可添加多行标题（每行一条）
  const lines = String(text).split('\n').map((s) => s.trim()).filter(Boolean);
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  const created = lines.map((line, i) => ({
    id: `T${Date.now()}${i}`,
    text: line,
    category: category || '',
    reject_count: null,
    suggest_count: null,
    creator: '3012376168',
    created_at: stamp,
    d3_ctr: 0, d3_cost: 0, d90_ctr: 0, d90_cost: 0, ad_count: 0,
  }));
  titles.value = created.concat(titles.value);
  pageNo.value = 1;
  ElMessage.success(`已添加 ${created.length} 个标题（原型：仅本地生效）`);
}

function onWordPackInsert(pack) {
  editorRef.value?.insertWordPack(pack);
}

/* ------------------------------ 修改分类 ------------------------------ */

function openChangeCategory() {
  if (!selectedTitles.value.length) {
    ElMessage.warning('请先勾选要修改分类的标题');
    return;
  }
  categoryForm.value = { value: '' };
  categoryVisible.value = true;
}

function submitCategory() {
  const v = categoryForm.value.value;
  if (!v) return;
  selectedTitles.value.forEach((r) => { r.category = v; });
  if (!CATEGORIES.value.includes(v)) CATEGORIES.value.push(v);
  categoryVisible.value = false;
  ElMessage.success(`已修改 ${selectedTitles.value.length} 个标题的分类`);
}

/* ------------------------------ 删除 ------------------------------ */

function removeTitle(row) {
  ElMessageBox.confirm(`确定删除标题「${row.text}」吗？`, '删除标题', {
    confirmButtonText: '确 定',
    cancelButtonText: '取 消',
    type: 'warning',
  }).then(() => {
    titles.value = titles.value.filter((r) => r.id !== row.id);
    ElMessage.success('删除成功');
  }).catch(() => {});
}

function removeSelected() {
  if (!selectedTitles.value.length) {
    ElMessage.warning('请先勾选要删除的标题');
    return;
  }
  const ids = selectedTitles.value.map((r) => r.id);
  ElMessageBox.confirm(`确定删除选中的 ${ids.length} 个标题吗？`, '删除标题', {
    confirmButtonText: '确 定',
    cancelButtonText: '取 消',
    type: 'warning',
  }).then(() => {
    titles.value = titles.value.filter((r) => ids.indexOf(r.id) === -1);
    selectedTitles.value = [];
    ElMessage.success('删除成功');
  }).catch(() => {});
}

/* ------------------------------ 标题包 ------------------------------ */

/** 新建 / 生成标题包：打开「添加标题包」弹窗 */
function openCreatePack() {
  // 标题库页：需先勾选标题；标题包页：直接新建
  if (tab.value === 'title' && !selectedTitles.value.length) {
    ElMessage.warning('请先勾选要生成标题包的标题');
    return;
  }
  packDialogMode.value = 'create';
  packDialogPack.value = null;
  packDialogPreset.value = tab.value === 'title'
    ? selectedTitles.value.map((r) => r.text).slice(0, PACK_MAX)
    : [];
  packDialogVisible.value = true;
}

/** 标题包弹窗确定 */
function onPackDialogConfirm({ name, titles }) {
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  if (packDialogMode.value === 'edit') {
    const hit = packs.value.find((p) => p.id === packDialogPack.value?.id);
    if (hit) {
      hit.name = name;
      hit.titles = titles;
      hit.title_count = titles.length;
    }
    ElMessage.success('标题包已更新（原型：仅本地生效）');
    return;
  }
  packs.value = [{
    id: `TP${Date.now()}`,
    name,
    title_count: titles.length,
    creator: '3012376168',
    created_at: stamp,
    titles,
  }].concat(packs.value);
  tab.value = 'pack';
  packPageNo.value = 1;
  ElMessage.success('标题包已生成（原型：仅本地生效）');
}

/** 编辑标题包：打开「编辑标题包」弹窗 */
function openEditPack(row) {
  packDialogMode.value = 'edit';
  packDialogPack.value = row;
  packDialogPreset.value = [];
  packDialogVisible.value = true;
}

function removePack(row) {
  packs.value = packs.value.filter((p) => p.id !== row.id);
  ElMessage.success('删除成功');
}

function removeSelectedPacks() {
  if (!selectedPacks.value.length) {
    ElMessage.warning('请先勾选要删除的标题包');
    return;
  }
  const ids = selectedPacks.value.map((r) => r.id);
  packs.value = packs.value.filter((p) => ids.indexOf(p.id) === -1);
  selectedPacks.value = [];
  ElMessage.success('删除成功');
}

/* ------------------------------ 导出 ------------------------------ */

/** 导出 CSV（原型：下载当前筛选结果） */
function downloadCsv(filename, head, rows) {
  const esc = (v) => `"${String(v === null || v === undefined ? '' : v).replace(/"/g, '""')}"`;
  const csv = [head.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportTitles() {
  if (!sortedTitles.value.length) {
    ElMessage.warning('暂无可导出的数据');
    return;
  }
  downloadCsv(
    '标题库.csv',
    ['标题名称', '标题分类', '拒审次数', '建议次数', '创建者', '创建时间', '近3日点击率', '近3日消耗', '近90天点击率', '近90天消耗', '关联广告数'],
    sortedTitles.value.map((r) => [
      r.text, r.category, r.reject_count === null ? '--' : r.reject_count,
      r.suggest_count === null ? '--' : r.suggest_count, r.creator, r.created_at,
      `${r.d3_ctr.toFixed(2)}%`, r.d3_cost.toFixed(2), `${r.d90_ctr.toFixed(2)}%`,
      r.d90_cost.toFixed(2), r.ad_count,
    ]),
  );
  ElMessage.success(`已导出 ${sortedTitles.value.length} 条标题`);
}

function exportPacks() {
  if (!filteredPacks.value.length) {
    ElMessage.warning('暂无可导出的数据');
    return;
  }
  downloadCsv(
    '标题包.csv',
    ['标题包名称', '标题数量', '创建者', '创建时间'],
    filteredPacks.value.map((p) => [p.name, p.title_count, p.creator, p.created_at]),
  );
  ElMessage.success(`已导出 ${filteredPacks.value.length} 条标题包`);
}
</script>

<style scoped>
.cw-page { min-height: 100%; }

/* ---------- 页面标题 ---------- */
.cw-title-bar { padding: 0 0 12px; border-bottom: 1px solid #e8eaec; }

/* ---------- 二级页签 ---------- */
.cw-tabs { margin-bottom: 16px; }

/* ---------- 查询条件 ---------- */
.cw-filter-row { padding: 4px 0 8px; }
.cw-filter-row .filter-left { align-items: center; }
.cw-cat-select { width: 140px; }
.cw-op-select { width: 118px; }
/* 次数输入：嵌在下拉右侧，无独立边框 */
.cw-num { width: 76px; }
.cw-num :deep(.el-input__wrapper) {
  box-shadow: none; background: transparent; padding: 0 4px; border-left: 1px solid #e8eaec;
}
.cw-num :deep(.el-input__inner) { height: 28px; font-size: 12px; color: #666; }
.cw-sep { width: 1px; height: 16px; background: #e8eaec; margin: 0 8px; }
.cw-close { font-size: 16px; color: #c0c4cc; cursor: pointer; }
.cw-close:hover { color: #909399; }

/* 标题搜索（线上只有输入框 + 🔍） */
.cw-search { display: flex; align-items: center; height: 28px; margin: 0 8px 8px 0; }
.cw-search-input { width: 240px; }
.cw-search-input :deep(.el-input__inner) { height: 28px; font-size: 12px; }
.cw-search-input :deep(.el-input-group__append) { padding: 0; background: #fff; }
.cw-search-btn { height: 28px; padding: 0 8px; border-radius: 0 3px 3px 0; }
.cw-clear { margin: 6px 0 0 4px; font-size: 12px; color: #197afb; cursor: pointer; }

/* ---------- 工具栏 + 列表 + 分页 ---------- */
.cw-table-card {
  margin: 8px 0 16px; padding: 12px 16px 16px;
  background: #fff; border: 1px solid #e8eaec; border-radius: 3px;
}
.cw-toolbar { height: auto; padding: 0 0 12px; border: none; background: transparent; margin-bottom: 0; }
.cw-toolbar .tool-btn { font-size: 12px; height: 32px; padding: 9px 15px; border-radius: 3px; }
.cw-export-btn { margin-left: auto; }

.cw-table { font-size: 12px; width: 100%; }
.cw-table :deep(.el-table__header th) { background: #fafafa; color: #909399; font-size: 12px; height: 56px; padding: 0; }
.cw-table :deep(.el-table__cell) { font-size: 12px; color: #333; padding: 10px 0; }
/* 线上表格为单行显示（长文案超出省略） */
.cw-table :deep(.cell) { white-space: nowrap; }
/* 表头左右收紧，避免「近90天点击率 + 排序箭头」被截断 */
.cw-table :deep(th .cell) { padding: 0 6px; }
.cw-table :deep(.el-button) { font-size: 12px; }
.cw-table :deep(.el-button.is-link) { margin-left: 10px; padding: 0; color: #197afb; }
.cw-table :deep(.el-button.is-link:first-child) { margin-left: 0; }

.cw-pager { height: 48px; margin-top: 12px; padding: 2px 5px 2px 24px; }
.cw-pager :deep(.el-pagination) { font-size: 12px; }

/* ---------- 修改分类弹窗 ---------- */
.cw-dialog__tip { font-size: 13px; color: #333; margin-bottom: 12px; }
.cw-dialog__select { width: 100%; }

</style>
