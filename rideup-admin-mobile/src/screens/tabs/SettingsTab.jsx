import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button } from 'react-native-paper';
import { getSystemConfig, updateSystemConfig } from '../../api/api';
import { Text, TextInput } from '../../components/Typography';
import { FONT, accent, colors, radius } from '../../theme';
import { fmtDateTime } from '../../utils/format';
import { useLayout } from '../../utils/useLayout';

const GROUPS = [
  {
    key: 'debt',
    title: 'Hoa hồng và công nợ',
    desc: 'Phí nền tảng thu trên mỗi chỗ khách đặt và mức nợ hoa hồng tối đa của tài xế. Tỉ lệ hoa hồng được chốt cho từng chuyến lúc tài xế tạo chuyến, nên đổi tỉ lệ không ảnh hưởng các chuyến đã tạo.',
    icon: 'cash-clock',
    color: accent.green,
    fields: [
      { name: 'commissionPercent', label: 'Hoa hồng nền tảng', hint: 'Phần trăm thu trên tiền mỗi chỗ. Khách trả tiền mặt: cộng vào nợ của tài xế. Khách trả thẻ: trừ trước khi chuyển tiền cho tài xế. Chỉ áp dụng cho chuyến tạo sau khi lưu.', suffix: '%', min: 0, max: 50 },
      { name: 'debtLimitVnd', label: 'Hạn mức nợ tối đa', hint: 'Nợ hoa hồng vượt mức này thì tài xế không tạo chuyến, không duyệt yêu cầu đặt chỗ và không bắt đầu chuyến được cho đến khi trả nợ.', suffix: 'đ', min: 0, max: 10_000_000, money: true },
    ],
  },
  {
    key: 'time',
    title: 'Thời gian',
    desc: 'Các mốc thời gian cho thanh toán, duyệt, bắt đầu và huỷ chuyến. Việc tự hết hạn và tự huỷ do hệ thống kiểm tra khoảng mỗi phút một lần. Giá trị mới áp dụng ngay sau khi lưu.',
    icon: 'clock-outline',
    color: accent.blue,
    fields: [
      { name: 'pendingPaymentMinutes', label: 'Chờ khách thanh toán', hint: 'Khách chọn trả bằng thẻ phải thanh toán xong trong thời gian này, quá hạn thì yêu cầu đặt chỗ tự hết hạn.', suffix: 'phút', min: 5, max: 60 },
      { name: 'waitingApprovalHours', label: 'Chờ tài xế duyệt', hint: 'Tính từ lúc khách đặt chỗ. Tài xế không duyệt trong thời gian này thì yêu cầu tự hết hạn, khoản tạm giữ trên thẻ của khách được huỷ.', suffix: 'giờ', min: 1, max: 72 },
      { name: 'startEarlyMinutes', label: 'Bắt đầu chuyến sớm', hint: 'Tài xế được bấm bắt đầu chuyến sớm nhất bao nhiêu phút trước giờ khởi hành. Khi chuyến bắt đầu, các yêu cầu còn chờ duyệt bị từ chối.', suffix: 'phút', min: 0, max: 120 },
      { name: 'noShowCancelMinutes', label: 'Tự huỷ khi tài xế không chạy', hint: 'Quá giờ khởi hành chừng này phút mà tài xế chưa bắt đầu thì hệ thống tự huỷ chuyến và mọi yêu cầu đặt chỗ, khoản tạm giữ trên thẻ của khách được huỷ.', suffix: 'phút', min: 5, max: 180 },
      { name: 'customerCancelBeforeMinutes', label: 'Khách huỷ yêu cầu đã duyệt', hint: 'Khách chỉ được huỷ yêu cầu đã được duyệt khi còn ít nhất chừng này phút trước giờ khởi hành. Yêu cầu chưa duyệt thì khách huỷ lúc nào cũng được.', suffix: 'phút', min: 0, max: 1440 },
    ],
  },
];

const FIELDS = GROUPS.flatMap((g) => g.fields);

function toForm(config) {
  return Object.fromEntries(FIELDS.map((f) => [f.name, config ? String(config[f.name] ?? '') : '']));
}

function errorOf(field, value) {
  if (value === '') return 'Không được để trống';
  const n = Number(value);
  if (n < field.min || n > field.max) return `Từ ${field.min.toLocaleString('vi-VN')} đến ${field.max.toLocaleString('vi-VN')} ${field.suffix}`;
  return null;
}

const isWeb = Platform.OS === 'web';

function ConfigRow({ field, value, original, onChange, last, wide }) {
  const [focused, setFocused] = useState(false);
  const error = errorOf(field, value);
  const dirty = value !== original;
  const display = field.money && value !== '' ? Number(value).toLocaleString('vi-VN') : value;
  const maxDigits = String(field.max).length;

  return (
    <Pressable
      focusable={false}
      style={({ hovered }) => [
        styles.row,
        wide && styles.rowWide,
        !last && styles.rowDivider,
        hovered && styles.rowHover,
      ]}
    >
      <View style={styles.rowText}>
        <View style={styles.labelLine}>
          <Text style={styles.label}>{field.label}</Text>
          {dirty && <Text style={styles.dirtyTag}>Đã sửa</Text>}
        </View>
        <Text style={[styles.hint, !!error && styles.hintError]}>{error || field.hint}</Text>
      </View>
      <View style={styles.inputCol}>
        <View style={[
          styles.inputBox,
          wide && styles.inputBoxWide,
          focused && styles.inputBoxFocused,
          !!error && styles.inputBoxError,
        ]}>
          <TextInput
            style={styles.input}
            value={display}
            onChangeText={(t) => onChange(t.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, maxDigits))}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            keyboardType="number-pad"
            inputMode="numeric"
            placeholder="0"
            placeholderTextColor="#cbd5e1"
          />
          <View style={styles.suffixBox}>
            <Text style={styles.suffix}>{field.suffix}</Text>
          </View>
        </View>
        {wide && (
          <Text style={styles.range}>
            {field.min.toLocaleString('vi-VN')} – {field.max.toLocaleString('vi-VN')}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

export default function SettingsTab({ config, onConfigChange, onMessage }) {
  const { wide } = useLayout();
  const [form, setForm] = useState(toForm(config));
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const original = toForm(config);

  useEffect(() => {
    setForm(toForm(config));
  }, [config]);

  const dirtyCount = FIELDS.filter((f) => form[f.name] !== original[f.name]).length;
  const hasError = FIELDS.some((f) => errorOf(f, form[f.name]));
  const canSave = !saving && dirtyCount > 0 && !hasError;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    try {
      const payload = Object.fromEntries(FIELDS.map((f) => [f.name, Number(form[f.name])]));
      const res = await updateSystemConfig({ ...payload, version: config.version });
      onConfigChange(res.data);
      onMessage(res.message);
      setJustSaved(true);
    } catch (e) {
      onMessage('Lỗi: ' + (e.response?.data?.message || e.message));
      if (e.response?.status === 409) {
        getSystemConfig().then(onConfigChange).catch(() => {});
      }
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return undefined;
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!justSaved) return undefined;
    if (dirtyCount > 0) {
      setJustSaved(false);
      return undefined;
    }
    const timer = setTimeout(() => setJustSaved(false), 3000);
    return () => clearTimeout(timer);
  }, [justSaved, dirtyCount]);

  const status = hasError
    ? { icon: 'alert-circle-outline', color: colors.danger, text: 'Có giá trị không hợp lệ' }
    : dirtyCount > 0
      ? { icon: 'pencil-outline', color: '#b45309', text: `Bạn có ${dirtyCount} thay đổi chưa lưu` }
      : justSaved
        ? { icon: 'check-circle-outline', color: colors.success, text: 'Đã lưu thay đổi' }
        : { icon: 'information-outline', color: '#94a3b8', text: 'Chưa có thay đổi nào' };

  useEffect(() => {
    if (!isWeb || typeof window === 'undefined' || dirtyCount === 0) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirtyCount]);

  return (
    <View style={[styles.page, wide && styles.pageWide]}>
      <Text style={styles.intro}>
        Tham số nghiệp vụ dùng chung cho toàn hệ thống. Cập nhật lần cuối {fmtDateTime(config?.updatedAt)}.
      </Text>

      {GROUPS.map((group, gi) => (
        <View key={group.key} style={[styles.section, wide && styles.sectionWide, gi > 0 && styles.sectionSep]}>
          <View style={[styles.sectionInfo, wide && styles.sectionInfoWide]}>
            <View style={styles.sectionTitleLine}>
              <View style={[styles.groupIcon, { backgroundColor: group.color + '1a' }]}>
                <MaterialCommunityIcons name={group.icon} size={18} color={group.color} />
              </View>
              <Text style={styles.groupTitle}>{group.title}</Text>
            </View>
            <Text style={styles.groupDesc}>{group.desc}</Text>
          </View>
          <View style={[styles.card, wide && styles.cardWide]}>
            {group.fields.map((field, i) => (
              <ConfigRow
                key={field.name}
                field={field}
                value={form[field.name]}
                original={original[field.name]}
                onChange={(v) => setForm((prev) => ({ ...prev, [field.name]: v }))}
                last={i === group.fields.length - 1}
                wide={wide}
              />
            ))}
          </View>
        </View>
      ))}

      <View style={[styles.bar, isWeb && styles.barSticky, dirtyCount > 0 && styles.barDirty]}>
        <View style={styles.barInfo}>
          <MaterialCommunityIcons name={status.icon} size={18} color={status.color} />
          <Text style={[styles.barText, dirtyCount === 0 && !justSaved && styles.barTextIdle]}>{status.text}</Text>
        </View>
        <View style={styles.barActions}>
          {wide && dirtyCount > 0 && <Text style={styles.shortcut}>Ctrl + S</Text>}
          <Button
            mode="outlined"
            textColor={colors.textSecondary}
            style={styles.btnOutline}
            disabled={saving || dirtyCount === 0}
            onPress={() => setForm(original)}
            labelStyle={styles.btnLabel}
          >
            Huỷ
          </Button>
          <Button
            mode="contained"
            buttonColor={colors.primary}
            loading={saving}
            disabled={!canSave}
            onPress={save}
            style={styles.btn}
            labelStyle={styles.btnLabel}
            contentStyle={{ paddingHorizontal: 8 }}
          >
            Lưu thay đổi
          </Button>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 8 },
  pageWide: { maxWidth: 1080 },
  intro: { fontFamily: FONT[500], fontSize: 13, color: colors.textMuted, marginBottom: 20 },
  section: { marginBottom: 20 },
  sectionWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 32, marginBottom: 0, paddingVertical: 28 },
  sectionSep: { borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  sectionInfo: { marginBottom: 12 },
  sectionInfoWide: { width: 300, flexShrink: 0, marginBottom: 0, paddingTop: 4 },
  sectionTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  groupIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  groupTitle: { fontFamily: FONT[700], fontSize: 16, color: colors.text },
  groupDesc: { fontFamily: FONT[400], fontSize: 13, lineHeight: 20, color: colors.textMuted, marginTop: 10 },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1, borderColor: '#e2e8f0', overflow: 'hidden',
  },
  cardWide: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  rowWide: { gap: 24, paddingHorizontal: 22, paddingVertical: 18, cursor: 'default' },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  rowHover: { backgroundColor: '#fafcfb' },
  rowText: { flex: 1, minWidth: 0 },
  labelLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontFamily: FONT[600], fontSize: 14, color: colors.text },
  dirtyTag: {
    fontFamily: FONT[700], fontSize: 10, color: '#b45309', backgroundColor: '#fef3c7',
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden',
  },
  hint: { fontFamily: FONT[400], fontSize: 12.5, color: colors.textMuted, marginTop: 4 },
  hintError: { color: colors.danger, fontFamily: FONT[500] },
  inputCol: { alignItems: 'flex-end' },
  inputBox: {
    width: 140, height: 40, flexDirection: 'row', alignItems: 'stretch',
    borderRadius: 10, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: '#cbd5e1', overflow: 'hidden',
  },
  inputBoxWide: { width: 220 },
  inputBoxFocused: { borderColor: accent.green, ...(isWeb ? { boxShadow: '0 0 0 3px rgba(10,156,90,0.15)' } : null) },
  inputBoxError: { borderColor: colors.danger, ...(isWeb ? { boxShadow: '0 0 0 3px rgba(220,38,38,0.12)' } : null) },
  input: {
    flex: 1, minWidth: 0, textAlign: 'right', paddingHorizontal: 12, paddingVertical: 0,
    fontFamily: FONT[600], fontSize: 14, color: colors.text,
    ...(isWeb ? { outlineStyle: 'none' } : null),
  },
  suffixBox: {
    minWidth: 48, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#f8fafc', borderLeftWidth: 1, borderLeftColor: '#e2e8f0',
  },
  suffix: { fontFamily: FONT[600], fontSize: 12.5, color: colors.textMuted },
  range: { fontFamily: FONT[500], fontSize: 11, color: '#94a3b8', marginTop: 5 },
  bar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
    marginTop: 8, paddingVertical: 12, paddingHorizontal: 18,
    backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: '#e2e8f0',
  },
  barSticky: { position: 'sticky', bottom: 12, zIndex: 5, boxShadow: '0 6px 24px rgba(15,23,42,0.08)' },
  barDirty: { borderColor: '#fcd34d' },
  barInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  barText: { fontFamily: FONT[600], fontSize: 13.5, color: colors.text },
  barTextIdle: { fontFamily: FONT[500], color: colors.textMuted },
  barActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shortcut: {
    fontFamily: FONT[600], fontSize: 11, color: colors.textMuted,
    borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2,
  },
  btn: { borderRadius: 10 },
  btnOutline: { borderRadius: 10, borderColor: '#cbd5e1' },
  btnLabel: { fontFamily: FONT[700], fontSize: 13.5 },
});
