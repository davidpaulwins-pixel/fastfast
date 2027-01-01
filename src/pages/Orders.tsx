import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ClipboardList, LogOut, Package } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { getCity } from '../data';
import { getCustomerOrders, getOrder, type ApiOrder } from '../lib/api';
import { formatDate, formatNaira } from '../lib/format';
import { orderStatusLabel } from '../lib/orderStatus';

export function Orders() {
  const { orderAccess } = useStore();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<ApiOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const tokenById = useMemo(
    () => new Map(orderAccess.map((item) => [item.id, item.token])),
    [orderAccess],
  );

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      const localResults = await Promise.allSettled(
        orderAccess.map((item) => getOrder(item.id, item.token)),
      );
      if (!active) return;
      const byId = new Map<string, ApiOrder>();
      for (const result of localResults) {
        if (result.status === 'fulfilled') byId.set(result.value.order.id, result.value.order);
      }
      let accountFailed = false;
      if (user?.role === 'customer') {
        try {
          const account = await getCustomerOrders();
          if (!active) return;
          for (const order of account.orders) byId.set(order.id, order);
        } catch {
          accountFailed = true;
        }
      }
      if (!active) return;
      const loaded = [...byId.values()].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setOrders(loaded);
      if (loaded.length === 0 && (accountFailed || orderAccess.length > 0)) {
        setError('Could not load your orders from the server. Check your connection and try again.');
      } else {
        setError('');
      }
      setLoading(false);
    }

    void loadOrders();
    const timer = window.setInterval(() => void loadOrders(), 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [orderAccess, user]);

  async function handleLogout() {
    await logout();
    navigate('/', { replace: true });
  }

  return (
    <div className="container page">
      <div className="page-head orders-head">
        <div>
          <span className="eyebrow">
            <ClipboardList size={15} aria-hidden="true" /> My orders
          </span>
          <h1>Your orders</h1>
          <p>
            {user?.role === 'customer'
              ? 'Orders in your account, newest first. Open one to see live status, your delivery code and the fair-share receipt.'
              : 'Orders placed on this device, newest first. Open one to see live status, your delivery code and the fair-share receipt.'}
          </p>
        </div>
        {user && (
          <button type="button" className="btn btn-ghost" onClick={() => void handleLogout()}>
            <LogOut size={16} aria-hidden="true" /> Log out
          </button>
        )}
      </div>

      {loading && orders.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <ClipboardList size={30} aria-hidden="true" />
          </div>
          <h2>Loading your orders…</h2>
          <p>Checking the FASTFAST server for your order updates.</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <ClipboardList size={30} aria-hidden="true" />
          </div>
          <h2>No orders yet.</h2>
          <p>
            Order food, an appliance, furniture, or send a package across town. It will show up
            here.
          </p>
          {error && <div className="form-error">{error}</div>}
          <div className="empty-actions">
            <Link to="/market" className="btn btn-primary">
              Explore the market
            </Link>
            <Link to="/send" className="btn btn-ghost">
              Send a package
            </Link>
          </div>
        </div>
      ) : (
        <>
          {error && <div className="form-error">{error}</div>}
          <div className="orders-list">
            {orders.map((order) => {
              const delivered = order.status === 'delivered';
              const awaitingPayment = order.status === 'pending_payment';
              const status = orderStatusLabel(order.status);
              const extra = order.lines.length - 1;
              const first = order.lines[0];
              const token = tokenById.get(order.id);
              const to = token
                ? `/order/${encodeURIComponent(order.id)}?t=${encodeURIComponent(token)}`
                : `/order/${encodeURIComponent(order.id)}`;
              return (
                <Link to={to} className="order-card" key={order.id}>
                  <div className="order-card-top">
                    <div className="order-card-id">
                      <span className="order-id">{order.id}</span>
                      <span className="order-date">{formatDate(order.createdAt)}</span>
                    </div>
                    <span
                      className={`status-pill ${delivered ? 'status-done' : awaitingPayment ? 'status-pending' : ''}`}
                    >
                      {status}
                    </span>
                  </div>
                  <div className="order-card-body">
                    <div className="order-thumbs" aria-hidden="true">
                      {order.lines.slice(0, 3).map((line) => (
                        <span className="order-thumb" key={line.id}>
                          {line.kind === 'product' ? (
                            <SmartImage src={line.image} alt="" category={line.category} />
                          ) : (
                            <Package size={19} />
                          )}
                        </span>
                      ))}
                      {order.lines.length > 3 && (
                        <span className="order-thumb order-thumb-more">+{order.lines.length - 3}</span>
                      )}
                    </div>
                    <div className="order-card-info">
                      <strong>
                        {first?.name ?? 'Order'}
                        {extra > 0 ? ` + ${extra} more` : ''}
                      </strong>
                      <span>
                        {getCity(order.cityId).name} ·{' '}
                        {order.hasProducts ? 'Product order' : 'Courier job'}
                        {order.hasProducts && order.hasShipments ? ' + courier' : ''}
                      </span>
                    </div>
                    <div className="order-card-total">
                      <strong>{formatNaira(order.totals.total)}</strong>
                      <span>
                        Track order <ArrowRight size={15} aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
