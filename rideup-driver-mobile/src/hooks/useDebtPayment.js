import { useCallback, useState } from 'react';
import * as Linking from 'expo-linking';
import { useStripe } from '@stripe/stripe-react-native';
import { confirmDebtPayment, startDebtPaymentIntent } from '../api/api';
import { useDialog } from '../components/AppDialog';

export function useDebtPayment() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const dialog = useDialog();
  const [loading, setLoading] = useState(false);

  const payDebt = useCallback(async () => {
    if (loading) return { success: false };
    setLoading(true);
    try {
      const { clientSecret, paymentIntentId } = await startDebtPaymentIntent();
      const { error: initError } = await initPaymentSheet({
        merchantDisplayName: 'RideUp',
        paymentIntentClientSecret: clientSecret,
        returnURL: Linking.createURL('stripe-redirect'),
        defaultBillingDetails: { address: { country: 'VN' } },
      });
      if (initError) {
        if (initError.code !== 'Canceled') {
          dialog.alert('Không thể thanh toán nợ', 'Vui lòng thử lại sau.');
        }
        return { success: false };
      }

      const { error: presentError } = await presentPaymentSheet();
      if (presentError) {
        if (presentError.code === 'Canceled') {
          return { success: false, canceled: true };
        }
        dialog.alert('Thanh toán nợ không thành công', presentError.message || 'Vui lòng kiểm tra lại thẻ và thử lại.');
        return { success: false };
      }

      try {
        const summary = await confirmDebtPayment(paymentIntentId);
        return { success: true, summary };
      } catch (confirmErr) {
        dialog.alert('Đang xử lý thanh toán', 'Giao dịch của bạn đang được xác nhận, kéo xuống để tải lại.');
        return { success: false, pending: true };
      }
    } catch (err) {
      dialog.alert('Không thể thanh toán nợ', err?.response?.data?.message || 'Đã có lỗi xảy ra. Vui lòng thử lại.');
      return { success: false };
    } finally {
      setLoading(false);
    }
  }, [loading, initPaymentSheet, presentPaymentSheet, dialog]);

  return { payDebt, loading };
}
