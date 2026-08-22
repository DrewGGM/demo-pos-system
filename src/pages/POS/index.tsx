import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  Box,
  Grid,
  Paper,
  Typography,
  Button,
  TextField,
  IconButton,
  Chip,
  Divider,
  Tab,
  Tabs,
  Card,
  CardContent,
  CardMedia,
  CardActionArea,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  InputAdornment,
  Alert,
  FormControlLabel,
  Checkbox,
  CircularProgress,
} from '@mui/material';
import {
  Search as SearchIcon,
  Person as PersonIcon,
  Receipt as ReceiptIcon,
  TableChart as TableIcon,
  Restaurant as RestaurantIcon,
  LocalOffer as DiscountIcon,
  Payment as PaymentIcon,
  Clear as ClearIcon,
  Fastfood as FastfoodIcon,
  Save as SaveIcon,
  DeliveryDining as DeliveryIcon,
  SplitscreenOutlined as SplitIcon,
  PriceChange as PriceChangeIcon,
} from '@mui/icons-material';
import { toast } from 'react-toastify';

import { useAuth, useWebSocket, useDIANMode, usePermissions } from '../../hooks';
import { useConfirm } from '../../contexts/ConfirmContext';
import { wailsProductService } from '../../services/wailsProductService';
import { wailsCustomPageService } from '../../services/wailsCustomPageService';
import { wailsOrderService, CreateOrderData } from '../../services/wailsOrderService';
import { wailsSalesService } from '../../services/wailsSalesService';
import { wailsConfigService } from '../../services/wailsConfigService';
import { GetRestaurantConfig } from '../../../wailsjs/go/services/ConfigService';
import { GetActiveOrderTypes } from '../../../wailsjs/go/services/OrderTypeService';
import { Category, Product, Order, OrderItem, Table, Customer, PaymentMethod } from '../../types/models';
import { models } from '../../../wailsjs/go/models';

import PaymentDialog from '../../components/pos/PaymentDialog';
import CustomerDialog from '../../components/pos/CustomerDialog';
import ModifierDialog from '../../components/pos/ModifierDialog';
import PriceInputDialog from '../../components/pos/PriceInputDialog';
import WeightInputDialog from '../../components/pos/WeightInputDialog';
import { roundWeightMoney } from '../../utils/weightRounding';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { useDemoFeature } from '../../hooks/useDemoFeature';
import TableSelector from '../../components/pos/TableSelector';
import OrderList from '../../components/pos/OrderList';
import DeliveryInfoDialog, { DeliveryInfo } from '../../components/pos/DeliveryInfoDialog';
import SplitBillDialog, { BillSplit, UnallocatedItem } from '../../components/pos/SplitBillDialog';
import DiscountDialog from '../../components/pos/DiscountDialog';
import { wailsInvoiceLimitService, InvoiceLimitStatus } from '../../services/wailsInvoiceLimitService';
import { wailsComboService } from '../../services/wailsComboService';
import { Combo } from '../../types/models';

const POS: React.FC = () => {
  const { user, cashRegisterId } = useAuth();
  const confirm = useConfirm();
  const { sendMessage, subscribe } = useWebSocket();
  const { can: canPerm, numberValue: permValue } = usePermissions();
  const canApplyDiscount = canPerm('pos.discount.apply');
  // 0 means "no cap" by convention (see seedPermissions).
  const maxDiscountPercent = permValue('pos.discount.max_percent');
  const canCancelOrder = canPerm('pos.order.cancel');
  const { isDIANMode, isElectronicInvoicingEnabled } = useDIANMode();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(() => {
    const saved = localStorage.getItem('pos_selected_category');
    return saved ? Number(saved) : null;
  });
  const [customPages, setCustomPages] = useState<any[]>([]);
  const [selectedCustomPage, setSelectedCustomPage] = useState<number | null>(() => {
    const saved = localStorage.getItem('pos_selected_custom_page');
    return saved ? Number(saved) : null;
  });
  const [combos, setCombos] = useState<Combo[]>([]);
  const [showCombosTab, setShowCombosTab] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  // El lector va con el plan, igual que en la app real va con la licencia.
  const puedeEscanear = useDemoFeature('barcode_scanner');
  const [currentOrder, setCurrentOrder] = useState<Order | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>(() => {
    // Restaura el carrito al recargar la página para que el cajero no pierda
    // una venta a medio digitar. Solo aplica cuando el operador NO viene
    // desde "editar orden existente" (location.state.order) — ese flujo lo
    // sobrescribe en el useEffect dedicado, igual que en producción.
    try {
      const raw = localStorage.getItem('pos_demo_draft_cart');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [orderTypes, setOrderTypes] = useState<models.OrderType[]>([]);
  const [selectedOrderType, setSelectedOrderType] = useState<models.OrderType | null>(null);
  const [autoPrintReceipt, setAutoPrintReceipt] = useState(true);
  const [defaultConsumerEmail, setDefaultConsumerEmail] = useState('');

  const loadedOrderIdRef = useRef<number | null>(null);

  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [modifierDialogOpen, setModifierDialogOpen] = useState(false);
  const [priceInputDialogOpen, setPriceInputDialogOpen] = useState(false);
  const [weightInputDialogOpen, setWeightInputDialogOpen] = useState(false);
  // Modo de redondeo del importe de los renglones por peso, igual que en la
  // app real (RestaurantConfig.weight_rounding_mode).
  const [weightRoundingMode, setWeightRoundingMode] = useState<string>('nearest');
  const [tableDialogOpen, setTableDialogOpen] = useState(false);
  const [notesDialogOpen, setNotesDialogOpen] = useState(false);
  const [orderTypeDialogOpen, setOrderTypeDialogOpen] = useState(false);
  const [deliveryDialogOpen, setDeliveryDialogOpen] = useState(false);
  const [splitBillDialogOpen, setSplitBillDialogOpen] = useState(false);
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);
  // Price-list state mirrors the production POS. Demo data lives in
  // localStorage via demoPriceListService; the lookup shape matches the
  // real Wails binding so the toolbar pill, picker dialog, and cart
  // recalc are copy-pasteable from frontend/.
  const [priceLists, setPriceLists] = useState<Array<{ id: number; name: string; markup_pct: number; is_default: boolean; is_active: boolean }>>([]);
  const [activePriceListId, setActivePriceListId] = useState<number>(() => {
    const stored = parseInt(localStorage.getItem('pos.activePriceListId') || '0', 10);
    return Number.isFinite(stored) ? stored : 0;
  });
  const [priceListDialogOpen, setPriceListDialogOpen] = useState(false);
  const [priceOverrides, setPriceOverrides] = useState<Record<number, Record<number, number>>>({});
  // Mirror the production POS module gates so the demo behaves the same
  // when an operator toggles Configuración → General → Descuentos /
  // Autoservicio off. RestaurantConfig.enable_shifts_module = false hides
  // self_service from the order-type picker; enable_discounts_module =
  // false hides the Descuento button.
  const [selfServiceEnabled, setSelfServiceEnabled] = useState(false);
  const [discountsModuleEnabled, setDiscountsModuleEnabled] = useState(true);
  // Discount state. discountRaw is the cashier's input (5 means 5% or $5 depending on type);
  // discountAmount in orderTotals is the resolved absolute value used for display and totals.
  // The backend re-applies the same normalization, so the source of truth on the wire is
  // {discount: discountRaw, discount_type: discountType, discount_reason_id, discount_reason_text}.
  const [discountRaw, setDiscountRaw] = useState<number>(0);
  const [discountType, setDiscountType] = useState<'amount' | 'percentage'>('amount');
  const [discountReasonId, setDiscountReasonId] = useState<number | undefined>(undefined);
  const [discountReasonText, setDiscountReasonText] = useState<string>('');
  const [billSplits, setBillSplits] = useState<BillSplit[]>([]);
  const [activeSplitIndex, setActiveSplitIndex] = useState(0);
  const [originalOrderIdForSplit, setOriginalOrderIdForSplit] = useState<number | null>(null);
  const [selectedProductForModifier, setSelectedProductForModifier] = useState<Product | null>(null);
  const [selectedProductForPrice, setSelectedProductForPrice] = useState<Product | null>(null);
  const [selectedProductForWeight, setSelectedProductForWeight] = useState<Product | null>(null);
  const [selectedItemForModifierEdit, setSelectedItemForModifierEdit] = useState<OrderItem | null>(null);
  const [selectedItemForNotes, setSelectedItemForNotes] = useState<OrderItem | null>(null);
  const [itemNotes, setItemNotes] = useState('');
  const [deliveryInfo, setDeliveryInfo] = useState<DeliveryInfo>(() => {
    try {
      const raw = localStorage.getItem('pos_demo_draft_delivery');
      if (raw) return JSON.parse(raw);
    } catch {}
    return { customerName: '', address: '', phone: '' };
  });

  const [needsElectronicInvoice, setNeedsElectronicInvoice] = useState(false);
  const effectiveNeedsElectronicInvoice = isDIANMode || needsElectronicInvoice;
  const [invoiceLimitStatus, setInvoiceLimitStatus] = useState<InvoiceLimitStatus | null>(null);
  const [companyLiabilityId, setCompanyLiabilityId] = useState<number | null>(null);

  const [serviceChargeEnabled, setServiceChargeEnabled] = useState(false);
  const [serviceChargePercent, setServiceChargePercent] = useState(10);
  const [includeServiceCharge, setIncludeServiceCharge] = useState(false);

  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  // Synchronous guard: React state updates are async and can't prevent rapid double-clicks
  const isProcessingPaymentRef = useRef(false);

  // Wait for Wails bindings to be ready before loading data
  useEffect(() => {
    const timer = setTimeout(() => {
      loadCategories();
      loadPaymentMethods();
      loadOrderTypes();
      loadCompanyConfig();
      loadCustomPages();
      loadPrinterSettings();
      loadInvoiceLimitStatus();
      loadCombos();
      loadPriceLists();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  // Persist the cashier's active price list across page reloads.
  useEffect(() => {
    localStorage.setItem('pos.activePriceListId', String(activePriceListId));
  }, [activePriceListId]);

  // Persist the in-progress cart so a refresh / accidental tab close doesn't
  // lose the sale the cashier was building. Only saves "loose" carts (no
  // currentOrder loaded from the server — those round-trip via the orders
  // table). The keys live next to other pos_demo_* state in localStorage.
  useEffect(() => {
    if (currentOrder?.id) return; // existing orders persist server-side
    try {
      if (orderItems.length === 0) {
        localStorage.removeItem('pos_demo_draft_cart');
      } else {
        localStorage.setItem('pos_demo_draft_cart', JSON.stringify(orderItems));
      }
    } catch {}
  }, [orderItems, currentOrder]);

  useEffect(() => {
    if (currentOrder?.id) return;
    try {
      const empty = !deliveryInfo.customerName && !deliveryInfo.address && !deliveryInfo.phone;
      if (empty) {
        localStorage.removeItem('pos_demo_draft_delivery');
      } else {
        localStorage.setItem('pos_demo_draft_delivery', JSON.stringify(deliveryInfo));
      }
    } catch {}
  }, [deliveryInfo, currentOrder]);

  // Load PriceList catalog + overrides into local state. Service shape
  // matches the production Wails binding so the cart helpers below stay
  // identical between frontend/ and demo-frontend/.
  const loadPriceLists = async () => {
    const svc = (window as any)?.go?.services?.PriceListService;
    if (!svc?.ListActive) return;
    try {
      const data = await svc.ListActive();
      const lists = (data || []) as Array<{ id: number; name: string; markup_pct: number; is_default: boolean; is_active: boolean }>;
      setPriceLists(lists);
      if (!activePriceListId) {
        const def = lists.find((l) => l.is_default) || lists[0];
        if (def) setActivePriceListId(def.id);
      }
      if (svc.GetAllOverrides) {
        try {
          const overrideRows = ((await svc.GetAllOverrides()) || []) as Array<{
            product_id: number; price_list_id: number; price: number;
          }>;
          const grouped: Record<number, Record<number, number>> = {};
          for (const row of overrideRows) {
            if (!grouped[row.price_list_id]) grouped[row.price_list_id] = {};
            grouped[row.price_list_id][row.product_id] = row.price;
          }
          setPriceOverrides(grouped);
        } catch { /* overrides are non-critical */ }
      }
    } catch { /* feature is non-critical */ }
  };

  // applyPriceList: override wins over markup, both are rounded to two
  // decimals. productId optional so callers without a product handle
  // (modifier price recompute) still get sensible behavior.
  const applyPriceList = useCallback((basePrice: number, productId?: number): number => {
    if (!basePrice) return 0;
    if (productId !== undefined) {
      const override = priceOverrides[activePriceListId]?.[productId];
      if (override !== undefined) return override;
    }
    const list = priceLists.find((l) => l.id === activePriceListId);
    if (!list || list.markup_pct === 0) return basePrice;
    const adjusted = basePrice * (1 + list.markup_pct / 100);
    return Math.round(adjusted * 100) / 100;
  }, [priceLists, activePriceListId, priceOverrides]);

  // When the cashier switches lists mid-cart, recompute every line off
  // product.price so successive switches don't compound the markup.
  useEffect(() => {
    setOrderItems((items) =>
      items.map((item) => {
        const base = item.product?.price ?? item.unit_price ?? 0;
        const unit = applyPriceList(base, item.product_id);
        const bruto = unit * (item.quantity || 1);
        // $/kg x kg cae en fracciones de peso: se redondea con el mismo modo
        // que usa el resto del calculo, si no el carrito y el cobro difieren.
        const subtotal = item.product?.sold_by_weight === true
          ? roundWeightMoney(bruto, weightRoundingMode)
          : bruto;
        return { ...item, unit_price: unit, subtotal };
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyPriceList, weightRoundingMode]);

  useEffect(() => {
    const interval = setInterval(() => {
      loadInvoiceLimitStatus();
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadInvoiceLimitStatus = async () => {
    try {
      const status = await wailsInvoiceLimitService.getStatus();
      setInvoiceLimitStatus(status);

      if (!status || !status.enabled) return;

      // `available` already factors in alternating turn, daily limits, and time intervals
      setNeedsElectronicInvoice(status.available);
    } catch (error) {
      // Ignore errors - service might not be ready
    }
  };

  useEffect(() => {
    if (selectedCategory !== null) {
      localStorage.setItem('pos_selected_category', String(selectedCategory));
      localStorage.removeItem('pos_selected_custom_page');
    } else {
      localStorage.removeItem('pos_selected_category');
    }
  }, [selectedCategory]);

  useEffect(() => {
    if (selectedCustomPage !== null) {
      localStorage.setItem('pos_selected_custom_page', String(selectedCustomPage));
      localStorage.removeItem('pos_selected_category');
    } else {
      localStorage.removeItem('pos_selected_custom_page');
    }
  }, [selectedCustomPage]);

  useEffect(() => {
    if (selectedCustomPage !== null && customPages.length > 0) {
      const pageExists = customPages.some(p => p.id === selectedCustomPage);
      if (!pageExists) {
        setSelectedCustomPage(null);
        localStorage.removeItem('pos_selected_custom_page');
      }
    }
  }, [customPages, selectedCustomPage]);

  useEffect(() => {
    const loadPageProducts = async () => {
      if (selectedCustomPage) {
        if (customPages.length > 0) {
          const pageExists = customPages.some(p => p.id === selectedCustomPage);
          if (pageExists) {
            try {
              const pageProducts = await wailsCustomPageService.getPageWithProducts(selectedCustomPage);
              setProducts(pageProducts as any);
            } catch (error) {
              toast.error('Error al cargar productos de la página');
            }
          }
        }
      } else {
        loadProducts();
      }
    };
    loadPageProducts();
  }, [selectedCustomPage, customPages]);

  useEffect(() => {
    const unsubscribeOrderReady = subscribe('order_ready', (data) => {
      toast.success(`Orden ${data.order_number} está lista!`, {
        position: 'top-center',
        autoClose: false,
      });
    });

    return () => {
      unsubscribeOrderReady();
    };
  }, [subscribe]);

  useEffect(() => {
    const state = location.state as { continueOrder?: Order; editOrder?: Order };
    const order = state?.continueOrder || state?.editOrder;

    if (order) {
      // Prevent double-load in React Strict Mode
      if (loadedOrderIdRef.current === order.id) {
        return;
      }

      const isEditing = !!state?.editOrder;

      loadedOrderIdRef.current = order.id ?? null;

      // Set currentOrder FIRST to prevent auto-switch useEffect from changing order type
      setCurrentOrder(order);

      if (order.order_type_id && order.order_type) {
        setSelectedOrderType(order.order_type as unknown as models.OrderType);
      }

      setOrderItems(order.items || []);
      setSelectedTable(order.table || null);
      setSelectedCustomer(order.customer || null);

      if (order.delivery_customer_name || order.delivery_address || order.delivery_phone) {
        setDeliveryInfo({
          customerName: order.delivery_customer_name || '',
          address: order.delivery_address || '',
          phone: order.delivery_phone || ''
        });
      }

      // Restore the discount the order was saved with so the cashier sees the
      // same totals (and the dialog re-opens with the same mode/reason).
      if ((order.discount || 0) > 0) {
        setDiscountRaw(order.discount || 0);
        setDiscountType((order.discount_type as 'amount' | 'percentage') || 'amount');
        setDiscountReasonId(order.discount_reason_id);
        setDiscountReasonText(order.discount_reason_text || '');
      } else {
        setDiscountRaw(0);
        setDiscountReasonText('');
      }

      toast.info(`Orden ${order.order_number} ${isEditing ? 'lista para editar' : 'cargada'}`);

      window.history.replaceState({}, document.title);
    }
  }, [location]);

  // Set default order type for brand new orders
  useEffect(() => {
    if (orderTypes.length > 0 && !selectedOrderType && !currentOrder && orderItems.length === 0) {
      const takeoutType = orderTypes.find(ot => ot.code === 'takeout');
      setSelectedOrderType(takeoutType || orderTypes[0]);
    }
  }, [orderTypes, selectedOrderType, currentOrder, orderItems]);

  // Auto-switch order type when table is selected/deselected (new orders only)
  useEffect(() => {
    if (currentOrder && currentOrder.id) {
      return;
    }

    if (orderItems.length > 0) {
      return;
    }

    if (selectedTable && selectedOrderType?.code !== 'dine-in') {
      const dineInType = orderTypes.find(ot => ot.code === 'dine-in');
      if (dineInType) {
        setSelectedOrderType(dineInType);
      }
    } else if (!selectedTable && selectedOrderType?.code === 'dine-in') {
      if (orderTypes.length > 0) {
        setSelectedOrderType(orderTypes[0]);
      }
    } else {
    }
  }, [selectedTable, orderTypes, currentOrder, orderItems]);

  useEffect(() => {
    const orderId = searchParams.get('orderId');
    const tableId = searchParams.get('tableId');

    const loadFromParams = async () => {
      try {
        if (orderId) {
          const order = await wailsOrderService.getOrder(Number(orderId));
          if (order) {
            setCurrentOrder(order);

            if (order.order_type_id && order.order_type) {
              setSelectedOrderType(order.order_type as unknown as models.OrderType);
            }

            setOrderItems(order.items || []);
            setSelectedTable(order.table || null);
            setSelectedCustomer(order.customer || null);

            if (order.delivery_customer_name || order.delivery_address || order.delivery_phone) {
              setDeliveryInfo({
                customerName: order.delivery_customer_name || '',
                address: order.delivery_address || '',
                phone: order.delivery_phone || ''
              });
            }

            toast.info(`Orden ${order.order_number} cargada`);
          }
        } else if (tableId) {
          const tables = await wailsOrderService.getTables();
          const table = tables.find(t => t.id === Number(tableId));

          if (table) {
            const existingOrder = await wailsOrderService.getOrderByTable(Number(tableId));

            if (existingOrder) {
              setCurrentOrder(existingOrder);

              if (existingOrder.order_type_id && existingOrder.order_type) {
                setSelectedOrderType(existingOrder.order_type as unknown as models.OrderType);
              }

              setSelectedTable(table);
              setOrderItems(existingOrder.items || []);
              setSelectedCustomer(existingOrder.customer || null);

              if (existingOrder.delivery_customer_name || existingOrder.delivery_address || existingOrder.delivery_phone) {
                setDeliveryInfo({
                  customerName: existingOrder.delivery_customer_name || '',
                  address: existingOrder.delivery_address || '',
                  phone: existingOrder.delivery_phone || ''
                });
              }

              toast.info(`Orden de mesa ${table.number} cargada`);
            } else {
              setSelectedTable(table);
              toast.info(`Nueva orden para mesa ${table.number}`);
            }
          }
        }
      } catch (error) {
        toast.error('Error al cargar datos');
      }
    };

    if (orderId || tableId) {
      loadFromParams();
    }
  }, [searchParams]);

  const loadCategories = async () => {
    try {
      const data = await wailsProductService.getCategories();
      setCategories(data);
    } catch (error) {
      toast.error('Error al cargar categorías');
    }
  };

  const loadProducts = async () => {
    try {
      const data = await wailsProductService.getProducts();
      setProducts(data);
    } catch (error) {
      toast.error('Error al cargar productos');
    }
  };

  const loadPaymentMethods = async () => {
    try {
      const data = await wailsSalesService.getPaymentMethods();
      setPaymentMethods(data);
    } catch (error) {
      toast.error('Error al cargar métodos de pago');
    }
  };

  const loadOrderTypes = async () => {
    try {
      const data = await GetActiveOrderTypes();
      setOrderTypes(data);
    } catch (error) {
      toast.error('Error al cargar tipos de pedido');
    }
  };

  const loadCompanyConfig = async () => {
    try {
      const config = await GetRestaurantConfig();
      if (config) {
        setCompanyLiabilityId(config.type_liability_id || null);
        setDefaultConsumerEmail(config.default_consumer_email || config.email || '');
        setServiceChargeEnabled((config as any).service_charge_enabled || false);
        setServiceChargePercent((config as any).service_charge_percent || 10);
        setWeightRoundingMode((config as any).weight_rounding_mode || 'nearest');
        setSelfServiceEnabled(!!(config as any).enable_shifts_module);
        const discountsFlag = (config as any).enable_discounts_module;
        setDiscountsModuleEnabled(discountsFlag === undefined ? true : !!discountsFlag);
      }
    } catch (error) {
    }
  };

  const loadCustomPages = async () => {
    try {
      const data = await wailsCustomPageService.getAllPages();
      setCustomPages(data);
      // Reset selected custom page if it no longer exists
      if (selectedCustomPage !== null && !data.find((p: any) => p.id === selectedCustomPage)) {
        setSelectedCustomPage(null);
        setSelectedCategory(null);
      }
    } catch (error) {
      setSelectedCustomPage(null);
    }
  };

  const loadCombos = async () => {
    try {
      const data = await wailsComboService.getAllCombos();
      setCombos(data);
    } catch (error) {
    }
  };

  const loadPrinterSettings = async () => {
    try {
      const autoPrintValue = await wailsConfigService.getSystemConfig('printer_auto_print');
      if (autoPrintValue) {
        setAutoPrintReceipt(autoPrintValue === 'true');
      }
    } catch (error) {
    }
  };

  const areItemsIdentical = (item1: OrderItem, item2: OrderItem): boolean => {
    if (item1.product_id !== item2.product_id) return false;
    if ((item1.notes || '') !== (item2.notes || '')) return false;

    const mods1 = item1.modifiers || [];
    const mods2 = item2.modifiers || [];
    if (mods1.length !== mods2.length) return false;

    const modIds1 = mods1.map(m => m.modifier_id).sort();
    const modIds2 = mods2.map(m => m.modifier_id).sort();

    return modIds1.every((id, index) => id === modIds2[index]);
  };

  const filteredProducts = useMemo(() => {
    let filtered = products;

    if (selectedCustomPage) {
      // Products already filtered by the custom page useEffect
      filtered = products;
    } else if (selectedCategory) {
      filtered = products.filter(product => product.category_id === selectedCategory);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const exacto = searchQuery.trim();
      filtered = filtered.filter(product =>
        product.name.toLowerCase().includes(q) ||
        product.description?.toLowerCase().includes(q) ||
        // Igualdad exacta para los codigos: un "1" de codigo interno no puede
        // sacar todos los productos que llevan un 1 en el nombre.
        (product as any).internal_code === exacto ||
        product.barcode === exacto
      );
    }

    return filtered;
  }, [products, selectedCategory, selectedCustomPage, searchQuery]);

  const removeItem = useCallback((itemId: number) => {
    setOrderItems(items => items.filter(item => {
      const currentItemId = item.id ?? Date.now();
      return currentItemId !== itemId;
    }));
  }, []);

  const updateItemQuantity = useCallback((itemId: number, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeItem(itemId);
      return;
    }

    setOrderItems(items =>
      items.map(item => {
        const currentItemId = item.id ?? Date.now();
        if (currentItemId === itemId) {
          const basePrice = item.unit_price || 0;
          const modifiersPrice = item.modifiers?.reduce((sum, mod) => sum + mod.price_change * (mod.quantity || 1), 0) || 0;
          const newSubtotal = (basePrice + modifiersPrice) * newQuantity;

          return { ...item, quantity: newQuantity, subtotal: newSubtotal };
        }
        return item;
      })
    );
  }, []);

  const addProductToOrder = useCallback((product: Product) => {
    if (!cashRegisterId) {
      toast.error('Debe abrir la caja antes de realizar ventas');
      return;
    }

    if (product.track_inventory !== false && product.stock <= 0) {
      toast.warning('Producto sin stock - Se agregará con stock negativo', {
        position: 'bottom-center',
        autoClose: 2000,
      });
    }

    // Por peso antes que por precio variable: un producto de fruver lleva su
    // precio en $/kg, lo que hace falta preguntar es cuanto pesa.
    if (product.sold_by_weight === true) {
      setSelectedProductForWeight(product);
      setWeightInputDialogOpen(true);
      return;
    }

    if (product.has_variable_price === true) {
      setSelectedProductForPrice(product);
      setPriceInputDialogOpen(true);
      return;
    }

    if (product.modifiers && product.modifiers.length > 0) {
      setSelectedProductForModifier(product);
      setModifierDialogOpen(true);
      return;
    }

    const listAdjustedPrice = applyPriceList(product.price, product.id);
    const newItem: OrderItem = {
      id: Date.now(),
      product_id: product.id!,
      product: product,
      quantity: 1,
      unit_price: listAdjustedPrice,
      subtotal: listAdjustedPrice,
      notes: '',
      modifiers: [],
    };

    const existingItem = orderItems.find(item => areItemsIdentical(item, newItem));

    if (existingItem) {
      updateItemQuantity(existingItem.id!, existingItem.quantity + 1);
    } else {
      setOrderItems([...orderItems, newItem]);
    }

    toast.success(`${product.name} añadido`, {
      position: 'bottom-center',
      autoClose: 1000,
    });
  }, [cashRegisterId, orderItems]);

  /** Mete al carrito un renglon pesado ya resuelto (kilos + $/kg). */
  const agregarRenglonPesado = useCallback((producto: Product, kilos: number) => {
    const precioPorKg = applyPriceList(producto.price, producto.id!);
    setOrderItems((prev) => [...prev, {
      id: Date.now(),
      product_id: producto.id!,
      product: producto,
      quantity: kilos,
      unit_price: precioPorKg,
      subtotal: roundWeightMoney(precioPorKg * kilos, weightRoundingMode),
      notes: '',
      modifiers: [],
    } as OrderItem]);
    toast.success(`${producto.name}: ${kilos} kg`, {
      position: 'bottom-center',
      autoClose: 1500,
    });
  }, [applyPriceList, weightRoundingMode]);

  /**
   * Lector de codigo de barras (HID, se comporta como teclado). El codigo se
   * resuelve a producto y entra directo a la orden: una etiqueta de peso
   * impresa en el local trae sus kilos dentro, y un codigo normal pasa por el
   * camino de siempre (que ya sabe de modificadores y precio variable).
   */
  const alEscanear = useCallback(async (codigo: string) => {
    if (!cashRegisterId) {
      toast.error('Debe abrir la caja antes de vender');
      return;
    }
    try {
      const res = await wailsProductService.resolveScannedCode(codigo);
      if (res.weighted && res.weightKg > 0) {
        agregarRenglonPesado(res.product, res.weightKg);
      } else {
        const veces = Math.max(1, Math.round(res.quantity || 1));
        for (let i = 0; i < veces; i++) addProductToOrder(res.product);
      }
    } catch {
      toast.warning(`Código no encontrado: ${codigo}`, { position: 'bottom-center', autoClose: 1500 });
    }
  }, [cashRegisterId, addProductToOrder, agregarRenglonPesado]);

  // Apagado mientras el dialogo de pago esta abierto: un escaneo perdido a
  // mitad del cobro cambiaria la orden por debajo del pago.
  useBarcodeScanner({
    onScan: alEscanear,
    enabled: puedeEscanear && !paymentDialogOpen,
  });

  const addComboToOrder = useCallback((combo: Combo) => {
    if (!cashRegisterId) {
      toast.error('Debe abrir la caja antes de realizar ventas');
      return;
    }

    const comboAsProduct: Product = {
      id: combo.id,
      name: combo.name,
      description: combo.description || `Combo: ${combo.items?.map(i => i.product?.name).filter(Boolean).join(', ')}`,
      price: combo.price,
      image: combo.image || '',
      category_id: combo.category_id,
      stock: 999,
      is_active: combo.is_active,
      track_inventory: false,
      is_combo: true,
    };

    const listAdjustedComboPrice = applyPriceList(combo.price, combo.id);
    const newItem: OrderItem = {
      id: Date.now(),
      product_id: combo.id!,
      product: comboAsProduct,
      quantity: 1,
      unit_price: listAdjustedComboPrice,
      subtotal: listAdjustedComboPrice,
      notes: '',
      modifiers: [],
      is_combo: true,
    };

    const existingItem = orderItems.find(item =>
      item.product_id === combo.id && item.is_combo === true
    );

    if (existingItem) {
      updateItemQuantity(existingItem.id!, existingItem.quantity + 1);
    } else {
      setOrderItems([...orderItems, newItem]);
    }

    toast.success(`Combo "${combo.name}" añadido`, {
      position: 'bottom-center',
      autoClose: 1000,
    });
  }, [cashRegisterId, orderItems, updateItemQuantity]);

  /**
   * Cuantos articulos hay en el carrito.
   *
   * Sumar `quantity` a secas cuenta KILOS en los renglones por peso: media
   * libra de chuleta salia como "0.5 items". Un renglon pesado es un articulo;
   * los demas aportan sus unidades.
   */
  const contarArticulos = (items: OrderItem[]): number =>
    items.reduce((n, it) => n + (it.product?.sold_by_weight === true ? 1 : (it.quantity || 0)), 0);

  const orderTotals = useMemo(() => {
    const subtotal = orderItems.reduce((sum, item) => sum + (item.subtotal || 0), 0);

    // ID 117 = "No responsable" (R-99-PN) - does NOT charge IVA
    const isIVAResponsible = companyLiabilityId !== null && companyLiabilityId !== 117;
    const tax = 0; // Backend calculates the correct tax

    // Resolve the absolute discount from the cashier's input. The backend
    // does the same normalization on save, so this is purely for display.
    let discountAmount = 0;
    if (discountRaw > 0) {
      if (discountType === 'percentage') {
        const capped = Math.min(100, Math.max(0, discountRaw));
        discountAmount = Math.round(subtotal * (capped / 100));
      } else {
        discountAmount = Math.min(discountRaw, subtotal);
      }
    }
    const baseAfterDiscount = Math.max(0, subtotal - discountAmount);

    // Service charge is computed over the discounted base, matching what the
    // backend invoice math does (TaxExclusive + service).
    const serviceCharge = (serviceChargeEnabled && includeServiceCharge)
      ? Math.round(baseAfterDiscount * (serviceChargePercent / 100))
      : 0;

    const total = baseAfterDiscount + serviceCharge;

    return {
      subtotal,
      tax,
      discountAmount,
      baseAfterDiscount,
      serviceCharge,
      total,
      itemCount: contarArticulos(orderItems),
      isIVAResponsible,
    };
  }, [orderItems, companyLiabilityId, serviceChargeEnabled, includeServiceCharge, serviceChargePercent, discountRaw, discountType]);

  const clearOrder = useCallback(async (skipDelete = false) => {
    try {
      if (currentOrder && currentOrder.id && !skipDelete && currentOrder.status !== 'paid') {
        await wailsOrderService.deleteOrder(currentOrder.id);

        if (selectedTable && selectedTable.id) {
          await wailsOrderService.updateTableStatus(selectedTable.id, 'available');
        }

        toast.success('Pedido eliminado y mesa liberada');
      } else if (!skipDelete && currentOrder?.status === 'paid') {
      } else if (!skipDelete) {
        toast.info('Orden cancelada');
      }
    } catch (error: any) {
      toast.error('Error al eliminar pedido: ' + (error.message || 'Error desconocido'));
    }

    setOrderItems([]);
    setCurrentOrder(null);
    setSelectedTable(null);
    setSelectedCustomer(null);
    setNeedsElectronicInvoice(false);
    setIncludeServiceCharge(false);
    setDeliveryInfo({ customerName: '', address: '', phone: '' });
    setDiscountRaw(0);
    setDiscountType('amount');
    setDiscountReasonId(undefined);
    setDiscountReasonText('');
    loadedOrderIdRef.current = null;
    // Snap the price list back to the default (favorite) after a sale —
    // mirrors the production reset so a Mayorista cart doesn't quietly
    // carry into the next walk-in customer.
    const defaultList = priceLists.find((l) => l.is_default);
    if (defaultList && activePriceListId !== defaultList.id) {
      setActivePriceListId(defaultList.id);
    }
  }, [currentOrder, selectedTable, priceLists, activePriceListId]);

  const saveOrder = useCallback(async (): Promise<Order | null> => {
    if (orderItems.length === 0) {
      toast.error('Agrega productos a la orden');
      return null;
    }

    if (selectedOrderType?.code === 'dine-in' && !selectedTable) {
      toast.error('Debes seleccionar una mesa para pedidos "Para Comer Aquí"');
      return null;
    }

    // Domicilio: el repartidor necesita al menos dirección y teléfono para
    // poder salir. Antes la orden se guardaba sin esos datos y el cocinero
    // tenía que llamar al cajero.
    if (selectedOrderType?.code === 'delivery' || selectedOrderType?.code === 'domicilio') {
      if (!deliveryInfo.address?.trim() || !deliveryInfo.phone?.trim()) {
        toast.error('Domicilio requiere dirección y teléfono del cliente');
        setDeliveryDialogOpen(true);
        return null;
      }
    }


    setIsSavingOrder(true);
    try {
      const orderData: CreateOrderData = {
        type: selectedOrderType?.code as 'dine_in' | 'takeout' | 'delivery' || 'takeout',
        order_type_id: selectedOrderType?.id as unknown as number,
        table_id: selectedTable?.id,
        customer_id: selectedCustomer?.id,
        employee_id: user?.id,
        items: orderItems,
        notes: '',
        source: 'pos',
        service_charge: orderTotals.serviceCharge,
        discount: discountRaw,
        discount_type: discountType,
        discount_reason_id: discountReasonId,
        discount_reason_text: discountReasonText || undefined,
        ...((deliveryInfo.customerName || deliveryInfo.address || deliveryInfo.phone) && {
          delivery_customer_name: deliveryInfo.customerName,
          delivery_address: deliveryInfo.address,
          delivery_phone: deliveryInfo.phone,
        }),
      };

      let resultOrder: Order;
      const isNewOrder = !currentOrder || !currentOrder.id;

      if (currentOrder && currentOrder.id) {
        resultOrder = await wailsOrderService.updateOrder(currentOrder.id, orderData);
        toast.success('Orden actualizada exitosamente');
      } else {
        resultOrder = await wailsOrderService.createOrder(orderData);
        toast.success('Orden guardada exitosamente');
      }

      // Only send to kitchen for NEW orders (updates are handled by backend)
      if (selectedTable && isNewOrder) {
        sendMessage({
          type: 'kitchen_order',
          timestamp: new Date().toISOString(),
          data: {
            order: resultOrder,
            table: selectedTable,
          },
        });
      }

      if (selectedTable && selectedTable.status === 'available') {
        await wailsOrderService.updateTableStatus(selectedTable.id!, 'occupied');
      }

      setOrderItems([]);
      setCurrentOrder(null);
      setSelectedTable(null);
      setSelectedCustomer(null);
      setNeedsElectronicInvoice(false);
      setDeliveryInfo({ customerName: '', address: '', phone: '' });
      loadedOrderIdRef.current = null;
      return resultOrder;
    } catch (error: any) {
      toast.error(error.message || 'Error al guardar la orden');
      return null;
    } finally {
      setIsSavingOrder(false);
    }
  }, [selectedTable, selectedCustomer, orderItems, user, sendMessage, currentOrder, selectedOrderType, deliveryInfo]);

  const processPayment = useCallback(async (paymentData: any, splitItems?: { itemId: number; quantity: number }[]) => {
    if (isProcessingPaymentRef.current) return;
    isProcessingPaymentRef.current = true;

    if (!cashRegisterId) {
      isProcessingPaymentRef.current = false;
      toast.error('No hay caja abierta');
      return;
    }

    if (selectedOrderType?.code === 'dine-in' && !selectedTable) {
      isProcessingPaymentRef.current = false;
      toast.error('Debes seleccionar una mesa para pedidos "Para Comer Aquí"');
      return;
    }

    if (selectedOrderType?.code === 'delivery' || selectedOrderType?.code === 'domicilio') {
      if (!deliveryInfo.address?.trim() || !deliveryInfo.phone?.trim()) {
        isProcessingPaymentRef.current = false;
        toast.error('Domicilio requiere dirección y teléfono del cliente');
        setDeliveryDialogOpen(true);
        return;
      }
    }

    setIsProcessingPayment(true);
    try {
      let orderToProcess: Order;

      let itemsToProcess = orderItems;
      if (splitItems && splitItems.length > 0) {
        itemsToProcess = splitItems.map(splitItem => {
          const originalItem = orderItems.find(item => item.id === splitItem.itemId);
          if (!originalItem) throw new Error('Item not found');

          const unitPrice = (originalItem.subtotal || 0) / originalItem.quantity;
          return {
            ...originalItem,
            quantity: splitItem.quantity,
            subtotal: unitPrice * splitItem.quantity,
            id: undefined,
          };
        });
      }

      if (currentOrder && currentOrder.id && !splitItems) {
        const itemsChanged = JSON.stringify(currentOrder.items) !== JSON.stringify(orderItems);
        const serviceChargeChanged = (currentOrder.service_charge || 0) !== orderTotals.serviceCharge;

        const discountChanged =
          (currentOrder.discount || 0) !== orderTotals.discountAmount ||
          (currentOrder.discount_reason_id || undefined) !== discountReasonId;

        if (itemsChanged || serviceChargeChanged || discountChanged) {
          const orderData: CreateOrderData = {
            type: selectedOrderType?.code as 'dine_in' | 'takeout' | 'delivery' || 'takeout',
            order_type_id: selectedOrderType?.id as unknown as number,
            table_id: selectedTable?.id,
            customer_id: selectedCustomer?.id,
            employee_id: user?.id,
            items: orderItems,
            notes: '',
            source: 'pos',
            service_charge: orderTotals.serviceCharge,
            discount: discountRaw,
            discount_type: discountType,
            discount_reason_id: discountReasonId,
            discount_reason_text: discountReasonText || undefined,
            ...((deliveryInfo.customerName || deliveryInfo.address || deliveryInfo.phone) && {
              delivery_customer_name: deliveryInfo.customerName,
              delivery_address: deliveryInfo.address,
              delivery_phone: deliveryInfo.phone,
            }),
          };

          orderToProcess = await wailsOrderService.updateOrder(currentOrder.id, orderData);
          setCurrentOrder(orderToProcess);
        } else {
          orderToProcess = currentOrder;
        }
      } else {
        const orderData: CreateOrderData = {
          type: selectedOrderType?.code as 'dine_in' | 'takeout' | 'delivery' || 'takeout',
          order_type_id: selectedOrderType?.id as unknown as number,
          table_id: selectedTable?.id,
          customer_id: selectedCustomer?.id,
          employee_id: user?.id,
          items: itemsToProcess,
          notes: splitItems ? 'Cuenta dividida' : '',
          source: splitItems ? 'split' : 'pos', // 'split' prevents sending to kitchen
          service_charge: splitItems ? 0 : orderTotals.serviceCharge,
          // Splits carry their own ad-hoc items and shouldn't inherit the global
          // discount from the parent order (the discount stays on the cancelled
          // parent for audit; each split is invoiced clean).
          discount: splitItems ? 0 : discountRaw,
          discount_type: splitItems ? 'amount' : discountType,
          discount_reason_id: splitItems ? undefined : discountReasonId,
          discount_reason_text: splitItems ? undefined : (discountReasonText || undefined),
          // Include delivery info if exists (check for actual data, not just order type)
          ...((deliveryInfo.customerName || deliveryInfo.address || deliveryInfo.phone) && {
            delivery_customer_name: deliveryInfo.customerName,
            delivery_address: deliveryInfo.address,
            delivery_phone: deliveryInfo.phone,
          }),
        };

        orderToProcess = await wailsOrderService.createOrder(orderData);
      }

      await wailsSalesService.processSale({
        order_id: orderToProcess.id!,
        customer_id: selectedCustomer?.id,
        payment_methods: paymentData.payment_data || [],
        discount: 0,
        notes: '',
        employee_id: user?.id!,
        cash_register_id: cashRegisterId!,
        needs_electronic_invoice: paymentData.needsInvoice || false,
        send_email_to_customer: paymentData.sendByEmail || false,
        print_receipt: paymentData.printReceipt !== undefined ? paymentData.printReceipt : true,
      });

      if (selectedTable) {
        try {
          await wailsOrderService.updateTableStatus(selectedTable.id!, 'available');
        } catch (error) {
        }
      }

      toast.success('Venta procesada exitosamente');

      if (!splitItems) {
        clearOrder(true);
        setPaymentDialogOpen(false);
      }

    } catch (error: any) {
      toast.error(error.message || 'Error al procesar la venta');
    } finally {
      isProcessingPaymentRef.current = false;
      setIsProcessingPayment(false);
    }
  }, [cashRegisterId, selectedTable, selectedCustomer, orderItems, orderTotals, user, clearOrder, currentOrder, selectedOrderType, deliveryInfo]);

  const handlePaymentClick = useCallback(() => {
    if (selectedOrderType?.skip_payment_dialog && selectedOrderType?.default_payment_method_id) {
      const paymentData = {
        payment_data: [{
          payment_method_id: selectedOrderType.default_payment_method_id,
          amount: orderTotals.total,
        }],
        needsInvoice: false,
        sendByEmail: false,
        printReceipt: selectedOrderType.auto_print_receipt !== false, // Use configured value, default to true
      };

      processPayment(paymentData);
    } else {
      setPaymentDialogOpen(true);
    }
  }, [selectedOrderType, orderTotals.total, processPayment]);

  const handleEditNotes = useCallback((item: OrderItem) => {
    setSelectedItemForNotes(item);
    setItemNotes(item.notes || '');
    setNotesDialogOpen(true);
  }, []);

  const handleSaveNotes = useCallback(() => {
    if (selectedItemForNotes) {
      setOrderItems(items =>
        items.map(item => {
          const currentItemId = item.id ?? Date.now();
          const selectedItemId = selectedItemForNotes.id ?? Date.now();
          return currentItemId === selectedItemId
            ? { ...item, notes: itemNotes }
            : item;
        })
      );
    }
    setNotesDialogOpen(false);
    setSelectedItemForNotes(null);
    setItemNotes('');
  }, [selectedItemForNotes, itemNotes]);

  return (
    <Box sx={{ display: 'flex', height: 'calc(100vh - 112px)', overflow: 'hidden' }}>
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: 2, pl: { xs: 1, md: 2 }, pr: { xs: 1, md: 2 }, minWidth: 0, overflow: 'hidden' }}>
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Buscar productos..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
            endAdornment: searchQuery && (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => setSearchQuery('')}>
                  <ClearIcon />
                </IconButton>
              </InputAdornment>
            ),
          }}
          sx={{ mb: 2 }}
        />

        <Tabs
          value={
            showCombosTab ? 'combos' :
            selectedCustomPage !== null ? `page-${selectedCustomPage}` :
            selectedCategory !== null ? `cat-${selectedCategory}` :
            'all'
          }
          onChange={(_, value) => {
            if (value === 'all') {
              setSelectedCategory(null);
              setSelectedCustomPage(null);
              setShowCombosTab(false);
            } else if (value === 'combos') {
              setShowCombosTab(true);
              setSelectedCategory(null);
              setSelectedCustomPage(null);
            } else if (value.startsWith('page-')) {
              const pageId = Number(value.replace('page-', ''));
              setSelectedCustomPage(pageId);
              setSelectedCategory(null);
              setShowCombosTab(false);
            } else if (value.startsWith('cat-')) {
              const categoryId = Number(value.replace('cat-', ''));
              setSelectedCategory(categoryId);
              setSelectedCustomPage(null);
              setShowCombosTab(false);
            }
          }}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{
            mb: 2,
            flexShrink: 0,
            minHeight: 52,
            '& .MuiTabs-indicator': { display: 'none' },
            '& .MuiTabs-flexContainer': { flexWrap: 'nowrap', gap: 1 },
            // Each tab is a pill/chip; a leading color dot identifies the
            // category instead of a repeated generic icon.
            '& .MuiTab-root': {
              minHeight: 44,
              borderRadius: 999,
              border: '1px solid',
              borderColor: 'divider',
              px: 2,
              py: 0.5,
              fontSize: '0.85rem',
              fontWeight: 600,
              textTransform: 'none',
              transition: 'background-color .15s ease, border-color .15s ease, color .15s ease',
            },
          }}
        >
          <Tab
            value="all"
            label="Todos"
            iconPosition="start"
            icon={<Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: 'primary.main', mr: 0.25 }} />}
            sx={{
              backgroundColor: (!showCombosTab && selectedCustomPage === null && selectedCategory === null) ? 'primary.main' : 'transparent',
              color: (!showCombosTab && selectedCustomPage === null && selectedCategory === null) ? 'primary.contrastText' : 'text.primary',
              '&.Mui-selected': { color: 'primary.contrastText' },
            }}
          />
          {combos.length > 0 && (
            <Tab
              value="combos"
              label={`Combos (${combos.length})`}
              iconPosition="start"
              icon={<Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: showCombosTab ? 'rgba(255,255,255,0.9)' : '#FF9800', mr: 0.25 }} />}
              sx={{
                backgroundColor: showCombosTab ? '#FF9800' : 'transparent',
                borderColor: showCombosTab ? '#FF9800' : 'divider',
                color: showCombosTab ? '#fff' : 'text.primary',
                '&.Mui-selected': { color: '#fff' },
                '&:hover': { borderColor: '#FF9800' },
              }}
            />
          )}
          {customPages.map((page) => (
            <Tab
              key={`page-${page.id}`}
              value={`page-${page.id}`}
              label={page.name}
              iconPosition="start"
              icon={<Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: selectedCustomPage === page.id ? 'rgba(255,255,255,0.9)' : (page.color || 'text.disabled'), mr: 0.25 }} />}
              sx={{
                backgroundColor: selectedCustomPage === page.id ? page.color : 'transparent',
                borderColor: selectedCustomPage === page.id ? page.color : 'divider',
                color: selectedCustomPage === page.id ? '#fff' : 'text.primary',
                '&.Mui-selected': { color: '#fff' },
                '&:hover': { borderColor: page.color },
              }}
            />
          ))}
          {categories.map((category) => (
            <Tab
              key={`cat-${category.id}`}
              value={`cat-${category.id}`}
              label={category.name}
              iconPosition="start"
              icon={<Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: selectedCategory === category.id ? 'rgba(255,255,255,0.9)' : (category.color || 'text.disabled'), mr: 0.25 }} />}
              sx={{
                backgroundColor: selectedCategory === category.id ? category.color : 'transparent',
                borderColor: selectedCategory === category.id ? category.color : 'divider',
                color: selectedCategory === category.id ? '#fff' : 'text.primary',
                '&.Mui-selected': { color: '#fff' },
                '&:hover': { borderColor: category.color },
              }}
            />
          ))}
        </Tabs>

        <Box sx={{ flex: 1, overflow: 'auto' }}>
          <Grid container spacing={2}>
            {showCombosTab ? (
              combos.map((combo) => (
                <Grid item xs={6} sm={4} md={4} lg={3} xl={2} key={`combo-${combo.id}`}>
                  <Card
                    sx={{
                      height: '100%',
                      border: '2px solid #FF9800',
                      boxShadow: '0 0 8px rgba(255, 152, 0, 0.3)',
                    }}
                  >
                    <CardActionArea onClick={() => addComboToOrder(combo)}>
                      {combo.image ? (
                        <CardMedia
                          component="img"
                          height="120"
                          image={combo.image}
                          alt={combo.name}
                        />
                      ) : (
                        <Box
                          sx={{
                            height: 120,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: (t) => `${t.palette.warning.main}1F`,
                          }}
                        >
                          <FastfoodIcon sx={{ fontSize: 48, color: '#FF9800' }} />
                        </Box>
                      )}
                      <CardContent sx={{ p: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                          <Chip
                            label="COMBO"
                            size="small"
                            sx={{
                              backgroundColor: '#FF9800',
                              color: '#fff',
                              fontSize: '0.65rem',
                              height: 18,
                            }}
                          />
                        </Box>
                        <Typography variant="body2" noWrap fontWeight="bold">
                          {combo.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            minHeight: '2.5em',
                          }}
                        >
                          {combo.items?.map(i => i.product?.name).filter(Boolean).join(', ') || combo.description}
                        </Typography>
                        <Typography variant="h6" color="warning.main" fontWeight="bold">
                          ${combo.price.toLocaleString('es-CO')}
                        </Typography>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              ))
            ) : (
              // Show Products Grid
              filteredProducts.map((product) => (
                <Grid item xs={6} sm={4} md={4} lg={3} xl={2} key={product.id}>
                  <Card
                    sx={{
                      height: '100%',
                      // Only show red border/glow for products with inventory tracking enabled
                      borderColor: product.track_inventory !== false && product.stock <= 0 ? 'error.main' : 'divider',
                      borderWidth: product.track_inventory !== false && product.stock <= 0 ? 2 : 1,
                      boxShadow: product.track_inventory !== false && product.stock <= 0 ? (t) => `0 0 0 3px ${t.palette.error.main}22` : undefined,
                      transition: 'border-color .15s ease, box-shadow .15s ease, transform .08s ease',
                      '&:hover': {
                        borderColor: 'primary.main',
                        boxShadow: (t) => `0 6px 18px ${t.palette.primary.main}22`,
                      },
                      '&:active': { transform: 'translateY(1px)' },
                    }}
                  >
                    <CardActionArea
                      onClick={() => addProductToOrder(product)}
                      sx={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
                    >
                      {product.image ? (
                        <CardMedia
                          component="img"
                          height="120"
                          image={product.image}
                          alt={product.name}
                        />
                      ) : (
                        <Box
                          sx={{
                            height: 120,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: 'action.hover',
                          }}
                        >
                          <FastfoodIcon sx={{ fontSize: 42, color: 'text.disabled' }} />
                        </Box>
                      )}
                      <CardContent sx={{ p: 1.25, width: '100%', display: 'flex', flexDirection: 'column', flex: 1 }}>
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          title={product.name}
                          sx={{
                            lineHeight: 1.3,
                            wordBreak: 'break-word',
                            minHeight: '2.6em',
                            mb: 0.5,
                          }}
                        >
                          {product.name}
                        </Typography>
                        <Typography variant="h6" color="primary" fontWeight={800} sx={{ letterSpacing: '-0.01em', mt: 'auto' }}>
                          ${product.price.toLocaleString('es-CO')}
                          {/* Un precio por kilo sin decirlo se lee como el
                              precio de la pieza: $29.900 por una chuleta. */}
                          {product.sold_by_weight === true && (
                            <Typography component="span" variant="body2" color="text.secondary" fontWeight={600}>
                              {' '}/kg
                            </Typography>
                          )}
                        </Typography>
                        {/* Only show stock warning for products with inventory tracking enabled */}
                        {product.track_inventory !== false && product.stock <= 5 && (
                          <Chip
                            size="small"
                            label={product.stock <= 0 ? 'Sin stock' : `Quedan ${product.stock}`}
                            color={product.stock <= 0 ? 'error' : 'warning'}
                            sx={{ mt: 0.5, alignSelf: 'flex-start', height: 22, fontSize: '0.7rem' }}
                          />
                        )}
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              ))
            )}
          </Grid>
        </Box>
      </Box>

      {/* Right Panel - Order */}
      <Paper
        sx={{
          width: { xs: 300, sm: 320, md: 340, lg: 380, xl: 400 },
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
        }}
        elevation={3}
      >
        {/* Order Header */}
        <Box
          sx={{
            px: 2,
            py: 1.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
            // Subtle brand-tinted surface (theme-safe in light & dark) with a
            // left accent bar, instead of a solid block that loses contrast.
            bgcolor: (t) => `${t.palette.primary.main}0A`,
            borderLeft: '3px solid',
            borderLeftColor: 'primary.main',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ReceiptIcon sx={{ fontSize: 20, color: 'primary.main' }} />
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '1.05rem' }}>Orden Actual</Typography>
            {orderItems.length > 0 && (
              <Chip
                label={`${contarArticulos(orderItems)} ítems`}
                size="small"
                sx={{ ml: 'auto', height: 22, fontSize: '0.72rem', bgcolor: 'primary.main', color: 'primary.contrastText' }}
              />
            )}
          </Box>
          {(selectedTable || selectedCustomer) && (
            <Box sx={{ display: 'flex', gap: 0.75, mt: 1, flexWrap: 'wrap' }}>
              {selectedTable && (
                <Chip
                  icon={<TableIcon />}
                  label={`Mesa ${selectedTable.number}`}
                  color="secondary"
                  size="small"
                  variant="outlined"
                />
              )}
              {selectedCustomer && (
                <Chip
                  icon={<PersonIcon />}
                  label={selectedCustomer.name}
                  color="secondary"
                  size="small"
                  variant="outlined"
                />
              )}
            </Box>
          )}
        </Box>

        {/* Action Buttons */}
        <Box
          sx={{
            px: 1,
            py: 0.75,
            display: 'flex',
            gap: 0.5,
            flexWrap: 'wrap',
            '& .MuiButton-root': {
              minHeight: 28,
              py: 0.25,
              px: 1,
              fontSize: '0.75rem',
              textTransform: 'none',
            },
            '& .MuiButton-startIcon': { mr: 0.5, '& > svg': { fontSize: 16 } },
            '& .MuiIconButton-root': { p: 0.5 },
            '& .MuiIconButton-root svg': { fontSize: 18 },
          }}
        >
          <Button
            startIcon={<TableIcon />}
            onClick={() => setTableDialogOpen(true)}
            variant={selectedTable ? 'contained' : 'outlined'}
            size="small"
          >
            Mesa
          </Button>
          <Button
            startIcon={<PersonIcon />}
            onClick={() => setCustomerDialogOpen(true)}
            variant={selectedCustomer ? 'contained' : 'outlined'}
            size="small"
            color={selectedCustomer ? 'primary' : 'inherit'}
          >
            {selectedCustomer ? selectedCustomer.name : 'Cliente'}
          </Button>
          {priceLists.length > 1 && (
            <Button
              startIcon={<PriceChangeIcon />}
              size="small"
              variant={priceLists.find((l) => l.id === activePriceListId)?.is_default === false ? 'contained' : 'outlined'}
              color={priceLists.find((l) => l.id === activePriceListId)?.is_default === false ? 'secondary' : 'inherit'}
              onClick={() => setPriceListDialogOpen(true)}
              title="Cambiar lista de precios para los productos del carrito"
            >
              {priceLists.find((l) => l.id === activePriceListId)?.name || 'Precios'}
            </Button>
          )}
          {discountsModuleEnabled && (
            <Button
              startIcon={<DiscountIcon />}
              size="small"
              variant={orderTotals.discountAmount > 0 ? 'contained' : 'outlined'}
              color={orderTotals.discountAmount > 0 ? 'primary' : 'inherit'}
              onClick={() => setDiscountDialogOpen(true)}
              disabled={orderItems.length === 0 || !canApplyDiscount}
              title={!canApplyDiscount ? 'Tu rol no puede aplicar descuentos' : undefined}
            >
              {orderTotals.discountAmount > 0
                ? `-$${orderTotals.discountAmount.toLocaleString('es-CO')}`
                : 'Descuento'}
            </Button>
          )}
          <Button
            startIcon={
              selectedOrderType?.code === 'dine-in' ? <RestaurantIcon /> :
              selectedOrderType?.code === 'delivery' ? <DeliveryIcon /> :
              <FastfoodIcon />
            }
            onClick={() => setOrderTypeDialogOpen(true)}
            variant="contained"
            size="small"
            color={selectedOrderType?.code === 'dine-in' ? 'info' : selectedOrderType?.code === 'delivery' ? 'warning' : 'success'}
            style={{ backgroundColor: selectedOrderType?.display_color }}
          >
            {selectedOrderType?.name || 'Tipo'}
          </Button>
          {/* Delivery Info Button - Show when delivery type is selected */}
          {(selectedOrderType?.code === 'delivery' || selectedOrderType?.code === 'domicilio') && (
            <IconButton
              onClick={() => setDeliveryDialogOpen(true)}
              size="small"
              color="warning"
              title="Información de Domicilio"
              sx={{
                border: (deliveryInfo.customerName || deliveryInfo.address || deliveryInfo.phone) ? '2px solid' : '1px dashed',
                borderColor: 'warning.main'
              }}
            >
              <DeliveryIcon />
            </IconButton>
          )}
          {orderItems.length > 0 && (
            <>
              <IconButton
                onClick={() => setSplitBillDialogOpen(true)}
                size="small"
                color="info"
                title="Dividir Cuenta"
                disabled={isSavingOrder || isProcessingPayment}
              >
                <SplitIcon />
              </IconButton>
              <IconButton
                onClick={async () => {
                  if (await confirm({ title: 'Vaciar carrito', message: '¿Vaciar el carrito? Esto eliminará todos los productos.', variant: 'danger', confirmText: 'Vaciar' })) {
                    setOrderItems([]);
                    setCurrentOrder(null);
                    setSelectedTable(null);
                    setSelectedCustomer(null);
                    toast.info('Carrito vaciado');
                  }
                }}
                size="small"
                color="error"
                title={canCancelOrder ? 'Vaciar carrito' : 'Tu rol no puede cancelar órdenes'}
                disabled={!canCancelOrder}
              >
                <ClearIcon />
              </IconButton>
            </>
          )}
        </Box>

        <Divider />

        {/* Order Items */}
        <Box sx={{ flex: 1, overflow: 'auto', px: 1.5, py: 1 }}>
          {orderItems.length === 0 ? (
            <Box sx={{ 
              display: 'flex', 
              flexDirection: 'column', 
              alignItems: 'center', 
              justifyContent: 'center',
              height: '100%',
              color: 'text.secondary'
            }}>
              <RestaurantIcon sx={{ fontSize: 64, mb: 2 }} />
              <Typography>No hay productos en la orden</Typography>
            </Box>
          ) : (
            <OrderList
              items={orderItems}
              onUpdateQuantity={updateItemQuantity}
              onRemoveItem={removeItem}
              onEditNotes={handleEditNotes}
              onEditItem={(item) => {
                const product = products.find(p => p.id === item.product_id);
                if (product) {
                  setSelectedItemForModifierEdit(item);
                  setSelectedProductForModifier(product);
                  setModifierDialogOpen(true);
                }
              }}
            />
          )}
        </Box>

        <Divider />

        {/* Order Totals */}
        <Box sx={{ px: 2, py: 1.25 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.25 }}>
            <Typography variant="body2">Subtotal:</Typography>
            <Typography variant="body2">${orderTotals.subtotal.toLocaleString('es-CO')}</Typography>
          </Box>
          {orderTotals.discountAmount > 0 && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.25 }}>
              <Typography variant="body2" color="error.main">
                Descuento{discountType === 'percentage' ? ` (${Math.min(100, discountRaw)}%)` : ''}:
              </Typography>
              <Typography variant="body2" color="error.main">
                -${orderTotals.discountAmount.toLocaleString('es-CO')}
              </Typography>
            </Box>
          )}
          {orderTotals.isIVAResponsible && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.25 }}>
              <Typography variant="body2">IVA (19%):</Typography>
              <Typography variant="body2">${orderTotals.tax.toLocaleString('es-CO')}</Typography>
            </Box>
          )}
          {/* Service Charge - only show when enabled in config and checkbox is checked */}
          {serviceChargeEnabled && includeServiceCharge && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.25 }}>
              <Typography variant="body2" color="success.main">
                Servicio ({serviceChargePercent}%):
              </Typography>
              <Typography variant="body2" color="success.main">
                ${orderTotals.serviceCharge.toLocaleString('es-CO')}
              </Typography>
            </Box>
          )}
          {/* Signature: the running total is the one number everyone watches,
              so it's the largest, boldest element in the panel. */}
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              mt: 0.75,
              mb: 1,
              pt: 1,
              borderTop: '1px dashed',
              borderColor: 'divider',
            }}
          >
            <Typography
              variant="overline"
              sx={{ fontWeight: 700, letterSpacing: '0.12em', color: 'text.secondary', lineHeight: 2.2 }}
            >
              Total
            </Typography>
            <Typography
              color="primary"
              sx={{ fontWeight: 800, fontSize: '2rem', lineHeight: 1, letterSpacing: '-0.03em' }}
            >
              ${orderTotals.total.toLocaleString('es-CO')}
            </Typography>
          </Box>

          {/* Service Charge Checkbox - only visible when enabled in config */}
          {serviceChargeEnabled && (
            <Box sx={{ mb: 0.5 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={includeServiceCharge}
                    onChange={(e) => setIncludeServiceCharge(e.target.checked)}
                    color="success"
                    size="small"
                    sx={{ py: 0.25 }}
                  />
                }
                label={`Incluir Servicio (${serviceChargePercent}%)`}
                sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: '0.8rem' } }}
              />
            </Box>
          )}

          {!isDIANMode && isElectronicInvoicingEnabled && (
            <Box sx={{ mb: 0.5 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={needsElectronicInvoice}
                    onChange={(e) => setNeedsElectronicInvoice(e.target.checked)}
                    disabled={invoiceLimitStatus?.alternating_enabled || false}
                    color="primary"
                    size="small"
                    sx={{ py: 0.25 }}
                  />
                }
                label={
                  invoiceLimitStatus?.alternating_enabled
                    ? `Factura Electrónica (${invoiceLimitStatus?.message || ''})`
                    : 'Factura Electrónica'
                }
                sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: '0.8rem' } }}
              />
            </Box>
          )}

          {/* Action Buttons */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, mt: 1.25 }}>
            {/* Row 1: Management Actions */}
            <Box sx={{ display: 'flex', gap: 0.75 }}>
              <Button
                fullWidth
                size="small"
                variant="outlined"
                color="error"
                startIcon={<ClearIcon />}
                onClick={() => clearOrder(false)}
                disabled={orderItems.length === 0 || !canCancelOrder}
                title={!canCancelOrder ? 'Tu rol no puede cancelar órdenes' : undefined}
              >
                Cancelar
              </Button>
              <Button
                fullWidth
                size="small"
                variant="outlined"
                color="primary"
                startIcon={isSavingOrder ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                onClick={saveOrder}
                disabled={orderItems.length === 0 || isSavingOrder || isProcessingPayment}
              >
                {isSavingOrder ? 'Guardando...' : 'Guardar'}
              </Button>
            </Box>

            {/* Payment Action (Primary) — the money moment. Green, tall and
                full-width so it's unmistakable and easy to hit on a touch
                screen. Shows the amount so the cashier confirms what they cobrar. */}
            <Button
              fullWidth
              variant="contained"
              color="success"
              startIcon={isProcessingPayment ? <CircularProgress size={20} color="inherit" /> : <PaymentIcon />}
              onClick={handlePaymentClick}
              disabled={orderItems.length === 0 || !cashRegisterId || isSavingOrder || isProcessingPayment}
              sx={{ py: 1.5, fontSize: '1.05rem', fontWeight: 800, borderRadius: 2 }}
            >
              {isProcessingPayment
                ? 'Procesando...'
                : orderItems.length > 0
                  ? `Cobrar $${orderTotals.total.toLocaleString('es-CO')}`
                  : 'Cobrar'}
            </Button>
          </Box>
        </Box>
      </Paper>

      {/* Dialogs */}
      <PaymentDialog
        open={paymentDialogOpen}
        onClose={() => setPaymentDialogOpen(false)}
        total={orderTotals.total}
        paymentMethods={paymentMethods}
        onConfirm={processPayment}
        customer={selectedCustomer}
        needsElectronicInvoice={effectiveNeedsElectronicInvoice}
        defaultPrintReceipt={autoPrintReceipt}
        defaultConsumerEmail={defaultConsumerEmail}
      />

      <CustomerDialog
        open={customerDialogOpen}
        onClose={() => setCustomerDialogOpen(false)}
        onSelectCustomer={setSelectedCustomer}
        selectedCustomer={selectedCustomer}
      />

      {selectedProductForModifier && (
        <ModifierDialog
          open={modifierDialogOpen}
          onClose={() => {
            setModifierDialogOpen(false);
            setSelectedProductForModifier(null);
            setSelectedItemForModifierEdit(null);
          }}
          product={selectedProductForModifier}
          initialSelections={selectedItemForModifierEdit?.modifiers?.filter(m => m.modifier).map(m => ({
            modifier: m.modifier!,
            quantity: m.quantity || 1,
          })) || []}
          onConfirm={(selections) => {
            // Modifier-priced items still need to respect the active price
            // list: charging full base + modifiers on a Mayorista cart
            // would defeat the whole purpose of the markup. applyPriceList
            // returns the override-or-markup-adjusted unit price; modifier
            // price_change rides on top untouched (modifiers are extras —
            // they're discount-neutral by convention).
            const basePrice = applyPriceList(selectedProductForModifier.price, selectedProductForModifier.id);
            const modifiersPriceChange = selections.reduce(
              (sum, sel) => sum + sel.modifier.price_change * sel.quantity,
              0,
            );

            if (selectedItemForModifierEdit) {
              const quantity = selectedItemForModifierEdit.quantity;
              const subtotal = (basePrice * quantity) + (modifiersPriceChange * quantity);

              const updatedItem: OrderItem = {
                ...selectedItemForModifierEdit,
                unit_price: basePrice,
                subtotal: subtotal,
                modifiers: selections.map(sel => ({
                  order_item_id: selectedItemForModifierEdit.id || 0,
                  modifier_id: sel.modifier.id!,
                  modifier: sel.modifier,
                  price_change: sel.modifier.price_change,
                  quantity: sel.quantity,
                })),
              };

              setOrderItems(orderItems.map(item =>
                item.id === selectedItemForModifierEdit.id ? updatedItem : item
              ));
            } else {
              const subtotal = basePrice + modifiersPriceChange;

              const newItem: OrderItem = {
                id: Date.now(),
                product_id: selectedProductForModifier.id!,
                product: selectedProductForModifier,
                quantity: 1,
                unit_price: basePrice,
                subtotal: subtotal,
                modifiers: selections.map(sel => ({
                  order_item_id: 0,
                  modifier_id: sel.modifier.id!,
                  modifier: sel.modifier,
                  price_change: sel.modifier.price_change,
                  quantity: sel.quantity,
                })),
                notes: '',
              };

              setOrderItems([...orderItems, newItem]);
            }

            setModifierDialogOpen(false);
            setSelectedProductForModifier(null);
            setSelectedItemForModifierEdit(null);
          }}
        />
      )}

      {selectedProductForWeight && (
        <WeightInputDialog
          open={weightInputDialogOpen}
          onClose={() => {
            setWeightInputDialogOpen(false);
            setSelectedProductForWeight(null);
          }}
          productName={selectedProductForWeight.name}
          pricePerKg={applyPriceList(selectedProductForWeight.price, selectedProductForWeight.id)}
          roundingMode={weightRoundingMode}
          onConfirm={(kilos) => {
            const producto = selectedProductForWeight;
            const precioPorKg = applyPriceList(producto.price, producto.id!);
            // La CANTIDAD del renglon son kilos, y el unitario son $/kg: asi el
            // recibo, el descuento de inventario y el informe de margen hablan
            // todos de la misma unidad.
            setOrderItems((prev) => [...prev, {
              id: Date.now(),
              product_id: producto.id!,
              product: producto,
              quantity: kilos,
              unit_price: precioPorKg,
              subtotal: roundWeightMoney(precioPorKg * kilos, weightRoundingMode),
              notes: '',
              modifiers: [],
            } as OrderItem]);
            toast.success(`${producto.name}: ${kilos} kg`, {
              position: 'bottom-center',
              autoClose: 1500,
            });
            setWeightInputDialogOpen(false);
            setSelectedProductForWeight(null);
          }}
        />
      )}

      {selectedProductForPrice && (
        <PriceInputDialog
          open={priceInputDialogOpen}
          onClose={() => {
            setPriceInputDialogOpen(false);
            setSelectedProductForPrice(null);
          }}
          productName={selectedProductForPrice.name}
          suggestedPrice={selectedProductForPrice.price}
          onConfirm={(customPrice) => {
            // Create item with custom price
            const newItem: OrderItem = {
              id: Date.now(),
              product_id: selectedProductForPrice.id!,
              product: selectedProductForPrice,
              quantity: 1,
              unit_price: customPrice,
              subtotal: customPrice,
              notes: '',
              modifiers: [],
            };

            setOrderItems([...orderItems, newItem]);
            setPriceInputDialogOpen(false);
            setSelectedProductForPrice(null);

            toast.success(`${selectedProductForPrice.name} añadido con precio $${customPrice.toLocaleString('es-CO')}`, {
              position: 'bottom-center',
              autoClose: 1500,
            });
          }}
        />
      )}

      <TableSelector
        open={tableDialogOpen}
        onClose={() => setTableDialogOpen(false)}
        onSelectTable={setSelectedTable}
        selectedTable={selectedTable}
        onlyAvailable={!!(currentOrder && currentOrder.id && currentOrder.table_id)}
      />

      {/* Notes Dialog */}
      <Dialog
        open={notesDialogOpen}
        onClose={() => {
          setNotesDialogOpen(false);
          setSelectedItemForNotes(null);
          setItemNotes('');
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Agregar Comentario
        </DialogTitle>
        <DialogContent>
          {selectedItemForNotes && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" color="text.secondary">
                {selectedItemForNotes.product?.name}
              </Typography>
            </Box>
          )}
          <TextField
            autoFocus
            fullWidth
            multiline
            rows={3}
            label="Comentario"
            placeholder="Ej: Sin cebolla, sin tomate, etc."
            value={itemNotes}
            onChange={(e) => setItemNotes(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              setNotesDialogOpen(false);
              setSelectedItemForNotes(null);
              setItemNotes('');
            }}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSaveNotes}
            variant="contained"
            color="primary"
          >
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

      {/* Price List Selection Dialog */}
      <Dialog
        open={priceListDialogOpen}
        onClose={() => setPriceListDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Lista de Precios</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: 2 }}>
            {priceLists.map((list) => {
              const isSelected = list.id === activePriceListId;
              const markupLabel =
                list.markup_pct === 0
                  ? 'Sin ajuste'
                  : list.markup_pct > 0
                  ? `+${list.markup_pct}% sobre el precio base`
                  : `${list.markup_pct}% sobre el precio base`;
              return (
                <Button
                  key={list.id}
                  variant={isSelected ? 'contained' : 'outlined'}
                  size="large"
                  startIcon={<PriceChangeIcon />}
                  onClick={() => {
                    setActivePriceListId(list.id);
                    setPriceListDialogOpen(false);
                  }}
                  sx={{ justifyContent: 'flex-start', py: 2, textAlign: 'left' }}
                >
                  <Box>
                    <Typography variant="body1" sx={{ fontWeight: 600 }}>
                      {list.name}
                      {list.is_default && (
                        <Chip label="Default" size="small" sx={{ ml: 1, height: 18 }} />
                      )}
                    </Typography>
                    <Typography variant="caption" color={isSelected ? 'inherit' : 'text.secondary'}>
                      {markupLabel}
                    </Typography>
                  </Box>
                </Button>
              );
            })}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPriceListDialogOpen(false)}>Cancelar</Button>
        </DialogActions>
      </Dialog>

      {/* Order Type Selection Dialog */}
      <Dialog
        open={orderTypeDialogOpen}
        onClose={() => setOrderTypeDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Seleccionar Tipo de Pedido</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
            {orderTypes
              .filter((ot) => ot.code !== 'self_service' || selfServiceEnabled)
              .map((orderType) => {
              const isSelected = selectedOrderType?.id === orderType.id;
              const IconComponent =
                orderType.code === 'dine-in' ? RestaurantIcon :
                orderType.code === 'delivery' ? DeliveryIcon :
                FastfoodIcon;

              return (
                <Button
                  key={orderType.id}
                  variant={isSelected ? 'contained' : 'outlined'}
                  size="large"
                  startIcon={<IconComponent />}
                  onClick={() => {
                    setSelectedOrderType(orderType);
                    setOrderTypeDialogOpen(false);
                    // Open delivery dialog if this is a delivery order (check multiple codes)
                    if (orderType.code === 'delivery' || orderType.code === 'domicilio') {
                      setDeliveryDialogOpen(true);
                    }
                  }}
                  sx={{
                    justifyContent: 'flex-start',
                    py: 2,
                    ...(isSelected && orderType.display_color && {
                      backgroundColor: orderType.display_color,
                      '&:hover': {
                        backgroundColor: orderType.display_color,
                        opacity: 0.9,
                      }
                    })
                  }}
                >
                  {orderType.name}
                </Button>
              );
            })}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOrderTypeDialogOpen(false)}>
            Cancelar
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delivery Info Dialog */}
      <DeliveryInfoDialog
        open={deliveryDialogOpen}
        onClose={() => setDeliveryDialogOpen(false)}
        onConfirm={(info) => {
          setDeliveryInfo(info);
          setDeliveryDialogOpen(false);
        }}
        initialData={deliveryInfo}
      />

      {/* Discount Dialog */}
      <DiscountDialog
        open={discountDialogOpen}
        subtotal={orderTotals.subtotal}
        initialAmount={discountRaw}
        initialType={discountType}
        initialReasonId={discountReasonId}
        initialReasonText={discountReasonText}
        maxPercent={maxDiscountPercent}
        onClose={() => setDiscountDialogOpen(false)}
        onApply={({ amount, type, reasonId, reasonText }) => {
          setDiscountRaw(amount);
          setDiscountType(type);
          setDiscountReasonId(reasonId);
          setDiscountReasonText(reasonText || '');
          setDiscountDialogOpen(false);
        }}
        onClear={() => {
          setDiscountRaw(0);
          setDiscountReasonText('');
          setDiscountDialogOpen(false);
        }}
      />

      {/* Split Bill Dialog */}
      <SplitBillDialog
        open={splitBillDialogOpen}
        onClose={() => setSplitBillDialogOpen(false)}
        orderItems={orderItems}
        onProcessSplit={(splits) => {
          // Save the original order ID before processing splits
          // This order will be cancelled after all splits are paid
          if (currentOrder?.id) {
            setOriginalOrderIdForSplit(currentOrder.id);
          }
          setBillSplits(splits);
          setSplitBillDialogOpen(false);
          setActiveSplitIndex(0);
          // Open payment dialog for the first split
          if (splits.length > 0) {
            toast.info(`Procesando pago de ${splits[0].name} ($${splits[0].total.toLocaleString('es-CO')})`);
            setPaymentDialogOpen(true);
          }
        }}
        onSaveSplit={async (splits: BillSplit[], unallocatedItems: UnallocatedItem[]) => {
          try {
            setSplitBillDialogOpen(false);
            setIsSavingOrder(true);

            // Step 1: If original order is unsaved, save it first so we have a DB record to work with
            let originalOrderId = currentOrder?.id;
            if (!originalOrderId) {
              const savedOrder = await saveOrder();
              if (!savedOrder?.id) {
                throw new Error('No se pudo guardar la orden original antes de dividir');
              }
              originalOrderId = savedOrder.id;
            }

            // Step 2: Delete the original order FIRST to avoid duplicates.
            // The split orders will contain all the items, so the original is no longer needed.
            // If there are unallocated items, update the original instead of deleting.
            if (unallocatedItems.length === 0) {
              await wailsOrderService.deleteOrder(originalOrderId);
            } else {
              const remainingItems = unallocatedItems.map(unalloc => {
                const originalItem = orderItems.find(item => item.id === unalloc.itemId);
                if (!originalItem) throw new Error('Item not found');
                const unitPrice = (originalItem.subtotal || 0) / originalItem.quantity;
                const productId = originalItem.product_id || originalItem.product?.id;
                if (!productId) throw new Error('Product ID not found');
                return {
                  product_id: productId,
                  quantity: unalloc.quantity,
                  unit_price: unitPrice,
                  subtotal: unitPrice * unalloc.quantity,
                  notes: originalItem.notes,
                  modifiers: originalItem.modifiers,
                };
              });

              await wailsOrderService.updateOrder(originalOrderId, {
                type: selectedOrderType?.code as 'dine_in' | 'takeout' | 'delivery' || 'takeout',
                order_type_id: selectedOrderType?.id as unknown as number,
                table_id: selectedTable?.id,
                customer_id: selectedCustomer?.id,
                employee_id: user?.id,
                items: remainingItems,
                notes: currentOrder?.notes || '',
                source: 'pos',
                service_charge: 0,
              });
            }

            // Step 3: Create split orders AFTER original is handled (no duplicates possible)
            for (const split of splits) {
              const splitOrderItems = split.items.map(splitItem => {
                const originalItem = orderItems.find(item => item.id === splitItem.itemId);
                if (!originalItem) throw new Error('Item not found');
                const unitPrice = (originalItem.subtotal || 0) / originalItem.quantity;
                const productId = originalItem.product_id || originalItem.product?.id;
                if (!productId) throw new Error('Product ID not found');
                return {
                  product_id: productId,
                  quantity: splitItem.quantity,
                  unit_price: unitPrice,
                  subtotal: unitPrice * splitItem.quantity,
                  notes: originalItem.notes,
                  modifiers: originalItem.modifiers,
                };
              });

              const newOrder = await wailsOrderService.createOrder({
                type: selectedOrderType?.code as 'dine_in' | 'takeout' | 'delivery' || 'takeout',
                order_type_id: selectedOrderType?.id as unknown as number,
                table_id: unallocatedItems.length > 0 ? undefined : selectedTable?.id,
                customer_id: selectedCustomer?.id,
                employee_id: user?.id,
                items: splitOrderItems,
                notes: `${split.name} - Cuenta dividida`,
                source: 'split',
                service_charge: 0,
                ...((deliveryInfo.customerName || deliveryInfo.address || deliveryInfo.phone) && {
                  delivery_customer_name: deliveryInfo.customerName,
                  delivery_address: deliveryInfo.address,
                  delivery_phone: deliveryInfo.phone,
                }),
              });
              toast.success(`${split.name} guardada como orden #${newOrder.order_number || newOrder.id}`);
            }

            clearOrder(true);
            toast.success(`División guardada: ${splits.length} cuenta(s) creadas`);

          } catch (error: any) {
            console.error('Error saving split:', error);
            toast.error('Error al guardar la división: ' + (error.message || 'Error desconocido'));
          } finally {
            setIsSavingOrder(false);
          }
        }}
      />

      {/* Payment Dialog for Split Bill */}
      {billSplits.length > 0 && activeSplitIndex < billSplits.length && (
        <Dialog
          open={paymentDialogOpen && billSplits.length > 0}
          onClose={async () => {
            // When closing split payment dialog, ask for confirmation
            if (await confirm({ title: 'Cancelar división', message: '¿Cancelar división de cuentas? Se perderá el progreso de los pagos.', variant: 'danger', confirmText: 'Sí, cancelar', cancelText: 'Seguir' })) {
              setPaymentDialogOpen(false);
              setBillSplits([]);
              setActiveSplitIndex(0);
              setOriginalOrderIdForSplit(null);
            }
          }}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <PaymentIcon />
              <Typography variant="h6">
                Pago de {billSplits[activeSplitIndex]?.name}
              </Typography>
              <Chip
                label={`${activeSplitIndex + 1} de ${billSplits.length}`}
                color="primary"
              />
            </Box>
          </DialogTitle>
          <DialogContent>
            <Alert severity="info" sx={{ mb: 2 }}>
              <Typography variant="body2">
                Procesando pagos divididos. Productos incluidos en esta cuenta:
              </Typography>
              <Box component="ul" sx={{ mt: 1, mb: 0 }}>
                {billSplits[activeSplitIndex]?.items.map(splitItem => {
                  const orderItem = orderItems.find(item => item.id === splitItem.itemId);
                  if (!orderItem) return null;
                  const unitPrice = (orderItem.subtotal || 0) / orderItem.quantity;
                  const itemTotal = unitPrice * splitItem.quantity;
                  return (
                    <li key={splitItem.itemId}>
                      {splitItem.quantity}x {orderItem.product?.name || 'Producto'} - ${itemTotal.toLocaleString('es-CO')}
                    </li>
                  );
                })}
              </Box>
            </Alert>

            <PaymentDialog
              open={true}
              onClose={async () => {
                // Same confirmation as outer dialog
                if (await confirm({ title: 'Cancelar división', message: '¿Cancelar división de cuentas? Se perderá el progreso de los pagos.', variant: 'danger', confirmText: 'Sí, cancelar', cancelText: 'Seguir' })) {
                  setPaymentDialogOpen(false);
                  setBillSplits([]);
                  setActiveSplitIndex(0);
                  setOriginalOrderIdForSplit(null);
                }
              }}
              total={billSplits[activeSplitIndex]?.total || 0}
              paymentMethods={paymentMethods}
              onConfirm={async (paymentData) => {
                try {
                  // Get items for current split
                  const currentSplit = billSplits[activeSplitIndex];

                  // Process payment for this split with specific items
                  await processPayment(paymentData, currentSplit.items);

                  // Move to next split
                  const nextIndex = activeSplitIndex + 1;
                  if (nextIndex < billSplits.length) {
                    setActiveSplitIndex(nextIndex);
                    toast.info(`Procesando pago de ${billSplits[nextIndex].name} ($${billSplits[nextIndex].total.toLocaleString('es-CO')})`);
                  } else {
                    // All splits paid - cancel/delete the original order if it exists
                    if (originalOrderIdForSplit) {
                      try {
                        await wailsOrderService.deleteOrder(originalOrderIdForSplit);
                      } catch (deleteError) {
                        console.error('Error deleting original order:', deleteError);
                        // Don't fail the whole operation if delete fails
                      }
                    }
                    // Clear everything
                    setBillSplits([]);
                    setActiveSplitIndex(0);
                    setOriginalOrderIdForSplit(null);
                    setPaymentDialogOpen(false);
                    clearOrder(true); // Clear local state after all splits are paid
                    toast.success('¡Todos los pagos divididos procesados correctamente!');
                  }
                } catch (error) {
                  console.error('Error processing split payment:', error);
                  toast.error('Error al procesar el pago');
                }
              }}
              customer={selectedCustomer}
              needsElectronicInvoice={effectiveNeedsElectronicInvoice}
              defaultPrintReceipt={autoPrintReceipt}
            />
          </DialogContent>
        </Dialog>
      )}
    </Box>
  );
};

export default POS;