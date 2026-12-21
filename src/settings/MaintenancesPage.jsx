import { useCallback, useReducer, useState } from 'react';
import dayjs from 'dayjs';
import { Table, TableRow, TableCell, TableHead, TableBody } from '@mui/material';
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
import fetchOrThrow from '../common/util/fetchOrThrow';
import { MAPELLI_TYPE, MAPELLI_DISTANCE_KEY, MAPELLI_CONSUMABLE_KEY } from './MaintenancePage';
import MaintenanceProgress from '../common/components/MaintenanceProgress';

const MaintenacesPage = () => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const positionAttributes = usePositionAttributes(t);

  const [reloadKey, reload] = useReducer((k) => k + 1, 0);
  const [items, setItems] = useState([]);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [hasMore, setHasMore] = useState(true);
  const units = useAttributeUnits();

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

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'sharedMaintenance']}>
      <SearchHeader keyword={searchKeyword} setKeyword={setSearchKeyword} />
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
                  <CollectionActions
                    itemId={item.id}
                    editPath="/settings/maintenance"
                    endpoint="maintenance"
                    onReload={reload}
                  />
                </TableCell>
              </TableRow>
            );
          })}
          {hasMore && (
            <TableShimmer ref={items.length > 0 ? sentinelRef : null} columns={6} endAction />
          )}
        </TableBody>
      </Table>
      <AddFab editPath="/settings/maintenance" />
    </PageLayout>
  );
};

export default MaintenacesPage;
