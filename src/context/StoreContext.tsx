import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CITY_MAP, PRODUCT_MAP, STORE_MAP, getCity, storeDeliversTo } from '../data';
import { calcCart, quoteShipment } from '../lib/pricing';
import {
  createOrder,
  type CreateOrderPayload,
  type CreateOrderResult,
} from '../lib/api';
import type {
  CartLine,
  CartTotals,
  City,
  CustomerDetails,
  PaymentMethod,
  Product,
  ShipmentDetails,
  Speed,
} from '../types';

const LS_CITY = 'fastfast_city';
const LS_CART = 'fastfast_cart';
const LS_SPEED = 'fastfast_speed';
const LS_CUSTOMER = 'fastfast_customer';
const LS_ORDER_ACCESS = 'fastfast_order_access';

type StoredCustomer = Pick<CustomerDetails, 'fullName' | 'phone' | 'email' | 'address' | 'area' | 'landmark'>;

export interface OrderAccess {
  id: string;
  token: string;
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function readInitialCity(): string {
  const stored = readStorage<string>(LS_CITY, 'lagos');
  return CITY_MAP[stored] ? stored : 'lagos';
}

function readInitialCart(): CartLine[] {
  const stored = readStorage<unknown>(LS_CART, []);
  return Array.isArray(stored) ? (stored as CartLine[]) : [];
}

function readInitialSpeed(): Speed {
  return readStorage<Speed>(LS_SPEED, 'standard') === 'express' ? 'express' : 'standard';
}

function readStoredCustomer(): StoredCustomer | null {
  return readStorage<StoredCustomer | null>(LS_CUSTOMER, null);
}

function readInitialOrderAccess(): OrderAccess[] {
  const stored = readStorage<unknown>(LS_ORDER_ACCESS, []);
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (item): item is OrderAccess =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as OrderAccess).id === 'string' &&
      typeof (item as OrderAccess).token === 'string',
  );
}

export interface ToastState {
  id: number;
  message: string;
}

interface StoreContextValue {
  cityId: string;
  city: City;
  setCity: (cityId: string) => void;
  cart: CartLine[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  speed: Speed;
  setSpeed: (speed: Speed) => void;
  totals: CartTotals;
  cartCount: number;
  addProduct: (product: Product) => void;
  addShipment: (details: ShipmentDetails) => void;
  updateQty: (lineId: string, qty: number) => void;
  removeLine: (lineId: string) => void;
  clearCart: () => void;
  orderAccess: OrderAccess[];
  rememberOrder: (orderId: string, token: string) => void;
  placeOrder: (input: { customer: CustomerDetails; paymentMethod: PaymentMethod }) => Promise<CreateOrderResult>;
  toast: ToastState | null;
  showToast: (message: string) => void;
  dismissToast: () => void;
  requestOpen: boolean;
  setRequestOpen: (open: boolean) => void;
  storedCustomer: StoredCustomer | null;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [cityId, setCityId] = useState<string>(readInitialCity);
  const [cart, setCart] = useState<CartLine[]>(readInitialCart);
  const [speed, setSpeedState] = useState<Speed>(readInitialSpeed);
  const [orderAccess, setOrderAccess] = useState<OrderAccess[]>(readInitialOrderAccess);
  const [cartOpen, setCartOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [storedCustomer, setStoredCustomer] = useState<StoredCustomer | null>(readStoredCustomer);
  const toastTimer = useRef<number | null>(null);

  const city = useMemo(() => getCity(cityId), [cityId]);
  const totals = useMemo(() => calcCart(cart, city, speed), [cart, city, speed]);
  const cartCount = useMemo(() => cart.reduce((sum, line) => sum + line.qty, 0), [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_CITY, JSON.stringify(cityId));
    } catch {
      // Storage can be full or blocked. The app still works for this session.
    }
  }, [cityId]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_CART, JSON.stringify(cart));
    } catch {
      // Ignore storage errors.
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SPEED, JSON.stringify(speed));
    } catch {
      // Ignore storage errors.
    }
  }, [speed]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_ORDER_ACCESS, JSON.stringify(orderAccess));
    } catch {
      // Ignore storage errors.
    }
  }, [orderAccess]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const showToast = useCallback((message: string) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message });
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  const setCity = useCallback(
    (nextCityId: string) => {
      if (!CITY_MAP[nextCityId] || nextCityId === cityId) return;
      const nextCity = CITY_MAP[nextCityId];
      const remaining = cart.filter((line) =>
        line.kind === 'product'
          ? !line.storeId || storeDeliversTo(line.storeId, nextCityId)
          : line.shipment?.cityId === nextCityId,
      );
      const removed = cart.filter((line) => !remaining.includes(line)).reduce((sum, line) => sum + line.qty, 0);
      setCityId(nextCityId);
      if (remaining.length !== cart.length) {
        setCart(remaining);
        showToast(`${removed} item${removed === 1 ? '' : 's'} removed. Not available in ${nextCity.name} yet.`);
      }
    },
    [cart, cityId, showToast],
  );

  const addProduct = useCallback(
    (product: Product) => {
      if (!storeDeliversTo(product.storeId, cityId)) {
        showToast(`${STORE_MAP[product.storeId]?.name ?? 'This store'} does not deliver to ${city.name} yet.`);
        return;
      }
      const lineId = `p-${product.id}`;
      setCart((prev) => {
        const existing = prev.find((line) => line.id === lineId);
        if (existing) {
          return prev.map((line) =>
            line.id === lineId ? { ...line, qty: Math.min(20, line.qty + 1) } : line,
          );
        }
        const line: CartLine = {
          id: lineId,
          kind: 'product',
          productId: product.id,
          name: product.name,
          subtitle: STORE_MAP[product.storeId]?.name ?? 'FASTFAST partner',
          price: product.price,
          qty: 1,
          image: product.image,
          storeId: product.storeId,
          category: product.category,
          bulky: product.bulky,
        };
        return [...prev, line];
      });
      setCartOpen(true);
    },
    [city.name, cityId, showToast],
  );

  const addShipment = useCallback((details: ShipmentDetails) => {
    const price = quoteShipment(details.sizeId, details.express, details.fragile);
    const label = details.sizeId.charAt(0).toUpperCase() + details.sizeId.slice(1);
    const line: CartLine = {
      id: `s-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      kind: 'shipment',
      name: `${label} courier job${details.fragile ? ' · Fragile' : ''}`,
      subtitle: `${details.pickupAddress} → ${details.dropoffAddress}`,
      price,
      qty: 1,
      category: 'groceries',
      shipment: details,
    };
    setCart((prev) => [...prev, line]);
    setCartOpen(true);
  }, []);

  const updateQty = useCallback((lineId: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) return prev.filter((line) => line.id !== lineId);
      return prev.map((line) =>
        line.id === lineId && line.kind === 'product' ? { ...line, qty: Math.min(20, qty) } : line,
      );
    });
  }, []);

  const removeLine = useCallback((lineId: string) => {
    setCart((prev) => prev.filter((line) => line.id !== lineId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const setSpeed = useCallback((nextSpeed: Speed) => setSpeedState(nextSpeed), []);

  const rememberOrder = useCallback((orderId: string, token: string) => {
    setOrderAccess((prev) => {
      const next = [{ id: orderId, token }, ...prev.filter((item) => item.id !== orderId)];
      try {
        localStorage.setItem(LS_ORDER_ACCESS, JSON.stringify(next));
      } catch {
        // The order link stays usable for this session.
      }
      return next;
    });
  }, []);

  const placeOrder = useCallback(
    async ({ customer, paymentMethod }: { customer: CustomerDetails; paymentMethod: PaymentMethod }) => {
      if (cart.length === 0) throw new Error('Your basket is empty.');
      const lines: CreateOrderPayload['lines'] = cart.map((line) => {
        if (line.kind === 'product') {
          if (!line.productId) throw new Error('One item in your basket is not valid.');
          return { kind: 'product', productId: line.productId, qty: line.qty };
        }
        if (!line.shipment) throw new Error('One courier job in your basket is not valid.');
        return { kind: 'shipment', shipment: line.shipment };
      });

      const result = await createOrder({
        cityId,
        speed,
        paymentMethod,
        customer,
        lines,
      });

      rememberOrder(result.order.id, result.accessToken);
      setCart([]);
      setSpeedState('standard');
      const savedCustomer: StoredCustomer = {
        fullName: customer.fullName,
        phone: customer.phone,
        email: customer.email ?? '',
        address: customer.address,
        area: customer.area,
        landmark: customer.landmark ?? '',
      };
      setStoredCustomer(savedCustomer);
      try {
        localStorage.setItem(LS_CUSTOMER, JSON.stringify(savedCustomer));
      } catch {
        // The order is already saved on the server.
      }
      return result;
    },
    [cart, cityId, rememberOrder, speed],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      cityId,
      city,
      setCity,
      cart,
      cartOpen,
      setCartOpen,
      speed,
      setSpeed,
      totals,
      cartCount,
      addProduct,
      addShipment,
      updateQty,
      removeLine,
      clearCart,
      orderAccess,
      rememberOrder,
      placeOrder,
      toast,
      showToast,
      dismissToast,
      requestOpen,
      setRequestOpen,
      storedCustomer,
    }),
    [
      cityId,
      city,
      setCity,
      cart,
      cartOpen,
      speed,
      setSpeed,
      totals,
      cartCount,
      addProduct,
      addShipment,
      updateQty,
      removeLine,
      clearCart,
      orderAccess,
      rememberOrder,
      placeOrder,
      toast,
      showToast,
      dismissToast,
      requestOpen,
      storedCustomer,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used inside StoreProvider');
  return context;
}

/** Used by tests and future checkout links without importing the product list. */
export function productExists(productId: string): boolean {
  return Boolean(PRODUCT_MAP[productId]);
}
