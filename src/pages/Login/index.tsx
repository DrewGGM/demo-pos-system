import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  TextField,
  Button,
  Typography,
  Alert,
  Grid,
  IconButton,
  InputAdornment,
  ToggleButtonGroup,
  ToggleButton,
  CircularProgress,
  Avatar,
  Divider,
  Link,
  Stack,
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  Lock as LockIcon,
  Person as PersonIcon,
  Pin as PinIcon,
  Restaurant as RestaurantIcon,
  PointOfSale as CashierIcon,
  AdminPanelSettings as AdminIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks';

import { wailsConfigService } from '../../services/wailsConfigService';

import { reiniciarDemo } from '../../services/mockBackend';
type LoginMode = 'credentials' | 'pin';

// Usuarios de ejemplo de la demo (SEED_EMPLOYEES en mockBackend). Se muestran
// en la pantalla porque la demo es publica: nadie deberia tener que buscar
// la clave en el README para poder probarla.
const USUARIOS_DEMO = [
  { rol: 'administrador', usuario: 'admin', clave: 'admin', pin: '12345', icono: <AdminIcon /> },
  { rol: 'cajero', usuario: 'cajero', clave: 'cajero', pin: '11111', icono: <CashierIcon /> },
];

interface RestaurantConfig {
  name?: string;
  logo?: string;
  business_name?: string;
}

const Login: React.FC = () => {
  const navigate = useNavigate();
  const { login, loginWithPIN, isAuthenticated, cashRegisterId } = useAuth();
  const [mode, setMode] = useState<LoginMode>('credentials');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [restaurantConfig, setRestaurantConfig] = useState<RestaurantConfig | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pin, setPin] = useState('');

  const pinPad = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];

  useEffect(() => {
    const loadRestaurantConfig = async () => {
      try {
        const config = await wailsConfigService.getRestaurantConfig();
        if (config) {
          setRestaurantConfig(config);
        }
      } catch (error) {
      }
    };
    loadRestaurantConfig();
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      if (!cashRegisterId) {
        navigate('/cash-register');
      } else {
        navigate('/dashboard');
      }
    }
  }, [isAuthenticated, cashRegisterId, navigate]);

  const handleCredentialsLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username || !password) {
      setError('Por favor ingrese usuario y contraseña');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await login(username, password);
    } catch (err: any) {
      setError(err.message || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  const entrarComo = async (usuario: string, clave: string) => {
    setLoading(true);
    setError('');
    try {
      await login(usuario, clave);
    } catch (err: any) {
      setError(
        `${err.message || 'Error al iniciar sesión'}. Si cambiaste la contraseña en esta demo, ` +
        'usa la nueva o reinicia la demo con el enlace de abajo.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePinLogin = async () => {
    if (pin.length < 4) {
      setError('El PIN debe tener al menos 4 dígitos');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await loginWithPIN(pin);
    } catch (err: any) {
      setError(err.message || 'PIN incorrecto');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  // El teclado NO envia solo.
  //
  // Antes, al pulsar el cuarto digito se programaba un `handlePinLogin()` a los
  // 100 ms. Esa funcion venia del render anterior, donde `pin` todavia tenia
  // TRES digitos, asi que entraba por la rama `pin.length < 4` y respondia
  // "El PIN debe tener al menos 4 digitos" — con cuatro digitos en pantalla.
  // Y aunque la cifra hubiera sido la buena, enviar a los cuatro digitos rompe
  // cualquier PIN de cinco o seis (los del propio seed son de cinco): el
  // sistema los admite de 4 a 6, y nadie puede adivinar cuando termino de
  // teclear. Se entra con el boton "Ingresar", que ya se habilita a los cuatro.
  const handlePinPadClick = (value: string) => {
    if (value === 'C') {
      setPin('');
      setError('');
      return;
    }
    if (value === '⌫') {
      setPin(pin.slice(0, -1));
      return;
    }
    if (pin.length < 6) setPin(pin + value);
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        overflow: 'hidden',
        padding: 2,
        // Layered "mesh" background: a deep brand-derived base gradient with
        // soft radial glows for depth. Derived from the active theme so it
        // follows the chosen color preset.
        background: (t) => `
          radial-gradient(circle at 15% 20%, ${t.palette.primary.light}66 0%, transparent 45%),
          radial-gradient(circle at 85% 15%, ${t.palette.secondary.main}55 0%, transparent 40%),
          radial-gradient(circle at 75% 85%, ${t.palette.primary.main}55 0%, transparent 45%),
          linear-gradient(150deg, ${t.palette.primary.dark} 0%, #1A1030 60%, #0E0A1A 100%)
        `,
        // Subtle vignette to focus the card.
        '&::after': {
          content: '""',
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.35) 100%)',
          pointerEvents: 'none',
        },
      }}
    >
      <Card sx={{ maxWidth: 450, width: '100%', boxShadow: '0 24px 70px rgba(0,0,0,0.45)', borderRadius: 3, position: 'relative', zIndex: 1 }}>
        <CardContent sx={{ p: 4 }}>
          <Box sx={{ textAlign: 'center', mb: 4 }}>
            {restaurantConfig?.logo ? (
              <Avatar
                src={restaurantConfig.logo}
                alt={restaurantConfig.name || 'Restaurant'}
                sx={{
                  width: 100,
                  height: 100,
                  mx: 'auto',
                  mb: 2,
                  border: '2px solid',
                  borderColor: 'primary.main',
                }}
              />
            ) : (
              <RestaurantIcon sx={{ fontSize: 60, color: 'primary.main', mb: 2 }} />
            )}
            <Typography variant="h4" component="h1" gutterBottom>
              {restaurantConfig?.name || restaurantConfig?.business_name || 'LyrooPOS'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Demo de LyrooPOS · punto de venta
            </Typography>
          </Box>

          <Box
            sx={{
              mb: 3, p: 2, borderRadius: 2,
              bgcolor: (th) => `${th.palette.primary.main}12`,
              border: '1px solid', borderColor: (th) => `${th.palette.primary.main}33`,
            }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              Prueba la demo con un clic
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              Los datos son de ejemplo y todo lo que hagas se guarda solo en este navegador.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              {USUARIOS_DEMO.map((u) => (
                <Button
                  key={u.usuario}
                  fullWidth
                  variant={u.usuario === 'admin' ? 'contained' : 'outlined'}
                  startIcon={u.icono}
                  disabled={loading}
                  onClick={() => entrarComo(u.usuario, u.clave)}
                >
                  Entrar como {u.rol}
                </Button>
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5 }}>
              {USUARIOS_DEMO.map((u) => `${u.rol[0].toUpperCase()}${u.rol.slice(1)}: ${u.usuario} / ${u.clave}, PIN ${u.pin}`).join(' · ')}
            </Typography>
            <Link component="button" type="button" variant="caption" onClick={() => reiniciarDemo(true)} sx={{ mt: 0.5 }}>
              ¿Cambiaste la clave y no la recuerdas? Reinicia la demo
            </Link>
          </Box>

          <Divider sx={{ mb: 3 }}>
            <Typography variant="caption" color="text.secondary">o ingresa con usuario o PIN</Typography>
          </Divider>

          <ToggleButtonGroup
            value={mode}
            exclusive
            onChange={(_, value) => value && setMode(value)}
            fullWidth
            sx={{ mb: 3 }}
          >
            <ToggleButton value="credentials">
              <PersonIcon sx={{ mr: 1 }} />
              Usuario
            </ToggleButton>
            <ToggleButton value="pin">
              <PinIcon sx={{ mr: 1 }} />
              PIN Rápido
            </ToggleButton>
          </ToggleButtonGroup>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {mode === 'credentials' && (
            <form onSubmit={handleCredentialsLogin}>
              <TextField
                fullWidth
                label="Usuario"
                variant="outlined"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <PersonIcon />
                    </InputAdornment>
                  ),
                }}
                sx={{ mb: 2 }}
                disabled={loading}
              />

              <TextField
                fullWidth
                label="Contraseña"
                type={showPassword ? 'text' : 'password'}
                variant="outlined"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockIcon />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        onClick={() => setShowPassword(!showPassword)}
                        edge="end"
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      >
                        {showPassword ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={{ mb: 3 }}
                disabled={loading}
              />

              <Button
                fullWidth
                type="submit"
                variant="contained"
                size="large"
                disabled={loading}
                sx={{ mb: 2 }}
              >
                {loading ? <CircularProgress size={24} /> : 'Iniciar Sesión'}
              </Button>
            </form>
          )}

          {mode === 'pin' && (
            <>
              <Box sx={{ mb: 3 }}>
                <TextField
                  fullWidth
                  label="PIN"
                  type="password"
                  variant="outlined"
                  value={pin}
                  InputProps={{
                    readOnly: true,
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockIcon />
                      </InputAdornment>
                    ),
                  }}
                  sx={{ mb: 2 }}
                  disabled={loading}
                />

                <Grid container spacing={1}>
                  {pinPad.map((digit) => (
                    <Grid item xs={4} key={digit}>
                      <Button
                        fullWidth
                        variant="outlined"
                        onClick={() => handlePinPadClick(digit)}
                        aria-label={digit === 'C' ? 'Borrar PIN' : digit === '⌫' ? 'Borrar último dígito' : digit}
                        sx={{
                          height: 60,
                          fontSize: '1.25rem',
                          fontWeight: 'bold',
                        }}
                        disabled={loading}
                      >
                        {digit}
                      </Button>
                    </Grid>
                  ))}
                </Grid>
              </Box>

              <Button
                fullWidth
                variant="contained"
                size="large"
                onClick={handlePinLogin}
                disabled={loading || pin.length < 4}
              >
                {loading ? <CircularProgress size={24} /> : 'Ingresar'}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </Box>
  );
};

export default Login;
