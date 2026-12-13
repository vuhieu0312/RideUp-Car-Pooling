import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button } from 'react-native-paper';
import { Text } from '../../components/Typography';
import { Avatar, CardGrid, EmptyState, Panel, Pill, Segmented } from '../../components/ui';
import { FONT, accent, colors } from '../../theme';
import { fmtDate, initialsOf } from '../../utils/format';
import { VEHICLE_TYPE, label } from '../../utils/labels';
import { useLayout } from '../../utils/useLayout';

function InfoLine({ icon, children }) {
  return (
    <View style={styles.info}>
      <MaterialCommunityIcons name={icon} size={15} color="#64748b" />
      <Text style={styles.infoText} numberOfLines={1}>{children}</Text>
    </View>
  );
}

function Actions({ onDetail, onReject, onApprove }) {
  return (
    <View style={styles.actions}>
      <Button mode="outlined" compact style={styles.action} onPress={onDetail}>Chi tiết</Button>
      <Button mode="outlined" compact textColor={colors.danger} style={styles.action} onPress={onReject}>Từ chối</Button>
      <Button mode="contained" compact buttonColor={colors.primary} style={styles.action} onPress={onApprove}>Duyệt</Button>
    </View>
  );
}

function Table({ columns, rows }) {
  return (
    <Panel style={styles.table}>
      <View style={[styles.tr, styles.thead]}>
        {columns.map((c) => (
          <Text key={c.title} style={[styles.th, c.width ? { width: c.width } : { flex: c.flex || 1 }]}>{c.title}</Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={r.key} style={[styles.tr, i === rows.length - 1 && styles.trLast]}>
          {r.cells.map((cell, j) => {
            const c = columns[j];
            return (
              <View key={c.title} style={[styles.td, c.width ? { width: c.width } : { flex: c.flex || 1 }]}>
                {typeof cell === 'string' ? <Text style={styles.tdText} numberOfLines={1}>{cell}</Text> : cell}
              </View>
            );
          })}
        </View>
      ))}
    </Panel>
  );
}

function RowActions({ onDetail, onReject, onApprove }) {
  return (
    <View style={styles.rowActions}>
      <Button mode="text" compact onPress={onDetail}>Chi tiết</Button>
      <Button mode="outlined" compact textColor={colors.danger} onPress={onReject}>Từ chối</Button>
      <Button mode="contained" compact buttonColor={colors.primary} onPress={onApprove}>Duyệt</Button>
    </View>
  );
}

function NameCell({ avatar, title, sub }) {
  return (
    <View style={styles.nameCell}>
      {avatar}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {!!sub && <Text style={styles.meta} numberOfLines={1}>{sub}</Text>}
      </View>
    </View>
  );
}

export default function ApprovalsTab({
  drivers, vehicles, onDriverDetail, onVehicleDetail, onApproveDriver, onApproveVehicle, onReject,
}) {
  const [view, setView] = useState('drivers');
  const { wide } = useLayout();

  return (
    <>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'drivers', label: 'Tài xế', badge: drivers.length },
          { value: 'vehicles', label: 'Phương tiện', badge: vehicles.length },
        ]}
      />

      {view === 'drivers' && wide && !!drivers.length && (
        <Table
          columns={[
            { title: 'Tài xế', flex: 2.4 },
            { title: 'Số điện thoại', flex: 1.2 },
            { title: 'CCCD', flex: 1.3 },
            { title: 'GPLX', flex: 1.3 },
            { title: 'Ngày nộp', flex: 1 },
            { title: '', width: 290 },
          ]}
          rows={drivers.map((d) => ({
            key: d.id,
            cells: [
              <NameCell avatar={<Avatar label={initialsOf(d.fullName)} color={accent.blue} size={36} />} title={d.fullName} sub={d.email} />,
              d.phone || '—',
              d.cccd || '—',
              d.gplx || '—',
              fmtDate(d.createdAt),
              <RowActions
                onDetail={() => onDriverDetail(d)}
                onReject={() => onReject('driver', d.id)}
                onApprove={() => onApproveDriver(d.id)}
              />,
            ],
          }))}
        />
      )}

      {view === 'vehicles' && wide && !!vehicles.length && (
        <Table
          columns={[
            { title: 'Phương tiện', flex: 2 },
            { title: 'Tài xế', flex: 1.6 },
            { title: 'Số điện thoại', flex: 1.2 },
            { title: 'Hạn đăng kiểm', flex: 1.1 },
            { title: '', width: 290 },
          ]}
          rows={vehicles.map((v) => ({
            key: v.id,
            cells: [
              <NameCell
                avatar={<Avatar icon="car-outline" color={accent.violet} size={36} />}
                title={v.plateNumber}
                sub={`${label(VEHICLE_TYPE, v.vehicleType)} · ${v.seatCapacity} chỗ`}
              />,
              v.driverName || '—',
              v.driverPhone || '—',
              fmtDate(v.registrationExpiryDate),
              <RowActions
                onDetail={() => onVehicleDetail(v)}
                onReject={() => onReject('vehicle', v.id)}
                onApprove={() => onApproveVehicle(v.id)}
              />,
            ],
          }))}
        />
      )}

      {view === 'drivers' && (
        <>
          {!wide && (
          <CardGrid>
          {drivers.map((d) => (
            <Panel key={d.id}>
              <View style={styles.head}>
                <Avatar label={initialsOf(d.fullName)} color={accent.blue} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{d.fullName}</Text>
                  <Text style={styles.meta}>Nộp {fmtDate(d.createdAt)}</Text>
                </View>
                <Pill tone="warning" icon="clock-outline">Chờ duyệt</Pill>
              </View>
              <InfoLine icon="email-outline">{d.email}</InfoLine>
              <InfoLine icon="phone-outline">{d.phone}</InfoLine>
              <InfoLine icon="card-account-details-outline">CCCD {d.cccd} · GPLX {d.gplx}</InfoLine>
              <Actions
                onDetail={() => onDriverDetail(d)}
                onReject={() => onReject('driver', d.id)}
                onApprove={() => onApproveDriver(d.id)}
              />
            </Panel>
          ))}
          </CardGrid>
          )}
          {!drivers.length && <EmptyState icon="account-check-outline" text="Không có tài xế chờ duyệt" />}
        </>
      )}

      {view === 'vehicles' && (
        <>
          {!wide && (
          <CardGrid>
          {vehicles.map((v) => (
            <Panel key={v.id}>
              <View style={styles.head}>
                <Avatar icon="car-outline" color={accent.violet} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{v.plateNumber}</Text>
                  <Text style={styles.meta}>{label(VEHICLE_TYPE, v.vehicleType)} · {v.seatCapacity} chỗ</Text>
                </View>
                <Pill tone="warning" icon="clock-outline">Chờ duyệt</Pill>
              </View>
              <InfoLine icon="account-outline">{v.driverName} · {v.driverPhone}</InfoLine>
              <InfoLine icon="calendar-outline">Hạn đăng kiểm {fmtDate(v.registrationExpiryDate)}</InfoLine>
              <Actions
                onDetail={() => onVehicleDetail(v)}
                onReject={() => onReject('vehicle', v.id)}
                onApprove={() => onApproveVehicle(v.id)}
              />
            </Panel>
          ))}
          </CardGrid>
          )}
          {!vehicles.length && <EmptyState icon="car-outline" text="Không có phương tiện chờ duyệt" />}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  title: { fontFamily: FONT[700], fontSize: 15, color: colors.text },
  meta: { fontFamily: FONT[500], fontSize: 12, color: colors.textMuted, marginTop: 1 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  infoText: { flex: 1, fontFamily: FONT[500], fontSize: 13, color: '#334155' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  action: { flex: 1 },
  table: { padding: 0, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#eef2f6' },
  trLast: { borderBottomWidth: 0 },
  thead: { paddingVertical: 10, backgroundColor: '#f8fafc' },
  th: { paddingRight: 12, fontFamily: FONT[700], fontSize: 12, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.3 },
  td: { paddingRight: 12, minWidth: 0 },
  tdText: { fontFamily: FONT[500], fontSize: 13, color: '#334155' },
  nameCell: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
});
