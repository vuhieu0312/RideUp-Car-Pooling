import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar, Snackbar } from 'react-native-paper';
import AuthAvatarImage from '../components/AuthAvatarImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthContext';
import { getDriverProfile, getMyProfile, listMyVehicles, resolveMediaUrl, uploadAvatar } from '../api/api';
import { colors, FONT, shadow } from '../theme';
import { Text } from '../components/Typography';
import { useDialog } from '../components/AppDialog';
import { useRealtimeRefresh } from '../realtime/useRealtime';
import { VEHICLE_STATUS, vehicleTypeLabel } from '../utils/driverForm';

const GENDER_LABEL = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };

export default function AccountScreen({ navigation }) {
  const dialog = useDialog();
  const { user, doLogout, updateUser } = useAuth();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState(user);
  const [driver, setDriver] = useState(null);
  const [vehicle, setVehicle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [snack, setSnack] = useState('');

  // chỉ set state local, không gọi updateUser vì sẽ re-render AuthProvider làm navigation reset về Home
  const reload = useCallback(() => {
    Promise.all([
      getMyProfile().catch(() => null),
      getDriverProfile().catch(() => null),
      listMyVehicles().catch(() => []),
    ])
      .then(([p, d, vs]) => {
        if (p) setProfile(p);
        setDriver(d);
        setVehicle((vs || []).find((v) => v.status === 'ACTIVE') || (vs && vs[0]) || null);
      })
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(reload);
  useRealtimeRefresh(reload, ['VEHICLE_UPDATED', 'DRIVER_PROFILE_UPDATED']);

  async function pickAndUpload() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      dialog.alert('Cần quyền truy cập', 'Vui lòng cấp quyền truy cập thư viện ảnh trong cài đặt.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled) return;
    setUploading(true);
    try {
      const updated = await uploadAvatar(result.assets[0]);
      setProfile(updated);
      await updateUser(updated);
      setSnack('Cập nhật ảnh đại diện thành công');
    } catch (e) {
      setSnack(e.response?.data?.message || 'Upload ảnh thất bại');
    } finally {
      setUploading(false);
    }
  }

  const initials = (profile?.fullName || profile?.email || 'U')
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const avatarUrl = profile?.avatarUrl
    ? resolveMediaUrl(profile.avatarUrl)
    : null;

  const vehicleStatus = VEHICLE_STATUS[vehicle?.status] || VEHICLE_STATUS.PENDING;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Tài khoản</Text>
        </View>

        <View style={styles.profileCard}>
          <View style={styles.avatarRing}>
            {avatarUrl ? (
              <AuthAvatarImage size={92} uri={avatarUrl} />
            ) : (
              <Avatar.Text
                size={92}
                label={initials}
                style={{ backgroundColor: colors.primaryAccent }}
                labelStyle={{ fontFamily: FONT[700] }}
              />
            )}
            <TouchableOpacity style={styles.cameraBtn} onPress={pickAndUpload} disabled={uploading}>
              {uploading
                ? <ActivityIndicator size="small" color="#fff" />
                : <MaterialCommunityIcons name="camera" size={15} color="#fff" />}
            </TouchableOpacity>
          </View>
          <Text style={styles.name}>{profile?.fullName || 'Tài xế'}</Text>
          {!!profile?.email && (
            <View style={styles.emailChip}>
              <Text style={styles.emailText}>{profile.email}</Text>
            </View>
          )}

          {driver && (
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{Number(driver.driverRating || 0).toFixed(1)}</Text>
                <Text style={styles.statLabel}>Đánh giá</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{driver.totalDriverRides || 0}</Text>
                <Text style={styles.statLabel}>Chuyến đã chạy</Text>
              </View>
            </View>
          )}
        </View>

        <Text style={styles.sectionLabel}>Thông tin cá nhân</Text>
        <View style={styles.card}>
          <InfoRow icon="phone-outline" label="Số điện thoại" value={profile?.phoneNumber || profile?.phone || '—'} />
          <InfoRow icon="cake-variant-outline" label="Ngày sinh" value={formatDate(profile?.dateOfBirth)} />
          <InfoRow icon="account-outline" label="Giới tính" value={GENDER_LABEL[profile?.gender] || '—'} last />
        </View>

        <Text style={styles.sectionLabel}>Phương tiện</Text>
        <View style={[styles.card, { paddingVertical: 14 }]}>
          {vehicle ? (
            <>
              <View style={styles.vehicleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.vehiclePlate}>{vehicle.plateNumber}</Text>
                  <Text style={styles.vehicleMeta}>
                    {[vehicle.vehicleBrand, vehicle.vehicleModel].filter(Boolean).join(' ') || vehicleTypeLabel(vehicle.vehicleType)} · {vehicle.seatCapacity} chỗ
                  </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: vehicleStatus.color + '1F' }]}>
                  <MaterialCommunityIcons name={vehicleStatus.icon} size={12} color={vehicleStatus.color} />
                  <Text style={[styles.statusText, { color: vehicleStatus.color }]}>{vehicleStatus.label}</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.vehicleBtn} activeOpacity={0.8} onPress={() => navigation.navigate('VehicleList')}>
                <Text style={styles.vehicleBtnText}>Quản lý / Đổi xe</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.noVehicle}>
              <Text style={styles.noVehicleText}>Bạn chưa đăng ký phương tiện.</Text>
              <TouchableOpacity style={styles.vehicleBtn} activeOpacity={0.8} onPress={() => navigation.navigate('VehicleRegister')}>
                <Text style={styles.vehicleBtnText}>Đăng ký xe</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={[styles.card, { marginTop: 14 }]}>
          <MenuItem icon="account-edit-outline" label="Sửa thông tin" onPress={() => navigation.navigate('EditProfile', { profile })} />
          <MenuItem icon="cash-clock" label="Công nợ & nhận tiền" onPress={() => navigation.navigate('Payout')} />
          <MenuItem icon="lock-outline" label="Đổi mật khẩu" onPress={() => navigation.navigate('ChangePassword')} last />
        </View>

        <TouchableOpacity style={styles.logoutBtn} activeOpacity={0.8} onPress={doLogout}>
          <MaterialCommunityIcons name="logout" size={18} color={colors.danger} />
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </ScrollView>

      <Snackbar visible={!!snack} onDismiss={() => setSnack('')} duration={2500}>
        {snack}
      </Snackbar>
    </View>
  );
}

function MenuItem({ icon, label, onPress, last }) {
  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={[styles.row, !last && styles.rowBorder]}>
      <MaterialCommunityIcons name={icon} size={20} color={colors.primaryAccent} />
      <Text style={styles.menuLabel}>{label}</Text>
      <MaterialCommunityIcons name="chevron-right" size={22} color="#b5c4bf" />
    </TouchableOpacity>
  );
}

function InfoRow({ icon, label, value, last }) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <MaterialCommunityIcons name={icon} size={20} color={colors.primaryAccent} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
    </View>
  );
}

function formatDate(d) {
  if (!d) return '—';
  if (typeof d === 'string') {
    const m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : d;
  }
  try {
    return new Date(d).toLocaleDateString('vi-VN');
  } catch {
    return String(d);
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', ...shadow(2, 0.06, 6) },
  title: { flex: 1, fontFamily: FONT[700], fontSize: 20, color: colors.text },

  profileCard: { marginHorizontal: 14, marginTop: 4, paddingTop: 18, paddingBottom: 16, paddingHorizontal: 16, borderRadius: 16, backgroundColor: 'white', alignItems: 'center', ...shadow(6, 0.1, 18) },
  avatarRing: { padding: 4, borderRadius: 54, backgroundColor: 'white', ...shadow(3, 0.12, 8) },
  cameraBtn: {
    position: 'absolute', right: 2, bottom: 2,
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: 'white',
  },
  name: { fontFamily: FONT[700], marginTop: 12, fontSize: 20, color: colors.text },
  emailChip: { marginTop: 4 },
  emailText: { fontSize: 14, color: colors.textSubtle },

  statsRow: { flexDirection: 'row', alignSelf: 'stretch', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#edf3f1' },
  statItem: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: '#edf3f1' },
  statValue: { fontFamily: FONT[700], fontSize: 22, color: colors.text },
  statLabel: { fontFamily: FONT[600], marginTop: 1, fontSize: 12, color: colors.textSubtle },

  sectionLabel: { fontFamily: FONT[700], marginTop: 22, marginBottom: 8, marginHorizontal: 18, fontSize: 14, color: colors.textDark },
  card: { marginHorizontal: 14, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'white', borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#edf3f1' },
  rowLabel: { fontFamily: FONT[500], fontSize: 12, color: colors.textSubtle },
  rowValue: { fontFamily: FONT[700], fontSize: 15, color: colors.text, marginTop: 2 },
  menuLabel: { flex: 1, fontFamily: FONT[600], fontSize: 15, color: colors.textDark },

  vehicleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vehiclePlate: { fontFamily: FONT[700], fontSize: 17, color: colors.text, letterSpacing: 0.5 },
  vehicleMeta: { fontSize: 13, color: colors.textSubtle, marginTop: 2 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  statusText: { fontFamily: FONT[700], fontSize: 11 },
  vehicleBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.primaryFaintest },
  vehicleBtnText: { fontFamily: FONT[700], fontSize: 14, color: colors.primaryAccent },
  noVehicle: { paddingVertical: 2 },
  noVehicleText: { fontSize: 14, color: colors.textSubtle },

  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 14, marginTop: 14, paddingVertical: 14, borderRadius: 16, backgroundColor: '#fff5f5', borderWidth: 1, borderColor: '#fde2e2' },
  logoutText: { fontFamily: FONT[700], fontSize: 15, color: colors.danger },
});
