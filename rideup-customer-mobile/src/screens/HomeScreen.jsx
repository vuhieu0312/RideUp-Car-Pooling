import { useCallback, useEffect, useState } from 'react';
import { Image, ImageBackground, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AuthAvatarImage from '../components/AuthAvatarImage';
import { useAuth } from '../auth/AuthContext';
import { listMyBookings, listProvinces, resolveMediaUrl, listWards, searchTrips } from '../api/api';
import { colors, FONT, HERO_IMAGE, shadow } from '../theme';
import Picker from '../components/Picker';
import DateField, { todayIso, tomorrowIso } from '../components/DateField';
import { Text } from '../components/Typography';
import { STATUS_META } from '../utils/bookingStatus';
import { useRealtimeRefresh } from '../realtime/useRealtime';

const TO_COLOR = '#e8590c';

const UPCOMING_STATUSES = ['PENDING_PAYMENT', 'WAITING_DRIVER_APPROVAL', 'CONFIRMED'];

const shortProvinceName = (name) => (name || '').replace(/^(Thành phố|Tỉnh)\s+/i, '').trim();


export default function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [provinces, setProvinces] = useState([]);
  const [pickupWards, setPickupWards] = useState([]);
  const [dropoffWards, setDropoffWards] = useState([]);
  const [fromProvinceId, setFromProvinceId] = useState('');
  const [toProvinceId, setToProvinceId] = useState('');
  const [pickupWardId, setPickupWardId] = useState('');
  const [dropoffWardId, setDropoffWardId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [searchError, setSearchError] = useState('');
  const [trips, setTrips] = useState([]);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(null);

  const [upcomingCount, setUpcomingCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [nextBooking, setNextBooking] = useState(null);

  useEffect(() => {
    listProvinces()
      .then((list) => setProvinces(
        (list || [])
          .map((p) => ({ ...p, name: shortProvinceName(p.name) }))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      ))
      .catch(() => {});
  }, []);

  const loadStats = useCallback(() => {
    listMyBookings()
      .then((list) => {
        const all = list || [];
        setUpcomingCount(all.filter((b) => UPCOMING_STATUSES.includes(b.status)).length);
        setCompletedCount(all.filter((b) => b.status === 'COMPLETED').length);
        setTotalCount(all.length);
        const now = Date.now();
        const upcoming = all
          .filter((b) => UPCOMING_STATUSES.includes(b.status) && b.tripDeparture && new Date(b.tripDeparture).getTime() > now)
          .sort((a, b) => a.tripDeparture.localeCompare(b.tripDeparture));
        setNextBooking(upcoming[0] || null);
      })
      .catch(() => {});
  }, []);

  useFocusEffect(loadStats);
  useRealtimeRefresh(loadStats, ['BOOKING_UPDATED']);

  useEffect(() => {
    setPickupWardId('');
    setPickupWards([]);
    if (!fromProvinceId) return undefined;
    let stale = false;
    listWards(fromProvinceId)
      .then((list) => { if (!stale) setPickupWards(list); })
      .catch(() => { if (!stale) setPickupWards([]); });
    return () => { stale = true; };
  }, [fromProvinceId]);

  useEffect(() => {
    setDropoffWardId('');
    setDropoffWards([]);
    if (!toProvinceId) return undefined;
    let stale = false;
    listWards(toProvinceId)
      .then((list) => { if (!stale) setDropoffWards(list); })
      .catch(() => { if (!stale) setDropoffWards([]); });
    return () => { stale = true; };
  }, [toProvinceId]);

  function resetSearch() {
    setFromProvinceId('');
    setToProvinceId('');
    setPickupWardId('');
    setDropoffWardId('');
    setPickupWards([]);
    setDropoffWards([]);
    setDate(todayIso());
    setSearchError('');
    setTrips([]);
    setSearched(false);
    setPickerOpen(null);
  }

  async function searchTripsAction() {
    const from = provinces.find((p) => p.id === fromProvinceId);
    const to = provinces.find((p) => p.id === toProvinceId);
    if (!fromProvinceId || !toProvinceId || !date) {
      setSearchError('Vui lòng chọn tỉnh đón, tỉnh trả và ngày khởi hành');
      return;
    }
    if (date < todayIso()) {
      setSearchError('Không thể tìm chuyến ở ngày đã qua');
      return;
    }
    if (!from || !to || from.code === to.code) {
      setSearchError('Tỉnh đón và tỉnh trả phải khác nhau');
      return;
    }
    setSearchError('');
    setSearching(true);
    setSearched(true);
    try {
      const result = await searchTrips({
        startProvinceId: fromProvinceId,
        startWardId: pickupWardId || undefined,
        endProvinceId: toProvinceId,
        endWardId: dropoffWardId || undefined,
        departureDate: date,
      });
      setTrips(result);
    } catch (e) {
      setTrips([]);
      setSearchError(e.response?.data?.message || 'Không tìm được chuyến phù hợp');
    } finally {
      setSearching(false);
    }
  }

  const provinceName = (id) => provinces.find((p) => p.id === id)?.name || id || '?';
  const fmtMoney = (v) => `${new Intl.NumberFormat('vi-VN').format(v || 0)} đ`;
  const fmtTime = (v) => (v ? v.replace('T', ' ').slice(0, 16) : '--');

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <ImageBackground source={{ uri: HERO_IMAGE }} style={[styles.hero, { paddingTop: insets.top + 18 }]} imageStyle={{ resizeMode: 'cover' }}>
          <View style={styles.heroOverlay} />
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.greeting}>Xin chào, {user?.fullName || 'bạn'}</Text>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('AccountTab', { screen: 'Account' })}
              accessibilityLabel="Mở tài khoản"
            >
              {renderHeroAvatar(user)}
            </TouchableOpacity>
          </View>
          <Text style={styles.heroTitle}>Bạn muốn đi đâu?</Text>
          <Text style={styles.heroSubtitle}>Tìm chuyến xe ghép đưa đón tận nơi nhanh chóng, an toàn.</Text>
          <LinearGradient pointerEvents="none" colors={['rgba(247,250,249,0)', colors.bg]} style={styles.heroFade} />
        </ImageBackground>

        {/* Stats */}
        {/*<View style={styles.statsRow}>
          <Stat icon="car-outline" value={String(upcomingCount)} label="Sắp đi" />
          <Stat icon="clipboard-text-outline" value={String(completedCount)} label="Đã hoàn thành" />
          <Stat icon="ticket-confirmation-outline" value={String(totalCount)} label="Tổng đặt chỗ" />
        </View> */}

        {!!nextBooking && (
          <View style={styles.panel}>
            <View style={styles.sectionHeading}>
              <Text style={styles.panelTitle}>Chuyến đi sắp tới</Text>
              <TouchableOpacity style={styles.refreshButton} onPress={() => navigation.navigate('MyBookingsTab', { screen: 'MyBookings' })}>
                <Text style={styles.refreshLink}>Xem tất cả</Text>
              </TouchableOpacity>
            </View>
            <UpcomingCard
              booking={nextBooking}
              onPress={() => navigation.navigate('MyBookingsTab', {
                screen: 'BookingDetail',
                params: { bookingId: nextBooking.id, booking: nextBooking },
                initial: false,
              })}
            />
          </View>
        )}

        {/* Search panel */}
        <View style={[styles.panel, !!nextBooking && styles.panelSecond]}>
          <View style={[styles.sectionHeading, styles.panelHeading]}>
            <Text style={styles.panelTitle}>Tìm chuyến xe ghép</Text>
            <TouchableOpacity style={styles.refreshButton} onPress={resetSearch}>
              <Text style={styles.refreshLink}>Làm mới</Text>
            </TouchableOpacity>
            {/* <Text style={styles.panelHint}>Chỉ cần chọn tỉnh, khu vực là tùy chọn</Text> */}
          </View>

          <View style={styles.pairRow}>
          <PickerField
            style={styles.pairItem}
            label="TỈNH THÀNH ĐÓN"
            title="Chọn tỉnh/thành phố đón"
            recentKey="from"
            sectionTitle="Tất cả tỉnh/thành phố"
            value={fromProvinceId}
            options={provinces}
            isOpen={pickerOpen === 'from'}
            onOpenMenu={() => setPickerOpen('from')}
            onCloseMenu={() => setPickerOpen(null)}
            onSelect={(id) => { setFromProvinceId(id); setPickerOpen(null); }}
            placeholder="Chọn tỉnh/thành phố đón"
          />
          <PickerField
            style={styles.pairItem}
            label="XÃ/PHƯỜNG ĐÓN"
            title="Chọn xã/phường đón"
            sectionTitle="Khu vực"
            value={pickupWardId}
            options={fromProvinceId && pickupWards.length ? [{ id: '', name: 'Tất cả khu vực' }, ...pickupWards] : []}
            isOpen={pickerOpen === 'pickup'}
            onOpenMenu={() => setPickerOpen('pickup')}
            onCloseMenu={() => setPickerOpen(null)}
            onSelect={(id) => { setPickupWardId(id); setPickerOpen(null); }}
            placeholder="Tất cả khu vực"
          />
          </View>
          <View style={styles.routeGap} />
          <View style={styles.pairRow}>
          <PickerField
            style={styles.pairItem}
            label="TỈNH THÀNH TRẢ"
            title="Chọn tỉnh/thành phố trả"
            recentKey="to"
            sectionTitle="Tất cả tỉnh/thành phố"
            value={toProvinceId}
            options={provinces}
            isOpen={pickerOpen === 'to'}
            onOpenMenu={() => setPickerOpen('to')}
            onCloseMenu={() => setPickerOpen(null)}
            onSelect={(id) => { setToProvinceId(id); setPickerOpen(null); }}
            placeholder="Chọn tỉnh/thành phố trả"
          />
          <PickerField
            style={styles.pairItem}
            label="XÃ/PHƯỜNG TRẢ"
            title="Chọn xã/phường trả"
            sectionTitle="Khu vực"
            value={dropoffWardId}
            options={toProvinceId && dropoffWards.length ? [{ id: '', name: 'Tất cả khu vực' }, ...dropoffWards] : []}
            isOpen={pickerOpen === 'dropoff'}
            onOpenMenu={() => setPickerOpen('dropoff')}
            onCloseMenu={() => setPickerOpen(null)}
            onSelect={(id) => { setDropoffWardId(id); setPickerOpen(null); }}
            placeholder="Tất cả khu vực"
          />
          </View>

          <View style={[styles.selectRow, styles.dateRow]}>
            <MaterialCommunityIcons name="calendar-month-outline" size={18} color={colors.primaryAccent} style={styles.rowIcon} />
            <View style={styles.fieldCopy}>
              <DateField value={date} onChange={setDate} minDate={todayIso()} />
            </View>
          </View>

          <View style={styles.dateShortcuts}>
            <ShortcutButton label="Hôm nay" active={date === todayIso()} onPress={() => setDate(todayIso())} />
            <ShortcutButton label="Ngày mai" active={date === tomorrowIso()} onPress={() => setDate(tomorrowIso())} />
          </View>

          {!!searchError && <Text style={styles.searchError}>{searchError}</Text>}

          <TouchableOpacity style={[styles.searchButton, searching && styles.searchButtonBusy]} activeOpacity={0.85} onPress={searchTripsAction} disabled={searching}>
            {searching ? <Text style={styles.searchButtonText}>Đang tìm chuyến...</Text> : <><MaterialCommunityIcons name="magnify" size={18} color="#fff" /><Text style={styles.searchButtonText}>Tìm chuyến ngay</Text></>}
          </TouchableOpacity>
        </View>

        {/* Open trips */}
        <View style={[styles.panel, styles.panelSecond]}>
          <View style={styles.sectionHeading}>
            <Text style={styles.panelTitle}>Chuyến xe đang mở</Text>
            <TouchableOpacity style={styles.refreshButton} onPress={() => setTrips([])}>
              <Text style={styles.refreshLink}>Làm mới</Text>
            </TouchableOpacity>
          </View>

          {searched && trips.length > 0 ? (
            <View style={{ marginTop: 12 }}>
              {trips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  provinceName={provinceName}
                  fmtTime={fmtTime}
                  fmtMoney={fmtMoney}
                  onBook={() => navigation.navigate('BookingCreate', {
                    trip, pickupWardId, dropoffWardId,
                  })}
                />
              ))}
            </View>
          ) : searched ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStrong}>Không có chuyến phù hợp</Text>
              <Text style={styles.emptySpan}>Thử đổi ngày hoặc điểm đi, điểm đến.</Text>
            </View>
          ) : (
            <View style={styles.emptyState}>
              {/* <Text style={styles.emptyStrong}>Chưa có chuyến xe đang mở</Text> */}
              <Text style={styles.emptySpan}>Hãy chọn điểm đi và điểm đến để tìm chuyến phù hợp.</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ icon, value, label, accent }) {
  return (
    <View style={styles.statBox}>
      <MaterialCommunityIcons name={icon} size={14} color={accent ? '#f2a900' : colors.primaryAccent} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function PickerField({ style, label, title, recentKey, sectionTitle, value, options, isOpen, onOpenMenu, onCloseMenu, onSelect, placeholder }) {
  return (
    <View style={style}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <View style={[styles.pickerBox, isOpen && styles.selectRowActive]}>
        <Picker
          value={value}
          options={options}
          isOpen={isOpen}
          onOpen={onOpenMenu}
          onClose={onCloseMenu}
          onSelect={onSelect}
          placeholder={placeholder}
          title={title}
          recentKey={recentKey}
          sectionTitle={sectionTitle}
        />
      </View>
    </View>
  );
}

function ShortcutButton({ label, active, onPress }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.shortcut, active && styles.shortcutActive]}>
      <Text style={[styles.shortcutText, active && styles.shortcutTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function TripCard({ trip, provinceName, fmtTime, fmtMoney, onBook }) {
  const full = Number(trip.seatAvailable) <= 0;
  return (
    <View style={styles.tripCard}>
      <View style={styles.tripCardHead}>
        <View style={styles.tripRouteCol}>
          <View style={styles.tripStop}>
            <View style={[styles.tripDot, styles.tripDotFrom]} />
            <Text style={styles.tripRoute} numberOfLines={1}>{provinceName(trip.startProvinceId)}</Text>
          </View>
          <View style={styles.tripRail} />
          <View style={styles.tripStop}>
            <View style={[styles.tripDot, styles.tripDotTo]} />
            <Text style={styles.tripRoute} numberOfLines={1}>{provinceName(trip.endProvinceId)}</Text>
          </View>
        </View>
        <View style={styles.tripPriceBox}>
          <Text style={styles.tripPrice}>{fmtMoney(trip.priceVnd)}</Text>
          <Text style={styles.tripPriceUnit}>/ghế</Text>
        </View>
      </View>

      <View style={styles.tripChips}>
        <View style={styles.tripChip}>
          <MaterialCommunityIcons name="clock-outline" size={13} color={colors.primaryAccent} />
          <Text style={styles.tripChipText}>{fmtTime(trip.departureTime)}</Text>
        </View>
        <View style={[styles.tripChip, full && styles.tripChipFull]}>
          <Text style={[styles.tripChipText, full && { color: colors.dangerText }]}>Còn {trip.seatAvailable}/{trip.seatTotal} ghế</Text>
        </View>
      </View>

      <View style={styles.tripFooter}>
        <View style={{ flex: 1 }}>
          <Text style={styles.driverName} numberOfLines={1}>Tài xế: {trip.driverName || 'RideUp'}</Text>
          {Number(trip.driverRating) > 0 && (
            <View style={styles.driverMeta}>
              <MaterialCommunityIcons name="star" size={13} color="#f59e0b" />
              <Text style={styles.driverRating}>Đánh giá: {Number(trip.driverRating).toFixed(1)}/5</Text>
            </View>
          )}
        </View>
        <TouchableOpacity style={styles.bookButton} activeOpacity={0.85} onPress={onBook}>
          <Text style={styles.bookButtonText}>Đặt chỗ</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function renderHeroAvatar(user) {
  const initials = (user?.fullName || user?.email || 'U')
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const url = user?.avatarUrl
    ? resolveMediaUrl(user.avatarUrl)
    : null;
  return (
    <View style={styles.heroAvatarWrap}>
      {url ? (
        <AuthAvatarImage size={36} uri={url} />
      ) : (
        <Avatar.Text
          size={36}
          label={initials}
          style={{ backgroundColor: colors.primaryAccent }}
          labelStyle={{ fontSize: 12, fontWeight: '700' }}
        />
      )}
    </View>
  );
}

function UpcomingCard({ booking: b, onPress }) {
  const meta = STATUS_META[b.status] || { label: b.status, bg: colors.pendingBg, fg: '#92400e', icon: 'information-outline' };
  const [date, time] = (b.tripDeparture || '').split('T');
  const [, month, day] = (date || '').split('-');
  const pickup = [b.pickupWardName, shortProvinceName(b.tripStartProvince)].filter(Boolean).join(', ');
  const dropoff = [b.dropoffWardName, shortProvinceName(b.tripEndProvince)].filter(Boolean).join(', ');
  const price = `${new Intl.NumberFormat('vi-VN').format(b.totalAmount || 0)} đ`;
  return (
    <TouchableOpacity style={styles.upcomingCard} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.upcomingTop}>
        <View style={styles.upcomingTime}>
          <Text style={styles.upcomingHour}>{(time || '').substring(0, 5)}</Text>
          <Text style={styles.upcomingDate}>{day}/{month}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <View style={styles.upcomingLine}>
            <MaterialCommunityIcons name="map-marker" size={15} color={colors.primary} />
            <Text style={styles.upcomingText} numberOfLines={2}><Text style={styles.upcomingKey}>Điểm đón: </Text>{pickup || '—'}</Text>
          </View>
          <View style={styles.upcomingLine}>
            <MaterialCommunityIcons name="map-marker" size={15} color={TO_COLOR} />
            <Text style={styles.upcomingText} numberOfLines={2}><Text style={styles.upcomingKey}>Điểm đến: </Text>{dropoff || '—'}</Text>
          </View>
        </View>
      </View>
      <View style={styles.upcomingMetrics}>
        <View style={styles.upcomingMetric}>
          <MaterialCommunityIcons name="seat-passenger" size={16} color={colors.textMuted} />
          <Text style={styles.upcomingMetricText}>{b.seatCount ?? 1} ghế</Text>
        </View>
        <Text style={styles.upcomingPrice}>{price}</Text>
      </View>
      <View style={styles.upcomingBottom}>
        <View style={[styles.upcomingBadge, { backgroundColor: meta.bg }]}>
          <MaterialCommunityIcons name={meta.icon} size={13} color={meta.fg} />
          <Text style={[styles.upcomingBadgeText, { color: meta.fg }]}>{meta.label}</Text>
        </View>
        <View style={styles.upcomingLink}>
          <Text style={styles.upcomingLinkText}>Xem chi tiết</Text>
          <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primaryAccent} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  upcomingCard: { marginTop: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.borderMuted, backgroundColor: colors.surfaceMuted },
  upcomingTop: { flexDirection: 'row', gap: 12 },
  upcomingTime: { width: 64, paddingVertical: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight },
  upcomingHour: { fontSize: 17, fontFamily: FONT[800], color: colors.primaryAccent },
  upcomingDate: { marginTop: 2, fontSize: 12, fontFamily: FONT[600], color: colors.textSecondary },
  upcomingLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  upcomingText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  upcomingKey: { fontFamily: FONT[700], color: colors.text },
  upcomingMetrics: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  upcomingMetric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  upcomingMetricText: { fontSize: 13, fontFamily: FONT[600], color: colors.textDark },
  upcomingPrice: { fontSize: 15, fontFamily: FONT[800], color: colors.success },
  upcomingBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  upcomingBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  upcomingBadgeText: { fontSize: 12, fontFamily: FONT[700] },
  upcomingLink: { flexDirection: 'row', alignItems: 'center' },
  upcomingLinkText: { fontSize: 13, fontFamily: FONT[700], color: colors.primaryAccent },
  container: { flex: 1, backgroundColor: colors.bg },
  hero: { minHeight: 240, padding: 18, paddingBottom: 56, justifyContent: 'flex-start' },
  heroOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.heroOverlay },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  brand: { fontFamily: FONT[700], fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.75)', letterSpacing: 2 },
  greeting: { fontFamily: FONT[600], marginTop: 8, fontSize: 14, fontWeight: '600', color: colors.textOnPrimary },
  heroAction: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  heroActionIcon: { color: 'white', fontSize: 16, fontWeight: '700' },
  heroAvatarWrap: {
    width: 40, height: 40, borderRadius: 20, overflow: 'hidden',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { fontFamily: FONT[700], marginTop: 28, fontSize: 25, fontWeight: '700', color: 'white', lineHeight: 28 },
  heroSubtitle: { fontFamily: FONT[400], marginTop: 4, fontSize: 13, color: 'rgba(255,255,255,0.82)' },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 82 },

  statsRow: { flexDirection: 'row', marginHorizontal: 14, marginTop: -26, marginBottom: 16, gap: 7, zIndex: 2 },
  statBox: { flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white', borderRadius: 9, ...shadow(2, 0.1, 8) },
  statIcon: { fontSize: 11, color: colors.primaryAccent, marginBottom: 2 },
  statIconAccent: { color: '#f2a900' },
  statValue: { fontSize: 17, fontWeight: '700', color: colors.text },
  statLabel: { marginTop: 4, fontSize: 10, color: colors.textMuted },

  panel: { marginHorizontal: 14, marginTop: -30, padding: 16, borderRadius: 16, backgroundColor: 'white', zIndex: 2, ...shadow(6, 0.1, 18) },
  panelSecond: { marginTop: 16 },
  panelTitle: { fontSize: 18, fontWeight: '700', color: colors.textDark },
  panelHeading: { marginBottom: 14 },
  panelHint: { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  selectRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginBottom: 8, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surfaceMuted },
  selectRowActive: { borderColor: colors.primary, backgroundColor: 'white' },
  pickerLabel: { marginBottom: 6, fontSize: 11, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.3 },
  pickerBox: { justifyContent: 'center', minHeight: 46, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surfaceMuted },
  dateRow: { marginTop: 4, marginBottom: 8 },
  iconBadge: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconBadgeFrom: { backgroundColor: colors.primaryFaintest },
  iconBadgeTo: { backgroundColor: '#fff1e8' },
  rowIcon: { width: 24, textAlign: 'center' },
  fieldCopy: { flex: 1, marginLeft: 8 },

  routeGap: { height: 8 },
  pairRow: { flexDirection: 'row', gap: 8 },
  pairItem: { flex: 1, minWidth: 0 },
  routeDividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  routeDividerIcon: { width: 26, height: 26, borderRadius: 13, marginHorizontal: 8, borderWidth: 1, borderColor: colors.borderMuted, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },

  dateShortcuts: { flexDirection: 'row', gap: 8, marginTop: 2, marginBottom: 14 },
  shortcut: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.borderMuted, backgroundColor: 'white' },
  shortcutActive: { borderColor: colors.primary, backgroundColor: colors.primaryFaintest },
  shortcutText: { fontSize: 12, color: colors.textMuted, fontWeight: '500' },
  shortcutTextActive: { color: colors.primaryAccent, fontWeight: '700' },

  searchError: { marginBottom: 12, padding: 10, borderWidth: 1, borderColor: '#fecaca', borderRadius: 10, backgroundColor: colors.dangerLightBg, color: colors.dangerText, fontSize: 13 },
  searchButton: { flexDirection: 'row', gap: 8, backgroundColor: colors.primary, paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  searchButtonBusy: { opacity: 0.7 },
  searchButtonText: { color: 'white', fontSize: 15, fontWeight: '700' },

  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refreshButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.primaryFaintest },
  refreshLink: { color: colors.primaryAccent, fontSize: 12, fontWeight: '700' },

  emptyState: { marginTop: 14, paddingVertical: 24, paddingHorizontal: 16, borderRadius: 14, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.borderLight, alignItems: 'center' },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryFaintest, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyStrong: { color: colors.textDark, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  emptySpan: { marginTop: 4, fontSize: 12, color: colors.textSubtle, textAlign: 'center' },

  tripCard: { padding: 14, borderWidth: 1, borderColor: colors.borderMuted, borderRadius: 14, backgroundColor: 'white', marginBottom: 10, ...shadow(2, 0.06, 8) },
  tripCardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tripRouteCol: { flex: 1, marginRight: 10 },
  tripStop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tripDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: 'white' },
  tripDotFrom: { borderColor: colors.primary },
  tripDotTo: { borderColor: TO_COLOR },
  tripRail: { width: 2, height: 12, marginLeft: 4, marginVertical: 2, backgroundColor: colors.borderMuted },
  tripRoute: { flex: 1, fontSize: 14, color: colors.textDark, fontWeight: '700' },
  tripPriceBox: { alignItems: 'flex-end' },
  tripPrice: { fontSize: 16, fontWeight: '700', color: colors.primaryDark },
  tripPriceUnit: { fontSize: 11, fontWeight: '500', color: colors.textSubtle },
  tripChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  tripChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.primaryFaintest },
  tripChipFull: { backgroundColor: colors.dangerBg },
  tripChipText: { fontSize: 12, fontWeight: '600', color: colors.textDark },
  tripFooter: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  driverAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primaryFaintest, alignItems: 'center', justifyContent: 'center' },
  driverName: { fontSize: 13, fontWeight: '600', color: colors.textDark },
  driverMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  driverRating: { fontSize: 12, color: colors.textSubtle },
  bookButton: { paddingVertical: 9, paddingHorizontal: 18, borderRadius: 10, backgroundColor: colors.primary },
  bookButtonText: { color: 'white', fontSize: 13, fontWeight: '700' },
});