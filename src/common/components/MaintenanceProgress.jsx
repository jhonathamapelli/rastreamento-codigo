import { useEffect, useState } from 'react';
import { Box, LinearProgress, Typography } from '@mui/material';
import { useTranslation } from './LocalizationProvider';
import { useAttributePreference } from '../util/preferences';
import { distanceFromMeters, distanceUnitString } from '../util/converter';
import fetchOrThrow from '../util/fetchOrThrow';

// Mapelli: progresso das manutenções do veículo (0 a 100%)
const MaintenanceProgress = ({ deviceId }) => {
  const t = useTranslation();
  const distanceUnit = useAttributePreference('distanceUnit');
  const [items, setItems] = useState([]);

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
  }, [deviceId]);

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
            <Typography variant="caption" color="text.secondary">
              {percent >= 100 ? t('maintenanceDue') : remainingText(item)}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
};

export default MaintenanceProgress;
