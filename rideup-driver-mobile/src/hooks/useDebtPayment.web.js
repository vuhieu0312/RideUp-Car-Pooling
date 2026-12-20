import { useCallback } from 'react';
import { useDialog } from '../components/AppDialog';

// Web không có Stripe PaymentSheet, nên chỉ báo cần dùng app để trả nợ
export function useDebtPayment() {
  const dialog = useDialog();

  const payDebt = useCallback(async () => {
    dialog.alert('Chưa hỗ trợ trên web', 'Vui lòng dùng ứng dụng RideUp (Tài xế) trên điện thoại để thanh toán nợ.');
    return { success: false };
  }, [dialog]);

  return { payDebt, loading: false };
}
