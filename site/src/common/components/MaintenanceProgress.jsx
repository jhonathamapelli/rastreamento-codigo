import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import dayjs from 'dayjs';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  LinearProgress,
  Typography,
} from '@mui/material';
import { useTranslation } from './LocalizationProvider';
import { useAttributePreference } from '../util/preferences';
import { distanceFromMeters, distanceUnitString } from '../util/converter';
import fetchOrThrow from '../util/fetchOrThrow';
import { useRestriction } from '../util/permissions';
import { useCatch } from '../../reactHelper';

const compactButton = { size: 'small', sx: { py: 0, textTransform: 'none' } };
const touchButton = {
  fullWidth: true,
  disableElevation: true,
  sx: { textTransform: 'none', borderRadius: 2.5, px: 1, lineHeight: 1.2 },
};
const touchItemSx = { mt: 1.5, px: 1.75, py: 1.5, borderRadius: 3.5, bgcolor: 'action.hover' };

// Mapelli: progresso das manutenções (0 a 100%).
// touch: botões e espaços maiores, para a gaveta do celular.
// Com deviceId: manutenções do veículo (cartão). Com maintenanceId: veículos da manutenção (lista).
const MaintenanceProgress = ({ deviceId, maintenanceId, touch }) => {
  const t = useTranslation();
  const devices = useSelector((state) => state.devices.items);
  const distanceUnit = useAttributePreference('distanceUnit');
  const readonly = useRestriction('readonly');
  const [items, setItems] = useState([]);
  const [resetItem, setResetItem] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [historyItem, setHistoryItem] = useState(null);
  const [history, setHistory] = useState(null);

  useEffect(() => {
    setHistory(null);
    if (historyItem) {
      fetchOrThrow(
        `api/mapelli-maintenance/history?deviceId=${historyItem.deviceId}&maintenanceId=${historyItem.id}`,
      )
        .then((response) => response.json())
        .then(setHistory)
        .catch(() => setHistory([]));
    }
  }, [historyItem]);

  const handleReset = useCatch(async () => {
    const { id, deviceId: itemDeviceId } = resetItem;
    setResetItem(null);
    await fetchOrThrow(
      `api/mapelli-maintenance/reset?deviceId=${itemDeviceId}&maintenanceId=${id}`,
      { method: 'POST' },
    );
    setReloadKey((key) => key + 1);
  });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetchOrThrow(
          maintenanceId
            ? `api/mapelli-maintenance/progress?maintenanceId=${maintenanceId}`
            : `api/mapelli-maintenance?deviceId=${deviceId}`,
        );
        const result = await response.json();
        if (!cancelled) {
          setItems(result);
        }
      } catch {
        // mantém o último estado se houver falha temporária
      }
    };
    load();
    const interval = setInterval(load, 60000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [deviceId, maintenanceId, reloadKey]);

  const itemTitle = (item) =>
    maintenanceId ? devices[item.deviceId]?.name || item.deviceId : item.name;

  if (!items.length) {
    return null;
  }

  const formatDistance = (meters) => {
    const value = distanceFromMeters(meters, distanceUnit);
    const formatted = value.toLocaleString(undefined, {
      maximumFractionDigits: value < 10 ? 1 : 0,
    });
    return `${formatted} ${distanceUnitString(distanceUnit, t)}`;
  };

  const formatDays = (ms, round = Math.ceil) => `${round(ms / 86400000)} ${t('sharedDays')}`;

  const remainingText = (item) => {
    const parts = [];
    if (item.distanceRemaining != null) {
      parts.push(formatDistance(item.distanceRemaining));
    }
    if (item.timeRemaining != null) {
      parts.push(formatDays(item.timeRemaining));
    }
    return `${t('maintenanceRemaining')} ${parts.join(' · ')}`;
  };

  const usedText = (value) =>
    `${formatDays(value.timeUsed, Math.floor)} · ${formatDistance(value.distanceUsed)}`;

  const doneLabel = (item) => t(item.consumable ? 'maintenanceReplaced' : 'maintenanceDone');

  return (
    <Box sx={{ mt: 1 }}>
      {items.map((item) => {
        const hasProgress = item.progress != null;
        const percent = Math.round((item.progress || 0) * 100);
        // barra regressiva: mostra a vida restante, de 100% até 0%
        const remaining = Math.max(0, 100 - percent);
        let color = 'primary';
        if (percent >= 100) {
          color = 'error';
        } else if (percent >= 80) {
          color = 'warning';
        }
        return (
          <Box
            key={`${item.id}-${item.deviceId}`}
            sx={touch ? touchItemSx : { py: 0.5, minWidth: 180 }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="body2">{itemTitle(item)}</Typography>
              {hasProgress && (
                <Typography variant="body2" color="text.secondary">
                  {remaining}%
                </Typography>
              )}
            </Box>
            {hasProgress && (
              <LinearProgress
                variant="determinate"
                value={remaining}
                color={color}
                sx={touch ? { height: 7, borderRadius: 4, my: 1 } : undefined}
              />
            )}
            {item.consumable && (
              <Typography variant="caption" color="text.secondary" component="div">
                {`${t('maintenanceInUse')} ${usedText(item)}`}
              </Typography>
            )}
            {hasProgress && (
              <Typography variant="caption" color="text.secondary" component="div">
                {percent >= 100
                  ? t(item.consumable ? 'maintenanceLifetimeReached' : 'maintenanceDue')
                  : remainingText(item)}
              </Typography>
            )}
            <Box
              sx={
                touch
                  ? { display: 'flex', gap: 1.25, mt: 1.25 }
                  : { textAlign: 'right', whiteSpace: 'nowrap' }
              }
            >
              <Button
                {...(touch ? { ...touchButton, variant: 'outlined' } : compactButton)}
                onClick={() => setHistoryItem(item)}
              >
                {t('maintenanceHistory')}
              </Button>
              {!readonly && (
                <Button
                  {...(touch ? { ...touchButton, variant: 'contained' } : compactButton)}
                  onClick={() => setResetItem(item)}
                >
                  {doneLabel(item)}
                </Button>
              )}
            </Box>
          </Box>
        );
      })}
      <Dialog open={!!resetItem} onClose={() => setResetItem(null)}>
        <DialogContent>
          <DialogContentText>
            {resetItem &&
              `${t(resetItem.consumable ? 'maintenanceReplacedConfirm' : 'maintenanceDoneConfirm')} "${resetItem.name}" (${devices[resetItem.deviceId]?.name || ''})?`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetItem(null)}>{t('sharedCancel')}</Button>
          <Button onClick={handleReset} variant="contained">
            {resetItem && doneLabel(resetItem)}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={!!historyItem} onClose={() => setHistoryItem(null)} fullWidth maxWidth="xs">
        <DialogTitle>
          {historyItem && `${historyItem.name} · ${devices[historyItem.deviceId]?.name || ''}`}
        </DialogTitle>
        <DialogContent>
          {historyItem && history && history.length === 0 && (
            <DialogContentText>{t('maintenanceHistoryEmpty')}</DialogContentText>
          )}
          {historyItem &&
            history &&
            history.map((entry) => (
              <Box key={entry.time} sx={{ py: 0.5 }}>
                <Typography variant="body2">
                  {`${doneLabel(historyItem)}: ${dayjs(entry.time).format('L')}`}
                </Typography>
                {entry.timeUsed != null && (
                  <Typography variant="caption" color="text.secondary">
                    {`${t('maintenanceLasted')} ${usedText(entry)}`}
                  </Typography>
                )}
              </Box>
            ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryItem(null)}>{t('maintenanceClose')}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default MaintenanceProgress;
