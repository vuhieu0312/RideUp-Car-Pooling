import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createBooking, getMyProfile, listProvinces, listWards } from '../api/api';
import { usePayment } from '../hooks/usePayment';
import LocationMapPicker from '../components/LocationMapPicker';
import { colors, FONT, shadow } from '../theme';
import { Text, TextInput } from '../components/Typography';
import { useDialog } from '../components/AppDialog';

const EMPTY_LOC = { lat: NaN, lng: NaN, addressText: '' };
const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Tiền mặt', icon: 'cash', desc: 'Trả tài xế khi lên xe' },
  { value: 'STRIPE', label: 'Stripe', icon: 'credit-card-outline', desc: 'Thanh toán online bằng thẻ' },
];

export default function BookingCreateScreen({ route, navigation }) {
  const dialog = useDialog();
  const insets = useSafeAreaInsets();
  const { pay: payWithStripe, loading: stripeLoading } = usePayment();
  const { trip, seats: defaultSeats, pickupWardId: initPickupWardId, dropoffWardId: initDropoffWardId } = route.params || {};
  const [seats, setSeats] = useState(String(defaultSeats || 1));
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [pickup, setPickup] = useState(EMPTY_LOC);
  const [pickupWardId, setPickupWardId] = useState(initPickupWardId || '');
  const [dropoff, setDropoff] = useState(EMPTY_LOC);
  const [dropoffWardId, setDropoffWardId] = useState(initDropoffWardId || '');
  const [pickupWards, setPickupWards] = useState([]);
  const [dropoffWards, setDropoffWards] = useState([]);
  const [provinces, setProvinces] = useState([]);
  const [loadingWards, setLoadingWards] = useState(false);
  const [note, setNote] = useState('');
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyProfile()
      .then((p) => {
        setPassengerName((cur) => cur || p?.fullName || '');
        setPassengerPhone((cur) => cur || p?.phoneNumber || p?.phone || '');
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!trip) return;
    let cancelled = false;
    setLoadingWards(true);
    Promise.all([
      listProvinces().catch((e) => {
        console.warn('[BookingCreate] listProvinces failed:', e?.message, e?.response?.status);
        return [];
      }),
      trip.startProvinceId ? listWards(trip.startProvinceId).catch((e) => {
        console.warn('[BookingCreate] listWards pickup failed:', e?.message, e?.response?.status);
        return [];
      }) : Promise.resolve([]),
      trip.endProvinceId ? listWards(trip.endProvinceId).catch((e) => {
        console.warn('[BookingCreate] listWards dropoff failed:', e?.message, e?.response?.status);
        return [];
      }) : Promise.resolve([]),
    ])
      .then(([provs, pWards, dWards]) => {
        if (cancelled) return;
        setProvinces(provs || []);
        setPickupWards(pWards || []);
        setDropoffWards(dWards || []);
        if (!provs || provs.length === 0) {
          setError('Không tải được danh sách tỉnh/thành. Vui lòng thử lại sau.');
        }
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e?.response?.data?.message || 'Không tải được danh sách phường/xã');
      })
      .finally(() => { if (!cancelled) setLoadingWards(false); });
    return () => { cancelled = true; };
  }, [trip?.id, trip?.startProvinceId, trip?.endProvinceId]);

  if (!trip) {
    return (
      <View style={styles.container}>
        <Text style={{ padding: 16 }}>Không có dữ liệu chuyến.</Text>
      </View>
    );
  }

  const total = trip.priceVnd * Number(seats);

  const stopWardOptions = (type, wards) => {
    const ids = new Set((trip.stops || []).filter((s) => s.stopType === type).map((s) => s.wardId));
    return ids.size ? wards.filter((w) => ids.has(w.id)) : wards;
  };
  const fmtMoney = (v) => `${new Intl.NumberFormat('vi-VN').format(v || 0)} đ`;
  const fmtTime = (iso) => (iso ? iso.replace('T', ' ').substring(0, 16) : '');

  const provinceName = (id) => provinces.find((p) => p.id === id)?.name || '—';
  const startLabel = provinceName(trip.startProvinceId);
  const endLabel = provinceName(trip.endProvinceId);
  const startProvince = provinces.find((p) => p.id === trip.startProvinceId);
  const endProvince = provinces.find((p) => p.id === trip.endProvinceId);

  function isLocationComplete(loc) {
    return Number.isFinite(loc?.lat) && Number.isFinite(loc?.lng) && (loc?.addressText || '').trim().length > 0;
  }

  // sang tab Chuyến xe và dọn stack Trang chủ để không còn thấy form đặt chỗ cũ
  function goToMyBookings() {
    navigation.navigate('MyBookingsTab');
    navigation.popToTop();
  }

  async function submit() {
    setError('');
    const n = Number(seats);
    if (!n || n < 1) { setError('Số ghế phải >= 1'); return; }
    if (n > trip.seatAvailable) { setError(`Chuyến chỉ còn ${trip.seatAvailable} ghế`); return; }
    if (!pickupWardId) { setError('Vui lòng chọn Phường/Xã cho điểm đón'); return; }
    if (!dropoffWardId) { setError('Vui lòng chọn Phường/Xã cho điểm trả'); return; }
    if (!passengerName.trim()) { setError('Vui lòng nhập tên hành khách'); return; }
    if (!/^(0\d{9}|\+84\d{9,10})$/.test(passengerPhone.trim())) { setError('Số điện thoại hành khách không hợp lệ'); return; }
    if (!isLocationComplete(pickup)) { setError('Vui lòng ghim vị trí và nhập địa chỉ chi tiết cho điểm đón'); return; }
    if (!isLocationComplete(dropoff)) { setError('Vui lòng ghim vị trí và nhập địa chỉ chi tiết cho điểm trả'); return; }

    setLoading(true);
    try {
      const response = await createBooking({
        tripId: trip.id,
        seatCount: n,
        paymentMethod,
        pickupWardId,
        pickupAddressText: pickup.addressText,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        dropoffWardId,
        dropoffAddressText: dropoff.addressText,
        dropoffLat: dropoff.lat,
        dropoffLng: dropoff.lng,
        note: note || null,
        passengerName: passengerName.trim(),
        passengerPhone: passengerPhone.trim(),
      });
      const booking = response?.data || response;

      // STRIPE: mở PaymentSheet ngay sau khi đặt xong
      if (paymentMethod === 'STRIPE' && booking?.paymentId) {
        const result = await payWithStripe({ bookingId: booking.id, paymentId: booking.paymentId });
        if (result.success) {
          dialog.alert(
            'Đặt cọc thành công',
            'Yêu cầu đặt chỗ của bạn đang chờ tài xế xác nhận.'
          );
        }
        // booking đã tạo dù thanh toán ok/lỗi/huỷ, chuyển sang Chuyến xe của tôi
        goToMyBookings();
        return;
      }

      goToMyBookings();
    } catch (e) {
      setError(e.response?.data?.message || 'Đặt chỗ thất bại');
    } finally {
      setLoading(false);
    }
  }

  const seatCount = Number(seats) || 0;
  const maxSeats = Number(trip.seatAvailable) || 1;
  const changeSeats = (delta) => setSeats(String(Math.min(maxSeats, Math.max(1, seatCount + delta))));

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="chevron-left" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Đặt chỗ chuyến xe</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.tripTop}>
            <Text style={styles.cardTitleInline}>Thông tin chuyến</Text>
            <View style={styles.chip}>
              <MaterialCommunityIcons name="clock-outline" size={13} color={colors.primaryAccent} />
              <Text style={styles.chipText}>Khởi hành: {fmtTime(trip.departureTime)}</Text>
            </View>
          </View>

          <View style={styles.route}>
            <View style={styles.rail}>
              <View style={[styles.dot, styles.dotFrom]} />
              <View style={styles.railLine} />
              <View style={[styles.dot, styles.dotTo]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.routeText} numberOfLines={1}>{startLabel}</Text>
              <Text style={[styles.routeText, { marginTop: 14 }]} numberOfLines={1}>{endLabel}</Text>
            </View>
          </View>

          <View style={styles.driverRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.driverName}>Tài xế: {trip.driverName}</Text>
              {Number(trip.driverRating) > 0 && (
                <View style={styles.ratingRow}>
                  <MaterialCommunityIcons name="star" size={13} color="#f59e0b" />
                  <Text style={styles.muted}>Đánh giá: {Number(trip.driverRating).toFixed(1)}/5</Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.tripStats}>
            <View style={styles.tripStat}>
              <Text style={styles.statLabel}>Ghế trống</Text>
              <Text style={styles.statValue}>Còn {trip.seatAvailable}/{trip.seatTotal} ghế</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.tripStat}>
              <Text style={styles.statLabel}>Giá</Text>
              <Text style={[styles.statValue, { color: colors.primaryAccent }]}>{fmtMoney(trip.priceVnd)}/ghế</Text>
            </View>
          </View>
        </View>

        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Thông tin hành khách</Text>
          <TextInput style={styles.input} placeholder="Tên hành khách" placeholderTextColor="#a4b2ae" value={passengerName} onChangeText={setPassengerName} maxLength={100} />
          <TextInput style={[styles.input, styles.inputGap]} placeholder="Số điện thoại" placeholderTextColor="#a4b2ae" keyboardType="phone-pad" value={passengerPhone} onChangeText={setPassengerPhone} maxLength={13} />
        </View>

        <View style={styles.card}>
          <View style={styles.seatRow}>
            <Text style={styles.cardTitle}>Số ghế muốn đặt</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={[styles.stepBtn, seatCount <= 1 && styles.stepBtnDisabled]}
                disabled={seatCount <= 1}
                onPress={() => changeSeats(-1)}
              >
                <MaterialCommunityIcons name="minus" size={16} color={seatCount <= 1 ? '#b5c4bf' : colors.primaryAccent} />
              </TouchableOpacity>
              <Text style={styles.stepValue}>{seats}</Text>
              <TouchableOpacity
                style={[styles.stepBtn, seatCount >= maxSeats && styles.stepBtnDisabled]}
                disabled={seatCount >= maxSeats}
                onPress={() => changeSeats(1)}
              >
                <MaterialCommunityIcons name="plus" size={16} color={seatCount >= maxSeats ? '#b5c4bf' : colors.primaryAccent} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Phương thức thanh toán</Text>
          <View style={styles.payMethodRow}>
            {PAYMENT_METHODS.map((pm) => {
              const active = paymentMethod === pm.value;
              return (
                <TouchableOpacity
                  key={pm.value}
                  style={[styles.payMethod, active && styles.payMethodActive]}
                  onPress={() => setPaymentMethod(pm.value)}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons
                    name={active ? 'radiobox-marked' : 'radiobox-blank'}
                    size={18}
                    color={active ? colors.primary : '#b5c4bf'}
                    style={styles.radio}
                  />
                  <MaterialCommunityIcons name={pm.icon} size={22} color={active ? colors.primary : colors.textSecondary} />
                  <Text style={[styles.payMethodLabel, active && styles.payMethodLabelActive]}>{pm.label}</Text>
                  <Text style={styles.payMethodDesc} numberOfLines={1}>{pm.desc}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Điểm đón</Text>
          {loadingWards ? (
            <Text style={styles.muted}>Đang tải thông tin phường/xã...</Text>
          ) : (
            <LocationMapPicker
              title="Điểm đón"
              wardOptions={stopWardOptions('PICKUP', pickupWards)}
              wardId={pickupWardId}
              onWardChange={setPickupWardId}
              value={pickup}
              onChange={setPickup}
              accentColor={colors.primaryAccent}
              wardReadOnly={!!initPickupWardId}
              wardName={pickupWards.find((w) => w.id === pickupWardId)?.name}
              provinceLat={Number(startProvince?.lat)}
              provinceLng={Number(startProvince?.lng)}
            />
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Điểm trả</Text>
          {loadingWards ? (
            <Text style={styles.muted}>Đang tải thông tin phường/xã...</Text>
          ) : (
            <LocationMapPicker
              title="Điểm trả"
              wardOptions={stopWardOptions('DROPOFF', dropoffWards)}
              wardId={dropoffWardId}
              onWardChange={setDropoffWardId}
              value={dropoff}
              onChange={setDropoff}
              accentColor={colors.primaryAccent}
              wardReadOnly={!!initDropoffWardId}
              wardName={dropoffWards.find((w) => w.id === dropoffWardId)?.name}
              provinceLat={Number(endProvince?.lat)}
              provinceLng={Number(endProvince?.lng)}
            />
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ghi chú cho tài xế</Text>
          <TextInput style={[styles.input, styles.multiline]} placeholder="Tôi sẽ mang theo 1 vali lớn..." placeholderTextColor="#a4b2ae" multiline value={note} onChangeText={setNote} />
        </View>

        <View style={styles.totalBox}>
          <View style={{ flex: 1 }}>
            <Text style={styles.totalKicker}>TỔNG TIỀN</Text>
            <Text style={styles.totalHint}>({seats} ghế × {fmtMoney(trip.priceVnd)})</Text>
          </View>
          <Text style={styles.totalPrice}>{fmtMoney(total)}</Text>
        </View>

        <View style={styles.bottomActions}>
          <TouchableOpacity style={styles.backAction} onPress={() => navigation.goBack()}>
            <Text style={styles.backActionText}>Quay lại</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.submitBtn, loading && { opacity: 0.7 }]} activeOpacity={0.85} onPress={submit} disabled={loading}>
            <Text style={styles.submitBtnText}>{loading ? 'Đang đặt...' : 'Xác nhận đặt chỗ'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  inputGap: { marginTop: 10 },
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 72, paddingHorizontal: 14, paddingBottom: 8, backgroundColor: colors.primary },
  backBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  headerTitle: { fontFamily: FONT[700], marginTop: 2, fontSize: 18, color: 'white' },

  card: { padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.borderMuted, borderRadius: 16, backgroundColor: 'white', ...shadow(3, 0.07, 10) },
  cardTitleInline: { fontFamily: FONT[700], fontSize: 15, color: colors.textDark },
  cardTitle: { fontFamily: FONT[700], fontSize: 15, color: colors.textDark, marginBottom: 10 },
  muted: { fontSize: 12, color: colors.textSecondary },

  tripTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14, flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#f3f7f5' },
  chipText: { fontFamily: FONT[600], fontSize: 12, color: colors.textDark },
  route: { flexDirection: 'row' },
  rail: { width: 14, alignItems: 'center', paddingVertical: 4 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, backgroundColor: 'white' },
  dotFrom: { borderColor: colors.primary },
  dotTo: { borderColor: '#e8590c' },
  railLine: { flex: 1, width: 2, marginVertical: 3, backgroundColor: '#dfece6' },
  routeText: { fontFamily: FONT[700], fontSize: 16, color: colors.textDark, marginLeft: 10 },

  driverRow: { flexDirection: 'row', alignItems: 'center', gap: 0, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#edf3f1' },
  driverName: { fontFamily: FONT[600], fontSize: 14, color: colors.textDark },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },

  tripStats: { flexDirection: 'row', alignItems: 'center', marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: '#f5f9f7' },
  tripStat: { flex: 1 },
  statDivider: { width: 1, alignSelf: 'stretch', marginHorizontal: 10, backgroundColor: '#e1ebe7' },
  statLabel: { fontSize: 11, color: colors.textSubtle },
  statValue: { fontFamily: FONT[700], fontSize: 14, color: colors.textDark, marginTop: 2 },

  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, padding: 10, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: '#f2cccc', backgroundColor: colors.dangerLightBg },
  errorText: { flex: 1, color: colors.danger, fontSize: 13 },

  seatRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 3, borderRadius: 999, backgroundColor: '#f3f7f5' },
  stepBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white', borderWidth: 1, borderColor: '#d5e6de' },
  stepBtnDisabled: { borderColor: '#edf3f1', backgroundColor: '#f7faf9' },
  stepValue: { fontFamily: FONT[700], minWidth: 26, textAlign: 'center', fontSize: 15, color: colors.textDark },

  input: { paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.borderLight, borderRadius: 12, backgroundColor: colors.surfaceMuted, fontSize: 13, color: colors.textDark },
  multiline: { minHeight: 80, textAlignVertical: 'top' },

  payMethodRow: { flexDirection: 'row', gap: 10 },
  payMethod: {
    flex: 1, paddingVertical: 14, paddingHorizontal: 14,
    borderWidth: 1.5, borderColor: colors.borderLight, borderRadius: 14,
    backgroundColor: 'white', alignItems: 'flex-start', gap: 2,
  },
  payMethodActive: { borderColor: colors.primary, backgroundColor: '#f4fbf7' },
  radio: { position: 'absolute', top: 8, right: 8 },
  payMethodLabel: { fontFamily: FONT[700], fontSize: 14, color: colors.textSecondary },
  payMethodLabelActive: { color: colors.primaryDark },
  payMethodDesc: { fontSize: 12, color: colors.textMuted },

  totalBox: { flexDirection: 'row', alignItems: 'center', marginTop: 4, padding: 16, borderRadius: 16, backgroundColor: colors.primaryLight, borderWidth: 1, borderColor: '#bfe8d1' },
  totalKicker: { fontFamily: FONT[700], fontSize: 12, color: '#15803d', letterSpacing: 0.5 },
  totalPrice: { fontFamily: FONT[700], fontSize: 22, color: '#15803d' },
  totalHint: { fontSize: 12, color: '#15803d', marginTop: 2 },

  bottomActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  backAction: { paddingVertical: 13, paddingHorizontal: 20, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },
  backActionText: { fontFamily: FONT[700], color: colors.text, fontSize: 14 },
  submitBtn: { flex: 1, flexDirection: 'row', gap: 6, paddingVertical: 13, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  submitBtnText: { fontFamily: FONT[700], color: 'white', fontSize: 14 },
});
