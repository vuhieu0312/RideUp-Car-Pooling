import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { colors, FONT } from '../theme';
import { seatsForType, VEHICLE_TYPES } from '../utils/driverForm';
import DateField from './DateField';
import ImagePickField from './ImagePickField';
import { Text, TextInput } from './Typography';

function Field({ label, style, ...inputProps }) {
  return (
    <View style={[styles.field, style]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor="#a4b2ae" style={styles.input} {...inputProps} />
    </View>
  );
}

export default function VehicleFormFields({ form, setField, files, setFile, existing }) {
  function changeType(value) {
    setField('vehicleType', value);
    const seats = seatsForType(value);
    if (seats) setField('seatCapacity', seats);
  }

  return (
    <View>
      <Field
        label="Biển số xe *"
        value={form.plateNumber}
        onChangeText={(v) => setField('plateNumber', v.toUpperCase())}
        autoCapitalize="characters"
        placeholder="VD: 29A-12345"
      />

      <Text style={styles.label}>Loại xe *</Text>
      <View style={styles.typeRow}>
        {VEHICLE_TYPES.map((t) => {
          const active = form.vehicleType === t.value;
          return (
            <TouchableOpacity
              key={t.value}
              style={[styles.typeOpt, active && styles.typeOptActive]}
              activeOpacity={0.8}
              onPress={() => changeType(t.value)}
            >
              <Text style={[styles.typeText, active && styles.typeTextActive]}>{t.short}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.row}>
        <Field label="Hãng xe" placeholder="Toyota" value={form.vehicleBrand}
          onChangeText={(v) => setField('vehicleBrand', v)} style={styles.flex} />
        <Field label="Dòng xe" placeholder="Vios" value={form.vehicleModel}
          onChangeText={(v) => setField('vehicleModel', v)} style={styles.flex} />
      </View>
      <View style={styles.row}>
        <Field label="Năm sản xuất" placeholder="2020" keyboardType="numeric" maxLength={4} value={form.vehicleYear}
          onChangeText={(v) => setField('vehicleYear', v)} style={styles.flex} />
        <Field label="Màu xe" placeholder="Trắng" value={form.vehicleColor}
          onChangeText={(v) => setField('vehicleColor', v)} style={styles.flex} />
      </View>

      <Text style={styles.label}>Hạn đăng kiểm</Text>
      <DateField
        value={form.registrationExpiryDate}
        onChange={(v) => setField('registrationExpiryDate', v)}
        placeholder="Chọn ngày (không bắt buộc)"
      />

      <View style={styles.images}>
        <ImagePickField
          label={existing?.vehicleImage ? 'Ảnh xe' : 'Ảnh xe *'}
          file={files.vehicleImage}
          existingPath={existing?.vehicleImage}
          onChange={(f) => setFile('vehicleImage', f)}
        />
        <ImagePickField
          label={existing?.registrationImage ? 'Ảnh giấy đăng ký xe (cà vẹt)' : 'Ảnh giấy đăng ký xe (cà vẹt) *'}
          file={files.registrationImage}
          existingPath={existing?.registrationImage}
          onChange={(f) => setFile('registrationImage', f)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: 14 },
  label: { fontFamily: FONT[600], fontSize: 13, color: colors.textSecondary, marginBottom: 6 },
  input: { paddingHorizontal: 12, paddingVertical: 12, borderWidth: 1, borderColor: colors.borderLight, borderRadius: 12, backgroundColor: colors.surfaceMuted, fontSize: 15, color: colors.text },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  typeOpt: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12, borderWidth: 1.5, borderColor: colors.borderLight, backgroundColor: 'white' },
  typeOptActive: { borderColor: colors.primary, backgroundColor: colors.primaryFaintest },
  typeText: { fontFamily: FONT[600], fontSize: 14, color: colors.textSecondary },
  typeTextActive: { fontFamily: FONT[700], color: colors.primaryAccent },
  images: { marginTop: 18 },
});
