import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deactivateVehicle, listMyVehicles, reuseVehicle } from '../api/api';
import { useDialog } from '../components/AppDialog';
import { useRealtimeRefresh } from '../realtime/useRealtime';
import { Text } from '../components/Typography';
import { colors, FONT, shadow } from '../theme';
import { formatDate, VEHICLE_STATUS, vehicleTypeLabel } from '../utils/driverForm';

export default function VehicleListScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dialog = useDialog();
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  function load(silent) {
    if (silent !== true) setLoading(true);
    listMyVehicles().then(setVehicles).catch(() => setVehicles([])).finally(() => setLoading(false));
  }
  useEffect(() => navigation.addListener('focus', () => load()), [navigation]);
  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);
  useRealtimeRefresh(() => load(true), ['VEHICLE_UPDATED']);

  const hasPending = vehicles.some((v) => v.status === 'PENDING');
  const hasActive = vehicles.some((v) => v.status === 'ACTIVE');

  function changeVehicle() {
    if (hasPending) {
      dialog.alert('Đang có xe chờ duyệt', 'Vui lòng đợi admin duyệt xe đang chờ trước khi đổi xe khác.');
      return;
    }
    navigation.navigate('VehicleRegister', { changing: vehicles.length > 0 });
  }

  async function runAction(confirm, action) {
    const ok = await dialog.confirm(confirm);
    if (!ok) return;
    try {
      const r = await action();
      setMsg(r.message || '');
      load();
    } catch (e) {
      dialog.alert('Không thực hiện được', e.response?.data?.message || 'Có lỗi xảy ra');
    }
  }

  function stopUsing(v) {
    runAction({
      title: 'Ngừng sử dụng xe',
      message: `Ngừng sử dụng xe ${v.plateNumber}? Bạn sẽ không tạo được chuyến mới cho tới khi có xe khác được duyệt.`,
      confirmText: 'Ngừng sử dụng',
      cancelText: 'Huỷ',
    }, () => deactivateVehicle(v.id));
  }

  function reuse(v) {
    if (hasPending) {
      dialog.alert('Đang có xe chờ duyệt', 'Vui lòng đợi admin duyệt xe đang chờ trước khi dùng lại xe khác.');
      return;
    }
    runAction({
      title: 'Dùng lại xe',
      message: `Gửi yêu cầu dùng lại xe ${v.plateNumber}? Admin duyệt xong, xe này sẽ thay xe đang dùng.`,
      confirmText: 'Gửi yêu cầu',
      cancelText: 'Huỷ',
    }, () => reuseVehicle(v.id));
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>Phương tiện của tôi</Text>
          <TouchableOpacity style={styles.changeBtn} activeOpacity={0.85} onPress={changeVehicle}>
            <Text style={styles.changeText}>{vehicles.length ? 'Đổi xe' : 'Thêm xe'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.body}>
          {!!msg && (
            <View style={[styles.notice, styles.noticeGreen]}>
              <Text style={[styles.noticeText, { color: '#166534' }]}>{msg}</Text>
            </View>
          )}
          {!loading && vehicles.length > 0 && !hasActive && (
            <View style={[styles.notice, styles.noticeAmber]}>
              <Text style={[styles.noticeText, { color: '#92400e' }]}>Bạn chưa có xe đang dùng nên chưa tạo được chuyến. Hãy đổi xe hoặc chờ admin duyệt.</Text>
            </View>
          )}

          {loading ? (
            <View style={styles.card}><Text style={styles.loading}>Đang tải...</Text></View>
          ) : vehicles.length === 0 ? (
            <View style={[styles.card, { alignItems: 'center', paddingVertical: 28 }]}>
              <Text style={styles.emptyText}>Bạn chưa đăng ký phương tiện nào.</Text>
              <TouchableOpacity style={[styles.actionBtn, styles.actionPrimary, { alignSelf: 'stretch', marginTop: 14 }]} onPress={changeVehicle}>
                <Text style={styles.actionPrimaryText}>Đăng ký xe ngay</Text>
              </TouchableOpacity>
            </View>
          ) : vehicles.map((v) => {
            const st = VEHICLE_STATUS[v.status] || VEHICLE_STATUS.PENDING;
            const title = [v.vehicleBrand, v.vehicleModel, v.vehicleYear && `(${v.vehicleYear})`].filter(Boolean).join(' ') || '—';
            return (
              <View key={v.id} style={[styles.card, v.status === 'ACTIVE' && styles.cardActive]}>
                <View style={styles.cardHead}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.plate}>{v.plateNumber}</Text>
                    <Text style={styles.model} numberOfLines={1}>{title}</Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: st.color + '1A' }]}>
                    <MaterialCommunityIcons name={st.icon} size={12} color={st.color} />
                    <Text style={[styles.badgeText, { color: st.color }]}>{st.label}</Text>
                  </View>
                </View>

                <Text style={styles.detail}>
                  {[v.vehicleColor, vehicleTypeLabel(v.vehicleType) || `${v.seatCapacity} chỗ`].filter(Boolean).join(' · ')}
                </Text>
                <Text style={styles.detail}>Hạn đăng kiểm: <Text style={styles.expiryValue}>{formatDate(v.registrationExpiryDate)}</Text></Text>

                {v.status === 'ACTIVE' && (
                  <View style={[styles.box, { backgroundColor: '#ecfdf3' }]}>
                    <Text style={[styles.boxText, { color: '#166534' }]}>Xe đang dùng để tạo chuyến.</Text>
                    <TouchableOpacity style={[styles.actionBtn, styles.actionGhost]} onPress={() => stopUsing(v)}>
                      <Text style={styles.actionGhostText}>Ngừng sử dụng</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {v.status === 'PENDING' && (
                  <View style={[styles.box, { backgroundColor: '#fef3c7' }]}>
                    <Text style={[styles.boxText, { color: '#92400e' }]}>Đang chờ admin duyệt. Sau khi duyệt, xe này sẽ thay xe đang dùng.</Text>
                  </View>
                )}
                {v.status === 'REJECTED' && (
                  <View style={[styles.box, { backgroundColor: '#fee2e2' }]}>
                    <Text style={[styles.boxText, { color: '#991b1b' }]}>Lý do từ chối: {v.rejectionReason || 'Không có'}</Text>
                    <TouchableOpacity style={[styles.actionBtn, styles.actionPrimary]} onPress={() => navigation.navigate('VehicleRegister', { vehicle: v })}>
                      <Text style={styles.actionPrimaryText}>Sửa và gửi lại</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {v.status === 'INACTIVE' && (
                  <View style={[styles.box, { backgroundColor: '#f3f4f6' }]}>
                    <Text style={[styles.boxText, { color: '#374151' }]}>Xe đã ngừng dùng. Các chuyến cũ của xe vẫn được giữ nguyên.</Text>
                    <TouchableOpacity style={[styles.actionBtn, styles.actionOutline]} onPress={() => reuse(v)}>
                      <Text style={styles.actionOutlineText}>Dùng lại xe này</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', ...shadow(2, 0.06, 6) },
  title: { flex: 1, fontFamily: FONT[700], fontSize: 20, color: colors.text },
  changeBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.primaryFaintest },
  changeText: { fontFamily: FONT[700], fontSize: 13, color: colors.primaryAccent },

  body: { paddingHorizontal: 14, marginTop: 4 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, marginBottom: 10, borderRadius: 14, ...shadow(2, 0.06, 8) },
  noticeGreen: { backgroundColor: '#ecfdf3' },
  noticeAmber: { backgroundColor: '#fef3c7' },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 19 },

  card: { padding: 16, marginBottom: 12, borderRadius: 16, backgroundColor: 'white', borderWidth: 1, borderColor: '#edf3f1', ...shadow(4, 0.08, 14) },
  cardActive: { borderColor: '#bfe8d1' },
  loading: { textAlign: 'center', padding: 12, color: colors.textSubtle },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primaryFaintest, alignItems: 'center', justifyContent: 'center' },
  emptyText: { marginTop: 12, fontSize: 14, color: colors.textSubtle },

  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 4 },
  plate: { fontFamily: FONT[700], fontSize: 18, color: colors.text, letterSpacing: 0.5 },
  model: { fontSize: 13, color: colors.textSubtle, marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontFamily: FONT[700] },

  detail: { fontSize: 13, color: colors.textSubtle, marginTop: 6 },
  expiryValue: { fontFamily: FONT[700], color: colors.textDark },

  box: { padding: 12, borderRadius: 14, marginTop: 14 },
  boxText: { fontSize: 13, lineHeight: 19 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10, paddingVertical: 9, borderRadius: 12 },
  actionPrimary: { backgroundColor: colors.primary },
  actionPrimaryText: { fontFamily: FONT[700], fontSize: 14, color: 'white' },
  actionGhost: { backgroundColor: 'white', borderWidth: 1, borderColor: '#d1e7dc' },
  actionGhostText: { fontFamily: FONT[600], fontSize: 14, color: '#6b7280' },
  actionOutline: { backgroundColor: 'white', borderWidth: 1, borderColor: '#bfe8d1' },
  actionOutlineText: { fontFamily: FONT[700], fontSize: 14, color: colors.primaryAccent },
});
