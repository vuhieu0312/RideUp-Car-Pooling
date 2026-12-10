// App.web.js — Phiên bản web của App.js, KHÔNG import @stripe/stripe-react-native
// vì Stripe SDK có native-only modules (codegenNativeComponent) gây lỗi
// "Importing native-only module" khi Metro bundle cho web.
// Thanh toán thẻ trên web đã bị chặn ở hooks/usePayment.web.js.
//
// LƯU Ý: giữ cây provider GIỐNG App.js (trừ StripeProvider). Thêm provider mới
// vào App.js thì phải thêm cả ở đây, nếu không web sẽ crash (vd. useDialog).

import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { AuthProvider } from './src/auth/AuthContext';
import { paperTheme } from './src/theme';
import AppNavigator from './src/navigation/AppNavigator';
import { DialogProvider } from './src/components/AppDialog';
import RealtimeGate from './src/realtime/RealtimeGate';
import GlobalStyles from './GlobalStyles';

// Set document.title mặc định trên web — tránh tab "undefined" ở frame đầu
// trước khi React Navigation kịp set title cho screen hiện tại.
if (typeof document !== 'undefined') {
  document.title = 'RideUp';
}

// Font Be Vietnam Pro mặc định được áp dụng bởi src/components/Typography (Text / TextInput).
// Không dùng Text.defaultProps: React 19 đã bỏ defaultProps nên đoạn đó không còn tác dụng.

export default function App() {
  const [fontsLoaded] = useFonts({
    BeVietnamPro_400Regular: require('./assets/fonts/BeVietnamPro_400Regular.ttf'),
    BeVietnamPro_500Medium: require('./assets/fonts/BeVietnamPro_500Medium.ttf'),
    BeVietnamPro_600SemiBold: require('./assets/fonts/BeVietnamPro_600SemiBold.ttf'),
    BeVietnamPro_700Bold: require('./assets/fonts/BeVietnamPro_700Bold.ttf'),
    BeVietnamPro_800ExtraBold: require('./assets/fonts/BeVietnamPro_800ExtraBold.ttf'),
    BeVietnamPro_900Black: require('./assets/fonts/BeVietnamPro_900Black.ttf'),
  });

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <PaperProvider theme={paperTheme}>
        <AuthProvider>
          <RealtimeGate />
          <DialogProvider>
            <GlobalStyles />
            <NavigationContainer>
              <AppNavigator />
            </NavigationContainer>
          </DialogProvider>
          <StatusBar style="light" backgroundColor={paperTheme.colors.primary} />
        </AuthProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
