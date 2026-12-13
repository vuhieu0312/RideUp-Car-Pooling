import { useCallback, useEffect, useState } from 'react';
import { DeviceEventEmitter, FlatList, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import {
  cancelBooking,
  createDriverReview,
  createReport,
  getMyBooking,
  listMyBookings,
  listMyConversations,
  listReceivedComplaints,
  listSubmittedComplaints,
} from '../api/api';
import { usePayment } from '../hooks/usePayment';
import { useRealtimeRefresh } from '../realtime/useRealtime';
import { NOTIFICATIONS_CHANGED } from '../hooks/useUnreadNotifications';
import { loadUnreadChatBookingIds } from '../utils/chatUnread';
import { colors, shadow } from '../theme';
import { Text } from '../components/Typography';
import ScreenHeader from '../components/ScreenHeader';
import ComplaintFormModal from '../components/ComplaintFormModal';
import CancelBookingSheet from '../components/CancelBookingSheet';
import { CHAT_CLOSED_STATUSES, PAYMENT_STATUS_META, STATUS_META } from '../utils/bookingStatus';

const FILTERS = [
  { key: 'ALL', label: 'Tất cả', statuses: null },
  { key: 'PENDING', label: 'Chờ duyệt', statuses: ['PENDING_PAYMENT', 'WAITING_DRIVER_APPROVAL'] },
  { key: 'CONFIRMED', label: 'Xác nhận', statuses: ['CONFIRMED'] },
  { key: 'COMPLETED', label: 'Hoàn thành', statuses: ['COMPLETED'] },
  {
    key: 'CANCELED',
    label: 'Đã hủy',
    statuses: ['REJECTED_BY_DRIVER', 'CANCELLED_BY_USER', 'CANCELLED_BY_DRIVER', 'CANCELLED_PAYMENT_FAILED', 'EXPIRED'],
  },
];

export default function MyBookingsScreen({ navigation }) {
  const { doLogout } = useAuth();
  const { pay: payWithStripe, loading: payLoading } = usePayment();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [actionMsg, setActionMsg] = useState('');
  const [conversationByBooking, setConversationByBooking] = useState({});
  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [section, setSection] = useState('BOOKINGS');
  const [complaintView, setComplaintView] = useState('SUBMITTED');
  const [submittedComplaints, setSubmittedComplaints] = useState([]);
  const [receivedComplaints, setReceivedComplaints] = useState([]);
  const [reportBooking, setReportBooking] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportsLoaded, setReportsLoaded] = useState(false);

  const [chatUnread, setChatUnread] = useState(new Set());

  function load(silent = false) {
    if (!silent) setLoading(true);
    setReportsLoaded(false);
    Promise.all([
      listMyBookings(),
      listMyConversations().catch(() => []),
      loadUnreadChatBookingIds(),
      listSubmittedComplaints().catch(() => []),
      listReceivedComplaints().catch(() => []),
    ])
      .then(([myBookings, conversations, unreadChats, submitted, received]) => {
        setBookings(myBookings);
        setChatUnread(unreadChats);
        setConversationByBooking(Object.fromEntries(
          conversations.map((conversation) => [conversation.bookingId, conversation]),
        ));
        setSubmittedComplaints(submitted || []);
        setReceivedComplaints(received || []);
        setReportsLoaded(true);
      })
      .catch((e) => setActionMsg(e.response?.data?.message || 'Lỗi tải chuyến xe và khiếu nại'))
      .finally(() => setLoading(false));
  }

  // tab navigator giữ screen mounted nên rời tab phải tự xoá banner
  useFocusEffect(useCallback(() => {
    load();
    return () => setActionMsg('');
  }, []));

  useRealtimeRefresh(() => load(true), ['BOOKING_UPDATED', 'NOTIFICATION_CREATED']);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(NOTIFICATIONS_CHANGED, () => load(true));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!actionMsg) return undefined;
    const t = setTimeout(() => setActionMsg(''), 3000);
    return () => clearTimeout(t);
  }, [actionMsg]);

  // FlatList + key={filter} để remount, scroll về 0 khi đổi filter

  const fmtMoney = (v) => `${new Intl.NumberFormat('vi-VN').format(v || 0)} đ`;
  const fmtTime = (iso) => (iso ? iso.replace('T', ' ').substring(0, 16) : '');

  const fmtDateTime = (iso) => {
    if (!iso) return '';
    const [date, time] = iso.split('T');
    const [year, month, day] = date.split('-');
    return `${time.substring(0, 5)} · ${day}/${month}/${year}`;
  };

  const inFilter = (f, b) => !f.statuses || f.statuses.includes(b.status);
  const activeFilter = FILTERS.find((f) => f.key === filter) || FILTERS[0];
  const visible = bookings.filter((b) => inFilter(activeFilter, b));
  const counts = Object.fromEntries(FILTERS.map((f) => [f.key, bookings.filter((b) => inFilter(f, b)).length]));

  async function doCancel(b) {
    try {
      const fresh = await getMyBooking(b.id);
      setBookings((prev) => prev.map((x) => (x.id === fresh.id ? fresh : x)));
      if (!fresh.canCancel) {
        setActionMsg(fresh.status === 'CONFIRMED' ? 'Đã quá thời hạn huỷ yêu cầu đặt chỗ' : 'Yêu cầu đặt chỗ không thể huỷ');
        return;
      }
      setCancelError('');
      setCancelTarget(fresh);
    } catch (e) {
      setActionMsg(e.response?.data?.message || 'Lỗi tải yêu cầu đặt chỗ');
    }
  }

  async function submitCancel(reason) {
    const b = cancelTarget;
    if (!b) return;
    const refunded = b.paymentMethod === 'STRIPE' && b.paymentStatus === 'HOLDING';
    setCancelSubmitting(true);
    setCancelError('');
    try {
      await cancelBooking(b.id, reason);
      setCancelTarget(null);
      setActionMsg(refunded ? 'Đã huỷ. Khoản tiền tạm giữ trên thẻ đã được huỷ.' : 'Đã huỷ yêu cầu đặt chỗ');
      load();
    } catch (e) {
      setCancelError(e.response?.data?.message || 'Lỗi huỷ');
    } finally {
      setCancelSubmitting(false);
    }
  }

  async function doPay(b) {
    const result = await payWithStripe({ bookingId: b.id, paymentId: b.paymentId });
    if (result.success) {
      setActionMsg('Đặt cọc thành công.');
    }
    load();
  }

  async function submitReview() {
    if (!reviewBooking || !reviewRating || reviewSubmitting) return;
    setReviewSubmitting(true);
    try {
      await createDriverReview(reviewBooking.tripId, reviewRating);
      setReviewBooking(null);
      setReviewRating(0);
      setReviewError('');
      setActionMsg('Đã gửi đánh giá tài xế');
      load(true);
    } catch (e) {
      setReviewError(e.response?.data?.message || 'Lỗi gửi đánh giá');
    } finally {
      setReviewSubmitting(false);
    }
  }

  async function submitComplaint(form) {
    if (!reportBooking || reportSubmitting) return false;
    setReportSubmitting(true);
    setReportError('');
    try {
      await createReport({
        bookingId: reportBooking.id,
        reportedUserId: reportBooking.driverId,
        ...form,
      });
      setActionMsg('Đã gửi khiếu nại.');
      setReportBooking(null);
      load(true);
      return true;
    } catch (e) {
      setReportError(e.response?.data?.message || 'Lỗi gửi khiếu nại');
      return false;
    } finally {
      setReportSubmitting(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Chuyến xe của tôi"
        right={(
          <TouchableOpacity onPress={load} style={styles.refreshBtn}>
            <MaterialCommunityIcons name="refresh" size={18} color={colors.primaryAccent} />
          </TouchableOpacity>
        )}
      />

      <View style={styles.sectionTabs}>
        {[
          ['BOOKINGS', 'Chuyến xe'],
          ['COMPLAINTS', 'Khiếu nại'],
        ].map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.sectionTab, section === key && styles.sectionTabActive]}
            onPress={() => setSection(key)}
          >
            <Text style={[styles.sectionTabText, section === key && styles.sectionTabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {section === 'COMPLAINTS' ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filters}
            contentContainerStyle={styles.filtersContent}
          >
            {[
              ['SUBMITTED', 'Khiếu nại đã gửi', submittedComplaints.length],
              ['RECEIVED', 'Bị khiếu nại', receivedComplaints.length],
            ].map(([key, label, count]) => (
              <TouchableOpacity
                key={key}
                style={[styles.filter, complaintView === key && styles.filterActive]}
                onPress={() => setComplaintView(key)}
              >
                <Text

                  style={[styles.filterText, complaintView === key && styles.filterTextActive]}
                >
                  {label}<Text style={styles.filterCount}> {count}</Text>
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {!!actionMsg && <Text style={styles.actionMsg}>{actionMsg}</Text>}
          <FlatList
            data={complaintView === 'SUBMITTED' ? submittedComplaints : receivedComplaints}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.muted}>
                  {loading ? 'Đang tải...' : 'Chưa có khiếu nại nào trong mục này.'}
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.complaintCard}>
                <View style={styles.complaintCardHead}>
                  <Text style={styles.complaintTitle}>{item.title}</Text>
                  <Text style={styles.complaintStatus}>{item.status === 'PENDING' ? 'Đang xử lý' : item.status === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'}</Text>
                </View>
                <Text style={styles.complaintMeta}>Booking: {item.bookingCode || item.bookingId}</Text>
                <Text style={styles.complaintMeta}>
                  {complaintView === 'SUBMITTED' ? `Người bị khiếu nại: ${item.reportedUserName}` : `Người khiếu nại: ${item.reporterName}`}
                </Text>
                <Text style={styles.complaintMeta}>Loại: {categoryLabel(item.category)}</Text>
                <Text style={styles.complaintDescription}>{item.description}</Text>
                <Text style={styles.complaintMeta}>Gửi lúc: {fmtTime(item.createdAt)}</Text>
                {!!item.evidenceUrl && <Text style={styles.evidenceText}>Đã đính kèm ảnh bằng chứng</Text>}
              </View>
            )}
          />
        </>
      ) : (
        <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filtersContent}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filter, filter === f.key && styles.filterActive]}
            onPress={() => setFilter(f.key)}
          >
            <Text

              style={[styles.filterText, filter === f.key && styles.filterTextActive]}
            >
              {f.label}<Text style={styles.filterCount}> {counts[f.key]}</Text>
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <FlatList
        key={`bookings-${filter}`}
        data={visible}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <>
            {!!actionMsg && <Text style={styles.actionMsg}>{actionMsg}</Text>}
            {loading && <Text style={styles.muted}>Đang tải...</Text>}
            {!loading && bookings.length === 0 && (
              <View style={styles.emptyBox}>
                <Text style={styles.muted}>Bạn chưa có yêu cầu đặt chỗ nào.</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.navigate('HomeTab')}>
                  <Text style={styles.primaryBtnText}>Tìm chuyến ngay</Text>
                </TouchableOpacity>
              </View>
            )}
            {!loading && bookings.length > 0 && visible.length === 0 && (
              <Text style={styles.emptyBox}>Không có chuyến xe trong nhóm này.</Text>
            )}
          </>
        }
        renderItem={({ item: b }) => {
          const meta = STATUS_META[b.status] || { label: b.status, bg: colors.pendingBg, fg: '#92400e' };
          const conversation = conversationByBooking[b.id];
          const canCancel = b.canCancel;
          // chỉ cần trả tiền khi PENDING_PAYMENT + STRIPE + paymentStatus còn PENDING
          const canPay = b.status === 'PENDING_PAYMENT'
            && b.paymentMethod === 'STRIPE'
            && b.paymentStatus === 'PENDING';
          return (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <View style={styles.bookedRow}>
                  <MaterialCommunityIcons name="clock-outline" size={15} color={colors.textSubtle} />
                  <Text style={styles.bookedTime}>{fmtDateTime(b.createdAt)}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                  {!!meta.icon && <MaterialCommunityIcons name={meta.icon} size={12} color={meta.fg} />}
                  <Text numberOfLines={1} style={[styles.badgeText, { color: meta.fg }]}>{meta.label}</Text>
                </View>
              </View>
              <Text style={styles.code}>Mã {b.bookingCode}</Text>

              <View style={styles.departChip}>
                <MaterialCommunityIcons name="calendar-clock" size={15} color={colors.primaryAccent} />
                <Text style={styles.departText}>Khởi hành {fmtDateTime(b.tripDeparture)}</Text>
              </View>

              <View style={styles.stopRow}>
                <View style={styles.stopIconCol}>
                  <MaterialCommunityIcons name="map-marker-outline" size={18} color={colors.primary} />
                  <View style={styles.stopLine} />
                </View>
                <View style={[styles.stopInfo, { paddingBottom: 12 }]}>
                  <Text style={styles.stopProvince}>{b.tripStartProvince || b.pickupWardName}</Text>
                  {!!b.pickupWardName && <Text style={styles.stopWard}>{b.pickupWardName}</Text>}
                  {!!b.pickupAddressText && <Text style={styles.stopAddress} numberOfLines={2}>{b.pickupAddressText}</Text>}
                </View>
              </View>
              <View style={styles.stopRow}>
                <View style={styles.stopIconCol}>
                  <MaterialCommunityIcons name="flag-outline" size={18} color={colors.danger} />
                </View>
                <View style={styles.stopInfo}>
                  <Text style={styles.stopProvince}>{b.tripEndProvince || b.dropoffWardName}</Text>
                  {!!b.dropoffWardName && <Text style={styles.stopWard}>{b.dropoffWardName}</Text>}
                  {!!b.dropoffAddressText && <Text style={styles.stopAddress} numberOfLines={2}>{b.dropoffAddressText}</Text>}
                </View>
              </View>
              {!!b.tripPlate && <Text style={styles.plate}>Xe: {b.tripPlate}</Text>}

              <View style={styles.separator} />

              <View style={styles.payRow}>
                {(() => {
                  const pm = PAYMENT_STATUS_META[b.paymentStatus] || {};
                  const fg = pm.fg || colors.textDark;
                  return (
                    <View style={styles.payChip}>
                      {!!pm.icon && <MaterialCommunityIcons name={pm.icon} size={13} color={fg} />}
                      <Text style={[styles.payChipText, { color: fg }]} numberOfLines={1}>
                        {b.paymentMethod === 'STRIPE' ? 'Thẻ (Stripe)' : 'Tiền mặt'} · {pm.label || b.paymentStatus}
                      </Text>
                    </View>
                  );
                })()}
                <View style={styles.amountBox}>
                  <Text style={styles.seatText}>{b.seatCount} ghế</Text>
                  <Text style={styles.totalText}>{fmtMoney(b.totalAmount)}</Text>
                </View>
              </View>

              {!!b.cancelReason && (
                <Text style={styles.cancelReason}>Lý do: {b.cancelReason}</Text>
              )}

              {b.status === 'COMPLETED' && !!b.driverReviewRating && (
                <View style={styles.reviewedRow} accessibilityLabel={`Đã đánh giá ${b.driverReviewRating} trên 5 sao`}>
                  <Text style={styles.reviewedText}>Đã đánh giá:</Text>
                  <RatingStars rating={b.driverReviewRating} />
                </View>
              )}

              <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={[styles.detailBtn, b.status === 'COMPLETED' && styles.completedActionButton]}
                    onPress={() => navigation.navigate('BookingDetail', { bookingId: b.id, booking: b })}
                  >
                    <Text style={styles.detailBtnText}>Xem chi tiết</Text>
                  </TouchableOpacity>
                  {b.status === 'COMPLETED' && (
                    b.driverReviewRating ? null : (
                      <TouchableOpacity
                        style={[styles.reviewButton, styles.completedActionButton]}
                        onPress={() => {
                          setReviewBooking(b);
                          setReviewRating(0);
                          setReviewError('');
                        }}
                      >
                        <Text style={styles.reviewButtonText}>Đánh giá</Text>
                      </TouchableOpacity>
                    )
                  )}
                  {!!conversation && !CHAT_CLOSED_STATUSES.includes(b.status) && (
                  <TouchableOpacity
                    style={styles.chatBtn}
                    onPress={() => navigation.navigate('Chat', {
                      conversationId: conversation.conversationId,
                      bookingId: b.id,
                      name: b.driverName,
                    })}>
                    <MaterialCommunityIcons name="message-text-outline" size={14} color={colors.primaryAccent} />
                    <Text style={styles.chatBtnText}>Chat tài xế</Text>
                    {chatUnread.has(b.id) && <View style={styles.unreadDot} />}
                  </TouchableOpacity>
                  )}
                  {b.status === 'COMPLETED' && !!b.driverId && reportsLoaded && (
                    submittedComplaints.some((complaint) => complaint.bookingId === b.id) ? (
                      <TouchableOpacity style={[styles.detailBtn, styles.reportButtonDisabled]} disabled>
                        <Text style={styles.detailBtnText}>Đã khiếu nại</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={styles.detailBtn}
                        onPress={() => { setReportError(''); setReportBooking(b); }}
                      >
                        <Text style={styles.detailBtnText}>Khiếu nại tài xế</Text>
                      </TouchableOpacity>
                    )
                  )}
                  {canPay && (
                    <TouchableOpacity
                      style={[styles.payBtn, payLoading && styles.payBtnDisabled]}
                      onPress={() => doPay(b)}
                      disabled={payLoading}
                    >
                      <Text style={styles.payBtnText}>
                        {payLoading ? 'Đang xử lý...' : 'Thanh toán ngay'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {canCancel && (
                    <TouchableOpacity style={styles.dangerBtn} onPress={() => doCancel(b)}>
                      <Text style={styles.dangerBtnText}>Huỷ yêu cầu đặt chỗ</Text>
                    </TouchableOpacity>
                  )}
                </View>
            </View>
          );
        }}
      />
        </>
      )}
      <Modal
        visible={!!reviewBooking}
        transparent
        animationType="fade"
        onRequestClose={() => setReviewBooking(null)}
      >
        <View style={styles.reviewOverlay}>
          <View style={styles.reviewModal}>
            <Text style={styles.reviewTitle}>Đánh giá tài xế</Text>
            <Text style={styles.reviewPrompt}>Bạn hài lòng với chuyến đi như thế nào?</Text>
            {!!reviewError && <Text style={styles.reviewError}>{reviewError}</Text>}
            <View style={styles.ratingPicker}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  accessibilityRole="button"
                  accessibilityLabel={`${star} sao`}
                  onPress={() => setReviewRating(star)}
                  disabled={reviewSubmitting}
                >
                  <MaterialCommunityIcons
                    name={star <= reviewRating ? 'star' : 'star-outline'}
                    size={38}
                    color={star <= reviewRating ? '#f2a900' : colors.textSubtle}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.ratingLabel}>{reviewRating ? `${reviewRating}/5 sao` : 'Chọn số sao'}</Text>
            <View style={styles.reviewModalActions}>
              <TouchableOpacity
                style={styles.reviewCancel}
                onPress={() => setReviewBooking(null)}
                disabled={reviewSubmitting}
              >
                <Text style={styles.reviewCancelText}>Để sau</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.reviewSubmit, (!reviewRating || reviewSubmitting) && styles.reviewSubmitDisabled]}
                onPress={submitReview}
                disabled={!reviewRating || reviewSubmitting}
              >
                <Text style={styles.reviewSubmitText}>{reviewSubmitting ? 'Đang gửi...' : 'Gửi đánh giá'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <CancelBookingSheet
        booking={cancelTarget}
        submitting={cancelSubmitting}
        error={cancelError}
        onClose={() => { if (!cancelSubmitting) setCancelTarget(null); }}
        onSubmit={submitCancel}
      />
      <ComplaintFormModal
        visible={!!reportBooking}
        submitting={reportSubmitting}
        error={reportError}
        onClose={() => { if (!reportSubmitting) setReportBooking(null); }}
        onSubmit={submitComplaint}
      />
    </View>
  );
}

function RatingStars({ rating }) {
  return (
    <View style={styles.ratingStars}>
      {[1, 2, 3, 4, 5].map((star) => (
        <MaterialCommunityIcons
          key={star}
          name={star <= rating ? 'star' : 'star-outline'}
          size={15}
          color="#f2a900"
        />
      ))}
    </View>
  );
}

function categoryLabel(category) {
  return {
    SAFETY: 'An toàn',
    HARASSMENT: 'Quấy rối',
    FRAUD: 'Gian lận',
    PROPERTY_DAMAGE: 'Hư hỏng tài sản',
    OTHER: 'Khác',
  }[category] || category;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  heading: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 16 },
  kicker: { fontSize: 11, fontWeight: '600', color: colors.primaryAccent, letterSpacing: 0.6 },
  title: { marginTop: 3, fontSize: 20, fontWeight: '700', color: colors.text },
  refreshBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  sectionTabs: { flexDirection: 'row', marginHorizontal: 14, marginTop: 12, borderRadius: 12, padding: 3, backgroundColor: '#eaf0ed' },
  sectionTab: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 9 },
  sectionTabActive: { backgroundColor: '#fff' },
  sectionTabText: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  sectionTabTextActive: { color: colors.primaryAccent },
  filters: { marginTop: 8, marginBottom: 8, flexGrow: 0, flexShrink: 0 },
  filtersContent: { paddingHorizontal: 14, paddingVertical: 6, gap: 6,
    alignItems: 'center',
  },
  filter: {
    flexShrink: 0,
    paddingHorizontal: 13,
    paddingVertical: 5,
    minHeight: 32,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e1ebe7',
    borderRadius: 16,
    backgroundColor: 'white',
    overflow: 'visible',       // đảm bảo border không bị parent clip
  },
  filterActive: { borderColor: colors.primaryAccent, backgroundColor: colors.primaryLight },
  filterText: { fontSize: 12, lineHeight: 18, color: colors.textMuted, fontWeight: '500' },
  filterTextActive: { color: colors.primaryAccent, fontWeight: '500' },  // không bold — giữ size chữ đồng đều
  filterCount: { fontSize: 11, lineHeight: 18, fontWeight: '500' },

  actionMsg: { padding: 12, backgroundColor: colors.primaryFaintest, borderRadius: 12, marginBottom: 10, fontSize: 13, color: colors.textDark },
  listContent: { padding: 14, paddingBottom: 28 },
  muted: { color: colors.textSubtle, fontSize: 14 },
  emptyBox: { padding: 38, borderRadius: 16, backgroundColor: 'white', color: colors.textSubtle, fontSize: 14, textAlign: 'center' },

  card: { marginBottom: 12, padding: 16, borderWidth: 1, borderColor: '#e3ece8', borderRadius: 16, backgroundColor: 'white', ...shadow(2, 0.07, 7) },
  complaintCard: { marginBottom: 12, padding: 16, borderWidth: 1, borderColor: '#e3ece8', borderRadius: 16, backgroundColor: 'white', ...shadow(2, 0.07, 7) },
  complaintCardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  complaintTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.textDark },
  complaintStatus: { fontSize: 12, fontWeight: '700', color: colors.primaryAccent },
  complaintMeta: { marginTop: 5, fontSize: 13, color: colors.textSubtle },
  complaintDescription: { marginTop: 9, fontSize: 14, lineHeight: 20, color: colors.textDark },
  evidenceText: { marginTop: 6, fontSize: 13, color: colors.primaryAccent },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  code: { fontSize: 12, color: colors.textSubtle, marginTop: 2 },
  bookedRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bookedText: { fontSize: 13, color: colors.textSubtle },
  bookedTime: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  departChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 12, marginBottom: 14, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.primaryFaintest },
  departText: { fontSize: 13, fontWeight: '600', color: colors.textDark },
  stopRow: { flexDirection: 'row', gap: 10 },
  stopIconCol: { width: 20, alignItems: 'center' },
  stopLine: { flex: 1, width: 2, marginVertical: 3, borderRadius: 1, backgroundColor: colors.border },
  stopInfo: { flex: 1, minWidth: 0 },
  stopProvince: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  stopWard: { marginTop: 2, fontSize: 13, color: colors.textSecondary },
  stopAddress: { marginTop: 2, fontSize: 13, color: colors.textSubtle },
  plate: { marginTop: 10, fontSize: 13, color: colors.textSubtle },
  payRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  payChip: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  payChipText: { fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  amountBox: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 0 },
  seatText: { fontSize: 13, color: colors.textSubtle },
  totalText: { fontSize: 17, fontWeight: '700', color: colors.success },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, alignSelf: 'flex-start', flexShrink: 0 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  separator: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  cancelReason: { marginTop: 8, fontSize: 13, color: colors.dangerText },
  ratingStars: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  reviewButton: { flexDirection: 'row', gap: 5, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.primary, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  reviewButtonDisabled: { opacity: 0.75 },
  reviewedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  reviewedText: { fontSize: 13, color: colors.textSubtle },
  reviewButtonText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  reviewOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  reviewModal: { width: '100%', maxWidth: 380, padding: 22, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center' },
  reviewTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  reviewPrompt: { marginTop: 8, fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
  reviewError: { marginTop: 10, fontSize: 12, color: colors.dangerText, textAlign: 'center' },
  ratingPicker: { flexDirection: 'row', gap: 8, marginTop: 18 },
  ratingLabel: { marginTop: 8, fontSize: 13, fontWeight: '700', color: '#9a6700' },
  reviewModalActions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', justifyContent: 'flex-end', marginTop: 22 },
  reviewCancel: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#f1f5f9' },
  reviewCancelText: { color: colors.textDark, fontWeight: '600' },
  reviewSubmit: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, backgroundColor: colors.primary },
  reviewSubmitDisabled: { opacity: 0.5 },
  reviewSubmitText: { color: '#fff', fontWeight: '700' },

  actionsRow: { marginTop: 12, flexDirection: 'row', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' },
  detailBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#d1d5db', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  completedActionButton: {},
  detailBtnText: { color: colors.textDark, fontSize: 14, fontWeight: '600' },
  reportButtonDisabled: { opacity: 0.65 },
  chatBtn: { flexDirection: 'row', gap: 5, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.primary, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  chatBtnText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  unreadDot: { position: 'absolute', top: -4, right: -4, width: 11, height: 11, borderRadius: 6, backgroundColor: '#dc2626', borderWidth: 2, borderColor: 'white' },
  dangerBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#d1d5db', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  dangerBtnText: { color: colors.textDark, fontSize: 14, fontWeight: '600' },
  payBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.primary, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  payBtnDisabled: { opacity: 0.6 },
  payBtnText: { color: colors.primary, fontSize: 14, fontWeight: '600' },

  primaryBtn: { marginTop: 14, paddingVertical: 12, paddingHorizontal: 22, borderRadius: 12, backgroundColor: colors.primary, alignSelf: 'center' },
  primaryBtnText: { color: 'white', fontSize: 14, fontWeight: '700' },
});