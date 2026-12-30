import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Typography,
  TextField,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Autocomplete,
  Checkbox,
  FormControlLabel,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import EditItemView from './components/EditItemView';
import EditAttributesAccordion from './components/EditAttributesAccordion';
import useAttributeUnits from '../common/util/useAttributeUnits';
import {
  attributeFromRaw,
  attributeToRaw,
  attributeUnitString,
} from '../common/util/attributeUnits';
import { useTranslation } from '../common/components/LocalizationProvider';
import usePositionAttributes from '../common/attributes/usePositionAttributes';
import SettingsMenu from './components/SettingsMenu';
import useSettingsStyles from './common/useSettingsStyles';
import { useAsyncTask } from '../reactHelper';
import fetchOrThrow from '../common/util/fetchOrThrow';

// Mapelli: maintenance counted from its creation date, by time, by km or by both
export const MAPELLI_TYPE = 'mapelliInterval';
export const MAPELLI_DISTANCE_KEY = 'mapelliDistancePeriod';
export const MAPELLI_HIDE_ON_CARD_KEY = 'mapelliHideOnCard';
export const MAPELLI_CONSUMABLE_KEY = 'mapelliConsumable';
const DAY = 86400000;

const MaintenancePage = () => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const positionAttributes = usePositionAttributes(t);

  const [item, setItem] = useState();
  const [defaultItem] = useState(() => ({
    type: MAPELLI_TYPE,
    start: Date.now(),
    period: 0,
    attributes: {},
  }));
  const units = useAttributeUnits();

  // Mapelli: veículos vinculados direto no cadastro da manutenção
  const { id } = useParams();
  const devices = useSelector((state) => state.devices.items);
  const [deviceIds, setDeviceIds] = useState([]);
  const [originalDeviceIds, setOriginalDeviceIds] = useState([]);

  useAsyncTask(
    async ({ signal }) => {
      if (id) {
        const response = await fetchOrThrow(`api/mapelli-maintenance/devices?maintenanceId=${id}`, {
          signal,
        });
        const linked = await response.json();
        setDeviceIds(linked);
        setOriginalDeviceIds(linked);
      }
    },
    [id],
  );

  const saveDevices = async (saved) => {
    const request = (method, deviceId) =>
      fetchOrThrow('api/permissions', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, maintenanceId: saved.id }),
      });
    await Promise.all([
      ...deviceIds.filter((it) => !originalDeviceIds.includes(it)).map((it) => request('POST', it)),
      ...originalDeviceIds
        .filter((it) => !deviceIds.includes(it))
        .map((it) => request('DELETE', it)),
    ]);
  };

  const mapelli = item?.type === MAPELLI_TYPE;
  const distancePeriod = item?.attributes?.[MAPELLI_DISTANCE_KEY] || 0;
  const [mode, setMode] = useState();
  const consumable = !!item?.attributes?.[MAPELLI_CONSUMABLE_KEY];
  const currentMode =
    mode ||
    (consumable && 'consumable') ||
    (item?.period > 0 && distancePeriod > 0 && 'both') ||
    (distancePeriod > 0 && 'distance') ||
    (item?.period > 0 && 'time') ||
    'distance';
  const isConsumable = currentMode === 'consumable';
  const showTime = isConsumable || currentMode === 'time' || currentMode === 'both';
  const showDistance = isConsumable || currentMode === 'distance' || currentMode === 'both';

  const setDistancePeriod = (value) =>
    setItem({
      ...item,
      attributes: { ...item.attributes, [MAPELLI_DISTANCE_KEY]: value },
    });

  const handleModeChange = (value) => {
    setMode(value);
    setItem({
      ...item,
      period: value === 'distance' ? 0 : item.period,
      attributes: {
        ...item.attributes,
        [MAPELLI_DISTANCE_KEY]: value === 'time' ? 0 : distancePeriod,
        [MAPELLI_CONSUMABLE_KEY]: value === 'consumable',
      },
    });
  };

  const handleStartChange = (value) => {
    if (!value) {
      return;
    }
    const date = dayjs(value, 'YYYY-MM-DD');
    // counting from today means counting from now
    setItem({ ...item, start: date.isSame(dayjs(), 'day') ? Date.now() : date.valueOf() });
  };

  const otherAttributes = { ...item?.attributes };
  delete otherAttributes[MAPELLI_DISTANCE_KEY];
  delete otherAttributes[MAPELLI_HIDE_ON_CARD_KEY];
  delete otherAttributes[MAPELLI_CONSUMABLE_KEY];
  const hideOnCard = !!item?.attributes?.[MAPELLI_HIDE_ON_CARD_KEY];

  const convertToList = (attributes) => {
    const otherList = [];
    Object.keys(attributes).forEach((key) => {
      const value = attributes[key];
      if (value.type === 'number' || key.endsWith('Time')) {
        otherList.push({ key, name: value.name, type: value.type });
      }
    });
    return otherList;
  };

  const unit = attributeUnitString(positionAttributes[item?.type]?.dataType, units, t);
  const labels = item?.type?.endsWith('Time')
    ? { start: null, period: t('sharedDays') }
    : { start: unit, period: unit };

  const rawToValue = (start, value) => {
    const attribute = positionAttributes[item.type];
    if (item.type?.endsWith('Time')) {
      if (start) {
        return dayjs(value).locale('en').format('YYYY-MM-DD');
      }
      return value / 86400000;
    }
    return attributeFromRaw(value, attribute?.dataType, units);
  };

  const valueToRaw = (start, value) => {
    const attribute = positionAttributes[item.type];
    if (item.type?.endsWith('Time')) {
      if (start) {
        return dayjs(value, 'YYYY-MM-DD').valueOf();
      }
      return value * 86400000;
    }
    return attributeToRaw(value, attribute?.dataType, units);
  };

  const validate = () => {
    if (!item || !item.name || !item.type || !item.start) {
      return false;
    }
    if (mapelli) {
      if (isConsumable) {
        return true;
      }
      return (!showTime || item.period > 0) && (!showDistance || distancePeriod > 0);
    }
    return item.period;
  };

  return (
    <EditItemView
      endpoint="maintenance"
      item={item}
      setItem={setItem}
      defaultItem={defaultItem}
      onItemSaved={saveDevices}
      validate={validate}
      menu={<SettingsMenu />}
      breadcrumbs={['settingsTitle', 'sharedMaintenance']}
    >
      {item && (
        <>
          <Accordion defaultExpanded>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('sharedRequired')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <TextField
                value={item.name || ''}
                onChange={(e) => setItem({ ...item, name: e.target.value })}
                label={t('sharedName')}
              />
              {mapelli ? (
                <>
                  <FormControl>
                    <InputLabel>{t('sharedType')}</InputLabel>
                    <Select
                      label={t('sharedType')}
                      value={currentMode}
                      onChange={(e) => handleModeChange(e.target.value)}
                    >
                      <MenuItem value="time">{t('maintenanceByTime')}</MenuItem>
                      <MenuItem value="distance">{t('maintenanceByDistance')}</MenuItem>
                      <MenuItem value="both">{t('maintenanceByBoth')}</MenuItem>
                      <MenuItem value="consumable">{t('maintenanceConsumable')}</MenuItem>
                    </Select>
                  </FormControl>
                  <TextField
                    type="date"
                    value={dayjs(item.start).locale('en').format('YYYY-MM-DD')}
                    onChange={(e) => handleStartChange(e.target.value)}
                    label={t(isConsumable ? 'maintenanceInstalledOn' : 'maintenanceCountFrom')}
                    InputLabelProps={{ shrink: true }}
                  />
                  {showDistance && (
                    <TextField
                      type="number"
                      value={attributeFromRaw(distancePeriod, 'distance', units) || ''}
                      onChange={(e) =>
                        setDistancePeriod(attributeToRaw(Number(e.target.value), 'distance', units))
                      }
                      label={`${t(isConsumable ? 'maintenanceLifetime' : 'maintenanceEvery')} (${attributeUnitString('distance', units, t)}${isConsumable ? `, ${t('maintenanceOptional')}` : ''})`}
                    />
                  )}
                  {showTime && (
                    <TextField
                      type="number"
                      value={item.period ? item.period / DAY : ''}
                      onChange={(e) => setItem({ ...item, period: Number(e.target.value) * DAY })}
                      label={`${t(isConsumable ? 'maintenanceLifetime' : 'maintenanceEvery')} (${t('sharedDays')}${isConsumable ? `, ${t('maintenanceOptional')}` : ''})`}
                    />
                  )}
                </>
              ) : (
                <>
                  <FormControl>
                    <InputLabel>{t('sharedType')}</InputLabel>
                    <Select
                      label={t('sharedType')}
                      value={item.type || ''}
                      onChange={(e) =>
                        setItem({ ...item, type: e.target.value, start: 0, period: 0 })
                      }
                    >
                      {convertToList(positionAttributes).map(({ key, name }) => (
                        <MenuItem key={key} value={key}>
                          {name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <TextField
                    type={item.type?.endsWith('Time') ? 'date' : 'number'}
                    value={rawToValue(true, item.start) || ''}
                    onChange={(e) => setItem({ ...item, start: valueToRaw(true, e.target.value) })}
                    label={
                      labels.start
                        ? `${t('maintenanceStart')} (${labels.start})`
                        : t('maintenanceStart')
                    }
                  />
                  <TextField
                    type="number"
                    value={rawToValue(false, item.period) || ''}
                    onChange={(e) =>
                      setItem({ ...item, period: valueToRaw(false, e.target.value) })
                    }
                    label={
                      labels.period
                        ? `${t('maintenancePeriod')} (${labels.period})`
                        : t('maintenancePeriod')
                    }
                  />
                </>
              )}
              {mapelli && (
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!hideOnCard}
                      onChange={(e) =>
                        setItem({
                          ...item,
                          attributes: {
                            ...item.attributes,
                            [MAPELLI_HIDE_ON_CARD_KEY]: !e.target.checked,
                          },
                        })
                      }
                    />
                  }
                  label={t('maintenanceShowOnCard')}
                />
              )}
              <Autocomplete
                multiple
                options={Object.values(devices)}
                getOptionLabel={(device) => device.name}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                value={deviceIds.map((it) => devices[it]).filter(Boolean)}
                onChange={(_, value) => setDeviceIds(value.map((device) => device.id))}
                slotProps={{ chip: { size: 'small' } }}
                renderInput={(params) => <TextField {...params} label={t('deviceTitle')} />}
              />
            </AccordionDetails>
          </Accordion>
          <EditAttributesAccordion
            attributes={mapelli ? otherAttributes : item.attributes}
            setAttributes={(attributes) =>
              setItem({
                ...item,
                attributes: mapelli
                  ? {
                      ...attributes,
                      [MAPELLI_DISTANCE_KEY]: distancePeriod,
                      [MAPELLI_HIDE_ON_CARD_KEY]: hideOnCard,
                      [MAPELLI_CONSUMABLE_KEY]: consumable,
                    }
                  : attributes,
              })
            }
            definitions={{}}
          />
        </>
      )}
    </EditItemView>
  );
};

export default MaintenancePage;
