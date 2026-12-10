import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthContext';
import { updateMyProfile } from '../api/api';
import { colors, FONT, shadow } from '../theme';
import BirthDateField from '../components/BirthDateField';
import { Text, TextInput } from '../components/Typography';

const GENDERS = [
  { value: 'MALE', label: 'Nam', icon: 'gender-male' },
  { value: 'FEMALE', label: 'Nữ', icon: 'gender-female' },
  { value: 'OTHER', label: 'Khác', icon: 'account-question-outline' },
];

export default function EditProfileScreen({ navigation }) {
  const { user, updateUser } = useAuth();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phoneNumber || user?.phone || '',
    dateOfBirth: user?.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : '',
    gender: user?.gender || 'MALE',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function validate() {
    if (!form.fullName.trim()) return 'Vui lòng nhập họ tên';
    if (form.phone && !/^(0|\+84)[0-9]{9,11}$/.test(form.phone)) return 'Số điện thoại không hợp lệ';
    return '';
  }

  async function save() {
    const err = validate();
    if (err) { setError(err); return; }
    setError('');
    setSaving(true);
    try {
      const body = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || null,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender,
      };
      const updated = await updateMyProfile(body);
      await updateUser(updated);
      navigation.goBack();
    } catch (e) {
      setError(e.response?.data?.message || 'Cập nhật thất bại');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Thông tin cá nhân</Text>
        </View>

        <View style={styles.card}>
          <Field label="Họ và tên *">
            <TextInput
              value={form.fullName}
              onChangeText={set('fullName')}
              placeholder="Nguyễn Văn A"
              placeholderTextColor="#a4b2ae"
              style={styles.input}
            />
          </Field>

          <Field label="Email" locked>
            <TextInput value={user?.email || ''} editable={false} style={[styles.input, styles.inputLocked]} />
          </Field>
          <Text style={styles.hint}>Email là tài khoản đăng nhập, không thể thay đổi.</Text>

          <Field label="Số điện thoại">
            <TextInput
              value={form.phone}
              onChangeText={set('phone')}
              keyboardType="phone-pad"
              placeholder="0901234567"
              placeholderTextColor="#a4b2ae"
              style={styles.input}
            />
          </Field>

          <Text style={styles.label}>Ngày sinh</Text>
          <BirthDateField value={form.dateOfBirth} onChange={set('dateOfBirth')} placeholder="Chọn ngày sinh" />

          <Text style={[styles.label, { marginTop: 16 }]}>Giới tính</Text>
          <View style={styles.genderRow}>
            {GENDERS.map((g) => {
              const active = form.gender === g.value;
              return (
                <TouchableOpacity
                  key={g.value}
                  style={[styles.genderOpt, active && styles.genderOptActive]}
                  activeOpacity={0.8}
                  onPress={() => set('gender')(g.value)}
                >
                  <Text style={[styles.genderText, active && styles.genderTextActive]}>{g.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.7 }]} activeOpacity={0.85} onPress={save} disabled={saving}>
          {saving && <ActivityIndicator size="small" color="#fff" />}
          <Text style={styles.saveText}>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function Field({ label, locked, children }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.field, locked && styles.fieldLocked]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', ...shadow(2, 0.06, 6) },
  title: { flex: 1, fontFamily: FONT[800], fontSize: 20, color: colors.text },

  content: { paddingBottom: 40 },
  card: { marginHorizontal: 14, marginTop: 4, padding: 16, borderRadius: 20, backgroundColor: 'white', ...shadow(6, 0.1, 18) },
  label: { fontFamily: FONT[600], marginBottom: 6, fontSize: 13, color: colors.textSecondary },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderLight, borderRadius: 14, backgroundColor: colors.surfaceMuted },
  fieldLocked: { backgroundColor: '#f1f4f3', borderColor: '#e6ecea' },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.textDark },
  inputLocked: { color: colors.textMuted },
  hint: { marginTop: -8, marginBottom: 14, marginLeft: 4, fontSize: 12, color: colors.textSubtle },

  genderRow: { flexDirection: 'row', gap: 8 },
  genderOpt: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 14, borderWidth: 1.5, borderColor: colors.borderLight, backgroundColor: 'white' },
  genderOptActive: { borderColor: colors.primary, backgroundColor: colors.primaryFaintest },
  genderText: { fontFamily: FONT[600], fontSize: 14, color: colors.textSecondary },
  genderTextActive: { fontFamily: FONT[700], color: colors.primaryAccent },

  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginHorizontal: 14, marginTop: 14, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#f2cccc', backgroundColor: colors.dangerLightBg },
  errorText: { flex: 1, color: colors.danger, fontSize: 13 },

  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 14, marginTop: 20, paddingVertical: 15, borderRadius: 16, backgroundColor: colors.primary, ...shadow(4, 0.25, 10, colors.primary) },
  saveText: { fontFamily: FONT[700], fontSize: 15, color: 'white' },
});
