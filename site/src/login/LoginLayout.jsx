import { useMemo } from 'react';
import { makeStyles } from 'tss-react/mui';
import { ThemeProvider, useTheme } from '@mui/material/styles';
import LogoImage from './LogoImage';
import loginTheme from './loginTheme';
import desktopBackground from '../resources/images/login-desktop.webp';
import mobileBackground from '../resources/images/login-mobile.webp';

const useStyles = makeStyles()((theme) => ({
  root: {
    position: 'relative',
    zIndex: 0,
    height: '100%',
    overflow: 'auto',
    display: 'flex',
    padding: theme.spacing(10, 2, 3),
    boxSizing: 'border-box',
    colorScheme: 'dark',
    color: theme.palette.text.primary,
    [theme.breakpoints.up('sm')]: {
      padding: theme.spacing(3),
    },
  },
  background: {
    position: 'fixed',
    zIndex: -1,
    inset: 0,
    background: `${theme.palette.background.default} url(${desktopBackground}) center / cover`,
    '@media (orientation: portrait)': {
      backgroundImage: `url(${mobileBackground})`,
    },
  },
  form: {
    position: 'relative',
    margin: 'auto',
    boxSizing: 'border-box',
    width: '100%',
    maxWidth: '430px',
    display: 'flex',
    flexDirection: 'column',
    padding: theme.spacing(3.5, 3, 3),
    borderRadius: '24px',
    // The blur sits on a pseudo-element: on the form itself it would trap fixed-position children
    '&::before': {
      content: '""',
      position: 'absolute',
      inset: 0,
      zIndex: -1,
      borderRadius: 'inherit',
      background: 'rgba(7, 22, 48, 0.8)',
      border: '1px solid rgba(127, 196, 255, 0.2)',
      backdropFilter: 'blur(14px)',
      boxShadow: '0 30px 80px rgba(1, 6, 15, 0.69)',
    },
    [theme.breakpoints.up('sm')]: {
      padding: theme.spacing(4.5, 4.75, 4),
    },
  },
}));

const LoginContent = ({ children }) => {
  const { classes } = useStyles();

  return (
    <main className={classes.root}>
      <div className={classes.background} />
      <form className={classes.form}>
        <LogoImage />
        {children}
      </form>
    </main>
  );
};

const LoginLayout = ({ children }) => {
  const theme = useTheme();
  const nestedTheme = useMemo(() => loginTheme(theme), [theme]);

  return (
    <ThemeProvider theme={nestedTheme}>
      <LoginContent>{children}</LoginContent>
    </ThemeProvider>
  );
};

export default LoginLayout;
