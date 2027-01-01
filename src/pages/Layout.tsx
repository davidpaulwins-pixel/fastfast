import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ClipboardList,
  Home as HomeIcon,
  MapPin,
  Search,
  Send,
  ShoppingBag,
  Store,
  Truck,
  UserRound,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { PLATFORM_PAYOUT } from '../config';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { CITIES } from '../data';
import { CartDrawer } from '../components/CartDrawer';
import { LocationModal } from '../components/LocationModal';
import { RequestModal } from '../components/RequestModal';
import { Toast } from '../components/Toast';

export function Layout() {
  const { city, cartCount, setCartOpen, setRequestOpen } = useStore();
  const { user } = useAuth();
  const [locationOpen, setLocationOpen] = useState(false);
  const closeLocation = useCallback(() => setLocationOpen(false), []);
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const navClass = ({ isActive }: { isActive: boolean }) => `nav-link ${isActive ? 'active' : ''}`;
  const bottomClass = ({ isActive }: { isActive: boolean }) =>
    `bottom-link ${isActive ? 'active' : ''}`;
  const accountLabel = user
    ? user.role === 'vendor'
      ? 'Vendor'
      : user.role === 'rider'
        ? 'Rider'
        : user.role === 'customer'
          ? 'Account'
          : user.role === 'provider'
            ? 'Provider'
            : user.role === 'agent'
              ? 'Agent'
              : user.role === 'brand'
                ? 'Brand'
                : user.role === 'venue'
                  ? 'Venue owner'
                  : 'Admin'
    : 'Log in';
  const accountTo = user ? dashboardPath(user.role) : '/login';

  return (
    <div className="app-shell">
      <div className="announce">
        <div className="container announce-inner">
          <Truck size={14} aria-hidden="true" />
          <span>
            From the comfort of your home. Don’t stress — stress is for us.
          </span>
          <button type="button" onClick={() => setRequestOpen(true)}>
            Can&apos;t find it? Ask us
          </button>
        </div>
      </div>

      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="logo" aria-label="FASTFAST home">
            <span className="logo-mark" aria-hidden="true">
              F
            </span>
            <span className="logo-word">
              fast<span>fast</span>
            </span>
          </Link>

          <button
            type="button"
            className="location-pill"
            onClick={() => setLocationOpen(true)}
            aria-label={`Delivery city: ${city.name}. Change city`}
          >
            <span className="location-icon">
              <MapPin size={17} aria-hidden="true" />
            </span>
            <span className="location-text">
              <small>Deliver to</small>
              <strong>{city.name}</strong>
            </span>
            <ChevronDown size={15} className="location-chevron" aria-hidden="true" />
          </button>

          <nav className="desktop-nav" aria-label="Main navigation">
            <NavLink to="/" end className={navClass}>
              Home
            </NavLink>
            <NavLink to="/market" className={navClass}>
              Market
            </NavLink>
            <NavLink to="/services" className={navClass}>
              Services
            </NavLink>
            <NavLink to="/real-estate" className={navClass}>
              Property
            </NavLink>
            <NavLink to="/young-brands" className={navClass}>
              Young brands
            </NavLink>
            <NavLink to="/party-venues" className={navClass}>
              Venues
            </NavLink>
            <NavLink to="/baby" className={navClass}>
              Baby
            </NavLink>
            <NavLink to="/send" className={navClass}>
              Send a package
            </NavLink>
            <NavLink to="/partner" className={navClass}>
              Partner pay
            </NavLink>
            <NavLink to="/orders" className={navClass}>
              My orders
            </NavLink>
          </nav>

          <div className="header-actions">
            <Link
              to={accountTo}
              className="account-pill"
              aria-label={
                user
                  ? user.role === 'customer'
                    ? 'Open your customer account'
                    : `Open your ${accountLabel.toLowerCase()} dashboard`
                  : 'Log in or create an account'
              }
            >
              <UserRound size={16} aria-hidden="true" />
              <span>{accountLabel}</span>
            </Link>
            <Link to="/market" className="icon-btn header-search" aria-label="Search the market">
              <Search size={19} aria-hidden="true" />
            </Link>
            <button
              type="button"
              className="cart-button"
              onClick={() => setCartOpen(true)}
              aria-label={`Open basket with ${cartCount} item${cartCount === 1 ? '' : 's'}`}
            >
              <ShoppingBag size={18} aria-hidden="true" />
              <span className="cart-button-label">Basket</span>
              {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
            </button>
          </div>
        </div>
      </header>

      <main className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <Link to="/" className="logo logo-light" aria-label="FASTFAST home">
              <span className="logo-mark" aria-hidden="true">
                F
              </span>
              <span className="logo-word">
                fast<span>fast</span>
              </span>
            </Link>
            <p className="footer-slogan">
              From the comfort of your home. Don’t stress — stress is for us.
            </p>
            <p>
              Food, appliances, furniture, soap, accessories and parcels across town. Plus barbers, salons, car wash and mechanics.
            </p>
            <button type="button" className="footer-request" onClick={() => setRequestOpen(true)}>
              Request something
            </button>
          </div>

          <div className="footer-col">
            <h4>Shop</h4>
            <Link to="/market?category=food">Restaurants</Link>
            <Link to="/market?category=appliances">Appliance showrooms</Link>
            <Link to="/market?category=furniture">Furniture</Link>
            <Link to="/market?category=groceries">Groceries</Link>
            <Link to="/market?category=soap">DSV Soap</Link>
            <Link to="/market?category=accessories">DP Accessories</Link>
            <Link to="/baby">Baby toys &amp; essentials</Link>
            <Link to="/market">All categories</Link>
          </div>

          <div className="footer-col">
            <h4>Services</h4>
            <Link to="/services">Book a service</Link>
            <Link to="/services?type=groceries">Send a rider for groceries</Link>
            <Link to="/real-estate">Houses and land for sale</Link>
            <Link to="/verify-identity">Verify buyer identity</Link>
            <Link to="/register/agent">Advertise property</Link>
            <Link to="/young-brands">Young clothing brands</Link>
            <Link to="/register/brand">Apply for a brand spot</Link>
            <Link to="/party-venues">Party venues for rent</Link>
            <Link to="/register/venue">List your building</Link>
            <Link to="/send">Send a package</Link>
            <Link to="/partner">Partner pay</Link>
            <Link to="/orders">My orders</Link>
            <Link to="/register/vendor">Sell on FASTFAST</Link>
            <Link to="/register/rider">Ride with FASTFAST</Link>
            <Link to="/register/provider">List your service</Link>
            <Link to="/login">Log in or sign up</Link>
            <button type="button" onClick={() => setRequestOpen(true)}>
              Personal shopper
            </button>
          </div>

          <div className="footer-col footer-cities">
            <h4>Cities at launch</h4>
            <div className="footer-city-list">
              {CITIES.map((item) => (
                <button key={item.id} type="button" onClick={() => setLocationOpen(true)}>
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="container footer-bottom">
          <p>
            © 2026 FASTFAST. Founded by DP Enterprises. Prices in naira. Store names, menus and
            prices are set by partner stores.
          </p>
          <p>
            Orders are stored on the FASTFAST server. Online payments are processed by Paystack
            when connected.
          </p>
          <p className="footer-payout">
            FASTFAST platform share payout: <strong>{PLATFORM_PAYOUT.provider} · {PLATFORM_PAYOUT.accountNumber}</strong>
          </p>
        </div>
      </footer>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        <NavLink to="/" end className={bottomClass}>
          <HomeIcon size={20} aria-hidden="true" />
          <span>Home</span>
        </NavLink>
        <NavLink to="/market" className={bottomClass}>
          <Store size={20} aria-hidden="true" />
          <span>Market</span>
        </NavLink>
        <NavLink to="/send" className={bottomClass}>
          <Send size={20} aria-hidden="true" />
          <span>Send</span>
        </NavLink>
        <NavLink to="/orders" className={bottomClass}>
          <ClipboardList size={20} aria-hidden="true" />
          <span>Orders</span>
        </NavLink>
        <NavLink to={accountTo} className={bottomClass}>
          <UserRound size={20} aria-hidden="true" />
          <span>{user ? accountLabel : 'Account'}</span>
        </NavLink>
      </nav>

      <CartDrawer />
      <LocationModal open={locationOpen} onClose={closeLocation} />
      <RequestModal />
      <Toast />
    </div>
  );
}
