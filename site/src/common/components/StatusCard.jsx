import { useEffect, useState } from 'react';
import { geofencesActions } from '../../store';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import { Rnd } from 'react-rnd';
import {
  Card,
  CardContent,
  Typography,
  CardActions,
  IconButton,
  Table,
  TableBody,
  TableRow,
  TableCell,
  Menu,
  MenuItem,
  CardMedia,
  TableFooter,
  Link,
  Tooltip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Snackbar,
  Alert,
  useMediaQuery,
} from '@mui/material';
import { emphasize, useTheme } from '@mui/material/styles';
import { makeStyles } from 'tss-react/mui';
import CloseIcon from '@mui/icons-material/Close';
import RouteIcon from '@mui/icons-material/Route';
import BuildIcon from '@mui/icons-material/Build';
import SendIcon from '@mui/icons-material/Send';
import PendingIcon from '@mui/icons-material/Pending';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import AnchorIcon from '@mui/icons-material/Anchor';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';

import { useTranslation } from './LocalizationProvider';
import PositionValue from './PositionValue';
import MaintenanceProgress from './MaintenanceProgress';
import StatusSheet from './StatusSheet';
import { useManager, useRestriction } from '../util/permissions';
import useFeatures from '../util/useFeatures';
import usePositionAttributes from '../attributes/usePositionAttributes';
import { useCatch, useCatchCallback } from '../../reactHelper';
import { useAttributePreference } from '../util/preferences';
import fetchOrThrow from '../util/fetchOrThrow';
import mediaUrl from '../util/mediaUrl';

const useStyles = makeStyles()((theme, { desktopPadding }) => ({
  card: {
    pointerEvents: 'auto',
    width: theme.dimensions.popupMaxWidth,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing(1, 1, 0, 2),
    color: theme.palette.text.secondary,
  },
  media: {
    height: theme.dimensions.popupImageHeight,
    '& p': {
      color: theme.palette.text.primary,
      WebkitTextStroke: `2px ${theme.palette.background.paper}`,
      paintOrder: 'stroke fill',
    },
    '& button': {
      backgroundColor: theme.palette.background.paper,
      '&:hover': {
        backgroundColor: emphasize(
          theme.palette.background.paper,
          theme.palette.action.hoverOpacity,
        ),
      },
    },
  },
  content: {
    paddingTop: theme.spacing(1),
    paddingBottom: theme.spacing(1),
    maxHeight: theme.dimensions.cardContentMaxHeight,
    overflow: 'auto',
  },
  icon: {
    width: '25px',
    height: '25px',
    filter: 'brightness(0) invert(1)',
  },
  table: {
    '& .MuiTableCell-sizeSmall': {
      paddingLeft: 0,
      paddingRight: 0,
    },
    '& .MuiTableCell-sizeSmall:first-of-type': {
      paddingRight: theme.spacing(1),
    },
  },
  cell: {
    borderBottom: 'none',
  },
  actions: {
    justifyContent: 'space-between',
  },
  root: {
    pointerEvents: 'none',
    position: 'fixed',
    zIndex: 5,
    left: `calc(50% + ${desktopPadding} / 2)`,
    bottom: theme.spacing(3),
    transform: 'translateX(-50%)',
  },
}));

const StatusRow = ({ name, content }) => {
  const { classes } = useStyles({ desktopPadding: 0 });

  return (
    <TableRow>
      <TableCell className={classes.cell}>
        <Typography variant="body2">{name}</Typography>
      </TableCell>
      <TableCell className={classes.cell}>
        <Typography variant="body2" color="textSecondary">
          {content}
        </Typography>
      </TableCell>
    </TableRow>
  );
};

const StatusCard = ({
  deviceId,
  position,
  onClose,
  disableActions,
  desktopPadding = 0,
  onExpand,
}) => {
  const { classes, cx } = useStyles({ desktopPadding });
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const t = useTranslation();
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  const readonly = useRestriction('readonly');
  const manager = useManager();
  const features = useFeatures();

  const shareDisabled = useSelector((state) => state.session.server.attributes.disableShare);
  const user = useSelector((state) => state.session.user);
  const device = useSelector((state) => state.devices.items[deviceId]);

  const deviceImage = device?.attributes?.deviceImage;

  const positionAttributes = usePositionAttributes(t);
  const positionItems = useAttributePreference(
    'positionItems',
    'fixTime,address,speed,totalDistance',
  );

  const navigationAppLink = useAttributePreference('navigationAppLink');
  const navigationAppTitle = useAttributePreference('navigationAppTitle');

  const [anchorEl, setAnchorEl] = useState(null);
  const [anchorMessage, setAnchorMessage] = useState('');
  const [blockSending, setBlockSending] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);

  const [anchorSending, setAnchorSending] = useState(false);
  const [anchorState, setAnchorState] = useState({
    active: false,
    blockPending: false,
    blocked: null,
  });
  useEffect(() => {
    let cancelled = false;

    const loadAnchorState = async () => {
      try {
        const response = await fetchOrThrow(`api/mapelli-anchor?deviceId=${deviceId}`);
        const result = await response.json();

        if (!cancelled) {
          setAnchorState(result);

          const geofencesResponse = await fetchOrThrow('api/geofences');
          dispatch(geofencesActions.refresh(await geofencesResponse.json()));
        }
      } catch {
        // Mantém o último estado se houver falha temporária.
      }
    };

    loadAnchorState();
    const interval = setInterval(loadAnchorState, 3000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [deviceId, dispatch]);
  const [localBlocked, setLocalBlocked] = useState(
    () => localStorage.getItem(`mapelliBlocked-${deviceId}`) === 'true',
  );

  const savedBlocked = device?.attributes?.blocked;

  const isBlocked =
    anchorState.blocked != null
      ? anchorState.blocked === true || anchorState.blocked === 'true'
      : savedBlocked != null
        ? savedBlocked === true || savedBlocked === 'true'
        : localBlocked;
  const handleBlockToggle = useCatch(async () => {
    const nextBlocked = !isBlocked;

    setBlockSending(true);

    try {
      await fetchOrThrow('api/commands/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          deviceId: Number(deviceId),
          type: nextBlocked ? 'engineStop' : 'engineResume',
        }),
      });

      setAnchorState((current) => ({
        ...current,
        blocked: nextBlocked,
      }));
      setLocalBlocked(nextBlocked);
      localStorage.setItem(`mapelliBlocked-${deviceId}`, String(nextBlocked));
      setBlockDialogOpen(false);
    } finally {
      setBlockSending(false);
    }
  });

  const handleAnchorToggle = useCatch(async () => {
    setAnchorSending(true);

    try {
      const response = await fetchOrThrow(`api/mapelli-anchor?deviceId=${deviceId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: anchorState.active ? 'disable' : 'enable',
          userId: user.id,
          latitude: position.latitude,
          longitude: position.longitude,
        }),
      });

      const result = await response.json();
      setAnchorState(result);
      setAnchorMessage(result.active ? 'Âncora ativada!!' : 'Âncora desativada');
    } finally {
      setAnchorSending(false);
    }
  });
  const handleGeofence = useCatchCallback(async () => {
    const newItem = {
      name: t('sharedGeofence'),
      area: `CIRCLE (${position.latitude} ${position.longitude}, 50)`,
    };

    const response = await fetchOrThrow('api/geofences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(newItem),
    });

    const item = await response.json();

    await fetchOrThrow('api/permissions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        deviceId: position.deviceId,
        geofenceId: item.id,
      }),
    });

    navigate(`/settings/geofence/${item.id}`);
  }, [navigate, position, t]);

  const visibleItems = position
    ? positionItems
        .split(',')
        .filter((key) => position.hasOwnProperty(key) || position.attributes.hasOwnProperty(key))
    : [];

  const blockTitle = isBlocked ? 'Desbloquear veículo' : 'Bloquear veículo';

  let anchorTitle = 'Ativar âncora de 100 metros';
  let anchorColor;
  if (anchorState.blockPending) {
    anchorTitle = 'Fora da área — bloqueio pendente';
    anchorColor = 'error';
  } else if (anchorState.active) {
    anchorTitle = 'Desativar âncora';
    anchorColor = 'warning';
  }

  const sheetActions = [
    {
      key: 'replay',
      label: 'Trajeto',
      icon: <RouteIcon />,
      disabled: disableActions || !position,
      onClick: () => navigate(`/replay?deviceId=${deviceId}`),
    },
    ...(!readonly && !features.disableMaintenance
      ? [
          {
            key: 'maintenance',
            label: t('sharedMaintenance'),
            icon: <BuildIcon />,
            disabled: disableActions,
            onClick: () => navigate('/settings/maintenances'),
          },
        ]
      : []),
    {
      key: 'block',
      label: isBlocked ? 'Desbloquear' : 'Bloquear',
      title: blockTitle,
      icon: isBlocked ? <LockIcon /> : <LockOpenIcon />,
      color: isBlocked ? 'error' : 'success',
      disabled: blockSending || !position,
      onClick: () => setBlockDialogOpen(true),
    },
    {
      key: 'anchor',
      label: 'Âncora',
      title: anchorTitle,
      icon: <AnchorIcon />,
      color: anchorColor,
      disabled: anchorSending || !position,
      onClick: handleAnchorToggle,
    },
    {
      key: 'extra',
      label: 'Mais',
      icon: <MoreHorizIcon />,
      disabled: !position,
      onClick: (event) => setAnchorEl(event.currentTarget),
    },
  ];

  return (
    <>
      {!desktop && device && (
        <StatusSheet
          device={device}
          position={position}
          positionItems={visibleItems}
          actions={sheetActions}
          onClose={onClose}
          onExpand={onExpand}
          defaultExpanded={disableActions}
        />
      )}
      <div className={classes.root}>
        {desktop && device && (
          <Rnd
            default={{
              x: 0,
              y: 0,
              width: 'auto',
              height: 'auto',
            }}
            enableResizing={false}
            dragHandleClassName="draggable-header"
            style={{ position: 'relative' }}
          >
            <Card elevation={3} className={classes.card}>
              <CardMedia
                className={cx('draggable-header', deviceImage && classes.media)}
                image={mediaUrl(device?.uniqueId, deviceImage)}
              >
                <div className={classes.header}>
                  <Typography variant="body2" color="inherit">
                    {device.name}
                  </Typography>

                  <IconButton size="small" color="inherit" onClick={onClose} onTouchStart={onClose}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </div>
              </CardMedia>

              {position && (
                <CardContent className={classes.content}>
                  <Table size="small" className={classes.table}>
                    <TableBody>
                      {visibleItems.map((key) => (
                        <StatusRow
                          key={key}
                          name={positionAttributes[key]?.name || key}
                          content={
                            <PositionValue
                              position={position}
                              property={position.hasOwnProperty(key) ? key : null}
                              attribute={position.hasOwnProperty(key) ? null : key}
                            />
                          }
                        />
                      ))}
                    </TableBody>

                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={2} className={classes.cell}>
                          <Typography variant="body2">
                            <Link component={RouterLink} to={`/position/${position.id}`}>
                              {t('sharedShowDetails')}
                            </Link>
                          </Typography>
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                  <MaintenanceProgress deviceId={deviceId} />
                </CardContent>
              )}

              <CardActions className={classes.actions} disableSpacing>
                <Tooltip title={t('sharedExtra')}>
                  <IconButton
                    color="secondary"
                    onClick={(event) => setAnchorEl(event.currentTarget)}
                    disabled={!position}
                  >
                    <PendingIcon />
                  </IconButton>
                </Tooltip>

                <Tooltip title={t('reportReplay')}>
                  <IconButton
                    onClick={() => navigate(`/replay?deviceId=${deviceId}`)}
                    disabled={disableActions || !position}
                  >
                    <RouteIcon />
                  </IconButton>
                </Tooltip>

                <Tooltip title={t('commandTitle')}>
                  <IconButton
                    onClick={() => navigate(`/settings/device/${deviceId}/command`)}
                    disabled={disableActions}
                  >
                    <SendIcon />
                  </IconButton>
                </Tooltip>

                <Tooltip title={blockTitle}>
                  <IconButton
                    color={isBlocked ? 'error' : 'success'}
                    onClick={() => setBlockDialogOpen(true)}
                    disabled={blockSending || !position}
                  >
                    {isBlocked ? <LockIcon /> : <LockOpenIcon />}{' '}
                  </IconButton>
                </Tooltip>
                <Tooltip title={anchorTitle}>
                  <IconButton
                    color={anchorColor || 'default'}
                    onClick={handleAnchorToggle}
                    disabled={anchorSending || !position}
                  >
                    <AnchorIcon />
                  </IconButton>
                </Tooltip>
              </CardActions>
            </Card>
          </Rnd>
        )}
      </div>

      {position && (
        <Menu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={() => setAnchorEl(null)}
          onClick={() => setAnchorEl(null)}
        >
          <MenuItem
            onClick={() => navigate(`/stream?deviceId=${deviceId}`)}
            disabled={position.protocol !== 'jt808'}
          >
            {t('linkLiveVideo')}
          </MenuItem>

          {!readonly && <MenuItem onClick={handleGeofence}>{t('sharedCreateGeofence')}</MenuItem>}

          <MenuItem
            component="a"
            target="_blank"
            href={`https://www.google.com/maps/search/?api=1&query=${position.latitude}%2C${position.longitude}`}
          >
            {t('linkGoogleMaps')}
          </MenuItem>

          <MenuItem
            component="a"
            target="_blank"
            href={`https://maps.apple.com/?ll=${position.latitude},${position.longitude}`}
          >
            {t('linkAppleMaps')}
          </MenuItem>

          <MenuItem
            component="a"
            target="_blank"
            href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${position.latitude}%2C${position.longitude}&heading=${position.course}`}
          >
            {t('linkStreetView')}
          </MenuItem>

          {navigationAppTitle && navigationAppLink && (
            <MenuItem
              component="a"
              target="_blank"
              href={navigationAppLink
                .replace('{latitude}', position.latitude)
                .replace('{longitude}', position.longitude)}
            >
              {navigationAppTitle}
            </MenuItem>
          )}

          {!desktop && manager && !disableActions && (
            <MenuItem onClick={() => navigate(`/settings/device/${deviceId}/command`)}>
              {t('commandTitle')}
            </MenuItem>
          )}

          {!shareDisabled && !user.temporary && (
            <MenuItem onClick={() => navigate(`/settings/device/${deviceId}/share`)}>
              <Typography color="secondary">{t('sharedShare')}</Typography>
            </MenuItem>
          )}
        </Menu>
      )}
      <Dialog
        open={blockDialogOpen}
        onClose={() => {
          if (!blockSending) {
            setBlockDialogOpen(false);
          }
        }}
      >
        <DialogTitle>{isBlocked ? 'Confirmar desbloqueio' : 'Confirmar bloqueio'}</DialogTitle>

        <DialogContent>
          <DialogContentText>
            {isBlocked
              ? 'Deseja realmente desbloquear este veículo?'
              : 'Deseja realmente bloquear este veículo?'}
          </DialogContentText>
        </DialogContent>

        <DialogActions>
          <Button onClick={() => setBlockDialogOpen(false)} disabled={blockSending}>
            Cancelar
          </Button>

          <Button
            variant="contained"
            color={isBlocked ? 'success' : 'error'}
            onClick={handleBlockToggle}
            disabled={blockSending}
            autoFocus
          >
            {blockSending ? 'Enviando...' : isBlocked ? 'Desbloquear' : 'Bloquear'}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={Boolean(anchorMessage)}
        autoHideDuration={4000}
        onClose={() => setAnchorMessage('')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="success" variant="filled" onClose={() => setAnchorMessage('')}>
          {anchorMessage}
        </Alert>
      </Snackbar>
    </>
  );
};

export default StatusCard;
