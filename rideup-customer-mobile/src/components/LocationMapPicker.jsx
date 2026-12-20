import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getWardById } from '../api/api';
import MapSection from './MapSection';
import { colors } from '../theme';
import { Text, TextInput } from './Typography';

const DEFAULT_COORD = { latitude: 16.047079, longitude: 108.20623 };

const WARD_RADIUS_KM = 40;
const PROVINCE_RADIUS_KM = 80;
const FETCH_TIMEOUT_MS = 5000;

function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isValid(lat, lng) {
  return (
    Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 &&
    (lat !== 0 || lng !== 0)
  );
}

function iconForOsm(osmValue, type) {
  switch (osmValue) {
    case 'school':
    case 'university':
    case 'college':
      return 'school-outline';
    case 'hospital':
    case 'clinic':
    case 'pharmacy':
      return 'hospital-box-outline';
    case 'restaurant':
    case 'cafe':
    case 'fast_food':
    case 'food':
      return 'silverware-fork-knife';
    case 'bank':
      return 'credit-card-outline';
    case 'place':
      return 'city-variant-outline';
    default:
      return type === 'street' ? 'navigation-variant-outline' : 'pin-outline';
  }
}

// fetch trần không có timeout, server public như photon.komoot.io có thể treo nên mỗi call có timeout riêng
async function fetchWithTimeout(url, ms = FETCH_TIMEOUT_MS, extraOptions = {}) {
  // signal của caller (huỷ khi user gõ tiếp) được nối vào ctrl.signal chứ không gán thẳng
  const { signal: callerSignal, ...restOptions } = extraOptions;
  const ctrl = new AbortController();
  const timeoutId = setTimeout(() => ctrl.abort(), ms);
  const onCallerAbort = () => ctrl.abort();
  if (callerSignal) callerSignal.addEventListener('abort', onCallerAbort);
  try {
    return await fetch(url, { ...restOptions, signal: ctrl.signal });
  } finally {
    clearTimeout(timeoutId);
    if (callerSignal) callerSignal.removeEventListener('abort', onCallerAbort);
  }
}

// reverse geocode timeout ngắn hơn vì user đang đợi sau khi ghim
const REVERSE_TIMEOUT_MS = 4000;

// Nominatim bắt buộc có User-Agent, không thì có thể bị chặn
const NOMINATIM_HEADERS = { 'User-Agent': 'RideUpApp/1.0 (student project)' };

// Nominatim chỉ cho 1 request/giây, vượt thì 429 nên xếp hàng cách nhau ≥ 1.1s
let nominatimNextSlot = 0;
async function nominatimGate(signal) {
  const now = Date.now();
  const wait = Math.max(0, nominatimNextSlot - now);
  nominatimNextSlot = Math.max(now, nominatimNextSlot) + 1100;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  if (signal?.aborted) throw new Error('aborted');
}

// chỉ cache kết quả thành công
const reverseCache = new Map();
const forwardCache = new Map();
function cacheSet(map, key, value, max = 100) {
  if (map.size >= max) map.delete(map.keys().next().value);
  map.set(key, value);
}

// mỗi nguồn trả chuỗi địa chỉ, không có gì dùng được thì throw
async function reverseGeocodePhoton(lat, lng) {
  const res = await fetchWithTimeout(`https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}`, REVERSE_TIMEOUT_MS);
  if (!res.ok) throw new Error('photon not ok');
  const data = await res.json();
  const props = data.features?.[0]?.properties;
  const streetLine = [props?.housenumber, props?.street].filter(Boolean).join(' ');
  const parts = [streetLine || props?.name, props?.district, props?.city, props?.country].filter(Boolean);
  if (parts.length === 0) throw new Error('photon empty');
  return [...new Set(parts)].join(', ');
}

async function reverseGeocodeNominatim(lat, lng) {
  await nominatimGate();
  const res = await fetchWithTimeout(
    `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=jsonv2&addressdetails=1&accept-language=vi`,
    REVERSE_TIMEOUT_MS,
    { headers: NOMINATIM_HEADERS },
  );
  if (!res.ok) throw new Error('nominatim not ok');
  const data = await res.json();
  const a = data.address;
  if (!a) throw new Error('nominatim empty');
  const road = a.road || a.pedestrian || a.footway || a.residential;
  const streetLine = [a.house_number, road].filter(Boolean).join(' ');
  const parts = [
    streetLine,
    a.suburb || a.quarter || a.neighbourhood || a.hamlet,
    a.city_district || a.district || a.county,
    a.city || a.town || a.village,
  ].filter(Boolean);
  if (parts.length === 0) throw new Error('nominatim empty');
  return [...new Set(parts)].join(', ');
}

async function reverseGeocodeBigDataCloud(lat, lng) {
  const res = await fetchWithTimeout(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=vi`,
    REVERSE_TIMEOUT_MS,
  );
  if (!res.ok) throw new Error('bigdatacloud not ok');
  const data = await res.json();
  const parts = [data.locality, data.city, data.principalSubdivision, data.countryName].filter(Boolean);
  if (parts.length === 0) throw new Error('bigdatacloud empty');
  return [...new Set(parts)].join(', ');
}

const VIETMAP_API_KEY = process.env.EXPO_PUBLIC_VIETMAP_API_KEY || '';

async function reverseGeocodeVietmap(lat, lng) {
  const res = await fetchWithTimeout(
    `https://maps.vietmap.vn/api/reverse/v4?apikey=${VIETMAP_API_KEY}&lat=${lat}&lng=${lng}&display_type=2`,
    REVERSE_TIMEOUT_MS,
  );
  if (!res.ok) throw new Error('vietmap not ok');
  const data = await res.json();
  const address = Array.isArray(data) ? data[0]?.display : null;
  if (!address) throw new Error('vietmap empty');
  return address;
}

async function reverseGeocode(lat, lng) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (reverseCache.has(key)) return reverseCache.get(key);

  if (VIETMAP_API_KEY) {
    try {
      const vietmapAddress = await reverseGeocodeVietmap(lat, lng);
      cacheSet(reverseCache, key, vietmapAddress);
      return vietmapAddress;
    } catch (e) {}
  }

  // gọi song song 3 nguồn, Nominatim về là dùng ngay, không đợi nguồn chậm nhất
  const address = await new Promise((resolve) => {
    let best = '';
    let pending = 3;
    let graceOver = false;
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(best); } };
    const score = (s) => (s ? s.split(',').length : 0);
    const consider = (addr) => {
      if (addr && score(addr) > score(best)) best = addr;
      if (graceOver && best) finish();
    };
    const settle = () => { pending -= 1; if (pending === 0) finish(); };
    reverseGeocodeNominatim(lat, lng)
      .then((addr) => { consider(addr); if (addr) finish(); })
      .catch(() => {})
      .finally(settle);
    [reverseGeocodePhoton, reverseGeocodeBigDataCloud].forEach((fn) => {
      fn(lat, lng).then(consider).catch(() => {}).finally(settle);
    });
    setTimeout(() => { graceOver = true; if (best) finish(); }, 1500);
  });
  if (address) cacheSet(reverseCache, key, address);
  return address;
}

// eslint-disable-next-line no-unused-vars
async function reverseGeocodeAllSettled(lat, lng) {
  const results = await Promise.allSettled([
    reverseGeocodeNominatim(lat, lng),
    reverseGeocodePhoton(lat, lng),
    reverseGeocodeBigDataCloud(lat, lng),
  ]);
  const candidates = results
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);
  if (candidates.length === 0) return '';
  // chọn chuỗi nhiều phần (dấu phẩy) hơn vì chi tiết hơn
  candidates.sort((a, b) => b.split(',').length - a.split(',').length);
  return candidates[0];
}

async function forwardGeocodePhoton(q, biasLat, biasLng, signal) {
  const params = new URLSearchParams({ q, limit: '12' });
  if (Number.isFinite(biasLat) && Number.isFinite(biasLng)) {
    params.set('lat', String(biasLat));
    params.set('lon', String(biasLng));
  }
  const url = `https://photon.komoot.io/api/?${params.toString()}`;
  const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS, { signal });
  if (!res.ok) throw new Error(`photon ${res.status}`);
  const data = await res.json();
  const features = data?.features || [];
  const results = [];
  for (const f of features) {
    const [lng, lat] = f.geometry?.coordinates || [];
    if (!isValid(lat, lng)) continue;
    const p = f.properties || {};
    const primary = p.name || p.street || p.locality || '—';
    const secondaryParts = [p.street && p.name ? p.street : null, p.suburb || p.district, p.city, p.country]
      .filter(Boolean)
      .filter((v, i, a) => a.indexOf(v) === i);
    results.push({
      lat, lng, primary, secondary: secondaryParts.join(', '),
      type: p.type, osmValue: p.osm_value,
    });
  }
  return results;
}

async function forwardGeocodeNominatim(q, biasLat, biasLng, signal) {
  const params = new URLSearchParams({
    q, format: 'jsonv2', addressdetails: '1', limit: '10',
    countrycodes: 'vn', 'accept-language': 'vi',
  });
  if (Number.isFinite(biasLat) && Number.isFinite(biasLng)) {
    params.set('viewbox', `${biasLng - 2},${biasLat + 2},${biasLng + 2},${biasLat - 2}`);
  }
  const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
  await nominatimGate(signal);
  const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS, { signal, headers: NOMINATIM_HEADERS });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  const data = await res.json();
  const results = [];
  for (const item of data || []) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!isValid(lat, lng)) continue;
    const a = item.address || {};
    const road = a.road || a.pedestrian || a.footway || a.residential;
    const streetLine = [a.house_number, road].filter(Boolean).join(' ');
    const primary = item.name || streetLine || a.amenity || (item.display_name || '').split(',')[0] || '—';
    const secondaryParts = [
      streetLine && streetLine !== primary ? streetLine : null,
      a.suburb || a.quarter || a.neighbourhood,
      a.city_district || a.district,
      a.city || a.town || a.village,
    ].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i);
    results.push({
      lat, lng, primary, secondary: secondaryParts.join(', '),
      type: item.type, osmValue: item.class,
    });
  }
  return results;
}

const QUERY_ABBREVIATIONS = {
  thcs: 'truong trung hoc co so',
  thpt: 'truong trung hoc pho thong',
  ubnd: 'uy ban nhan dan',
  bv: 'benh vien',
  dh: 'dai hoc',
};

function normalizeVi(text) {
  return (text || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function queryTokens(q) {
  return normalizeVi(q)
    .split(' ')
    .flatMap((t) => (QUERY_ABBREVIATIONS[t] ? QUERY_ABBREVIATIONS[t].split(' ') : [t]))
    .filter(Boolean);
}

function relevanceScore(tokens, phrase, item) {
  const name = normalizeVi(item.primary);
  const rest = normalizeVi(item.secondary);
  let score = 0;
  for (const t of tokens) {
    if (name.includes(t)) score += 2;
    else if (rest.includes(t)) score += 1;
  }
  if (phrase && name.includes(phrase)) score += 100;
  return score;
}

async function forwardGeocodeVietmap(q, provinceLat, provinceLng, wardLat, wardLng, signal) {
  const focusLat = Number.isFinite(wardLat) ? wardLat : provinceLat;
  const focusLng = Number.isFinite(wardLng) ? wardLng : provinceLng;
  const params = new URLSearchParams({ apikey: VIETMAP_API_KEY, text: q, display_type: '2' });
  if (Number.isFinite(focusLat) && Number.isFinite(focusLng)) params.set('focus', `${focusLat},${focusLng}`);
  if (Number.isFinite(provinceLat) && Number.isFinite(provinceLng)) {
    params.set('circle_center', `${provinceLat},${provinceLng}`);
    params.set('circle_radius', String(PROVINCE_RADIUS_KM * 1000));
  }
  const res = await fetchWithTimeout(
    `https://maps.vietmap.vn/api/autocomplete/v4?${params.toString()}`,
    FETCH_TIMEOUT_MS,
    { signal },
  );
  if (!res.ok) throw new Error(`vietmap ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('vietmap invalid');
  const hasFocus = params.has('focus');
  const tokens = queryTokens(q);
  const phrase = tokens.join(' ');
  const mapped = data
    .filter((item) => item.ref_id)
    .map((item) => {
      const distanceToWardKm = hasFocus && Number.isFinite(item.distance) ? item.distance : null;
      return {
        refId: item.ref_id,
        primary: item.name || item.display || '—',
        secondary: item.name ? item.address || '' : '',
        fullAddress: item.display || [item.name, item.address].filter(Boolean).join(', '),
        distanceToWardKm,
        inWard: distanceToWardKm === null || distanceToWardKm <= WARD_RADIUS_KM,
      };
    });
  return mapped
    .map((item, index) => ({ item, index, score: relevanceScore(tokens, phrase, item) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ item }) => item);
}

async function placeVietmap(refId) {
  const res = await fetchWithTimeout(
    `https://maps.vietmap.vn/api/place/v4?apikey=${VIETMAP_API_KEY}&refid=${encodeURIComponent(refId)}`,
    FETCH_TIMEOUT_MS,
  );
  if (!res.ok) throw new Error('vietmap place not ok');
  const data = await res.json();
  if (!isValid(data?.lat, data?.lng)) throw new Error('vietmap place empty');
  return { lat: data.lat, lng: data.lng, address: data.display };
}

async function forwardGeocode(query, provinceLat, provinceLng, wardLat, wardLng, signal) {
  const q = (query || '').trim();
  if (q.length < 3) return { results: [], failed: false };
  const cacheKey = [q.toLowerCase(), provinceLat, provinceLng, wardLat, wardLng]
    .map((v) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(3) : v)).join('|');
  if (forwardCache.has(cacheKey)) return { results: forwardCache.get(cacheKey), failed: false };
  const biasLat = Number.isFinite(provinceLat) ? provinceLat : wardLat;
  const biasLng = Number.isFinite(provinceLng) ? provinceLng : wardLng;

  if (VIETMAP_API_KEY) {
    try {
      const vietmapResults = await forwardGeocodeVietmap(q, provinceLat, provinceLng, wardLat, wardLng, signal);
      if (signal?.aborted) return { results: [], failed: false };
      if (vietmapResults.length > 0) {
        cacheSet(forwardCache, cacheKey, vietmapResults);
        return { results: vietmapResults, failed: false };
      }
    } catch (e) {
      if (signal?.aborted) return { results: [], failed: false };
    }
  }

  // gọi song song 2 nguồn, nguồn nào lỗi thì bỏ qua
  const settled = await Promise.allSettled([
    forwardGeocodePhoton(q, biasLat, biasLng, signal),
    forwardGeocodeNominatim(q, biasLat, biasLng, signal),
  ]);
  const raw = settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (signal?.aborted) return { results: [], failed: false };
  // cả 2 nguồn lỗi thì báo lỗi kết nối, không báo "không tìm thấy"
  const failed = settled.every((r) => r.status === 'rejected');

  // bỏ trùng theo toạ độ làm tròn 4 chữ số
  const seen = new Set();
  const results = [];
  for (const r of raw) {
    const { lat, lng } = r;
    if (!isValid(lat, lng)) continue;
    // chỉ giữ kết quả trong tỉnh
    if (Number.isFinite(provinceLat) && Number.isFinite(provinceLng)) {
      const distToProv = haversine(provinceLat, provinceLng, lat, lng) / 1000;
      if (distToProv > PROVINCE_RADIUS_KM) continue;
    }
    const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const distanceToWardKm = (Number.isFinite(wardLat) && Number.isFinite(wardLng))
      ? haversine(wardLat, wardLng, lat, lng) / 1000
      : null;
    const inWard = distanceToWardKm !== null && distanceToWardKm <= WARD_RADIUS_KM;
    results.push({ ...r, distanceToWardKm, inWard });
  }
  // trong ward trước, ngoài ward sau
  results.sort((a, b) => {
    if (a.inWard && !b.inWard) return -1;
    if (!a.inWard && b.inWard) return 1;
    return (a.distanceToWardKm ?? Infinity) - (b.distanceToWardKm ?? Infinity);
  });
  if (results.length > 0) cacheSet(forwardCache, cacheKey, results);
  return { results, failed };
}

export default function LocationMapPicker({
  title,
  wardOptions = [],
  wardId,
  onWardChange,
  value,
  onChange,
  accentColor = colors.primary,
  wardReadOnly = false,
  wardName,
  provinceLat,
  provinceLng,
}) {
  const [wardCenter, setWardCenter] = useState(null);
  const [loadingWard, setLoadingWard] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [localError, setLocalError] = useState('');
  const [showWardList, setShowWardList] = useState(false);
  const [addressSearch, setAddressSearch] = useState('idle'); // 'idle' | 'searching' | 'found' | 'notfound'
  const [suggestions, setSuggestions] = useState([]);
  const searchTimerRef = useRef(null);
  const abortCtrlRef = useRef(null);
  const reverseSeqRef = useRef(0);

  const lat = Number(value?.lat);
  const lng = Number(value?.lng);
  const hasCoord = isValid(lat, lng);

  const selectedWardName = wardName || wardOptions.find((w) => w.id === wardId)?.name || '';

  useEffect(() => {
    if (!wardId) { setWardCenter(null); return; }
    let cancelled = false;
    setLoadingWard(true);
    getWardById(wardId)
      .then((ward) => {
        const wLat = Number(ward?.lat);
        const wLng = Number(ward?.lng);
        if (!cancelled) {
          setWardCenter(isValid(wLat, wLng) ? { latitude: wLat, longitude: wLng } : null);
        }
      })
      .catch(() => { if (!cancelled) setWardCenter(null); })
      .finally(() => { if (!cancelled) setLoadingWard(false); });
    return () => { cancelled = true; };
  }, [wardId]);

  const updateFromCoord = useCallback(async (nextLat, nextLng) => {
    setLocalError('');
    setSuggestions([]);
    if (!isValid(nextLat, nextLng)) {
      setLocalError('Tọa độ không hợp lệ. Vui lòng thử lại.');
      return;
    }
    onChange?.({ lat: nextLat, lng: nextLng, addressText: value?.addressText || '' });
    // huỷ tìm kiếm đang chạy để kết quả cũ không đè lên vị trí vừa ghim
    if (abortCtrlRef.current) abortCtrlRef.current.abort();
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    setAddressSearch('idle');
    const seq = ++reverseSeqRef.current;
    try {
      setResolvingAddress(true);
      const address = await reverseGeocode(nextLat, nextLng);
      if (seq !== reverseSeqRef.current) return;
      if (address) onChange?.({ lat: nextLat, lng: nextLng, addressText: address });
      else setLocalError('Không lấy được địa chỉ tự động. Bạn có thể tự nhập bên dưới.');
    } catch {
      if (seq === reverseSeqRef.current) setLocalError('Không lấy được địa chỉ tự động. Bạn có thể tự nhập bên dưới.');
    } finally {
      if (seq === reverseSeqRef.current) setResolvingAddress(false);
    }
  }, [value, onChange]);

  const useCurrentLocation = async () => {
    setLocalError('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocalError('Bạn cần cấp quyền vị trí để sử dụng tính năng này.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await updateFromCoord(loc.coords.latitude, loc.coords.longitude);
    } catch {
      setLocalError('Không thể lấy vị trí hiện tại.');
    }
  };

  const runSearch = useCallback(async (trimmed) => {
    if (abortCtrlRef.current) abortCtrlRef.current.abort();
    const ctrl = new AbortController();
    abortCtrlRef.current = ctrl;
    setAddressSearch('searching');
    setSuggestions([]);
    const { results, failed } = await forwardGeocode(
      trimmed,
      Number(provinceLat), Number(provinceLng),
      wardCenter?.latitude, wardCenter?.longitude,
      ctrl.signal,
    );
    if (ctrl.signal.aborted) return;
    if (results.length === 0) {
      setAddressSearch(failed ? 'error' : 'notfound');
      return;
    }
    setSuggestions(results.slice(0, 6));
    setAddressSearch(results.some((r) => !r.inWard) ? 'found_mixed' : 'found');
  }, [wardCenter, provinceLat, provinceLng]);

  const handleAddressTextChange = useCallback((text) => {
    onChange?.({ lat, lng, addressText: text });
    setSuggestions([]);
    setAddressSearch('idle');
    if (abortCtrlRef.current) abortCtrlRef.current.abort();
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    const trimmed = (text || '').trim();
    if (trimmed.length < 5) return;
    searchTimerRef.current = setTimeout(() => runSearch(trimmed), 600);
  }, [lat, lng, onChange, runSearch]);

  const pickSuggestion = useCallback(async (s) => {
    if (abortCtrlRef.current) abortCtrlRef.current.abort();
    const seq = ++reverseSeqRef.current;
    setSuggestions([]);
    setAddressSearch('idle');
    if (!s.refId) {
      onChange?.({ lat: s.lat, lng: s.lng, addressText: s.primary });
      return;
    }
    setLocalError('');
    setResolvingAddress(true);
    try {
      const place = await placeVietmap(s.refId);
      if (seq !== reverseSeqRef.current) return;
      onChange?.({ lat: place.lat, lng: place.lng, addressText: place.address || s.fullAddress || s.primary });
    } catch {
      if (seq === reverseSeqRef.current) setLocalError('Không lấy được vị trí của địa chỉ này. Vui lòng chọn địa chỉ khác hoặc ghim trên bản đồ.');
    } finally {
      if (seq === reverseSeqRef.current) setResolvingAddress(false);
    }
  }, [onChange]);

  useEffect(() => () => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (abortCtrlRef.current) abortCtrlRef.current.abort();
  }, []);

  const mapRegion = hasCoord
    ? { latitude: lat, longitude: lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }
    : wardCenter
      ? { ...wardCenter, latitudeDelta: 0.05, longitudeDelta: 0.05 }
      : { ...DEFAULT_COORD, latitudeDelta: 0.1, longitudeDelta: 0.1 };

  return (
    <View style={styles.wrapper}>

      {/* STEP 1: Chọn Phường/Xã */}
      <View style={styles.sectionHeader}>
        <View style={[styles.stepBadge, { backgroundColor: accentColor }]}>
          <Text style={styles.stepText}>1</Text>
        </View>
        <Text style={[styles.sectionTitle, { color: accentColor }]}>
          {wardReadOnly ? `${title} — Phường/Xã` : `${title} — Chọn Phường/Xã`}
        </Text>
      </View>

      {wardReadOnly ? (
        <View style={[styles.wardInfo, { borderColor: accentColor }]}>
          <MaterialCommunityIcons name="map-marker" size={18} color={accentColor} />
          <Text style={styles.wardInfoText} numberOfLines={1}>{selectedWardName || '—'}</Text>
        </View>
      ) : (
        <>
          <TouchableOpacity
            style={[styles.wardBtn, wardId && { borderColor: accentColor }]}
            onPress={() => setShowWardList(!showWardList)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="map-marker-outline" size={18} color={wardId ? accentColor : colors.textSecondary} />
            <Text style={[styles.wardBtnText, wardId && { color: colors.textDark }]} numberOfLines={1}>
              {wardId ? selectedWardName : 'Chọn Phường/Xã...'}
            </Text>
            <MaterialCommunityIcons name={showWardList ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Danh sách phường/xã */}
          {showWardList && (
            <View style={styles.wardList}>
              {wardOptions.length === 0 ? (
                <Text style={styles.emptyText}>Không có phường/xã nào</Text>
              ) : (
                wardOptions.map((w) => (
                  <TouchableOpacity
                    key={w.id}
                    style={[styles.wardItem, w.id === wardId && { backgroundColor: `${accentColor}20`, borderColor: accentColor }]}
                    onPress={() => {
                      onWardChange?.(w.id);
                      onChange?.({ lat: NaN, lng: NaN, addressText: '' });
                      setLocalError('');
                      setShowWardList(false);
                    }}
                  >
                    <MaterialCommunityIcons
                      name={w.id === wardId ? 'radiobox-marked' : 'radiobox-blank'}
                      size={16}
                      color={w.id === wardId ? accentColor : colors.textSecondary}
                    />
                    <Text style={[styles.wardItemText, w.id === wardId && { color: accentColor, fontWeight: 'bold' }]}>
                      {w.name}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}
        </>
      )}

      {/* STEP 2: Chọn trên bản đồ — chỉ hiện khi đã chọn phường/xã */}
      {wardId ? (
        <>
          <View style={[styles.sectionHeader, { marginTop: 16 }]}>
            <View style={[styles.stepBadge, { backgroundColor: accentColor }]}>
              <Text style={styles.stepText}>2</Text>
            </View>
            <Text style={[styles.sectionTitle, { color: accentColor }]}>Ghim vị trí trên bản đồ</Text>
            <TouchableOpacity style={styles.gpsBtn} onPress={useCurrentLocation}>
              <MaterialCommunityIcons name="crosshairs-gps" size={13} color={colors.textDark} />
              <Text style={styles.gpsBtnText}>Vị trí hiện tại</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.hint}>Bấm vào bản đồ để ghim vị trí chính xác</Text>

          <MapSection
            region={mapRegion}
            onCoordChange={updateFromCoord}
            wardCenter={wardCenter}
            strokeColor={accentColor}
            hasCoord={hasCoord}
            lat={lat}
            lng={lng}
            loadingWard={loadingWard}
          />

          {/* STEP 3: Địa chỉ chi tiết */}
          <View style={[styles.sectionHeader, { marginTop: 12 }]}>
            <View style={[styles.stepBadge, { backgroundColor: accentColor }]}>
              <Text style={styles.stepText}>3</Text>
            </View>
            <Text style={[styles.sectionTitle, { color: accentColor }]}>Địa chỉ chi tiết</Text>
            {resolvingAddress && <ActivityIndicator color={accentColor} size="small" style={{ marginLeft: 8 }} />}
          </View>
          <TextInput
            style={styles.addressInput}
            placeholder="Số nhà, tên đường, mốc nhận diện..."
            placeholderTextColor={colors.textMuted}
            value={value?.addressText || ''}
            onChangeText={handleAddressTextChange}
            onFocus={() => { /* giữ suggestions nếu đang có */ }}
          />
          {addressSearch === 'searching' && (
            <View style={styles.searchStatus}>
              <ActivityIndicator size="small" color={accentColor} />
              <Text style={[styles.searchStatusText, { color: accentColor }]}>Đang tìm...</Text>
            </View>
          )}
          {addressSearch === 'error' && (
            <TouchableOpacity
              style={styles.searchStatus}
              onPress={() => runSearch((value?.addressText || '').trim())}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons name="wifi-off" size={14} color={colors.warning} />
              <Text style={[styles.searchStatusText, { color: colors.warning }]}>
                Dịch vụ bản đồ đang chậm, chưa tìm được. Chạm để thử lại
              </Text>
            </TouchableOpacity>
          )}
          {addressSearch === 'notfound' && (
            <View style={styles.notFoundBox}>
              <View style={styles.notFoundHeader}>
                <MaterialCommunityIcons name="alert-circle-outline" size={16} color={colors.warning} />
                <Text style={styles.notFoundTitle}>Không tìm thấy địa điểm này</Text>
              </View>
              <Text style={styles.notFoundHint}>
                POI này có thể chưa có trong OpenStreetMap (bản đồ nền dùng cho tìm kiếm). Hãy thử:
                {'\n'}• Gõ tên đường lớn gần đó (vd: ĐT 376, QL 38)
                {'\n'}• Bấm trực tiếp vào bản đồ phía trên
                {'\n'}• Bấm "Vị trí hiện tại" để dùng GPS
              </Text>
            </View>
          )}
          {suggestions.length > 0 && (
            <View style={styles.suggestionList}>
              {suggestions.map((s, i) => (
                <TouchableOpacity
                  key={`${s.refId || `${s.lat}-${s.lng}`}-${i}`}
                  style={styles.suggestionItem}
                  onPress={() => pickSuggestion(s)}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons
                    name={iconForOsm(s.osmValue, s.type)}
                    size={16}
                    color={accentColor}
                    style={styles.suggestionIcon}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.suggestionPrimary} numberOfLines={1}>{s.primary}</Text>
                    {!!s.secondary && (
                      <Text style={styles.suggestionSecondary} numberOfLines={1}>{s.secondary}</Text>
                    )}
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={14} color={colors.textMuted} />
                </TouchableOpacity>
              ))}
            </View>
          )}

        </>
      ) : (
        <View style={styles.mapPlaceholder}>
          <MaterialCommunityIcons name="map-outline" size={32} color={colors.border} />
          <Text style={styles.mapPlaceholderText}>Chọn Phường/Xã để hiển thị bản đồ</Text>
        </View>
      )}

      {localError ? <Text style={styles.errorText}>{localError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 20 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 },
  stepBadge: { width: 22, height: 22, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  stepText: { color: colors.textOnPrimary, fontSize: 12, fontWeight: 'bold' },
  sectionTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', flex: 1, letterSpacing: 0.5 },

  wardBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.borderLight,
    borderRadius: 10, paddingHorizontal: 14, height: 48,
  },
  wardBtnText: { flex: 1, color: colors.textSecondary, fontSize: 14 },
  wardInfo: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.surfaceMuted, borderWidth: 1,
    borderRadius: 10, paddingHorizontal: 14, height: 48,
  },
  wardInfoText: { color: colors.textDark, fontSize: 14, fontWeight: '600' },
  wardList: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.borderLight, marginTop: 4, overflow: 'hidden',
  },
  wardItem: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.bg,
  },
  wardItemText: { color: colors.textDark, fontSize: 14, flex: 1 },
  emptyText: { padding: 14, color: colors.textMuted, fontSize: 12, textAlign: 'center' },

  gpsBtn: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceMuted,
    borderWidth: 1, borderColor: colors.borderLight, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, gap: 4,
  },
  gpsBtnText: { color: colors.textDark, fontSize: 11, fontWeight: '600' },
  hint: { color: colors.textSecondary, fontSize: 11, marginBottom: 8 },

  mapPlaceholder: {
    height: 80, backgroundColor: colors.surfaceMuted, borderRadius: 12,
    borderWidth: 1, borderColor: colors.borderLight, borderStyle: 'dashed',
    justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 8,
  },
  mapPlaceholderText: { color: colors.textSecondary, fontSize: 13 },

  distText: { color: colors.textSecondary, fontSize: 11, marginBottom: 8, fontStyle: 'italic' },

  addressInput: {
    backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.borderLight,
    borderRadius: 10, paddingHorizontal: 14, height: 48, color: colors.textDark, fontSize: 14,
  },
  searchStatus: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 6, marginLeft: 2,
  },
  searchStatusText: { fontSize: 11, fontStyle: 'italic' },

  suggestionList: {
    marginTop: 6, backgroundColor: colors.surface, borderWidth: 1,
    borderColor: colors.borderLight, borderRadius: 10, overflow: 'hidden',
  },
  suggestionItem: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: colors.bg,
  },
  suggestionIcon: { marginTop: 1 },
  suggestionPrimary: { color: colors.textDark, fontSize: 13, fontWeight: '600' },
  suggestionSecondary: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  suggestionItemOut: { backgroundColor: '#fef3c7' },
  outBadge: {
    backgroundColor: colors.warning, paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 4, marginRight: 4,
  },
  outBadgeText: { color: 'white', fontSize: 10, fontWeight: '700' },

  notFoundBox: {
    marginTop: 8, padding: 12, backgroundColor: '#fef3c7',
    borderRadius: 10, borderWidth: 1, borderColor: '#fde68a',
  },
  notFoundHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  notFoundTitle: { color: colors.warning, fontSize: 12, fontWeight: '700' },
  notFoundHint: { color: colors.textDark, fontSize: 11, lineHeight: 17 },
  errorText: { color: colors.danger, fontSize: 11, marginTop: 6 },
});
