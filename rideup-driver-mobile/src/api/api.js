import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { DeviceEventEmitter, Platform } from 'react-native';

// tự lấy base URL: web → localhost, native → IP LAN từ hostUri, cuối cùng là env/extra
const DEV_PORT = 8080;

function resolveBaseUrl() {
  if (typeof window !== 'undefined' && typeof window.document !== 'undefined') {
    return `http://${window.location.hostname || 'localhost'}:${DEV_PORT}/api`;
  }
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:${DEV_PORT}/api`;
    }
  }
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  const extra = Constants.expoConfig?.extra?.apiUrl;
  if (extra && extra !== `http://localhost:${DEV_PORT}/api`) {
    return extra;
  }
  return `http://localhost:${DEV_PORT}/api`;
}

const baseURL = resolveBaseUrl();

export const resolveMediaUrl = (path) => {
  if (!path) return null;
  return /^https?:\/\//.test(path) ? path : `${baseURL}${path}`;
};
export const isPublicMediaUrl = (url) => !!url && !url.startsWith(baseURL);

const api = axios.create({ baseURL, timeout: 30000 });

if (__DEV__) console.log('[API] baseURL =', baseURL);

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.metadata = { start: Date.now() };
  if (__DEV__) console.log('[API] →', config.method?.toUpperCase(), config.url);
  return config;
});

// nhiều request cùng 401 thì dùng chung 1 lần refresh (refresh token xoay vòng, chỉ dùng được 1 lần)
let refreshing = null;

async function refreshAccessToken() {
  const refreshToken = await AsyncStorage.getItem('refreshToken');
  if (!refreshToken) throw new Error('Không có refresh token');
  // axios trần để không đi qua interceptor của api
  const res = await axios.post(`${baseURL}/auth/refresh-token`, { refreshToken }, { timeout: 30000 });
  const data = res.data.data;
  await AsyncStorage.multiSet([
    ['accessToken', data.accessToken],
    ['refreshToken', data.refreshToken],
  ]);
  return data.accessToken;
}

api.interceptors.response.use(
  (response) => {
    if (__DEV__) console.log('[API] ✓', response.config.method?.toUpperCase(), response.config.url, '→', response.status,
      `${Date.now() - (response.config.metadata?.start ?? Date.now())}ms`);
    return response;
  },
  async (error) => {
    if (__DEV__) console.log('[API] ✗', error.config?.method?.toUpperCase(), error.config?.url,
      '→', error.response?.status || error.message,
      `${Date.now() - (error.config?.metadata?.start ?? Date.now())}ms`);
    const original = error.config;
    const isAuthCall = original?.url?.includes('/auth/');
    if (error.response?.status === 401 && original && !original._retried && !isAuthCall) {
      // access token hết hạn thì đổi bằng refresh token rồi gọi lại
      original._retried = true;
      try {
        refreshing = refreshing || refreshAccessToken().finally(() => { refreshing = null; });
        const newToken = await refreshing;
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      } catch {
        // refresh cũng hỏng thì đăng xuất
      }
    }
    if (error.response?.status === 401) {
      await AsyncStorage.multiRemove(['accessToken', 'refreshToken', 'user']);
      DeviceEventEmitter.emit('rideup-auth-expired');
    }
    return Promise.reject(error);
  }
);

export const getWsUrl = () => `${baseURL.replace(/^http/, 'ws')}/ws`;

// token còn dưới 30s coi như sắp hết hạn
function isTokenExpiring(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = part + '='.repeat((4 - (part.length % 4)) % 4);
    const { exp } = JSON.parse(atob(padded));
    return !exp || exp * 1000 - Date.now() < 30000;
  } catch {
    return false;
  }
}

// WebSocket không đi qua interceptor 401 nên phải tự refresh token trước khi kết nối
export async function getFreshAccessToken() {
  const token = await AsyncStorage.getItem('accessToken');
  if (!token) return null;
  if (!isTokenExpiring(token)) return token;
  try {
    refreshing = refreshing || refreshAccessToken().finally(() => { refreshing = null; });
    return await refreshing;
  } catch {
    return null;
  }
}

export default api;

export const login = (email, password) =>
  api.post('/auth/authentication', { email, password }).then((r) => r.data.data);

const appendFile = async (fd, key, file, fallbackName = `${key}.jpg`) => {
  const name = file.name || file.fileName || fallbackName;
  const type = file.type || file.mimeType || 'image/jpeg';
  if (Platform.OS === 'web') {
    const blob = await (await fetch(file.uri)).blob();
    fd.append(key, new File([blob], name, { type: blob.type || type }));
  } else {
    fd.append(key, { uri: file.uri, name, type });
  }
};

const appendFields = (fd, form) => {
  Object.entries(form).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== '') fd.append(k, String(v));
  });
};

const appendFiles = async (fd, files) => {
  for (const [k, f] of Object.entries(files)) {
    if (f?.uri) await appendFile(fd, k, f);
  }
};

const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

export const registerDriver = async (form, files) => {
  const fd = new FormData();
  appendFields(fd, form);
  await appendFiles(fd, files);
  return api.post('/driver/register', fd, multipart).then((r) => r.data.data);
};

export const getDriverProfile = () =>
  api.get('/driver/me').then((r) => r.data.data);

export const getDriverStatus = () =>
  api.get('/driver/status').then((r) => r.data.data);

export const listProvinces = () =>
  api.get('/locations/provinces').then((r) => r.data.data);

export const listWards = (provinceId) =>
  api.get('/locations/wards', { params: { provinceId } }).then((r) => r.data.data);

export const createTrip = (form) =>
  api.post('/trips', form).then((r) => r.data);

export const listMyTrips = () =>
  api.get('/trips/mine').then((r) => r.data.data);

export const startTrip = (tripId) =>
  api.post(`/trips/${tripId}/start`).then((r) => r.data);

export const completeTrip = (tripId) =>
  api.post(`/trips/${tripId}/complete`).then((r) => r.data);

export const cancelTrip = (tripId, reason) =>
  api.post(`/trips/${tripId}/cancel`, null, { params: { reason } }).then((r) => r.data);

export const listDriverBookings = (tripId) =>
  api.get('/driver/bookings', { params: { tripId } }).then((r) => r.data.data);

export const createReport = async ({ evidence, ...fields }) => {
  const fd = new FormData();
  appendFields(fd, fields);
  await appendFile(fd, 'evidence', evidence, 'evidence.jpg');
  return api.post('/reports', fd, multipart).then((r) => r.data);
};

export const listSubmittedComplaints = () =>
  api.get('/reports/mine/submitted').then((r) => r.data.data);

export const listReceivedComplaints = () =>
  api.get('/reports/mine/received').then((r) => r.data.data);

export const listMyConversations = () =>
  api.get('/driver/conversations').then((r) => r.data.data);

export const getConversationMessages = (conversationId) =>
  api.get(`/messages/${conversationId}`, { params: { page: 0, size: 100 } }).then((r) => r.data.content || []);

export const confirmBooking = (bookingId) =>
  api.post(`/driver/bookings/${bookingId}/confirm`).then((r) => r.data);

export const rejectBooking = (bookingId, reason) =>
  api.post(`/driver/bookings/${bookingId}/reject`, null, { params: { reason } }).then((r) => r.data);

export const confirmCashReceived = (bookingId) =>
  api.post(`/driver/bookings/${bookingId}/confirm-cash`).then((r) => r.data);

export const registerVehicle = async (form, files) => {
  const fd = new FormData();
  appendFields(fd, form);
  await appendFiles(fd, files);
  return api.post('/driver/vehicles', fd, multipart).then((r) => r.data);
};

export const resubmitVehicle = async (vehicleId, form, files) => {
  const fd = new FormData();
  appendFields(fd, form);
  await appendFiles(fd, files);
  return api.put(`/driver/vehicles/${vehicleId}`, fd, multipart).then((r) => r.data);
};

export const resubmitDriverProfile = async (form, files) => {
  const fd = new FormData();
  appendFields(fd, form);
  await appendFiles(fd, files);
  return api.put('/driver/profile', fd, multipart).then((r) => r.data);
};

export const deactivateVehicle = (vehicleId) =>
  api.put(`/driver/vehicles/${vehicleId}/deactivate`).then((r) => r.data);

export const reuseVehicle = (vehicleId) =>
  api.put(`/driver/vehicles/${vehicleId}/reuse`).then((r) => r.data);

export const listMyVehicles = () =>
  api.get('/driver/vehicles').then((r) => r.data.data);

export const getMyProfile = () =>
  api.get('/users/me').then((r) => r.data.data);

export const updateMyProfile = (body) =>
  api.patch('/users/me', body).then((r) => r.data.data);

export const changePassword = (body) =>
  api.post('/users/me/change-password', body).then((r) => r.data);

export const uploadAvatar = async (file) => {
  const fd = new FormData();
  await appendFile(fd, 'avatar', file, 'avatar.jpg');
  return api
    .post('/users/me/avatar', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data.data);
};
export const getPayoutSummary = () =>
  api.get('/driver/payout/summary').then((r) => r.data.data);

export const startPayoutOnboarding = () =>
  api.post('/driver/payout/onboarding').then((r) => r.data.data);


export const getDebtSummary = () =>
  api.get('/driver/debt').then((r) => r.data.data);

export const startDebtPayment = () =>
  api.post('/driver/debt/pay').then((r) => r.data.data);

export const startDebtPaymentIntent = () =>
  api.post('/driver/debt/pay-intent').then((r) => r.data.data);

export const confirmDebtPayment = (reference) =>
  api.post('/driver/debt/pay/confirm', null, { params: { reference } }).then((r) => r.data.data);

export const countPendingBookings = () =>
  api.get('/driver/bookings/pending-count').then((r) => r.data.data);

export const getEarningsStats = () =>
  api.get('/driver/payout/stats').then((r) => r.data.data);


export const listNotifications = (page = 0, size = 30) =>
  api.get('/notifications', { params: { page, size } }).then((r) => r.data.data);

export const getUnreadNotificationCount = () =>
  api.get('/notifications/unread-count').then((r) => r.data.data);

export const markNotificationRead = (id) =>
  api.post(`/notifications/${id}/read`).then((r) => r.data);

export const markAllNotificationsRead = () =>
  api.post('/notifications/read-all').then((r) => r.data);
