import { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getEarningsStats } from '../api/api';
import { colors, FONT, shadow } from '../theme';
import { Text } from '../components/Typography';

const num = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n || 0)));
const vnd = (n) => `${num(n)} đ`;
const short = (n) => {
  const v = Number(n || 0);
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}tr`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return `${v}`;
};

function BarChart({ data }) {
  const max = Math.max(1, ...data.map((b) => Number(b.net)));
  const ref = useRef(null);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} ref={ref} onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })}>
      <View style={styles.chart}>
        {data.map((b, i) => {
          const h = Math.max(2, (Number(b.net) / max) * 110);
          return (
            <View key={i} style={styles.barCol}>
              <Text style={styles.barVal} numberOfLines={1}>{Number(b.net) > 0 ? short(b.net) : ''}</Text>
              <View style={[styles.bar, { height: h, opacity: Number(b.net) > 0 ? 1 : 0.25 }]} />
              <Text style={styles.barLabel} numberOfLines={1}>{String(b.label).replace(/\/20(\d\d)$/, '/$1')}</Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

export default function EarningsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mode, setMode] = useState('daily');
  const [snack, setSnack] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await getEarningsStats());
    } catch (e) {
      setSnack(e.response?.data?.message || 'Không tải được thống kê');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const list = data ? (mode === 'daily' ? data.daily : data.monthly) : [];
  const rows = [...list].reverse().filter((b) => b.bookings > 0);

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Thống kê thu nhập</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        {loading && !data ? (
          <Text style={styles.loading}>Đang tải...</Text>
        ) : !data ? null : (
          <>
            <LinearGradient colors={['#0a9c5a', '#0b6e4f', '#0f3d33']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
              <Text style={styles.heroLabel}>Tổng thu nhập ròng</Text>
              <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>{vnd(data.totalNet)}</Text>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>{data.trips} chuyến hoàn thành</Text>
              </View>
            </LinearGradient>

            <View style={styles.grid}>
              <View style={styles.miniCard}>
                <Text style={styles.sub}>Hôm nay</Text>
                <Text style={styles.num} numberOfLines={1} adjustsFontSizeToFit>{vnd(data.todayNet)}</Text>
              </View>
              <View style={styles.miniCard}>
                <Text style={styles.sub}>Tháng này</Text>
                <Text style={styles.num} numberOfLines={1} adjustsFontSizeToFit>{vnd(data.monthNet)}</Text>
              </View>
            </View>

            <Text style={styles.section}>Cơ cấu thu nhập</Text>
            <View style={styles.card}>
              <View style={styles.row}><Text style={styles.rowLabel}>Doanh thu (cước)</Text><Text style={styles.rowValue}>{vnd(data.totalGross)}</Text></View>
              <View style={styles.row}><Text style={styles.rowLabel}>Phí nền tảng ({data.feePercent}%)</Text><Text style={[styles.rowValue, { color: '#dc2626' }]}>-{vnd(data.totalFee)}</Text></View>
              <View style={[styles.row, styles.rowTotal]}><Text style={[styles.rowLabel, styles.bold]}>Thu nhập ròng</Text><Text style={[styles.rowValue, styles.totalValue]}>{vnd(data.totalNet)}</Text></View>
              <View style={styles.split}>
                <View style={styles.splitItem}>
                  <Text style={styles.sub}>Nhận qua Stripe (vào ví)</Text>
                  <Text style={styles.splitValue}>{vnd(data.stripeNet)}</Text>
                </View>
                <View style={styles.splitDivider} />
                <View style={styles.splitItem}>
                  <Text style={styles.sub}>Thu tiền mặt trực tiếp</Text>
                  <Text style={styles.splitValue}>{vnd(data.cashNet)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.tabs}>
              {[['daily', '30 ngày'], ['monthly', '6 tháng']].map(([k, label]) => (
                <TouchableOpacity key={k} onPress={() => setMode(k)} style={[styles.tab, mode === k && styles.tabOn]}>
                  <Text style={[styles.tabText, mode === k && styles.tabTextOn]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={[styles.card, { paddingHorizontal: 8 }]}>
              <BarChart data={list} />
            </View>

            <Text style={styles.section}>Chi tiết</Text>
            {rows.length === 0 ? (
              <View style={styles.card}><Text style={styles.sub}>Chưa có chuyến hoàn thành trong khoảng này.</Text></View>
            ) : (
              <View style={[styles.card, { paddingVertical: 0 }]}>
                {rows.map((b, i) => (
                  <View key={i} style={[styles.line, i < rows.length - 1 && styles.lineBorder]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.lineTitle}>{b.label}</Text>
                      <Text style={styles.sub}>{b.bookings} yêu cầu đặt chỗ · cước {vnd(b.gross)}</Text>
                    </View>
                    <Text style={styles.lineAmount}>+{vnd(b.net)}</Text>
                  </View>
                ))}
              </View>
            )}
            <Text style={styles.footnote}>Thống kê tính theo ngày khởi hành của chuyến.</Text>
          </>
        )}
      </ScrollView>
      <Snackbar visible={!!snack} onDismiss={() => setSnack('')} duration={3500}>{snack}</Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 12, backgroundColor: colors.bg },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', ...shadow(2, 0.06, 6) },
  title: { flex: 1, fontFamily: FONT[800], fontSize: 20, color: colors.text },
  loading: { textAlign: 'center', padding: 24, color: colors.textSubtle },

  hero: { borderRadius: 20, padding: 20, marginBottom: 12, ...shadow(8, 0.16, 16) },
  heroLabel: { fontFamily: FONT[600], color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  heroValue: { fontFamily: FONT[800], color: '#fff', fontSize: 36, marginTop: 6, marginBottom: 14 },
  heroPill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  heroPillText: { fontFamily: FONT[700], color: '#fff', fontSize: 12 },

  grid: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  miniCard: { flex: 1, backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8) },
  num: { fontFamily: FONT[800], fontSize: 18, marginTop: 4, color: colors.text },
  sub: { color: colors.textSubtle, fontSize: 12 },

  section: { fontFamily: FONT[700], fontSize: 15, color: colors.textDark, marginTop: 16, marginBottom: 10, marginHorizontal: 2 },
  card: { padding: 16, marginBottom: 12, borderRadius: 16, backgroundColor: 'white', borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8) },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, gap: 12 },
  rowTotal: { marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#e3ece8' },
  rowLabel: { flex: 1, color: colors.textDark, fontSize: 14 },
  rowValue: { fontFamily: FONT[700], fontSize: 14, color: colors.text, textAlign: 'right' },
  totalValue: { fontFamily: FONT[800], fontSize: 16, color: '#059669' },
  bold: { fontFamily: FONT[700] },
  split: { flexDirection: 'row', marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#f5f9f7' },
  splitItem: { flex: 1 },
  splitDivider: { width: 1, marginHorizontal: 12, backgroundColor: '#e1ebe7' },
  splitValue: { fontFamily: FONT[700], fontSize: 15, color: colors.text, marginTop: 4 },

  tabs: { flexDirection: 'row', padding: 4, marginTop: 6, marginBottom: 10, borderRadius: 14, backgroundColor: '#eaf0ed' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
  tabOn: { backgroundColor: 'white', ...shadow(1, 0.08, 4) },
  tabText: { fontFamily: FONT[600], fontSize: 13, color: colors.textMuted },
  tabTextOn: { fontFamily: FONT[700], color: colors.primaryAccent },

  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 170, gap: 6, paddingTop: 8 },
  barCol: { width: 52, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 22, backgroundColor: colors.primary, borderRadius: 6 },
  barVal: { fontFamily: FONT[600], fontSize: 10, color: colors.textSubtle, marginBottom: 3 },
  barLabel: { fontSize: 10, color: colors.textSubtle, marginTop: 4 },

  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13, gap: 10 },
  lineBorder: { borderBottomWidth: 1, borderBottomColor: '#f0f4f2' },
  lineTitle: { fontFamily: FONT[700], fontSize: 14, color: colors.text },
  lineAmount: { fontFamily: FONT[700], fontSize: 15, color: '#059669' },
  footnote: { fontSize: 12, color: colors.textSubtle, marginTop: 4, marginHorizontal: 2 },
});
