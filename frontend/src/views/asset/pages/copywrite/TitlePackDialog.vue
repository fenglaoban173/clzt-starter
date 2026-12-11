<template>
  <el-dialog
    :model-value="modelValue"
    width="860px"
    align-center
    class="tpd-dialog"
    :close-on-click-modal="false"
    destroy-on-close
    @update:model-value="(v) => emit('update:modelValue', v)"
    @open="init"
  >
    <!-- 新建：标题「添加标题包」；编辑：标题 + 数据清零提示 -->
    <template v-if="mode === 'edit'" #header="{ close }">
      <div class="tpd-head">
        <span class="tpd-title">编辑标题包</span>
        <span class="tpd-warn">
          <el-icon class="tpd-warn-icon"><WarningFilled /></el-icon>
          编辑后标题包数据将清零，按照新标题包重新统计
        </span>
      </div>
    </template>
    <template v-else #header="{ close }">
      <div class="tpd-head">
        <span class="tpd-title">添加标题包</span>
      </div>
    </template>

    <div class="tpd-body">
      <!-- 每组标题数量（仅新建） -->
      <div v-if="mode === 'create'" class="tpd-row">
        <label class="tpd-label">每组标题数量</label>
        <div class="tpd-stepper">
          <button class="tpd-stepper__btn" :disabled="groupSize <= 1" @click="groupSize -= 1">−</button>
          <input v-model.number="groupSize" class="tpd-stepper__input" />
          <button class="tpd-stepper__btn" :disabled="groupSize >= 100" @click="groupSize += 1">+</button>
        </div>
      </div>

      <!-- 标题包名称 -->
      <div class="tpd-row">
        <label class="tpd-label">标题包名称</label>
        <div class="tpd-name">
          <el-input v-model="name" class="tpd-name__input" placeholder="请输入标题包名称" maxlength="40" />
          <div v-if="mode === 'create'" class="tpd-fit">
            适配符：
            <a class="tpd-link" @click="appendDynamicNo">+动态标号</a>
          </div>
        </div>
      </div>

      <!-- 动态标号起始值（仅新建） -->
      <div v-if="mode === 'create'" class="tpd-row">
        <label class="tpd-label">动态标号起始值</label>
        <div class="tpd-stepper">
          <button class="tpd-stepper__btn" :disabled="startNo <= 1" @click="startNo -= 1">−</button>
          <input v-model.number="startNo" class="tpd-stepper__input" />
          <button class="tpd-stepper__btn" :disabled="startNo >= 999" @click="startNo += 1">+</button>
        </div>
      </div>

      <!-- 标题编辑区 -->
      <div class="tpd-editor">
        <div class="tpd-editor__head">
          <span class="tpd-editor__title">请输入标题（{{ count }}/{{ maxCount }}）</span>
          <span class="tpd-editor__ops">
            <a class="tpd-link" @click="openWordPack">+插入动态词包</a>
            <a v-if="mode === 'create'" class="tpd-link" @click="shuffle">乱序</a>
            <a class="tpd-link" @click="clearTitles">清空</a>
          </span>
        </div>
        <div class="tpd-editor__hint">标题长度范围为5~55个字，添加多个标题请换行</div>
        <div class="tpd-editor__body">
          <div class="tpd-editor__gutter" ref="gutterRef">
            <div v-for="n in lineCount" :key="n" class="tpd-line-no">{{ n }}</div>
          </div>
          <el-input
            ref="textareaRef"
            v-model="text"
            type="textarea"
            :rows="10"
            resize="none"
            class="tpd-textarea"
            placeholder="请粘贴或输入标题，回车可换行"
            @input="onInput"
            @click="syncCaret"
            @keyup="syncCaret"
            @scroll="syncScroll"
          />
        </div>
      </div>
    </div>

    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" :disabled="!canConfirm" @click="confirm">确定</el-button>
    </template>

    <!-- 公共词包（插入动态词包） -->
    <AdWordPackDialog v-model="wordpackVisible" @insert="onWordPackInsert" />
  </el-dialog>
</template>

<script setup>
import { computed, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { WarningFilled } from '@element-plus/icons-vue';
import AdWordPackDialog from '@/views/build/components/AdWordPackDialog.vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  // 'create' 添加标题包 / 'edit' 编辑标题包
  mode: { type: String, default: 'create' },
  // 编辑模式下的标题包 { name, titles }
  pack: { type: Object, default: null },
  // 新建模式下预置的标题（标题库勾选带入）
  presetTitles: { type: Array, default: () => [] },
});
const emit = defineEmits(['update:modelValue', 'confirm']);

/** 新建时最多可输入的行数（线上：500） */
const MAX_LINES = 500;
/** 编辑时标题包内最多标题数（线上：10） */
const MAX_TITLES = 10;

const name = ref('');
const text = ref('');
const groupSize = ref(10);
const startNo = ref(1);

const textareaRef = ref(null);
const gutterRef = ref(null);
const wordpackVisible = ref(false);
/** 光标所在行（插入动态词包时插入到该行末尾） */
const caretLine = ref(0);

/** 标题行（按换行拆分） */
const lines = computed(() => text.value.split('\n'));
const lineCount = computed(() => Math.max(lines.value.length, 1));
const count = computed(() => (props.mode === 'edit' ? lines.value.filter((l) => l.trim()).length : lineCount.value));
const maxCount = computed(() => (props.mode === 'edit' ? MAX_TITLES : MAX_LINES));

/** 标题合法性：名称必填；每行标题 5~55 字（动态词包占位符不计入） */
function stripPack(str) {
  return String(str || '').replace(/\{[^{}]*\}/g, '');
}
function charLen(str) {
  let n = 0;
  for (const ch of stripPack(str)) n += /[\x00-\xff]/.test(ch) ? 0.5 : 1;
  return Math.floor(n);
}
const badLine = computed(() => {
  const list = lines.value;
  for (let i = 0; i < list.length; i += 1) {
    if (!list[i].trim()) continue;
    const n = charLen(list[i]);
    if (n < 5 || n > 55) return { no: i + 1, len: n };
  }
  return null;
});
const canConfirm = computed(() => {
  if (!String(name.value || '').trim()) return false;
  if (!lines.value.some((l) => l.trim())) return false;
  return !badLine.value;
});

function init() {
  if (props.mode === 'edit') {
    name.value = props.pack?.name || '';
    text.value = (props.pack?.titles || []).join('\n');
  } else {
    name.value = '';
    text.value = (props.presetTitles || []).join('\n');
    groupSize.value = 10;
    startNo.value = 1;
  }
  caretLine.value = 0;
}

/** 文本变化时同步行号 */
function onInput() {
  syncCaret();
}

/** 记录光标所在行 */
function syncCaret() {
  const ta = textareaRef.value?.textarea;
  if (!ta) return;
  const pos = ta.selectionStart == null ? 0 : ta.selectionStart;
  caretLine.value = ta.value.slice(0, pos).split('\n').length - 1;
}

/** 行号栏与文本区滚动同步 */
function syncScroll() {
  const ta = textareaRef.value?.textarea;
  const gutter = gutterRef.value;
  if (ta && gutter) gutter.scrollTop = ta.scrollTop;
}

/** 适配符：+动态标号 */
function appendDynamicNo() {
  name.value = `${name.value}{动态标号}`;
}

/** 乱序：打乱标题顺序 */
function shuffle() {
  const arr = lines.value.filter((l) => l.trim());
  if (arr.length < 2) {
    ElMessage.warning('至少需要 2 条标题才能乱序');
    return;
  }
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  text.value = arr.join('\n');
}

/** 清空标题 */
function clearTitles() {
  text.value = '';
  caretLine.value = 0;
}

/** 打开公共词包 */
function openWordPack() {
  wordpackVisible.value = true;
}

/** 插入动态词包占位符 {词包名} */
function onWordPackInsert(pack) {
  const token = `{${pack && pack.name ? pack.name : '词包'}}`;
  const list = lines.value.slice();
  const idx = Math.min(Math.max(caretLine.value, 0), list.length - 1);
  list[idx] = `${list[idx]}${token}`;
  text.value = list.join('\n');
}

function close() {
  emit('update:modelValue', false);
}

function confirm() {
  if (!String(name.value || '').trim()) {
    ElMessage.warning('请输入标题包名称');
    return;
  }
  const titles = lines.value.map((l) => l.trim()).filter(Boolean);
  if (!titles.length) {
    ElMessage.warning('请至少输入 1 条标题');
    return;
  }
  if (badLine.value) {
    ElMessage.warning(`第${badLine.value.no}行标题长度范围为 5-55个字`);
    return;
  }
  emit('confirm', {
    name: String(name.value).trim(),
    titles,
    group_size: groupSize.value,
    start_no: startNo.value,
  });
  emit('update:modelValue', false);
}
</script>

<style scoped>
.tpd-body { --el-font-size-base: 14px; font-size: 14px; color: #606266; }
.tpd-head { display: flex; align-items: center; gap: 12px; }
.tpd-title { font-size: 16px; font-weight: 700; color: #333; }
.tpd-warn { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: #909399; }
.tpd-warn-icon { color: #e6a23c; }

/* ---------- 表单行 ---------- */
.tpd-row { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 18px; }
.tpd-label { flex: none; width: 110px; text-align: right; font-size: 14px; color: #333; line-height: 32px; }
/* 数字步进器：− 值 +（横向，线上样式） */
.tpd-stepper {
  display: inline-flex; align-items: center; height: 32px;
  border: 1px solid #dcdfe6; border-radius: 3px; background: #fff; overflow: hidden;
}
.tpd-stepper__btn {
  width: 32px; height: 30px; border: none; background: #fff; color: #606266;
  font-size: 16px; line-height: 30px; cursor: pointer;
}
.tpd-stepper__btn:hover:not(:disabled) { color: #197afb; background: #f5f7fa; }
.tpd-stepper__btn:disabled { color: #c0c4cc; cursor: not-allowed; }
.tpd-stepper__input {
  width: 56px; height: 30px; border: none; border-left: 1px solid #dcdfe6; border-right: 1px solid #dcdfe6;
  text-align: center; font-size: 14px; color: #333; outline: none;
}
.tpd-name { flex: 1; min-width: 0; }
.tpd-name__input { width: 100%; max-width: 400px; }
.tpd-fit { margin-top: 6px; font-size: 13px; color: #606266; }
.tpd-link { color: #197afb; cursor: pointer; font-size: 13px; }

/* ---------- 标题编辑区 ---------- */
.tpd-editor { border: 1px solid #e5e6eb; }
.tpd-editor__head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 12px; border-bottom: 1px solid #e5e6eb;
}
.tpd-editor__title { font-size: 14px; color: #333; }
.tpd-editor__ops { display: flex; align-items: center; gap: 12px; }
.tpd-editor__hint {
  padding: 8px 12px; font-size: 12px; color: #999;
  background: #f4f6f9; border-bottom: 1px solid #e5e6eb;
}
.tpd-editor__body { display: flex; min-height: 220px; }
.tpd-editor__gutter {
  flex: none; width: 40px; padding-top: 10px; overflow: hidden;
  border-right: 1px solid #e5e6eb; background: #fafafa;
}
.tpd-line-no { height: 22px; line-height: 22px; font-size: 12px; color: #909399; text-align: center; }
.tpd-textarea { flex: 1; min-width: 0; }
.tpd-textarea :deep(.el-textarea__inner) {
  height: 100%; padding: 10px 12px; font-size: 14px; line-height: 22px; color: #333;
  border: none; border-radius: 0; box-shadow: none; background: #fff;
}
</style>

<style>
.tpd-dialog { padding: 0; }
.tpd-dialog .el-dialog__header { margin-right: 0; padding: 14px 24px; border-bottom: 1px solid #e8eaec; }
.tpd-dialog .el-dialog__title { font-size: 16px; font-weight: 700; line-height: 18px; color: #333; }
.tpd-dialog .el-dialog__body { padding: 20px 24px; }
.tpd-dialog .el-dialog__footer { padding: 0 24px 20px; }
.tpd-dialog .el-dialog__footer .el-button { width: 80px; height: 32px; }
.tpd-dialog .el-dialog__footer .el-button + .el-button { margin-left: 16px; }
.tpd-dialog .el-dialog__footer .el-button--primary { background: #197afb; border-color: #197afb; }
.tpd-dialog .el-dialog__footer .el-button--primary:hover { background: #4a9bff; border-color: #4a9bff; }
.tpd-dialog .el-dialog__footer .el-button:not(.el-button--primary) { border-color: #d0d0d0; color: #666; }
.tpd-dialog .el-dialog__footer .el-button--primary.is-disabled,
.tpd-dialog .el-dialog__footer .el-button--primary.is-disabled:hover {
  color: #fff; background: #a0cfff; border-color: #a0cfff;
}
</style>
