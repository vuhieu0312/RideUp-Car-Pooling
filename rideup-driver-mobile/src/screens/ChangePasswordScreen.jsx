import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changePassword } from '../api/api';
import { colors, FONT, shadow } from '../theme';
import { Text, TextInput } from '../components/Typography';

function PasswordField({ label, value, onChangeText, visible, onToggle }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.field}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
        <TouchableOpacity onPress={onToggle} hitSlop={10}>
          <MaterialCommunityIcons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textSubtle} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function ChangePasswordScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  const [show, setShow] = useState({ old: false, new: false, confirm: false });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [snack, setSnack] = useState('');

  const setField = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const toggle = (k) => () => setShow((s) => ({ ...s, [k]: !s[k] }));

  function validate() {
    if (!form.oldPassword) return 'Vui lòng nhập mật khẩu hiện tại';
    if (!form.newPassword) return 'Vui lòng nhập mật khẩu mới';
    if (form.newPassword.length < 6) return 'Mật khẩu mới phải có ít nhất 6 ký tự';
    if (form.newPassword === form.oldPassword) return 'Mật khẩu mới phải khác mật khẩu hiện tại';
    if (form.newPassword !== form.confirmPassword) return 'Mật khẩu xác nhận không khớp';
    return '';
  }

  async function save() {
    const err = validate();
    if (err) { setError(err); return; }
    setError('');
    setSaving(true);
    try {
      await changePassword({ oldPassword: form.oldPassword, newPassword: form.newPassword });
      setSnack('Đổi mật khẩu thành công');
      setTimeout(() => navigation.goBack(), 800);
    } catch (e) {
      setError(e.response?.data?.message || 'Đổi mật khẩu thất bại');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Đổi mật khẩu</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <PasswordField label="Mật khẩu hiện tại *" value={form.oldPassword} onChangeText={setField('oldPassword')} visible={show.old} onToggle={toggle('old')} />
          <PasswordField label="Mật khẩu mới *" value={form.newPassword} onChangeText={setField('newPassword')} visible={show.new} onToggle={toggle('new')} />
          <PasswordField label="Xác nhận mật khẩu mới *" value={form.confirmPassword} onChangeText={setField('confirmPassword')} visible={show.confirm} onToggle={toggle('confirm')} />
          <Text style={styles.hint}>Mật khẩu mới phải có ít nhất 6 ký tự và khác mật khẩu hiện tại.</Text>
        </View>

        {!!error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.7 }]} activeOpacity={0.85} onPress={save} disabled={saving}>
          {saving && <ActivityIndicator size="small" color="#fff" />}
          <Text style={styles.saveText}>{saving ? 'Đang đổi...' : 'Đổi mật khẩu'}</Text>
        </TouchableOpacity>
      </ScrollView>

      <Snackbar visible={!!snack} onDismiss={() => setSnack('')} duration={2500}>
        {snack}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', ...shadow(2, 0.06, 6) },
  title: { flex: 1, fontFamily: FONT[800], fontSize: 20, color: colors.text },
  content: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 40 },
  card: { padding: 16, borderRadius: 20, backgroundColor: 'white', ...shadow(6, 0.1, 18) },
  label: { fontFamily: FONT[600], marginBottom: 6, fontSize: 13, color: colors.textSecondary },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.borderLight, borderRadius: 14, backgroundColor: colors.surfaceMuted },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.textDark },
  hint: { marginTop: -2, fontSize: 12, lineHeight: 17, color: colors.textSubtle },
  error: { marginTop: 14, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#f2cccc', backgroundColor: colors.dangerLightBg, color: colors.danger, fontSize: 13 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, paddingVertical: 15, borderRadius: 16, backgroundColor: colors.primary, ...shadow(4, 0.25, 10, colors.primary) },
  saveText: { fontFamily: FONT[700], fontSize: 15, color: 'white' },
});
