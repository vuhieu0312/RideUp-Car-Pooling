import { useCallback, useState } from 'react';
import { ImageBackground, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from 'react-native-paper';
import AuthAvatarImage from '../components/AuthAvatarImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../auth/AuthContext';
import { getDriverProfile, getEarningsStats, getWalletSummary, listMyTrips, countPendingBookings, listProvinces, resolveMediaUrl } from '../api/api';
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
        countPendingBookings().catch(() => null),
        getWalletSummary().catch(() => null),
      ])
        .then(([t, p, profile, earnings, pending, walletSummary]) => {
          setTrips(t);
          setProvinces(p);
          setRating(Number(profile?.driverRating) > 0 ? Number(profile.driverRating).toFixed(1) : null);
          setTodayNet(earnings ? Number(earnings.todayNet || 0) : null);
          setPendingCount(pending ?? null);
          setWallet(walletSummary);
        })
        .finally(() => setLoading(false));
    }, [])
  );

  const overLimit = !!wallet && Number(wallet.debt) > Number(wallet.debtLimit || 0);
  const scheduled = trips.filter((t) => t.status === 'OPEN' || t.status === 'FULL');

  // initial: false để giữ AllTrips bên dưới cho nút quay lại
  const openTrip = (trip) => navigation.navigate('AllTripsTab', {
    screen: 'Bookings',
    params: { tripId: trip.id },
    initial: false,
  });
  const provinceName = (id) => provinces.find((p) => p.id === id)?.name || id || '?';
  const fmtTime = (iso) => (iso ? iso.replace('T', ' ').substring(0, 16) : '');

  const debt = Number(wallet?.debt || 0);
  const debtLimit = Number(wallet?.debtLimit || 0);
  const debtRatio = debtLimit > 0 ? Math.min(1, debt / debtLimit) : (debt > 0 ? 1 : 0);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ImageBackground source={{ uri: HERO_IMAGE }} style={[styles.hero, { paddingTop: insets.top + 18 }]} imageStyle={{ resizeMode: 'cover' }}>
          <View style={styles.heroOverlay} />
          <View style={styles.heroTop}>
            <View>
              <Logo size="sm" />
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
          <Stat icon="cash-multiple" color={colors.primaryAccent} value={todayNet == null ? '--' : shortMoney(todayNet)} label="Thu nhập ròng hôm nay" />
          <Stat icon="clock-outline" color="#e8590c" value={pendingCount ?? '--'} label="Yêu cầu đặt chỗ chờ duyệt" onPress={() => navigation.navigate('AllTripsTab')} />
          <Stat icon="star" color="#f2a900" value={rating ?? '--'} label="Đánh giá" />
        </View>

        {wallet && (
          <TouchableOpacity activeOpacity={0.85} style={[styles.walletCard, overLimit && styles.walletCardOver]} onPress={() => navigation.navigate('Payout')}>
            <View style={styles.walletHead}>
              <Text style={styles.walletTitle}>Ví & công nợ</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} style={{ marginLeft: 'auto' }} />
            </View>
            <View style={styles.walletRow}>
              <View style={styles.walletCell}>
                <Text style={styles.walletLabel}>Hoa hồng đang nợ</Text>
                <Text style={[styles.walletValue, overLimit && { color: '#b91c1c' }]}>{fmtMoney(wallet.debt)}</Text>
              </View>
              <View style={styles.walletDivider} />
              <View style={styles.walletCell}>
                <Text style={styles.walletLabel}>Hạn mức nợ</Text>
                <Text style={styles.walletValue}>{fmtMoney(wallet.debtLimit)}</Text>
              </View>
            </View>
            <View style={styles.debtTrack}>
              <View style={[styles.debtFill, { width: `${Math.round(debtRatio * 100)}%` }, debtRatio >= 0.8 && styles.debtFillWarn, overLimit && styles.debtFillOver]} />
            </View>
            {overLimit && <Text style={styles.walletWarn}>Đã vượt hạn mức nợ, bạn không thể tạo chuyến mới. Nạp tiền để tiếp tục.</Text>}
          </TouchableOpacity>
        )}

        <View style={styles.actions}>
          <TouchableOpacity style={styles.createButton} activeOpacity={0.85} onPress={() => navigation.navigate('TripCreate')}>
            <MaterialCommunityIcons name="plus" size={18} color="#fff" />
            <Text style={styles.createButtonText}>Tạo chuyến mới</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.allButton} activeOpacity={0.85} onPress={() => navigation.navigate('AllTripsTab')}>
            <Text style={styles.allButtonText}>Tất cả chuyến</Text>
          </TouchableOpacity>
        </View>

        <Section title="Chuyến đã lên lịch" count={scheduled.length}>
          {!loading && scheduled.length === 0 ? <TripEmpty text="Chưa có chuyến nào" /> :
            scheduled.map((trip) => <TripCard key={trip.id} trip={trip} fmtTime={fmtTime} provinceName={provinceName} onOpen={() => openTrip(trip)} />)}
        </Section>
      </ScrollView>
    </View>
  );
}

const fmtMoney = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n || 0)))} đ`;

function shortMoney(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}tr`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}

function Section({ title, count, children }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <View style={styles.countPill}><Text style={styles.countText}>{count}</Text></View>
      </View>
      {children}
    </View>
  );
}

function Stat({ icon, color, value, label, onPress }) {
  return (
    <TouchableOpacity activeOpacity={onPress ? 0.8 : 1} disabled={!onPress} onPress={onPress} style={styles.statBox}>
      <MaterialCommunityIcons name={icon} size={20} color={color} />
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

function TripCard({ trip, fmtTime, provinceName, onOpen }) {
  const booked = (trip.seatTotal || 0) - (trip.seatAvailable || 0);
  const full = trip.status === 'FULL';
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onOpen} style={styles.tripCard}>
      <View style={styles.tripTop}>
        <Text style={styles.tripStatus}>Đã lên lịch</Text>
        <View style={[styles.seatChip, full && styles.seatChipFull]}>
          <Text style={[styles.seatCount, full && { color: '#9a3412' }]}>{booked}/{trip.seatTotal || 0} ghế</Text>
        </View>
      </View>

      <View style={styles.routeBox}>
        <View style={styles.routeCol}>
          <View style={styles.stop}>
            <View style={[styles.dot, styles.dotFrom]} />
            <Text style={styles.routeText} numberOfLines={1}>{provinceName(trip.startProvinceId)}</Text>
          </View>
          <View style={styles.rail} />
          <View style={styles.stop}>
            <View style={[styles.dot, styles.dotTo]} />
            <Text style={styles.routeText} numberOfLines={1}>{provinceName(trip.endProvinceId)}</Text>
          </View>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color="#b5c4bf" />
      </View>

      <View style={styles.timeRow}>
        <MaterialCommunityIcons name="clock-outline" size={14} color={colors.primaryAccent} />
        <Text style={styles.tripTime}>{fmtTime(trip.departureTime)}</Text>
      </View>

      <View style={styles.tripFooter}>
        <View style={styles.passengerRow}>
          <Text style={styles.passengers}>{booked} hành khách</Text>
        </View>
        <Text style={[styles.revenue, booked === 0 && styles.emptyRevenue]}>{booked > 0 ? `${new Intl.NumberFormat('vi-VN').format(trip.priceVnd * booked)}đ` : '0đ'}</Text>
      </View>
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
  hero: { minHeight: 240, padding: 18, paddingBottom: 56, justifyContent: 'flex-start', overflow: 'hidden' },
  heroOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.heroOverlay },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  greeting: { fontFamily: FONT[600], marginTop: 8, fontSize: 14, fontWeight: '600', color: colors.textOnPrimary },
  heroTitle: { fontFamily: FONT[700], marginTop: 28, fontSize: 25, fontWeight: '700', color: 'white', lineHeight: 30 },
  heroSubtitle: { fontFamily: FONT[400], marginTop: 4, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 82 },
  heroAvatarWrap: {
    width: 40, height: 40, borderRadius: 20, overflow: 'hidden',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center',
  },

  statsRow: { flexDirection: 'row', marginHorizontal: 14, marginTop: -40, marginBottom: 14, gap: 8, zIndex: 2 },
  statBox: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 14, paddingBottom: 12, paddingHorizontal: 4, backgroundColor: 'white', borderRadius: 16, ...shadow(6, 0.1, 16) },
  statValue: { fontFamily: FONT[800], fontSize: 19, color: colors.text, marginTop: 4 },
  statLabel: { marginTop: 2, fontSize: 11, lineHeight: 14, color: colors.textMuted, textAlign: 'center' },

  walletCard: { marginHorizontal: 14, marginBottom: 4, padding: 16, borderRadius: 16, backgroundColor: 'white', borderWidth: 1, borderColor: 'transparent', ...shadow(4, 0.08, 14) },
  walletCardOver: { borderColor: '#fecaca', backgroundColor: '#fffafa' },
  walletHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  walletTitle: { fontFamily: FONT[700], fontSize: 15, color: colors.textDark },
  walletRow: { flexDirection: 'row', alignItems: 'center' },
  walletCell: { flex: 1 },
  walletDivider: { width: 1, alignSelf: 'stretch', marginHorizontal: 14, backgroundColor: colors.border },
  walletLabel: { fontSize: 12, color: colors.textMuted },
  walletValue: { fontFamily: FONT[800], fontSize: 17, color: colors.text, marginTop: 4 },
  debtTrack: { height: 6, marginTop: 14, borderRadius: 3, backgroundColor: '#edf3f1', overflow: 'hidden' },
  debtFill: { height: '100%', borderRadius: 3, backgroundColor: colors.primary },
  debtFillWarn: { backgroundColor: '#f59e0b' },
  debtFillOver: { backgroundColor: '#dc2626' },
  walletWarn: { fontSize: 12, color: '#b91c1c', marginTop: 10 },

  actions: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 16 },
  createButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 13, borderRadius: 14, backgroundColor: colors.primary, ...shadow(4, 0.25, 10, colors.primary) },
  createButtonText: { fontFamily: FONT[700], color: '#fff', fontSize: 14 },
  allButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderWidth: 1, borderColor: colors.borderMuted, borderRadius: 14, backgroundColor: 'white' },
  allButtonText: { fontFamily: FONT[700], color: colors.primaryAccent, fontSize: 14 },

  section: { marginTop: 24, marginHorizontal: 14 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionTitle: { ...typography.section, fontSize: 18, lineHeight: 22, color: colors.textDark },
  countPill: { minWidth: 24, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.primaryFaintest, alignItems: 'center' },
  countText: { fontFamily: FONT[700], fontSize: 12, color: colors.primaryAccent },

  tripCard: { marginBottom: 10, padding: 14, borderWidth: 1, borderColor: '#dfece6', borderRadius: 16, backgroundColor: '#fff', ...shadow(3, 0.07, 10) },
  tripTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  tripStatus: { fontFamily: FONT[700], paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#eaf9f1', color: '#078d50', fontSize: 11, overflow: 'hidden' },
  seatChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 999, backgroundColor: '#f3f7f5' },
  seatChipFull: { backgroundColor: '#ffedd5' },
  seatCount: { fontFamily: FONT[600], color: colors.textDark, fontSize: 12 },
  routeBox: { flexDirection: 'row', alignItems: 'center' },
  routeCol: { flex: 1 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 11, height: 11, borderRadius: 6, borderWidth: 2.5, backgroundColor: 'white' },
  dotFrom: { borderColor: colors.primary },
  dotTo: { borderColor: '#e8590c' },
  rail: { width: 2, height: 14, marginLeft: 4.5, marginVertical: 2, backgroundColor: '#dfece6' },
  routeText: { ...typography.bodyStrong, fontSize: 14, lineHeight: 19, flex: 1, color: '#26473e' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  tripTime: { ...typography.label, fontSize: 12, lineHeight: 16, color: colors.textDark },
  tripFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#edf3f1' },
  passengerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  passengers: { ...typography.label, fontSize: 12, lineHeight: 16, color: '#527067' },
  revenue: { fontFamily: FONT[800], fontSize: 15, color: '#16a34a' },
  emptyRevenue: { color: '#9ca3af' },

  empty: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5eeeb' },
  emptyText: { ...typography.body, fontSize: 13, color: '#9ca3af' },
});
