import { useCallback, useState } from 'react';
import { DeviceEventEmitter, FlatList, RefreshControl, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listMyConversations, listNotifications, markAllNotificationsRead, markNotificationRead } from '../api/api';
import { NOTIFICATIONS_CHANGED } from '../hooks/useUnreadNotifications';
import { useRealtimeRefresh } from '../realtime/useRealtime';
import { Text } from '../components/Typography';
import { colors, FONT, shadow } from '../theme';

const GOOD = { icon: 'check-circle-outline', color: '#16a34a' };
const BAD = { icon: 'close-circle-outline', color: '#dc2626' };
const INFO = { icon: 'information-outline', color: '#2563eb' };

const TYPE_STYLE = {
  BOOKING_REQUEST: { icon: 'account-plus-outline', color: '#2563eb' },
  BOOKING_CONFIRMED: GOOD,
  BOOKING_REJECTED: BAD,
  BOOKING_CANCELED: BAD,
  BOOKING_EXPIRED: { icon: 'clock-alert-outline', color: '#d97706' },
  BOOKING_COMPLETED: { icon: 'flag-checkered', color: '#16a34a' },
  PAYMENT_SUCCESS: GOOD,
  PAYMENT_FAILED: BAD,
  TRIP_STARTED: { icon: 'car-arrow-right', color: '#2563eb' },
  TRIP_CANCELED: BAD,
  TRIP_REMINDER: { icon: 'alarm', color: '#d97706' },
  REVIEW_RECEIVED: { icon: 'star-outline', color: '#d97706' },
  CHAT_MESSAGE: { icon: 'message-text-outline', color: '#0a9c5a' },
  DRIVER_APPROVED: GOOD,
  DRIVER_REJECTED: BAD,
  VEHICLE_APPROVED: GOOD,
  VEHICLE_REJECTED: BAD,
  SYSTEM: INFO,
};

function timeAgo(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Vừa xong';
  if (min < 60) return `${min} phút trước`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} giờ trước`;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

async function openChat(navigation, item) {
  try {
    const conversations = await listMyConversations();
    const conv = (conversations || []).find((c) => c.bookingId === item.bookingId);
    if (conv) {
      navigation.navigate('AllTripsTab', {
        screen: 'Chat',
        params: { conversationId: conv.conversationId, bookingId: conv.bookingId, name: conv.customerName },
      });
      return;
    }
  } catch { /* rơi về danh sách chuyến */ }
  navigation.navigate('AllTripsTab', { screen: 'AllTrips' });
}

function goToTarget(navigation, item) {
  switch (item.type) {
    case 'CHAT_MESSAGE':
      openChat(navigation, item);
      break;
    case 'BOOKING_REQUEST':
    case 'BOOKING_CANCELED':
      if (item.tripId) {
        navigation.navigate('AllTripsTab', { screen: 'Bookings', params: { tripId: item.tripId }, initial: false });
      } else {
        navigation.navigate('AllTripsTab', { screen: 'AllTrips' });
      }
      break;
    case 'VEHICLE_APPROVED':
    case 'VEHICLE_REJECTED':
      navigation.navigate('VehicleList');
      break;
    case 'TRIP_CANCELED':
      navigation.navigate('AllTripsTab', { screen: 'AllTrips' });
      break;
    default:
      break;
  }
}

export default function NotificationsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    listNotifications(0, 50)
      .then(setItems)
      .catch(() => {})
      .finally(() => { setLoading(false); setRefreshing(false); });
  }, []);

  useFocusEffect(load);
  useRealtimeRefresh(load, ['NOTIFICATION_CREATED']);

  async function open(item) {
    if (!item.read) {
      setItems((list) => list.map((x) => (x.id === item.id ? { ...x, read: true } : x)));
      try { await markNotificationRead(item.id); } catch { /* lần tải sau sẽ đồng bộ lại */ }
      DeviceEventEmitter.emit(NOTIFICATIONS_CHANGED);
    }
    goToTarget(navigation, item);
  }

  async function readAll() {
    setItems((list) => list.map((x) => ({ ...x, read: true })));
    try { await markAllNotificationsRead(); } catch { /* lần tải sau sẽ đồng bộ lại */ }
    DeviceEventEmitter.emit(NOTIFICATIONS_CHANGED);
  }

  const unread = items.filter((x) => !x.read).length;

  function renderItem({ item }) {
    const st = TYPE_STYLE[item.type] || INFO;
    return (
      <TouchableOpacity activeOpacity={0.75} onPress={() => open(item)} style={[styles.card, !item.read && styles.cardUnread]}>
        <View style={[styles.iconWrap, { backgroundColor: st.color + '1A' }]}>
          <MaterialCommunityIcons name={st.icon} size={20} color={st.color} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, !item.read && styles.titleUnread]} numberOfLines={2}>{item.title}</Text>
            <View style={styles.timeWrap}>
              {!item.read && <View style={styles.dot} />}
              <Text style={[styles.time, !item.read && styles.timeUnread]}>{timeAgo(item.createdAt)}</Text>
            </View>
          </View>
          <Text style={[styles.message, item.read && styles.messageRead]} numberOfLines={4}>{item.message}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Thông báo</Text>
          {unread > 0 && (
            <View style={styles.countPill}><Text style={styles.countText}>{unread}</Text></View>
          )}
        </View>
        <TouchableOpacity onPress={readAll} disabled={unread === 0} style={[styles.readAllBtn, unread === 0 && { opacity: 0.4 }]}>
          <MaterialCommunityIcons name="check-all" size={16} color={colors.primaryAccent} />
          <Text style={styles.readAll}>Đọc tất cả</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={items}
        keyExtractor={(x) => x.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 14, paddingBottom: 28, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListEmptyComponent={loading ? null : (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <MaterialCommunityIcons name="bell-sleep-outline" size={34} color={colors.primaryAccent} />
            </View>
            <Text style={styles.emptyText}>Chưa có thông báo nào</Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 14, backgroundColor: 'white',
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontFamily: FONT[800], fontSize: 22, color: colors.text },
  countPill: { minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  countText: { fontFamily: FONT[700], fontSize: 12, color: 'white' },
  readAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.primaryFaintest },
  readAll: { fontFamily: FONT[700], fontSize: 13, color: colors.primaryAccent },

  card: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: 'white',
    borderRadius: 16, padding: 14, marginBottom: 10, overflow: 'hidden',
    borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8),
  },
  cardUnread: { borderColor: '#d5ede1', ...shadow(4, 0.08, 12) },
  iconWrap: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontFamily: FONT[600], fontSize: 15, color: colors.textDark },
  titleUnread: { fontFamily: FONT[700], color: colors.text },
  timeWrap: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  time: { fontFamily: FONT[500], fontSize: 11, color: colors.textMuted },
  timeUnread: { fontFamily: FONT[700], color: colors.primaryAccent },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  message: { fontFamily: FONT[400], fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 19 },
  messageRead: { color: colors.textMuted },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primaryFaintest, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontFamily: FONT[600], fontSize: 14, marginTop: 12, color: colors.textMuted },
});
