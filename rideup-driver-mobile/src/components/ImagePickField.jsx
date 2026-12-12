import { useEffect, useState } from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { isPublicMediaUrl, resolveMediaUrl } from '../api/api';
import { compressImage } from '../utils/compressImage';
import { colors, FONT } from '../theme';
import { Text } from './Typography';

export default function ImagePickField({ label, file, existingPath, onChange }) {
  const [existingUri, setExistingUri] = useState(null);

  useEffect(() => {
    if (!existingPath) return undefined;
    const url = resolveMediaUrl(existingPath);
    if (isPublicMediaUrl(url)) {
      setExistingUri(url);
      return undefined;
    }
    let alive = true;
    (async () => {
      try {
        const token = await AsyncStorage.getItem('accessToken');
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return;
        const blob = await res.blob();
        const uri = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        if (alive) setExistingUri(uri);
      } catch {
      }
    })();
    return () => { alive = false; };
  }, [existingPath]);

  async function pick(source) {
    let result;
    if (source === 'camera') {
      await ImagePicker.requestCameraPermissionsAsync();
      result = await ImagePicker.launchCameraAsync({ quality: 0.6 });
    } else {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.6,
      });
    }
    if (!result.canceled && result.assets?.[0]) {
      onChange(await compressImage(result.assets[0]));
    }
  }

  let source = null;
  if (file?.uri) {
    source = { uri: file.uri };
  } else if (existingUri) {
    source = { uri: existingUri };
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      {source ? (
        <Image source={source} style={styles.image} resizeMode="cover" />
      ) : (
        <View style={styles.placeholder}>
          <MaterialCommunityIcons name="image-outline" size={28} color="#9aaca6" />
        </View>
      )}
      {!file?.uri && !!existingPath && (
        <Text style={styles.hint}>Đang dùng ảnh đã gửi trước đó. Chọn ảnh mới nếu muốn thay.</Text>
      )}
      <View style={styles.row}>
        <TouchableOpacity style={styles.btn} activeOpacity={0.8} onPress={() => pick('lib')}>
          <MaterialCommunityIcons name="image-multiple-outline" size={17} color={colors.primaryAccent} />
          <Text style={styles.btnText}>{source ? 'Chọn ảnh khác' : 'Chọn ảnh'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btn} activeOpacity={0.8} onPress={() => pick('camera')}>
          <MaterialCommunityIcons name="camera-outline" size={17} color={colors.primaryAccent} />
          <Text style={styles.btnText}>Chụp ảnh</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  label: { fontFamily: FONT[600], fontSize: 13, color: colors.textSecondary, marginBottom: 6 },
  image: { width: '100%', height: 170, borderRadius: 12, backgroundColor: '#e5e7eb', marginBottom: 8 },
  placeholder: { height: 110, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: '#cfe2da', backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  hint: { fontSize: 12, color: colors.textSubtle, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.primaryFaintest },
  btnText: { fontFamily: FONT[700], fontSize: 14, color: colors.primaryAccent },
});
