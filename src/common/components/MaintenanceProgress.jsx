import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  LinearProgress,
  Typography,
} from '@mui/material';
import { useTranslation } from './LocalizationProvider';
import { useAttributePreference } from '../util/preferences';
import { distanceFromMeters, distanceUnitString } from '../util/converter';
import fetchOrThrow from '../util/fetchOrThrow';
import { useRestriction } from '../util/permissions';
import { useCatch } from '../../reactHelper';

// Mapelli: progresso das manutenções do veículo (0 a 100%)
const MaintenanceProgress = ({ deviceId }) => {
  const t = useTranslation();
  const distanceUnit = useAttributePreference('distanceUnit');
  const readonly = useRestriction('readonly');
  const [items, setItems] = useState([]);
  const [resetItem, setResetItem] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const handleReset = useCatch(async () => {
    const maintenanceId = resetItem.id;
    setResetItem(null);
    await fetchOrThrow(
      `api/mapelli-maintenance/reset?deviceId=${deviceId}&maintenanceId=${maintenanceId}`,
      { method: 'POST' },
    );
    setReloadKey((key) => key + 1);
  });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetchOrThrow(`api/mapelli-maintenance?deviceId=${deviceId}`);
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
  }, [deviceId, reloadKey]);

  if (!items.length) {
    return null;
  }

  const remainingText = (item) => {
    const parts = [];
    if (item.distanceRemaining != null) {
      const value = distanceFromMeters(item.distanceRemaining, distanceUnit);
      const formatted = value.toLocaleString(undefined, {
        maximumFractionDigits: value < 10 ? 1 : 0,
      });
      parts.push(`${formatted} ${distanceUnitString(distanceUnit, t)}`);
    }
    if (item.timeRemaining != null) {
      parts.push(`${Math.ceil(item.timeRemaining / 86400000)} ${t('sharedDays')}`);
    }
    return `${t('maintenanceRemaining')} ${parts.join(' · ')}`;
  };

  return (
    <Box sx={{ mt: 1 }}>
      {items.map((item) => {
        const percent = Math.round(item.progress * 100);
        let color = 'primary';
        if (percent >= 100) {
          color = 'error';
        } else if (percent >= 80) {
          color = 'warning';
        }
        return (
          <Box key={item.id} sx={{ py: 0.5 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="body2">{item.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {percent}%
              </Typography>
            </Box>
            <LinearProgress variant="determinate" value={Math.min(percent, 100)} color={color} />
            <Typography variant="caption" color="text.secondary" component="div">
              {percent >= 100 ? t('maintenanceDue') : remainingText(item)}
            </Typography>
            {!readonly && (
              <Box sx={{ textAlign: 'right' }}>
                <Button
                  size="small"
                  sx={{ py: 0, textTransform: 'none' }}
                  onClick={() => setResetItem(item)}
                >
                  {t('maintenanceDone')}
                </Button>
              </Box>
            )}
          </Box>
        );
      })}
      <Dialog open={!!resetItem} onClose={() => setResetItem(null)}>
        <DialogContent>
          <DialogContentText>
            {resetItem && `${t('maintenanceDoneConfirm')} "${resetItem.name}"?`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetItem(null)}>{t('sharedCancel')}</Button>
          <Button onClick={handleReset} variant="contained">
            {t('maintenanceDone')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default MaintenanceProgress;
