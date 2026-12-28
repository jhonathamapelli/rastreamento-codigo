import { useEffect, useMemo, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { ButtonBase, IconButton, Paper, Typography } from '@mui/material';
import { ThemeProvider, alpha, createTheme, useTheme } from '@mui/material/styles';
import { makeStyles } from 'tss-react/mui';
import CloseIcon from '@mui/icons-material/Close';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { useTranslation } from './LocalizationProvider';
import PositionValue from './PositionValue';
import MaintenanceProgress from './MaintenanceProgress';
import usePositionAttributes from '../attributes/usePositionAttributes';
import useFeatures from '../util/useFeatures';
import { formatStatus, getStatusColor } from '../util/formatter';
import mediaUrl from '../util/mediaUrl';
import { mapIconKey, mapIcons } from '../../map/core/preloadImages';

dayjs.extend(relativeTime);

const dragThreshold = 6;
const snapDistance = 40;

const useStyles = makeStyles()((theme, { bottom }) => ({
  root: {
    position: 'fixed',
    zIndex: 5,
    left: 0,
    right: 0,
    bottom,
    borderRadius: '22px 22px 0 0',
    overflow: 'hidden',
    paddingBottom: theme.spacing(1.5),
  },
  header: {
    touchAction: 'none',
    userSelect: 'none',
    cursor: 'grab',
    padding: theme.spacing(0, 2),
  },
  handle: {
    display: 'flex',
    justifyContent: 'center',
    width: '100%',
    padding: theme.spacing(1.25, 0),
    '&::before': {
      content: '""',
      width: 40,
      height: 4,
      borderRadius: 4,
      backgroundColor: theme.palette.text.disabled,
    },
  },
  title: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
  },
  image: {
    flexShrink: 0,
    width: 76,
    height: 56,
    borderRadius: 12,
    backgroundColor: theme.palette.action.hover,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    '& img': {
      width: '100%',
      height: '100%',
      objectFit: 'contain',
      pointerEvents: 'none',
    },
  },
  categoryIcon: {
    padding: theme.spacing(1.5),
    filter: theme.palette.mode === 'dark' ? 'brightness(0) invert(1)' : 'brightness(0)',
  },
  name: {
    flex: 1,
    minWidth: 0,
  },
  status: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.75),
  },
  dot: {
    flexShrink: 0,
    width: 8,
    height: 8,
    borderRadius: '50%',
  },
  close: {
    width: 44,
    height: 44,
    backgroundColor: theme.palette.action.hover,
  },
  actions: {
    display: 'grid',
    gridAutoFlow: 'column',
    gridAutoColumns: 'minmax(0, 1fr)',
    gap: theme.spacing(1),
    padding: theme.spacing(1.75, 2, 0),
    '@media (max-width: 359px)': {
      gap: theme.spacing(0.5),
      padding: theme.spacing(1.75, 1, 0),
    },
  },
  action: {
    flexDirection: 'column',
    gap: theme.spacing(0.75),
    borderRadius: 14,
    fontSize: '0.75rem',
    '@media (max-width: 359px)': {
      fontSize: '0.625rem',
    },
    color: theme.palette.text.primary,
    '&.Mui-disabled': {
      opacity: theme.palette.action.disabledOpacity,
    },
  },
  actionIcon: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 48,
    borderRadius: 14,
  },
  details: {
    overflowX: 'hidden',
    overflowY: 'auto',
    overscrollBehavior: 'contain',
    // deixa parte do mapa à vista; em tela deitada garante um mínimo para rolar
    maxHeight: `max(120px, calc(100dvh - ${bottom + 330}px))`,
  },
  detailsContent: {
    padding: theme.spacing(1, 2, 0),
  },
  row: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing(2),
    minHeight: 42,
    padding: theme.spacing(0.75, 0),
    borderBottom: `1px solid ${theme.palette.divider}`,
    color: theme.palette.text.primary,
    textDecoration: 'none',
  },
  value: {
    textAlign: 'right',
    overflowWrap: 'anywhere',
  },
}));

// Mapelli: no celular o cartão do veículo é uma gaveta. Fechada mostra nome e botões;
// puxando para cima (ou tocando no topo) aparecem os dados e a manutenção.
const StatusSheetContent = ({
  device,
  position,
  positionItems,
  actions,
  onClose,
  onExpand,
  defaultExpanded = false,
}) => {
  const theme = useTheme();
  const t = useTranslation();
  const features = useFeatures();
  const { classes, cx } = useStyles({
    bottom: features.disableTabs ? 0 : theme.dimensions.bottomBarHeight,
  });
  const positionAttributes = usePositionAttributes(t);

  const rootRef = useRef(null);
  const detailsRef = useRef(null);
  const contentRef = useRef(null);
  const dragRef = useRef(null);

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [contentHeight, setContentHeight] = useState(0);
  const [dragHeight, setDragHeight] = useState(null);

  const hasPosition = Boolean(position);
  const open = expanded && hasPosition;

  useEffect(() => {
    if (!hasPosition) {
      return undefined;
    }
    const observer = new ResizeObserver(() => setContentHeight(contentRef.current.offsetHeight));
    observer.observe(contentRef.current);
    return () => observer.disconnect();
  }, [hasPosition]);

  useEffect(() => {
    if (!open || !onExpand) {
      return undefined;
    }
    const { maxHeight } = getComputedStyle(detailsRef.current);
    const collapsedHeight = rootRef.current.offsetHeight - detailsRef.current.offsetHeight;
    onExpand(
      collapsedHeight + Math.min(contentRef.current.offsetHeight, parseFloat(maxHeight) || 0),
    );
    return () => onExpand(0);
  }, [open, onExpand]);

  const handlePointerDown = (event) => {
    if (!hasPosition || !event.isPrimary) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { y: event.clientY, height: detailsRef.current.offsetHeight, moved: false };
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }
    const delta = drag.y - event.clientY;
    if (drag.moved || Math.abs(delta) > dragThreshold) {
      drag.moved = true;
      setDragHeight(Math.min(contentHeight, Math.max(0, drag.height + delta)));
    }
  };

  const handlePointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }
    dragRef.current = null;
    setDragHeight(null);
    const delta = drag.y - event.clientY;
    if (!drag.moved) {
      setExpanded(!open);
    } else if (Math.abs(delta) > snapDistance) {
      setExpanded(delta > 0);
    }
  };

  const handlePointerCancel = () => {
    dragRef.current = null;
    setDragHeight(null);
  };

  const image = mediaUrl(device.uniqueId, device.attributes?.deviceImage);

  const statusText = () => {
    if (device.status !== 'online' && device.lastUpdate) {
      return dayjs(device.lastUpdate).fromNow();
    }
    const status = formatStatus(device.status, t);
    if (!position?.fixTime) {
      return status;
    }
    const time = dayjs(position.fixTime);
    return `${status} · ${time.format(time.isSame(dayjs(), 'day') ? 'HH:mm' : 'L HH:mm')}`;
  };

  const statusColor = theme.palette[getStatusColor(device.status)]?.main;

  const rowValue = (key) => {
    if (key === 'ignition' && typeof position.attributes.ignition === 'boolean') {
      return position.attributes.ignition ? 'Ligada' : 'Desligada';
    }
    const property = position.hasOwnProperty(key);
    return (
      <PositionValue
        position={position}
        property={property ? key : null}
        attribute={property ? null : key}
      />
    );
  };

  const dragging = dragHeight != null;
  const visible = dragging || open;

  return (
    <Paper elevation={8} className={classes.root} ref={rootRef}>
      <div
        className={classes.header}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <ButtonBase
          className={classes.handle}
          disableRipple
          disabled={!hasPosition}
          aria-label={open ? 'Recolher detalhes' : 'Mostrar detalhes'}
          aria-expanded={open}
          onClick={(event) => {
            // teclado e leitor de tela; o toque é tratado pelos eventos de ponteiro
            if (event.detail === 0) {
              setExpanded(!open);
            }
          }}
        />
        <div className={classes.title}>
          <div className={classes.image}>
            <img
              className={cx(!image && classes.categoryIcon)}
              src={image || mapIcons[mapIconKey(device.category)]}
              alt=""
            />
          </div>
          <div className={classes.name}>
            <Typography variant="h6" component="div" noWrap sx={{ lineHeight: 1.3 }}>
              {device.name}
            </Typography>
            <Typography
              variant="body2"
              color="textSecondary"
              component="div"
              className={classes.status}
            >
              <span className={classes.dot} style={{ backgroundColor: statusColor }} />
              {statusText()}
            </Typography>
          </div>
          <IconButton
            className={classes.close}
            onClick={onClose}
            onPointerDown={(event) => event.stopPropagation()}
            aria-label="Fechar"
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </div>
      </div>

      <div className={classes.actions}>
        {actions.map(({ key, label, title, icon, color, disabled, onClick }) => (
          <ButtonBase
            key={key}
            className={classes.action}
            onClick={onClick}
            disabled={disabled}
            aria-label={title || label}
          >
            <span
              className={classes.actionIcon}
              style={{
                color: color && theme.palette[color].main,
                backgroundColor: color
                  ? alpha(theme.palette[color].main, 0.2)
                  : theme.palette.action.hover,
              }}
            >
              {icon}
            </span>
            {label}
          </ButtonBase>
        ))}
      </div>

      {hasPosition && (
        <div
          ref={detailsRef}
          className={classes.details}
          style={{
            height: dragging ? dragHeight : open ? contentHeight : 0,
            visibility: visible ? 'visible' : 'hidden',
            transition: dragging ? 'none' : 'height 220ms ease-out, visibility 220ms',
          }}
        >
          <div ref={contentRef} className={classes.detailsContent}>
            {positionItems.map((key) => (
              <div key={key} className={classes.row}>
                <Typography variant="body2" color="textSecondary">
                  {positionAttributes[key]?.name || key}
                </Typography>
                <Typography variant="body2" component="div" className={classes.value}>
                  {rowValue(key)}
                </Typography>
              </div>
            ))}
            <RouterLink to={`/position/${position.id}`} className={classes.row}>
              <Typography variant="body2" color="textSecondary">
                {t('sharedShowDetails')}
              </Typography>
              <ChevronRightIcon fontSize="small" />
            </RouterLink>
            <MaintenanceProgress deviceId={device.id} touch />
          </div>
        </div>
      )}
    </Paper>
  );
};

const StatusSheet = (props) => {
  const theme = useTheme();
  const sheetTheme = useMemo(
    () =>
      createTheme({
        ...theme,
        palette: {
          ...theme.palette,
          primary: theme.palette.augmentColor({
            color: { main: theme.palette.mode === 'dark' ? '#00a0ff' : '#0070b8' },
          }),
        },
      }),
    [theme],
  );
  return (
    <ThemeProvider theme={sheetTheme}>
      <StatusSheetContent key={props.device.id} {...props} />
    </ThemeProvider>
  );
};

export default StatusSheet;
