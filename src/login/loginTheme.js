import { createTheme } from '@mui/material/styles';
import baseComponents from '../common/theme/components';

const fieldBackground = 'rgba(5, 15, 33, 0.66)';

// Login pages always use the dark Mapelli look, regardless of the user theme.
export default (theme) =>
  createTheme({
    direction: theme.direction,
    typography: { fontFamily: theme.typography.fontFamily },
    dimensions: theme.dimensions,
    palette: {
      mode: 'dark',
      background: { default: '#071225', paper: '#0a1a33' },
      primary: { main: '#5cc0ff' },
      secondary: { main: '#00a0ff', contrastText: '#03132b' },
      error: { main: '#ff7d86' },
      text: { primary: '#eef5ff', secondary: '#a9bdd8' },
      neutral: theme.palette.neutral,
      geometry: theme.palette.geometry,
      alwaysDark: theme.palette.alwaysDark,
    },
    components: {
      ...baseComponents,
      MuiInputLabel: {
        defaultProps: { shrink: true },
        styleOverrides: {
          root: {
            position: 'relative',
            transform: 'none',
            marginBottom: 7,
            fontSize: 14,
            fontWeight: 500,
            color: '#c0d1e8',
          },
        },
      },
      MuiFormLabel: { styleOverrides: { asterisk: { display: 'none' } } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            backgroundColor: fieldBackground,
            '& input': { height: 52, boxSizing: 'border-box', fontSize: 16 },
            '& input:-webkit-autofill': {
              WebkitBoxShadow: '0 0 0 100px #07152c inset',
              WebkitTextFillColor: '#eef5ff',
              borderRadius: 12,
            },
          },
          notchedOutline: {
            top: 0,
            borderColor: 'rgba(255, 255, 255, 0.2)',
            '& legend': { display: 'none' },
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: { textTransform: 'none', borderRadius: 12 },
          contained: { height: 54, fontSize: 17, fontWeight: 700, boxShadow: 'none' },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            '&.MuiAlert-colorError': {
              backgroundColor: 'rgba(255, 90, 102, 0.12)',
              border: '1px solid rgba(255, 125, 134, 0.4)',
              color: '#ffd5d8',
            },
          },
        },
      },
    },
  });
