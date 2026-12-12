import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import { startDebtPayment } from '../api/api';
import { useDialog } from '../components/AppDialog';

export function useDebtPayment() {
  const dialog = useDialog();
  const [loading, setLoading] = useState(false);

  const payDebt = useCallback(async () => {
    setLoading(true);
    try {
      const { url, sessionId } = await startDebtPayment();
      await Linking.openURL(url);
      return { success: false, redirected: true, sessionId };
    } catch (err) {
      dialog.alert('Không thể thanh toán nợ', err?.response?.data?.message || 'Không mở được trang thanh toán');
      return { success: false };
    } finally {
      setLoading(false);
    }
  }, [dialog]);

  return { payDebt, loading };
}
