import { useCallback, useState } from 'react';
import { ImageBackground, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from 'react-native-paper';
import AuthAvatarImage from '../components/AuthAvatarImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../auth/AuthContext';
import { getDriverProfile, getEarningsStats, getWalletSummary, listMyTrips, listPendingBookings, listProvinces, resolveMediaUrl } from '../api/api';
import { colors, FONT, HERO_IMAGE, shadow, typography } from '../theme';
import { Text } from '../components/Typography';
import Logo from '../components/Logo';

export default function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [trips, setTrips] = useState([]);
  const [provinces, setProvinces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(null);
  const [todayNet, setTodayNet] = useState(null);
  const [pendingCount, setPendingCount] = useState(null);
  const [wallet, setWallet] = useState(null);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      Promise.all([
        listMyTrips().catch(() => []),
        listProvinces().catch(() => []),
        getDriverProfile().catch(() => null),
        getEarningsStats().catch(() => null),
        listPendingBookings().catch(() => null),
        getWalletSummary().catch(() => null),
      ])
        .then(([t, p, profile, earnings, pending, walletSummary]) => {
          setTrips(t);
          setProvinces(p);
          setRating(Number(profile?.driverRating) > 0 ? Number(profile.driverRating).toFixed(1) : null);
          setTodayNet(earnings ? Number(earnings.todayNet || 0) : null);
          setPendingCount(pending ? pending.length : null);
          setWallet(walletSummary);
        })
        .finally(() => setLoading(false));
    }, [])
  );

  const overLimit = !!wallet && Number(wallet.debt) > Number(wallet.debtLimit || 0);
  const running = trips.filter((t) => t.status === 'STARTED');
  const scheduled = trips.filter((t) => t.status === 'OPEN' || t.status === 'FULL');

  // initial: false để giữ AllTrips bên dưới cho nút quay lại
  const openTrip = (trip) => navigation.navigate('AllTripsTab', {
    screen: 'Bookings',
    params: { tripId: trip.id },
    initial: false,
  });
  const provinceName = (id) => provinces.find((p) => p.id === id)?.name || id || '?';
  const fmtTime = (iso) => (iso ? iso.replace('T', ' ').substring(0, 16) : '');

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <ImageBackground source={{ uri: HERO_IMAGE }} style={[styles.hero, { paddingTop: insets.top + 18 }]} imageStyle={{ resizeMode: 'cover' }}>
          <View style={styles.heroOverlay} />
          <View style={styles.heroTop}>
            <View>
              <Logo size="sm" tag="TÀI XẾ" />
              <Text style={styles.greeting}>Xin chào, {user?.fullName || 'tài xế'}</Text>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('AccountTab', { screen: 'Account' })}
              accessibilityLabel="Mở tài khoản"
            >
              {renderHeroAvatar(user)}
            </TouchableOpacity>
          </View>
          <Text style={styles.heroTitle}>Sẵn sàng chở khách?</Text>
          <Text style={styles.heroSubtitle}>Tạo chuyến và nhận khách đi cùng đường.</Text>
          <LinearGradient pointerEvents="none" colors={['rgba(247,250,249,0)', colors.bg]} style={styles.heroFade} />
        </ImageBackground>

        <View style={styles.statsRow}>
          <Stat icon="cash-multiple" value={todayNet == null ? '--' : shortMoney(todayNet)} label="Thu nhập ròng hôm nay" />
          <Stat icon="clock-outline" value={pendingCount ?? '--'} label="Yêu cầu đặt chỗ chờ duyệt" onPress={() => navigation.navigate('AllTripsTab')} />
          <Stat icon="star-outline" value={rating ?? '--'} label="Đánh giá" accent />
        </View>

        {wallet && (
          <TouchableOpacity activeOpacity={0.85} style={[styles.walletCard, overLimit && styles.walletCardOver]} onPress={() => navigation.navigate('Payout')}>
            <View style={styles.walletHead}>
              <MaterialCommunityIcons name="wallet-outline" size={18} color={overLimit ? '#b91c1c' : colors.primaryAccent} />
              <Text style={styles.walletTitle}>Ví & công nợ</Text>
              <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textMuted} style={{ marginLeft: 'auto' }} />
            </View>
            <View style={styles.walletRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.walletLabel}>Hoa hồng đang nợ</Text>
                <Text style={[styles.walletValue, overLimit && { color: '#b91c1c' }]}>{fmtMoney(wallet.debt)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.walletLabel}>Hạn mức nợ</Text>
                <Text style={styles.walletValue}>{fmtMoney(wallet.debtLimit)}</Text>
              </View>
            </View>
            {overLimit && <Text style={styles.walletWarn}>Đã vượt hạn mức nợ, bạn không thể tạo chuyến mới. Nạp tiền để tiếp tục.</Text>}
          </TouchableOpacity>
        )}

        <View style={styles.actions}>
          <TouchableOpacity style={styles.createButton} onPress={() => navigation.navigate('TripCreate')}>
            <MaterialCommunityIcons name="plus" size={17} color="#fff" />
            <Text style={styles.createButtonText}>Tạo chuyến mới</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.allButton} onPress={() => navigation.navigate('AllTripsTab')}>
            <MaterialCommunityIcons name="format-list-bulleted" size={16} color={colors.primaryAccent} />
            <Text style={styles.allButtonText}>Tất cả chuyến</Text>
          </TouchableOpacity>
        </View>

        <Section title={`Chuyến đang thực hiện (${running.length})`}>
          {!loading && running.length === 0 ? <TripEmpty text="Không có chuyến đang chạy" /> :
            running.map((trip) => <TripCard key={trip.id} trip={trip} fmtTime={fmtTime} provinceName={provinceName} running onOpen={() => openTrip(trip)} />)}
        </Section>

        <Section title={`Chuyến đã lên lịch (${scheduled.length})`}>
          {!loading && scheduled.length === 0 ? <TripEmpty text="Chưa có chuyến nào" /> :
            scheduled.map((trip) => <TripCard key={trip.id} trip={trip} fmtTime={fmtTime} provinceName={provinceName} onOpen={() => openTrip(trip)} />)}
        </Section>
      </ScrollView>
    </View>
  );
}

const fmtMoney = (n) => `${Math.round(Number(n || 0)).toLocaleString('en-US')} ₫`;

function shortMoney(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}tr`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Stat({ icon, value, label, accent, onPress }) {
  return (
    <TouchableOpacity activeOpacity={onPress ? 0.8 : 1} disabled={!onPress} onPress={onPress} style={styles.statBox}>
      <MaterialCommunityIcons name={icon} size={14} color={accent ? '#f2a900' : colors.primaryAccent} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={2}>{label}</Text>
    </TouchableOpacity>
  );
}

function TripEmpty({ text }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function TripCard({ trip, fmtTime, provinceName, running, onOpen }) {
  const booked = (trip.seatTotal || 0) - (trip.seatAvailable || 0);
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onOpen} style={[styles.tripCard, running && styles.runningCard]}>
      <View style={styles.tripTop}>
        <Text style={styles.tripStatus}>{running ? 'Đang chạy' : 'Đã lên lịch'}</Text>
        <Text style={styles.seatCount}>{booked}/{trip.seatTotal || 0} ghế</Text>
      </View>
      <View style={styles.route}>
        <MaterialCommunityIcons name="map-marker" size={15} color={colors.primary} />
        <Text style={styles.routeText}>{provinceName(trip.startProvinceId)}</Text>
        <MaterialCommunityIcons name="arrow-right" size={15} color={colors.primary} />
        <Text style={styles.routeText}>{provinceName(trip.endProvinceId)}</Text>
      </View>
      <View style={styles.timeRow}>
        <MaterialCommunityIcons name="clock-outline" size={14} color="#84958f" />
        <Text style={styles.tripTime}>{fmtTime(trip.departureTime)}</Text>
      </View>
      {running ? (
        <TouchableOpacity style={styles.detailButton} onPress={onOpen}>
          <Text style={styles.detailButtonText}>Xem chi tiết</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.tripFooter}>
          <View style={styles.passengerRow}>
            <MaterialCommunityIcons name="account-group-outline" size={14} color="#527067" />
            <Text style={styles.passengers}>{booked} hành khách</Text>
          </View>
          <Text style={[styles.revenue, booked === 0 && styles.emptyRevenue]}>{booked > 0 ? `${new Intl.NumberFormat('vi-VN').format(trip.priceVnd * booked)}đ` : '0đ'}</Text>
        </View>
      )}
    </TouchableOpacity>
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: 76 },
  hero: { minHeight: 240, padding: 18, paddingBottom: 36, justifyContent: 'flex-start', overflow: 'hidden' },
  heroOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.heroOverlay },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  brand: { fontFamily: FONT[800], fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.75)', letterSpacing: 2 },
  greeting: { fontFamily: FONT[600], marginTop: 8, fontSize: 14, fontWeight: '600', color: colors.textOnPrimary },
  greetingEmoji: { fontSize: 16 },
  heroTitle: { fontFamily: FONT[700], marginTop: 28, fontSize: 25, fontWeight: '700', color: 'white', lineHeight: 28 },
  heroSubtitle: { fontFamily: FONT[400], marginTop: 4, fontSize: 11, color: 'rgba(255,255,255,0.82)' },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 82 },
  logout: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)' },
  heroAvatarWrap: {
    width: 40, height: 40, borderRadius: 20, overflow: 'hidden',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center',
  },

  statsRow: { flexDirection: 'row', marginHorizontal: 14, marginTop: -26, marginBottom: 16, gap: 7, zIndex: 2 },
  statBox: { flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white', borderRadius: 9, ...shadow(2, 0.1, 8) },
  statValue: { fontFamily: FONT[700], fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 2 },
  statLabel: { marginTop: 2, fontSize: 9, color: colors.textMuted, textAlign: 'center', paddingHorizontal: 4 },

  walletCard: { marginHorizontal: 20, marginBottom: 16, padding: 14, borderRadius: 12, backgroundColor: 'white', ...shadow(2, 0.08, 8) },
  walletCardOver: { borderWidth: 1, borderColor: '#fecaca' },
  walletHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  walletTitle: { fontFamily: FONT[700], fontSize: 14, color: colors.textDark },
  walletRow: { flexDirection: 'row', gap: 12 },
  walletLabel: { fontSize: 11, color: colors.textMuted },
  walletValue: { fontFamily: FONT[700], fontSize: 16, color: colors.text, marginTop: 2 },
  walletWarn: { fontSize: 12, color: '#b91c1c', marginTop: 10 },
  actions: { flexDirection: 'row', gap: 8, padding: 20, paddingBottom: 0 },
  createButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 22, backgroundColor: colors.primary },
  createButtonText: { fontFamily: FONT[600], color: '#fff', fontSize: 13, fontWeight: '600' },
  allButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderWidth: 1, borderColor: '#9aa9a4', borderRadius: 22, backgroundColor: 'transparent' },
  allButtonText: { fontFamily: FONT[600], color: colors.primaryAccent, fontSize: 13, fontWeight: '600' },
  section: { marginTop: 20, marginHorizontal: 16 },
  sectionTitle: { ...typography.section, marginBottom: 12, color: colors.textDark },
  tripCard: { marginBottom: 9, padding: 12, borderWidth: 1, borderColor: '#dfece6', borderRadius: 10, backgroundColor: '#fff', ...shadow(2, 0.07, 7) },
  runningCard: { borderColor: '#a7dfc0', backgroundColor: '#fbfffd' },
  tripTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  tripStatus: { fontFamily: FONT[700], paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, backgroundColor: '#eaf9f1', color: '#078d50', fontSize: 10, fontWeight: '700' },
  seatCount: { color: '#6b7280', fontSize: 12 },
  route: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeText: { ...typography.bodyStrong, color: '#26473e' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  tripTime: { ...typography.label, color: '#84958f' },
  detailButton: { alignItems: 'center', marginTop: 10, padding: 8, borderRadius: 6, backgroundColor: '#16a34a' },
  detailButtonText: { color: '#fff', fontWeight: '600' },
  tripFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  passengerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  passengers: { ...typography.label, color: '#527067' },
  revenue: { ...typography.bodyStrong, color: '#16a34a' },
  emptyRevenue: { color: '#9ca3af' },
  empty: { alignItems: 'center', padding: 20, borderRadius: 8, backgroundColor: '#fff' },
  emptyText: { ...typography.body, color: '#9ca3af' },
});