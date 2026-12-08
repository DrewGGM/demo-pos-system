import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Grid,
  Box,
  Typography,
  Paper,
} from '@mui/material';
import {
  Backspace as BackspaceIcon,
  Clear as ClearIcon,
  Check as CheckIcon,
  Close as CloseIcon,
  Scale as ScaleIcon,
} from '@mui/icons-material';
import { roundWeightMoney } from '../../utils/weightRounding';

import { formatMoney } from '../../utils/money';
interface WeightInputDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (weight: number) => void;
  productName: string;
  pricePerKg: number;
  /** RestaurantConfig.weight_rounding_mode: 'nearest' | 'up' | 'down'. */
  roundingMode?: string;
}

// Contraparte por peso de PriceInputDialog: el cajero lee el peso en la
// pantalla de la balanza y lo teclea en kg. Muestra en vivo "peso x $/kg =
// total" para que lo que se va a cobrar se vea antes de confirmar.
//
// En la app de escritorio la balanza puede dictar el peso sola; en la demo no
// hay hardware, asi que siempre se teclea — que es ademas el camino de
// respaldo que usa la app real cuando la balanza no responde.
const WeightInputDialog: React.FC<WeightInputDialogProps> = ({
  open,
  onClose,
  onConfirm,
  productName,
  pricePerKg,
  roundingMode,
}) => {
  const [weight, setWeight] = useState('');

  React.useEffect(() => {
    if (open) setWeight('');
  }, [open]);

  const handleNumberClick = (num: string) => {
    if (num === '.' && weight.includes('.')) return;
    // Up to 3 decimals (grams). A scale reports at most g precision.
    if (weight.includes('.')) {
      const decimalPart = weight.split('.')[1];
      if (decimalPart && decimalPart.length >= 3) return;
    }
    setWeight(weight + num);
  };

  const handleBackspace = () => setWeight(weight.slice(0, -1));
  const handleClear = () => setWeight('');

  const weightValue = parseFloat(weight);
  const isValid = weight !== '' && !isNaN(weightValue) && weightValue > 0;
  const total = isValid ? roundWeightMoney(weightValue * pricePerKg, roundingMode) : 0;

  const handleConfirm = () => {
    if (!isValid) return;
    onConfirm(weightValue);
    onClose();
  };

  // Physical keyboard support: the on-screen keypad is for touch screens, but a
  // cashier reading the scale and typing wants the real keyboard too. Digits and
  // "." / "," append, Backspace deletes, Enter confirms, Escape cancels. Listed
  // deps keep the handlers using the current weight.
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleNumberClick(e.key);
        e.preventDefault();
      } else if (e.key === '.' || e.key === ',') {
        handleNumberClick('.');
        e.preventDefault();
      } else if (e.key === 'Backspace') {
        handleBackspace();
        e.preventDefault();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleConfirm();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, weight]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <ScaleIcon color="primary" />
          <Box>
            <Typography variant="h6">Ingresar Peso</Typography>
            <Typography variant="body2" color="text.secondary">
              {productName} · {formatMoney(pricePerKg)}/kg
            </Typography>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent>
        <Paper
          elevation={0}
          sx={{ p: 2, mb: 2, backgroundColor: 'primary.main', color: 'primary.contrastText', textAlign: 'center' }}
        >
          <Typography variant="h3" color="inherit" sx={{ fontWeight: 700 }}>
            {weight || '0'} <Typography component="span" variant="h5" color="inherit">kg</Typography>
          </Typography>
          <Typography variant="h6" color="inherit" sx={{ mt: 0.5, opacity: 0.85 }}>
            = {formatMoney(total)}
          </Typography>
        </Paper>

        <Grid container spacing={1}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <Grid item xs={4} key={num}>
              <Button
                fullWidth
                variant="outlined"
                size="large"
                onClick={() => handleNumberClick(num)}
                sx={{ height: 60, fontSize: '1.5rem' }}
              >
                {num}
              </Button>
            </Grid>
          ))}

          <Grid item xs={4}>
            <Button
              fullWidth
              variant="outlined"
              size="large"
              onClick={() => handleNumberClick('.')}
              sx={{ height: 60, fontSize: '1.5rem' }}
              disabled={weight.includes('.')}
            >
              .
            </Button>
          </Grid>

          <Grid item xs={4}>
            <Button
              fullWidth
              variant="outlined"
              size="large"
              onClick={() => handleNumberClick('0')}
              sx={{ height: 60, fontSize: '1.5rem' }}
            >
              0
            </Button>
          </Grid>

          <Grid item xs={4}>
            <Button
              fullWidth
              variant="outlined"
              size="large"
              onClick={handleBackspace}
              sx={{ height: 60 }}
              disabled={weight === ''}
            >
              <BackspaceIcon />
            </Button>
          </Grid>

          <Grid item xs={12}>
            <Button
              fullWidth
              variant="outlined"
              color="error"
              startIcon={<ClearIcon />}
              onClick={handleClear}
              sx={{ height: 50 }}
              disabled={weight === ''}
            >
              Limpiar
            </Button>
          </Grid>
        </Grid>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} color="error" startIcon={<CloseIcon />}>
          Cancelar
        </Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          color="primary"
          disabled={!isValid}
          startIcon={<CheckIcon />}
        >
          Confirmar
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default WeightInputDialog;
