import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  confirmWalletDeposit, getPayoutSummary, getWalletSummary, startPayoutOnboarding,
} from '../api/api';
import { useWalletDeposit } from '../hooks/useWalletDeposit';
import { colors, FONT, shadow } from '../theme';
import { Text } from '../components/Typography';
import { useDialog } from '../components/AppDialog';

const fmtVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n || 0)))} đ`;
const pad = (n) => String(n).padStart(2, '0');
const fmtDateTime = (s) => {
  if (!s) return '—';
  const d = new Date(s);
  return `${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

const WALLET_TYPE_LABEL = {
  DEPOSIT: () => 'Nạp tiền',
  COMMISSION: (t) => `Hoa hồng tiền mặt ${t.bookingCode || ''}`,
  DEBT_OFFSET: (t) => `Trừ nợ từ chuyến ${t.bookingCode || ''}`,
};

export default function PayoutScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dialog = useDialog();
  const [data, setData] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [snack, setSnack] = useState('');
  const openedStripe = useRef(false);
  const depositSession = useRef(null);
  const { deposit, loading: depositing } = useWalletDeposit();

  const load = useCallback(async (quiet) => {
    if (!quiet) setLoading(true);
    try {
      const [summary, walletData] = await Promise.all([
        getPayoutSummary(),
        getWalletSummary().catch(() => null),
      ]);
      setData(summary);
      if (walletData) setWallet(walletData);
    } catch (e) {
      setSnack(e.response?.data?.message || 'Không tải được thông tin ví');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      if (depositSession.current) {
        const sessionId = depositSession.current;
        depositSession.current = null;
        confirmWalletDeposit(sessionId)
          .then((w) => { setWallet(w); setSnack('Đã cập nhật ví hoa hồng'); })
          .catch(() => setSnack('Chưa ghi nhận được giao dịch nạp tiền, kéo xuống để tải lại'))
          .finally(() => load(true));
      } else if (openedStripe.current) {
        openedStripe.current = false;
        load(true);
      }
    });
    return () => sub.remove();
  }, [load]);

  async function onSetup() {
    setBusy(true);
    try {
      const { url } = await startPayoutOnboarding();
      openedStripe.current = true;
      await Linking.openURL(url);
    } catch (e) {
      setSnack(e.response?.data?.message || 'Không mở được trang thiết lập');
    } finally {
      setBusy(false);
    }
  }

  async function onDeposit() {
    const result = await deposit();
    if (result.sessionId) {
      depositSession.current = result.sessionId;
    }
    if (result.success) {
      if (result.wallet) setWallet(result.wallet);
      setSnack('Đã cập nhật ví hoa hồng');
      load(true);
    }
  }

  const overLimit = !!wallet && Number(wallet.debt) > Number(wallet.debtLimit || 0);
  const ready = data && data.hasAccount && data.detailsSubmitted;
  const walletColors = overLimit ? ['#ef4444', '#b91c1c', '#7f1d1d'] : Number(wallet?.debt) > 0 ? ['#f59e0b', '#d97706', '#92400e'] : ['#0a9c5a', '#0b6e4f', '#0f3d33'];
  const meterPct = !wallet ? 0 : Number(wallet.debtLimit) > 0 ? Math.min(100, (Number(wallet.debt) / Number(wallet.debtLimit)) * 100) : Number(wallet.debt) > 0 ? 100 : 0;

  const debt = Number(wallet?.debt || 0);

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Ví & công nợ</Text>
        <TouchableOpacity style={styles.statsBtn} onPress={() => navigation.navigate('Earnings')}>
          <Text style={styles.statsText}>Thống kê</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} />}
      >
        {wallet && (
          <>
            <LinearGradient colors={walletColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
              <Text style={styles.heroLabel}>Số dư ví hoa hồng</Text>
              <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>{fmtVnd(wallet.balance)}</Text>
              <Text style={styles.heroSub}>Chuyến thu tiền mặt bị trừ {wallet.feePercent}% hoa hồng vào ví này</Text>

              <View style={styles.meter}>
                <View style={[styles.meterFill, { width: `${meterPct}%` }]} />
              </View>
              <View style={styles.meterLabels}>
                <Text style={styles.meterText}>Đang nợ {fmtVnd(wallet.debt)}</Text>
                <Text style={styles.meterText}>Hạn mức {fmtVnd(wallet.debtLimit)}</Text>
              </View>
            </LinearGradient>

            {overLimit && (
              <View style={styles.alert}>
                <Text style={styles.alertText}>
                  Hoa hồng đang nợ đã vượt hạn mức nên bạn không thể tạo chuyến, bắt đầu chuyến hay duyệt yêu cầu đặt chỗ mới. Hãy nạp tiền để tiếp tục.
                </Text>
              </View>
            )}

            {debt > 0 && (
              <TouchableOpacity
                style={[styles.depositBtn, (busy || depositing || !wallet.depositEnabled) && { opacity: 0.5 }]}
                activeOpacity={0.85}
                onPress={onDeposit}
                disabled={busy || depositing || !wallet.depositEnabled}
              >
                {depositing && <ActivityIndicator size="small" color="#fff" />}
                <Text style={styles.depositText}>Thanh toán nợ {fmtVnd(Math.ceil(debt))}</Text>
              </TouchableOpacity>
            )}

            {(wallet.transactions || []).length > 0 && (
              <>
                <Text style={styles.section}>Giao dịch gần đây</Text>
                <View style={styles.listCard}>
                  {wallet.transactions.slice(0, 5).map((t, idx, arr) => {
                    const negative = Number(t.amount) < 0;
                    return (
                      <View key={t.id} style={[styles.listRow, idx < arr.length - 1 && styles.listBorder]}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>{WALLET_TYPE_LABEL[t.type]?.(t) || t.type}</Text>
                          <Text style={styles.sub}>{fmtDateTime(t.createdAt)}</Text>
                        </View>
                        <Text style={[styles.amount, { color: negative ? '#dc2626' : '#059669' }]}>
                          {Number(t.amount) > 0 ? '+' : ''}{fmtVnd(t.amount)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </>
            )}
          </>
        )}

        {loading && !data ? (
          <Text style={styles.loading}>Đang tải...</Text>
        ) : !data ? null : !data.configured ? (
          <View style={styles.card}>
            <Text style={styles.cardText}>Hệ thống chưa cấu hình thanh toán Stripe.</Text>
          </View>
        ) : (
          <>
            {!ready ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Thiết lập tài khoản nhận tiền</Text>
                <Text style={[styles.sub, { marginTop: 4, lineHeight: 19 }]}>
                  {data.hasAccount
                    ? 'Bạn chưa hoàn tất thiết lập trên Stripe. Bấm tiếp tục để điền nốt thông tin và thêm thẻ / ngân hàng.'
                    : 'Thêm thẻ hoặc tài khoản ngân hàng trên trang bảo mật của Stripe để nhận tiền cước thanh toán qua thẻ.'}
                </Text>
                <TouchableOpacity style={[styles.primaryBtn, busy && { opacity: 0.6 }]} activeOpacity={0.85} onPress={onSetup} disabled={busy}>
                  {busy && <ActivityIndicator size="small" color="#fff" />}
                  <Text style={styles.primaryText}>{data.hasAccount ? 'Tiếp tục thiết lập' : 'Thiết lập ngay'}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <TouchableOpacity style={[styles.card, styles.linkRow]} activeOpacity={0.7} onPress={onSetup} disabled={busy}>
                  <Text style={styles.linkText}>Quản lý thẻ / ngân hàng</Text>
                  {busy
                    ? <ActivityIndicator size="small" color={colors.primaryAccent} />
                    : <MaterialCommunityIcons name="chevron-right" size={22} color="#b5c4bf" />}
                </TouchableOpacity>

                {data.waitingTransfers > 0 && (
                  <View style={styles.notice}>
                    <Text style={styles.noticeText}>
                      Có {data.waitingTransfers} chuyến đang chờ chuyển tiền vào ví, kéo xuống để tải lại.
                    </Text>
                  </View>
                )}
              </>
            )}

            <Text style={styles.section}>Thu nhập từ chuyến đi (phí nền tảng {data.feePercent}%)</Text>
            {(data.earnings || []).length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.sub}>Chưa có khoản nào được chuyển. Khoản chuyển xuất hiện khi chuyến hoàn thành và khách thanh toán qua Stripe.</Text>
              </View>
            ) : (
              <View style={styles.listCard}>
                {data.earnings.map((e, i, arr) => (
                  <View key={i} style={[styles.listRow, i < arr.length - 1 && styles.listBorder]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowTitle}>{e.bookingCode}</Text>
                      <Text style={styles.sub}>{fmtDateTime(e.paidAt)}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.amount, { color: '#059669' }]}>
                        +{fmtVnd(Number(e.fare) - Number(e.platformFee) - Number(e.debtDeducted || 0))}
                      </Text>
                      <Text style={styles.sub}>
                        Cước {fmtVnd(e.fare)} · phí {fmtVnd(e.platformFee)}
                        {Number(e.debtDeducted) > 0 ? ` · trừ nợ ${fmtVnd(e.debtDeducted)}` : ''}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <Snackbar visible={!!snack} onDismiss={() => setSnack('')} duration={3500}>
        {snack}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 12, backgroundColor: colors.bg },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', ...shadow(2, 0.06, 6) },
  title: { flex: 1, fontFamily: FONT[800], fontSize: 20, color: colors.text },
  statsBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.primaryFaintest },
  statsText: { fontFamily: FONT[700], fontSize: 13, color: colors.primaryAccent },

  hero: { borderRadius: 20, padding: 20, marginBottom: 12, ...shadow(8, 0.16, 16) },
  heroLabel: { fontFamily: FONT[600], color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  heroValue: { fontFamily: FONT[800], color: '#fff', fontSize: 34, marginTop: 6 },
  heroSub: { color: 'rgba(255,255,255,0.78)', fontSize: 12, marginTop: 2, marginBottom: 18 },
  meter: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' },
  meterFill: { height: 6, borderRadius: 3, backgroundColor: '#fff' },
  meterLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  meterText: { fontFamily: FONT[600], color: 'rgba(255,255,255,0.92)', fontSize: 12 },

  alert: { backgroundColor: '#fee2e2', borderRadius: 14, padding: 12, marginBottom: 12 },
  alertText: { color: '#991b1b', fontSize: 13, lineHeight: 19 },
  depositBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 14, marginBottom: 14, backgroundColor: '#dc2626', ...shadow(4, 0.2, 10, '#dc2626') },
  depositText: { fontFamily: FONT[700], fontSize: 15, color: 'white' },

  section: { fontFamily: FONT[700], fontSize: 15, color: colors.textDark, marginTop: 8, marginBottom: 10, marginHorizontal: 2 },
  card: { padding: 16, marginBottom: 12, borderRadius: 16, backgroundColor: 'white', borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8) },
  cardTitle: { fontFamily: FONT[700], fontSize: 16, color: colors.text },
  cardText: { fontSize: 14, color: colors.textDark },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  linkText: { fontFamily: FONT[600], fontSize: 15, color: colors.textDark },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.primary },
  primaryText: { fontFamily: FONT[700], fontSize: 14, color: 'white' },
  notice: { backgroundColor: '#fef3c7', padding: 12, borderRadius: 14, marginBottom: 12 },
  noticeText: { color: '#92400e', fontSize: 13, lineHeight: 19 },

  listCard: { marginBottom: 12, paddingHorizontal: 16, borderRadius: 16, backgroundColor: 'white', borderWidth: 1, borderColor: '#edf3f1', ...shadow(2, 0.05, 8) },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13 },
  listBorder: { borderBottomWidth: 1, borderBottomColor: '#f0f4f2' },
  rowTitle: { fontFamily: FONT[700], fontSize: 14, color: colors.text },
  amount: { fontFamily: FONT[700], fontSize: 15 },
  sub: { color: colors.textSubtle, fontSize: 12, marginTop: 2 },
  loading: { textAlign: 'center', padding: 24, color: colors.textSubtle },
});
