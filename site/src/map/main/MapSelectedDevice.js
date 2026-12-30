import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useMediaQuery, useTheme } from '@mui/material';
import useFeatures from '../../common/util/useFeatures';
import dimensions from '../../common/theme/dimensions';
import { map } from '../core/MapView';
import { usePrevious } from '../../reactHelper';
import { useAttributePreference } from '../../common/util/preferences';
import { toMapCoordinates } from '../core/mapUtil';

const MapSelectedDevice = ({ sheetHeight = 0 }) => {
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const features = useFeatures();
  const currentTime = useSelector((state) => state.devices.selectTime);
  const currentId = useSelector((state) => state.devices.selectedId);
  const previousTime = usePrevious(currentTime);
  const previousId = usePrevious(currentId);

  const selectZoom = useAttributePreference('web.selectZoom', 10);
  const mapFollow = useAttributePreference('mapFollow', false);

  const position = useSelector((state) => state.session.positions[currentId]);

  const previousPosition = usePrevious(position);
  const previousSheetHeight = usePrevious(sheetHeight);

  // altura do mapa coberta pelo cartão (computador) ou pela gaveta (celular)
  let coveredHeight = 0;
  if (!features.disableStatusCard) {
    coveredHeight = desktop ? dimensions.popupMapOffset : sheetHeight || dimensions.sheetHeight;
  }

  useEffect(() => {
    const positionChanged =
      position &&
      (!previousPosition ||
        position.latitude !== previousPosition.latitude ||
        position.longitude !== previousPosition.longitude);

    if (
      (currentId !== previousId ||
        currentTime !== previousTime ||
        (mapFollow && positionChanged)) &&
      position
    ) {
      map.easeTo({
        center: toMapCoordinates(position.longitude, position.latitude),
        zoom: Math.max(map.getZoom(), selectZoom),
        offset: [0, -coveredHeight / 2],
      });
    } else if (
      position &&
      previousSheetHeight !== undefined &&
      sheetHeight !== previousSheetHeight
    ) {
      // gaveta abriu ou fechou: mantém o veículo na parte visível do mapa
      map.easeTo({
        center: toMapCoordinates(position.longitude, position.latitude),
        zoom: map.isZooming() ? Math.max(map.getZoom(), selectZoom) : map.getZoom(),
        offset: [0, -coveredHeight / 2],
      });
    }
  }, [
    currentId,
    previousId,
    currentTime,
    previousTime,
    mapFollow,
    position,
    previousPosition,
    selectZoom,
    coveredHeight,
    sheetHeight,
    previousSheetHeight,
  ]);

  return null;
};

export default MapSelectedDevice;
