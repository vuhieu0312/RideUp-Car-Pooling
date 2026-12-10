import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { registerVehicle, resubmitVehicle } from '../api/api';
import { Text } from '../components/Typography';
import VehicleFormFields from '../components/VehicleFormFields';
import { colors, FONT, shadow } from '../theme';
import { validateVehicle, vehiclePayload, vehicleToForm } from '../utils/driverForm';

export default function VehicleRegisterScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const editing = route?.params?.vehicle;
  const changing = route?.params?.changing;
  const [form, setForm] = useState(vehicleToForm(editing));
  const [files, setFiles] = useState({ vehicleImage: null, registrationImage: null });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const setField = (k, v) => { setForm((p) => ({ ...p, [k]: v })); setError(''); };
  const setFile = (k, f) => { setFiles((p) => ({ ...p, [k]: f })); setError(''); };

  async function submit() {
    const err = validateVehicle(form, {
      vehicleImage: files.vehicleImage || editing?.vehicleImage,
      registrationImage: files.registrationImage || editing?.registrationImage,
    });
    if (err) { setError(err); return; }

    setLoading(true);
    try {
      if (editing) await resubmitVehicle(editing.id, vehiclePayload(form), files);
      else await registerVehicle(vehiclePayload(form), files);
      navigation.navigate('VehicleList');
    } catch (e) {
      setError(e.response?.data?.message || 'Đăng ký xe thất bại');
    } finally {
      setLoading(false);
    }
  }

  const title = editing ? 'Sửa và gửi lại phương tiện' : changing ? 'Đổi xe' : 'Đăng ký phương tiện';

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 32 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!!editing?.rejectionReason && (
          <View style={[styles.notice, styles.noticeRed]}>
            <Text style={[styles.noticeText, { color: '#991b1b' }]}>Lý do bị từ chối: {editing.rejectionReason}</Text>
          </View>
        )}
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            {changing && !editing
              ? 'Xe hiện tại vẫn dùng bình thường cho tới khi admin duyệt xe mới. Lúc duyệt, xe cũ không được còn chuyến chưa hoàn thành.'
              : 'Sau khi gửi, admin sẽ duyệt. Bạn tạo được chuyến khi xe đã được duyệt.'}
          </Text>
        </View>

        <View style={styles.card}>
          <VehicleFormFields form={form} setField={setField} files={files} setFile={setFile} existing={editing} />
        </View>

        {!!error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.actions}>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => navigation.goBack()} disabled={loading}>
            <Text style={styles.cancelText}>Huỷ</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.submitBtn, loading && { opacity: 0.7 }]} activeOpacity={0.85} onPress={submit} disabled={loading}>
            {loading && <ActivityIndicator size="small" color="#fff" />}
            <Text style={styles.submitText}>{editing ? 'Gửi lại' : 'Gửi duyệt'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', ...shadow(2, 0.06, 6) },
  title: { flex: 1, fontFamily: FONT[800], fontSize: 20, color: colors.text },
  notice: { padding: 12, marginBottom: 12, borderRadius: 14, backgroundColor: colors.primaryFaintest },
  noticeRed: { backgroundColor: '#fee2e2' },
  noticeText: { fontSize: 13, lineHeight: 19, color: colors.textDark },
  card: { padding: 16, borderRadius: 16, backgroundColor: 'white', borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8) },
  error: { marginTop: 12, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#f2cccc', backgroundColor: colors.dangerLightBg, color: colors.danger, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: { paddingVertical: 13, paddingHorizontal: 22, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontFamily: FONT[700], fontSize: 15, color: colors.text },
  submitBtn: { flex: 1, flexDirection: 'row', gap: 8, paddingVertical: 13, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, ...shadow(4, 0.25, 10, colors.primary) },
  submitText: { fontFamily: FONT[700], fontSize: 15, color: 'white' },
});
