import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StripeProvider } from '@stripe/stripe-react-native';
import { useFonts } from 'expo-font';
import { AuthProvider } from './src/auth/AuthContext';
import { paperTheme } from './src/theme';
import AppNavigator from './src/navigation/AppNavigator';
import { DialogProvider } from './src/components/AppDialog';
import RealtimeGate from './src/realtime/RealtimeGate';
import GlobalStyles from './GlobalStyles';

// tránh tab web hiện "undefined" ở frame đầu
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.title = 'RideUp';
}

// React 19 bỏ defaultProps nên font Be Vietnam Pro áp qua components/Typography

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
    <StripeProvider publishableKey={process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY}>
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
    </StripeProvider>
  );
}
