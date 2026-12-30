import { useCallback, useReducer, useState } from 'react';
import dayjs from 'dayjs';
import {
  Paper,
  Skeleton,
  Table,
  TableRow,
  TableCell,
  TableHead,
  TableBody,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import { useAsyncTask, useScrollToLoad, pageSize } from '../reactHelper';
import usePositionAttributes from '../common/attributes/usePositionAttributes';
import useAttributeUnits from '../common/util/useAttributeUnits';
import { formatAttributeNumber, attributeUnitString } from '../common/util/attributeUnits';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import AddFab from './components/AddFab';
import CollectionActions from './components/CollectionActions';
import TableShimmer from '../common/components/TableShimmer';
import SearchHeader from './components/SearchHeader';
import useSettingsStyles from './common/useSettingsStyles';
import { useAttributePreference } from '../common/util/preferences';
import { distanceFromMeters, distanceUnitString } from '../common/util/converter';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { MAPELLI_TYPE, MAPELLI_DISTANCE_KEY, MAPELLI_CONSUMABLE_KEY } from './MaintenancePage';
import MaintenanceProgress from '../common/components/MaintenanceProgress';

const useStyles = makeStyles()((theme) => ({
  cards: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1.5),
    // espaço no fim para o botão + não cobrir o último cartão
    padding: theme.spacing(1, 2, 11),
  },
  card: {
    padding: theme.spacing(1.5, 2, 2),
    borderRadius: 16,
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1),
  },
  cardTitle: {
    flex: 1,
    minWidth: 0,
    overflowWrap: 'anywhere',
  },
}));

const MaintenacesPage = () => {
  const { classes } = useSettingsStyles();
  const { classes: cardClasses } = useStyles();
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const t = useTranslation();

  const positionAttributes = usePositionAttributes(t);

  const [reloadKey, reload] = useReducer((k) => k + 1, 0);
  const [items, setItems] = useState([]);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [hasMore, setHasMore] = useState(true);
  const units = useAttributeUnits();
  const distanceUnit = useAttributePreference('distanceUnit');

  const loadItems = useCallback(
    async (offset, signal) => {
      const query = new URLSearchParams({ limit: pageSize, offset });
      if (searchKeyword) {
        query.append('keyword', searchKeyword);
      }
      const response = await fetchOrThrow(`api/maintenance?${query.toString()}`, { signal });
      const data = await response.json();
      setItems((previous) => (offset ? [...previous, ...data] : data));
      setHasMore(data.length >= pageSize);
    },
    [searchKeyword],
  );

  const sentinelRef = useScrollToLoad(() => loadItems(items.length));

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      setItems([]);
      await loadItems(0, signal);
    },
    [reloadKey, loadItems],
  );

  const convertAttribute = (key, start, value, dataType) => {
    const attribute = dataType ? { dataType } : positionAttributes[key];
    if (key.endsWith('Time')) {
      if (start) {
        return dayjs(value).locale('en').format('YYYY-MM-DD');
      }
      return `${value / 86400000} ${t('sharedDays')}`;
    }
    const formatted = formatAttributeNumber(value, attribute?.dataType, units);
    const unit = attributeUnitString(attribute?.dataType, units, t);
    return unit ? `${formatted} ${unit}` : formatted;
  };

  const mapelliValues = (item) => {
    const distance = item.attributes?.[MAPELLI_DISTANCE_KEY] || 0;
    const parts = [];
    if (distance > 0) {
      parts.push(convertAttribute(MAPELLI_DISTANCE_KEY, false, distance, 'distance'));
    }
    if (item.period > 0) {
      parts.push(`${item.period / 86400000} ${t('sharedDays')}`);
    }
    let type = t('maintenanceByTime');
    if (item.attributes?.[MAPELLI_CONSUMABLE_KEY]) {
      type = t('maintenanceConsumable');
    } else if (distance > 0 && item.period > 0) {
      type = t('maintenanceByBoth');
    } else if (distance > 0) {
      type = t('maintenanceByDistance');
    }
    return {
      type,
      start: dayjs(item.start).locale('en').format('YYYY-MM-DD'),
      period: parts.join(' / ') || '-',
    };
  };

  const rowValues = (item) =>
    item.type === MAPELLI_TYPE
      ? mapelliValues(item)
      : {
          type: item.type,
          start: convertAttribute(item.type, true, item.start),
          period: convertAttribute(item.type, false, item.period),
        };

  // cartão do celular: "A cada 10.000 km / 180 dias"
  const cardPeriod = (item, values) => {
    if (item.type !== MAPELLI_TYPE) {
      return `${t('maintenancePeriod')}: ${values.period}`;
    }
    const distance = distanceFromMeters(item.attributes?.[MAPELLI_DISTANCE_KEY] || 0, distanceUnit);
    const parts = [];
    if (distance > 0) {
      const formatted = distance.toLocaleString(undefined, { maximumFractionDigits: 0 });
      parts.push(`${formatted} ${distanceUnitString(distanceUnit, t)}`);
    }
    if (item.period > 0) {
      parts.push(`${item.period / 86400000} ${t('sharedDays')}`);
    }
    return parts.length ? `${t('maintenanceEvery')} ${parts.join(' / ')}` : null;
  };

  const cardStart = (item, values) =>
    `${t('maintenanceStart')}: ${item.type === MAPELLI_TYPE ? dayjs(item.start).format('L') : values.start}`;

  const rowActions = (item) => (
    <CollectionActions
      itemId={item.id}
      editPath="/settings/maintenance"
      endpoint="maintenance"
      onReload={reload}
    />
  );

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'sharedMaintenance']}>
      <SearchHeader keyword={searchKeyword} setKeyword={setSearchKeyword} />
      {desktop ? (
        <Table className={classes.table}>
          <TableHead>
            <TableRow>
              <TableCell>{t('sharedName')}</TableCell>
              <TableCell>{t('sharedType')}</TableCell>
              <TableCell>{t('maintenanceStart')}</TableCell>
              <TableCell>{t('maintenancePeriod')}</TableCell>
              <TableCell>{t('maintenanceProgress')}</TableCell>
              <TableCell className={classes.columnAction} />
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map((item) => {
              const values = rowValues(item);
              return (
                <TableRow key={item.id}>
                  <TableCell>{item.name}</TableCell>
                  <TableCell>{values.type}</TableCell>
                  <TableCell>{values.start}</TableCell>
                  <TableCell>{values.period}</TableCell>
                  <TableCell>
                    {item.type === MAPELLI_TYPE && <MaintenanceProgress maintenanceId={item.id} />}
                  </TableCell>
                  <TableCell className={classes.columnAction} padding="none">
                    {rowActions(item)}
                  </TableCell>
                </TableRow>
              );
            })}
            {hasMore && (
              <TableShimmer ref={items.length > 0 ? sentinelRef : null} columns={6} endAction />
            )}
          </TableBody>
        </Table>
      ) : (
        <div className={cardClasses.cards}>
          {items.map((item) => {
            const values = rowValues(item);
            return (
              <Paper key={item.id} elevation={2} className={cardClasses.card}>
                <div className={cardClasses.cardHeader}>
                  <div className={cardClasses.cardTitle}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                      {item.name}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      {values.type}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      {cardPeriod(item, values)}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      {cardStart(item, values)}
                    </Typography>
                  </div>
                  {rowActions(item)}
                </div>
                {item.type === MAPELLI_TYPE && (
                  <MaintenanceProgress maintenanceId={item.id} touch />
                )}
              </Paper>
            );
          })}
          {hasMore && (
            <Skeleton
              ref={items.length > 0 ? sentinelRef : null}
              variant="rounded"
              height={160}
              sx={{ flexShrink: 0, borderRadius: 4 }}
            />
          )}
        </div>
      )}
      <AddFab editPath="/settings/maintenance" />
    </PageLayout>
  );
};

export default MaintenacesPage;
