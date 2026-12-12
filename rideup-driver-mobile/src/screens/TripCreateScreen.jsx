import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createTrip, listMyVehicles, listProvinces, listWards } from '../api/api';
import { colors, FONT, shadow, typography } from '../theme';
import WardMultiPicker from '../components/WardMultiPicker';
import FullScreenPicker from '../components/FullScreenPicker';
import DateField from '../components/DateField';
import TimeField from '../components/TimeField';
import { Text, TextInput } from '../components/Typography';

const shortProvinceName = (name) => (name || '').replace(/^(Thành phố|Tỉnh)\s+/i, '').trim();

export default function TripCreateScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [provinces, setProvinces] = useState([]);
  const [pickupWards, setPickupWards] = useState([]);
  const [dropoffWards, setDropoffWards] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [openPicker, setOpenPicker] = useState(null);
  const [capacity, setCapacity] = useState(null);

  const [form, setForm] = useState({
    startProvinceId: '', endProvinceId: '',
    pickupWardIds: [], dropoffWardIds: [],
    departureDate: '', departureTime: '',
    seatTotal: '1', priceVnd: 120000, note: '',
  });

  useEffect(() => {
    listProvinces()
      .then((list) => setProvinces(
        (list || [])
          .map((p) => ({ ...p, name: shortProvinceName(p.name) }))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      ))
      .catch(() => {});
  }, []);

  // xoá danh sách cũ ngay khi đổi tỉnh, bỏ qua response của tỉnh trước nếu về muộn
  useEffect(() => {
    let alive = true;
    setPickupWards([]);
    if (form.startProvinceId) {
      listWards(form.startProvinceId)
        .then((list) => { if (alive) setPickupWards(list || []); })
        .catch(() => { if (alive) setPickupWards([]); });
    }
    return () => { alive = false; };
  }, [form.startProvinceId]);

  useEffect(() => {
    let alive = true;
    setDropoffWards([]);
    if (form.endProvinceId) {
      listWards(form.endProvinceId)
        .then((list) => { if (alive) setDropoffWards(list || []); })
        .catch(() => { if (alive) setDropoffWards([]); });
    }
    return () => { alive = false; };
  }, [form.endProvinceId]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  // đổi tỉnh thì bỏ các phường đã chọn của tỉnh cũ
  const selectProvince = (provinceField, wardField) => (id) => setForm((f) => (
    f[provinceField] === id ? f : { ...f, [provinceField]: id, [wardField]: [] }
  ));

  useEffect(() => {
    listMyVehicles()
      .then((vs) => {
        const active = (vs || []).find((v) => v.status === 'ACTIVE');
        if (active?.seatCapacity) setCapacity(Number(active.seatCapacity));
      })
      .catch(() => {});
  }, []);

  const seatCount = Number(form.seatTotal) || 0;
  const changeSeats = (delta) => {
    const max = capacity || 99;
    set('seatTotal')(String(Math.min(max, Math.max(1, seatCount + delta))));
  };
  const priceText = form.priceVnd ? new Intl.NumberFormat('vi-VN').format(form.priceVnd) : '';

  function toggleWard(field, id) {
    setForm((f) => ({
      ...f,
      [field]: f[field].includes(id)
        ? f[field].filter((x) => x !== id)
        : f[field].length >= 4
          ? f[field]
          : [...f[field], id],
    }));
  }

  async function submit() {
    setError('');
    if (!form.startProvinceId || !form.endProvinceId) { setError('Chọn tỉnh đón và trả'); return; }
    if (form.startProvinceId === form.endProvinceId) { setError('Tỉnh đón và tỉnh trả phải khác'); return; }
    if (form.pickupWardIds.length === 0 || form.dropoffWardIds.length === 0) { setError('Chọn ít nhất 1 điểm đón và 1 điểm trả'); return; }
    if (!form.departureDate || !form.departureTime) { setError('Chọn ngày giờ khởi hành'); return; }
    if (!form.seatTotal || Number(form.seatTotal) < 1) { setError('Nhập số ghế (tối thiểu 1)'); return; }

    setLoading(true);
    try {
      const stops = [
        ...form.pickupWardIds.map((id) => ({ stopType: 'PICKUP', wardId: id })),
        ...form.dropoffWardIds.map((id) => ({ stopType: 'DROPOFF', wardId: id })),
      ];
      await createTrip({
        startProvinceId: form.startProvinceId,
        endProvinceId: form.endProvinceId,
        stops,
        departureTime: `${form.departureDate}T${form.departureTime}:00`,
        seatTotal: Number(form.seatTotal),
        priceVnd: Number(form.priceVnd),
        note: form.note || null,
      });
      navigation.goBack();
    } catch (e) {
      setError(e.response?.data?.message || 'Tạo chuyến thất bại');
    } finally { setLoading(false); }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Tạo chuyến xe</Text>
          <Text style={styles.headerSubtitle}>Thêm chuyến xe vào lịch trình</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Section title="1. Tuyến đường">
          <PickerField
            label="Tỉnh đón *"
            value={form.startProvinceId}
            options={provinces}
            isOpen={openPicker === 'fromP'}
            onOpen={() => setOpenPicker('fromP')}
            onClose={() => setOpenPicker(null)}
            onSelect={(id) => { selectProvince('startProvinceId', 'pickupWardIds')(id); setOpenPicker(null); }}
            recentKey="tripFrom"
          />
          <WardMultiPicker
            label="Khu vực đón"
            required
            wards={pickupWards}
            selectedIds={form.pickupWardIds}
            onToggle={(id) => toggleWard('pickupWardIds', id)}
          />
          <PickerField
            label="Tỉnh trả *"
            value={form.endProvinceId}
            options={provinces}
            isOpen={openPicker === 'toP'}
            onOpen={() => setOpenPicker('toP')}
            onClose={() => setOpenPicker(null)}
            onSelect={(id) => { selectProvince('endProvinceId', 'dropoffWardIds')(id); setOpenPicker(null); }}
            recentKey="tripTo"
          />
          <WardMultiPicker
            label="Khu vực trả"
            required
            wards={dropoffWards}
            selectedIds={form.dropoffWardIds}
            onToggle={(id) => toggleWard('dropoffWardIds', id)}
          />
        </Section>

        <Section title="2. Lịch khởi hành">
          <View style={styles.row}>
            <View style={styles.inputFlex}>
              <Text style={styles.fieldLabel}>Ngày đi *</Text>
              <DateField value={form.departureDate} onChange={set('departureDate')} placeholder="Chọn ngày" />
            </View>
            <View style={styles.inputFlex}>
              <Text style={styles.fieldLabel}>Giờ đi *</Text>
              <TimeField value={form.departureTime} onChange={set('departureTime')} placeholder="Chọn giờ" />
            </View>
          </View>
        </Section>

        <Section title="3. Số ghế và giá vé">
          <View style={styles.seatRow}>
            <Text style={styles.seatLabel}>Số ghế *</Text>
            <View style={styles.stepper}>
              <TouchableOpacity style={[styles.stepBtn, seatCount <= 1 && styles.stepBtnOff]} disabled={seatCount <= 1} onPress={() => changeSeats(-1)}>
                <MaterialCommunityIcons name="minus" size={16} color={seatCount <= 1 ? '#b5c4bf' : colors.primaryAccent} />
              </TouchableOpacity>
              <Text style={styles.stepValue}>{form.seatTotal || 0}</Text>
              <TouchableOpacity style={[styles.stepBtn, !!capacity && seatCount >= capacity && styles.stepBtnOff]} disabled={!!capacity && seatCount >= capacity} onPress={() => changeSeats(1)}>
                <MaterialCommunityIcons name="plus" size={16} color={capacity && seatCount >= capacity ? '#b5c4bf' : colors.primaryAccent} />
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.fieldLabel}>Giá vé *</Text>
          <View style={styles.priceBox}>
            <TextInput
              style={styles.priceInput}
              placeholder="Giá vé (VND) *"
              placeholderTextColor={colors.textSubtle}
              value={priceText}
              onChangeText={(v) => set('priceVnd')(Number(v.replace(/\D/g, '')) || 0)}
              keyboardType="numeric"
            />
            <Text style={styles.priceUnit}>đ/ghế</Text>
          </View>
        </Section>

        <Section title="4. Ghi chú (tùy chọn)">
          <TextInput
            style={[styles.input, styles.noteInput]}
            placeholder="Ví dụ: Có đón dọc đường, đón linh hoạt..."
            placeholderTextColor={colors.textSubtle}
            value={form.note}
            onChangeText={set('note')}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </Section>

        {!!error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity style={[styles.submit, loading && { opacity: 0.7 }]} activeOpacity={0.85} onPress={submit} disabled={loading}>
          {loading && <ActivityIndicator size="small" color="#fff" />}
          <Text style={styles.submitLabel}>{loading ? 'Đang tạo...' : 'Tạo chuyến xe'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function PickerField({ label, value, options, isOpen, onOpen, onClose, onSelect, recentKey }) {
  const selected = options.find((o) => o.id === value);

  return (
    <View style={{ marginTop: 8 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity style={styles.pickerButton} onPress={onOpen} activeOpacity={0.7}>
        <Text style={[styles.pickerText, !selected && styles.pickerPlaceholder]} numberOfLines={1}>
          {selected?.name || 'Chọn...'}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={18} color={colors.primaryAccent} />
      </TouchableOpacity>

      <FullScreenPicker
        visible={isOpen}
        onClose={onClose}
        onSelect={onSelect}
        options={options}
        value={value}
        title={`Chọn ${label.replace(/\s*\*$/, '').toLowerCase()}`}
        recentKey={recentKey}
        sectionTitle="Tất cả tỉnh/thành phố"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12, backgroundColor: colors.bg },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', ...shadow(2, 0.06, 6) },
  headerTitle: { fontFamily: FONT[700], color: colors.text, fontSize: 20 },
  headerSubtitle: { color: colors.textSubtle, fontSize: 12, marginTop: 1 },

  content: { padding: 14, paddingBottom: 100 },

  section: { marginBottom: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8) },
  sectionBody: { paddingHorizontal: 14, paddingBottom: 14 },
  sectionTitle: { fontFamily: FONT[700], paddingHorizontal: 14, paddingTop: 14, color: colors.textDark, fontSize: 15 },

  row: { flexDirection: 'row', gap: 8 },
  inputFlex: { flex: 1 },
  input: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    fontSize: 14,
    color: colors.text,
  },
  noteInput: { minHeight: 86, paddingTop: 10 },

  fieldLabel: { fontFamily: FONT[600], marginTop: 12, marginBottom: 6, color: colors.textSecondary, fontSize: 13 },

  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
  },
  pickerText: { flex: 1, fontFamily: FONT[600], fontSize: 14, color: colors.text },
  pickerPlaceholder: { color: colors.textSubtle, fontWeight: '400' },


  seatRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  seatLabel: { fontFamily: FONT[600], color: colors.textSecondary, fontSize: 13 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 3, borderRadius: 999, backgroundColor: '#f3f7f5' },
  stepBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white', borderWidth: 1, borderColor: '#d5e6de' },
  stepBtnOff: { borderColor: '#edf3f1', backgroundColor: '#f7faf9' },
  stepValue: { fontFamily: FONT[700], minWidth: 26, textAlign: 'center', fontSize: 15, color: colors.textDark },
  priceBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderLight, borderRadius: 12, backgroundColor: colors.surfaceMuted },
  priceInput: { flex: 1, paddingVertical: 12, fontFamily: FONT[700], fontSize: 16, color: colors.text },
  priceUnit: { fontSize: 13, color: colors.textSubtle },

  error: { marginBottom: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#f2cccc', backgroundColor: colors.dangerLightBg, color: colors.danger, fontSize: 13 },
  submit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4, paddingVertical: 14, borderRadius: 14, backgroundColor: colors.primary },
  submitLabel: { fontFamily: FONT[700], fontSize: 15, color: 'white' },
});