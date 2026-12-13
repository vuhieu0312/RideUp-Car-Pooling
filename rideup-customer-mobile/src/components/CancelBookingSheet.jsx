import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FONT, colors } from '../theme';
import { Text, TextInput } from './Typography';

const REASONS = [
  'Tôi có việc đột xuất, không đi được nữa',
  'Tôi muốn đổi sang chuyến hoặc giờ khác',
  'Tôi đặt nhầm ngày, điểm đón/trả hoặc số ghế',
  'Chờ tài xế duyệt quá lâu',
  'Không liên lạc được với tài xế',
];
const OTHER = 'Lý do khác';

function fmtDeadline(iso) {
  const [date, time] = iso.split('T');
  const [, month, day] = date.split('-');
  return `${time.substring(0, 5)} ngày ${day}/${month}`;
}

function fmtDuration(minutes) {
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60} tiếng`;
  return `${minutes} phút`;
}

function policyLines(booking) {
  const lines = [];
  if (booking.cancelDeadline) {
    const minutes = Math.round((new Date(booking.tripDeparture) - new Date(booking.cancelDeadline)) / 60000);
    lines.push(minutes > 0
      ? `Chỉ được huỷ trước giờ khởi hành tối thiểu ${fmtDuration(minutes)} (hạn chót ${fmtDeadline(booking.cancelDeadline)}).`
      : 'Chỉ được huỷ trước giờ khởi hành.');
  }
  if (booking.paymentMethod === 'STRIPE') {
    lines.push(booking.paymentStatus === 'HOLDING'
      ? 'Khoản tiền đang tạm giữ trên thẻ sẽ được huỷ, bạn không bị trừ tiền.'
      : 'Bạn chưa thanh toán nên không có giao dịch nào xảy ra.');
  }
  lines.push('Sau khi huỷ sẽ không thể hoàn tác.');
  return lines;
}

export default function CancelBookingSheet({ booking, submitting, error, onClose, onSubmit }) {
  const [reason, setReason] = useState('');
  const [otherText, setOtherText] = useState('');

  useEffect(() => {
    if (booking) {
      setReason('');
      setOtherText('');
    }
  }, [booking]);

  const finalReason = reason === OTHER ? otherText.trim() : reason;
  const canSubmit = !submitting && !!finalReason;

  return (
    <Modal visible={!!booking} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={submitting ? undefined : onClose} />
        {!!booking && (
          <View style={styles.sheet}>
            <View style={styles.header}>
              <MaterialCommunityIcons name="alert-circle" size={22} color={colors.danger} />
              <Text style={styles.title}>Huỷ yêu cầu đặt chỗ</Text>
              <TouchableOpacity onPress={onClose} disabled={submitting} hitSlop={10}>
                <MaterialCommunityIcons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={styles.policy}>
                <View style={styles.policyHead}>
                  <MaterialCommunityIcons name="clock-outline" size={18} color={colors.textDark} />
                  <Text style={styles.policyTitle}>Quy định huỷ chuyến RideUp</Text>
                </View>
                {policyLines(booking).map((line) => (
                  <Text key={line} style={styles.policyLine}>• {line}</Text>
                ))}
              </View>

              <Text style={styles.sectionLabel}>Chọn lý do huỷ:</Text>
              {[...REASONS, OTHER].map((item) => {
                const selected = reason === item;
                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.option, selected && styles.optionSelected]}
                    onPress={() => setReason(item)}
                    disabled={submitting}
                  >
                    <MaterialCommunityIcons
                      name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                      size={22}
                      color={selected ? colors.primary : colors.textLabel}
                    />
                    <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{item}</Text>
                  </TouchableOpacity>
                );
              })}
              {reason === OTHER && (
                <TextInput
                  style={styles.input}
                  value={otherText}
                  onChangeText={setOtherText}
                  placeholder="Nhập lý do huỷ"
                  maxLength={255}
                  multiline
                  textAlignVertical="top"
                  editable={!submitting}
                  autoFocus
                />
              )}
            </ScrollView>

            {!!error && <Text style={styles.error}>{error}</Text>}
            <View style={styles.actions}>
              <TouchableOpacity style={styles.keepBtn} onPress={onClose} disabled={submitting}>
                <Text style={styles.keepText}>Quay lại</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, !canSubmit && styles.disabled]}
                onPress={() => onSubmit(finalReason)}
                disabled={!canSubmit}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={18} color="#fff" />
                <Text style={styles.confirmText}>{submitting ? 'Đang huỷ...' : 'Xác nhận huỷ'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  sheet: { maxHeight: '88%', width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 24, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  title: { flex: 1, fontSize: 17, fontFamily: FONT[700], color: colors.text },
  policy: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, marginBottom: 18 },
  policyHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  policyTitle: { fontSize: 13, fontFamily: FONT[700], color: colors.textDark },
  policyLine: { fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginTop: 2 },
  sectionLabel: { fontSize: 13, fontFamily: FONT[700], color: colors.text, marginBottom: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 12, marginBottom: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  optionText: { flex: 1, fontSize: 13, color: colors.textDark },
  optionTextSelected: { fontFamily: FONT[600], color: colors.text },
  input: { minHeight: 80, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: '#fff', fontSize: 13, color: colors.text },
  error: { marginTop: 10, fontSize: 12, color: colors.dangerText },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  keepBtn: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#f1f5f9' },
  keepText: { fontSize: 14, fontFamily: FONT[600], color: colors.textDark },
  confirmBtn: { flex: 2, minHeight: 46, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.danger },
  confirmText: { fontSize: 14, fontFamily: FONT[700], color: '#fff' },
  disabled: { opacity: 0.5 },
});
