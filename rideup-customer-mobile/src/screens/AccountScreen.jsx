import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar, Snackbar } from 'react-native-paper';
import AuthAvatarImage from '../components/AuthAvatarImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthContext';
import { getMyProfile, resolveMediaUrl, uploadAvatar } from '../api/api';
import { colors, FONT, shadow } from '../theme';
import { Text } from '../components/Typography';
import { useDialog } from '../components/AppDialog';

const GENDER_LABEL = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };

export default function AccountScreen({ navigation }) {
  const dialog = useDialog();
  const { user, doLogout, updateUser } = useAuth();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState(user);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [snack, setSnack] = useState('');

  // chỉ set state local, không gọi updateUser vì sẽ re-render AuthProvider làm navigation reset về Home
  useFocusEffect(
    useCallback(() => {
      getMyProfile()
        .then((data) => setProfile(data))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, [])
  );

  async function pickAndUpload() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      dialog.alert('Cần quyền truy cập', 'Vui lòng cấp quyền truy cập thư viện ảnh trong cài đặt.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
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
          <Text style={styles.name}>{profile?.fullName || 'Người dùng'}</Text>
          {!!profile?.email && (
            <View style={styles.emailChip}>
              <Text style={styles.emailText}>{profile.email}</Text>
            </View>
          )}
        </View>

        <Text style={styles.sectionLabel}>Thông tin cá nhân</Text>
        <View style={styles.card}>
          <InfoRow icon="phone-outline" label="Số điện thoại" value={profile?.phoneNumber || profile?.phone || '—'} />
          <InfoRow icon="cake-variant-outline" label="Ngày sinh" value={formatDate(profile?.dateOfBirth)} />
          <InfoRow icon="account-outline" label="Giới tính" value={GENDER_LABEL[profile?.gender] || '—'} last />
        </View>

        <View style={[styles.card, { marginTop: 14 }]}>
          <MenuRow icon="account-edit-outline" label="Sửa thông tin" onPress={() => navigation.navigate('EditProfile', { profile })} />
          <MenuRow icon="lock-outline" label="Đổi mật khẩu" onPress={() => navigation.navigate('ChangePassword')} last />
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

function MenuRow({ icon, label, onPress, last }) {
  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={[styles.row, !last && styles.rowBorder]}>
      <MaterialCommunityIcons name={icon} size={20} color={colors.primaryAccent} />
      <Text style={styles.menuLabel}>{label}</Text>
      <MaterialCommunityIcons name="chevron-right" size={22} color="#b5c4bf" />
    </TouchableOpacity>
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

  profileCard: { marginHorizontal: 14, marginTop: 4, paddingTop: 18, paddingBottom: 18, paddingHorizontal: 16, borderRadius: 16, backgroundColor: 'white', alignItems: 'center', ...shadow(6, 0.1, 18) },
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

  sectionLabel: { fontFamily: FONT[700], marginTop: 22, marginBottom: 8, marginHorizontal: 18, fontSize: 14, color: colors.textDark },
  card: { marginHorizontal: 14, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'white', borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#edf3f1' },
  rowLabel: { fontFamily: FONT[500], fontSize: 12, color: colors.textSubtle },
  rowValue: { fontFamily: FONT[700], fontSize: 15, color: colors.text, marginTop: 2 },
  menuLabel: { flex: 1, fontFamily: FONT[600], fontSize: 15, color: colors.textDark },

  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 14, marginTop: 14, paddingVertical: 14, borderRadius: 12, backgroundColor: '#fff5f5', borderWidth: 1, borderColor: '#fde2e2' },
  logoutText: { fontFamily: FONT[700], fontSize: 15, color: colors.danger },
});
