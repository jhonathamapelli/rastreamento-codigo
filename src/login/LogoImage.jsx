import { useTheme, useMediaQuery } from '@mui/material';
import { useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

const useStyles = makeStyles()((theme, { expanded }) => ({
  image: {
    alignSelf: 'center',
    maxWidth: '420px',
    maxHeight: '280px',
    width: '70%',
    height: 'auto',
    margin: theme.spacing(2),
  },
  fallbackImage: {
    filter:
      theme.palette.mode === 'light' && !expanded
        ? 'brightness(0) saturate(100%) invert(17%) sepia(24%) saturate(1325%) hue-rotate(173deg) brightness(89%) contrast(91%)'
        : 'none',
  },
}));

const LogoImage = () => {
  const theme = useTheme();
  const expanded = !useMediaQuery(theme.breakpoints.down('lg'));
  const { classes } = useStyles({ expanded });

  const logo = useSelector((state) => state.session.server.attributes?.logo);
  const logoInverted = useSelector((state) => state.session.server.attributes?.logoInverted);

  if (logo) {
    if (expanded && logoInverted) {
      return <img className={classes.image} src={logoInverted} alt="" />;
    }
    return (
      <img
        className={`${classes.image} ${classes.fallbackImage}`}
        src={logo}
        alt="Mapelli Rastreamento"
      />
    );
  }
  return (
    <img
      className={`${classes.image} ${classes.fallbackImage}`}
      src="/mapelli.png"
      alt="Mapelli Rastreamento"
    />
  );
};

export default LogoImage;
