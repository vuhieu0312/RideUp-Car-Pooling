import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Button, IconButton } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AuthImage from './AuthImage';
import IconText from './IconText';
import { Text } from './Typography';
import { FONT, colors, radius, shadow } from '../theme';
import { useLayout } from '../utils/useLayout';

export default function DetailModal({
  visible, title, rows, sections, images, imageGroups, warnings, onClose, onApprove, onReject,
}) {
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const allSections = sections || [{ title: null, rows: rows || [] }];
  const allImageGroups = (imageGroups || [{ title: 'Ảnh giấy tờ', images: images || [] }])
    .filter((g) => g.images.length);

  const warningBox = !!warnings?.length && (
    <View style={styles.warnBox}>
      {warnings.map((w) => (
        <IconText key={w} name="alert-outline" size={16} color="#92400e" textStyle={{ color: '#92400e' }} style={{ marginBottom: 4 }}>
          {w}
        </IconText>
      ))}
    </View>
  );

  const sectionList = allSections.map((sec, i) => (
    <View key={sec.title || i}>
      {!!sec.title && <Text style={styles.section}>{sec.title}</Text>}
      <View style={styles.card}>
        {sec.rows.map(([label, value], j) => (
          <View key={label} style={[styles.row, j === sec.rows.length - 1 && styles.rowLast]}>
            <Text style={[styles.rowLabel, wide && styles.rowLabelWide]}>{label}</Text>
            <Text style={styles.rowValue}>
              {value === null || value === undefined || value === '' ? '—' : String(value)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  ));

  const imageList = allImageGroups.map((g) => (
    <View key={g.title}>
      <Text style={styles.section}>{g.title}</Text>
      <View style={[styles.card, wide && styles.imageGrid]}>
        {g.images.map((im) => (
          <View key={im.label} style={wide && styles.imageCell}>
            <AuthImage label={im.label} path={im.path} />
          </View>
        ))}
      </View>
    </View>
  ));

  if (wide) {
    const hasImages = allImageGroups.length > 0;
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.overlay}>
          <View style={[styles.dialog, { maxWidth: hasImages ? 1120 : 640 }]}>
            <View style={styles.dialogTop}>
              <Text style={styles.dialogTitle}>{title}</Text>
              <IconButton icon="close" iconColor={colors.textMuted} onPress={onClose} />
            </View>

            <ScrollView contentContainerStyle={styles.dialogBody}>
              {warningBox}
              <View style={styles.columns}>
                <View style={styles.column}>{sectionList}</View>
                {hasImages && <View style={styles.column}>{imageList}</View>}
              </View>
            </ScrollView>

            {(onApprove || onReject) && (
              <View style={styles.dialogActions}>
                {onReject && <Button mode="outlined" textColor={colors.danger} style={styles.dialogBtn} onPress={onReject}>Từ chối</Button>}
                {onApprove && <Button mode="contained" buttonColor={colors.primary} style={styles.dialogBtn} onPress={onApprove}>Duyệt</Button>}
              </View>
            )}
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.title}>{title}</Text>
          <IconButton icon="close" iconColor="#fff" onPress={onClose} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
          {warningBox}
          {sectionList}
          {imageList}
        </ScrollView>

        {(onApprove || onReject) && (
          <View style={[styles.actions, { paddingBottom: insets.bottom + 12 }]}>
            {onReject && <Button mode="outlined" textColor={colors.danger} style={{ flex: 1 }} onPress={onReject}>Từ chối</Button>}
            {onApprove && <Button mode="contained" buttonColor={colors.primary} style={{ flex: 1 }} onPress={onApprove}>Duyệt</Button>}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  top: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' },
  title: { fontFamily: FONT[700], fontSize: 18, color: '#fff', flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, marginBottom: 14, ...shadow(2, 0.06, 10) },
  row: { flexDirection: 'row', paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e2e8f0' },
  rowLast: { borderBottomWidth: 0 },
  rowLabel: { width: 120, fontFamily: FONT[500], fontSize: 12, color: colors.textMuted },
  rowLabelWide: { width: 150, fontSize: 13 },
  rowValue: { flex: 1, fontFamily: FONT[600], fontSize: 13, color: colors.text },
  section: { fontFamily: FONT[700], fontSize: 13, marginBottom: 8, marginTop: 4, color: '#475569', textTransform: 'uppercase' },
  warnBox: { backgroundColor: colors.pendingBg, borderRadius: radius.md, padding: 12, marginBottom: 14 },
  actions: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: '#e2e8f0' },

  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', alignItems: 'center', justifyContent: 'center', padding: 32 },
  dialog: { width: '100%', maxHeight: '100%', flexShrink: 1, backgroundColor: colors.bg, borderRadius: 16, overflow: 'hidden', ...shadow(12, 0.2, 30) },
  dialogTop: { flexDirection: 'row', alignItems: 'center', paddingLeft: 24, paddingRight: 8, paddingVertical: 6, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  dialogTitle: { flex: 1, fontFamily: FONT[700], fontSize: 18, color: colors.text },
  dialogBody: { padding: 24, paddingBottom: 10 },
  columns: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  imageCell: { width: '48.5%' },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, paddingHorizontal: 24, paddingVertical: 14, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  dialogBtn: { minWidth: 140 },
});
