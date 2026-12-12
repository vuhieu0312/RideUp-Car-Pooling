import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cancelBooking, getMyBooking, listMyConversations, resolveMediaUrl } from '../api/api';
import { usePayment } from '../hooks/usePayment';
import { useRealtimeRefresh } from '../realtime/useRealtime';
import { Text } from '../components/Typography';
import AuthAvatarImage from '../components/AuthAvatarImage';
import CancelBookingSheet from '../components/CancelBookingSheet';
import { CHAT_CLOSED_STATUSES, PAYMENT_STATUS_META, STATUS_META } from '../utils/bookingStatus';
import { FONT, colors, shadow } from '../theme';

const fmtMoney = (v) => `${new Intl.NumberFormat('vi-VN').format(v || 0)}đ`;

function fmtDateTime(iso) {
  if (!iso) return '—';
  const [date, time] = iso.split('T');
  const [year, month, day] = date.split('-');
  return `${time.substring(0, 5)}, ${day}/${month}/${year}`;
}

function Section({ title, children }) {
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function RouteStop({ label, province, ward, address, last }) {
  return (
    <View style={styles.stop}>
      <View style={styles.stopRail}>
        <View style={[styles.stopDot, last && styles.stopDotEnd]} />
        {!last && <View style={styles.stopLine} />}
      </View>
      <View style={styles.stopBody}>
        <Text style={styles.stopLabel}>{label}</Text>
        <Text style={styles.stopText}><Text style={styles.stopKey}>Tỉnh thành: </Text>{province || '—'}</Text>
        <Text style={styles.stopText}><Text style={styles.stopKey}>Phường/Xã: </Text>{ward || '—'}</Text>
        {!!address && <Text style={styles.stopText}><Text style={styles.stopKey}>Địa chỉ chi tiết: </Text>{address}</Text>}
      </View>
    </View>
  );
}

function InfoRow({ icon, label, value, last }) {
  return (
    <View style={[styles.infoRow, !last && styles.divider]}>
      <MaterialCommunityIcons name={icon} size={18} color={colors.textMuted} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function Stars({ rating }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((i) => {
        const name = rating >= i ? 'star' : rating >= i - 0.5 ? 'star-half-full' : 'star-outline';
        return <MaterialCommunityIcons key={i} name={name} size={14} color="#f2a900" />;
      })}
    </View>
  );
}

export default function BookingDetailScreen({ navigation, route }) {
  const { bookingId } = route.params;
  const insets = useSafeAreaInsets();
  const { pay: payWithStripe, loading: payLoading } = usePayment();
  const [booking, setBooking] = useState(route.params.booking || null);
  const [conversation, setConversation] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const load = useCallback(() => {
    Promise.all([getMyBooking(bookingId), listMyConversations().catch(() => [])])
      .then(([b, conversations]) => {
        setBooking(b);
        setConversation((conversations || []).find((c) => c.bookingId === bookingId) || null);
        setLoadError('');
      })
      .catch((e) => setLoadError(e.response?.data?.message || 'Lỗi tải chi tiết chuyến'));
  }, [bookingId]);

  useFocusEffect(load);
  useRealtimeRefresh(load, ['BOOKING_UPDATED', 'TRIP_UPDATED']);

  async function openCancel() {
    try {
      const fresh = await getMyBooking(bookingId);
      setBooking(fresh);
      if (!fresh.canCancel) {
        setMessage(fresh.status === 'CONFIRMED' ? 'Đã quá thời hạn huỷ yêu cầu đặt chỗ' : 'Yêu cầu đặt chỗ không thể huỷ');
        return;
      }
      setCancelError('');
      setCancelTarget(fresh);
    } catch (e) {
      setMessage(e.response?.data?.message || 'Lỗi tải yêu cầu đặt chỗ');
    }
  }

  async function doPay() {
    const result = await payWithStripe({ bookingId: booking.id, paymentId: booking.paymentId });
    if (result.success) setMessage('Đặt cọc thành công.');
    load();
  }

  async function submitCancel(reason) {
    const refunded = booking.paymentMethod === 'STRIPE' && booking.paymentStatus === 'HOLDING';
    setCancelSubmitting(true);
    setCancelError('');
    try {
      await cancelBooking(booking.id, reason);
      setCancelTarget(null);
      setMessage(refunded ? 'Đã huỷ. Khoản tiền tạm giữ trên thẻ đã được huỷ.' : 'Đã huỷ yêu cầu đặt chỗ');
      load();
    } catch (e) {
      setCancelError(e.response?.data?.message || 'Lỗi huỷ');
    } finally {
      setCancelSubmitting(false);
    }
  }

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} style={styles.backBtn}>
        <MaterialCommunityIcons name="arrow-left" size={24} color={colors.text} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Chi tiết chuyến đi</Text>
      <View style={styles.backBtn} />
    </View>
  );

  if (!booking) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.center}>
          {loadError ? <Text style={styles.errorText}>{loadError}</Text> : <ActivityIndicator color={colors.primary} />}
        </View>
      </View>
    );
  }

  const b = booking;
  const meta = STATUS_META[b.status] || { label: b.status, bg: colors.pendingBg, fg: '#92400e', icon: 'information-outline' };
  const pm = PAYMENT_STATUS_META[b.paymentStatus] || {};
  const isStripe = b.paymentMethod === 'STRIPE';
  const canPay = b.status === 'PENDING_PAYMENT' && isStripe && b.paymentStatus === 'PENDING';
  const canChat = !!conversation && !CHAT_CLOSED_STATUSES.includes(b.status);
  const avatarUrl = resolveMediaUrl(b.driverAvatar);
  const rating = b.driverRating != null ? Number(b.driverRating) : null;

  return (
    <View style={styles.screen}>
      {header}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {!!message && <Text style={styles.message}>{message}</Text>}

        <View style={[styles.statusCard, { backgroundColor: meta.bg, borderLeftColor: meta.fg }]}>
          <MaterialCommunityIcons name={meta.icon} size={24} color={meta.fg} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusLabel, { color: meta.fg }]}>{meta.label}</Text>
            <Text style={styles.statusCode}>Mã: {b.bookingCode}</Text>
          </View>
        </View>

        <Section title="LỘ TRÌNH ĐÓN TRẢ">
          <RouteStop label="ĐIỂM ĐÓN" province={b.tripStartProvince} ward={b.pickupWardName} address={b.pickupAddressText} />
          <RouteStop label="ĐIỂM ĐẾN" province={b.tripEndProvince} ward={b.dropoffWardName} address={b.dropoffAddressText} last />
        </Section>

        {!!b.driverName && (
          <Section title="TÀI XẾ">
            <View style={styles.driverRow}>
              {avatarUrl ? (
                <AuthAvatarImage size={52} uri={avatarUrl} />
              ) : (
                <View style={styles.avatarFallback}>
                  <MaterialCommunityIcons name="account" size={30} color={colors.textMuted} />
                </View>
              )}
              <View style={styles.driverInfo}>
                <Text style={styles.driverName}>{b.driverName}</Text>
                {rating != null && rating > 0 && (
                  <View style={styles.ratingRow}>
                    <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
                    <Stars rating={rating} />
                  </View>
                )}
                <View style={styles.vehicleRow}>
                  {!!b.tripVehicle && <Text style={styles.vehicleText}>{b.tripVehicle}</Text>}
                  {!!b.tripPlate && <Text style={styles.plate}>{b.tripPlate}</Text>}
                </View>
              </View>
              {!!b.driverPhone && (
                <TouchableOpacity style={styles.roundBtn} onPress={() => Linking.openURL(`tel:${b.driverPhone}`)}>
                  <MaterialCommunityIcons name="phone" size={18} color={colors.primaryAccent} />
                </TouchableOpacity>
              )}
            </View>
          </Section>
        )}

        <Section title="THÔNG TIN CHUYẾN">
          <InfoRow icon="account-outline" label="Tên khách hàng" value={b.userName || '—'} />
          <InfoRow icon="phone-outline" label="Số điện thoại" value={b.customerPhone || '—'} />
          <InfoRow icon="calendar-clock" label="Thời gian đặt" value={fmtDateTime(b.createdAt)} />
          <InfoRow icon="car-clock" label="Khởi hành" value={fmtDateTime(b.tripDeparture)} />
          <InfoRow icon="seat-passenger" label="Số ghế" value={String(b.seatCount ?? 1)} last />
        </Section>

        <Section title="THANH TOÁN">
          <View style={[styles.payRow, styles.divider]}>
            <Text style={styles.payLabel}>Giá vé</Text>
            <Text style={styles.payValue}>{b.seatCount > 1 ? `${b.seatCount} × ${fmtMoney(b.pricePerSeat)}` : fmtMoney(b.pricePerSeat)}</Text>
          </View>
          <View style={[styles.payRow, styles.divider]}>
            <Text style={styles.payTotalLabel}>Tổng thanh toán</Text>
            <Text style={styles.payTotal}>{fmtMoney(b.totalAmount)}</Text>
          </View>
          <View style={styles.payRow}>
            <Text style={styles.payLabel}>Phương thức</Text>
            <View style={styles.inline}>
              <MaterialCommunityIcons name={isStripe ? 'credit-card-outline' : 'cash'} size={16} color={colors.textDark} />
              <Text style={styles.payValue}>{isStripe ? 'Thẻ quốc tế (Stripe)' : 'Tiền mặt'}</Text>
            </View>
          </View>
          {!!b.paymentStatus && (
            <View style={styles.payRow}>
              <Text style={styles.payLabel}>Thanh toán</Text>
              <View style={styles.payChip}>
                {!!pm.icon && <MaterialCommunityIcons name={pm.icon} size={13} color={pm.fg} />}
                <Text style={[styles.payChipText, { color: pm.fg }]}>{pm.label || b.paymentStatus}</Text>
              </View>
            </View>
          )}
          {isStripe && b.paymentStatus === 'HOLDING' && (
            <View style={styles.note}>
              <MaterialCommunityIcons name="information-outline" size={16} color={colors.textSecondary} />
              <Text style={styles.noteText}>Số tiền đang được giữ trên thẻ của bạn. Sau khi hoàn thành chuyến, tiền mới được trừ.</Text>
            </View>
          )}
        </Section>

        {!!b.note && (
          <Section title="GHI CHÚ CHUYẾN ĐI">
            <Text style={styles.noteBox}>{b.note}</Text>
          </Section>
        )}

        {!!b.cancelReason && (
          <Section title="LÝ DO HUỶ">
            <Text style={styles.noteBox}>{b.cancelReason}</Text>
          </Section>
        )}

        <View style={styles.actions}>
          {canPay && (
            <TouchableOpacity style={[styles.primaryBtn, payLoading && styles.disabled]} onPress={doPay} disabled={payLoading}>
              <MaterialCommunityIcons name="credit-card-outline" size={18} color="#fff" />
              <Text style={styles.primaryText}>{payLoading ? 'Đang xử lý...' : 'Thanh toán ngay'}</Text>
            </TouchableOpacity>
          )}
          {canChat && (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => navigation.navigate('Chat', {
                conversationId: conversation.conversationId,
                bookingId: b.id,
                name: b.driverName,
              })}
            >
              <MaterialCommunityIcons name="message-text-outline" size={18} color="#fff" />
              <Text style={styles.primaryText}>Nhắn tin tài xế</Text>
            </TouchableOpacity>
          )}
          {b.canCancel && (
            <TouchableOpacity style={styles.outlineBtn} onPress={openCancel}>
              <MaterialCommunityIcons name="close-circle-outline" size={18} color={colors.danger} />
              <Text style={styles.outlineText}>Huỷ yêu cầu đặt chỗ</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      <CancelBookingSheet
        booking={cancelTarget}
        submitting={cancelSubmitting}
        error={cancelError}
        onClose={() => { if (!cancelSubmitting) setCancelTarget(null); }}
        onSubmit={submitCancel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorText: { color: colors.dangerText, fontSize: 13 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: FONT[700], color: colors.text },
  content: { padding: 16, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  message: { padding: 12, borderRadius: 12, backgroundColor: colors.primaryLight, color: colors.primaryDark, fontSize: 13, fontFamily: FONT[600] },
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderLeftWidth: 4 },
  statusLabel: { fontSize: 15, fontFamily: FONT[700] },
  statusCode: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  card: { padding: 16, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadow() },
  sectionTitle: { marginBottom: 12, fontSize: 13, letterSpacing: 0.4, fontFamily: FONT[800], color: colors.text },
  stop: { flexDirection: 'row' },
  stopRail: { width: 20, alignItems: 'center' },
  stopDot: { width: 12, height: 12, marginTop: 3, borderRadius: 6, backgroundColor: colors.primary },
  stopDotEnd: { backgroundColor: colors.danger },
  stopLine: { flex: 1, width: 2, marginVertical: 4, backgroundColor: colors.borderLight },
  stopBody: { flex: 1, paddingLeft: 8, paddingBottom: 14 },
  stopLabel: { marginBottom: 4, fontSize: 11, letterSpacing: 0.4, fontFamily: FONT[700], color: colors.textLabel },
  stopText: { fontSize: 13, lineHeight: 20, color: colors.textDark },
  stopKey: { fontFamily: FONT[700], color: colors.text },
  driverRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarFallback: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight },
  driverInfo: { flex: 1, gap: 3 },
  driverName: { fontSize: 15, fontFamily: FONT[700], color: colors.text },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingText: { fontSize: 12, fontFamily: FONT[600], color: colors.textSecondary },
  stars: { flexDirection: 'row' },
  vehicleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  vehicleText: { fontSize: 12, color: colors.textSecondary },
  plate: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: colors.borderLight, backgroundColor: colors.surfaceMuted, fontSize: 12, fontFamily: FONT[700], color: colors.text },
  roundBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  infoLabel: { flex: 1, fontSize: 13, color: colors.textSecondary },
  infoValue: { fontSize: 13, fontFamily: FONT[600], color: colors.text },
  payRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11 },
  payLabel: { fontSize: 13, color: colors.textSecondary },
  payValue: { fontSize: 13, fontFamily: FONT[600], color: colors.text },
  payTotalLabel: { fontSize: 14, fontFamily: FONT[700], color: colors.text },
  payTotal: { fontSize: 17, fontFamily: FONT[800], color: colors.success },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  payChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  payChipText: { fontSize: 12, fontFamily: FONT[600] },
  note: { flexDirection: 'row', gap: 8, marginTop: 6, padding: 12, borderRadius: 12, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  noteText: { flex: 1, fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  noteBox: { padding: 12, borderRadius: 12, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, fontSize: 13, lineHeight: 19, color: colors.textDark },
  actions: { gap: 10, marginTop: 4 },
  primaryBtn: { minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primary },
  primaryText: { fontSize: 14, fontFamily: FONT[700], color: '#fff' },
  outlineBtn: { minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.surface },
  outlineText: { fontSize: 14, fontFamily: FONT[700], color: colors.danger },
  disabled: { opacity: 0.55 },
});
