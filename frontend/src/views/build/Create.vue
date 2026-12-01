<template>
  <div v-loading="submitting" class="batch-page">
    <!-- 顶部标题栏 -->
    <div class="top-bar">
      <div class="page-title">{{ pageTitle }}</div>
      <div class="top-right">
        <el-link class="task-link" @click="goTasks"><el-icon><Tickets /></el-icon> 查看任务管理</el-link>
      </div>
    </div>

    <div class="card main-card">
      <!-- 顶部操作区：选择策略 / 选择任务 + 预估生成（可展开分账户明细） -->
      <div class="seg-row">
        <div class="seg">
          <el-button type="primary" class="seg__btn" @click="strategyVisible = true">选择策略</el-button>
          <el-button type="primary" class="seg__btn" @click="taskVisible = true">选择任务</el-button>
          <span v-if="pickedSource" class="picked-task">
            已选「{{ pickedSource.kind }}」：<span class="picked-task__name" :title="pickedSource.name">{{ pickedSource.name }}</span>
            <el-icon class="picked-task__x" title="清除" @click="resetPage"><Close /></el-icon>
            <el-button link type="primary" class="picked-task__edit" @click="pickedSource.kind === '策略' ? strategyVisible = true : taskVisible = true">更改</el-button>
          </span>
        </div>
        <div class="est-wrap">
          <div class="est" @click="estOpen = !estOpen">
            预估生成 <b>{{ est.total }}</b> 条{{ isOc ? '项目' : '广告' }}
            <el-icon class="est__caret"><ArrowUp v-if="estOpen" /><ArrowDown v-else /></el-icon>
          </div>
          <div v-show="estOpen" class="est-panel">
            <el-table :data="est.rows" size="small" border>
              <el-table-column label="账户" prop="account" min-width="200" show-overflow-tooltip />
              <el-table-column label="项目数" prop="projects" width="90" align="right" />
              <el-table-column label="创意组数" prop="groups" width="100" align="right" />
              <el-table-column label="广告数" prop="ads" width="90" align="right" />
            </el-table>
            <div class="est-total">合计：{{ est.total }} 条{{ isOc ? '项目' : '广告' }}</div>
          </div>
        </div>
      </div>

      <!-- 媒体账户 / 规则配置 配置条（对齐线上：两组带边框的分组控件） -->
      <div class="rule-row">
        <div class="rule-box rule-box--acct">
          <span class="rule-box__label">媒体账户</span>
          <!-- 只展示第一个账户名称，鼠标移入展示全部已选账户 -->
          <el-tooltip placement="top" :disabled="selectedAccounts.length <= 1" :show-after="200">
            <template #content>
              <div class="acct-all">
                <div v-for="a in selectedAccounts" :key="a.id" class="acct-all__item">{{ a.name }}</div>
              </div>
            </template>
            <span class="rule-box__value" :class="{ placeholder: !form.account_ids.length }">{{ accountSummary }}</span>
          </el-tooltip>
          <span v-if="form.account_ids.length" class="rule-box__count">已选 {{ form.account_ids.length }} 个</span>
          <el-button link type="primary" class="rule-box__act" @click="acctVisible = true">更改</el-button>
        </div>
        <!-- R110：线上「智投项目」只读回显（选中任务后出现，位于 媒体账户 与 规则配置 之间；线上无「更改」按钮） -->
        <div class="rule-box rule-box--proj" v-if="isUpgrade && taskProjectName">
          <span class="rule-box__label">智投项目</span>
          <span class="rule-box__value">{{ taskProjectName }}</span>
        </div>
        <div class="rule-box" v-if="isUpgrade">
          <span class="rule-box__label">规则配置</span>
          <span class="rule-box__value">{{ ruleSummary }}</span>
          <el-button link type="primary" class="rule-box__act" @click="ruleVisible = true">更改</el-button>
        </div>
        <div class="rule-item" v-if="isUni">
          <span class="rule-label">项目生成规则</span>
          <el-radio-group v-model="form.uni_rule_mode" size="small">
            <el-radio value="max_count">按抖音号或商品数量</el-radio>
            <el-radio value="cross_product">按抖音号数×商品数</el-radio>
          </el-radio-group>
        </div>
        <div class="rule-item" v-if="isOc">
          <span class="rule-label">项目规则</span>
          <span class="rule-value">按应用×抖音号</span>
        </div>
      </div>

      <!-- 五列配置区（对齐线上：项目 / 广告信息 / 创意素材 / 标题包 / 落地页） -->
      <div class="grid-cols">
        <!-- 新建项目 / 已有项目（R113：对齐线上三态） -->
        <div class="col">
          <div class="col-head">
            <span class="col-head__title">{{ projColTitle }}</span>
            <!-- R114：线上只有在「已配置项目」后列头右侧才出现链接：
                 新建项目态 = 从已有项目创建 + 切换；已有项目态 = 从新项目创建 + 切换 -->
            <span class="col-head__right" v-if="isUpgrade && (projectConfigured || hasExistingProjects)">
              <el-button link class="col-head__link" @click="hasExistingProjects ? switchToNewProject() : openExisting()">
                {{ hasExistingProjects ? '从新项目创建' : '从已有项目创建' }}
              </el-button>
              <el-button link class="col-head__link" @click="toggleCreateMode">切换</el-button>
            </span>
          </div>
          <div class="col-body col-body--center">
            <!-- ① 未选媒体账户：线上仅展示居中的「请选择媒体账户」入口 -->
            <el-link v-if="!form.account_ids.length" type="primary" class="col-pick" @click="acctVisible = true">请选择媒体账户</el-link>
            <div class="proj-col" v-if="form.account_ids.length">
            <!-- ② 选了媒体账户、还没配置项目：线上为两格分割（选择已有项目 | 新建项目），整列高、居中对齐 -->
            <div v-if="showModeSplit" class="mode-split">
              <div class="mode-split__cell" :class="{ active: projPane === 'EXIST' }" @click="pickPane('EXIST')">
                <span class="mode-split__text">选择已有项目</span>
              </div>
              <div class="mode-split__cell" :class="{ active: projPane === 'NEW' }" @click="pickPane('NEW')">
                <span class="mode-split__text">新建项目</span>
              </div>
            </div>
            <!-- ③ 已选已有项目：回显项目列表（线上：账户名 14px #333 + 项目名 12px #666 + 右侧 ×） -->
            <div v-if="hasExistingProjects" class="exist-list">
              <div v-for="it in selectedExistingList" :key="it.key" class="exist-project">
                <div class="exist-project-account">
                  <div class="account-name ellipsis" :title="it.account_name">{{ it.account_name }}</div>
                </div>
                <div class="select-data-item">
                  <p class="ellipsis" :title="it.name">{{ it.name }}</p>
                  <el-icon class="exist-project__del" title="移除" @click="removeExistingProject(it)"><Close /></el-icon>
                </div>
              </div>
            </div>
            <!-- ④ 已配置项目：基本信息（可展开）+ 定向包 -->
            <div v-else-if="projectConfigured" class="proj-blocks">
              <div class="proj-block">
                <div class="proj-block__head">
                  <span class="proj-block__title">基本信息</span>
                </div>
                <div class="proj-block__body">
                  <!-- R114：对齐线上 —— 折叠态 5 项（项目名称/项目预算/推广目的/子目标/营销场景）+ 展开；
                       展开后补齐 15 项摘要，顺序与线上一致 -->
                  <div class="proj-line"><label class="proj-line__label">项目名称：</label><p class="proj-line__value">{{ projectInfo.name }}</p></div>
                  <div class="proj-line"><label class="proj-line__label">项目预算：</label><p class="proj-line__value">{{ projectInfo.budget }}</p></div>
                  <div class="proj-line"><label class="proj-line__label">推广目的：</label><p class="proj-line__value">{{ projectInfo.objective }}</p></div>
                  <div class="proj-line"><label class="proj-line__label">子目标：</label><p class="proj-line__value">{{ projectInfo.sub_objective }}</p></div>
                  <div class="proj-line"><label class="proj-line__label">营销场景：</label><p class="proj-line__value">{{ projectInfo.marketing_goal }}</p></div>
                  <template v-if="!projInfoFolded">
                    <div class="proj-line"><label class="proj-line__label">投放模式：</label><p class="proj-line__value">{{ projectInfo.delivery_mode }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">广告类型：</label><p class="proj-line__value">{{ projectInfo.ad_type }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">投放类型：</label><p class="proj-line__value">{{ projectInfo.delivery_type }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">优化目标：</label><p class="proj-line__value">{{ projectInfo.optimize_goal }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">深度优化目标：</label><p class="proj-line__value">{{ projectInfo.deep_optimize_goal }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">深度优化方式：</label><p class="proj-line__value">{{ projectInfo.deep_optimize_mode }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">广告位置：</label><p class="proj-line__value">{{ projectInfo.ad_position }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">关联产品投放：</label><p class="proj-line__value">{{ projectInfo.related_product }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">调起方式：</label><p class="proj-line__value">{{ projectInfo.launch_type }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">事件回传方式：</label><p class="proj-line__value">{{ projectInfo.callback_type }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">投放版位：</label><p class="proj-line__value">{{ projectInfo.delivery_form }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">投放时间：</label><p class="proj-line__value">{{ projectInfo.schedule_time }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">投放时段：</label><p class="proj-line__value">{{ projectInfo.schedule_period }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">搜索快投：</label><p class="proj-line__value">{{ projectInfo.search_keyword }}</p></div>
                    <div class="proj-line"><label class="proj-line__label">竞价策略：</label><p class="proj-line__value">{{ projectInfo.bid_strategy }}</p></div>
                  </template>
                  <span class="show-more" @click="projInfoFolded = !projInfoFolded">
                    {{ projInfoFolded ? '展开' : '收起' }}
                    <el-icon class="show-more__icon"><ArrowUp v-if="!projInfoFolded" /><ArrowDown v-else /></el-icon>
                  </span>
                </div>
              </div>
              <div class="proj-block">
                <div class="proj-block__head">
                  <span class="proj-block__title">定向包</span>
                  <span class="proj-block__time" v-if="targetingDetailTime">更新时间：{{ targetingDetailTime }}</span>
                  <el-button link type="primary" class="proj-block__act" @click="fetchTargetingDetail">获取定向详情</el-button>
                </div>
                <div
                  ref="targetingBoxRef"
                  class="proj-block__body proj-block__body--targeting"
                  :class="{ 'is-expanded': targetingExpanded }"
                  :style="targetingExpanded ? { maxHeight: targetingMaxH + 'px' } : null"
                >
                  <div v-for="a in targetingShownAccounts" :key="a.id" class="proj-line">
                    <div class="proj-line__account">{{ a.name }}</div>
                    <el-tooltip placement="top" :show-after="200">
                      <template #content>
                        <div class="audience-info">
                          <div class="audience-info-category"><span class="estimate-label">区域:</span><span>不限</span></div>
                          <div class="audience-info-category"><span class="estimate-label">定向人群包:</span><span>不限</span></div>
                          <div class="audience-info-category"><span class="estimate-label">排除人群包:</span><span>不限</span></div>
                          <div class="audience-info-category"><span class="estimate-label">性别:</span><span>不限</span></div>
                          <div class="audience-info-category"><span class="estimate-label">年龄:</span><span>不限</span></div>
                          <div class="audience-info-category"><span class="estimate-label">行为天数:</span><span>30天</span></div>
                          <div class="audience-info-category"><span class="estimate-label">媒体定向:</span><span>不限</span></div>
                        </div>
                      </template>
                      <div class="proj-line__sub">{{ (selectedTargetings[0] || {}).name || '定向包' }}</div>
                    </el-tooltip>
                  </div>
                  <div v-if="targetingLoading" class="proj-line__loading">定向详情加载中</div>
                </div>
              </div>
            </div>
            </div>
          </div>
          <div class="col-foot">
            <el-tooltip content="请选择媒体账户" placement="top" :disabled="!!form.account_ids.length">
              <span>
                <el-button
                  link
                  type="primary"
                  :disabled="!form.account_ids.length"
                  @click="form.create_mode === 'EXIST' ? openExisting() : switchToNewProject()"
                >编辑</el-button>
              </span>
            </el-tooltip>
          </div>
        </div>

        <!-- 基础信息 / 广告信息 -->
        <div class="col">
          <div class="col-head"><span class="col-head__title">{{ cardTitle.ad }}</span></div>
          <div class="col-body">
            <!-- R113：线上默认态只有「广告名称 / 产品名称」两项；配置项目后才补齐其余字段 -->
            <div class="col-line">广告名称：{{ adNameDisplay }}</div>
            <div class="col-line">产品名称：{{ form.ad.product_name || form.project.app_name || '无' }}</div>
            <template v-if="projectConfigured">
              <div class="col-line">广告预算：{{ form.ad_budget ? form.ad_budget + '元' : '无' }}</div>
              <div class="col-line">广告出价：{{ form.ad_bid ? form.ad_bid + '元' : '无' }}</div>
              <div class="col-line">广告评论：{{ form.ad.comment || '无' }}</div>
              <div class="col-line">客户端下载视频：{{ form.ad.download_video === 'ON' ? '启用' : '不启用' }}</div>
              <div class="col-line">所属类别：{{ form.ad.category || '无' }}</div>
              <div class="col-line">品牌名称：{{ form.ad.brand_name || '无' }}</div>
              <div class="col-line">二级品牌名称：{{ form.ad.brand_name_2 || '无' }}</div>
            </template>
          </div>
          <div class="col-foot">
            <el-tooltip content="请配置项目信息" placement="top" :disabled="projectConfigured">
              <span><el-button link type="primary" :disabled="!projectConfigured" @click="adVisible = true">编辑</el-button></span>
            </el-tooltip>
          </div>
        </div>

        <!-- 创意素材 -->
        <div class="col">
          <div class="col-head">
            <span class="col-head__title">创意素材</span>
            <span class="col-count">已选创意组：{{ materialCount }}/500</span>
            <el-button link type="primary" class="col-head__act" @click="clearMaterials">清空</el-button>
          </div>
          <div class="col-body">
            <el-empty v-if="!materialCount" description="暂无创意素材" :image-size="60" />
            <div v-else class="mat-grid">
              <div v-for="v in selectedVideos" :key="v.id" class="mat-tile" :title="v.title">
                <div class="mat-tile__box"><span class="mat-tile__tag">视频</span></div>
              </div>
              <div v-for="im in selectedImages" :key="im.id" class="mat-tile" :title="im.title">
                <div class="mat-tile__box"><span class="mat-tile__tag">图片</span></div>
              </div>
            </div>
          </div>
          <div class="col-foot">
            <el-button link type="primary" :disabled="!form.account_ids.length" @click="matVisible = true">编辑</el-button>
          </div>
        </div>

        <!-- 标题 / 标题包 -->
        <div class="col">
          <div class="col-head">
            <span class="col-head__title">{{ cardTitle.title }}</span>
            <span class="col-count">已选：{{ titleCount }}/{{ isUni ? 100 : 200 }}</span>
            <el-button link type="primary" class="col-head__act" @click="shuffleTitles">乱序</el-button>
            <el-button link type="primary" class="col-head__act" @click="clearTitles">清空</el-button>
          </div>
          <div class="col-body">
            <el-empty v-if="!titleCount" description="暂无" :image-size="60" />
            <div v-else class="pick-list">
              <div v-for="t in selectedTitles" :key="t.id" class="pick-row">
                <span class="pick-row__name">{{ t.text }}</span>
                <el-icon class="pick-row__x" title="移除" @click="removeTitleText(t)"><Close /></el-icon>
              </div>
            </div>
          </div>
          <div class="col-foot">
            <el-button link type="primary" :disabled="!form.account_ids.length" @click="titleVisible = true">编辑</el-button>
          </div>
        </div>

        <!-- 落地页（仅标准） -->
        <div class="col" v-if="isUpgrade">
          <div class="col-head">
            <span class="col-head__title">落地页</span>
            <el-button link type="primary" class="col-head__act" @click="clearLanding">清空</el-button>
          </div>
          <div class="col-body">
            <el-empty v-if="!landingSelected" description="暂无" :image-size="60" />
            <div v-else class="pick-list">
              <div v-for="a in selectedAccounts" :key="a.id" class="pick-group">
                <div class="pick-row">
                  <span class="pick-row__name">{{ a.name }}</span>
                </div>
                <div class="pick-row">
                  <span class="pick-row__url" :title="landingUrl">{{ landingUrl }}</span>
                  <el-icon class="pick-row__x" title="移除" @click="clearLanding"><Close /></el-icon>
                </div>
              </div>
            </div>
          </div>
          <div class="col-foot">
            <el-tooltip content="请配置项目信息" placement="top" :disabled="projectConfigured">
              <span><el-button link type="primary" :disabled="!projectConfigured" @click="lpVisible = true">编辑</el-button></span>
            </el-tooltip>
          </div>
        </div>
      </div>

      <!-- R115：线上 8 个能力按钮 **不新开抽屉**，而是打开对应主抽屉并定位到该分区：
           关联产品 / 分包与监测活动 / 定向包 / 项目预算与出价 → 新建项目抽屉；
           直达链接 / 产品信息 / 广告设置 / 广告预算与出价 → 广告基本信息抽屉 -->
      <!-- R110：8 个能力按钮，每个前面带绿色 ✓ 图标 -->
      <div class="cfg-btns" v-if="projectConfigured">
        <template v-if="isUpgrade">
          <el-button @click="openProjSection('related_product')"><i class="tip-icon">✓</i>关联产品</el-button>
          <el-button @click="openProjSection('goal')"><i class="tip-icon">✓</i>分包与监测活动</el-button>
          <el-button @click="openProjSection('targeting')"><i class="tip-icon">✓</i>定向包</el-button>
          <el-button @click="openProjSection('project_budget')"><i class="tip-icon">✓</i>项目预算与出价</el-button>
          <el-button @click="openAdSection('deeplink')"><i class="tip-icon">✓</i>直达链接</el-button>
          <el-button @click="openAdSection('product')"><i class="tip-icon">✓</i>产品信息</el-button>
          <el-button @click="openAdSection('ad_setting')"><i class="tip-icon">✓</i>广告设置</el-button>
          <el-button @click="openAdSection('ad_budget')"><i class="tip-icon">✓</i>广告预算与出价</el-button>
        </template>
        <template v-else>
          <el-tooltip content="请配置项目信息" placement="top" :disabled="projectConfigured">
            <span><el-button :disabled="!projectConfigured" @click="awemeVisible = true">抖音号</el-button></span>
          </el-tooltip>
          <el-tooltip content="请配置项目信息" placement="top" :disabled="projectConfigured">
            <span><el-button :disabled="!projectConfigured" @click="productVisible = true">产品信息</el-button></span>
          </el-tooltip>
          <el-tooltip content="请配置项目信息" placement="top" :disabled="projectConfigured">
            <span><el-button :disabled="!projectConfigured" @click="adSettingVisible = true">广告设置</el-button></span>
          </el-tooltip>
        </template>
      </div>

    </div>

    <!-- 底部操作条 -->
    <div class="action-bar">
      <el-button type="primary" @click="saveVisible = true">{{ isUni ? '保存策略' : '保存策略组' }}</el-button>
      <el-button v-if="isUni" @click="onSubmit">全部提交审核</el-button>
      <el-tooltip :content="previewTip" placement="top" :disabled="canPreview">
        <span>
          <el-button type="primary" :disabled="!canPreview" :loading="previewing" @click="onPreview">
            {{ isOc ? '生成项目预览' : '生成广告预览' }}
          </el-button>
        </span>
      </el-tooltip>
    </div>

    <!-- 预览区（对齐线上：账户页签 + 统计条 + 批量操作 + 项目/广告 两级表头） -->
    <el-card class="preview-card">
      <div class="preview-head">
        <div class="preview-title">预览区</div>
        <div v-if="previewAccounts.length" class="preview-tabs">
          <div
            v-for="(a, i) in previewAccounts"
            :key="a.id"
            class="preview-tab"
            :class="{ active: i === previewAccountIdx }"
            @click="previewAccountIdx = i"
          >{{ a.name }}({{ a.id }})</div>
        </div>
        <div class="preview-head__right" v-if="preview">
          <div class="est" @click="estOpen = !estOpen">
            预估生成 <b>{{ est.total }}</b> 个{{ isOc ? '项目' : '广告' }}
            <el-icon class="est__caret"><ArrowUp v-if="estOpen" /><ArrowDown v-else /></el-icon>
          </div>
          <el-button type="primary" @click="onSubmit">全部提交审核</el-button>
        </div>
      </div>
      <template v-if="preview">
        <div class="stat-row">
          <span class="stat-row__item">项目数量：<b>{{ previewStats.project_count }}</b></span>
          <span class="stat-row__item">广告数量：<b>{{ previewStats.ad_count }}</b></span>
          <span class="stat-row__item">已有项目：<b>{{ previewStats.selected_project }}</b></span>
          <span class="stat-row__item">当日新建广告数：<b>{{ previewStats.new_ad_count }}</b></span>
          <span class="stat-row__item">所有广告配额：<b>{{ previewStats.ad_quota }}</b></span>
          <el-dropdown class="preview-batch" trigger="click" @command="onPreviewBatch">
            <el-button size="small">
              批量操作<el-icon class="el-icon--right"><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="delAd">删除广告</el-dropdown-item>
                <el-dropdown-item command="renameAd">修改广告名称</el-dropdown-item>
                <el-dropdown-item command="renameProject">修改项目名称</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <el-alert
          v-if="preview.truncated"
          type="warning"
          :closable="false"
          title="组合数已达系统上限，超出部分已截断"
          style="margin: 12px 0"
        />
        <el-table
          class="preview-table"
          :data="previewRows"
          size="small"
          border
          :span-method="previewSpanMethod"
        >
          <el-table-column width="48" align="center">
            <template #header>
              <el-checkbox
                :model-value="previewAllChecked"
                :indeterminate="previewIndeterminate"
                @change="toggleAllAd"
              />
            </template>
            <template #default="{ row }">
              <el-checkbox
                v-if="row.first"
                :model-value="previewProjectChecked"
                @change="setProjectChecked"
              />
            </template>
          </el-table-column>
          <el-table-column label="项目">
            <el-table-column label="项目信息" min-width="240">
              <template #default="{ row }">
                <div class="pv-cell">
                  <span>项目名称：{{ row.g.project.name }}</span>
                  <span>预算：{{ row.g.project.budget }}元</span>
                  <span>出价：{{ row.g.project.bid }}</span>
                  <span>深度出价：{{ row.g.project.deep_bid }}</span>
                  <span>回传方式：{{ row.g.project.callback }}</span>
                  <span>优化目标：{{ row.g.project.goal }}</span>
                  <span>监测链接组：{{ row.g.project.link_group }}</span>
                  <span>关联产品：{{ row.g.project.related_product }}</span>
                  <span>资产名称：{{ row.g.project.asset_name }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="转化目标" min-width="220">
              <template #default="{ row }"><div class="pv-cell"><span>{{ row.g.project.conversion }}</span></div></template>
            </el-table-column>
            <el-table-column label="广告位置" min-width="100">
              <template #default="{ row }"><span>{{ row.g.project.ad_position }}</span></template>
            </el-table-column>
            <el-table-column label="定向包" min-width="150">
              <template #default="{ row }"><span>{{ row.g.project.targeting }}</span></template>
            </el-table-column>
          </el-table-column>
          <el-table-column label="广告">
            <el-table-column width="48" align="center">
              <template #header>
                <el-checkbox
                  :model-value="previewAllChecked"
                  :indeterminate="previewIndeterminate"
                  @change="toggleAllAd"
                />
              </template>
              <template #default="{ row }">
                <el-checkbox
                  :model-value="previewChecked.has(row.key)"
                  @change="(v) => setRowChecked(row.key, v)"
                />
              </template>
            </el-table-column>
            <el-table-column label="广告名称" min-width="230">
              <template #default="{ row }">
                <el-link type="primary" class="pv-link">{{ row.ad.name }}</el-link>
              </template>
            </el-table-column>
            <el-table-column label="创意素材" min-width="120">
              <template #default="{ row }"><el-link type="primary" class="pv-link">{{ row.ad.materials }}</el-link></template>
            </el-table-column>
            <el-table-column label="标题包" min-width="110">
              <template #default="{ row }"><span>{{ row.ad.title_pack }}</span></template>
            </el-table-column>
            <el-table-column label="广告资产" min-width="280">
              <template #default="{ row }">
                <div class="pv-cell">
                  <span v-for="(ln, li) in adAssetLines(row.ad.assets)" :key="li">{{ ln }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="提交状态" min-width="90">
              <template #default="{ row }"><span>{{ row.ad.status }}</span></template>
            </el-table-column>
          </el-table-column>
        </el-table>
      </template>
      <el-empty v-else description="请先完成相应模块配置后，再预览内容" />
    </el-card>

    <!-- 分包与监测活动（线上：手动输入监测链接 1016px） -->
    <el-drawer v-model="monitorLinkVisible" title="手动输入监测链接" size="1016px" direction="rtl">
      <el-form label-position="top" class="monitor-link-form">
        <el-form-item label="应用分包">
          <div class="ml-row">
            <span class="ml-row__label">展示链接</span>
            <el-radio-group v-model="monitorLink.show">
              <el-radio value="ON">开启</el-radio>
              <el-radio value="OFF">不开启</el-radio>
            </el-radio-group>
          </div>
          <div class="ml-row">
            <span class="ml-row__label">有效触点链接</span>
            <el-radio-group v-model="monitorLink.touch">
              <el-radio value="ON">开启</el-radio>
              <el-radio value="OFF">不开启</el-radio>
            </el-radio-group>
            <el-input
              v-if="monitorLink.touch === 'ON'"
              v-model="monitorLink.touchUrl"
              class="ml-row__input"
              type="textarea"
              :rows="4"
              maxlength="2000"
              show-word-limit
              placeholder="请输入有效触点链接"
            />
          </div>
          <div class="ml-row">
            <span class="ml-row__label">视频播放链接</span>
            <el-radio-group v-model="monitorLink.play">
              <el-radio value="ON">开启</el-radio>
              <el-radio value="OFF">不开启</el-radio>
            </el-radio-group>
          </div>
          <div class="ml-row">
            <span class="ml-row__label">视频播完链接</span>
            <el-radio-group v-model="monitorLink.playDone">
              <el-radio value="ON">开启</el-radio>
              <el-radio value="OFF">不开启</el-radio>
            </el-radio-group>
          </div>
          <div class="ml-row">
            <span class="ml-row__label">视频有效播放链接</span>
            <el-radio-group v-model="monitorLink.effectivePlay">
              <el-radio value="ON">开启</el-radio>
              <el-radio value="OFF">不开启</el-radio>
            </el-radio-group>
          </div>
          <div class="ml-row">
            <span class="ml-row__label">激活监测链接</span>
            <el-radio-group v-model="monitorLink.activate">
              <el-radio value="ON">开启</el-radio>
              <el-radio value="OFF">不开启</el-radio>
            </el-radio-group>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="monitorLinkVisible = false">取 消</el-button>
        <el-button type="primary" @click="confirmMonitorLink">确 定</el-button>
      </template>
    </el-drawer>

    <!-- 定向包（线上「智投定向包」整页抽屉 → BatchTargetPackageDrawer） -->

    <!-- 关联产品（线上：选择头条产品 弹窗 + 填写直达链接 抽屉） -->
    <el-dialog v-model="relatedVisible" width="744px" class="related-dialog" :close-on-click-modal="false" @open="openRelatedDialog" @closed="onRelatedClosed">
      <template #header>
        <div class="related-head">
          <span class="related-head__title">选择头条产品</span>
          <a class="related-head__link" href="https://chuangliang.feishu.cn/wiki/EbPIwMdVhimCZnk16B9cOUmjn4c" target="_blank" rel="noopener">功能说明</a>
        </div>
      </template>
      <div class="related-tips">
        <p>1、关联产品需提前在巨量广告进行配置，配置后通过刷新获取。</p>
        <p>2、广告主账户为教育行业时商品为课程库内容，为小说行业时商品为小说库内容。</p>
        <p>3、请确保商品库已共享到其他账户，避免搭建失败。</p>
      </div>
      <div class="related-ver">
        <span class="related-ver__label">产品版本</span>
        <el-radio-group v-model="relatedForm.version" class="related-ver__group" @change="onRelatedVersionChange">
          <el-radio-button value="UPGRADE">升级版</el-radio-button>
          <el-radio-button value="COMMON">通用版</el-radio-button>
        </el-radio-group>
        <span class="related-ver__hint">若找不到产品，请切换版本查询</span>
        <el-button class="related-ver__clear" @click="clearRelatedAssets">清空所有客户</el-button>
      </div>
      <div class="related-body">
        <div class="related-main">
          <el-select v-model="relatedForm.account" class="related-main__account" filterable placeholder="请选择账户">
            <el-option v-for="a in selectedAccounts" :key="a.id" :label="a.name" :value="a.id" />
          </el-select>
          <!-- 通用版：多一行「商品库 + 刷新」；升级版没有 -->
          <div v-if="relatedForm.version === 'COMMON'" class="related-main__row">
            <el-select v-model="relatedForm.library" class="related-main__lib" placeholder="请选择商品库">
              <el-option v-for="c in relatedLibraries" :key="c" :label="c" :value="c" />
            </el-select>
            <el-button type="primary" @click="onRelatedRefresh">刷新</el-button>
          </div>
          <div class="related-main__row">
            <el-input v-model="relatedForm.keyword" class="related-main__kw" placeholder="请输入关键词" clearable @keyup.enter="onRelatedSearch" @clear="onRelatedSearch" />
            <el-button class="related-main__search" @click="onRelatedSearch">查询</el-button>
          </div>
          <div class="related-main__count">项目数：{{ relatedTotal }}</div>
          <!-- 列表：线上通用版/升级版均为单选，表格形态（表头「商品名称」） -->
          <div class="related-list">
            <div class="related-list__head">商品名称</div>
            <div class="related-list__body">
              <el-radio-group v-model="relatedPickedSingle" class="related-list__group">
                <el-radio v-for="p in relatedList" :key="p.id" :value="p.id" class="related-list__item">{{ p.name }}</el-radio>
              </el-radio-group>
              <el-empty v-if="!relatedList.length" description="暂无数据" :image-size="72" />
            </div>
          </div>
          <div class="related-main__pager">
            <el-pagination
              v-model:current-page="relatedPage"
              :page-size="RELATED_PAGE_SIZE"
              :total="relatedTotal"
              layout="prev, next"
              small
              background
            />
          </div>
        </div>
        <div class="related-picked">
          <div class="related-picked__head">
            <span>已选({{ relatedForm.picked.length }})</span>
            <el-button link type="primary" class="related-picked__clear" @click="relatedForm.picked = []">清空<i class="related-picked__refresh"></i></el-button>
          </div>
          <div class="related-picked__body">
            <div v-for="id in relatedForm.picked" :key="id" class="related-picked__item">
              <span class="related-picked__name">{{ relatedNameOf(id) }}</span>
              <el-icon class="related-picked__x" @click="removeRelatedPicked(id)"><Close /></el-icon>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="relatedVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmRelated">确定</el-button>
      </template>
    </el-dialog>

    <!-- 填写直达链接（线上抽屉） -->
    <el-drawer v-model="deeplinkVisible" title="填写直达链接" size="1016px" direction="rtl">
      <div class="dl-form">
        <div class="dl-form__row">
          <span class="dl-form__label">输入Deeplink</span>
          <el-input v-model="deeplinkForm.url" placeholder="zhhuz://market/paid_column/..." />
        </div>
      </div>
      <template #footer>
        <el-button @click="deeplinkVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmDeeplink">确定</el-button>
      </template>
    </el-drawer>

    <!-- 指引弹窗（线上：加白指引 / 内广应用搭建指引） -->
    <el-dialog v-model="guideVisible" :title="guideTitle" width="640px" append-to-body>
      <div class="guide-body">
        <p v-for="(l, i) in guideLines" :key="i">{{ l }}</p>
        <img v-if="guideImage" :src="guideImage" alt="" class="guide-body__img" />
      </div>
      <template #footer>
        <el-button @click="guideVisible = false">取消</el-button>
        <el-button type="primary" @click="guideVisible = false">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 新建标题包（线上：标题包抽屉内「新建标题包」） -->
    <BatchTitleDrawer v-model="titleVisible" />

    <!-- 插入更多通配符（线上：项目名称段的「插入更多」） -->
    <el-dialog v-model="wildcardMoreVisible" title="插入更多" width="560px" append-to-body>
      <div class="wc-list">
        <div v-for="w in MORE_WILDCARDS" :key="w" class="wc-item" @click="insertMoreWildcard(w)">+{{ w }}</div>
      </div>
      <template #footer>
        <el-button @click="wildcardMoreVisible = false">取消</el-button>
      </template>
    </el-dialog>

    <!-- 通用选择器（线上各类「选择 XX」按钮打开的面板） -->
    <PickerDrawer
      v-model="pickerVisible"
      v-bind="pickerState"
      @confirm="onPickerConfirm"
      @action="onPickerAction"
    />

    <!-- 选择资产组（线上三筛选 + 账户单选列表 + 已选栏） -->
    <AssetGroupPickerDrawer
      v-model="assetPickerVisible"
      :accounts="selectedAccounts"
      :rows="PICKER_DATA.assetGroup"
      :limit="1000"
      @confirm="onAssetGroupConfirm"
    />

    <!-- 添加关键词（搜索快投） -->
    <SearchKeywordDrawer
      v-model="keywordVisible"
      :initial="searchKeywords"
      :limit="1000"
      @confirm="onKeywordConfirm"
    />

    <!-- 批量修改广告名称 / 项目名称（线上：预览区批量操作） -->
    <AdRenameDialog v-model="renameVisible" :rows="renameRows" :type="renameType" @confirm="onRenameConfirm" />

    <!-- 查看推荐（线上：打开「行动号召」全宽面板，最多选 6 条） -->
    <el-dialog v-model="ctaRecommendVisible" title="行动号召" width="100%" top="6vh" append-to-body class="cta-rec-dialog">
      <el-checkbox-group v-model="ctaRecommendForm.picked" class="cta-rec__list">
        <el-checkbox v-for="c in CTA_PRESETS" :key="c" :label="c" class="cta-rec__item">{{ c }}</el-checkbox>
      </el-checkbox-group>
      <div class="cta-rec__foot">已选: {{ ctaRecommendForm.picked.length }}/6</div>
      <template #footer>
        <el-button @click="ctaRecommendVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmCtaRecommend">确定</el-button>
      </template>
    </el-dialog>

    <!-- 保存为模板（线上：打开「保存为模板」面板） -->
    <el-drawer v-model="ctaSaveTplVisible" title="保存为模板" size="900px" direction="rtl">
      <el-form label-position="left" label-width="110px" class="cta-tpl-form">
        <el-form-item label="模板名称">
          <el-input v-model="ctaSaveTplForm.name" maxlength="20" show-word-limit placeholder="请输入模板名称" />
        </el-form-item>
        <el-form-item label="模板内容">
          <el-input v-model="ctaSaveTplForm.content" type="textarea" :rows="5" placeholder="请输入模板内容" />
        </el-form-item>
      </el-form>
      <div class="cta-tpl__list">
        <div class="cta-tpl__head">已保存模板</div>
        <div v-for="t in ctaSaveTplForm.saved" :key="t.name" class="cta-tpl__item">
          <span>{{ t.name }}</span>
          <el-button link type="primary" @click="ctaSaveTplForm.content = t.content">使用</el-button>
          <el-icon class="cta-tpl__x" @click="ctaSaveTplForm.saved = ctaSaveTplForm.saved.filter(x => x.name !== t.name)"><Close /></el-icon>
        </div>
      </div>
      <template #footer>
        <el-button @click="ctaSaveTplVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmCtaSaveTpl">保存</el-button>
      </template>
    </el-drawer>

    <!-- 随机选择 / 智能优选 / 一键测新（线上：三个入口共用同一张 500px 弹窗，标题随入口变化，标题右侧带 ⓘ） -->
    <el-dialog v-model="randomPickVisible" width="500px" append-to-body class="rp-dialog">
      <template #header>
        <div class="rp-header">
          <span class="rp-header__title">{{ randomPickTitle }}</span>
          <el-tooltip
            content="按素材历史表现自动筛选，并按您设置的规则自动分配到创意组进行测试"
            placement="top"
            :show-after="200"
          >
            <span class="rp-header__q">?</span>
          </el-tooltip>
        </div>
      </template>
      <el-form label-position="left" label-width="76px" class="rp-form">
        <el-form-item label="素材上传时间">
          <el-date-picker
            v-model="randomPickForm.uploadTime"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="创意项目">
          <el-select v-model="randomPickForm.project" multiple clearable placeholder="请选择创意项目" style="width: 100%">
            <el-option v-for="p in PROJECT_RULES" :key="p.value" :label="p.label" :value="p.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="素材目录">
          <div class="rp-line">
            <el-select v-model="randomPickForm.catalog" multiple clearable placeholder="全部" class="rp-catalog">
              <el-option v-for="c in INVENTORY_CATALOGS" :key="c" :label="c" :value="c" />
            </el-select>
            <span class="rp-hint">暂不支持目录下的媒体同步素材</span>
          </div>
        </el-form-item>
        <el-form-item label="素材类型">
          <el-checkbox-group :model-value="randomPickForm.materialType" @change="(val) => onRpMulti('materialType', val)" size="small">
            <el-checkbox-button value="ALL">不限</el-checkbox-button>
            <el-checkbox-button value="IMAGE">图片</el-checkbox-button>
            <el-checkbox-button value="VIDEO">视频</el-checkbox-button>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="视频版式">
          <el-checkbox-group :model-value="randomPickForm.videoLayout" @change="(val) => onRpMulti('videoLayout', val)" size="small">
            <el-checkbox-button value="ALL">不限</el-checkbox-button>
            <el-checkbox-button value="HORIZONTAL">横版视频</el-checkbox-button>
            <el-checkbox-button value="VERTICAL">竖版视频</el-checkbox-button>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="图片版式">
          <el-checkbox-group :model-value="randomPickForm.imageLayout" @change="(val) => onRpMulti('imageLayout', val)" size="small">
            <el-checkbox-button value="ALL">不限</el-checkbox-button>
            <el-checkbox-button value="HORIZONTAL">横版图片</el-checkbox-button>
            <el-checkbox-button value="VERTICAL">竖版图片</el-checkbox-button>
            <el-checkbox-button value="SMALL">小图</el-checkbox-button>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="素材属性">
          <el-checkbox-group :model-value="randomPickForm.materialAttr" @change="(val) => onRpMulti('materialAttr', val)" size="small">
            <el-checkbox-button value="ALL">不限</el-checkbox-button>
            <el-checkbox-button value="QUALITY">优质</el-checkbox-button>
            <el-checkbox-button value="FIRST">首发</el-checkbox-button>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="素材使用情况">
          <el-checkbox-group :model-value="randomPickForm.useStatus" @change="(val) => onRpMulti('useStatus', val)" size="small">
            <el-checkbox-button value="ALL">不限</el-checkbox-button>
            <el-checkbox-button value="UNUSED">未使用</el-checkbox-button>
            <el-checkbox-button value="NO_COST">无消耗</el-checkbox-button>
            <el-checkbox-button value="COST">有消耗</el-checkbox-button>
            <el-checkbox-button value="BOOM">爆量</el-checkbox-button>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="素材过滤条件">
          <el-checkbox-group v-model="randomPickForm.filters" class="rp-filters">
            <el-checkbox v-for="f in MATERIAL_FILTERS" :key="f.value" :value="f.value">{{ f.label }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="创意组数量">
          <el-input-number v-model="randomPickForm.group_count" :min="1" :max="500" controls-position="right" size="small" class="rp-count" />
          <span class="rp-unit">组</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="randomPickVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmRandomPick">确定</el-button>
      </template>
    </el-dialog>

    <!-- 分包与监测活动 / 选择分包和链接组：线上「选择巨量后台监测链接组」三栏抽屉（BatchLinkGroupDrawer） -->

    <!-- 通用配置抽屉：分包与监测活动 / 定向包 / 项目预算与出价 / 广告预算与出价 -->
    <el-drawer v-model="sectionVisible" :title="sectionTitle" size="780px" direction="rtl">
      <div v-if="sectionKey === 'related'" class="sec-list">
        <el-checkbox v-for="p in productPool" :key="p.id" :label="p.id">{{ p.name }}</el-checkbox>
      </div>
      <div v-else-if="sectionKey === 'monitor'" class="sec-list">
        <el-checkbox v-for="m in monitorActivities" :key="m.id" :label="m.id">{{ m.name }}</el-checkbox>
        <el-empty v-if="!monitorActivities.length" description="暂无可分配或监测的活动" :image-size="60" />
      </div>
      <div v-else-if="sectionKey === 'targeting'" class="sec-list">
        <el-checkbox v-for="t in targetingPool" :key="t.id" :label="t.id">{{ t.name }}</el-checkbox>
      </div>
      <el-form v-else-if="sectionKey === 'budget'" label-position="left" label-width="120px">
        <el-form-item label="项目组总价">
          <el-input-number v-model="form.project.group_price" :min="0" :step="1000" style="width: 100%" />
        </el-form-item>
        <el-form-item label="项目收益出价">
          <el-input-number v-model="form.project.group_bid" :min="0" :step="0.5" style="width: 100%" />
        </el-form-item>
      </el-form>
      <el-form v-else-if="sectionKey === 'adBudget'" label-position="left" label-width="120px">
        <el-form-item label="广告预算">
          <el-input-number v-model="form.ad_budget" :min="0" :step="100" style="width: 100%" />
        </el-form-item>
        <el-form-item label="广告出价">
          <el-input-number v-model="form.ad_bid" :min="0" :step="0.5" style="width: 100%" />
        </el-form-item>
      </el-form>
    </el-drawer>

    <!-- 账户选择弹窗（对齐线上：一行筛选 + 左侧账户表 + 右侧「已选」面板 + 分页） -->
    <BatchAccountDialog v-model="acctVisible" />

    <!-- 规则配置弹窗（卡片式，对齐线上：新建项目 / 已有项目 两套内容） -->
    <BatchRuleDialog v-model="ruleVisible" />

    <!-- 项目配置弹窗 -->
    <BatchProjectDrawer v-model="projVisible" :focus="projFocus" />
    <BatchEventAssetDrawer v-model="eventAssetVisible" @confirm="onEventAssetConfirm" />
    <BatchLinkGroupDrawer v-model="linkGroupVisible" :initial-account-id="linkGroupInitialAccount" @confirm="onLinkGroupConfirm" />
    <BatchTargetPackageDrawer v-model="targetPackageVisible" :initial-account-id="targetPackageInitialAccount" @confirm="onTargetPackageConfirm" />

    <!-- 抖音号抽屉 -->
    <el-drawer v-model="awemeVisible" title="抖音号" size="780px" direction="rtl">
      <el-form :model="form.ad" class="drawer-form" label-position="top">
        <div class="form-section">
          <div class="form-section__title">推广身份</div>
          <el-form-item label="推广身份">
            <div class="dlg-tip">选择抖音号作为推广身份，即进行原生广告投放；计划将在广告审核通过后进行内容审核，内容审通过后可获得更多流量。主页作品隐藏广告视频已下线，请在素材模块操作“主页可见性”。</div>
          </el-form-item>
          <el-row :gutter="12">
            <el-col :span="12">
              <el-form-item label="抖音号来源">
                <el-select v-model="form.ad.aweme_source" style="width: 100%">
                  <el-option v-for="o in AWEME_SOURCES" :key="o.value" :value="o.value" :label="o.label">{{ o.label }}</el-option>
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="匹配方式">
                <el-select v-model="form.ad.aweme_match_mode" style="width: 100%">
                  <el-option value="PER_AD" label="所有广告选择同一个抖音号" />
                  <el-option value="PER_ACCOUNT" label="每个账户选择一个抖音号" />
                  <el-option value="PER_PROJECT" label="每个项目选择一个抖音号" />
                  <el-option value="PER_AD_SINGLE" label="每个广告选择一个抖音号" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="12">
            <el-col :span="12">
              <el-form-item label="选择抖音号">
                <el-select v-model="form.ad.aweme_id" clearable filterable placeholder="选择抖音号" style="width: 100%">
                  <el-option v-for="a in awemeList" :key="a.aweme_id" :value="a.aweme_id" :label="a.nickname">{{ a.nickname }}（{{ a.aweme_id }}）</el-option>
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="原生锚点类型">
                <el-select v-model="form.ad.anchor_type" style="width: 100%">
                  <el-option v-for="o in ANCHOR_TYPES" :key="o.value" :value="o.value" :label="o.label">{{ o.label }}</el-option>
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
        </div>
        <template #footer>
          <el-button @click="awemeVisible = false">取消</el-button>
          <el-button type="primary" @click="awemeVisible = false">确定</el-button>
        </template>
      </el-form>
    </el-drawer>

    <!-- 广告信息弹窗 -->
    <BatchAdDrawer v-model="adVisible" :focus="adFocus" />

    <!-- 产品信息抽屉 -->

    <!-- 广告设置抽屉 -->

    <!-- 创意素材弹窗 -->
    <BatchMaterialDrawer v-model="matVisible" />

    <!-- 升级版工作台「素材 → 视频管理」页（创意素材抽屉橙色提示「如图所示」打开） -->
    <BatchEbpVideoManage v-model="ebpVideoVisible" />

    <!-- 素材库选择（「添加素材」/「添加本地素材」打开，线上为 1240 宽素材库弹窗） -->
    <MaterialPickerDialog
      v-model="materialPickerVisible"
      :selected-ids="materialPickerIds"
      :initial-tab="materialPickerTab"
      @submit="onMaterialPickerSubmit"
    />

    <!-- 标题包抽屉（线上：手动选取标题 / 动态选取标题 两个 tab） -->

    <!-- 标题乱序弹窗（线上：560px，乱序对象 标题包 / 标题） -->
    <BatchTitleShuffleDialog v-model="shuffleVisible" />

    <!-- 落地页抽屉 -->
    <BatchLandingDrawer v-model="lpVisible" />

    <!-- 选择策略（策略组）弹窗 -->
    <StrategyGroupDialog v-model="strategyVisible" @confirm="onStrategyConfirm" />

    <!-- 选择任务弹窗 -->
    <BatchTaskDialog v-model="taskVisible" />

    <!-- 选择已有项目抽屉（对齐线上：大卡片 = 筛选 + 当前项目 + 选择已有项目 + 项目表 + 分页） -->
    <BatchDrawer v-model="existingVisible" title="选择已有项目" :width="1016">
      <template #content>
      <div class="ex-card">
        <!-- 筛选区：每项为「标签 + 控件」合成输入框 -->
        <div class="ex-filter-grid" v-show="!exFilterFolded">
          <div class="ex-field">
            <span class="ex-field__label">推广目的</span>
            <el-select v-model="exFilter.objective" class="ex-field__ctrl" clearable placeholder="请选择推广目的" @change="onExObjectiveChange">
              <el-option v-for="o in EX_OBJECTIVES" :key="o" :value="o" :label="o" />
            </el-select>
          </div>
          <div class="ex-field">
            <span class="ex-field__label">子目标</span>
            <el-select v-model="exFilter.sub_objective" class="ex-field__ctrl" clearable :disabled="!exFilter.objective" placeholder="请选择子目标" @change="onExSearch">
              <el-option v-for="o in exSubObjectives" :key="o" :value="o" :label="o" />
            </el-select>
          </div>
          <div class="ex-field">
            <span class="ex-field__label">投放模式</span>
            <el-select v-model="exFilter.delivery_mode" class="ex-field__ctrl" clearable placeholder="请选择投放模式" @change="onExSearch">
              <el-option v-for="o in EX_DELIVERY_MODES" :key="o" :value="o" :label="o" />
            </el-select>
          </div>
          <div class="ex-field">
            <span class="ex-field__label">营销场景</span>
            <el-select v-model="exFilter.marketing_goal" class="ex-field__ctrl" clearable placeholder="请选择营销场景" @change="onExSearch">
              <el-option v-for="o in EX_MARKETING_GOALS" :key="o" :value="o" :label="o" />
            </el-select>
          </div>
          <div class="ex-field">
            <span class="ex-field__label">广告类型</span>
            <el-select v-model="exFilter.ad_type" class="ex-field__ctrl" clearable placeholder="请选择广告类型" @change="onExSearch">
              <el-option v-for="o in EX_AD_TYPES" :key="o" :value="o" :label="o" />
            </el-select>
          </div>
          <div class="ex-field">
            <span class="ex-field__label">星广联投</span>
            <el-select v-model="exFilter.xing_task" class="ex-field__ctrl" clearable placeholder="请选择星广联投" @change="onExSearch">
              <el-option v-for="o in EX_XING_TASKS" :key="o" :value="o" :label="o" />
            </el-select>
          </div>
          <div class="ex-field">
            <span class="ex-field__label">状态</span>
            <div class="ex-field__ctrl">
              <el-cascader
                v-model="exFilter.status"
                :options="EX_STATUS_OPTIONS"
                :props="EX_STATUS_PROPS"
                :show-all-levels="false"
                clearable
                placeholder="请选择"
                @change="onExSearch"
              />
            </div>
          </div>
          <div class="ex-field">
            <span class="ex-field__label ex-field__label--type">
              名称
              <el-dropdown trigger="click" @command="(c) => { exFilter.name_type = c; onExSearch(); }">
                <span class="ex-field__caret" title="按名称/ID 搜索"><el-icon><ArrowDown /></el-icon></span>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="name">名称</el-dropdown-item>
                    <el-dropdown-item command="id">ID</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </span>
            <el-input
              v-model="exFilter.keyword"
              class="ex-field__ctrl ex-field__ctrl--input"
              clearable
              placeholder="请输入关键词"
              @keyup.enter="onExSearch"
            />
            <span class="ex-field__btn" title="搜索" @click="onExSearch"><el-icon><Search /></el-icon></span>
          </div>
        </div>
        <el-icon class="ex-card__fold" :title="exFilterFolded ? '展开筛选' : '收起筛选'" @click="exFilterFolded = !exFilterFolded">
          <ArrowUp v-if="exFilterFolded" /><ArrowDown v-else />
        </el-icon>

        <!-- 当前项目 -->
        <div class="ex-current">
          <div class="ex-current__label">当前项目：</div>
          <div class="ex-current__detail" v-if="exCurrentProject">
            <template v-for="(item, i) in exCurrentProjectItems" :key="item.k">
              {{ item.k }}：<b>{{ item.v }}</b><span v-if="i < exCurrentProjectItems.length - 1">；</span>
            </template>
          </div>
          <div class="ex-current__none" v-else>暂时未选择项目</div>
        </div>

        <!-- 选择已有项目 -->
        <div class="ex-pick">
          <div class="ex-pick__left">
            <span class="ex-pick__title">选择已有项目</span>
            <el-checkbox v-model="exShowCost" class="ex-pick__cost">查看消耗/关联广告数</el-checkbox>
            <div class="ex-pick__range" v-if="exShowCost">
              <el-date-picker
                v-model="exCostRange"
                type="daterange"
                unlink-panels
                range-separator="至"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
                value-format="YYYY-MM-DD"
                size="small"
              />
            </div>
          </div>
          <div class="ex-pick__right">
            <el-button class="ex-btn" @click="openSyncDialog">同步项目</el-button>
            <el-button class="ex-btn" @click="clearSelectedProjects">清空已选</el-button>
            <el-button class="ex-btn" @click="onMultiAccountQuickSelect">多账户快速选择</el-button>
          </div>
        </div>

        <!-- 项目表 + 分页 -->
        <div class="ex-table">
          <el-table
            ref="exTableRef"
            :data="exPageRows"
            row-key="id"
            border
            size="small"
            height="420"
            :span-method="exSpanMethod"
            @selection-change="onExSelection"
          >
            <!-- 账户列：外面选中的每个媒体账户独占一行（纵向合并该项目下的所有项目行） -->
            <el-table-column
              width="190"
              fixed="left"
              label="媒体账户"
              label-class-name="ex-acct-th"
              class-name="ex-acct-td"
            >
              <template #default="{ row }">
                <span v-if="row.__acctFirst" class="ex-acct-cell">
                  <span class="ex-acct-cell__name">{{ exAccountName(row.account_id) }}</span>
                  <el-icon v-if="exAccountHasSelection(row.account_id)" class="ex-acct-head__check"><CircleCheck /></el-icon>
                </span>
              </template>
            </el-table-column>
            <el-table-column type="selection" width="44" reserve-selection />
            <el-table-column label="项目名称和ID" min-width="230">
              <template #default="{ row }">
                <div class="ex-pname">{{ row.name }}</div>
                <div class="ex-pid">ID: {{ row.project_id }}</div>
              </template>
            </el-table-column>
            <el-table-column label="推广目的" prop="objective" width="100" show-overflow-tooltip />
            <el-table-column label="子目标" prop="sub_objective" width="100" show-overflow-tooltip />
            <el-table-column label="投放模式" prop="delivery_mode" width="140" show-overflow-tooltip />
            <el-table-column label="营销场景" prop="marketing_goal" width="110" show-overflow-tooltip />
            <el-table-column label="投放形式" prop="delivery_form" width="100" show-overflow-tooltip />
            <el-table-column label="展位" prop="position" width="90" show-overflow-tooltip />
            <el-table-column label="蓝海流量" prop="blue_ocean" width="90" show-overflow-tooltip />
            <el-table-column label="穿山甲投放形式" prop="csj_form" width="130" show-overflow-tooltip />
            <el-table-column label="星广联投任务" prop="xing_task" width="120" show-overflow-tooltip />
            <el-table-column label="自动优先素材" prop="auto_material" width="110" show-overflow-tooltip />
            <el-table-column v-if="exShowCost" label="消耗" prop="cost" width="90" show-overflow-tooltip />
            <el-table-column v-if="exShowCost" label="关联广告数" prop="ad_count" width="100" show-overflow-tooltip />
            <el-table-column v-if="exShowCost" label="择优分配" prop="priority_allocation" width="100" show-overflow-tooltip />
            <el-table-column v-if="exShowCost" label="平台类型" prop="platform_type" width="90" show-overflow-tooltip />
          </el-table>
          <div class="ex-pager">
            <span class="ex-total">共 {{ exFiltered.length }} 条</span>
            <el-select v-model="exPageSize" class="ex-size" size="small">
              <el-option v-for="s in [10, 20, 50, 100]" :key="s" :label="`${s}条/页`" :value="s" />
            </el-select>
            <el-pagination
              v-model:current-page="exPage"
              :page-size="exPageSize"
              :total="exFiltered.length"
              layout="prev, pager, next"
              size="small"
            />
            <span class="ex-jump">前往</span>
            <el-input v-model="exJumpPage" class="ex-jump__input" size="small" @change="onExJump" @keyup.enter="onExJump" />
            <span class="ex-jump">页</span>
          </div>
        </div>
      </div>
      </template>
      <template #footer>
        <el-button class="cl-drawer__btn" @click="existingVisible = false">取 消</el-button>
        <el-button class="cl-drawer__btn cl-drawer__btn--primary" @click="confirmExistingProjects">确 定</el-button>
      </template>
    </BatchDrawer>

    <!-- 同步项目与广告弹窗（对齐线上 图3：左侧媒体账户列表 + 右侧已选 + 更新时间区间） -->
    <el-dialog
      v-model="syncVisible"
      title="同步项目与广告"
      width="820px"
      class="sync-dialog"
      :close-on-click-modal="false"
      @open="onSyncOpen"
    >
      <div class="sync-form">
        <div class="sync-label">账户</div>
        <div class="sync-content">
          <div class="sync-panels">
            <!-- 左：媒体账户列表 -->
            <div class="sync-panel left">
              <div class="panel-head">媒体账户</div>
              <div class="panel-search">
                <el-select v-model="syncSearchType" class="sync-type">
                  <el-option label="ID" value="id" />
                  <el-option label="账户名称" value="name" />
                </el-select>
                <el-input v-model="syncKeyword" class="sync-input" placeholder="请输入关键词" clearable @keyup.enter="onSyncSearch" />
                <el-button class="sync-search-btn" title="搜索" @click="onSyncSearch"><el-icon><Search /></el-icon></el-button>
              </div>
              <div class="panel-list">
                <el-checkbox
                  class="check-all"
                  :model-value="syncAllChecked"
                  :indeterminate="syncHalfChecked"
                  @change="toggleSyncAll"
                >全选</el-checkbox>
                <div class="list-scroll">
                  <el-checkbox
                    v-for="a in syncPageRows"
                    :key="a.id"
                    class="list-item"
                    :model-value="syncChecked.includes(a.id)"
                    @change="(v) => toggleSyncOne(a, v)"
                  >
                    {{ a.name }}({{ a.advertiser_id }})
                  </el-checkbox>
                  <div v-if="!syncPageRows.length" class="list-empty">暂无数据</div>
                </div>
              </div>
              <el-pagination
                class="sync-pager"
                layout="prev, pager, next"
                :total="syncList.length"
                :page-size="syncPageSize"
                :current-page="syncPage"
                @current-change="onSyncPage"
              />
            </div>

            <!-- 右：已选账户 -->
            <div class="sync-panel right">
              <div class="panel-head sel-head">
                <span>已选：{{ syncChecked.length }}/500</span>
                <el-button link type="primary" @click="syncChecked = []">清空</el-button>
              </div>
              <div class="sel-body">
                <el-empty v-if="!syncCheckedAccounts.length" description="暂无数据" :image-size="90" />
                <div v-else class="sel-scroll">
                  <div v-for="a in syncCheckedAccounts" :key="a.id" class="sel-item" :title="a.name">
                    {{ a.advertiser_id }}
                    <el-icon class="sel-item__del" title="移除" @click="removeSyncAccount(a)"><Close /></el-icon>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="sync-label">更新时间</div>
        <div class="sync-content">
          <el-date-picker
            v-model="syncDateRange"
            type="daterange"
            unlink-panels
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            class="sync-date"
          />
          <div class="sync-tip">建议选择更新时间同步，减少拉取不必要的数据，降低等待时间。</div>
        </div>
      </div>
      <template #footer>
        <el-button @click="syncVisible = false">取消</el-button>
        <el-button type="primary" @click="onSyncConfirm">确定</el-button>
      </template>
    </el-dialog>

    <!-- 保存策略组弹窗 -->
    <el-dialog v-model="saveVisible" title="保存策略组" width="560px" class="save-dialog">
      <el-form label-width="96px">
        <el-form-item label="策略组名称" required>
          <el-input v-model="sgForm.name" maxlength="50" show-word-limit placeholder="请输入策略组名称" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="sgForm.description" type="textarea" :rows="3" maxlength="200"
            show-word-limit placeholder="请输入描述"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="saveVisible = false">取消</el-button>
        <el-button type="primary" :disabled="!sgForm.name.trim()" @click="onSaveStrategy">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { provide } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import * as batchStore from '@/mock/batchStore';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ArrowDown, ArrowUp, Close, QuestionFilled, Tickets } from '@element-plus/icons-vue';
import { mediaApi, assetApi, buildApi } from '@/api/media';
import {
  LANDING_TYPES, APP_PROMOTION_TYPES, MARKETING_GOALS, AD_TYPES, DELIVERY_MODES,
  DELIVERY_TYPES, ASSET_TYPES, EXTERNAL_ACTIONS, DEEP_ACTIONS, DEEP_BID_TYPES,
  INVENTORY_CATALOGS, INVENTORY_TYPES, PRICINGS, CTA_PRESETS,
  MICRO_PROMOTION_TYPES, DOWNLOAD_TYPES, LAUNCH_TYPES, VIDEO_MODES, IMAGE_MODES,
  GENDERS, AGES, MATCH_TYPES, LOCATION_TYPES, HIDE_CONVERTED,
  UNION_VIDEO_TYPES, INTEREST_ACTION_MODES, ACTION_DAYS, AD_SOURCES,
  AD_DOWNLOAD_STATUS, AWEME_SETTING_TYPES,
  OBJECTIVES, AD_DELIVERY_TYPES, DELIVERY_MODE_EXTRA, PRODUCT_VERSIONS,
  PRODUCT_SOURCES, WORKBENCH_VERSIONS, PLATFORM_TYPES, TRACK_LINK_SOURCES,
  EVENT_CALLBACK_TYPES, TARGET_PACKAGE_SOURCES, BID_STRATEGIES, BID_METHODS,
  CONFIG_MODES, SCHEDULE_TIMES, SCHEDULE_PERIODS, WEEK_DAYS, SCHEDULE_HOURS, ASSIGN_RULES, AWEME_SOURCES,
  ANCHOR_TYPES, MATERIAL_TYPES, UPLOAD_SCOPES, HOME_VISIBILITIES, TITLE_SOURCES,
  LANDING_PAGE_TYPES, TITLE_ASSIGN_RULES, mockDb,
} from '@/mock/data';
import { findStrategyGroup } from '@/mock/strategyGroups';
import { existingProjects } from '@/mock/buildProjects';
import { MATERIAL_LIBRARY } from '@/mock/materials';
import StrategyGroupDialog from '@/views/media/components/StrategyGroupDialog.vue';
import AdRenameDialog from './components/AdRenameDialog.vue';
import PickerDrawer from './components/PickerDrawer.vue';
import AssetGroupPickerDrawer from './components/AssetGroupPickerDrawer.vue';
import SearchKeywordDrawer from './components/SearchKeywordDrawer.vue';
import {
  OBJECTIVE_CONF, OBJECTIVE_CONTENT_OPTIONS, RELATED_PRODUCT_OPTIONS,
  DELIVERY_TYPE_OPTIONS, THIRD_PARTY_LINK_SOURCES,
} from './objectiveConfig';
import BatchRuleDialog from './components/batch/BatchRuleDialog.vue';
import BatchAccountDialog from './components/batch/BatchAccountDialog.vue';
import BatchTaskDialog from './components/batch/BatchTaskDialog.vue';
import BatchProjectDrawer from './components/batch/BatchProjectDrawer.vue';
import BatchEventAssetDrawer from './components/batch/BatchEventAssetDrawer.vue';
import BatchLinkGroupDrawer from './components/batch/BatchLinkGroupDrawer.vue';
import BatchTargetPackageDrawer from './components/batch/BatchTargetPackageDrawer.vue';
import BatchDrawer from './components/batch/BatchDrawer.vue';
import BatchAdDrawer from './components/batch/BatchAdDrawer.vue';
import BatchMaterialDrawer from './components/batch/BatchMaterialDrawer.vue';
import BatchEbpVideoManage from './components/batch/BatchEbpVideoManage.vue';
import MaterialPickerDialog from './components/MaterialPickerDialog.vue';
import BatchTitleDrawer from './components/batch/BatchTitleDrawer.vue';
import BatchTitleShuffleDialog from './components/batch/BatchTitleShuffleDialog.vue';
import BatchLandingDrawer from './components/batch/BatchLandingDrawer.vue';

const route = useRoute();
const router = useRouter();
const subject = '北京央广时代文化传播有限公司';
const media = computed(() => route.query.media || 'upgrade');
const mediaTitle = computed(() => ({ upgrade: '巨量广告·标准', uni: '巨量广告·全域', oc: '巨量广告·智擎' }[media.value] || '巨量广告·标准'));
const isUpgrade = computed(() => media.value === 'upgrade');
const isUni = computed(() => media.value === 'uni');
const isOc = computed(() => media.value === 'oc');
// 卡片标题按媒体收敛：标准=新建项目/广告信息/创意素材/标题包/落地页；全域智擎=投放内容/基础信息/创意素材/标题
// R110：线上标准版 /promotion/ad/toutiao/smart-assistant/batch 实测页头标题「程序化批量/巨量广告」；
// 全域/智擎线上为「创编-巨量广告·全域」「创编-巨量广告·智擎」（取自线上路由表 title）
const pageTitle = computed(() => ({
  upgrade: '程序化批量/巨量广告',
  uni: '创编/巨量广告·全域',
  oc: '创编/巨量广告·智擎',
}[media.value] || '程序化批量/巨量广告'));
const cardTitle = computed(() => ({
  proj: isUpgrade.value ? '新建项目' : '投放内容',
  ad: isUpgrade.value ? '广告信息' : '基础信息',
  title: isUni.value ? '标题' : '标题包',
}));
// 首列标题随「创建方式」变化（对齐线上：已有项目 / 新建项目）
/* R113：线上「新建项目」列标题 = 已选已有项目时「已有项目」，否则「新建项目」 */
const hasExistingProjects = computed(() => (form.existing_projects || []).length > 0);
/* R113：广告名称模板展示 —— 线上默认展示为「<日期>-<时分秒>-<当日标号>」而非原始通配符 */
const adNameDisplay = computed(() => {
  const t = String(form.ad.name_template || '').trim();
  if (!t) return '未设置';
  return t
    .replace(/\{date\}/g, '<日期>')
    .replace(/\{time\}/g, '<时分秒>')
    .replace(/\{index\}/g, '<当日标号>');
});
const projColTitle = computed(() => (
  hasExistingProjects.value ? '已有项目' : cardTitle.value.proj
));
/* R113：线上两格分割的高亮项（默认「选择已有项目」为选中态：白底 + #409eff 蓝字） */
const projPane = ref('EXIST');
/** 线上：只有「选了媒体账户、但还没配置项目」时才显示两格分割 */
const showModeSplit = computed(() => (
  form.account_ids.length > 0 && !hasExistingProjects.value && !projectConfigured.value
));
/** 点两格分割：切到对应模式并打开对应抽屉 */
function pickPane(pane) {
  projPane.value = pane;
  if (pane === 'EXIST') openExisting(); else switchToNewProject();
}

const previewing = ref(false);
/* ---- 线上：已选任务 chip / 基本信息展开 / 通用配置抽屉 ---- */
/* 线上默认折叠：只显示 项目名称/项目预算/项目出价/项目深度出价/推广目的，点「展开」才补齐摘要字段 */
const projInfoFolded = ref(true);
const projectRuleFolded = ref(false);
/* ---- 线上实测的字段联动 ---- */
const adTypeLabel = computed(() => (AD_TYPES.find((t) => t.value === form.project.ad_type) || {}).label || '');
const isSearchAd = computed(() => adTypeLabel.value === '搜索广告');
const isLiveGoal = computed(() => (MARKETING_GOALS.find((g) => g.value === form.project.marketing_goal) || {}).label === '直播');
/* 推广目的 → 模块/字段矩阵（线上逐个推广目的点击抓取：切换目的后下方字段会整体换掉） */
const objCfg = computed(() => OBJECTIVE_CONF[form.project.objective] || OBJECTIVE_CONF.APP);
const relatedProductOptions = computed(() => RELATED_PRODUCT_OPTIONS[objCfg.value.related] || []);
const relatedProductOn = computed(() => {
  const mode = objCfg.value.related;
  if (mode === 'TOGGLE') return form.project.related_product === 'ON';
  if (mode === 'NONE') return false;
  return form.project.related_product !== 'OFF';
});
const contentOptions = computed(() => OBJECTIVE_CONTENT_OPTIONS[objCfg.value.content] || []);
const deliveryTypeOptions = computed(() => {
  const list = (objCfg.value.deliveryTypes || []).map((v) => DELIVERY_TYPE_OPTIONS[v]).filter(Boolean);
  if (isSearchAd.value && !list.some((o) => o.value === 'RAPID')) list.push(DELIVERY_TYPE_OPTIONS.RAPID);
  return list;
});
const bidStrategyOptions = computed(() => (objCfg.value.bidStrategies || []).map((v) => BID_STRATEGIES.find((b) => b.value === v)).filter(Boolean));
const showSearchFast = computed(() => !!objCfg.value.searchFast || isSearchAd.value);
const budgetModeOptions = computed(() => (objCfg.value.budgetModes || ['OFF', 'DAY']).map((v) => ({ value: v, label: v === 'DAY' ? '日预算' : '不限' })));
/* 项目预算：不限 ⇄ 日预算（线上：日预算时才显示日预算字段，并隐藏出价方式） */
function onBudgetModeChange(val) {
  if (val === 'DAY') form.project.bid_mode = 'LADDER';
}
const titlePackOptions = [
  { id: 'tp_1', name: '标题包-漫剧爽点' },
  { id: 'tp_2', name: '标题包-线索留资' },
  { id: 'tp_3', name: '标题包-通用' },
];
/* 鸿蒙应用（线上：平台类型=鸿蒙 时可选） */
const harmonyApps = [
  { id: 'ha_1', name: '红果免费短剧-鸿蒙版', pkg: 'com.phoenix.harmony' },
  { id: 'ha_2', name: '漫剧通用-鸿蒙版', pkg: 'com.manju.harmony' },
];
const keywordPackOptions = [
  { id: 'kp_1', name: '品牌词包' },
  { id: 'kp_2', name: '品类词包' },
  { id: 'kp_3', name: '竞品词包' },
];
/* 通投 → 搜索：线上会换掉投放类型/匹配方式/项目预算，并带出关键词相关字段 */
/* 线上：切换推广目的会先二次确认，并清空已填写内容 */
let prevObjective = null;
function onObjectiveChange(val) {
  const old = prevObjective;
  prevObjective = val;
  if (!old || old === val) return;
  ElMessageBox.confirm('切换推广目的将会清空您已填写的所有内容，是否继续切换？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  }).then(() => {
    clearObjectiveFilled();
    // objective 与官方 landing_type 枚举一致，直接同步
    form.project.landing_type = form.project.objective;
    onLandingTypeChange();
  }).catch(() => {
    form.project.objective = old;
    prevObjective = old;
  });
}
function clearObjectiveFilled() {
  /* 线上：切换推广目的会清空已填内容，并按新目的重置各模块默认值 */
  form.project.app_promotion_type = objCfg.value.subTypes ? 'DOWNLOAD' : '';
  form.project.ad_type = 'ALL';
  form.project.delivery_type = (objCfg.value.deliveryTypes || [])[0] || 'NORMAL';
  form.project.delivery_mode = 'MANUAL';
  form.project.marketing_goal = 'VIDEO_AND_IMAGE';
  form.project.inner_promotion = 'OFF';
  form.project.app_name = '';
  form.project.related_product = 'OFF';
  form.project.product_ids = [];
  form.project.asset_ids = [];
  form.project.promote_content = (contentOptions.value[0] || {}).value || '';
  form.project.promote_carrier = 'MULTI';
  form.project.quick_asset_name = '';
  form.project.quick_launch_type = 'DIRECT';
  form.project.goods_promote_type = 'LANDING';
  form.project.rta_redirect = 'OFF';
  form.project.third_party_monitor = 'OFF';
  form.project.deep_external_action = '';
  form.project.budget_mode = (objCfg.value.budgetModes || ['DAY']).includes('DAY') ? 'DAY' : 'OFF';
  ElMessage.success('已清空已填写内容');
}
function onAdTypeChange() {
  if (isSearchAd.value) {
    form.project.delivery_type = 'RAPID';
    form.project.product_match_mode = 'KEYWORD_PACK';
    form.project.target_match_mode = 'KEYWORD_PACK';
    form.project.budget_mode = 'UNLIMIT';
    form.project.delivery_mode = '';
    searchForm.keyword = '启用';
  } else {
    form.project.delivery_type = 'NORMAL';
    form.project.product_match_mode = 'ACCOUNT';
    form.project.target_match_mode = 'ACCOUNT';
    form.project.budget_mode = 'DAY';
  }
}
/* 营销场景：直播才显示「投放模式」，短视频+图文才显示「蓝海关键词」 */
function onMarketingGoalChange() {
  if (isLiveGoal.value) form.project.blue_ocean = false;
}
/* 资产组：线上切换会二次确认并清空已配置内容 */
function onAssetGroupChange(val) {
  ElMessageBox.confirm('切换资产组开关会清空已配置的项目、广告、素材、文案等', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  }).then(() => {
    if (val === 'ON') {
      form.project.name = '';
      if (form.project.asset_ids) form.project.asset_ids = [];
      // 素材清空后仍保留 1 个空创意组（默认只有一组）
      if (form.materials && form.materials.creative_groups) {
        form.materials.creative_groups = [{ name: '创意组01', tab: 'video', videos: [], images: [], text_images: [] }];
      }
      if (form.titles) form.titles = { ...form.titles, title_packs: [] };
      ElMessage.success('已清空相关配置');
    }
  }).catch(() => {
    form.project.asset_group = val === 'ON' ? 'OFF' : 'ON';
  });
}
/* 自定义定向（线上新版默认不露出，字段保留在此开关后） */
const customTargetingOpen = ref(false);
/* 内联表：账户|产品 / 账户|分包和链接组 / 账户名称|定向包|操作 */
/* 账户|产品 表格：优先从「选择头条产品」商品池取名称，其次 mock products，最后回退 id */
const projProductRows = computed(() => selectedAccounts.value.map((a) => ({
  account: a.name,
  accountId: a.id,
  products: (form.project.product_ids || []).map((id) => relatedNameOf(id)),
})));
/* 内联表：账户 | 分包和链接组(链接卡片) | 操作「添加」—— 每个账户一行，未选时为空 */
const projLinkRows = computed(() => selectedAccounts.value.map((a) => ({
  account: a.name,
  accountId: a.id,
  group: linkGroupPicked.value.find((p) => String(p.accountId) === String(a.id)) || null,
})));
/* 内联表：账户名称 | 定向包(卡片：名称 + ID + ×) | 操作「添加」 */
const projAudienceRows = computed(() => selectedAccounts.value.map((a) => ({
  account: a.name,
  accountId: a.id,
  pack: targetPackagePicked.value.find((p) => String(p.accountId) === String(a.id)) || null,
})));
/* 线上「选择事件资产」抽屉：候选资产按账户组织（mock：每账户同一套样例，取自线上截图） */
const eventAssetCatalog = [
  { id: '1882276296295515', name: '红果免费短剧', pkg: 'com.phoenix.read', projectCount: 0 },
  { id: '1882276296295516', name: '红果付费短剧', pkg: 'com.phoenix.read', projectCount: 3 },
  { id: '1882276296295517', name: '应用内激活', pkg: 'com.phoenix.read', projectCount: 12 },
  { id: '1882276296295518', name: '首次付费', pkg: 'com.phoenix.read', projectCount: 7 },
];
const eventAssetRows = computed(() => selectedAccounts.value.flatMap((a) => eventAssetCatalog.map((r) => ({
  ...r,
  /* 选择键：账户ID_资产ID（各账户资产独立，不能只用资产 ID） */
  key: `${a.id}_${r.id}`,
  accountId: a.id,
  accountName: a.name,
  pkgLine: `ID: ${r.id} 包名: ${r.pkg}`,
}))));
/* 已确认的事件资产选择：[{ accountId, accountName, assetId, assetName, pkgLine }] */
const eventAssetPicked = ref([]);
/* 内联表：账户 | 事件资产(含包名) | 操作 —— 只列出有选择的账户 */
const projEventRows = computed(() => eventAssetPicked.value.map((p) => ({
  account: p.accountName,
  accountId: p.accountId,
  asset: p.assetName,
  pkg: p.pkgLine,
})));
const eventAssetVisible = ref(false);
/* ---- 关联产品（线上「选择头条产品」）+ 直达链接 ---- */
const relatedVisible = ref(false);
/* ---- 广告基本信息面板：广告预算与出价 / 定位到指定段 ---- */
const adBudgetVisible = ref(false);
/* ---- 搜索快投（新建项目） ---- */
const searchForm = reactive({ keyword: '', bid_coef: 'OFF', extend: 'OFF', service: false });
/* 关键词选择（「添加关键词」抽屉） */
const keywordVisible = ref(false);
const searchKeywords = ref([]);
function openKeywordEditor() { keywordVisible.value = true; }
function clearKeyword() {
  searchKeywords.value = [];
  searchForm.keyword = '';
}
function onKeywordConfirm({ keywords }) {
  searchKeywords.value = [...keywords];
  searchForm.keyword = keywords.length
    ? keywords.slice(0, 2).join('、') + (keywords.length > 2 ? ` 等${keywords.length}个` : '')
    : '';
  if (keywords.length) ElMessage.success(`已添加 ${keywords.length} 个关键词`);
}
/* 广告预算与出价汇总条（线上灰色条） */
const adBudgetSummary = computed(() => ({
  bid_strategy: { STABLE: '稳定成本（常规版）', COST_CAP: '成本上限（常规版）', MAX_CONV: '最大转化', CONTROL_COST: '控成本投放' }[adBudget.bid_strategy] || '',
  optimize_goal: { APP_PAY: 'app内付费/无', ACTIVATE: '激活/无' }[adBudget.optimize_goal] || '',
  deep_bid_mode: { NONE: '无', DOUBLE: '双出价' }[adBudget.deep_bid_mode] || '',
  pay_mode: { OCPM: '目标转化出价-按展示付费', CPC: '目标转化出价-按点击付费' }[adBudget.pay_mode] || '',
}));
/* ---- 广告基本信息：直达链接行 / 行动号召输入 ---- */
/* 监测链接组（线上「选择巨量后台监测链接组」三栏抽屉 → BatchLinkGroupDrawer）
 * 两个入口共用：分包与监测活动 →「选择巨量后台监测连接组」；选择分包和链接组 →「选择监测链接组」 */
const linkGroupVisible = ref(false);
const linkGroupTitle = ref('选择巨量后台监测连接组');
const linkGroupInitialAccount = ref('');
function openMonitorGroup(title, accountId) {
  linkGroupTitle.value = title || '选择巨量后台监测连接组';
  linkGroupInitialAccount.value = accountId ?? '';
  linkGroupVisible.value = true;
}
/* 线上样例：每个账户一个分组 url，组下若干子链接组（类型 自建） */
const linkGroupCatalog = {
  url: 'https://ugapk.com/YG9EX',
  children: [
    { name: 'YG9EX-短剧-单激活-安卓-{acc}户', type: '自建', projects: 0 },
    { name: 'YG9EX-短剧-注册-安卓-{acc}户', type: '自建', projects: 2 },
    { name: 'YG9EX-短剧-付费-安卓-{acc}户', type: '自建', projects: 5 },
  ],
};
/* 按账户分组的树：[{ key, accountId, accountName, url, projects, children:[{ key, accountId, name, type, projects }] }] */
const linkGroupRows = computed(() => selectedAccounts.value.map((a) => {
  /* 账户名末尾的序号（如 红果-央广-199 → 199），没有则用账户 id */
  const acc = (a.name.match(/-(\d+)$/) || [])[1] || a.id;
  const children = linkGroupCatalog.children.map((c) => ({
    key: `${a.id}_${c.name}`,
    accountId: a.id,
    name: c.name.replace('{acc}', acc),
    type: c.type,
    projects: c.projects,
  }));
  return {
    key: `${a.id}_${linkGroupCatalog.url}`,
    isGroup: true,
    accountId: a.id,
    accountName: a.name,
    url: linkGroupCatalog.url,
    projects: children.reduce((n, c) => n + c.projects, 0),
    children,
  };
}));
/* 已确认：[{ key, accountId, accountName, url, name }] */
const linkGroupPicked = ref([]);
/* 创意组件候选（线上：附加创意组件启用后带出） */
const extraComponentOptions = [
  { id: 'ec_1', name: '答题组件' },
  { id: 'ec_2', name: '播放器组件' },
  { id: 'ec_3', name: '点赞组件' },
];
/* 直达链接来源切换：匹配方式只在「动态链接生成」下出现 */
function onLinkSourceChange(val) {
  if (val === 'LP_AUTO') form.ad.link_match_mode = '';
}
/* 附加创意组件启用 → 带出选择器，并把匹配方式口径切成创意组件 */
function onExtraComponentChange(val) {
  if (val === 'ON') {
    form.ad.link_match_mode = 'ACCOUNT';
    form.ad.extra_component_ids = [];
  } else {
    form.ad.extra_component_ids = [];
  }
}
const adLinkRows = ref([
  { account: '央广-雷盟-知乎-APP内付费-124-792335571-在投', accountId: '1873758649506203', url: 'zhhuz://market/paid_column/...' },
  { account: '央广-雷盟-知乎-APP内付费-118-792335571-在投', accountId: '1873758652234324', url: 'zhhuz://market/paid_column/...' },
  { account: '央广-雷盟-知乎-APP内付费-116-792335571-在投', accountId: '1873758652954056', url: 'zhhuz://market/paid_column/...' },
  { account: '央广-雷盟-知乎-APP内付费-120-792335571-在投', accountId: '1873758651659018', url: 'zhhuz://market/paid_column/...' },
]);
function removeAdLink(row) {
  row.url = '';
}
const ctaInput = ref('');
const ctaTemplate = ref('');
function onPickMainImage() {
  const rest = images.filter((im) => !form.ad.product_main_images.includes(im.id));
  if (!rest.length) { ElMessage.warning('产品主图最多 10 张'); return; }
  form.ad.product_main_images = [...form.ad.product_main_images, rest[0].id].slice(0, 10);
}
function addCtaTags() {
  const tags = String(ctaInput.value || '').split(/[\s,，]+/).map((t) => t.trim()).filter(Boolean);
  if (!tags.length) { ElMessage.warning('请输入行动号召文案'); return; }
  form.ad.cta_tags = [...new Set([...(form.ad.cta_tags || []), ...tags])].slice(0, 10);
  ctaInput.value = '';
}
/* 线上问号气泡文案（实测） */
const TIPS = {
  bid_strategy: '代表当前项目内全部广告的成本考量及出价方式',
  project_budget: '当前项目内全部广告可消耗的最大预算，项目预算撞线后广告即使预算未消耗完成也会停投',
  app_store: '应用商店直投勾选后，将优先跳转目标应用对应手机系统应用商店安装详情页，跳转失败则使用下载链接下载。请确保投放的应用在应用商店内已上架。',
  auto_truncate: '使用通配符后可能存在名称过长问题，勾选后系统将自动截断超出部分的内容。（注意：自动截断后可能存在同名风险）',
  ladder_bid: '阶梯出价是指根据您的出价范围，在生成的项目中做等差分配出价；随机出价是指会在出价范围内随机分配出价',
  deep_bid: '填写深度转化率后，将根据公式：出价/付费率 自动计算深度转化出价，您也可以手动填写深度出价',
};
/* 预估广告数浮层（线上：账户数 / 项目数 / 广告数） */
const adEstimate = computed(() => {
  const rows = est.value.rows || [];
  return { accounts: form.account_ids.length, projects: rows.length, ads: est.value.total || 0 };
});
const adBudget = reactive({
  config_mode: 'UNIFIED', bid_strategy: 'STABLE', optimize_goal: 'APP_PAY',
  deep_bid_mode: 'NONE', pay_mode: 'OCPM', folded: true, budget: '888888', bid: '39.5',
});
function openAdPanel(sectionId) {
  adVisible.value = true;
  nextTick(() => {
    const el = sectionId ? document.getElementById(sectionId) : null;
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
/* ---- 线上：手动输入监测链接 / 智投定向包 ---- */
const monitorLinkVisible = ref(false);
const targetPackageVisible = ref(false);
const targetPackageTitle = ref('智投定向包');
const targetPackageInitialAccount = ref('');
function openTargetPackage(accountId) {
  targetPackageInitialAccount.value = accountId ?? '';
  targetPackageVisible.value = true;
}
/* 线上样例（图1）：定向包名称 | 主体 | 智投项目 | 是否可用 */
const targetPackageCatalog = [
  { id: '17326901565', name: '红果短剧-定向', subject: '北京笔阁图书科技有限公司', project: '', type: '应用推广-Android', available: true, dot: false },
  { id: '17326901566', name: '红果定向-安卓', subject: '北京笔阁图书科技有限公司', project: '', type: '应用推广-Android', available: true, dot: true },
  { id: '17326901567', name: '红果定向-鸿蒙', subject: '北京笔阁图书科技有限公司', project: '', type: '应用推广-鸿蒙', available: true, dot: false },
];
/* 按账户展开：[{ key, accountId, accountName, id, name, subject, project, type, available }] */
const targetPackageRows = computed(() => selectedAccounts.value.flatMap((a) => targetPackageCatalog.map((p) => ({
  ...p,
  key: `${a.id}_${p.id}`,
  accountId: a.id,
  accountName: a.name,
}))));
/* 已确认：[{ key, accountId, accountName, id, name }] */
const targetPackagePicked = ref([]);
function onTargetPackageConfirm(rows) {
  targetPackagePicked.value = rows;
  form.project.audience_package_id = rows[0]?.id ?? null;
  if (rows.length) ElMessage.success(`已选择 ${rows.length} 个定向包`);
}
function removeTargetPackage(accountId) {
  targetPackagePicked.value = targetPackagePicked.value.filter((p) => String(p.accountId) !== String(accountId));
}
/* 兼容旧引用（跳转新建智投定向包） */
function goCreateTargeting() {
  ElMessage.success('已跳转至智投定向包新建（原型模拟）');
  router.push({ name: 'asset-list', query: { kind: 'orientation' } });
}
const monitorLink = reactive({
  show: 'OFF', touch: 'OFF', touchUrl: '', play: 'OFF',
  playDone: 'OFF', effectivePlay: 'OFF', activate: 'OFF',
});
function confirmMonitorLink() {
  ElMessage.success('监测链接配置已保存（原型模拟）');
  monitorLinkVisible = false;
}
const deeplinkVisible = ref(false);
/* ---- 选择头条产品（线上弹窗）：账户 → 商品库(可刷新) → 关键词 → 商品复选列表(分页) → 右侧已选 ---- */
const RELATED_PAGE_SIZE = 7;
const relatedForm = reactive({
  version: 'COMMON',
  account: '',
  library: '短漫剧商品库',
  keyword: '',
  picked: [],
  /* 弹窗打开前的已选快照：取消 / 关闭时回滚 */
  snapshot: [],
  versionSnapshot: 'GENERAL',
});
const relatedPage = ref(1);
const deeplinkForm = reactive({ url: '' });
/* 商品库候选：线上「短漫剧商品库」等，按所选账户返回 */
const relatedLibraries = ref(['短漫剧商品库', '教育商品库', '小说商品库']);
/* 商品候选池：按线上图1 的 7 条样例 + 分页需要补足的多页数据 */
const relatedProducts = ref([
  { id: '7700453656538714393', name: '刘施一说送了命，离异残半小时做好', lib: '短漫剧商品库' },
  { id: '7708820574339877912', name: '末世重启后', lib: '短漫剧商品库' },
  { id: '7708073750129806361', name: '伤人追散我先冲', lib: '短漫剧商品库' },
  { id: '77007100125264350232', name: '重生升学季：我截亭学长躺局', lib: '短漫剧商品库' },
  { id: '7706798963717835801', name: '爱有归零，破局重生', lib: '短漫剧商品库' },
  { id: '77058921884591377433', name: '八季稻创下乡：我携药众闯江城', lib: '短漫剧商品库' },
  { id: '77008397711949919661', name: '全人类搬家，没人通知我', lib: '短漫剧商品库' },
  { id: '7575114750539861017', name: '天下第一·纵缔', lib: '短漫剧商品库' },
  { id: '7575114750539861018', name: '天下第二·问心', lib: '短漫剧商品库' },
  { id: '7575114750539861019', name: '小渔的爱', lib: '短漫剧商品库' },
  { id: '7575114750539861020', name: '知乎小说·会员专享', lib: '短漫剧商品库' },
  { id: '7575114750539861021', name: '红果急漫跑剧', lib: '短漫剧商品库' },
  { id: '7575114750539861022', name: '漫剧端原生·合集', lib: '短漫剧商品库' },
  { id: '7575114750539861023', name: '天下第三·归途', lib: '短漫剧商品库' },
  { id: '7575114750539861024', name: '末世重启后·第二季', lib: '短漫剧商品库' },
  { id: '7575114750539861025', name: '爱有归零·续章', lib: '短漫剧商品库' },
  { id: 'edu_9201', name: '成人本科·高频考点精讲', lib: '教育商品库' },
  { id: 'edu_9202', name: '考研政治·冲刺串讲', lib: '教育商品库' },
  { id: 'edu_9203', name: '教师资格证·面试实战', lib: '教育商品库' },
  { id: 'nov_9301', name: '知乎盐选·短篇合集', lib: '小说商品库' },
  { id: 'nov_9302', name: '盐选专栏·悬疑推理', lib: '小说商品库' },
  { id: 'nov_9303', name: '盐选专栏·职场成长', lib: '小说商品库' },
]);
/* 当前筛选命中的商品（通用版按商品库过滤；升级版无商品库概念，只按关键词） */
const relatedFiltered = computed(() => {
  const lib = relatedForm.library;
  const kw = relatedForm.keyword.trim();
  const byLib = relatedForm.version === 'COMMON';
  return relatedProducts.value.filter((p) => {
    if (byLib && lib && p.lib !== lib) return false;
    if (kw && !(p.name.includes(kw) || p.id.includes(kw))) return false;
    return true;
  });
});
/* 当前页要展示的商品 */
const relatedList = computed(() => {
  const start = (relatedPage.value - 1) * RELATED_PAGE_SIZE;
  return relatedFiltered.value.slice(start, start + RELATED_PAGE_SIZE);
});
const relatedTotal = computed(() => relatedFiltered.value.length);
/* 线上列表为单选：picked 仍用数组存储（与 form.project.product_ids 对齐），这里做单值代理 */
const relatedPickedSingle = computed({
  get: () => (relatedForm.picked.length ? relatedForm.picked[0] : ''),
  set: (v) => { relatedForm.picked = v ? [v] : []; },
});
/* 打开弹窗：带入已选，账户默认取第一个已选媒体账户（由 @open 触发） */
function openRelatedDialog() {
  relatedForm.snapshot = (form.project.product_ids || []).slice();
  relatedForm.picked = (form.project.product_ids || []).slice();
  /* 版本以项目抽屉里「产品版本」字段为准（UPGRADE=升级版 / GENERAL=通用版） */
  relatedForm.version = form.project.product_version === 'UPGRADE' ? 'UPGRADE' : 'COMMON';
  relatedForm.versionSnapshot = form.project.product_version;
  if (!relatedForm.account && selectedAccounts.value.length) relatedForm.account = selectedAccounts.value[0].id;
  if (!relatedForm.library) relatedForm.library = relatedLibraries.value[0] || '';
  relatedPage.value = 1;
}
/* 取消 / 右上角关闭：线上不保存改动，恢复打开前的已选与产品版本 */
function onRelatedClosed() {
  relatedForm.picked = relatedForm.snapshot.slice();
  form.project.product_version = relatedForm.versionSnapshot;
  relatedForm.keyword = '';
  relatedPage.value = 1;
}
/* 已选面板里按 id 回显名称 */
function relatedNameOf(id) {
  const p = relatedProducts.value.find((x) => String(x.id) === String(id));
  return p ? p.name : (productOptions.value.find((x) => String(x.id) === String(id)) || {}).name || String(id);
}
function removeRelatedPicked(id) {
  relatedForm.picked = relatedForm.picked.filter((x) => x !== id);
}
function onRelatedVersionChange() {
  relatedPage.value = 1;
  /* 切换版本后商品库口径不同，清掉已选避免带入另一版本的商品；并同步回项目抽屉的「产品版本」 */
  relatedForm.picked = [];
  form.project.product_version = relatedForm.version === 'UPGRADE' ? 'UPGRADE' : 'GENERAL';
}
function clearRelatedAssets() {
  relatedForm.picked = [];
}
function onRelatedRefresh() {
  relatedPage.value = 1;
  ElMessage.success(`已刷新「${relatedForm.library || '全部'}」商品库（原型模拟）`);
}
function onRelatedSearch() {
  relatedPage.value = 1;
}
function confirmRelated() {
  if (!relatedForm.picked.length) { ElMessage.warning('请选择产品'); return; }
  form.project.product_ids = relatedForm.picked.slice();
  form.ad.product_ids = relatedForm.picked.slice();
  ElMessage.success(`已关联 ${relatedForm.picked.length} 个产品`);
  relatedVisible.value = false;
}
function confirmDeeplink() {
  if (!deeplinkForm.url.trim()) { ElMessage.warning('请输入 Deeplink'); return; }
  ElMessage.success('Deeplink 已保存（原型模拟）');
  deeplinkVisible = false;
}
const sectionVisible = ref(false);
const sectionKey = ref('');
const sectionTitle = computed(() => ({
  related: '关联产品', monitor: '分配或监测活动', targeting: '定向包', budget: '项目预算与出价',
}[sectionKey.value] || ''));
/* 线上：获取定向详情为行内展开（加载态 + 更新时间），不弹面板 */
const targetingLoading = ref(false);
const targetingDetailTime = ref('');
/* R111：多账户时定向包列表不能把「新建项目」列撑高 —— 默认只显示 1~2 条，
 * 点「获取定向详情」后在原矩形内展开并用垂直滚动条查看（列高保持不变）。
 * 做法：记录折叠态的实际高度作为展开后的 max-height，展开时容器高度被钳住，只出滚动条。 */
const targetingExpanded = ref(false);
const TARGETING_PREVIEW_COUNT = 2;
const targetingBoxRef = ref(null);
const targetingMaxH = ref(84);
const targetingShownAccounts = computed(() => (
  targetingExpanded.value ? selectedAccounts.value : selectedAccounts.value.slice(0, TARGETING_PREVIEW_COUNT)
));
/* 折叠态高度随账户名长度变化，账户变化后重新量一次 */
function syncTargetingMaxH() {
  nextTick(() => {
    const el = targetingBoxRef.value;
    if (!el || targetingExpanded.value) return;
    const h = el.scrollHeight;
    if (h > 0) targetingMaxH.value = h;
  });
}
function fetchTargetingDetail() {
  targetingLoading.value = true;
  setTimeout(() => {
    targetingLoading.value = false;
    targetingExpanded.value = true;
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    targetingDetailTime.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }, 700);
}
function openSection(key) { sectionKey.value = key; sectionVisible.value = true; }
function toggleCreateMode() {
  form.create_mode = form.create_mode === 'NEW' ? 'EXIST' : 'NEW';
  ensureAdRuleAvailable();
}
const productPool = [
  { id: 'p_1', name: '红果急漫跑剧' },
  { id: 'p_2', name: '短剧-通用包' },
  { id: 'p_3', name: '应用-通用包' },
];
const targetingPool = [
  { id: 't_1', name: '红果-央广-46', desc: '打通数据-策略' },
  { id: 't_2', name: '通用定向-安卓', desc: '打通数据-策略' },
];
const selectedTargetings = computed(() => {
  const ids = (form.project.targeting_ids || []).map(String);
  return targetingPool.filter((t) => ids.includes(String(t.id)));
});
const objectiveLabel = computed(() => ({
  APP: '应用推广', GAME: '游戏推广', MINI_APP: '小程序推广',
  LINK: '销售线索', SHOP: '电商', CONTENT: '内容营销', LIVE: '直播',
}[form.project.objective] || form.project.objective || '—'));
/* ---- 预览区（线上：账户页签 + 项目/广告 两级表头 + 统计条） ---- */
const previewAccountIdx = ref(0);
const previewAccounts = computed(() => {
  const list = preview.value?.accounts || [];
  return list.map((a) => {
    const hit = selectedAccounts.value.find((s) => String(s.id) === String(a.id));
    return { ...a, name: hit ? hit.name : (a.name || a.id) };
  });
});
const previewStats = computed(() => {
  const rows = est.value.rows || [];
  const projectCount = rows.reduce((sum, r) => sum + Math.max(0, Number(r.projects) || 0), 0);
  /* 与 PRD 7.4 / 预览表一致，超过 5000 条只按前 5000 条提交 */
  const adCount = Math.min(5000, Math.max(0, (est.value.total || 0) - deletedAdKeys.value.length));
  return {
    project_count: projectCount,
    ad_count: adCount,
    selected_project: `${projectCount}/200`,
    new_ad_count: `${adCount}/500`,
    ad_quota: `${adCount}/40`,
  };
});
/* 预览区已删除的广告行（删除广告后不再展示，统计同步变化） */
const deletedAdKeys = ref([]);
/* 广告资产单元格：线上为多行文本，按分隔拆行 */
function adAssetLines(text) {
  return String(text || '').split(/\s(?=[^\s：]{2,}：)/).map((s) => s.trim()).filter(Boolean);
}
/* 预览区批量改名结果（批量操作 → 修改广告名称 / 修改项目名称 真实写回预览表格） */
const renamedAdNames = ref({});
const renamedProjectNames = ref({});
const previewRows = computed(() => {
  const idx = previewAccountIdx.value;
  const acc = previewAccounts.value[idx];
  if (!acc) return [];
  /* 广告条数与右上角「预估生成」口径一致 */
  /* PRD 7.4：预览最多保留前 5000 条，避免大组合量把页面渲染拖死；提交端仍按完整总量切任务 */
  const n = Math.min(5000, Math.max(1, (est.value.rows[idx] || {}).ads || (acc.ads_detail || []).length || 1));
  const src = acc.ads_detail || [];
  const out = [];
  const project = {
    ...(acc.project || {}),
    name: renamedProjectNames.value[idx] || (acc.project && acc.project.name) || '',
  };
  for (let i = 0; i < n; i += 1) {
    const key = `${previewAccountIdx.value}-${i}`;
    if (deletedAdKeys.value.indexOf(key) >= 0) continue;
    const base = src[i] || src[src.length - 1] || {};
    const ad = {
      name: renamedAdNames.value[key] || base.name || `广告-${i + 1}`,
      materials: base.materials || '已选：10个素材',
      title_pack: base.title_pack || '红果',
      assets: base.assets || acc.project?.assets || '',
      status: base.status || '待提交',
    };
    out.push({ g: { project }, ad, span: n, first: out.length === 0, key });
  }
  return out;
});
/* 项目侧（含勾选列）在组内首行做跨行合并，其余行隐藏（span-method 返回 [rowspan, colspan]） */
function previewSpanMethod({ row, columnIndex }) {
  if (columnIndex <= 4) return row.first ? [row.span, 1] : [0, 1];
  return [1, 1];
}
/* 勾选状态放在响应式 Set 里（computed 产出的普通对象改字段不触发更新，会导致勾不上） */
const previewChecked = reactive(new Set());
const previewAllChecked = computed(() => previewRows.value.length > 0 && previewRows.value.every((r) => previewChecked.has(r.key)));
const previewIndeterminate = computed(() => previewRows.value.some((r) => previewChecked.has(r.key)) && !previewAllChecked.value);
/* 项目级勾选：勾中即选中该项目下全部广告 */
const previewProjectChecked = computed(() => previewRows.value.length > 0 && previewRows.value.every((r) => previewChecked.has(r.key)));
function setRowChecked(key, val) {
  if (val) previewChecked.add(key); else previewChecked.delete(key);
}
function setProjectChecked(val) {
  previewRows.value.forEach((r) => {
    if (val) previewChecked.add(r.key); else previewChecked.delete(r.key);
  });
}
function toggleAllAd(val) {
  previewRows.value.forEach((r) => {
    if (val) previewChecked.add(r.key); else previewChecked.delete(r.key);
  });
}
/* 批量改名：预览区勾选后经「批量操作 → 修改广告名称 / 修改项目名称」打开 */
const renameVisible = ref(false);
const renameRows = ref([]);
const renameType = ref('ad');
async function onPreviewBatch(cmd) {
  const picked = previewRows.value.filter((r) => previewChecked.has(r.key));
  if (!picked.length) { ElMessage.warning('请先勾选需要操作的广告'); return; }
  if (cmd === 'delAd') {
    try {
      await ElMessageBox.confirm(`确定删除选中的 ${picked.length} 条广告吗？`, '提示', {
        type: 'warning',
        confirmButtonText: '确定',
        cancelButtonText: '取消',
      });
    } catch (e) {
      return;
    }
    deletedAdKeys.value = [...deletedAdKeys.value, ...picked.map((r) => r.key)];
    previewChecked.clear();
    ElMessage.success(`已删除 ${picked.length} 条广告`);
    return;
  }
  renameType.value = cmd === 'renameProject' ? 'project' : 'ad';
  renameRows.value = picked.map((r) => ({
    key: r.key,
    oldName:
      cmd === 'renameProject'
        ? (r.g && r.g.project && r.g.project.name) || ''
        : (r.ad && r.ad.name) || '',
  }));
  renameVisible.value = true;
}
function onRenameConfirm(payload) {
  const rows = (payload && payload.rows) || [];
  if (payload && payload.type === 'project') {
    const map = { ...renamedProjectNames.value };
    rows.forEach((r) => {
      map[String(r.key).split('-')[0]] = r.newName;
    });
    renamedProjectNames.value = map;
  } else {
    const map = { ...renamedAdNames.value };
    rows.forEach((r) => {
      map[r.key] = r.newName;
    });
    renamedAdNames.value = map;
  }
  const unit = payload && payload.type === 'project' ? '个项目' : '条广告';
  ElMessage.success(`已修改 ${rows.length} ${unit}名称`);
  renameVisible.value = false;
}
const submitting = ref(false);
const preview = ref(null);
const estOpen = ref(false);
const matTab = ref('manual');
const activeTab = ref(route.query.tab === 'strategy' ? 'strategy' : 'task');

// 弹窗 / 抽屉可见性
const acctVisible = ref(false);
const ruleVisible = ref(false);
const projVisible = ref(false);
const adVisible = ref(false);
/* R115：能力按钮 → 打开主抽屉并定位到对应分区（线上行为） */
const projFocus = ref('');
const adFocus = ref('');
function openProjSection(key) {
  projFocus.value = key;
  projVisible.value = true;
}
function openAdSection(key) {
  adFocus.value = key;
  adVisible.value = true;
}
const awemeVisible = ref(false);
const productVisible = ref(false);
const adSettingVisible = ref(false);
const matVisible = ref(false);
const titleVisible = ref(false);
const titleTab = ref('manual');
const titlePackRows = ref([
  { name: 'soul', reject: '--', suggest: '--', creator: '北京央广时代文化传播有限公司', ctr3: '14.66%', cost3: '9149.68', ctr90: '--', cost90: '--', count: 5, created: '2026-06-16 14:43:08' },
]);
const titleAccountRows = computed(() => selectedAccounts.value.map((a) => ({
  account: a.name,
  accountId: a.id,
  optimizer: '北京央广时代文化传播有限公司',
  reject: 0,
  suggest: 0,
})));
function clearTitlePicked() { form.ad.title_packs = []; }
function titleRandomPick(title) {
  ElMessage.success(`${title}完成`);
}
function addTitleDynRule() {
  form.titles.dyn_rules.push({ title_source: 'TITLE_PACK', count: 1 });
}
const lpVisible = ref(false);
/* 落地页类型决定后续字段（线上：选择已有落地页的几种类型才需要挑页面；动态生成/手动填写才要填名称与监测链接） */
const needsLandingPicker = computed(() => ['ORANGE', 'ORANGE_SITE', 'THIRDPARTY', 'COMMODITY'].includes(form.landing.landing_page_type));
const needsLandingDetail = computed(() => ['DYNAMIC', 'MANUAL'].includes(form.landing.landing_page_type));
const strategyVisible = ref(false);
const taskVisible = ref(false);
const saveVisible = ref(false);
const existingVisible = ref(false);

// 规则卡片（对齐线上「规则配置」弹窗，实机核对文案与联动关系）
const PROJECT_RULES = [
  { value: 'BY_TOTAL', label: '按总广告数/每项目广告数', desc: '根据生成的广告总数与项目内广告数上限，自动生成项目' },
  { value: 'BY_CREATIVE', label: '根据创意组生成', desc: '项目数量与创意组数量相等，项目中的广告都使用相同的素材' },
  { value: 'BY_TITLE', label: '根据标题包生成', desc: '项目数量与标题包数量相等，项目中的广告都使用相同的标题包' },
  { value: 'BY_COUNT', label: '指定数量', desc: '手动指定每个账户的项目数量' },
  { value: 'BY_ASSET', label: '按资产组', desc: '项目数量与资产组数量相等，项目中的广告都使用相同的资产组', disabled: true },
];
const AD_RULES = [
  { value: 'BY_CREATIVE', label: '按创意组数', desc: '基于创意组数生成广告，自动匹配标题包，标题包不足时循环使用' },
  { value: 'BY_CREATIVE_TITLE', label: '按创意组*标题包', desc: '基于创意组*标题包自动生成广告' },
  { value: 'BY_PROJECT_CREATIVE', label: '按项目数*创意组', desc: '基于项目数*创意组自动生成广告' },
  { value: 'BY_COUNT', label: '指定数量', desc: '先指定广告数量，自动循环使用素材和标题，多退少补' },
  { value: 'BY_CREATIVE_ASSET', label: '按创意组*资产组', desc: '基于创意组*资产组自动生成广告', disabled: true },
  { value: 'BY_CREATIVE_TITLE_ASSET', label: '按创意组*标题包*资产组', desc: '基于创意组*标题包*资产组自动生成广告', disabled: true },
];

/**
 * 广告生成规则是否置灰（对齐线上联动关系）：
 * 已有项目：前 4 条规则全部可用，仅资产组两条恒置灰；
 * 新建项目：可用性取决于「项目生成规则」——
 *   按创意组数      —— 仅「根据标题包生成」下不可用
 *   按创意组*标题包 —— 始终可用
 *   按项目数*创意组 —— 仅「指定数量」下可用
 *   指定数量        —— 仅「根据创意组生成」「指定数量」及已有项目下可用
 */
function isAdRuleDisabled(rule) {
  if (rule.disabled) return true;
  if (form.create_mode === 'EXIST') return false;
  switch (rule.value) {
    case 'BY_CREATIVE':
      return form.project_rule === 'BY_TITLE';
    case 'BY_CREATIVE_TITLE':
      return false;
    case 'BY_PROJECT_CREATIVE':
      return form.project_rule !== 'BY_COUNT';
    case 'BY_COUNT':
      return form.project_rule !== 'BY_CREATIVE' && form.project_rule !== 'BY_COUNT';
    default:
      return true;
  }
}

/** 广告规则说明文案：线上「指定数量」随项目生成规则切换两种表述 */
function adRuleDesc(rule) {
  if (rule.value !== 'BY_COUNT') return rule.desc;
  const byCreativeBase = form.create_mode === 'EXIST' || form.project_rule === 'BY_COUNT';
  return byCreativeBase
    ? '先基于创意组数生成广告，未达到指定生成的广告数量时，循环使用创意组；超过，则舍弃多余广告'
    : '先指定广告数量，自动循环使用素材和标题，多退少补';
}

/** 当前广告规则不可用时，自动回退到第一个可用规则（线上同款联动） */
function ensureAdRuleAvailable() {
  const cur = AD_RULES.find((r) => r.value === form.ad_rule);
  if (cur && !isAdRuleDisabled(cur)) return;
  const next = AD_RULES.find((r) => !isAdRuleDisabled(r));
  if (next) form.ad_rule = next.value;
}

// 「选择已有项目」筛选项（口径对齐线上「选择已有项目」抽屉，2026-11-17 实测）
const EX_OBJECTIVES = ['应用推广', '销售线索', '小程序', '电商', '快应用', '商品', '内容营销'];
// 子目标：随「推广目的」联动，线上未选推广目的时该条件不可用
const EX_SUB_OBJECTIVE_MAP = {
  应用推广: ['应用下载', '应用调起', '预约下载'], // 线上实测
  销售线索: ['线索收集', '线索提交', '私信咨询', '电话咨询'],
  小程序: ['小程序拉新', '小程序推广', '小程序下单'],
  电商: ['商品购买', '店铺购买', '店铺引流'],
  快应用: ['快应用拉新', '快应用推广'],
  商品: ['商品购买', '商品推广'],
  内容营销: ['内容互动', '粉丝增长', '直播推广'],
};
const EX_DELIVERY_MODES = ['手动投放', '自动投放(UBMax)'];
const EX_MARKETING_GOALS = ['短视频/图片', '直播'];
const EX_AD_TYPES = ['通投广告', '搜索广告'];
const EX_XING_TASKS = ['是', '否'];
// 状态：线上为二级联动（已完成 / 未投放 > 5 项 / 启用中）
const EX_STATUS_OPTIONS = [
  { value: '已完成', label: '已完成' },
  {
    value: '未投放',
    label: '未投放',
    children: [
      { value: '已暂停', label: '已暂停' },
      { value: '项目超出预算', label: '项目超出预算' },
      { value: '未达投放时间', label: '未达投放时间' },
      { value: '不在投放时段', label: '不在投放时段' },
      { value: '预算组超出预算', label: '预算组超出预算' },
    ],
  },
  { value: '启用中', label: '启用中' },
];
const EX_STATUS_PROPS = { expandTrigger: 'hover', checkStrictly: false, emitPath: false };

const accounts = ref([]);
const videos = ref([]);
const images = ref([]);
const titlePacks = ref([]);
const landingPages = ref([]);
const eventAssets = ref([]);
const audiencePackages = ref([]);
const orientationPackages = ref([]);
const products = ref([]);
const monitorActivities = ref([]);
const awemeList = ref([
  { aweme_id: 'dy8821001', nickname: '央广官方号' },
  { aweme_id: 'dy8821002', nickname: '智者天下官方号' },
]);

const acctFilter = reactive({ project: '', subject: '', developer: '', keyword: '', id_type: 'id' });
/* 开发者筛选项（线上：账户弹窗第三个筛选项） */
const developerOptions = computed(() => [...new Set((accounts.value || []).map((a) => a.developer_name).filter(Boolean))]);
const acctTemp = ref([]);
const acctTableRef = ref(null);
const acctSyncing = ref(false);
const acctPage = ref(1);
const acctPageSize = ref(20);
const acctJumpPage = ref('1');

// 批量搜索（账户ID / 账户名称，一行一个，最多 1000 条）
const batchVisible = ref(false);
const batchText = ref('');
const acctBatch = ref([]);
const batchGutterRef = ref(null);
const batchTypeLabel = computed(() => (acctFilter.id_type === 'name' ? '账户名称' : '账户ID'));
const batchKeywords = computed(() => batchText.value
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean)
  .slice(0, 1000));
const batchCount = computed(() => Math.max(1, batchKeywords.value.length));
const batchLineCount = computed(() => Math.max(1, batchText.value ? batchText.value.split('\n').length : 1));

// 选择任务弹窗
const taskFilter = reactive({ account_id: '', date_range: [], name_type: 'name', keyword: '' });
const taskPage = ref(1);
const taskPageSize = 10;
const taskJumpPage = ref('1');
const taskSelectedId = ref('');

// 选择已有项目抽屉
const exFilter = reactive({
  objective: '', sub_objective: '', delivery_mode: '', marketing_goal: '',
  ad_type: '', xing_task: '', status: '', name_type: 'name', keyword: '',
});
/** 子目标候选项：随推广目的联动（线上：未选推广目的时子目标为空且不可用） */
const exSubObjectives = computed(() => (exFilter.objective ? (EX_SUB_OBJECTIVE_MAP[exFilter.objective] || []) : []));
const exPage = ref(1);
const exPageSize = ref(20);
const exJumpPage = ref('1');
const exFilterFolded = ref(false);   // 筛选卡是否收起
const exShowCost = ref(false);       // 是否展示消耗/关联广告数
const exCostRange = ref([]);         // 消耗统计日期区间
// 抽屉内已勾选的项目（跨账户、跨筛选/翻页保留）
const exSelection = ref([]);
const exSelected = computed(() => exSelection.value);
const exTableRef = ref(null);

// 同步项目与广告弹窗（对齐线上 图3）
const syncVisible = ref(false);
const syncSearchType = ref('id');
const syncKeyword = ref('');
const syncChecked = ref([]);
const syncPage = ref(1);
const syncPageSize = ref(8);
const syncDateRange = ref([]);

// 保存策略组
const sgForm = reactive({ name: '', description: '' });

const form = reactive({
  name: '',
  account_ids: [],
  creative_project: '',
  create_mode: 'NEW',
  /* R113：广告预算 / 广告出价（广告信息抽屉用的是 form.ad_budget / form.ad_bid；
   * 线上已配置态的广告信息列会展示这两项） */
  ad_budget: 999999,
  ad_bid: 52,
  project_rule: 'BY_TOTAL',
  ad_rule: 'BY_CREATIVE',
  ads_limit_per_project: 100, // 每个项目广告数上限（项目生成规则=按总广告数/每项目广告数）
  ads_per_project: 100,        // 每个项目指定广告数（广告生成规则=指定数量）
  projects_per_account: 1,
  // 已有项目：[{ account_id, project_id }]
  existing_projects: [],
  uni_rule_mode: 'max_count',
  project: {
    asset_group: 'OFF',
    asset_group_assign: 'ALL',
    asset_group_ids: [],
    asset_group_names: [],
    goods_catalog: '',
    rta_strategy: '',
    quick_app_pkg: '',
    third_party_link_ids: [],
    link_group_id: null,
    blue_ocean: false,
    keyword_pack: [],
    smart_expand: false,
    bid_mode: 'LADDER',
    head_app: '',
    app_source: 'SINGLE',
    track_way: 'SUB_AND_MONITOR',
    launch_type: 'DIRECT',
    app_store_first: 'OFF',
    budget_mode: 'DAY',
    operation: 'ENABLE',
    objective: 'APP',
    landing_type: 'APP',
    app_promotion_type: 'DOWNLOAD',
    marketing_goal: 'VIDEO_AND_IMAGE',
    ad_type: 'ALL',
    delivery_mode: 'MANUAL',
    delivery_type: 'NORMAL',
    inner_promotion: 'OFF',
    asset_type: 'ORANGE',
    micro_promotion_type: 'BYTE_GAME',
    name: '',
    // 关联产品投放
    related_product: 'OFF',
    product_count: 1,
    product_version: 'UPGRADE',
    product_source: 'EXISTING',
    workbench_version: 'NEW',
    product_match_mode: 'PER_PROJECT',
    product_ids: [],
    // AIGC 动态创意
    aigc_creative: 'OFF',
    // 投放内容与目标
    star_task: 'OFF',
    event_asset_match: 'ALL',
    promote_carrier: 'MULTI',
    promote_content: '',
    quick_asset_name: '',
    quick_launch_type: 'DIRECT',
    goods_promote_type: 'LANDING',
    rta_redirect: 'OFF',
    rta_recommend: 'ONLY',
    third_party_monitor: 'OFF',
    third_party_source: 'LOCAL',
    third_party_match: 'ALL',
    preferred_media: ['DOUYIN'],
    night_filter: 'OFF',
    platform_types: ['APP_ANDROID'],
    platform_type: 'APP_ANDROID',
    itunes_id: '',
    harmony_app: '',
    app_name: '',
    track_link_source: 'EXIST',
    link_group_match: 'PER_ACCOUNT',
    link_group_id: null,
    download_type: 'DOWNLOAD_URL',
    launch_type: 'DIRECT',
    download_url: '',
    open_url: '',
    subscribe_url: '',
    data_dock_type: 'EVENT',
    event_callback_type: 'SDK',
    external_action: 'AD_CONVERT_TYPE_ACTIVE',
    deep_external_action: '',
    deep_bid_type: 'NONE',
    asset_ids: [],
    // 投放版位
    inventory_catalog: 'UNIVERSAL_SMART',
    inventory_type: ['INVENTORY_AWEME_FEED'],
    union_video_type: 'NONE',
    // 用户定向
    target_package_source: 'ACCOUNT',
    target_match_mode: 'PER_PROJECT',
    carrier_targeting: 'OFF',
    audience_package_id: null,
    district: 'NONE',
    geolocation: '',
    location_type: 'CURRENT',
    gender: 'NONE',
    age: [],
    interest_action_mode: 'NONE',
    action_days: 'DAYS_30',
    action_categories: [],
    action_words: '',
    include_packages: [],
    exclude_packages: [],
    retargeting_tags_include: [],
    retargeting_tags_exclude: [],
    hide_if_converted: 'NO_EXCLUDE',
    // 项目排期与预算
    schedule_config_mode: 'UNIFIED',
    schedule_time: 'LONG_TERM',
    schedule_period: 'ALL',
    timeSlots: Object.fromEntries(Array.from({ length: 7 }, (_, d) => [d + 1, []])),
    start_date: '',
    end_date: '',
    bid_strategy: 'STABLE_COST',
    pay_method: 'PRICING_OCPM',
    budget_config_mode: 'UNIFIED',
    budget_mode: 'BUDGET_MODE_DAY',
    budget: 300,
    bid_method: 'FIXED',
    bid: 30,
    project_name_mode: 'UNIFIED',
    auto_truncate: true,
    random_suffix: false,
  },
  ad: {
    operation: 'ENABLE',
    name_template: '{date}-{time}-{index}',
    // 推广身份
    aweme_source: 'MANUAL',
    aweme_match_mode: 'PER_AD',
    aweme_id: '',
    anchor_type: 'OFF',
    // 创意组件 / 行动号召
    extra_component: 'OFF',
    cta: '立即咨询',
    cta_tags: ['立即咨询'],
    cta_smart: false,
    // 产品信息
    product_info_mode: 'UNIFIED',
    product_name: '',
    product_main_images: [],
    product_sell_points: [],
    // 广告设置
    ad_setting_mode: 'UNIFIED',
    comment_disable: true,
    brand_switch: 'OFF',
    category: '',
    brand_name: '',
    second_brand_name: '',
    sell_points: [],
    link_id: '',
    dyn_link_id: '',
    product_desc: '',
    download_video: 'OFF',
    category: '',
    ad_name_mode: 'UNIFIED',
    ad_dynamic_index: false,
    ad_auto_truncate: true,
    ad_random_suffix: false,
    // 兼容旧字段（素材/标题/落地页在独立抽屉）
    video_ids: [],
    video_mode: 'CREATIVE_IMAGE_MODE_VIDEO_VERTICAL',
    image_ids: [],
    image_mode: 'CREATIVE_IMAGE_MODE_SMALL',
    title_packs: [],
    landing_page_id: null,
    aweme_setting_type: 'MANUAL',
    source: 'SOURCES_SELF',
    ad_download_status: 'DOWNLOAD_STATUS_ALLOW',
    pricing: 'PRICING_OCPM',
    cpa_bid: 30,
    deep_cpabid: 20,
    roi_goal: 1,
    first_roi_goal: 1,
    auto_extend: true,
    keywords: [{ word: '', match_type: 'EXTENSIVE', bid: 1 }],
  },
  materials: {
    pick_mode: 'MANUAL',
    assign_rule: 'REUSE',
    upload_scope: 'ADVERTISER',
    home_visibility: 'ALWAYS',
    separate_layout: 'OFF',
    material_types: ['VIDEO'],
    guide_video: 'OFF',
    // 每个创意组配置（即单个广告内的素材数量）
    group_video_count: 1,
    group_image_count: 1,
    group_text_count: 1,
    group_name_template: '',
    ad_material_count_mode: 'UNIFIED',
    insufficient_rule: 'SKIP',
    dynamic_rules: [],
    creative_groups: [{ name: '创意组01', tab: 'video', videos: [], images: [], text_images: [] }],
  },
  titles: {
    pick_mode: 'MANUAL',
    title_source: 'TITLE_PACK',
    title_pack_ids: [],
    assign_rule: 'REUSE',
    reject_count: 0,
    suggest_count: 0,
    dyn_count_mode: 'UNIFIED',
    dyn_count: 1,
    dyn_rule_match: 'ALL',
    dyn_shortage: 'SKIP',
    dyn_rules: [],
  },
  landing: {
    landing_page_type: 'ORANGE',
    landing_page_way: 'REGISTERED',
    landing_page_url: '',
    per_ad_count: 1,
    landing_page_rule: 'ALL',
    landing_page_id: null,
    landing_page_name: '',
    track_url: '',
    download_type: 'DOWNLOAD_URL',
    launch_type: 'DIRECT_OPEN',
    download_url: '',
    deeplink_url: '',
  },
});

/* 页面默认态快照：顶部「已选「策略」/「任务」」末尾 × 点击后回到该状态（清空所有已填内容） */
const FORM_SNAPSHOT = JSON.parse(JSON.stringify(form));
function resetPage() {
  /* 保留已选的媒体账户，其余内容回到默认态 */
  const keepAccounts = [...form.account_ids];
  Object.assign(form, JSON.parse(JSON.stringify(FORM_SNAPSHOT)));
  form.account_ids = keepAccounts;
  strategyGroup.value = null;
  taskSelectedId.value = '';
  pickedKind.value = '';
  preview.value = null;
  deletedAdKeys.value = [];
  renamedAdNames.value = {};
  renamedProjectNames.value = {};
  previewChecked.clear();
  previewAccountIdx.value = 0;
  estOpen.value = false;
  activeTab.value = 'task';
  taskVisible.value = false;
  strategyVisible.value = false;
  if (route.query.strategy) {
    const q = { ...route.query };
    delete q.strategy;
    router.replace({ query: q });
  }
  ElMessage.success('已清除当前配置，恢复默认状态');
}

// ---- 摘要 ----
// 当前媒体类型下的媒体账户（选择媒体账户弹窗只展示本媒体的账户）
const mediaAccounts = computed(() => accounts.value.filter((a) => (a.media || 'upgrade') === media.value));
const selectedAccounts = computed(() => accounts.value.filter((a) => form.account_ids.includes(a.id)));
const accountSummary = computed(() => {
  if (!form.account_ids.length) return '请选择媒体账户';
  // 只展示第一个账户名称，其余通过鼠标移入浮层查看
  return selectedAccounts.value[0]?.name || '请选择媒体账户';
});
/* R111：账户增减后重置定向包折叠态并重测折叠高度（watch 源必须放在 selectedAccounts 之后，避免 TDZ） */
watch(() => selectedAccounts.value.length, () => {
  targetingExpanded.value = false;
  syncTargetingMaxH();
});
/* 线上摘要用短文案（与线上「展开」后的展示一致） */
const SHORT_LABEL = {
  marketing: { VIDEO_AND_IMAGE: '短视频/图片', LIVE: '直播' },
  schedule: { LONG_TERM: '长期投放', CUSTOM: '自定义' },
  period: { ALL: '不限', CUSTOM: '指定时间段' },
  bid: {
    STABLE_COST: '稳定成本（常规版）', STABLE_UPGRADE: '稳定成本（升级版）',
    VOLUME: '放量投放', BEST_COST: '最优成本', MAX_CONVERT: '最大转化',
  },
  callback: { SDK: '应用SDK回传', API: '应用API回传' },
  download: { DOWNLOAD_URL: '直接下载', EXTERNAL_URL: '落地页下载' },
  optimize: { AD_CONVERT_TYPE_ACTIVE: '激活', AD_CONVERT_TYPE_PAY: '付费', AD_CONVERT_TYPE_APP_ORDER: 'APP下单' },
};
/* R112：已有项目模式 —— 首列回显已选项目列表（线上：账户名 14px #333 换行 + 项目名 12px #666 + 右侧 × 移除） */
const isExistMode = computed(() => form.create_mode === 'EXIST');
const selectedExistingList = computed(() => (form.existing_projects || []).map((x) => {
  const p = (existingProjects || []).find((it) => (
    String(it.id) === String(x.project_id) || String(it.project_id) === String(x.project_id)
  )) || null;
  const acc = selectedAccounts.value.find((a) => String(a.id) === String(x.account_id)) || null;
  return {
    key: `${x.account_id}-${x.project_id}`,
    account_id: x.account_id,
    project_id: x.project_id,
    account_name: acc ? acc.name : `账户 ${x.account_id}`,
    name: p ? p.name : `项目 ${x.project_id}`,
  };
}));
/** 移除已选项目；全部移除后回到「新建项目」模式 */
function removeExistingProject(it) {
  form.existing_projects = (form.existing_projects || []).filter(
    (x) => !(String(x.account_id) === String(it.account_id) && String(x.project_id) === String(it.project_id))
  );
  if (!form.existing_projects.length) form.create_mode = 'NEW';
}
const projectInfo = computed(() => {
  /* 已有项目模式：回显所选已有项目（多选时取第一个） */
  if (form.create_mode === 'EXIST' && (form.existing_projects || []).length) {
    const picked = form.existing_projects[0];
    const p = (existingProjects || []).find((x) => String(x.id) === String(picked.project_id)) || {};
    return {
      name: p.name || '—',
      budget: p.cost ? `${p.cost}元` : '—',
      bid: '—',
      deep_bid: '无',
      objective: p.objective || '—',
      sub_objective: p.sub_objective || '—',
      marketing_goal: p.marketing_goal || '—',
      delivery_mode: p.delivery_mode || '—',
      ad_type: p.ad_type || '—',
      delivery_type: p.delivery_type || '—',
      optimize_goal: p.optimization_goal || '—',
      deep_optimize_goal: '无',
      deep_optimize_mode: '无',
      ad_position: p.position || '—',
      related_product: '启用',
      launch_type: '直接调起',
      download_type: '直接下载',
      callback_type: '应用API回传',
      delivery_form: '今日头条、西瓜视频、抖音、番茄小说',
      schedule_time: '长期投放',
      schedule_period: '不限',
      search_keyword: '启用',
      bid_strategy: SHORT_LABEL.bid[p.bid_strategy] || p.bid_strategy || '—',
    };
  }
  const f = form.project;
  const labelOf = (arr, v) => (arr.find((x) => x.value === v) || {}).label || '—';
  const ea = (externalActionOptions.value || []).find((x) => x.value === f.external_action);
  return {
    name: f.name || '—',
    budget: ['OFF', 'UNLIMIT'].includes(f.budget_mode) ? '不限' : `${f.budget ?? '—'}元`,
    bid: f.bid ? `${f.bid}元` : '无',
    deep_bid: f.deep_bid ? `${f.deep_bid}元` : '无',
    objective: objectiveLabel.value || '—',
    sub_objective: f.objective === 'APP' ? labelOf(APP_PROMOTION_TYPES, f.app_promotion_type) : '—',
    marketing_goal: SHORT_LABEL.marketing[f.marketing_goal] || labelOf(MARKETING_GOALS, f.marketing_goal),
    delivery_mode: labelOf(DELIVERY_MODE_EXTRA, f.delivery_mode),
    ad_type: labelOf(AD_TYPES, f.ad_type),
    delivery_type: labelOf(AD_DELIVERY_TYPES, f.delivery_type),
    optimize_goal: ea ? ea.label : '激活',
    deep_optimize_goal: f.deep_external_action ? labelOf(DEEP_ACTIONS, f.deep_external_action) : '无',
    deep_optimize_mode: '无',
    ad_position: labelOf(INVENTORY_CATALOGS, f.inventory_catalog),
    related_product: f.related_product === 'ON' ? '启用' : '不启用',
    launch_type: f.launch_type === 'DIRECT' ? '直接调起' : (SHORT_LABEL.download[f.download_type] || labelOf(DOWNLOAD_TYPES, f.download_type)),
    download_type: SHORT_LABEL.download[f.download_type] || labelOf(DOWNLOAD_TYPES, f.download_type),
    callback_type: SHORT_LABEL.callback[f.event_callback_type] || '应用API回传',
    delivery_form: f.promote_carrier === 'MULTI' ? '今日头条、西瓜视频、抖音、番茄小说' : '抖音',
    schedule_time: SHORT_LABEL.schedule[f.schedule_time] || '长期投放',
    schedule_period: SHORT_LABEL.period[f.schedule_period] || '不限',
    search_keyword: '不启用',
    bid_strategy: SHORT_LABEL.bid[f.bid_strategy] || '稳定成本（常规版）',
  };
});
const projectBudgetText = computed(() => (
  ['OFF', 'UNLIMIT'].includes(form.project.budget_mode) ? '不限' : `${form.project.budget ?? '—'}元`
));
const projectBidText = computed(() => (form.project.bid ? `${form.project.bid}元` : '无'));
const projectDeepBidText = computed(() => (form.project.deep_bid ? `${form.project.deep_bid}元` : '无'));
const ruleSummary = computed(() => {
  const ar = AD_RULES.find((r) => r.value === form.ad_rule)?.label || '';
  const pr = PROJECT_RULES.find((r) => r.value === form.project_rule)?.label || '';
  return `项目规则：${pr} 广告规则：${ar}`;
});
const externalActionLabel = computed(() => {
  const all = Object.values(EXTERNAL_ACTIONS).flat();
  return all.find((o) => o.value === form.project.external_action)?.label || form.project.external_action;
});
const projectSummary = computed(() => {
  const lines = [];
  if (form.project.name) lines.push(`项目名称：${form.project.name}`);
  if (externalActionLabel.value) lines.push(`优化目标：${externalActionLabel.value}`);
  return lines;
});
const selectedVideos = computed(() => videos.value.filter((v) => form.ad.video_ids.includes(v.id)));
const selectedImages = computed(() => images.value.filter((i) => form.ad.image_ids.includes(i.id)));
const materialCount = computed(() => selectedVideos.value.length + selectedImages.value.length);
const selectedTitlePacks = computed(() => titlePacks.value.filter((t) => form.ad.title_packs.includes(t.id)));
/* 标题包列逐条展示标题文案（线上：一行一条标题 + ×） */
const selectedTitles = computed(() => selectedTitlePacks.value.flatMap((p) => (p.titles || []).map((t, i) => ({ id: `${p.id}-${i}`, text: t, packId: p.id, index: i }))));
function removeTitleText(row) {
  const p = selectedTitlePacks.value.find((x) => x.id === row.packId);
  if (!p) return;
  p.titles.splice(row.index, 1);
  if (!p.titles.length) form.ad.title_packs = form.ad.title_packs.filter((id) => id !== p.id);
}
const titleCount = computed(() => selectedTitlePacks.value.reduce((n, t) => n + (t.titles?.length || 1), 0));
const landingSelected = computed(() => !!form.ad.landing_page_id);
const landingSummary = computed(() => landingPages.value.find((l) => l.id === form.ad.landing_page_id)?.title || '');
const landingUrl = computed(() => landingPages.value.find((l) => l.id === form.ad.landing_page_id)?.url || '');

const projectOptions = computed(() => [...new Set(mediaAccounts.value.map((a) => a.project))]);
const filteredAccounts = computed(() => {
  let rows = mediaAccounts.value;
  if (acctFilter.project) rows = rows.filter((a) => a.project === acctFilter.project);
  if (acctFilter.subject) rows = rows.filter((a) => (a.subject || subject) === acctFilter.subject);
  if (acctFilter.developer) rows = rows.filter((a) => a.developer_name === acctFilter.developer);
  // 批量搜索：每行一个关键词，精确匹配账户ID 或 账户名称
  if (acctBatch.value.length) {
    const set = new Set(acctBatch.value.map((k) => k.toLowerCase()));
    rows = rows.filter((a) => (
      set.has(String(a.advertiser_id).toLowerCase()) || set.has(String(a.name).toLowerCase())
    ));
  }
  const kw = String(acctFilter.keyword || '').trim().toLowerCase();
  if (kw) {
    rows = rows.filter((a) => (
      acctFilter.id_type === 'name'
        ? a.name.toLowerCase().includes(kw)
        : String(a.advertiser_id).toLowerCase().includes(kw)
    ));
  }
  return rows;
});
const acctPageRows = computed(() => {
  const size = acctPageSize.value || 20;
  return filteredAccounts.value.slice((acctPage.value - 1) * size, acctPage.value * size);
});

// 项目是否已配置（广告信息 / 抖音号 / 产品信息 / 广告设置 / 落地页 均依赖它）
const projectConfigured = computed(() => (
  form.create_mode === 'NEW' ? !!form.project.name.trim() : form.existing_projects.length > 0
));

// ---- 选择任务（弹窗） ----
const taskFiltered = computed(() => {
  const kw = String(taskFilter.keyword || '').trim().toLowerCase();
  const [start, end] = taskFilter.date_range || [];
  return (mockDb.tasks || []).filter((t) => {
    if (taskFilter.account_id && t.account_id && String(t.account_id) !== String(taskFilter.account_id)) return false;
    if (kw) {
      const hit = taskFilter.name_type === 'id'
        ? String(t.task_no).toLowerCase().includes(kw)
        : String(t.name).toLowerCase().includes(kw);
      if (!hit) return false;
    }
    if (start && t.created_at < start) return false;
    if (end && t.created_at > `${end} 23:59:59`) return false;
    return true;
  });
});
const taskPageRows = computed(() => taskFiltered.value.slice((taskPage.value - 1) * taskPageSize, taskPage.value * taskPageSize));
/**
 * 模拟数据：把搭建页各板块一次性填满。
 * 口径与「勾选任务 → 确定」的回显完全一致（媒体账户 / 规则 / 新建项目 / 广告信息 / 创意素材 / 标题包 / 落地页），
 * 「使用已有策略新建」确定后也走同一套，保证两种入口回显形态相同。
 */
function fillMockPlan(baseName) {
  const accs = (mockDb.accounts || []).slice(0, 3);
  const vids = (mockDb.videos || []).slice(0, 5);
  const imgs = (mockDb.images || []).slice(0, 1);
  const tps = (mockDb.titlePacks || []).slice(0, 2);
  const lps = (mockDb.landingPages || []).slice(0, 2);
  form.account_ids = accs.map((a) => a.id);
  form.ad_rule = 'BY_CREATIVE';   // 线上回显口径：广告规则 = 按创意组数
  form.project.name = `${baseName}-新建项目`;
  form.project.budget = 999999;
  form.project.bid = 39.5;
  form.project.group_name = `${baseName}-项目组`;
  form.project.group_price = 999999;
  form.project.group_bid = 39.5;
  form.project.app_name = '红果急漫跑剧';
  form.project.targeting_ids = ['t_1'];
  /* 默认只回显 1 个创意组（首个视频组）；更多创意组由「添加创意组」按需新增，新增的板块可删除 */
  form.materials.creative_groups = [
    { tab: 'video', videos: vids[0] ? [vids[0].id] : [], images: [], text_images: [] },
  ];
  form.ad.video_ids = vids[0] ? [vids[0].id] : [];
  form.ad.image_ids = [];
  form.ad.title_packs = tps.map((p) => p.id);
  form.ad.landing_page_id = lps[0] ? lps[0].id : '';
  form.landing.landing_page_name = lps[0] ? lps[0].title : '';
  form.landing.landing_pages = lps.map((l) => l.id);
  if (typeof syncMaterials === 'function') syncMaterials();
}

const taskSelected = computed(() => (mockDb.tasks || []).find((t) => String(t.id) === String(taskSelectedId.value)) || null);

function resetTaskFilter() {
  Object.assign(taskFilter, { account_id: '', date_range: [], name_type: 'name', keyword: '' });
  taskPage.value = 1;
}
function selectTask(row) { taskSelectedId.value = row.id; }
function confirmTask() {
  if (!taskSelected.value) { ElMessage.warning('请选择一个任务'); return; }
  /* 线上：勾选任务并确定后，直接回显该任务的策略
   * （媒体账户 / 新建项目 / 创意素材 / 标题包 / 落地页），与「使用已有策略」回显同形态 */
  const t = taskSelected.value;
  pickedKind.value = 'task';
  fillMockPlan(t.name);
  ElMessage.success(`已选择任务「${t.name}」`);
  taskVisible.value = false;
}

// ---- 选择已有项目（抽屉） ----
/** 抽屉内展示的账户：外面已选的媒体账户（按选择顺序） */
const exAccounts = computed(() => selectedAccounts.value);
/** 第一个账户 id（用于「当前项目」回显兜底） */
const exCurrentAccountId = computed(() => (exAccounts.value[0] ? String(exAccounts.value[0].id) : ''));
/** 抽屉内项目：受筛选条件影响，并按账户分组（每个账户的项目连续排列） */
const exFiltered = computed(() => {
  const kw = String(exFilter.keyword || '').trim().toLowerCase();
  const byId = exFilter.name_type === 'id';
  const order = new Map(exAccounts.value.map((a, i) => [String(a.id), i]));
  const list = existingProjects.filter((p) => {
    if (!order.has(String(p.account_id))) return false;
    if (exFilter.objective && p.objective !== exFilter.objective) return false;
    if (exFilter.sub_objective && p.sub_objective !== exFilter.sub_objective) return false;
    if (exFilter.delivery_mode && p.delivery_mode !== exFilter.delivery_mode) return false;
    if (exFilter.marketing_goal && p.marketing_goal !== exFilter.marketing_goal) return false;
    if (exFilter.ad_type && p.ad_type !== exFilter.ad_type) return false;
    // 星广联投为「是否使用星广联投任务」开关（线上是/否），非任务类型
    if (exFilter.xing_task) {
      const used = !!(p.xing_task && p.xing_task !== '--');
      if ((exFilter.xing_task === '是') !== used) return false;
    }
    if (exFilter.status && p.status !== exFilter.status) return false;
    if (kw) {
      const target = byId ? String(p.project_id) : `${p.name} ${p.project_id}`;
      if (!target.toLowerCase().includes(kw)) return false;
    }
    return true;
  });
  // 按账户顺序分组（组内保持原有顺序）
  const rows = list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (order.get(String(a.p.account_id)) - order.get(String(b.p.account_id))) || (a.i - b.i))
    .map(({ p }) => p);
  // 标记每个账户的首行（首列按账户合并成一行）
  let prev = '';
  return rows.map((p) => {
    const aid = String(p.account_id);
    const first = aid !== prev;
    prev = aid;
    return { ...p, __acctId: aid, __acctFirst: first };
  });
});
const exPageRows = computed(() => exFiltered.value.slice((exPage.value - 1) * exPageSize.value, exPage.value * exPageSize.value));
/** 首列合并：同一账户的项目合并为一个单元格（每个账户独占一行） */
const exSpanMethod = ({ row, columnIndex }) => {
  if (columnIndex !== 0) return;
  const rows = exPageRows.value;
  const idx = rows.findIndex((r) => r.id === row.id);
  if (idx < 0) return;
  if (!row.__acctFirst) return { rowspan: 0, colspan: 0 };
  let n = 1;
  for (let i = idx + 1; i < rows.length; i += 1) {
    if (rows[i].__acctId === row.__acctId) n += 1;
    else break;
  }
  return { rowspan: n, colspan: 1 };
};
/** 账户是否已勾选项目 */
const exAccountHasSelection = (accountId) => exSelection.value.some((r) => String(r.account_id) === String(accountId));
/** 账户名称（表格首列逐行展示） */
const exAccountName = (accountId) => {
  const a = selectedAccounts.value.find((x) => String(x.id) === String(accountId));
  return a ? a.name : `账户${accountId}`;
};
/** 当前账户下已选中的项目（用于「当前项目」摘要） */
const exCurrentProject = computed(() => {
  if (exSelection.value.length) return exSelection.value[0];
  const picked = (form.existing_projects || []).find((x) => String(x.account_id) === String(exCurrentAccountId.value));
  if (!picked) return null;
  return existingProjects.find((p) => String(p.id) === String(picked.project_id)) || null;
});
/** 「当前项目」明细：标签 + 值（线上口径，灰色标签 + 加粗深色值） */
const exCurrentProjectItems = computed(() => {
  const p = exCurrentProject.value;
  if (!p) return [];
  return [
    { k: '推广目的', v: p.objective },
    { k: '子目标', v: p.sub_objective },
    { k: '投放模式', v: p.delivery_mode },
    { k: '营销场景', v: p.marketing_goal },
    { k: '广告类型', v: p.ad_type },
    { k: '投放类型', v: p.delivery_type },
    { k: '优化目标', v: p.optimization_goal },
    { k: '竞价策略', v: p.bid_strategy },
    { k: '择优分配', v: p.priority_allocation },
    { k: '平台类型', v: p.platform_type },
    { k: '投放形式', v: p.delivery_form },
    { k: '展位', v: p.position },
    { k: '蓝海流量', v: p.blue_ocean },
  ].filter((i) => i.v);
});
const canPreview = computed(() => (
  form.account_ids.length > 0
  && projectConfigured.value
  && materialCount.value > 0
  && form.ad.title_packs.length > 0
  && (!isUpgrade.value || !!form.ad.landing_page_id)
));

const creativeGroupCount = computed(() => form.materials.creative_groups.length);
const titlePackCount = computed(() => form.ad.title_packs.length);

// 预估生成（分账户明细，口径对齐线上右上角折叠表）
// 关键口径：BY_COUNT 的 N 是“每个项目指定广告数”，每账户广告数 = 项目数 × N；
// 已有项目模式下每个所选项目独立生成，项目数取该账户已选项目数 E，而不是创意组数。
const est = computed(() => {
  const groups = creativeGroupCount.value;
  const packs = titlePackCount.value;
  const m = Math.max(1, Number(form.projects_per_account) || 1);
  const n = Math.max(1, Number(form.ads_per_project) || 1);
  const l = Math.max(1, Number(form.ads_limit_per_project) || 1);
  const existByAccount = new Map();
  (form.existing_projects || []).forEach((x) => {
    const key = String(x.account_id);
    existByAccount.set(key, (existByAccount.get(key) || 0) + 1);
  });

  const rows = selectedAccounts.value.map((a) => {
    const existingCount = existByAccount.get(String(a.id)) || 0;
    const isExist = form.create_mode === 'EXIST' && existingCount > 0;
    let projects = 0;
    let ads = 0;

    if (isExist) {
      projects = existingCount;
      if (form.ad_rule === 'BY_CREATIVE') ads = groups * existingCount;
      else if (form.ad_rule === 'BY_CREATIVE_TITLE') ads = groups * packs * existingCount;
      else if (form.ad_rule === 'BY_PROJECT_CREATIVE') ads = groups * existingCount;
      else if (form.ad_rule === 'BY_COUNT') ads = existingCount * n;
      else ads = groups * existingCount;
    } else {
      // 新建项目：先算广告数，再按项目规则分区
      if (form.ad_rule === 'BY_CREATIVE') ads = groups;
      else if (form.ad_rule === 'BY_CREATIVE_TITLE') ads = groups * packs;
      else if (form.ad_rule === 'BY_PROJECT_CREATIVE') ads = groups * m;
      else if (form.ad_rule === 'BY_COUNT') ads = m * n;
      else ads = groups;

      if (form.project_rule === 'BY_TOTAL') projects = ads ? Math.ceil(ads / l) : 0;
      else if (form.project_rule === 'BY_CREATIVE') projects = groups;
      else if (form.project_rule === 'BY_TITLE') projects = packs;
      else if (form.project_rule === 'BY_COUNT') projects = m;
      else projects = groups;

      // BY_COUNT 的“项目数”必须来自已定项目规则；上一段已按规则算出 projects
      if (form.ad_rule === 'BY_COUNT') ads = projects * n;
    }
    return { account: a.name, projects, groups, ads };
  });
  const total = rows.reduce((n, r) => n + (isOc.value ? r.projects : r.ads), 0);
  return { rows, total };
});

// 生成预览的阻塞项提示
const previewTip = computed(() => {
  const miss = [];
  if (!form.account_ids.length) miss.push('媒体账户');
  if (!projectConfigured.value) miss.push('项目信息');
  if (!materialCount.value) miss.push('创意素材');
  if (!form.ad.title_packs.length) miss.push('标题包');
  if (isUpgrade.value && !form.ad.landing_page_id) miss.push('落地页');
  return miss.length ? `请先配置：${miss.join('、')}` : '';
});

// ---- 官方口径联动 ----
const assetTypeOptions = computed(() => ASSET_TYPES[form.project.landing_type] || []);
const externalActionOptions = computed(() => EXTERNAL_ACTIONS[form.project.landing_type] || EXTERNAL_ACTIONS.APP);
const needEventAsset = computed(() => ['APP', 'QUICK_APP'].includes(form.project.landing_type) || ['THIRDPARTY', 'MICRO_APP', 'WECHAT_APPLET'].includes(form.project.asset_type));
const needActionTargeting = computed(() => ['ACTION', 'INTEREST_ACTION'].includes(form.project.interest_action_mode));

const productOptions = computed(() => products.value);

// ---- 分时投放网格（星期 × 小时，点击切换 / 拖动圈选）----
const dragActive = ref(false);
const dragValue = ref(true);
function isSlotOn(day, hour) {
  return (form.project.timeSlots[day] || []).includes(hour);
}
function setSlot(day, hour, on) {
  const list = form.project.timeSlots[day] || (form.project.timeSlots[day] = []);
  const idx = list.indexOf(hour);
  if (on && idx === -1) list.push(hour);
  if (!on && idx > -1) list.splice(idx, 1);
}
function onSlotMouseDown(day, hour) {
  dragActive.value = true;
  dragValue.value = !isSlotOn(day, hour);
  setSlot(day, hour, dragValue.value);
}
function onSlotEnter(day, hour) {
  if (!dragActive.value) return;
  setSlot(day, hour, dragValue.value);
}
function endDrag() {
  dragActive.value = false;
}
function fillAllSlots(on) {
  WEEK_DAYS.forEach((w) => {
    form.project.timeSlots[w.value] = on ? SCHEDULE_HOURS.map((h) => h.value) : [];
  });
}
function onLandingTypeChange() {
  const opts = ASSET_TYPES[form.project.landing_type];
  if (opts && !opts.some((o) => o.value === form.project.asset_type)) form.project.asset_type = opts[0]?.value || '';
  const ea = EXTERNAL_ACTIONS[form.project.landing_type];
  if (ea && !ea.some((o) => o.value === form.project.external_action)) form.project.external_action = ea[0]?.value || '';
}
function onAppPromoChange() {
  form.project.download_url = ''; form.project.open_url = ''; form.project.subscribe_url = '';
}
function onActionChange() { form.project.deep_external_action = ''; }
function onInterestModeChange() {
  form.project.action_categories = [];
  form.project.action_words = '';
  form.project.action_days = 'DAYS_30';
}

const isCpmCpc = computed(() => ['PRICING_CPM', 'PRICING_CPC'].includes(form.ad.pricing));
const budgetMin = computed(() => (isCpmCpc.value ? 100 : 300));
const bidMin = computed(() => {
  const p = form.ad.pricing;
  if (p === 'PRICING_CPM') return 4;
  if (p === 'PRICING_CPC') return 0.1;
  return 0.01;
});
function onPricingChange() {
  if (form.ad.budget < budgetMin.value) form.ad.budget = budgetMin.value;
  if (form.ad.bid < bidMin.value) form.ad.bid = bidMin.value;
}

function addKw() { form.ad.keywords.push({ word: '', match_type: 'EXTENSIVE', bid: 1 }); }
function removeKw(i) { form.ad.keywords.splice(i, 1); }

function onAcctSelection(rows) {
  if (acctSyncing.value) return;
  acctTemp.value = rows;
}
// 已选面板中移除单个账户（同时取消左侧表格勾选）
function removeAccount(a) {
  acctSyncing.value = true;
  const row = filteredAccounts.value.find((r) => r.id === a.id);
  if (acctTableRef.value && row) acctTableRef.value.toggleRowSelection(row, false);
  acctTemp.value = acctTemp.value.filter((x) => x.id !== a.id);
  nextTick(() => { acctSyncing.value = false; });
}
/** 打开弹窗时回显已选账户 */
function onAcctOpen() {
  acctPage.value = 1;
  acctJumpPage.value = '1';
  acctTemp.value = mediaAccounts.value.filter((a) => form.account_ids.includes(a.id));
  nextTick(() => {
    const tb = acctTableRef.value;
    if (!tb) return;
    tb.clearSelection();
    acctPageRows.value.forEach((row) => {
      if (acctTemp.value.some((a) => a.id === row.id)) tb.toggleRowSelection(row, true);
    });
  });
}
function onAcctSearch() { acctPage.value = 1; }
function clearAcctFilter() {
  Object.assign(acctFilter, { project: '', subject: '', keyword: '', id_type: 'id' });
  acctBatch.value = [];
  batchText.value = '';
  acctPage.value = 1;
}
// 批量搜索：按行拆分关键词，精确匹配账户ID / 账户名称
function applyBatchSearch() {
  acctBatch.value = batchKeywords.value;
  acctFilter.keyword = '';
  acctPage.value = 1;
  batchVisible.value = false;
}
function clearBatch() {
  batchText.value = '';
  acctBatch.value = [];
  acctPage.value = 1;
}
function onBatchScroll(e) {
  const t = e?.target;
  if (batchGutterRef.value && t) batchGutterRef.value.scrollTop = t.scrollTop;
}
function formatBalance(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : '--';
}
// 单个关键字搜索时清空批量搜索条件，两者互斥
watch(() => acctFilter.keyword, (v) => {
  if (String(v || '').trim()) acctBatch.value = [];
});
function clearAcctSelection() {
  acctSyncing.value = true;
  acctTemp.value = [];
  acctTableRef.value?.clearSelection();
  nextTick(() => { acctSyncing.value = false; });
}
function confirmAccounts() {
  form.account_ids = acctTemp.value.map((a) => a.id);
  acctVisible.value = false;
}
function addGroup() {
  const n = form.materials.creative_groups.length + 1;
  form.materials.creative_groups.push({ name: `创意组${String(n).padStart(2, '0')}`, tab: 'video', videos: [], images: [], text_images: [] });
  syncMaterials();
}
/** 删除创意组：至少保留 1 组；删掉后把当前操作组索引归零，避免后续添加素材落到不存在的组 */
function removeGroup(i) {
  const gs = form.materials.creative_groups;
  if (gs.length <= 1) {
    ElMessage.warning('至少保留 1 个创意组');
    return;
  }
  gs.splice(i, 1);
  if (materialGroupIdx.value >= gs.length) materialGroupIdx.value = 0;
  syncMaterials();
  ElMessage.success(`已删除第 ${i + 1} 个创意组`);
}
function syncMaterials() {
  const vids = new Set(); const imgs = new Set();
  form.materials.creative_groups.forEach((g) => {
    if (!g.tab) g.tab = 'video';
    (g.videos || []).forEach((id) => vids.add(id));
    (g.images || []).forEach((id) => imgs.add(id));
  });
  form.ad.video_ids = [...vids];
  form.ad.image_ids = [...imgs];
}
function confirmMaterials() { syncMaterials(); matVisible.value = false; }
function onLandingSelect(id) {
  const lp = landingPages.value.find((l) => l.id === id);
  form.landing.landing_page_name = lp ? lp.title : '';
}
function clearMaterials() {
  form.ad.video_ids = []; form.ad.image_ids = [];
  form.materials.creative_groups.forEach((g) => { g.videos = []; g.images = []; g.text_images = []; });
}
function clearTitles() { form.ad.title_packs = []; }
/* 线上：标题乱序先弹「乱序对象」选择框（标题包 / 标题） */
const shuffleVisible = ref(false);
const shuffleTarget = ref('PACK');
const shuffleHint = computed(() => (
  shuffleTarget.value === 'PACK'
    ? '将已选标题包随机排序,不打乱其内部标题'
    : '将所有标题进行随机排序并生成新的临时标题包'
));
function shuffleTitles() {
  shuffleVisible.value = true;
}
function confirmShuffle() {
  const packs = selectedTitlePacks.value;
  if (shuffleTarget.value === 'PACK') {
    for (let i = packs.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [packs[i], packs[j]] = [packs[j], packs[i]];
    }
  } else {
    const titles = selectedTitles.value.map((t) => t.text);
    for (let i = titles.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [titles[i], titles[j]] = [titles[j], titles[i]];
    }
    let k = 0;
    packs.forEach((p) => { p.titles.forEach((_, i) => { if (p.titles[i] !== undefined) p.titles[i] = titles[k++]; }); });
  }
  ElMessage.success('已乱序');
  shuffleVisible.value = false;
}
function clearLanding() {
  form.ad.landing_page_id = null;
  form.landing.landing_page_name = ''; form.landing.track_url = '';
  form.landing.download_url = ''; form.landing.deeplink_url = '';
}

/* ================= 通用选择器（替代所有「原型：」占位） ================= */
const pickerVisible = ref(false);
const pickerState = reactive({
  title: '选择',
  columns: [],
  rows: [],
  filters: [],
  accounts: [],
  actionLabel: '',
  limit: 1000,
  onConfirm: null,
  onAction: null,
});
function openPicker(opts) {
  Object.assign(pickerState, {
    title: '选择', columns: [], rows: [], filters: [], accounts: [], actionLabel: '', limit: 1000, onConfirm: null, onAction: null, ...opts,
  });
  pickerVisible.value = true;
}
function onPickerConfirm(rows) {
  if (pickerState.onConfirm) pickerState.onConfirm(rows || []);
  pickerVisible.value = false;
}
function onPickerAction(row) {
  if (pickerState.onAction) pickerState.onAction(row);
}
/* 选择器候选数据（与线上同名资产对应） */
const PICKER_DATA = {
  event: [
    { id: 501, name: '线索-表单提交事件（主）', type: '线索', status: '可用' },
    { id: 502, name: '线索-电话接通事件（备用兜底）', type: '线索', status: '可用' },
    { id: 503, name: '应用-激活付费事件', type: '应用', status: '可用' },
  ],
  targeting: [
    { id: 't_1', name: '红果短剧-定向', count: '17326901565', creator: '北京央广时代文化传播有限公司' },
    { id: 't_2', name: '通用定向-安卓', count: '17326901566', creator: '北京央广时代文化传播有限公司' },
  ],
  linkGroup: [
    { id: 'lg_1', name: 'https://ugapk.com/YG9EX', type: '自建', projects: 7 },
    { id: 'lg_2', name: 'YG9EX-安卓-短剧-单激活-50户', type: '自建', projects: 7 },
  ],
  monitorLink: [
    { id: 'ml_1', name: 'https://ugapk.com/YG9EX', type: '巨量后台监测链接组', projects: 7 },
    { id: 'ml_2', name: 'YG9EX-安卓-短剧-单激活-50户', type: '智投导入监测活动', projects: 7 },
  ],
  deeplink: [
    { id: 'dl_1', name: 'https://ugapk.com/DEEPLINK-1', type: 'Deeplink直达链接', creator: '央广智投' },
    { id: 'dl_2', name: 'https://ugapk.com/DEEPLINK-2', type: 'Ulink直达链接', creator: '央广智投' },
  ],
  dynLink: [
    { id: 'dyn_1', name: '动态链接-短剧-01', type: '动态链接生成', creator: '央广智投' },
    { id: 'dyn_2', name: '动态链接-短剧-02', type: '动态链接生成', creator: '央广智投' },
  ],
  goodsCatalog: [
    { id: 'gc_1', name: '红果短剧-商品目录', type: '短剧', count: 128 },
    { id: 'gc_2', name: '漫剧-商品目录', type: '漫剧', count: 64 },
  ],
  rta: [
    { id: 'rta_1', name: 'RTA策略-短剧通用', type: 'RTA', creator: '央广智投' },
    { id: 'rta_2', name: 'RTA策略-红果', type: 'RTA', creator: '央广智投' },
  ],
  quickApp: [
    { id: 'qa_1', name: '快应用-红果短剧', pkg: 'com.phoenix.read', type: '快应用' },
    { id: 'qa_2', name: '快应用-漫剧', pkg: 'com.manju.read', type: '快应用' },
  ],
  assetGroup: [
    { id: 'ag_1', name: '短剧-通用资产组', status: '使用中', content: '短剧' },
    { id: 'ag_2', name: '漫剧-通用资产组', status: '未使用', content: '漫剧' },
  ],
  text: [
    { id: 'ti_1', name: '图文-短剧通用-01', type: '图文', creator: '央广智投' },
    { id: 'ti_2', name: '图文-短剧通用-02', type: '图文', creator: '央广智投' },
  ],
  guide: [
    { id: 'gv_1', name: '引导视频-片头-16s', type: '视频', duration: 16 },
    { id: 'gv_2', name: '引导视频-片尾-9s', type: '视频', duration: 9 },
  ],
  cover: [
    { id: 'cv_1', name: '封面-主图-A', type: '图片', creator: '央广智投' },
    { id: 'cv_2', name: '封面-主图-B', type: '图片', creator: '央广智投' },
  ],
};
function videoRows() {
  return (mockDb.videos || []).map((v) => ({ id: v.id, name: v.title, type: '视频', duration: v.duration, creator: '央广智投' }));
}
function imageRows() {
  return (mockDb.images || []).map((i) => ({ id: i.id, name: i.title, type: '图片', creator: '央广智投' }));
}
const PICKER_COLUMNS = {
  event: [{ prop: 'name', label: '事件资产' }, { prop: 'type', label: '类型' }, { prop: 'status', label: '状态' }],
  targeting: [{ prop: 'name', label: '定向包名称' }, { prop: 'count', label: '定向包ID' }, { prop: 'creator', label: '创建者' }],
  linkGroup: [{ prop: 'name', label: '分包和链接组' }, { prop: 'type', label: '类型' }, { prop: 'projects', label: '关联项目数' }],
  monitorLink: [{ prop: 'name', label: '监测链接组名称' }, { prop: 'type', label: '类型' }, { prop: 'projects', label: '关联项目数' }],
  deeplink: [{ prop: 'name', label: '直达链接' }, { prop: 'type', label: '类型' }, { prop: 'creator', label: '创建者' }],
  dynLink: [{ prop: 'name', label: '动态链接' }, { prop: 'type', label: '类型' }, { prop: 'creator', label: '创建者' }],
  goodsCatalog: [{ prop: 'name', label: '商品目录名称' }, { prop: 'type', label: '类型' }, { prop: 'count', label: '商品数' }],
  rta: [{ prop: 'name', label: 'RTA策略名称' }, { prop: 'type', label: '类型' }, { prop: 'creator', label: '创建者' }],
  quickApp: [{ prop: 'name', label: '快应用资产名' }, { prop: 'pkg', label: '包名' }, { prop: 'type', label: '类型' }],
  assetGroup: [{ prop: 'name', label: '资产组名称' }, { prop: 'status', label: '使用状态' }, { prop: 'content', label: '投放内容' }],
  text: [{ prop: 'name', label: '图文名称' }, { prop: 'type', label: '类型' }, { prop: 'creator', label: '创建者' }],
  guide: [{ prop: 'name', label: '引导视频' }, { prop: 'type', label: '类型' }, { prop: 'duration', label: '时长' }],
  cover: [{ prop: 'name', label: '封面' }, { prop: 'type', label: '类型' }, { prop: 'creator', label: '创建者' }],
  video: [{ prop: 'name', label: '视频名称' }, { prop: 'type', label: '类型' }, { prop: 'duration', label: '时长' }],
  image: [{ prop: 'name', label: '图片名称' }, { prop: 'type', label: '类型' }, { prop: 'creator', label: '创建者' }],
};

/* 项目抽屉预算摘要（线上：竞价策略：/优化目标：/付费方式：） */
const projectBidSummary = computed(() => {
  const bs = (bidStrategyOptions.value || []).find((b) => b.value === form.project.bid_strategy);
  const ea = (externalActionOptions.value || []).find((e) => e.value === form.project.external_action);
  return {
    bid_strategy: bs ? bs.label : (form.project.bid_strategy || '稳定成本（常规版）'),
    optimize_goal: ea ? `${ea.label}/无` : '激活/无',
    pay_mode: '目标转化出价-按展示付费',
  };
});
/* ================= 各「选择…」按钮的真实交互 ================= */
function pickEventAsset() {
  if (!selectedAccounts.value.length) { ElMessage.warning('请先选择媒体账户'); return; }
  eventAssetVisible.value = true;
}
function onEventAssetConfirm(rows) {
  eventAssetPicked.value = rows;
  form.project.asset_ids = rows.map((r) => r.assetId);
  if (rows.length) ElMessage.success(`已选择 ${rows.length} 个事件资产`);
}
function pickLinkGroup() {
  openPicker({
    title: '选择分包和链接组', columns: PICKER_COLUMNS.linkGroup, rows: PICKER_DATA.linkGroup,
    accounts: selectedAccounts.value, limit: 100,
    onConfirm: (rows) => {
      if (!rows.length) return;
      form.project.link_group_id = rows[0].id;
      ElMessage.success(`已选择 ${rows.length} 个分包和链接组`);
    },
  });
}
function pickTargeting() {
  openPicker({
    title: '选择定向包', columns: PICKER_COLUMNS.targeting, rows: PICKER_DATA.targeting,
    accounts: selectedAccounts.value, limit: 100,
    onConfirm: (rows) => {
      if (!rows.length) return;
      form.project.audience_package_id = rows[0].id;
      ElMessage.success(`已选择 ${rows.length} 个定向包`);
    },
  });
}
function pickMonitorLink() {
  openPicker({
    title: '选择监测链接', columns: PICKER_COLUMNS.monitorLink, rows: PICKER_DATA.monitorLink, limit: 100,
    onConfirm: (rows) => {
      if (!rows.length) return;
      form.project.third_party_link_ids = rows.map((r) => r.id);
      ElMessage.success(`已选择 ${rows.length} 个监测链接`);
    },
  });
}
function pickDeeplink() {
  openPicker({
    title: '选择直达链接', columns: PICKER_COLUMNS.deeplink, rows: PICKER_DATA.deeplink, limit: 100,
    onConfirm: (rows) => {
      if (!rows.length) return;
      form.ad.link_id = rows[0].id;
      ElMessage.success(`已选择 ${rows.length} 个直达链接`);
    },
  });
}
function pickDynLink() {
  openPicker({
    title: '选择动态链接', columns: PICKER_COLUMNS.dynLink, rows: PICKER_DATA.dynLink, limit: 100,
    onConfirm: (rows) => {
      if (!rows.length) return;
      form.ad.dyn_link_id = rows[0].id;
      ElMessage.success(`已选择 ${rows.length} 个动态链接`);
    },
  });
}
function pickGoodsCatalog() {
  openPicker({
    title: '选择商品目录', columns: PICKER_COLUMNS.goodsCatalog, rows: PICKER_DATA.goodsCatalog, limit: 100,
    onConfirm: (rows) => {
      if (!rows.length) return;
      form.project.goods_catalog = rows[0].name;
      ElMessage.success('已选择商品目录');
    },
  });
}
function pickRtaStrategy() {
  openPicker({
    title: '选择 RTA 策略', columns: PICKER_COLUMNS.rta, rows: PICKER_DATA.rta, limit: 100,
    onConfirm: (rows) => {
      if (!rows.length) return;
      form.project.rta_strategy = rows[0].name;
      ElMessage.success('已选择 RTA 策略');
    },
  });
}
function pickQuickApp() {
  openPicker({
    title: '选择应用包名', columns: PICKER_COLUMNS.quickApp, rows: PICKER_DATA.quickApp, limit: 100,
    onConfirm: (rows) => {
      if (!rows.length) return;
      form.project.quick_app_pkg = rows[0].pkg;
      form.project.quick_asset_name = rows[0].name;
      ElMessage.success('已选择快应用资产');
    },
  });
}
const assetPickerVisible = ref(false);
function pickAssetGroup() {
  assetPickerVisible.value = true;
}function onAssetGroupConfirm(rows) {
  form.project.asset_group_ids = rows.map((r) => r.id);
  form.project.asset_group_names = rows.map((r) => r.name);
  if (rows.length) ElMessage.success(`已选择 ${rows.length} 个资产组`);
}
/* 素材类：加入当前创意组 */
const materialGroupIdx = ref(0);
function currentGroup(gi) {
  const idx = gi === undefined ? materialGroupIdx.value : gi;
  return form.materials.creative_groups[idx] || null;
}
/* 素材库选择弹窗（线上「添加素材 / 添加本地素材」打开 1240 宽素材库弹窗，四个页签） */
const materialPickerVisible = ref(false);
const materialPickerIds = ref([]);
/** 素材库弹窗默认页签（「添加已有图文」→ text） */
const materialPickerTab = ref('library');
/** 图文素材选取模式：同一素材库弹窗，提交写入当前创意组的图文素材 */
const textImagePickActive = ref(false);
/** 非空时表示本次是「重新上传」——提交后用新素材替换该 id */
const materialReplaceId = ref(null);
/** 升级版工作台「素材 → 视频管理」页（橙色提示「如图所示」） */
const ebpVideoVisible = ref(false);
function openEbpVideo() { ebpVideoVisible.value = true; }

function pickMaterial(gi) {
  if (gi !== undefined) materialGroupIdx.value = gi;
  // 素材库数据 id 与创意组内素材 id 不同源，不预选，避免「已选素材」计数错位
  materialPickerIds.value = [];
  materialPickerTab.value = 'library';
  materialPickerVisible.value = true;
}
/** 弹窗关闭（取消）时复位各类选取模式，避免下次误判 */
watch(materialPickerVisible, (val) => {
  if (val) return;
  guidePickActive.value = false;
  coverPickScope.value = null;
  coverTargetMaterial.value = null;
  materialReplaceId.value = null;
  textImagePickActive.value = false;
  materialPickerTab.value = 'library';
});

function onMaterialPickerSubmit(list) {
  const picked0 = list || [];

  /* 添加已有图文：同一素材库弹窗（默认停在「图文」页签），选完写入当前创意组图文素材 */
  if (textImagePickActive.value) {
    textImagePickActive.value = false;
    if (!picked0.length) return;
    const g = currentGroup();
    if (!g) return;
    g.text_images = g.text_images || [];
    let added = 0;
    picked0.forEach((m) => {
      if (g.text_images.indexOf(m.id) < 0) { g.text_images.push(m.id); added += 1; }
    });
    ElMessage.success(`已添加 ${added} 个图文素材`);
    return;
  }

  /* 引导视频：同一弹窗，选中的视频只回填到「引导视频」，不进创意组 */
  if (guidePickActive.value) {
    guidePickActive.value = false;
    if (!picked0.length) return;
    form.materials.guide_video_id = picked0[0].id;
    ElMessage.success(`已添加引导视频「${picked0[0].name || picked0[0].id}」`);
    return;
  }

  const g = currentGroup();
  if (!g) return;
  const picked = list || [];

  /* 智能封面：同一素材库弹窗，选中项只作为封面，不替换素材 */
  if (coverTargetMaterial.value) {
    const t = coverTargetMaterial.value;
    coverTargetMaterial.value = null;
    const g = form.materials.creative_groups[t.gi];
    if (!picked0.length || !g) return;
    const cover = picked0[0];
    if (t.id) {
      g.covers = g.covers || {};
      g.covers[t.id] = cover.id;
      ElMessage.success(`已为素材「${t.title}」设置封面`);
    } else {
      g.cover = cover.id;
      ElMessage.success(`已为「${g.name || '创意组'}」设置封面`);
    }
    return;
  }

  /* 封面模式：批量添加封面 = 全部创意组；一键指定封面 = 当前创意组 */
  const coverScope = coverPickScope.value;
  if (coverScope) {
    coverPickScope.value = null;
    if (!picked.length) return;
    const cover = picked[0];
    const groups = form.materials.creative_groups || [];
    if (coverScope === 'all') {
      groups.forEach((x) => { x.cover = cover.id; });
      ElMessage.success(`已为 ${groups.length} 个创意组设置封面「${cover.name || cover.id}」`);
    } else {
      g.cover = cover.id;
      ElMessage.success(`已为「${g.name || '创意组'}」指定封面「${cover.name || cover.id}」`);
    }
    return;
  }

  const replaceId = materialReplaceId.value;
  materialReplaceId.value = null;
  if (!picked.length) return;

  /* 重新上传：只做替换，不再追加，且替换后去重 */
  if (replaceId) {
    const nextId = picked[0].id;
    const swap = (arr) => {
      const i = arr.indexOf(replaceId);
      if (i < 0) return false;
      arr.splice(i, 1, nextId);
      const dup = arr.lastIndexOf(nextId);
      if (dup !== i) arr.splice(i, 1);
      return true;
    };
    const replaced = swap(g.videos) || swap(g.images) || swap(g.text_images);
    form.ad.video_ids = form.materials.creative_groups.flatMap((x) => x.videos);
    form.ad.image_ids = form.materials.creative_groups.flatMap((x) => x.images);
    if (replaced) ElMessage.success(`已替换素材「${picked[0].name || nextId}」`);
    return;
  }

  let added = 0;
  picked.forEach((m) => {
    const id = m.id;
    if (m.type === '视频') { if (g.videos.indexOf(id) < 0) { g.videos.push(id); added += 1; } }
    else if (m.type === '图片') { if (g.images.indexOf(id) < 0) { g.images.push(id); added += 1; } }
    else if (m.type === '图文') { if (g.text_images.indexOf(id) < 0) { g.text_images.push(id); added += 1; } }
  });

  form.ad.video_ids = form.materials.creative_groups.flatMap((x) => x.videos);
  form.ad.image_ids = form.materials.creative_groups.flatMap((x) => x.images);
  ElMessage.success(`已添加 ${added} 个素材到创意组${materialGroupIdx.value + 1}`);
}
function addLocalMaterial() { pickMaterial(); }
/** 创意组素材卡「重新上传」：二次确认 → 打开素材库重选 → 替换原素材 */
function onReupload(m) {
  const name = m.title || m.name || m.id;
  ElMessageBox.confirm(`将重新上传素材「${name}」，重新选择后原素材会被替换，是否继续？`, '重新上传', {
    type: 'warning',
    confirmButtonText: '重新选择',
    cancelButtonText: '取消',
  }).then(() => {
    materialReplaceId.value = m.id;
    pickMaterial();
  }).catch(() => {});
}
function pickTextImage() {
  // 线上「添加已有图文」打开同一个「添加素材」弹窗（素材库），默认停在「图文」页签
  textImagePickActive.value = true;
  materialPickerIds.value = [];
  materialPickerTab.value = 'text';
  materialPickerVisible.value = true;
}
function autoCreateTextImage() {
  const g = currentGroup();
  if (!g) return;
  g.text_images.push(`ti_auto_${Date.now()}`);
  ElMessage.success('已自动新建图文素材');
}
function addSurgeMaterial() {
  const g = currentGroup();
  if (!g) return;
  const v = (mockDb.videos || [])[0];
  if (v && g.videos.indexOf(v.id) < 0) g.videos.push(v.id);
  ElMessage.success('已添加冲量素材');
}
function pickGuideVideo() {
  // 线上「添加引导视频」同样走「添加素材」弹窗（素材库），选完回填引导视频
  guidePickActive.value = true;
  materialPickerIds.value = [];
  materialPickerVisible.value = true;
}
/** 封面选取：批量添加封面（全部创意组）/ 一键指定封面（当前创意组），均打开素材库弹窗（图 4） */
const coverPickScope = ref(null);
/** 引导视频选取：走同一个添加素材弹窗，提交时只回填引导视频，不写入创意组 */
const guidePickActive = ref(false);
function pickCover(scope) {
  coverPickScope.value = scope || 'all';
  materialPickerIds.value = [];
  materialPickerVisible.value = true;
}
/** 创意组素材卡「智能封面」：同样走素材库弹窗（与「重新上传」同一个弹窗），选完只设封面；
 *  空态时（没有具体素材）直接为当前创意组指定封面 */
const coverTargetMaterial = ref(null);
function pickSmartCover(gi, m) {
  const g = form.materials.creative_groups[gi];
  if (!g) return;
  coverTargetMaterial.value = m && m.id
    ? { gi, id: m.id, title: m.title || m.name || m.id }
    : { gi, id: null };
  materialPickerIds.value = [];
  materialPickerVisible.value = true;
}
function addSellPoint() {
  const input = document.querySelector('.sell-input');
  const val = input && input.value ? input.value.trim() : '';
  if (!val) { ElMessage.warning('请输入卖点内容'); return; }
  form.ad.sell_points = form.ad.sell_points || [];
  if (form.ad.sell_points.indexOf(val) < 0) form.ad.sell_points.push(val);
  if (input) input.value = '';
  ElMessage.success('已添加卖点');
}
/* 监测链接组抽屉确认 */
function onLinkGroupConfirm(rows) {
  linkGroupPicked.value = rows;
  form.project.link_group_ids = rows.map((r) => r.key);
  if (rows.length) ElMessage.success(`已选择 ${rows.length} 个监测链接组`);
}
function removeLinkGroup(accountId) {
  linkGroupPicked.value = linkGroupPicked.value.filter((p) => String(p.accountId) !== String(accountId));
}
/* 通配符 / 指引 / 标题包 / 最新定向 */
const MORE_WILDCARDS = ['落地页名称', '定向包名称', '账户名称', '创意组名', '素材名'];
function appendWildcard(token) {
  const mark = `+${token}`;
  form.project.name = form.project.name ? `${form.project.name}${mark}` : mark;
  ElMessage.success(`已插入通配符 ${mark}`);
}
function appendAdWildcard(token) {
  const mark = `+${token}`;
  form.ad.name_template = form.ad.name_template ? `${form.ad.name_template}${mark}` : mark;
  ElMessage.success(`已插入通配符 ${mark}`);
}
function insertMoreWildcard(w) {
  appendWildcard(w);
  wildcardMoreVisible.value = false;
}
const wildcardMoreVisible = ref(false);
const guideVisible = ref(false);
const guideTitle = ref('指引');
const guideLines = ref([]);
const guideImage = ref('');
function openGuide(kind) {
  if (kind === 'media') {
    guideTitle.value = '加白指引';
    guideLines.value = [
      '巨量广告媒体加白功能：需在巨量广告后台完成媒体白名单申请后，方可开启「优先应用商店下载」等能力。',
      '若账户未开通媒体加白权限，开启后投放将受影响，请先确认账户已具备权限。',
    ];
    guideImage.value = '';
  } else {
    guideTitle.value = '内广应用搭建指引';
    guideLines.value = [
      '内广应用需在巨量广告后台「内广应用」模块完成搭建并通过审核。',
      '搭建完成后回到本页面，推广身份选择「内广应用」并选择对应应用即可。',
    ];
    guideImage.value = '';
  }
  guideVisible.value = true;
}
const newTitlePackVisible = ref(false);
const newTitlePackForm = reactive({ name: '', titles: '' });
function confirmNewTitlePack() {
  if (!newTitlePackForm.name.trim()) { ElMessage.warning('请输入标题包名称'); return; }
  const id = `tp_new_${Date.now()}`;
  const pack = {
    id, type: 'title_pack', title: newTitlePackForm.name,
    material_id: id, platform_status: 'available',
    titles: newTitlePackForm.titles.split('\n').map((t) => t.trim()).filter(Boolean),
    created_at: new Date().toISOString().slice(0, 10),
  };
  titlePacks.value = [pack, ...titlePacks.value];
  form.ad.title_packs = [id, ...form.ad.title_packs];
  newTitlePackForm.name = ''; newTitlePackForm.titles = '';
  newTitlePackVisible.value = false;
  ElMessage.success('标题包已创建');
}
function showLatestTargeting() {
  openPicker({
    title: '此刻最新定向内容', columns: PICKER_COLUMNS.targeting, rows: PICKER_DATA.targeting, limit: 100,
    onConfirm: () => {},
  });
}
function copyLastProduct() {
  form.ad.product_name = '红果免费短剧';
  form.ad.product_desc = '已复用上次广告的产品信息';
  ElMessage.success('已引用上次广告的产品信息');
}

// ---- 规则配置（卡片式） ----
function pickRule(field, rule) {
  if (rule.disabled) {
    ElMessage.warning(`「${rule.label}」当前场景暂不支持`);
    return;
  }
  if (field === 'ad_rule' && isAdRuleDisabled(rule)) {
    ElMessage.warning(`「${rule.label}」当前创建方式暂不支持`);
    return;
  }
  form[field] = rule.value;
  // 项目生成规则变化后，若当前广告规则变为不可用则自动回退到第一个可用规则
  if (field === 'project_rule') ensureAdRuleAvailable();
}

// ---- 选择策略（策略组） ----
function onStrategyConfirm(sg) {
  applyStrategyGroup(sg.id);
}

// ---- 选择已有项目 ----
function openExisting() {
  existingVisible.value = true;
}
/** 切到「新建项目」：点击磁贴即表示创建方式切换 */
function switchToNewProject() {
  form.create_mode = 'NEW';
  projVisible.value = true;
}
/** 新建项目抽屉：确定 */
function onProjectConfirm() {
  form.create_mode = 'NEW';
  projVisible.value = false;
}
/** 新建项目抽屉：取消（不改变创建方式） */
function onProjectCancel() {
  projVisible.value = false;
}
function onExSelection(rows) {
  exSelection.value = rows;
}
/** 筛选搜索 */
function onExSearch() {
  exPage.value = 1;
}
/** 推广目的切换：子目标候选项联动，需清空已选子目标 */
function onExObjectiveChange() {
  exFilter.sub_objective = '';
  onExSearch();
}
/** 前往第 N 页 */
function onExJump() {
  const max = Math.max(1, Math.ceil(exFiltered.value.length / exPageSize.value));
  const n = parseInt(exJumpPage.value, 10);
  exPage.value = Math.min(Math.max(1, n || 1), max);
}
function clearSelectedProjects() {
  exSelection.value = [];
  if (exTableRef.value) exTableRef.value.clearSelection();
  form.existing_projects = [];
}
function confirmExistingProjects() {
  const picks = exSelected.value.map((p) => ({ account_id: p.account_id, project_id: p.id }));
  form.existing_projects = picks;
  // 确认选择后才切换创建方式（打开抽屉不改变当前模式）
  if (form.existing_projects.length) form.create_mode = 'EXIST';
  existingVisible.value = false;
  ElMessage.success(`已选择 ${form.existing_projects.length} 个已有项目`);
}
// ---- 同步项目与广告（对齐线上 图3） ----
/** 打开同步弹窗：默认勾选外面已选的媒体账户，更新时间默认近 14 天 */
/* 多账户快速选择（线上：为所有已选账户批量勾选项目） */
function onMultiAccountQuickSelect() {
  const rows = exFiltered.value || [];
  if (!rows.length) { ElMessage.warning('当前没有可快速选择的项目'); return; }
  form.existing_projects = rows.map((r) => ({ account_id: r.__acctId, project_id: r.id }));
  ElMessage.success(`已为 ${form.existing_projects.length} 个账户快速选择项目（原型模拟）`);
}
function openSyncDialog() {
  syncChecked.value = form.account_ids.map(Number);
  syncVisible.value = true;
}
function onSyncOpen() {
  const end = new Date();
  const start = new Date(end.getTime() - 13 * 86400000);
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  syncDateRange.value = [fmt(start), fmt(end)];
}
/** 可同步的账户：当前媒体下的媒体账户 */
const syncList = computed(() => mediaAccounts.value);
/** 左侧列表：按 ID / 名称过滤 */
const syncFilteredList = computed(() => {
  const kw = String(syncKeyword.value || '').trim().toLowerCase();
  if (!kw) return syncList.value;
  return syncList.value.filter((a) => (
    syncSearchType.value === 'name'
      ? String(a.name).toLowerCase().includes(kw)
      : String(a.advertiser_id).toLowerCase().includes(kw)
  ));
});
/** 左侧分页行 */
const syncPageRows = computed(() => {
  const size = syncPageSize.value || 8;
  return syncFilteredList.value.slice((syncPage.value - 1) * size, syncPage.value * size);
});
/** 右侧已选账户 */
const syncCheckedAccounts = computed(() => syncList.value.filter((a) => syncChecked.value.includes(a.id)));
const syncAllChecked = computed(() => syncFilteredList.value.length > 0 && syncFilteredList.value.every((a) => syncChecked.value.includes(a.id)));
const syncHalfChecked = computed(() => syncChecked.value.length > 0 && !syncAllChecked.value);
function toggleSyncAll(v) {
  const ids = syncFilteredList.value.map((a) => a.id);
  syncChecked.value = v
    ? Array.from(new Set([...syncChecked.value, ...ids]))
    : syncChecked.value.filter((id) => !ids.includes(id));
}
function toggleSyncOne(a, v) {
  syncChecked.value = v
    ? Array.from(new Set([...syncChecked.value, a.id]))
    : syncChecked.value.filter((id) => id !== a.id);
}
function removeSyncAccount(a) {
  syncChecked.value = syncChecked.value.filter((id) => id !== a.id);
}
function onSyncSearch() {
  syncPage.value = 1;
}
function onSyncPage(p) {
  syncPage.value = p;
}
function onSyncConfirm() {
  const n = syncChecked.value.length;
  const range = syncDateRange.value || [];
  syncVisible.value = false;
  ElMessage.success(`已同步 ${n} 个账户的项目与广告${range.length ? `（${range[0]} 至 ${range[1]}）` : ''}（原型模拟）`);
}

// ---- 创意素材辅助 ----
function applyGroupName() {
  const tpl = form.materials.group_name_template;
  if (!tpl) { ElMessage.warning('请先输入创意组名称模板'); return; }
  form.materials.creative_groups.forEach((g, i) => {
    g.name = tpl.replace('{index}', String(i + 1).padStart(2, '0'));
  });
  ElMessage.success('已统一配置创意组名称');
}
function shuffleGroups() {
  const gs = form.materials.creative_groups;
  for (let i = gs.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [gs[i], gs[j]] = [gs[j], gs[i]];
  }
  ElMessage.success('创意组已乱序');
}
function copyFirstGroup() {
  const first = form.materials.creative_groups[0];
  if (!first) return;
  const n = form.materials.creative_groups.length + 1;
  form.materials.creative_groups.push({
    ...JSON.parse(JSON.stringify(first)),
    name: `创意组${String(n).padStart(2, '0')}`,
    tab: 'video',
  });
}
/* 查看推荐（线上：打开「行动号召」面板） / 保存为模板 */
const ctaRecommendVisible = ref(false);
const ctaRecommendForm = reactive({ picked: [] });
function confirmCtaRecommend() {
  if (!ctaRecommendForm.picked.length) { ElMessage.warning('请选择行动号召文案'); return; }
  form.ad.cta_tags = [...new Set([...(form.ad.cta_tags || []), ...ctaRecommendForm.picked])];
  ElMessage.success(`已添加 ${ctaRecommendForm.picked.length} 条行动号召`);
  ctaRecommendVisible.value = false;
}
const ctaSaveTplVisible = ref(false);
const ctaSaveTplForm = reactive({
  name: '',
  content: '',
  saved: [{ name: '通用-短剧', content: '点击看全集，精彩不迷路' }],
});
function openCtaSaveTpl() {
  ctaSaveTplForm.name = '';
  ctaSaveTplForm.content = (form.ad.cta_tags || []).join(' ');
  ctaSaveTplVisible.value = true;
}
function confirmCtaSaveTpl() {
  if (!ctaSaveTplForm.name.trim()) { ElMessage.warning('请输入模板名称'); return; }
  ctaSaveTplForm.saved.unshift({ name: ctaSaveTplForm.name, content: ctaSaveTplForm.content });
  ElMessage.success('模板已保存（原型模拟）');
  ctaSaveTplVisible.value = false;
}
/* 随机选择 / 智能优选 / 一键测新（线上：三个入口共用同一张 500px 弹窗，标题随入口变化） */
const randomPickVisible = ref(false);
const randomPickTitle = ref('随机选择');
const MATERIAL_FILTERS = [
  { value: 'USED_TODAY', label: '今日已使用素材' },
  { value: 'LOW_EFFICIENCY', label: '低效素材' },
  { value: 'LOW_QUALITY', label: '低质素材' },
  { value: 'SIMILARITY', label: '同质化挤压严重' },
  { value: 'QUEUE', label: '同质化排队' },
  { value: 'REPOST', label: '搬运打压' },
  { value: 'REJECTED', label: '预审拒绝素材' },
  { value: 'EXTREME_SIMILAR', label: '极端相似素材' },
  { value: 'WATERMARK', label: '涉水印素材' },
  { value: 'SUGGEST_COUNT', label: '建议次数' },
  { value: 'REJECT_COUNT', label: '拒审次数' },
];
const randomPickForm = reactive({
  uploadTime: [],
  project: [],
  catalog: [],
  materialType: ['ALL'],
  videoLayout: ['ALL'],
  imageLayout: ['ALL'],
  materialAttr: ['ALL'],
  useStatus: ['ALL'],
  filters: ['USED_TODAY'],
  group_count: 1,
});
/** 多选 + 「不限」互斥：选不限清空其余，选其余取消不限 */
function onRpMulti(field, val) {
  const prev = randomPickForm[field] || [];
  const next = Array.isArray(val) ? val.slice() : [];
  const justAll = next.includes('ALL') && !prev.includes('ALL');
  if (justAll) {
    randomPickForm[field] = ['ALL'];
    return;
  }
  if (next.includes('ALL') && next.length > 1) {
    randomPickForm[field] = next.filter((x) => x !== 'ALL');
    return;
  }
  randomPickForm[field] = next.length ? next : ['ALL'];
}
const randomPickRows = ref([
  { name: '扮傻藏锋+我婆婆是豪门傻白甜！+261123+K0M+解压06', type: '视频', project: '知乎小说', uploadTime: '2026-11-23 10:20' },
  { name: '智冠上兵-谁在深坑里-27-11-20-知乎-半涨价-06', type: '视频', project: '知乎小说', uploadTime: '2026-11-22 18:02' },
]);
function randomPick() {
  randomPickTitle.value = '随机选择';
  randomPickVisible.value = true;
}
/** 按弹窗里选的素材类型取素材池 */
function pickPoolByForm() {
  let vids = videos.value || [];
  let imgs = images.value || [];
  const types = randomPickForm.materialType || [];
  if (!types.includes('ALL')) {
    if (!types.includes('VIDEO')) vids = [];
    if (!types.includes('IMAGE')) imgs = [];
  }
  return { vids, imgs };
}
/** 三个入口共用的落地：按「每个创意组配置」的视频/图片数量，为每个创意组重新取一批素材 */
function fillGroupsByPick() {
  const { vids, imgs } = pickPoolByForm();
  const groups = form.materials.creative_groups || [];
  const vnRaw = Number(form.materials.group_video_count ?? 0) || 0;
  const imnRaw = Number(form.materials.group_image_count ?? 0) || 0;
  const vn = vnRaw > 0 ? vnRaw : (vids.length ? 1 : 0);
  const imn = imnRaw;
  let changed = 0;
  const takeIds = (pool, count, seed) => {
    const out = [];
    for (let k = 0; k < Math.min(count, pool.length); k += 1) {
      const id = pool[(seed + k) % pool.length].id;
      if (!out.includes(id)) out.push(id);
    }
    return out;
  };
  groups.forEach((g, gi) => {
    if (!g.videos) g.videos = [];
    if (!g.images) g.images = [];
    if (vids.length && vn > 0) {
      const next = takeIds(vids, vn, gi * 3);
      if (next.join(',') !== g.videos.join(',')) changed += 1;
      g.videos = next;
    }
    if (imgs.length && imn > 0) {
      const next = takeIds(imgs, imn, gi * 2);
      if (next.join(',') !== g.images.join(',')) changed += 1;
      g.images = next;
    }
  });
  form.ad.video_ids = [...new Set(groups.flatMap((g) => g.videos || []))];
  form.ad.image_ids = [...new Set(groups.flatMap((g) => g.images || []))];
  return changed;
}
function confirmRandomPick() {
  const title = randomPickTitle.value;
  const changed = fillGroupsByPick();
  randomPickVisible.value = false;
  if (!changed) {
    ElMessage.warning(`${title}：当前筛选条件下没有可用的素材`);
    return;
  }
  ElMessage.success(`${title}：已按配置为 ${form.materials.creative_groups.length} 个创意组重新取素材`);
}
function smartPick() {
  randomPickTitle.value = '智能优选';
  randomPickVisible.value = true;
}
function refreshGroups() {
  randomPickTitle.value = '一键测新';
  randomPickVisible.value = true;
}
function addDynRule() {
  form.materials.dynamic_rules.push({ material_type: 'VIDEO', count: 1 });
}
function removeDynRule(i) { form.materials.dynamic_rules.splice(i, 1); }
function addFixedRule() {
  ElMessage.success('已添加指定素材规则');
}

async function loadBase() {
  const [acc, assets, aud, ori] = await Promise.all([
    mediaApi.accounts(),
    assetApi.list({ page_size: 100 }),
    assetApi.byKind('audience'),
    assetApi.byKind('orientation'),
  ]);
  accounts.value = acc.data?.list || [];
  const all = assets.data?.list || [];
  videos.value = all.filter((a) => a.type === 'video');
  // 视频池不足时用素材库补齐（线上智能优选/一键测新会从素材库里取，原型需要足够样本可选）
  if (videos.value.length < 10) {
    const have = new Set(videos.value.map((v) => v.id));
    videos.value = [...videos.value, ...MATERIAL_LIBRARY.filter((m) => !have.has(m.id))];
  }
  images.value = all.filter((a) => a.type === 'image');
  titlePacks.value = all.filter((a) => a.type === 'title_pack');
  landingPages.value = all.filter((a) => a.type === 'landing_page');
  eventAssets.value = mockDb.eventAssets;
  audiencePackages.value = aud.data?.list || [];
  orientationPackages.value = ori.data?.list || [];
  products.value = mockDb.products || [];
  monitorActivities.value = mockDb.monitorActivities || [];
}

function buildPlan() { return JSON.parse(JSON.stringify(form)); }

// ---------- 使用已有策略新建：套用策略组并自动回填各板块 ----------
// 策略组由账户列表「使用已有策略新建」带入（route.query.strategy），
// 回填范围：新建项目 / 广告信息 / 创意素材 / 标题包 / 落地页。
const strategyGroup = ref(null);
/* R110：线上「智投项目」框——回显所选任务所属的智投项目（只读，线上无「更改」按钮）。
 * 任务数据无该字段时回落到策略组里的项目名。 */
const taskProjectName = computed(() => {
  const p = taskSelected.value && taskSelected.value.project;
  if (p) return p;
  const sg = strategyGroup.value;
  return (sg && (sg.cl_project || sg.project_name)) || '';
});

/* 顶部「已选「策略」/「已选「任务」」回显：记录最近一次套用的来源，策略套用后优先展示策略 */
const pickedKind = ref('');
const pickedSource = computed(() => {
  if (pickedKind.value === 'strategy' && strategyGroup.value) return { kind: '策略', name: strategyGroup.value.name };
  if (pickedKind.value === 'task' && taskSelected.value) return { kind: '任务', name: taskSelected.value.name };
  if (strategyGroup.value) return { kind: '策略', name: strategyGroup.value.name };
  if (taskSelected.value) return { kind: '任务', name: taskSelected.value.name };
  return null;
});

/** 策略组带来的创意组是否过于稀疏（< 2 组） */
function sectionHasThinMaterials() {
  const groups = (form.materials && form.materials.creative_groups) || [];
  return groups.filter((g) => (g.videos || []).length || (g.images || []).length).length < 2;
}

function applyStrategyGroup(id) {
  const sg = findStrategyGroup(id);
  if (!sg) return;
  strategyGroup.value = sg;
  pickedKind.value = 'strategy';
  // 来自「使用已有策略新建」/ 顶部「选择策略」
  activeTab.value = 'strategy';
  /* 回显形态与「勾选任务」一致：统一落到「新建项目」（策略组自带的数据本身就是一套可搭建的新项目），
   * 这样 8 个能力按钮（依赖 projectConfigured）会一起出现 */
  form.create_mode = 'NEW';
  form.existing_projects = [];
  /* 先用模拟数据把各板块填满（与「勾选任务」回显同一口径），
   * 再由策略组 payload 覆盖，保证既有策略组特征、又不留空板块 */
  fillMockPlan(sg.name);
  const payload = sg.payload || {};
  Object.keys(payload).forEach((section) => {
    const target = form[section];
    if (!target || typeof target !== 'object') return;
    Object.assign(target, payload[section]);
  });
  /* 创意组默认只有 1 组；更多创意组由「添加创意组」按需新增（新增的板块可删除） */
  if (sectionHasThinMaterials()) {
    /* 默认给 2 个竖版视频素材，便于体验素材卡「×」删除与 2/2 → 1/2 → 空态 */
    const vids = (mockDb.videos || []).slice(0, 2);
    form.materials.creative_groups = [
      { tab: 'video', videos: vids.map((v) => v.id), images: [], text_images: [] },
    ];
    form.ad.video_ids = vids.map((v) => v.id);
  }
  // 派生字段：项目名称 / 落地页名称
  if (!form.project.name) form.project.name = `${sg.name}-新建项目`;
  if (!form.project.group_name) form.project.group_name = `${sg.name}-项目组`;
  if (form.ad.landing_page_id && !form.landing.landing_page_name) {
    const lp = landingPages.value.find((l) => l.id === form.ad.landing_page_id);
    form.landing.landing_page_name = lp ? lp.title : '';
  }
  // 创意组与广告素材保持一致
  syncMaterials();
  ElMessage.success(`已按策略组「${sg.name}」自动填充各板块配置`);
}

async function onPreview() {
  previewing.value = true;
  try {
    const res = await buildApi.preview(buildPlan());
    preview.value = res.data;
  } finally {
    previewing.value = false;
  }
}

/* R110：保存策略组 —— 真落本地（localStorage），不再只是「原型模拟」提示 */
function onSaveStrategy() {
  if (!sgForm.name.trim()) { ElMessage.warning('请输入策略组名称'); return; }
  const rec = batchStore.saveStrategyGroup({
    name: sgForm.name.trim(),
    creator: '杨浩蒙',
    project: form.project.name,
    accounts: selectedAccounts.value.map((a) => a.name),
    rule: ruleSummary.value,
    adRule: form.ad_rule,
    total: est.value.total,
    plan: buildPlan(),
  });
  ElMessage.success(`策略组「${rec.name}」已保存`);
  saveVisible.value = false;
}

function goTasks() { router.push({ name: 'tasks' }); }

async function onSubmit() {
  if (!form.account_ids.length) { ElMessage.warning('请至少选择一个媒体账户'); return; }
  if (!form.project.name) { ElMessage.warning('请填写项目名称'); return; }
  if (!form.ad.video_ids.length && !form.ad.image_ids.length) { ElMessage.warning('请至少选择一个视频或图片素材'); return; }
  const adCount = previewStats.value.ad_count || est.value.total || 0;
  try {
    await ElMessageBox.confirm(
      `本次将提交 ${adCount} 条广告，确定提交审核吗？`,
      '提示',
      { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' },
    );
  } catch (e) {
    return;
  }
  submitting.value = true;
  try {
    const res = await buildApi.submit({ plan: buildPlan(), idempotency_key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` });
    /* R110：真的写进本地任务中心（localStorage），刷新后仍在，并能在「批量操作任务」列表查到 */
    const total = res.data?.total ?? est.value.total ?? 0;
    batchStore.submitBatchTasks({
      name: form.project.name || '批量新建',
      accounts: selectedAccounts.value.map((a) => a.name),
      creator: '杨浩蒙',
      opType: form.ad_rule === 'BY_CREATIVE' ? '同步巨量通用版商品(升级版工作台)' : '创建广告',
      total,
      detail: `项目「${form.project.name || '未命名'}」`,
    });
    ElMessage.success(`任务已提交，共 ${total} 条`);
    /* R111：提交后跳「任务 → 巨量新建任务(新版) → 巨量广告」任务列表
       （线上语义：批量提交审核后到巨量广告任务列表看执行状态；
         原先跳「批量操作任务」/build/tasks 是错的落地页） */
    router.push({ name: 'task-adtask' });
  } finally {
    submitting.value = false;
  }
}

const onDocMouseUp = () => endDrag();
// 创建方式切换：两种创建方式各自记住一条广告规则（线上行为：切到「已有项目」默认「按创意组数」，切回「新建项目」恢复原选择）
const adRuleMemory = { NEW: 'BY_CREATIVE', EXIST: 'BY_CREATIVE' };
watch(() => form.create_mode, (mode, oldMode) => {
  if (oldMode) adRuleMemory[oldMode] = form.ad_rule;
  form.ad_rule = adRuleMemory[mode] || 'BY_CREATIVE';
  ensureAdRuleAvailable();
});
onMounted(async () => {
  prevObjective = form.project.objective;
  await loadBase();
  // 带策略组进入时自动回填各板块
  if (route.query.strategy) applyStrategyGroup(route.query.strategy);
  document.addEventListener('mouseup', onDocMouseUp);
});
onBeforeUnmount(() => document.removeEventListener('mouseup', onDocMouseUp));

  /* R110：把整个 setup 作用域通过 provide 暴露给拆出去的子组件，
   * 子组件用 inject('batch') 取用，避免为了拆组件而搬动/改写业务逻辑。 */
  provide('batch', {
    route,
    TITLE_ASSIGN_RULES, TITLE_SOURCES, LANDING_PAGE_TYPES,
    router,
    subject,
    media,
    mediaTitle,
    isUpgrade,
    isUni,
    isOc,
    cardTitle,
    projColTitle,
    previewing,
    projInfoFolded,
    projectRuleFolded,
    adTypeLabel,
    isSearchAd,
    isLiveGoal,
    objCfg,
    relatedProductOptions,
    relatedProductOn,
    contentOptions,
    deliveryTypeOptions,
    bidStrategyOptions,
    showSearchFast,
    budgetModeOptions,
    onBudgetModeChange,
    titlePackOptions,
    harmonyApps,
    keywordPackOptions,
    prevObjective,
    onObjectiveChange,
    clearObjectiveFilled,
    onAdTypeChange,
    onMarketingGoalChange,
    onAssetGroupChange,
    customTargetingOpen,
    projProductRows,
    projLinkRows,
    linkGroupRows,
    linkGroupPicked,
    linkGroupVisible,
    linkGroupTitle,
    linkGroupInitialAccount,
    openMonitorGroup,
    onLinkGroupConfirm,
    removeLinkGroup,
    projAudienceRows,
    projEventRows,
    eventAssetRows,
    eventAssetPicked,
    eventAssetVisible,
    relatedVisible,
    adBudgetVisible,
    searchForm,
    openKeywordEditor,
    clearKeyword,
    searchKeywords,
    adBudgetSummary,
    extraComponentOptions,
    onLinkSourceChange,
    onExtraComponentChange,
    adLinkRows,
    removeAdLink,
    ctaInput,
    ctaTemplate,
    onPickMainImage,
    goCreateTargeting,
    addCtaTags,
    TIPS,
    adEstimate,
    adBudget,
    openAdPanel,
    monitorLinkVisible,
    targetPackageVisible,
    targetPackageTitle,
    targetPackageInitialAccount,
    openTargetPackage,
    targetPackageRows,
    targetPackagePicked,
    onTargetPackageConfirm,
    removeTargetPackage,
    monitorLink,
    confirmMonitorLink,
    deeplinkVisible,
    relatedForm,
    relatedPage,
    RELATED_PAGE_SIZE,
    relatedLibraries,
    relatedList,
    relatedTotal,
    relatedPickedSingle,
    relatedNameOf,
    removeRelatedPicked,
    onRelatedVersionChange,
    onRelatedClosed,
    deeplinkForm,
    clearRelatedAssets,
    onRelatedRefresh,
    onRelatedSearch,
    confirmRelated,
    confirmDeeplink,
    sectionVisible,
    sectionKey,
    sectionTitle,
    targetingLoading,
    targetingDetailTime,
    targetingExpanded,
    targetingMaxH,
    targetingShownAccounts,
    fetchTargetingDetail,
    syncTargetingMaxH,
    openSection,
    toggleCreateMode,
    productPool,
    targetingPool,
    selectedTargetings,
    objectiveLabel,
    previewAccountIdx,
    previewAccounts,
    previewStats,
    deletedAdKeys,
    adAssetLines,
    previewRows,
    previewSpanMethod,
    previewChecked,
    previewAllChecked,
    previewIndeterminate,
    previewProjectChecked,
    setRowChecked,
    setProjectChecked,
    toggleAllAd,
    renameVisible,
    renameRows,
    renameType,
    onPreviewBatch,
    onRenameConfirm,
    submitting,
    preview,
    estOpen,
    matTab,
    activeTab,
    acctVisible,
    ruleVisible,
    projVisible,
    adVisible,
    awemeVisible,
    productVisible,
    adSettingVisible,
    matVisible,
    titleVisible,
    titleTab,
    titlePackRows,
    titleAccountRows,
    clearTitlePicked,
    titleRandomPick,
    addTitleDynRule,
    lpVisible,
    needsLandingPicker,
    needsLandingDetail,
    strategyVisible,
    taskVisible,
    saveVisible,
    existingVisible,
    PROJECT_RULES,
    AD_RULES,
    isAdRuleDisabled,
    adRuleDesc,
    ensureAdRuleAvailable,
    EX_OBJECTIVES,
    EX_SUB_OBJECTIVE_MAP,
    EX_DELIVERY_MODES,
    EX_MARKETING_GOALS,
    EX_AD_TYPES,
    EX_XING_TASKS,
    EX_STATUS_OPTIONS,
    EX_STATUS_PROPS,
    accounts,
    videos,
    images,
    titlePacks,
    landingPages,
    eventAssets,
    audiencePackages,
    orientationPackages,
    products,
    monitorActivities,
    awemeList,
    acctFilter,
    developerOptions,
    acctTemp,
    acctTableRef,
    acctSyncing,
    acctPage,
    acctPageSize,
    acctJumpPage,
    batchVisible,
    batchText,
    acctBatch,
    batchGutterRef,
    batchTypeLabel,
    batchKeywords,
    batchCount,
    batchLineCount,
    taskFilter,
    taskPage,
    taskPageSize,
    taskJumpPage,
    taskSelectedId,
    exFilter,
    exSubObjectives,
    exPage,
    exPageSize,
    exJumpPage,
    exFilterFolded,
    exShowCost,
    exCostRange,
    exSelection,
    exSelected,
    exTableRef,
    syncVisible,
    syncSearchType,
    syncKeyword,
    syncChecked,
    syncPage,
    syncPageSize,
    syncDateRange,
    sgForm,
    form,
    mediaAccounts,
    selectedAccounts,
    accountSummary,
    SHORT_LABEL,
    projectInfo,
    projectBudgetText,
    projectBidText,
    projectDeepBidText,
    ruleSummary,
    externalActionLabel,
    projectSummary,
    selectedVideos,
    selectedImages,
    materialCount,
    selectedTitlePacks,
    selectedTitles,
    removeTitleText,
    titleCount,
    landingSelected,
    landingSummary,
    landingUrl,
    projectOptions,
    filteredAccounts,
    acctPageRows,
    projectConfigured,
    taskFiltered,
    taskPageRows,
    taskSelected,
    resetTaskFilter,
    selectTask,
    confirmTask,
    exAccounts,
    exCurrentAccountId,
    exFiltered,
    exPageRows,
    exSpanMethod,
    exAccountHasSelection,
    exAccountName,
    exCurrentProject,
    exCurrentProjectItems,
    canPreview,
    creativeGroupCount,
    titlePackCount,
    est,
    previewTip,
    assetTypeOptions,
    externalActionOptions,
    needEventAsset,
    needActionTargeting,
    productOptions,
    dragActive,
    dragValue,
    isSlotOn,
    setSlot,
    onSlotMouseDown,
    onSlotEnter,
    endDrag,
    fillAllSlots,
    onLandingTypeChange,
    onAppPromoChange,
    onActionChange,
    onInterestModeChange,
    isCpmCpc,
    budgetMin,
    bidMin,
    onPricingChange,
    addKw,
    removeKw,
    onAcctSelection,
    removeAccount,
    onAcctOpen,
    onAcctSearch,
    clearAcctFilter,
    applyBatchSearch,
    clearBatch,
    onBatchScroll,
    formatBalance,
    clearAcctSelection,
    confirmAccounts,
    addGroup,
    removeGroup,
    syncMaterials,
    confirmMaterials,
    onLandingSelect,
    clearMaterials,
    clearTitles,
    shuffleVisible,
    shuffleTarget,
    shuffleHint,
    shuffleTitles,
    confirmShuffle,
    clearLanding,
    pickerVisible,
    pickerState,
    openPicker,
    onPickerConfirm,
    onPickerAction,
    PICKER_DATA,
    videoRows,
    imageRows,
    PICKER_COLUMNS,
    projectBidSummary,
    pickEventAsset,
    onEventAssetConfirm,
    pickLinkGroup,
    pickTargeting,
    pickMonitorLink,
    pickDeeplink,
    pickDynLink,
    pickGoodsCatalog,
    pickRtaStrategy,
    pickQuickApp,
    pickAssetGroup,
    materialGroupIdx,
    currentGroup,
    pickMaterial,
    addLocalMaterial,
    onMaterialPickerSubmit,
    onReupload,
    pickSmartCover,
    materialPickerVisible,
    materialPickerIds,
    ebpVideoVisible,
    openEbpVideo,
    pickTextImage,
    autoCreateTextImage,
    addSurgeMaterial,
    pickGuideVideo,
    pickCover,
    addSellPoint,
    MORE_WILDCARDS,
    appendWildcard,
    appendAdWildcard,
    insertMoreWildcard,
    wildcardMoreVisible,
    guideVisible,
    guideTitle,
    guideLines,
    guideImage,
    openGuide,
    newTitlePackVisible,
    newTitlePackForm,
    confirmNewTitlePack,
    showLatestTargeting,
    copyLastProduct,
    pickRule,
    onStrategyConfirm,
    openExisting,
    switchToNewProject,
    onProjectConfirm,
    onProjectCancel,
    onExSelection,
    onExSearch,
    onExObjectiveChange,
    onExJump,
    clearSelectedProjects,
    confirmExistingProjects,
    onMultiAccountQuickSelect,
    openSyncDialog,
    onSyncOpen,
    syncList,
    syncFilteredList,
    syncPageRows,
    syncCheckedAccounts,
    syncAllChecked,
    syncHalfChecked,
    toggleSyncAll,
    toggleSyncOne,
    removeSyncAccount,
    onSyncSearch,
    onSyncPage,
    onSyncConfirm,
    applyGroupName,
    shuffleGroups,
    copyFirstGroup,
    ctaRecommendVisible,
    ctaRecommendForm,
    confirmCtaRecommend,
    ctaSaveTplVisible,
    ctaSaveTplForm,
    openCtaSaveTpl,
    confirmCtaSaveTpl,
    randomPickVisible,
    randomPickTitle,
    MATERIAL_FILTERS,
    randomPickForm,
    randomPickRows,
    randomPick,
    confirmRandomPick,
    smartPick,
    refreshGroups,
    addDynRule,
    removeDynRule,
    addFixedRule,
    buildPlan,
    strategyGroup,
    applyStrategyGroup,
    onSaveStrategy,
    goTasks,
    onDocMouseUp,
    adRuleMemory
  })
</script>

<style scoped>
.batch-page { display: flex; flex-direction: column; gap: 16px; padding: 16px 20px 20px; }
.top-bar { display: flex; justify-content: space-between; align-items: center; height: 48px; }
.top-right { display: flex; align-items: center; gap: 12px; }
.page-title { font-size: 16px; font-weight: 600; color: #1d2129; }
.task-link { font-size: 13px; }
.card { background: #fff; border-radius: 6px; padding: 16px; }
.seg-row { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
.seg { display: flex; gap: 12px; }
/* R110：线上「选择策略」「选择任务」按钮实测 160×32（el-button w160） */
.seg :deep(.el-button) { min-width: 120px; margin-left: 0; }
.seg :deep(.seg__btn) { width: 160px; min-width: 160px; }
.est-wrap { position: relative; }
.est { font-size: 14px; color: #4e5969; cursor: pointer; display: flex; align-items: center; gap: 4px; padding: 6px 0; }
.est b { color: #2563eb; font-size: 18px; }
.est__caret { font-size: 12px; color: #86909c; }
.est-panel { position: absolute; top: 100%; right: 0; z-index: 20; width: 560px; margin-top: 8px; background: #fff; border: 1px solid #e5e6eb; border-radius: 8px; box-shadow: 0 6px 16px rgba(0, 0, 0, .08); padding: 12px; }
.est-total { margin-top: 10px; text-align: right; font-size: 13px; color: #4e5969; }
.rule-row { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; margin-bottom: 16px; }
.rule-item { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.rule-label { color: #86909c; }
.rule-value { color: #1d2129; }
/* 媒体账户 / 规则配置：带边框的分组控件（对齐线上） */
.rule-box { display: inline-flex; align-items: center; height: 32px; border: 1px solid #e5e6eb; border-radius: 4px; background: #fff; overflow: hidden; max-width: 100%; }
.rule-box__label { padding: 0 12px; font-size: 13px; color: #86909c; border-right: 1px solid #e5e6eb; align-self: stretch; display: flex; align-items: center; white-space: nowrap; }
.rule-box__value { padding: 0 16px; font-size: 13px; color: #1d2129; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rule-box__value.placeholder { color: #c9cdd4; }
/* 媒体账户：只展示一个账户名，宽度随内容收缩（多账户通过浮层查看） */
.rule-box--acct { flex: none; max-width: 360px; }
.rule-box--acct .rule-box__value { max-width: 220px; }
/* 浮层：全部已选账户名称 */
.acct-all { max-width: 320px; max-height: 260px; overflow-y: auto; }
.acct-all__item { font-size: 13px; line-height: 22px; word-break: break-all; }
.rule-box .rule-box__act { margin-left: 0; padding: 0 12px; font-size: 13px; }
.rule-value.placeholder { color: #c9cdd4; }
.rule-input { width: 220px; }
/* 五列配置区（列宽比例对齐线上：项目 19.2% / 广告信息 15.4% / 创意素材 30.8% / 标题包 19.2% / 落地页 15.4%） */
/* 线上实测列宽：400 / 320 / 640 / 400 / 373（总 2133） */
/* R110：线上 5 列实测宽 360/288/577/360/288（合计 1873）→ 比例 19.2% 15.4% 30.8% 19.2% 15.4% */
.grid-cols { display: grid; grid-template-columns: 19.2% 15.4% 30.8% 19.2% 15.4%; border: 1px solid #e5e6eb; border-radius: 4px; overflow: hidden; }
.col { display: flex; flex-direction: column; min-height: 300px; border-right: 1px solid #e5e6eb; }
.col:last-child { border-right: none; }
.col-head { min-height: 32px; padding: 5px 16px; font-weight: 400; font-size: 14px; color: #333; border-bottom: 1px solid #f2f3f5; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.col-head__right { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.col-head__link { font-size: 12px; color: #999; padding: 0; }
.col-head__title { color: #1d2129; }
.col-count { font-size: 12px; font-weight: 400; color: #86909c; }
.col-head .col-head__act { margin-left: auto; padding: 0; font-size: 12px; }
.col-head .col-head__act + .col-head__act { margin-left: 0; }
/* R112：线上列体内缩 8px（广告信息列首行 x=390 / 列头 x=382；已有项目条目 x=29 / 列 x=21），
 * 本地原为 16px，与线上差 8px —— 统一改为 8px */
.col-body { flex: 1; padding: 8px; overflow-y: auto; }
/* R113：首列空态的「请选择媒体账户」在线上是垂直居中（图1），这里改为居中对齐 */
.col-body--center { display: flex; flex-direction: column; align-items: stretch; justify-content: center; }
.col-body--center .col-pick { align-self: center; }
.proj-col { display: flex; flex-direction: column; width: 100%; gap: 10px; align-items: flex-start; flex: 1; min-height: 0; }
.col-pick { font-size: 13px; }
.col-line { font-size: 13px; color: #4e5969; margin-bottom: 8px; }
.material-list { display: flex; flex-direction: column; gap: 6px; }
.material-chip { font-size: 12px; color: #4e5969; background: #f7f8fa; border-radius: 4px; padding: 6px 8px; }
.col-foot { padding: 8px 16px; border-top: 1px solid #f2f3f5; text-align: center; }
/* R110：线上列卡底部「编辑」实测 26×32（el-button--text el-button--small，12px #197afb） */
.col-foot :deep(.el-button) { min-width: 26px; height: 32px; padding: 9px 0; font-size: 12px; }
.col-foot .el-button { font-size: 12px; color: #197afb; }
.mat-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
.mat-tile__box { position: relative; aspect-ratio: 16 / 10; background: #f2f3f5; border-radius: 2px; display: flex; align-items: center; justify-content: center; }
.mat-tile__tag { font-size: 10px; color: #c9cdd4; }
.pick-list { display: flex; flex-direction: column; gap: 10px; }
.pick-group { display: flex; flex-direction: column; gap: 2px; }
.pick-row { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #4e5969; }
.pick-row__name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pick-row__url { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #86909c; }
.pick-row__x { cursor: pointer; color: #86909c; }
/* 线上 8 个能力按钮的图标是 iconfont .mg-icon-tips-green：16×13、色 rgb(0,182,151)。
   本地无该 iconfont，用同样形状/尺寸/颜色的圆底白勾复刻。 */
.tip-icon { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 13px; margin-right: 6px; border-radius: 50%; background: #00b697; color: #fff; font-style: normal; font-size: 9px; font-weight: 700; line-height: 1; vertical-align: -1px; cursor: help; }
.action-bar { display: flex; justify-content: center; gap: 12px; background: #fff; border-radius: 6px; padding: 16px; }
/* R110：线上「保存策略组」「生成广告预览」实测 120×32（mw120） */
.action-bar :deep(.el-button) { min-width: 120px; }
.preview-card { min-height: 280px; }
.preview-title { font-size: 15px; font-weight: 600; }
.picked-task { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: #4e5969; margin-left: 4px; }
.picked-task__name { max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.picked-task__x { cursor: pointer; color: #86909c; }
.picked-task__edit { font-size: 13px; }
.rule-box__count { padding: 0 12px; font-size: 12px; color: #86909c; border-left: 1px solid #e5e6eb; align-self: stretch; display: flex; align-items: center; white-space: nowrap; }
.proj-blocks { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; width: 100%; }
/* R112：已有项目列表（对齐线上 show-body / exist-project / select-data-item）
 * 线上实测：列体 360 宽，条目区 344 宽（左右各 8px 内边距）；
 * 账户名 14px #333 / 18px 行高；项目名 12px #666 单行省略；右侧 × 移除。 */
/* 已选已有项目较多时不撑高整列：框内约展示 3 条，超出部分垂直滚动查看 */
.exist-list {
  width: 100%;
  max-height: 162px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 4px;
}
.exist-list::-webkit-scrollbar { width: 6px; }
.exist-list::-webkit-scrollbar-thumb { background: #d9dbe1; border-radius: 3px; }
.exist-list::-webkit-scrollbar-thumb:hover { background: #c0c4cc; }
.exist-project { margin-bottom: 4px; }
.exist-project-account {
  font-size: 14px; color: #333; line-height: 18px;
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.select-data-item {
  display: flex; align-items: center; gap: 8px;
  padding-left: 8px; margin-top: 0; margin-bottom: 4px; min-height: 32px;
}
.select-data-item .ellipsis {
  flex: 1; min-width: 0; margin: 0;
  font-size: 12px; color: #666; line-height: 16px;
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.exist-project__del { flex: none; cursor: pointer; font-size: 14px; color: #c9cdd4; }
.exist-project__del:hover { color: #86909c; }
.exist-list__empty { font-size: 12px; color: #86909c; padding: 4px 8px; }
.proj-block { border-top: 1px solid #f2f3f5; padding-top: 8px; width: 100%; }
.proj-block__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; color: #1d2129; font-weight: 600; }
.proj-block__title { white-space: nowrap; }
.proj-block__body { display: flex; flex-direction: column; gap: 2px; margin-top: 6px; width: 100%; }
/* R111：定向包多时不能把「新建项目」列撑高 —— 默认只渲染 1~2 条；
 * 点「获取定向详情」后在原矩形内展开，列表自带垂直滚动条（列高不变，max-height 由 JS 按折叠态实测填入）。
 * scrollbar-width/color 是标准属性：能让 Chromium 的 overlay 滚动条变成占位的经典滚动条，
 * 保证「原矩形内提供垂直滚动条」真的看得见（::-webkit-scrollbar 单独写时 overlay 模式不占位）。 */
.proj-block__body--targeting.is-expanded {
  overflow-y: auto; overflow-x: hidden; box-sizing: border-box;
  scrollbar-width: thin; scrollbar-color: #c9cdd4 transparent;
}
.proj-block__body--targeting.is-expanded::-webkit-scrollbar { width: 8px; }
.proj-block__body--targeting.is-expanded::-webkit-scrollbar-thumb { background: #c9cdd4; border-radius: 4px; }
.proj-block__body--targeting.is-expanded::-webkit-scrollbar-track { background: transparent; }
/* R114：对齐线上 ad-info-item —— label 固定 60px（5 个汉字）+ value 自适应，
 * 长文本在自己的列内换行（不回流到标签行） */
.proj-line { display: flex; align-items: flex-start; font-size: 12px; color: #606266; line-height: 24px; }
.proj-line__label { flex: 0 0 60px; width: 60px; color: #606266; }
.proj-line__value { flex: 1; min-width: 0; margin: 0; overflow-wrap: anywhere; }
.show-more { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; font-size: 12px; color: #197afb; cursor: pointer; }
.show-more__icon { font-size: 12px; }
.proj-line__account { color: #1d2129; }
.audience-info { max-width: 280px; }
.audience-info-category { display: flex; gap: 8px; font-size: 12px; color: #4e5969; }
.estimate-label { color: #86909c; }
.proj-line__sub { color: #c9cdd4; margin-left: 6px; }
.proj-block__time { font-size: 12px; color: #86909c; margin-left: auto; }
.proj-line__loading { font-size: 12px; color: #86909c; padding: 4px 0; }
.sec-list { display: flex; flex-direction: column; gap: 10px; }
.bid-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; width: 100%; }
.bid-card { padding: 10px 12px; border: 1px solid #e5e6eb; border-radius: 4px; cursor: pointer; background: #fff; transition: border-color .2s; }
.bid-card:hover { border-color: #197afb; }
.bid-card.active { border-color: #197afb; background: #f5f9ff; }
.bid-card__title { font-size: 13px; font-weight: 600; color: #1d2129; }
.bid-card__desc { font-size: 12px; color: #86909c; margin-top: 6px; line-height: 1.5; }
.ad-rule-budget { display: flex; align-items: center; gap: 10px; width: 100%; }
.ad-rule-quick { display: flex; gap: 8px; font-size: 12px; }
.ad-rule-quick a { color: #197afb; cursor: pointer; }
.sub-obj { margin: 10px 0 4px; }
.sub-obj__hint { font-size: 12px; color: #86909c; margin-top: 6px; }
.cta-rec__head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: #4e5969; margin-bottom: 12px; }
.cta-rec__list { display: flex; flex-wrap: wrap; gap: 10px 24px; max-height: 60vh; overflow-y: auto; }
.cta-rec__foot { margin-top: 12px; font-size: 13px; color: #86909c; text-align: right; }
.cta-rec__item { font-size: 13px; color: #1d2129; }
.cta-tpl__list { margin-top: 16px; border-top: 1px solid #f2f3f5; padding-top: 12px; }
.cta-tpl__head { font-size: 13px; color: #86909c; margin-bottom: 8px; }
.cta-tpl__item { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #1d2129; padding: 4px 0; }
.cta-tpl__x { cursor: pointer; color: #86909c; }
.mg-body { display: flex; flex-direction: column; gap: 12px; min-height: 520px; }
.mg-accounts { display: flex; flex-direction: column; gap: 6px; }
.mg-account { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #1d2129; }
.mg-account.on .mg-account__id { color: #197afb; }
.mg-account__id { color: #86909c; font-size: 12px; }
.mg-only { margin-bottom: 2px; }
.mg-left { width: 420px; flex: none; border-right: 1px solid #e5e6eb; padding-right: 16px; }
.mg-left__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.mg-left__title { font-size: 14px; font-weight: 600; color: #1d2129; }
.mg-left__ops { display: flex; gap: 8px; }
.mg-search { display: flex; gap: 8px; margin-bottom: 10px; }
.mg-list { max-height: 150px; overflow: auto; border: 1px solid #f2f3f5; border-radius: 4px; padding: 8px; }
.mg-list__item { display: flex; align-items: center; gap: 8px; padding: 4px 0; font-size: 13px; color: #1d2129; }
.mg-list__id { color: #86909c; font-size: 12px; }
.mg-row { display: flex; align-items: center; gap: 10px; margin-top: 10px; font-size: 13px; color: #4e5969; }
.mg-right { flex: 1; min-width: 0; }
.mg-right__head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: #4e5969; margin-bottom: 8px; }
.mg-picked { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; }
.mg-picked__row { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #1d2129; }
.mg-picked__row--sub { padding-left: 16px; color: #4e5969; }
.mg-picked__x { cursor: pointer; color: #86909c; }
.mg-table { margin-bottom: 12px; }
.mg-cell { display: flex; flex-direction: column; font-size: 12px; color: #1d2129; }
.mg-cell__sub { color: #86909c; }
.mg-tree { border: 1px solid #f2f3f5; border-radius: 4px; padding: 10px; }
.mg-tree__node { margin-bottom: 8px; font-size: 13px; color: #1d2129; }
.mg-tree__node--plain { color: #86909c; }
.mg-tree__row { display: flex; align-items: center; gap: 6px; font-weight: 500; }
.mg-tree__child { display: flex; align-items: center; gap: 8px; padding-left: 20px; margin-top: 4px; font-weight: 400; }
.mg-tree__count { margin-left: auto; color: #86909c; font-size: 12px; }
.mg-tree__create { font-size: 12px; }
.proj-inline-table { margin-top: 10px; }
.sel-row { display: flex; align-items: center; gap: 10px; width: 100%; }
.sel-row__ctrl { flex: 1; }
.sel-row__link { font-size: 12px; margin-left: 8px; }
.pimg-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.pimg-logo { width: 56px; height: 56px; border-radius: 8px; background: #4d5cf0; color: #fff; font-size: 18px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
.pimg-add { width: 84px; height: 84px; border: 1px dashed #c9cdd4; border-radius: 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; cursor: pointer; color: #86909c; }
.pimg-add:hover { border-color: #197afb; color: #197afb; }
.pimg-add__plus { font-size: 18px; line-height: 1; }
.pimg-add__text { font-size: 12px; }
.pimg-tag { margin: 0; }
.sel-picked { margin-left: 10px; font-size: 12px; color: #86909c; }
/* 线上抽屉：浅灰蓝底 + 每个板块白色圆角矩形（实测底色 #f0f2f5） */
:deep(.el-drawer__body) { background: #f0f2f5; }
.form-section { background: #ffffff; border-radius: 4px; padding: 16px; margin-bottom: 16px; }
.form-section__title { color: #1d2129; }
/* 推广目的卡片（线上：4 列白底卡片 + 右上角 48px 示例图，无单选圈） */
.obj-grid.el-radio-group { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 4px; flex-direction: initial; }
.obj-card { position: relative; display: block; width: 100%; min-height: 84px; margin: 0 !important; padding: 12px 14px; background: #fff; border: 1px solid #e5e6eb; border-radius: 4px; cursor: pointer; transition: border-color .2s; }
.obj-card:hover { border-color: #197afb; }
.obj-card :deep(.el-radio__input) { display: none; }
.obj-card :deep(.el-radio__label) { display: block; width: 100%; padding-left: 0; }
.obj-card.is-checked { border-color: #197afb; }
.obj-label { display: block; font-size: 14px; color: #1d2129; padding-right: 56px; }
.obj-desc { display: block; margin-top: 8px; font-size: 12px; color: #86909c; line-height: 1.6; }
.obj-img { position: absolute; top: 14px; right: 14px; width: 48px; height: 48px; object-fit: contain; }
.sec-collapse { float: right; font-size: 12px; font-weight: 400; }
.ad-summary { display: flex; gap: 28px; padding: 10px 12px; margin-bottom: 12px; background: #f5f6f7; border-radius: 4px; font-size: 12px; color: #86909c; }
.ad-summary b { color: #1d2129; font-weight: 600; }
.name-wildcards { display: flex; align-items: center; gap: 10px; margin-top: 6px; font-size: 13px; color: #4e5969; }
.name-wildcards__label { color: #86909c; }
.name-warn-hint { font-size: 12px; color: #e6a23c; margin-top: 8px; }
.ad-hint { width: 100%; font-size: 12px; color: #86909c; margin-top: 4px; }
.q-label { margin-right: 4px; }
.q-icon { color: #86909c; cursor: help; vertical-align: -2px; }
.ad-est { position: absolute; right: 24px; top: 18px; z-index: 5; width: 200px; padding: 12px 14px; background: #fff; border: 1px solid #e5e6eb; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,.08); font-size: 12px; color: #4e5969; }
.ad-est__title { font-weight: 600; color: #1d2129; margin-bottom: 6px; }
.ad-est__row { display: flex; justify-content: space-between; line-height: 1.9; }
.ad-est__row b { color: #197afb; }
.sell-hint { font-size: 12px; color: #86909c; margin-bottom: 6px; }
.sell-ops { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.sell-ops--tpl { margin-bottom: 10px; }
.sell-tpl { width: 220px; }
.sell-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px; border: 1px solid #e5e6eb; border-radius: 4px; }
.sell-tags--grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
.sell-tags--grid .sell-tags__head { grid-column: 1 / -1; width: auto; }
.sell-input { flex: 1; }
.ad-promote-tips { font-size: 12px; color: #86909c; line-height: 1.8; margin: -4px 0 14px 120px; }
.ad-warn-hint { width: 100%; font-size: 12px; color: #e6a23c; margin-top: 4px; }
.ad-link-table { margin: 4px 0 12px; }
.ad-link-cell { display: flex; flex-direction: column; font-size: 12px; color: #1d2129; }
.ad-link-cell__id { color: #86909c; }
.ad-link-tag { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.sell-tags__head { width: 100%; display: flex; justify-content: space-between; font-size: 12px; color: #86909c; }
.sell-tag { margin: 0; }
.sell-tags__empty { font-size: 12px; color: #c9cdd4; }
.ad-tip { margin: 4px 0 12px; }
.ad-rule-label { margin-right: 12px; }
.ad-rule-fold { font-size: 12px; }
.ad-rule-box { display: flex; gap: 16px; }
.ad-rule-input { width: 220px; }
.ml-row { display: flex; align-items: flex-start; gap: 16px; margin-bottom: 10px; }
.ml-row__label { width: 110px; text-align: right; font-size: 13px; color: #4e5969; flex: none; line-height: 32px; }
.ml-row__input { flex: 1; }
.targeting-tips { font-size: 12px; color: #86909c; line-height: 1.7; margin: 6px 0 10px; }
.targeting-ops { display: flex; gap: 10px; flex-wrap: wrap; }
/* ---- 选择头条产品（线上 744px 弹窗，按线上截图还原；外壳规则在文件末尾全局块） ---- */
.related-head { display: flex; align-items: center; gap: 12px; padding-right: 20px; }
.related-head__title { font-size: 16px; font-weight: 600; color: #1d2129; line-height: 24px; }
.related-head__link { font-size: 13px; color: #197afb; text-decoration: none; }
.related-head__link:hover { text-decoration: underline; }
.related-tips { font-size: 12px; color: #f7aa47; line-height: 20px; margin-bottom: 12px; }
.related-tips p { margin: 0; }
.related-ver { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; font-size: 14px; color: #1d2129; }
.related-ver__label { margin-right: 12px; }
/* 线上版本切换：两个描边按钮，选中态浅蓝底 + 蓝字 */
.related-ver__group :deep(.el-radio-button__inner) {
  padding: 7px 18px; font-size: 13px; color: #1d2129; border-color: #dcdfe6; box-shadow: none; background: #fff;
}
.related-ver__group :deep(.el-radio-button:first-child .el-radio-button__inner) { border-radius: 4px 0 0 4px; }
.related-ver__group :deep(.el-radio-button:last-child .el-radio-button__inner) { border-radius: 0 4px 4px 0; border-left: 0; }
.related-ver__group :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) {
  color: #197afb; background: #e8f1ff; border-color: #197afb; font-weight: 500;
}
.related-ver__hint { color: #86909c; font-size: 13px; }
.related-ver__clear { margin-left: auto; width: 120px; height: 32px; padding: 0; font-size: 13px; }
.related-body { display: flex; gap: 12px; height: 360px; }
.related-main { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 12px; border: 1px solid #e5e6eb; border-radius: 4px; background: #f7f8fa; }
.related-main__account { width: 100%; margin-bottom: 8px; }
.related-main__row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.related-main__lib { flex: 1; }
.related-main__kw { flex: 1; }
.related-main__search { width: 56px; padding: 0; }
.related-main__count { font-size: 13px; color: #1d2129; margin: 2px 0 8px; }
.related-list { flex: 1; min-height: 0; display: flex; flex-direction: column; border: 1px solid #e5e6eb; border-radius: 4px; background: #fff; overflow: hidden; }
/* 线上：表头「商品名称」(56px / #f8f9fa)，下面是单选 radio 行 */
.related-list__head { flex: none; height: 48px; line-height: 48px; padding: 0 14px; font-size: 13px; color: #1d2129; background: #f8f9fa; border-bottom: 1px solid #e5e6eb; }
.related-list__body { flex: 1; min-height: 0; overflow: auto; padding: 6px 14px; }
.related-list__group { display: flex; flex-direction: column; gap: 0; width: 100%; }
.related-list__item { height: 32px; margin-right: 0; width: 100%; justify-content: flex-start; }
.related-list__item :deep(.el-radio__input) { flex: none; }
.related-list__item :deep(.el-radio__label) { font-size: 13px; color: #1d2129; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 400px; padding-left: 8px; }
.related-list :deep(.el-empty) { padding: 24px 0; }
.related-list :deep(.el-empty__description) { margin-top: 4px; }
.related-list :deep(.el-empty__description p) { font-size: 13px; color: #86909c; }
.related-main__pager { display: flex; justify-content: flex-start; margin-top: 10px; }
.related-main__pager :deep(.el-pagination) { --el-pagination-button-bg-color: #fff; }
.related-picked { width: 196px; flex: none; display: flex; flex-direction: column; padding: 12px; border: 1px solid #e5e6eb; border-radius: 4px; background: #f7f8fa; }
.related-picked__head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: #1d2129; margin-bottom: 8px; }
/* 线上「清空 ◌」：文字 + 右侧圆圈刷新图标 */
.related-picked__clear { padding: 0; height: auto; font-size: 13px; }
.related-picked__refresh {
  display: inline-block; width: 12px; height: 12px; margin-left: 4px; vertical-align: -1px;
  border: 1.5px solid currentColor; border-radius: 50%; position: relative;
}
.related-picked__refresh::after {
  content: ''; position: absolute; left: 3px; top: 1px; width: 3px; height: 3px;
  background: currentColor; border-radius: 50%;
}
.related-picked__body { flex: 1; overflow: auto; background: #fff; border: 1px solid #ebeef5; border-radius: 4px; padding: 6px 10px; }
.related-picked__item { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: #1d2129; padding: 6px 0; gap: 8px; }
.related-picked__name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.related-picked__x { cursor: pointer; color: #86909c; flex: none; }
.related-picked__x:hover { color: #197afb; }
.dl-form__row { display: flex; align-items: center; gap: 12px; }
.dl-form__label { font-size: 13px; color: #4e5969; white-space: nowrap; }
.mode-split--links { display: flex; flex-direction: row; align-items: center; gap: 10px; width: 100%; flex-wrap: nowrap; }
.mode-split--links .mode-split__text { white-space: nowrap; }
.mode-split__link { font-size: 13px; white-space: nowrap; }
.preview-head { display: flex; align-items: center; gap: 16px; margin-bottom: 12px; }
.preview-tabs { display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0; overflow: hidden; }
.preview-tab { font-size: 13px; color: #4e5969; padding: 4px 10px; border-radius: 4px; cursor: pointer; white-space: nowrap; }
.preview-tab.active { color: #197afb; background: #e8f1ff; }
.preview-head__right { display: flex; align-items: center; gap: 16px; margin-left: auto; }
.preview-alert { margin: 12px 0; }
.preview-alert__text { font-size: 13px; color: #4e5969; }
.preview-alert__link { font-size: 13px; padding: 0; vertical-align: baseline; }
.stat-row { display: flex; align-items: center; gap: 24px; padding: 10px 0; font-size: 13px; color: #4e5969; }
.stat-row__item b { color: #1d2129; font-weight: 600; }
.preview-batch { margin-left: auto; }
.preview-table { margin-top: 4px; }
/* 线上：合并的项目单元格与广告行内容均顶对齐 */
.preview-table :deep(.el-table__cell) { vertical-align: top; }
.pv-cell { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: #4e5969; line-height: 1.5; }
.pv-link { font-size: 12px; }
.stat-block { padding: 4px 0; }
.stat-title { color: #86909c; font-size: 13px; }
.stat-value { margin-top: 8px; font-size: 28px; font-weight: 600; color: #1d2129; }
.precheck-list { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }
.precheck-item { display: flex; align-items: center; gap: 8px; }
.precheck-item__msg { font-size: 13px; color: #4e5969; }
.dlg-filter { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.dlg-tip { font-size: 12px; color: #86909c; margin-bottom: 12px; }
/* ===== 选择媒体账户弹窗（对齐线上 49.png） ===== */
.acct-filter { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.acct-f { flex: none; }
.acct-f--project { width: 235px !important; flex: 0 0 235px; }
.acct-f--subject { width: 290px !important; flex: 0 0 290px; }
.acct-f__label { font-size: 13px; color: #4e5969; white-space: nowrap; }
.acct-search__icon { cursor: pointer; }
.acct-search__batch { cursor: pointer; color: #86909c; transition: color .15s; }
.acct-search__batch:hover { color: #165dff; }
/* 搜索组（对齐线上 图2：[账户ID ∨] | [搜索媒体账户 + 批量搜索] | [搜索按钮]，三者共用一个外框） */
.acct-sg {
  display: inline-flex;
  align-items: stretch;
  height: 32px;
  flex: none;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
  overflow: hidden;
  transition: border-color .2s;
}
.acct-sg:hover { border-color: var(--el-border-color-darker); }
.acct-sg:focus-within { border-color: var(--el-color-primary); }
.acct-sg__type { width: 118px !important; flex: 0 0 118px; }
.acct-sg__type :deep(.el-select__wrapper) {
  height: 30px;
  padding-left: 12px;
  padding-right: 26px;
  border-radius: 6px 0 0 6px;
  background: transparent;
  box-shadow: none !important;
  border-right: 1px solid var(--el-border-color);
}
.acct-sg__type :deep(.el-select__caret) { color: var(--el-text-color-placeholder); }
.acct-sg__input { width: 215px !important; flex: 0 0 215px; }
.acct-sg__input :deep(.el-input__wrapper) {
  height: 30px;
  padding-left: 12px;
  background: transparent;
  box-shadow: none !important;
}
.acct-sg__btn {
  flex: none;
  width: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-left: 1px solid var(--el-border-color);
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 15px;
  cursor: pointer;
  transition: color .15s;
}
.acct-sg__btn:hover { color: var(--el-color-primary); }
.acct-clear { padding: 0 4px; font-size: 13px; }
.acct-tip { display: flex; align-items: center; gap: 4px; font-size: 12px; color: #86909c; margin-bottom: 8px; }
.acct-tip__icon { color: #f77234; font-size: 14px; }
.acct-body { display: flex; gap: 12px; align-items: flex-start; }
.acct-body .el-table { flex: 1; min-width: 0; }
.acct-name { font-size: 13px; color: #1d2129; line-height: 1.4; }
.acct-id { font-size: 12px; color: #86909c; line-height: 1.4; }
/* 批量搜索弹层（对齐线上 图2：标题 + 清空 + 精确匹配提示 + 行号文本域 + 清空/搜索） */
.acct-batch { width: 100%; }
.acct-batch__head { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px 10px; }
.acct-batch__title { font-size: 15px; font-weight: 600; color: #1d2129; }
.acct-batch__clear { padding: 0; font-size: 13px; }
.acct-batch__hint { padding: 10px 16px; font-size: 13px; color: #4e5969; background: #f7f8fa; }
.acct-batch__link { color: #165dff; cursor: pointer; }
.acct-batch__editor { display: flex; margin: 0 16px; border: 1px solid #e5e6eb; border-radius: 4px; overflow: hidden; height: 320px; }
.acct-batch__gutter { width: 46px; flex: 0 0 46px; overflow: hidden; background: #fff; border-right: 1px solid #e5e6eb; padding: 10px 0; text-align: right; }
.acct-batch__ln { font-size: 13px; line-height: 20px; color: #86909c; padding-right: 10px; }
.acct-batch__input { flex: 1; min-width: 0; }
.acct-batch__input :deep(.el-textarea__inner) { height: 100%; border: none; box-shadow: none; border-radius: 0; padding: 10px 12px; font-size: 13px; line-height: 20px; color: #1d2129; }
.acct-batch__foot { display: flex; justify-content: flex-end; gap: 10px; padding: 12px 16px 16px; }
.acct-picked { width: 200px; flex: 0 0 200px; border: 1px solid #e5e6eb; border-radius: 4px; display: flex; flex-direction: column; height: 398px; }
.acct-picked__head { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-bottom: 1px solid #f2f3f5; font-size: 13px; color: #1d2129; }
.acct-picked__clear { padding: 0; font-size: 12px; }
.acct-picked__body { flex: 1; overflow-y: auto; padding: 8px 12px; }
/* 已选：每个账户一个矩形，可单独移除 */
.acct-picked__item {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 6px 0 10px;
  margin-bottom: 6px;
  background: #f7f8fa;
  border-radius: 4px;
}
.acct-picked__name { flex: 1; min-width: 0; font-size: 12px; color: #4e5969; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.acct-picked__del { flex: none; cursor: pointer; font-size: 13px; color: #86909c; transition: color .15s; }
.acct-picked__del:hover { color: #165dff; }
.acct-pager { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
.acct-total { font-size: 13px; color: #4e5969; }
.acct-size { width: 96px; }
.acct-jump { font-size: 13px; color: #4e5969; }
.acct-jump__input { width: 46px; }
/* 抽屉分组：独立矩形卡片 */
.form-section { border: 1px solid #e5e6eb; border-radius: 8px; padding: 16px; margin-bottom: 16px; background: #fff; }
.form-section__title { font-size: 14px; font-weight: 600; color: #1d2129; margin-bottom: 16px; padding-bottom: 10px; border-bottom: 1px solid #f2f3f5; }
/* 抽屉表单字段统一纵向单列排列 */
.drawer-form :deep(.el-row) { display: block; margin-left: 0; margin-right: 0; }
.drawer-form :deep(.el-col) { width: 100% !important; max-width: 100% !important; flex: 0 0 100% !important; padding-left: 0 !important; padding-right: 0 !important; }
.drawer-form :deep(.el-form-item) { margin-bottom: 18px; }
.drawer-form :deep(.el-form-item:last-child) { margin-bottom: 0; }
/* 标签与控件视觉优化 */
.drawer-form :deep(.el-form-item__label) { font-size: 13px; color: #1d2129; line-height: 1.5; padding-bottom: 0; }
.drawer-form :deep(.el-form-item.is-required .el-form-item__label::before) { color: #f53f3f; margin-right: 4px; }
.drawer-form :deep(.el-input__wrapper),
.drawer-form :deep(.el-select__wrapper) { border-radius: 6px; }
.drawer-form :deep(.el-radio-group),
.drawer-form :deep(.el-checkbox-group) { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; }
.kw-row { margin-top: 8px; }
.slot-grid { width: 100%; border: 1px solid #e5e6eb; border-radius: 8px; overflow-x: hidden; overflow-y: auto; max-height: 300px; user-select: none; background: #fff; }
.slot-row { display: grid; grid-template-columns: 56px repeat(7, 1fr); align-items: center; }
.slot-head { position: sticky; top: 0; z-index: 2; background: #f7f8fa; border-bottom: 1px solid #e5e6eb; }
.slot-corner, .slot-col, .slot-hour { font-size: 11px; text-align: center; padding: 5px 0; }
.slot-corner { color: #86909c; }
.slot-col { font-weight: 500; color: #1d2129; }
.slot-hour { color: #86909c; }
.slot-cell { height: 14px; margin: 2px 6px; border-radius: 3px; background: #f2f3f5; cursor: pointer; transition: background .15s; }
.slot-cell.on { background: #2563eb; }
.slot-cell:hover { background: #94bfff; }
.slot-cell.on:hover { background: #1d4fd7; }
.slot-actions { width: 100%; display: flex; align-items: center; gap: 12px; margin-top: 10px; padding: 0 2px; }
.slot-hint { font-size: 12px; color: #86909c; }

/* ===== 同步项目与广告弹窗（对齐线上 图3） ===== */
.sync-form { display: grid; grid-template-columns: 92px 1fr; row-gap: 18px; align-items: start; }
.sync-label { font-size: 15px; color: #4e5969; padding-top: 9px; }
.sync-content { min-width: 0; }
.sync-panels { display: flex; gap: 16px; align-items: flex-start; }
.sync-panel { border: 1px solid #e5e6eb; border-radius: 4px; background: #fff; overflow: hidden; }
.sync-panel.left { flex: 1; min-width: 0; }
.sync-panel.right { width: 250px; }
.panel-head {
  height: 38px; display: flex; align-items: center; padding: 0 12px;
  border-bottom: 1px solid #e5e6eb; font-size: 14px; color: #1d2129;
}
.sel-head { justify-content: space-between; }
.panel-search { display: flex; align-items: center; padding: 10px 12px; border-bottom: 1px solid #e5e6eb; }
.sync-type { width: 92px !important; border-radius: 4px 0 0 4px; }
.sync-input { flex: 1; min-width: 0; border-radius: 0; }
.sync-input :deep(.el-input__wrapper) { border-left: none; border-radius: 0; box-shadow: 0 0 0 1px var(--el-input-border-color) inset; }
.sync-search-btn { width: 40px; padding: 8px 0; margin-left: -1px; border-radius: 0 4px 4px 0; border-left: none; color: #4e5969; }
.panel-list { padding: 10px 12px 0; }
.check-all { display: flex; height: 28px; }
.list-scroll { max-height: 286px; overflow-y: auto; }
.list-item { display: flex; height: 32px; align-items: center; }
.list-item :deep(.el-checkbox__label) {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 14px; color: #1d2129;
}
.list-empty { padding: 48px 0; text-align: center; color: #86909c; font-size: 14px; }
.sync-pager { padding: 8px 12px 10px; justify-content: flex-start; }
.sel-body { min-height: 386px; display: flex; flex-direction: column; justify-content: center; }
.sel-scroll { max-height: 386px; overflow-y: auto; padding: 4px 12px; }
.sel-item { padding: 8px 0; font-size: 14px; color: #1d2129; border-bottom: 1px dashed #f2f3f5; }
.sel-item__del { margin-left: 8px; color: #86909c; cursor: pointer; }
.sel-item__del:hover { color: #f53f3f; }
.sync-date { width: 320px !important; }
.sync-tip { margin-top: 8px; font-size: 13px; color: #86909c; }

/* ===== 线上批量搭建页对齐（新增） ===== */
/* 项目列：选择已有项目 / 新建项目 双磁贴
 * R113 对齐线上 ad-config：容器灰底 #f5f5f5，两格各占一半、整列高、文字水平+垂直居中；
 * 选中格 = 白底 + #409eff 蓝字，未选中格 = 透���底 + #606266 灰字。 */
.mode-split {
  display: flex; width: calc(100% + 16px); margin: -8px; align-self: stretch;
  flex: 1; min-height: 0; background: #f5f5f5;
}
.mode-split__cell {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  background: transparent;
  cursor: pointer;
  transition: background .15s, color .15s;
}
.mode-split__cell.active { background: #fff; color: #409eff; }
.mode-split__text { font-size: 14px; color: inherit; }
.mode-split__cell:not(.active) .mode-split__text { color: #606266; }
/* 抖音号 / 产品信息 / 广告设置 按钮行 */
/* 线上实测：8 按钮从 x=37 起左对齐铺开，间距 16px（关联产品 x=37 / 分包 x=153 / 定向包 x=304 …） */
.cfg-btns { display: flex; justify-content: flex-start; gap: 16px; margin-top: 0; padding: 8px 16px; border: 1px solid #e5e6eb; border-top: none; border-radius: 0 0 4px 4px; }
.cfg-btns .el-button { font-size: 12px; color: #666; background: #fff; border-color: #d0d0d0; border-radius: 3px; padding: 9px 15px; }
/* 规则配置：卡片式 */
.rule-form :deep(.el-form-item__label) { font-size: 14px; color: #1d2129; white-space: nowrap; word-break: keep-all; }
/* 底部单行字段（每个账户指定项目数 / 每个项目广告数上限 / 每个项目指定广告数）：标签 + ⓘ + 输入框同行不换行 */
.rule-inline-item :deep(.el-form-item__content) { flex-wrap: nowrap; white-space: nowrap; align-items: center; }
.rule-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; width: 100%; }
.rule-card { border: 1px solid #e5e6eb; border-radius: 6px; padding: 12px; cursor: pointer; transition: border-color .15s, background .15s; min-height: 100px; }
.rule-card:hover { border-color: #94bfff; }
.rule-card.active { border-color: #2563eb; background: #f2f7ff; }
.rule-card.disabled { background: #f7f8fa; cursor: not-allowed; }
.rule-card.disabled .rule-card__title { color: #86909c; }
.rule-card__title { font-size: 14px; color: #1d2129; margin-bottom: 6px; }
.rule-card__desc { font-size: 12px; color: #86909c; line-height: 1.6; }
.rule-qa { color: #86909c; cursor: help; margin-right: 6px; }
/* 多账户分配规则等三选一卡片 */
.card-choices { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; width: 100%; }
.choice-card { border: 1px solid #e5e6eb; border-radius: 6px; padding: 12px; cursor: pointer; transition: border-color .15s, background .15s; }
.choice-card:hover { border-color: #94bfff; }
.choice-card.active { border-color: #2563eb; background: #f2f7ff; }
.choice-card__title { font-size: 14px; color: #1d2129; margin-bottom: 4px; }
.choice-card__desc { font-size: 12px; color: #86909c; }
/* 每个创意组配置：数量输入 */
.count-row { display: flex; gap: 24px; flex-wrap: wrap; }
.count-item { display: flex; align-items: center; gap: 8px; }
.count-item__label { font-size: 13px; color: #4e5969; }
/* 统一配置创意组名 */
.inline-row { display: flex; gap: 8px; align-items: center; width: 100%; }
.inline-row .el-input { flex: 1; }
/* 创意制作工具条 */
.rp-filters { display: flex; flex-wrap: wrap; gap: 4px; }
.rp-filter-cnt { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 13px; color: #4e5969; }
.rp-unit { margin-left: 6px; color: #86909c; }
.group-head__name { font-size: 13px; font-weight: 600; color: #1d2129; }
.tp-filters { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #4e5969; }
.creative-toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
.creative-group { border: 1px solid #e5e6eb; border-radius: 8px; padding: 12px; margin-bottom: 12px; }
.group-head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.group-tabs :deep(.el-tabs__header) { margin-bottom: 10px; }
/* 动态选取规则 */
.dyn-rule { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.dyn-rule__label { font-size: 13px; color: #4e5969; }
/* 抽屉分组附加说明 */
.form-section__extra { font-size: 13px; font-weight: 400; color: #86909c; }
.dlg-tip.warn { color: #f77234; }
/* 选择已有项目抽屉（对齐线上：大卡片 = 筛选 + 当前项目 + 选择已有项目 + 项目表 + 分页） */
.ex-card { position: relative; border: 1px solid #e5e6eb; border-radius: 4px; background: #fff; padding: 16px 20px 20px; }
.ex-card__fold { position: absolute; right: 16px; top: 24px; font-size: 16px; color: #86909c; cursor: pointer; transition: color .15s; }
.ex-card__fold:hover { color: #165dff; }
/* 筛选：3 列「标签 + 控件」合成输入框 */
.ex-filter-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; padding-right: 56px; }
.ex-field {
  display: flex; align-items: center; height: 32px; min-width: 0;
  border: 1px solid var(--el-border-color); border-radius: 4px;
  background: var(--el-fill-color-blank); overflow: hidden; transition: border-color .2s;
}
.ex-field:hover { border-color: var(--el-border-color-darker); }
.ex-field:focus-within { border-color: var(--el-color-primary); }
.ex-field__label {
  flex: none; display: inline-flex; align-items: center; justify-content: flex-end; gap: 2px; height: 100%;
  padding: 0 10px 0 12px; font-size: 14px; color: #1d2129; white-space: nowrap;
  border-right: 1px solid var(--el-border-color); cursor: pointer;
}
.ex-field__label--type { cursor: pointer; }
.ex-field__caret { font-size: 12px; display: inline-flex; color: #86909c; }
.ex-field__ctrl { flex: 1; min-width: 0; }
.ex-field__ctrl :deep(.el-select__wrapper) { height: 30px; padding-left: 10px; background: transparent; box-shadow: none !important; }
.ex-field__ctrl :deep(.el-select__caret) { color: var(--el-text-color-placeholder); }
.ex-field__ctrl :deep(.el-select__placeholder) { font-size: 14px; }
.ex-field__ctrl :deep(.el-input__wrapper) { height: 30px; padding-left: 10px; background: transparent; box-shadow: none !important; }
/* 状态（线上为二级联动）*/
.ex-field__ctrl :deep(.el-cascader) { width: 100%; }
.ex-field__ctrl :deep(.el-cascader .el-input__suffix) { color: var(--el-text-color-placeholder); }
.ex-field__btn {
  flex: none; width: 34px; height: 100%; display: inline-flex; align-items: center; justify-content: center;
  border-left: 1px solid var(--el-border-color); color: var(--el-text-color-regular); cursor: pointer; transition: color .15s;
}
.ex-field__btn:hover { color: var(--el-color-primary); }
/* 当前项目 */
.ex-current { margin: 14px 0 12px; }
.ex-current__label { font-size: 15px; font-weight: 600; color: #1d2129; }
.ex-current__detail { margin-top: 4px; font-size: 13px; line-height: 22px; color: #86909c; }
.ex-current__detail b { color: #1d2129; font-weight: 600; }
.ex-current__none { margin-top: 4px; font-size: 13px; line-height: 22px; color: #86909c; }
/* 选择已有项目 */
.ex-pick {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 12px 14px; border: 1px solid #e5e6eb; border-radius: 4px; background: #f7f8fa;
}
.ex-pick__left { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; flex: 1; min-width: 0; }
.ex-pick__title { font-size: 15px; font-weight: 600; color: #1d2129; }
.ex-pick__cost { font-size: 14px; }
.ex-pick__range { width: 250px; flex: none; }
.ex-pick__range :deep(.el-date-editor) { width: 100% !important; }
.ex-pick__right { display: flex; gap: 10px; flex: none; }
.ex-btn { border-radius: 4px; color: #165dff; border-color: #165dff; background: #fff; }
.ex-btn:hover { color: #fff; border-color: #165dff; background: #165dff; }
/* 项目表 + 分页 */
.ex-table { margin-top: 12px; }
.ex-acct-head__check { color: #00b42a; }
/* 账户名称吸顶：滚动时始终能看到当前账户名 */
.ex-acct-cell {
  position: sticky;
  top: 4px;
  z-index: 1;
  display: flex;
  width: fit-content;
  max-width: 100%;
  align-items: center;
  gap: 4px;
  padding: 2px 0;
  background: #fff;
  font-size: 13px;
  color: #1d2129;
}
.ex-acct-cell__name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ex-table :deep(th.ex-acct-th) { background: #e8f3ff; }
/* 账户列：同一账户的项目合并为一个单元格（每个账户独占一行） */
.ex-table :deep(td.ex-acct-td) { vertical-align: top; }
/* 让 .cell 撑满合并后的单元格，账户名才能在单元格内吸顶 */
.ex-table :deep(td.ex-acct-td .cell) {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  overflow: visible;
}
.ex-pname { font-size: 13px; font-weight: 600; color: #1d2129; }
.ex-pid { font-size: 12px; color: #86909c; }
/* 分页 */
.ex-pager { display: flex; align-items: center; gap: 12px; padding: 12px 4px 0; }
.ex-total { font-size: 14px; color: #4e5969; }
.ex-size { width: 104px; }
.ex-jump { font-size: 14px; color: #4e5969; }
.ex-jump__input { width: 46px; }
/* 任务筛选 */
.task-filter { align-items: center; }
/* 分页 */
.sg-pager { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
.sg-total { font-size: 14px; color: #4e5969; }
.sg-jump { font-size: 14px; color: #4e5969; }
.sg-jump-input { width: 46px; }
</style>

<style>
/* 弹窗外壳（teleport 到 body，需全局样式） */
.rule-dialog .el-dialog__title,
.acct-dialog .el-dialog__title,
.task-dialog .el-dialog__title,
.save-dialog .el-dialog__title,
.sync-dialog .el-dialog__title { color: #1d2129; font-size: 16px; font-weight: 600; }
.rule-dialog .el-dialog__body { padding-top: 16px; }
.rule-dialog { max-width: calc(100vw - 40px); }
.acct-dialog { max-width: calc(100vw - 40px); }
.acct-dialog .el-dialog__body { padding-top: 16px; }
/* 批量搜索浮层外壳（teleport 到 body，需全局样式） */
.acct-batch-pop.el-popover { --el-popover-padding: 0; border-radius: 6px; }
.task-dialog .el-dialog__body { padding-top: 12px; }
/* 选择头条产品弹窗外壳（teleport 到 body，需全局样式） */
.related-dialog { max-width: calc(100vw - 40px); padding: 0; }
.related-dialog .el-dialog__header { padding: 18px 24px 8px; margin-right: 0; }
.related-dialog .el-dialog__body { padding: 0 24px 10px; }
.related-dialog .el-dialog__footer { padding: 10px 24px 20px; }

/* 随机选择 / 智能优选 / 一键测新 弹窗（线上 500px，标题右侧带 ⓘ） */
.rp-dialog { padding-bottom: 0; }
.rp-dialog .el-dialog__header { padding: 16px 20px 8px; margin-right: 0; }
.rp-dialog .el-dialog__body { padding: 6px 20px 0; }
.rp-dialog .el-dialog__footer { padding: 12px 20px 18px; }
.rp-header { display: flex; align-items: center; gap: 6px; }
.rp-header__title { font-size: 16px; font-weight: 600; color: #1d2129; }
.rp-header__q {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  font-size: 11px;
  line-height: 1;
  color: #fff;
  background: #c9cdd4;
  border-radius: 50%;
  cursor: default;
}
.rp-form .el-form-item { margin-bottom: 10px; }
.rp-form .el-form-item__label { font-size: 12px; color: #4e5969; padding-right: 8px; line-height: 26px; white-space: nowrap; }
.rp-form .el-form-item__content { line-height: 26px; }
.rp-form .el-radio-button__inner { padding: 0 10px; height: 26px; line-height: 24px; font-size: 12px; }
/* 素材类型/版式/属性/使用情况：多选按钮组（「不限」互斥），视觉与 radio-button 一致 */
.rp-form .el-checkbox-button__inner {
  padding: 0 10px;
  height: 26px;
  line-height: 24px;
  font-size: 12px;
  border-radius: 0;
  box-shadow: none;
  background: #fff;
  border-color: #dcdfe6;
  color: #4e5969;
}
.rp-form .el-checkbox-button:first-child .el-checkbox-button__inner { border-radius: 4px 0 0 4px; }
.rp-form .el-checkbox-button:last-child .el-checkbox-button__inner { border-radius: 0 4px 4px 0; }
.rp-form .el-checkbox-button.is-checked .el-checkbox-button__inner {
  background: #197afb;
  border-color: #197afb;
  color: #fff;
}
.rp-form .el-input__wrapper,
.rp-form .el-select__wrapper { min-height: 28px; }
.rp-line { display: flex; align-items: center; gap: 10px; width: 100%; }
.rp-catalog { width: 152px; flex: none; }
.rp-hint { font-size: 12px; color: #86909c; }
.rp-filters { display: flex; flex-wrap: wrap; gap: 4px; }
.rp-filters .el-checkbox {
  height: 26px;
  margin-right: 0;
  padding: 0 4px;
  font-size: 10px;
  border: 1px solid #dcdfe6;
  border-radius: 3px;
}
.rp-filters .el-checkbox.is-checked { color: #197afb; background: #d6eaff; border-color: #197afb; }
.rp-filters .el-checkbox__label { font-size: 10px; padding-left: 2px; }
.rp-filters .el-checkbox__inner { width: 10px; height: 10px; }
.rp-filters .el-checkbox__inner::after { top: -1px; left: 2px; }
.rp-count { width: 66px; }
</style>
