import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bike,
  Check,
  CheckCircle2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProductCard } from '../components/ProductCard';
import { SmartImage } from '../components/SmartImage';
import { StoreCard } from '../components/StoreCard';
import { useStore } from '../context/StoreContext';
import {
  CATEGORIES,
  CITIES,
  DSV_SOAP_PHONE,
  PRODUCT_MAP,
  STORES,
  popularForCity,
  productsForCity,
  storesForCity,
} from '../data';
import { formatNaira } from '../lib/format';
import { calcShares } from '../lib/pricing';
import { SERVICE_TYPES } from '../lib/services';

export function Home() {
  const { cityId, city, setRequestOpen } = useStore();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const cityProducts = useMemo(() => productsForCity(cityId), [cityId]);
  const cityStores = useMemo(() => storesForCity(cityId), [cityId]);

  const popular = useMemo(() => popularForCity(cityId).slice(0, 8), [cityId]);
  const restaurants = useMemo(
    () =>
      cityStores
        .filter((store) => store.kind === 'restaurant' && !store.local)
        .sort((a, b) => b.rating - a.rating),
    [cityStores],
  );
  const localStores = useMemo(() => cityStores.filter((store) => store.local), [cityStores]);
  const applianceProducts = useMemo(
    () =>
      cityProducts
        .filter((product) => product.category === 'appliances')
        .sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)) || b.rating - a.rating)
        .slice(0, 4),
    [cityProducts],
  );
  const homeProducts = useMemo(
    () =>
      cityProducts
        .filter((product) => !['food', 'appliances', 'soap'].includes(product.category))
        .sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)) || b.rating - a.rating)
        .slice(0, 4),
    [cityProducts],
  );
  const soapProducts = useMemo(
    () =>
      cityProducts
        .filter((product) => product.category === 'soap')
        .sort((a, b) => a.price - b.price),
    [cityProducts],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const product of cityProducts) {
      counts[product.category] = (counts[product.category] ?? 0) + 1;
    }
    return counts;
  }, [cityProducts]);

  const exampleItemPrice = 6500;
  const exampleShares = calcShares(exampleItemPrice, city.baseFee);
  const exampleTotal = exampleItemPrice + city.baseFee;
  const exampleBarTotal = exampleTotal || 1;
  const riderShareExample = calcShares(0, city.baseFee).transporter;

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const term = query.trim();
    navigate(term ? `/market?q=${encodeURIComponent(term)}` : '/market');
  };

  const heroJollof = PRODUCT_MAP['cr-jollof-chicken'];
  const heroTv = PRODUCT_MAP['slot-lg-tv'];

  return (
    <>
      <section className="container hero-wrap">
        <div className="hero">
          <div className="hero-copy">
            <span className="hero-eyebrow">
              <span className="pulse-dot" aria-hidden="true" /> Same-day delivery in {CITIES.length}{' '}
              Nigerian cities
            </span>
            <h1>
              Anything you need.
              <br />
              <span>Delivered today.</span>
            </h1>
            <p className="hero-slogan">
              From the comfort of your home. Don’t stress — stress is for us.
            </p>
            <p className="hero-lead">
              Jollof from a local kitchen, a fridge from an authorised showroom, furniture for the
              new flat, soap by the litre, or a parcel across town. One app, one day.
            </p>

            <form className="hero-search" onSubmit={submitSearch} role="search">
              <Search size={20} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search jollof, LG TV, sofa, soap..."
                aria-label="Search products and stores"
              />
              <button type="submit" className="btn btn-primary">
                Search
              </button>
            </form>

            <div className="hero-tags">
              <span>Popular:</span>
              {['Jollof rice', 'LG TV', 'Sofa', 'Soap'].map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => navigate(`/market?q=${encodeURIComponent(term)}`)}
                >
                  {term}
                </button>
              ))}
            </div>

            <div className="hero-stats">
              <div>
                <strong>{CITIES.length}</strong>
                <span>cities at launch</span>
              </div>
              <div>
                <strong>{STORES.length}</strong>
                <span>partner stores</span>
              </div>
              <div>
                <strong>82%</strong>
                <span>to the producer</span>
              </div>
            </div>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="hero-blob" />
            <div className="hero-ring" />
            <div className="hero-plate">
              <SmartImage src={heroJollof.image} alt="" category="food" />
            </div>

            <div className="float-card float-arrival">
              <span className="float-icon float-icon-green">
                <Bike size={20} />
              </span>
              <div>
                <small>Arriving today</small>
                <strong>By 6:30 PM</strong>
              </div>
              <CheckCircle2 size={19} className="float-check" />
            </div>

            <div className="float-card float-product">
              <div className="float-product-thumb">
                <SmartImage src={heroTv.image} alt="" category="appliances" />
              </div>
              <div>
                <small>Appliances · today</small>
                <strong>LG 55&quot; Smart TV</strong>
                <span>{formatNaira(heroTv.price)}</span>
              </div>
            </div>

            <div className="float-card float-rider">
              <span className="float-icon float-icon-orange">
                <ShieldCheck size={19} />
              </span>
              <div>
                <small>Fair pay on this drop</small>
                <strong>Rider earns {formatNaira(riderShareExample)}</strong>
              </div>
            </div>

            <span className="hero-sticker">
              Same
              <br />
              day
            </span>
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">One app, everything</span>
            <h2>What do you need today?</h2>
          </div>
        </div>
        <div className="category-grid">
          {CATEGORIES.map((category) => (
            <Link
              key={category.id}
              to={`/market?category=${category.id}`}
              className="category-tile"
              style={{ background: category.tint }}
            >
              <span className="category-icon" style={{ color: category.color }}>
                <CategoryIcon id={category.id} size={24} />
              </span>
              <span className="category-text">
                <strong>{category.short}</strong>
                <small>
                  {categoryCounts[category.id] ?? 0} item
                  {(categoryCounts[category.id] ?? 0) === 1 ? '' : 's'} in {city.name}
                </small>
              </span>
              <ArrowRight size={17} className="category-arrow" aria-hidden="true" />
            </Link>
          ))}
          <Link to="/send" className="category-tile category-tile-send">
            <span className="category-icon">
              <Truck size={24} />
            </span>
            <span className="category-text">
              <strong>Send a package</strong>
              <small>Courier across {city.name}</small>
            </span>
            <ArrowRight size={17} className="category-arrow" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Services near you</span>
            <h2>Book a barber, salon, car wash, mechanic or grocery errand.</h2>
            <p>Send your name, number and time. A nearby shop or rider accepts and calls you.</p>
          </div>
          <Link to="/services" className="text-link">
            All services <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="service-grid">
          {SERVICE_TYPES.map((service) => (
            <Link
              key={service.id}
              to={`/services?type=${service.id}`}
              className="service-tile"
              style={{ background: service.tint }}
            >
              <span className="service-tile-emoji" aria-hidden="true">
                {service.emoji}
              </span>
              <span className="service-tile-text">
                <strong>{service.shortTitle}</strong>
                <small>{service.shortBlurb}</small>
              </span>
              <ArrowRight size={17} className="category-arrow" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="real-estate-cta">
          <div>
            <span className="eyebrow">Real estate</span>
            <h2>Houses and land for sale.</h2>
            <p>
              Browse homes and land from agents. Are you an agent? Advertise each house or land for
              ₦150,000, plus 1% when it sells.
            </p>
          </div>
          <div className="real-estate-cta-actions">
            <Link to="/real-estate" className="btn btn-primary">
              See property
            </Link>
            <Link to="/register/agent" className="btn btn-ghost">
              I am an agent
            </Link>
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Young brands, party places and baby</span>
            <h2>More ways to shop and celebrate.</h2>
          </div>
        </div>
        <div className="service-grid">
          <Link to="/young-brands" className="service-tile" style={{ background: '#FCE7F3' }}>
            <span className="service-tile-emoji" aria-hidden="true">
              👕
            </span>
            <span className="service-tile-text">
              <strong>Clothing brand owners</strong>
              <small>Are you a young brand owner? Put up your pieces for Nigerians to see and wear.</small>
            </span>
            <ArrowRight size={17} className="category-arrow" aria-hidden="true" />
          </Link>
          <Link to="/party-venues" className="service-tile" style={{ background: '#FEF3C7' }}>
            <span className="service-tile-emoji" aria-hidden="true">
              🎉
            </span>
            <span className="service-tile-text">
              <strong>Party venues for rent</strong>
              <small>Verified halls, gardens and rooftops. Tell the owner what you want to use it for.</small>
            </span>
            <ArrowRight size={17} className="category-arrow" aria-hidden="true" />
          </Link>
          <Link to="/baby" className="service-tile" style={{ background: '#FFE4E6' }}>
            <span className="service-tile-emoji" aria-hidden="true">
              🍼
            </span>
            <span className="service-tile-text">
              <strong>Baby toys and essentials</strong>
              <small>Toys, onesies, feeding bottles, diapers and bath care for your baby.</small>
            </span>
            <ArrowRight size={17} className="category-arrow" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Trending in {city.name}</span>
            <h2>Hot right now</h2>
          </div>
          <Link to="/market" className="text-link">
            See the full market <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="product-grid">
          {popular.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Food, fast</span>
            <h2>Restaurants Nigerians love</h2>
            <p>From national favourites to the neighbourhood kitchen down the road.</p>
          </div>
          <Link to="/market?category=food" className="text-link">
            All food <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="store-row">
          {restaurants.map((store) => (
            <StoreCard key={store.id} store={store} />
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="split-panel">
          <div className="split-intro">
            <span className="eyebrow eyebrow-light">Showroom to sitting room</span>
            <h2>Big appliances. At your door today.</h2>
            <p>
              Shop authorised showrooms with real warranties. Bulky items get a bigger vehicle, and
              that cost is shown before you pay.
            </p>
            <ul className="tick-list">
              <li>
                <Check size={16} aria-hidden="true" /> Genuine products with warranty
              </li>
              <li>
                <Check size={16} aria-hidden="true" /> Van delivery for bulky items
              </li>
              <li>
                <Check size={16} aria-hidden="true" /> Same-day in {city.name}
              </li>
            </ul>
            <Link to="/market?category=appliances" className="btn btn-light">
              Shop appliances <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="split-products">
            {applianceProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Proudly local</span>
            <h2>Local favourites in {city.name}</h2>
            <p>Neighbourhood kitchens and markets that make {city.name} taste like home.</p>
          </div>
          <span className="local-note">
            <MapPin size={15} aria-hidden="true" /> Only in {city.name}
          </span>
        </div>
        {localStores.length > 0 ? (
          <div className="store-row local-row">
            {localStores.map((store) => (
              <StoreCard key={store.id} store={store} />
            ))}
          </div>
        ) : (
          <p className="empty-inline">More local stores are joining in {city.name}.</p>
        )}
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Beyond the kitchen</span>
            <h2>Home, wardrobe and wellness</h2>
            <p>Furniture, fresh foodstuff, made-in-Nigeria fashion and pharmacy essentials.</p>
          </div>
          <Link to="/market" className="text-link">
            Browse everything <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="product-grid">
          {homeProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Open now · DSV Soap</span>
            <h2>Soap and sharwama. Straight to your door.</h2>
            <p>Choose 1, 5 or 10 litres of DSV liquid soap, or the Krispy Creamy Seasoned Sharwama at ₦3,500.</p>
          </div>
          <Link to="/market?category=soap" className="text-link">
            Shop all soap <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="soap-notice" role="note">
          <strong>Open now:</strong>
          <span>
            DSV Soap is open. Buy soap by the litre or the Krispy Creamy Seasoned Sharwama for
            ₦3,500. Call or WhatsApp <a href={`tel:${DSV_SOAP_PHONE}`}>{DSV_SOAP_PHONE}</a>.
          </span>
        </div>
        <div className="product-grid">
          {soapProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="fair-panel">
          <div className="fair-copy">
            <span className="eyebrow eyebrow-light">
              <ShieldCheck size={15} aria-hidden="true" /> Fair pay, by design
            </span>
            <h2>Everyone who makes the day happen gets paid.</h2>
            <p>
              No mystery margins. Every basket shows who earns what before you pay, and the same
              rule applies to every order.
            </p>
            <div className="fair-roles">
              <div>
                <strong>82%</strong>
                <span>Producer</span>
                <small>of every item sale</small>
              </div>
              <div>
                <strong>4%</strong>
                <span>Creator</span>
                <small>for listing or referral</small>
              </div>
              <div>
                <strong>85%</strong>
                <span>Transporter</span>
                <small>of every delivery fee</small>
              </div>
            </div>
            <Link to="/partner" className="btn btn-light">
              See how partner pay works <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>

          <div className="fair-receipt">
            <div className="receipt-head">
              <span>Example order</span>
              <span>
                <MapPin size={13} aria-hidden="true" /> {city.name}
              </span>
            </div>
            <div className="receipt-line">
              <span>Jollof rice &amp; chicken</span>
              <strong>{formatNaira(exampleItemPrice)}</strong>
            </div>
            <div className="receipt-line">
              <span>Standard delivery</span>
              <strong>{formatNaira(city.baseFee)}</strong>
            </div>
            <div className="receipt-divider" />
            <div className="receipt-row">
              <span>
                <i className="share-dot dot-producer" aria-hidden="true" /> Producer
              </span>
              <strong>{formatNaira(exampleShares.producer)}</strong>
            </div>
            <div className="receipt-row">
              <span>
                <i className="share-dot dot-creator" aria-hidden="true" /> Creator
              </span>
              <strong>{formatNaira(exampleShares.creator)}</strong>
            </div>
            <div className="receipt-row">
              <span>
                <i className="share-dot dot-transporter" aria-hidden="true" /> Transporter
              </span>
              <strong>{formatNaira(exampleShares.transporter)}</strong>
            </div>
            <div className="receipt-row">
              <span>
                <i className="share-dot dot-platform" aria-hidden="true" /> FASTFAST
              </span>
              <strong>{formatNaira(exampleShares.platform)}</strong>
            </div>
            <div className="share-bar receipt-bar" aria-hidden="true">
              <span
                className="dot-producer"
                style={{ width: `${(exampleShares.producer / exampleBarTotal) * 100}%` }}
              />
              <span
                className="dot-creator"
                style={{ width: `${(exampleShares.creator / exampleBarTotal) * 100}%` }}
              />
              <span
                className="dot-transporter"
                style={{ width: `${(exampleShares.transporter / exampleBarTotal) * 100}%` }}
              />
              <span
                className="dot-platform"
                style={{ width: `${(exampleShares.platform / exampleBarTotal) * 100}%` }}
              />
            </div>
            <div className="receipt-total">
              <span>Customer pays</span>
              <strong>{formatNaira(exampleTotal)}</strong>
            </div>
            <p className="receipt-note">Every naira is accounted for.</p>
          </div>
        </div>
      </section>

      <section className="section container section-last">
        <div className="request-banner">
          <div className="request-copy">
            <span className="eyebrow">Can&apos;t find it?</span>
            <h2>If it exists in your city, we can get it today.</h2>
            <p>
              A birthday cake, a spare fridge part, ten office chairs, a last-minute gift. Tell our
              personal shoppers what you need.
            </p>
          </div>
          <div className="request-actions">
            <button
              type="button"
              className="btn btn-dark"
              onClick={() => setRequestOpen(true)}
            >
              <Sparkles size={17} aria-hidden="true" /> Ask a personal shopper
            </button>
            <Link to="/send" className="btn btn-ghost">
              <Truck size={17} aria-hidden="true" /> Send a package instead
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
