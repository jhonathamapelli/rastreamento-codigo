import { useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

const useStyles = makeStyles()((theme) => ({
  image: {
    alignSelf: 'center',
    width: '260px',
    maxWidth: '85%',
    height: '118px',
    objectFit: 'contain',
    marginBottom: theme.spacing(2.5),
  },
  // mapelli.png has wide transparent margins above and below the logo
  defaultImage: {
    objectFit: 'cover',
  },
}));

const LogoImage = () => {
  const { classes, cx } = useStyles();

  const logo = useSelector((state) => state.session.server.attributes?.logo);
  const logoInverted = useSelector((state) => state.session.server.attributes?.logoInverted);
  const customLogo = logoInverted || logo;

  return (
    <img
      className={cx(classes.image, !customLogo && classes.defaultImage)}
      src={customLogo || 'mapelli.png'}
      alt="Mapelli Rastreamento"
    />
  );
};

export default LogoImage;
