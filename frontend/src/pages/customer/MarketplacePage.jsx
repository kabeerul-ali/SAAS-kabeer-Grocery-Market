import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../services/api";
import "./marketplace.css";
import { useCart } from "../../context/useCart";
import { useAuth } from "../../context/useAuth";
import ReviewSection from "./ReviewSection";
import CustomerDashboardPanel from "./CustomerDashboardPanel";
import { demoCatalogProducts } from "../../data/demoCatalog";

function MarketplaceIcon({ name, size = 21 }) {
  const paths = {
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    cart: <><path d="M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 1.9-1.4L22 8H6" /><circle cx="10" cy="21" r="1" /><circle cx="18" cy="21" r="1" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
    home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1Z" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    minus: <path d="M5 12h14" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const LOCATION_STORAGE_KEY = "grocery_marketplace_delivery_location";

function readSavedLocation() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCATION_STORAGE_KEY) || "null");
    if (saved && Number.isFinite(Number(saved.lat)) && Number.isFinite(Number(saved.lng))) return saved;
  } catch { /* Ignore malformed browser storage and ask for location again. */ }
  return null;
}

const money = (value) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    value || 0,
  );

export default function MarketplacePage({ onSignIn, onSignOut }) {
  const {
    cart,
    loading: cartLoading,
    message: cartMessage,
    addItem,
    updateItem,
    removeItem,
    refresh: refreshCart,
  } = useCart();
  const { user, token } = useAuth();
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [guestProfileOpen, setGuestProfileOpen] = useState(false);
  const [cartActionError, setCartActionError] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [addressForm, setAddressForm] = useState({
    label: "Home",
    recipientName: "",
    phone: "",
    line1: "",
    line2: "",
    landmark: "",
    city: "",
    state: "",
    postalCode: "",
  });
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [directCheckoutItem, setDirectCheckoutItem] = useState(null);
  const [phoneLast4, setPhoneLast4] = useState('');
  const [checkoutError, setCheckoutError] = useState("");
  const [orderConfirmation, setOrderConfirmation] = useState(null);
  const [location, setLocation] = useState(readSavedLocation);
  const [locationName, setLocationName] = useState(() => readSavedLocation()?.name || "");
  const [locationPickerOpen, setLocationPickerOpen] = useState(() => !readSavedLocation());
  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState([]);
  const [locationSearchBusy, setLocationSearchBusy] = useState(false);
  const [pendingProduct, setPendingProduct] = useState(null);
  const [pendingQuantity, setPendingQuantity] = useState(1);
  const [searchOpen, setSearchOpen] = useState(false);
  const [radiusKm, setRadiusKm] = useState(5);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isDemoCatalog, setIsDemoCatalog] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [shopFilter, setShopFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);

  const restoredLocationLoad = useRef(false);
  const geocodeQueue = useRef(Promise.resolve());
  const lastGeocodeRequestAt = useRef(0);

  useEffect(() => {
    if (!checkoutOpen || !token) return undefined;
    let cancelled = false;
    apiRequest("/addresses", { token })
      .then((result) => {
        if (cancelled) return;
        setAddresses(result.data);
        setSelectedAddressId(
          result.data.find((address) => address.isDefault)?._id ||
            result.data[0]?._id ||
            "",
        );
      })
      .catch((requestError) => {
        if (!cancelled) setCheckoutError(requestError.message);
      });
    return () => {
      cancelled = true;
    };
  }, [checkoutOpen, token]);

  const loadCatalog = useCallback(async (coords) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        lat: String(coords.lat),
        lng: String(coords.lng),
        limit: "100",
      });
      const productResult = await apiRequest(`/products?${params.toString()}`);
      const nextProducts = Array.isArray(productResult.data?.products)
        ? productResult.data.products
        : [];

      // Local preview is strictly a public-marketplace display fallback.
      // Demo items never enter the cart or checkout flow.
      const useDemoCatalog = nextProducts.length === 0;
      const catalogProducts = useDemoCatalog ? demoCatalogProducts : nextProducts;
      setProducts(catalogProducts);
      setIsDemoCatalog(useDemoCatalog);

      const categoryMap = new Map();
      catalogProducts.forEach((product) => {
        const item = product.category;
        const id = item?._id || item?.id;
        if (id && item?.name) categoryMap.set(String(id), { _id: String(id), name: item.name });
      });
      setCategories([...categoryMap.values()]);
      setRadiusKm(5);
    } catch {
      // Keep the public storefront useful during a temporary catalog/API outage.
      setProducts(demoCatalogProducts);
      setIsDemoCatalog(true);
      setCategories([...new Map(demoCatalogProducts.map((product) => [
        String(product.category._id),
        { _id: String(product.category._id), name: product.category.name },
      ])).values()]);
      setError("");
      setRadiusKm(5);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = readSavedLocation();
    if (saved && !restoredLocationLoad.current) {
      restoredLocationLoad.current = true;
      loadCatalog(saved);
    }
  }, [loadCatalog]);

  function requestGeocoding(url) {
    const request = geocodeQueue.current.then(async () => {
      const delay = Math.max(0, 1100 - (Date.now() - lastGeocodeRequestAt.current));
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      lastGeocodeRequestAt.current = Date.now();
      return fetch(url, { headers: { Accept: "application/json", "Accept-Language": "en" } });
    });
    geocodeQueue.current = request.catch(() => undefined);
    return request;
  }

  function formatLocationName(result) {
    const a = result.address || {};
    const primary = a.suburb || a.neighbourhood || a.village || a.town || a.city || a.county || a.state;
    const secondary = a.city || a.town || a.state_district || a.state;
    return [primary, secondary].filter((v, i, all) => v && all.indexOf(v) === i).slice(0, 2).join(", ") || result.display_name?.split(",").slice(0, 2).join(",") || "Selected location";
  }

  async function searchLocations(event) {
    event.preventDefault();
    if (locationQuery.trim().length < 3) { setLocationError("Enter at least 3 characters to search."); return; }
    setLocationError(""); setLocationSearchBusy(true); setLocationResults([]);
    try {
      const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=" + encodeURIComponent(locationQuery.trim());
      const response = await requestGeocoding(url);
      if (!response.ok) throw new Error("Location search is temporarily unavailable.");
      const results = await response.json(); setLocationResults(results);
      if (!results.length) setLocationError("No matching places found. Try another area or landmark.");
    } catch (e) { setLocationError(e.message || "Could not search this location."); }
    finally { setLocationSearchBusy(false); }
  }

  function chooseLocation(result) {
    const next = { lat: Number(result.lat).toFixed(6), lng: Number(result.lon).toFixed(6) };
    const name = formatLocationName(result);
    const saved = { ...next, name };
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(saved));
    setLocation(next); setLocationName(name);
    setLocationPickerOpen(false); setLocationResults([]); setLocationError(""); loadCatalog(next);
  }

  async function useCurrentLocation() {
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError(
        "Your browser does not support location. Search for your area instead.",
      );
      return;
    }
    setLocationBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const next = {
          lat: position.coords.latitude.toFixed(6),
          lng: position.coords.longitude.toFixed(6),
        };
        const saved = { ...next, name: "Current location" };
        localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(saved));
        setLocation(next);
        setLocationName("Current location");
        setLocationBusy(false);
        setLocationPickerOpen(false);
        loadCatalog(next);
        try {
          const reverseUrl = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=" + encodeURIComponent(next.lat) + "&lon=" + encodeURIComponent(next.lng);
          const response = await requestGeocoding(reverseUrl);
          if (response.ok) {
            const name = formatLocationName(await response.json());
            setLocationName(name);
            localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify({ ...next, name }));
          }
        } catch {
          // Keep the usable "Current location" label if reverse geocoding is unavailable.
        }
      },
      () => {
        setLocationError(
          "We could not access your location. Allow location permission or search for your area.",
        );
        setLocationBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  const availableShops = useMemo(() => {
    const unique = new Map();
    products.forEach((product) => {
      const id = product.shopId || product.shop?._id || product.shop?.id;
      const name = product.shopName || product.shop?.name;
      if (id && name) unique.set(String(id), { id: String(id), name });
    });
    return [...unique.values()];
  }, [products]);

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const filtered = products.filter((product) => {
      const productCategory = product.category?._id || product.category?.id || product.category;
      const productShop = product.shopId || product.shop?._id || product.shop?.id;
      const matchesCategory = !category || String(productCategory) === String(category);
      const matchesShop = !shopFilter || String(productShop) === String(shopFilter);
      const matchesSearch = !query || [product.name, product.description, product.shopName]
        .some((value) => String(value || '').toLocaleLowerCase().includes(query));
      return matchesCategory && matchesShop && matchesSearch;
    });
    return filtered.sort((a, b) => {
      if (sort === "price_asc") return Number(a.price) - Number(b.price);
      if (sort === "price_desc") return Number(b.price) - Number(a.price);
      if (sort === "name") return String(a.name).localeCompare(String(b.name));
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }, [products, search, category, shopFilter, sort]);
  async function saveAddress(event) {
    event.preventDefault();
    setCheckoutError("");
    setCheckoutBusy(true);
    try {
      const result = await apiRequest("/addresses", {
        method: "POST",
        body: { ...addressForm, isDefault: addresses.length === 0 },
        token,
      });
      setAddresses((current) => [result.data, ...current]);
      setSelectedAddressId(result.data._id);
      setAddressFormOpen(false);
      setAddressForm({
        label: "Home",
        recipientName: "",
        phone: "",
        line1: "",
        line2: "",
        landmark: "",
        city: "",
        state: "",
        postalCode: "",
      });
    } catch (requestError) {
      setCheckoutError(requestError.message);
    } finally {
      setCheckoutBusy(false);
    }
  }

  const checkoutItems = directCheckoutItem
    ? [{ ...directCheckoutItem.product, productId: directCheckoutItem.product.id || directCheckoutItem.product._id, quantity: directCheckoutItem.quantity, available: true }]
    : cart.items;
  const checkoutSubtotal = directCheckoutItem
    ? Number((directCheckoutItem.product.price * directCheckoutItem.quantity).toFixed(2))
    : cart.subtotal;

  async function placeOrder() {
    if (!selectedAddressId) {
      setCheckoutError("Please select or add a delivery address.");
      return;
    }
    if (!/^\d{4}$/.test(phoneLast4)) {
      setCheckoutError('Enter the last four digits of your registered or delivery mobile number to confirm.');
      return;
    }
    setCheckoutError("");
    setCheckoutBusy(true);
    try {
      const result = await apiRequest("/orders/checkout", {
        method: "POST",
        body: {
          addressId: selectedAddressId,
          idempotencyKey: window.crypto.randomUUID(),
          paymentMethod: "cod",
          phoneLast4,
          ...(directCheckoutItem ? { items: [{ productId: directCheckoutItem.product.id || directCheckoutItem.product._id, shopId: directCheckoutItem.product.shopId, quantity: directCheckoutItem.quantity }] } : {}),
        },
        token,
      });
      setOrderConfirmation(result.data);
      setCheckoutOpen(false);
      setCartOpen(false);
      setDirectCheckoutItem(null);
      setPhoneLast4('');
      await refreshCart();
    } catch (requestError) {
      setCheckoutError(requestError.message);
    } finally {
      setCheckoutBusy(false);
    }
  }

  function searchProducts(event) {
    event?.preventDefault?.();
    setSearchOpen(true);
  }

  async function confirmQuickAdd(proceed) {
    if (!pendingProduct) return;
    try {
      setCartActionError('');
      if (proceed && user) {
        setDirectCheckoutItem({ product: pendingProduct, quantity: pendingQuantity });
        setCheckoutError(''); setPhoneLast4(''); setCheckoutOpen(true);
      } else {
        await addItem(pendingProduct, pendingQuantity);
        if (proceed) setCartOpen(true);
      }
      setPendingProduct(null); setPendingQuantity(1);
    } catch (e) { setCartActionError(e.message); }
  }


  function LocationPickerContent() {
    return (
      <div className="market-location-card">
        <button className="market-location-button" type="button" onClick={useCurrentLocation} disabled={locationBusy}>{locationBusy ? "Finding your location…" : "◎ Use my current location"}</button>
        <div className="market-coordinate-divider"><span>or search your area</span></div>
        <form className="market-location-search-form" onSubmit={searchLocations}>
          <input value={locationQuery} onChange={(event) => setLocationQuery(event.target.value)} placeholder="Search city, sector, area or landmark" aria-label="Search delivery location" minLength={3} required />
          <button type="submit" disabled={locationSearchBusy}>{locationSearchBusy ? "Searching…" : "Search"}</button>
        </form>
        {locationResults.length > 0 && <div className="market-location-results" role="listbox" aria-label="Location search results">{locationResults.map((result) => <button type="button" key={result.place_id} onClick={() => chooseLocation(result)}><strong>{formatLocationName(result)}</strong><small>{result.display_name}</small><span>{Number(result.lat).toFixed(5)}, {Number(result.lon).toFixed(5)}</span></button>)}</div>}
        {locationError && <p className="market-error" role="alert">{locationError}</p>}
        <p className="market-location-attribution">Location search by OpenStreetMap contributors.</p>
      </div>
    );
  }

  return (
    <main className={`market-shell ${accountOpen || guestProfileOpen ? "account-view" : ""}`}>
      <header className="market-header">
        <a className="market-brand" href="/" aria-label="Kabeer Grocery Market home"><img src="/logo.png" alt="Kabeer Grocery Market" /></a>
        <button type="button" className="market-header-location" onClick={() => setLocationPickerOpen(true)} aria-label="Change delivery location">
          <MarketplaceIcon name="pin" size={18} /><span><small>DELIVER TO</small><strong>{locationName || "Choose location"}</strong></span>
        </button>
        <div className="market-header-actions">
          <button type="button" className="market-icon-button" onClick={() => setCartOpen(true)} aria-label={`Open cart, ${cart.itemCount || 0} items`}>
            <MarketplaceIcon name="cart" /><span className="market-cart-count">{cart.itemCount || 0}</span>
          </button>
          <button type="button" className={`market-icon-button ${searchOpen ? "active" : ""}`} onClick={() => { if (searchOpen) setSearch(""); setSearchOpen((open) => !open); }} aria-label={searchOpen ? "Close search" : "Open product search"}>
            <MarketplaceIcon name={searchOpen ? "close" : "search"} />
          </button>
        </div>
      </header>
      {searchOpen && location && (
        <form className="market-search-drawer" onSubmit={searchProducts}>
          <MarketplaceIcon name="search" size={19} />
          <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products and shops" aria-label="Search products" />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><MarketplaceIcon name="close" size={17} /></button>}
        </form>
      )}

      {!location && (
        <section className="market-location-gate">
          <div className="market-location-gate-copy">
            <span className="eyebrow">FRESH GROCERIES, NEAR YOU</span>
            <h1>Where should we deliver?</h1>
            <p>Choose your area to discover grocery products available around you.</p>
          </div>
          {LocationPickerContent()}
        </section>
      )}
      {location && (
        <>
          <section className={`market-filters-sticky ${searchOpen ? "search-open" : ""}`}>
            <div className="market-filters" aria-label="Product filters">
              <select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">All categories</option>
                {categories.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
              </select>
              <select aria-label="Filter by shop" value={shopFilter} onChange={(event) => setShopFilter(event.target.value)}>
                <option value="">All shops</option>
                {availableShops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
              </select>
              <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="newest">Latest</option><option value="price_asc">Price ↑</option><option value="price_desc">Price ↓</option><option value="name">Name A–Z</option>
              </select>
            </div>
            <div className="market-filter-meta"><strong>{isDemoCatalog ? "Marketplace preview" : `Products near ${locationName}`}</strong><span>{isDemoCatalog ? "Sample catalog · not orderable" : `${radiusKm} km discovery radius`}</span></div>
          </section>
          <section className={`market-section market-products-section ${isDemoCatalog ? "market-demo-catalog" : ""}`}>
            {isDemoCatalog && !loading && (
              <div className="market-demo-notice" role="status">
                <strong>Exploring the marketplace</strong>
                <span>No active shops or products were found in this delivery area yet. These sample listings use real product photographs and are shown only to preview the storefront.</span>
              </div>
            )}
            {error && (
              <div className="market-error" role="alert">
                {error}
              </div>
            )}
            {cartActionError && (
              <div className="market-error" role="alert">
                {cartActionError}
              </div>
            )}
            {loading ? (
              <div className="market-empty">
                Finding fresh products near you…
              </div>
            ) : visibleProducts.length === 0 ? (
              <div className="market-empty">
                No available products match this location and filter. Try
                another category or shop.
              </div>
            ) : (
              <div className="market-product-grid">
                {visibleProducts.map((product) => (
                  <article className="market-product-card" key={product.id} onClick={(event) => { if (!event.target.closest("button")) setSelectedProduct(product); }} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setSelectedProduct(product); } }} tabIndex={0}>
                    <button
                      className="market-product-image"
                      type="button"
                      onClick={() => setSelectedProduct(product)}
                      aria-label={`View ${product.name} details`}
                    >
                      <img
                        src={product.image?.url}
                        alt={product.name}
                        loading="lazy"
                      />
                    </button>
                    <div className="market-product-info">
                      <span className="market-product-shop">
                        {product.shopName || "Local shop"}
                      </span>
                      <h3>{product.name}</h3>
                      {product.ratingSummary?.reviewCount > 0 && (
                        <span className="market-rating-line" aria-label={`Rated ${product.ratingSummary.averageRating.toFixed(1)} out of 5 from ${product.ratingSummary.reviewCount} reviews`}>
                          <span className="market-rating-stars" aria-hidden="true">
                            {Array.from({ length: 5 }, (_, index) => (
                              <span className={index < Math.round(product.ratingSummary.averageRating) ? "filled" : ""} key={index}>★</span>
                            ))}
                          </span>
                          <span className="market-rating-value">{product.ratingSummary.averageRating.toFixed(1)} ({product.ratingSummary.reviewCount})</span>
                        </span>
                      )}
                      <p>
                        {money(product.price)}{" "}
                        <small>
                          /{" "}
                          {product.unit === "other"
                            ? product.customUnit
                            : product.unit}
                        </small>
                      </p>
                      <div className="market-product-actions">
                        <button
                          type="button"
                          className="market-detail-button"
                          onClick={() => setSelectedProduct(product)}
                        >
                          View details
                        </button>
                        {isDemoCatalog ? (
                          <span className="market-preview-only">Preview only</span>
                        ) : (
                          <button
                            type="button"
                            className="market-add-button"
                            onClick={() => { setPendingProduct(product); setPendingQuantity(1); }}
                          >
                            Add to cart
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {pendingProduct && (
        <div className="market-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingProduct(null); }}>
          <section className="market-modal market-quick-add-modal" role="dialog" aria-modal="true" aria-labelledby="market-quick-add-title">
            <button type="button" className="market-modal-close" onClick={() => setPendingProduct(null)} aria-label="Close product action"><MarketplaceIcon name="close" size={19} /></button>
            <span className="eyebrow">READY TO ADD</span><h2 id="market-quick-add-title">{pendingProduct.name}</h2>
            <p>{money(pendingProduct.price)} / {pendingProduct.unit === "other" ? pendingProduct.customUnit : pendingProduct.unit}</p>
            <div className="market-quick-quantity">
              <button type="button" onClick={() => setPendingQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity"><MarketplaceIcon name="minus" size={17} /></button>
              <strong>{pendingQuantity}</strong>
              <button type="button" onClick={() => setPendingQuantity((value) => value + 1)} aria-label="Increase quantity"><MarketplaceIcon name="plus" size={17} /></button>
            </div>
            <p className="market-quick-total">Total: <strong>{money(pendingProduct.price * pendingQuantity)}</strong></p>
            <div className="market-quick-add-actions"><button type="button" className="market-add-button" onClick={() => confirmQuickAdd(false)}>Add to cart</button><button type="button" className="market-proceed-button" onClick={() => confirmQuickAdd(true)}>Proceed to order</button></div>
          </section>
        </div>
      )}
      {locationPickerOpen && location && (
        <div className="market-modal-backdrop market-location-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLocationPickerOpen(false); }}>
          <section className="market-modal market-location-modal" role="dialog" aria-modal="true" aria-labelledby="market-location-title">
            <button type="button" className="market-modal-close" onClick={() => setLocationPickerOpen(false)} aria-label="Close location picker"><MarketplaceIcon name="close" size={19} /></button>
            <span className="eyebrow">DELIVERY LOCATION</span><h2 id="market-location-title">Change your location</h2>{LocationPickerContent()}
          </section>
        </div>
      )}
      {selectedProduct && (
        <div
          className="market-modal-backdrop market-product-fullscreen-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedProduct(null);
          }}
        >
          <section
            className="market-modal market-detail-modal market-product-fullscreen"
            role="dialog"
            aria-modal="true"
            aria-labelledby="market-product-title"
          >
            <button
              type="button"
              className="market-modal-close"
              onClick={() => setSelectedProduct(null)}
              aria-label="Close product details"
            >
              <MarketplaceIcon name="close" size={19} />
            </button>
            <img src={selectedProduct.image?.url} alt={selectedProduct.name} />
            <span className="market-product-shop">
              {selectedProduct.shopName || "Local shop"}
            </span>
            <h2 id="market-product-title">{selectedProduct.name}</h2>
            <p>
              {selectedProduct.description ||
                "No additional description provided."}
            </p>
            <strong>
              {money(selectedProduct.price)} /{" "}
              {selectedProduct.unit === "other"
                ? selectedProduct.customUnit
                : selectedProduct.unit}
            </strong>
            {!isDemoCatalog && (
              <ReviewSection
                type="product"
                targetId={selectedProduct.id || selectedProduct._id}
              />
            )}
            {isDemoCatalog && <p className="market-preview-disclaimer">This is sample preview content. Product reviews and ordering are available only for real nearby shop listings.</p>}
            <footer className="market-product-detail-footer">
              <div><small>PRICE</small><strong>{money(selectedProduct.price)} / {selectedProduct.unit === "other" ? selectedProduct.customUnit : selectedProduct.unit}</strong></div>
              <button type="button" className="market-detail-button" onClick={() => setSelectedProduct(null)}>Continue browsing</button>
              {!isDemoCatalog && <button type="button" className="market-add-button" onClick={() => { setPendingProduct(selectedProduct); setPendingQuantity(1); setSelectedProduct(null); }}>Add to cart</button>}
            </footer>
          </section>
        </div>
      )}
      {cartOpen && (
        <div
          className="market-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCartOpen(false);
          }}
        >
          <section
            className="market-modal market-cart-modal market-cart-page-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="market-cart-title"
          >
            <button
              type="button"
              className="market-modal-close"
              onClick={() => setCartOpen(false)}
              aria-label="Close cart"
            >
              <MarketplaceIcon name="close" size={19} />
            </button>
            <span className="eyebrow">YOUR BASKET</span>
            <h2 id="market-cart-title">Shopping cart</h2>
            <p className="market-cart-intro">Review your fresh picks, update quantities and confirm your delivery in one place.</p>
            {cartMessage && (
              <p className="market-error" role="status">
                {cartMessage}
              </p>
            )}
            {cartLoading ? (
              <p>Updating cart…</p>
            ) : cart.items.length === 0 ? (
              <div className="market-empty market-cart-empty">
                <p>Your cart is empty. Add something fresh from a nearby shop.</p>
                <button type="button" className="market-cart-continue" onClick={() => setCartOpen(false)}>← Continue shopping</button>
              </div>
            ) : (
              <>
                <div className="market-cart-items">
                  {cart.items.map((item, index) => (
                    <article
                      className="market-cart-item"
                      key={`${item.shopId || "shop"}:${item.productId || "product"}:${index}`}
                    >
                      <img className="market-cart-item-image" src={item.image?.url || item.imageUrl || '/product-placeholder.png'} alt={item.name} loading="lazy" />
                      <div className="market-cart-item-copy">
                        <strong>{item.name}</strong>
                        <small>{item.shopName || "Local shop"}</small>
                        {item.available === false && (
                          <small className="market-error">
                            Unavailable — remove this item
                          </small>
                        )}
                        {item.available !== false && (
                          <small>
                            {money(item.price)} / {item.unit}
                          </small>
                        )}
                      </div>
                      <div className="market-cart-controls">
                        {item.available !== false && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(
                                  item.productId,
                                  Math.max(
                                    0.001,
                                    Number((item.quantity - 1).toFixed(3)),
                                  ),
                                )
                              }
                            >
                              <MarketplaceIcon name="minus" size={15} />
                            </button>
                            <span>{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(item.productId, item.quantity + 1)
                              }
                            >
                              <MarketplaceIcon name="plus" size={15} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                        >
                          Remove
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
                <footer className="market-cart-footer">
                <div className="market-cart-total">
                  <span>Current subtotal</span>
                  <strong>{money(cart.subtotal)}</strong>
                </div>
                <p className="market-cart-note">Prices and stock are refreshed from the server and checked again before the order is accepted.</p>
                <div className="market-cart-footer-actions"><button type="button" className="market-cart-continue" onClick={() => setCartOpen(false)}>← Continue shopping</button>
                {user ? (
                  <button
                    type="button"
                    className="market-add-button"
                    onClick={() => {
                      setCartOpen(false);
                      setCheckoutError("");
                      setCheckoutOpen(true);
                    }}
                  >
                    Continue to checkout
                  </button>
                ) : (
                  <button
                    type="button"
                    className="market-add-button"
                    onClick={() => {
                      setCartOpen(false);
                      onSignIn?.();
                    }}
                  >
                    Sign in to checkout
                  </button>
                )}
                </div>
                </footer>
              </>
            )}
          </section>
        </div>
      )}
      {checkoutOpen && (
        <div className="market-modal-backdrop" role="presentation">
          <section
            className="market-modal market-checkout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="market-checkout-title"
          >
            <button
              type="button"
              className="market-modal-close"
              onClick={() => { setCheckoutOpen(false); setDirectCheckoutItem(null); setPhoneLast4(''); }}
              aria-label="Close checkout"
            >
              <MarketplaceIcon name="close" size={19} />
            </button>
            <span className="eyebrow">SECURE ORDER REVIEW</span>
            <h2 id="market-checkout-title">Delivery & payment</h2>
            <p className="market-cart-note">
              One checkout for{" "}
              {
                new Set(
                  checkoutItems
                    .filter((item) => item.available)
                    .map((item) => item.shopId),
                ).size
              }{" "}
              local shop(s). Each shop will manage its own delivery.
            </p>
            {checkoutError && (
              <p className="market-error" role="alert">
                {checkoutError}
              </p>
            )}
            <h3>Delivery address</h3>
            {addresses.length === 0 && !addressFormOpen && (
              <div className="market-empty">
                Add a delivery address to continue.
              </div>
            )}
            {addresses.map((address) => (
              <label className="market-address-option" key={address._id}>
                <input
                  type="radio"
                  name="deliveryAddress"
                  value={address._id}
                  checked={selectedAddressId === address._id}
                  onChange={() => setSelectedAddressId(address._id)}
                />
                <span>
                  <strong>
                    {address.label} · {address.recipientName}
                  </strong>
                  <small>
                    {address.line1}
                    {address.line2 ? ", " + address.line2 : ""}, {address.city},{" "}
                    {address.state} – {address.postalCode}
                  </small>
                  <small>{address.phone}</small>
                </span>
              </label>
            ))}
            <button type="button" className="market-detail-button" onClick={() => setAddressFormOpen(true)}>+ Add new address</button>
            {addressFormOpen && (
              <div className="market-modal-backdrop market-address-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAddressFormOpen(false); }}>
              <section className="market-modal market-address-modal" role="dialog" aria-modal="true" aria-labelledby="market-address-title">
                <button type="button" className="market-modal-close" onClick={() => setAddressFormOpen(false)} aria-label="Close address form"><MarketplaceIcon name="close" size={19} /></button>
                <span className="eyebrow">DELIVERY DETAILS</span><h2 id="market-address-title">Add a delivery address</h2>
                <form className="market-address-form" onSubmit={saveAddress}>
                <label>
                  Address label
                  <input
                    value={addressForm.label}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        label: event.target.value,
                      })
                    }
                    required
                    maxLength="40"
                  />
                </label>
                <label>
                  Recipient name
                  <input
                    value={addressForm.recipientName}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        recipientName: event.target.value,
                      })
                    }
                    required
                  />
                </label>
                <label>
                  Mobile number
                  <input
                    value={addressForm.phone}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        phone: event.target.value,
                      })
                    }
                    inputMode="numeric"
                    maxLength="10"
                    required
                  />
                </label>
                <label>
                  House / street / sector
                  <input
                    value={addressForm.line1}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        line1: event.target.value,
                      })
                    }
                    required
                  />
                </label>
                <label>
                  Apartment / area (optional)
                  <input
                    value={addressForm.line2}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        line2: event.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Landmark (optional)
                  <input
                    value={addressForm.landmark}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        landmark: event.target.value,
                      })
                    }
                  />
                </label>
                <div className="market-address-grid">
                  <label>
                    City
                    <input
                      value={addressForm.city}
                      onChange={(event) =>
                        setAddressForm({
                          ...addressForm,
                          city: event.target.value,
                        })
                      }
                      required
                    />
                  </label>
                  <label>
                    State
                    <input
                      value={addressForm.state}
                      onChange={(event) =>
                        setAddressForm({
                          ...addressForm,
                          state: event.target.value,
                        })
                      }
                      required
                    />
                  </label>
                  <label>
                    PIN code
                    <input
                      value={addressForm.postalCode}
                      onChange={(event) =>
                        setAddressForm({
                          ...addressForm,
                          postalCode: event.target.value,
                        })
                      }
                      inputMode="numeric"
                      maxLength="6"
                      required
                    />
                  </label>
                </div>
                <div className="market-product-actions">
                  <button
                    type="submit"
                    className="market-add-button"
                    disabled={checkoutBusy}
                  >
                    Save address
                  </button>
                  <button
                    type="button"
                    className="market-detail-button"
                    onClick={() => setAddressFormOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
                </form>
              </section>
              </div>
            )}
            <div className="market-checkout-items">{checkoutItems.map((item) => <div className="market-checkout-item" key={item.productId || item.id}><img src={item.image?.url || item.imageUrl || '/product-placeholder.png'} alt="" /><span>{item.name} × {item.quantity}</span><strong>{money(item.price * item.quantity)}</strong></div>)}</div>
            <div className="market-cart-total">
              <span>Order total · COD</span>
              <strong>{money(checkoutSubtotal)}</strong>
            </div>
            <label className="market-phone-confirm">Confirm it's you · Enter the last 4 digits of your mobile number<input value={phoneLast4} onChange={(event) => setPhoneLast4(event.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off" maxLength={4} pattern="[0-9]{4}" placeholder="••••" required /><small>We verify this on the server before creating your order.</small></label>
            <p className="market-cart-note">
              Cash on Delivery only. Pay each shop directly when its delivery
              arrives. No online grocery payment is collected by the platform.
            </p>
            <button
              type="button"
              className="market-add-button"
              disabled={
                checkoutBusy ||
                !selectedAddressId ||
                checkoutItems.length === 0 ||
                checkoutItems.some((item) => item.available === false) ||
                phoneLast4.length !== 4
              }
              onClick={placeOrder}
            >
              {checkoutBusy ? "Placing order…" : "Place COD order"}
            </button>
          </section>
        </div>
      )}
      {orderConfirmation && (
        <div className="market-modal-backdrop" role="presentation">
          <section
            className="market-modal market-checkout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="market-order-confirm-title"
          >
            <span className="market-order-success">✓</span>
            <span className="eyebrow">ORDER RECEIVED</span>
            <h2 id="market-order-confirm-title">Thank you for your order</h2>
            <p>
              Your order number is{" "}
              <strong>{orderConfirmation.orderNumber}</strong>.
            </p>
            <div className="market-cart-total">
              <span>Total · Cash on Delivery</span>
              <strong>{money(orderConfirmation.total)}</strong>
            </div>
            <h3>Shop orders</h3>
            {orderConfirmation.shopOrders?.map((shopOrder) => (
              <div className="market-order-shop" key={shopOrder.id}>
                <strong>{shopOrder.shopName}</strong>
                <span>
                  {money(shopOrder.subtotal)} · {shopOrder.status}
                </span>
              </div>
            ))}
            <p className="market-cart-note">
              Each shop will handle its own items and delivery. Pay each shop
              directly on delivery.
            </p>
            <button
              type="button"
              className="market-add-button"
              onClick={() => { setOrderConfirmation(null); setDirectCheckoutItem(null); setPhoneLast4(''); }}
            >
              Continue shopping
            </button>
          </section>
        </div>
      )}
      {guestProfileOpen && !user && (
        <div className="market-modal-backdrop market-guest-profile-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setGuestProfileOpen(false); }}>
          <section className="market-modal market-guest-profile" role="dialog" aria-modal="true" aria-labelledby="market-profile-title">
            <button type="button" className="market-modal-close" onClick={() => setGuestProfileOpen(false)} aria-label="Close profile"><MarketplaceIcon name="close" size={19} /></button>
            <span className="market-profile-logo"><img src="/logo.png" alt="Kabeer Grocery Market" /></span>
            <h2 id="market-profile-title">Your profile</h2>
            <p>Sign in or create an account to manage your orders, saved addresses and personal details.</p>
            <button type="button" className="market-add-button" onClick={() => { setGuestProfileOpen(false); onSignIn?.(); }}>Sign in / Create account</button>
          </section>
          <footer className="market-profile-footer">© {new Date().getFullYear()} Kabeer Grocery Market · Fresh • Fast • Affordable</footer>
        </div>
      )}
      {accountOpen && user && (
  <CustomerDashboardPanel
    onClose={() => setAccountOpen(false)}
    onSignOut={onSignOut}
  />
)}
      <footer className="market-bottom-nav" aria-label="Main navigation">
        <button type="button" className="active" onClick={() => { setCartOpen(false); setAccountOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <MarketplaceIcon name="home" /><span>Home</span>
        </button>
        <button type="button" onClick={() => setCartOpen(true)}>
          <span className="market-bottom-cart-icon"><MarketplaceIcon name="cart" />{cart.itemCount > 0 && <i>{cart.itemCount}</i>}</span><span>Cart</span>
        </button>
        <button type="button" onClick={() => user ? setAccountOpen(true) : setGuestProfileOpen(true)}>
          <MarketplaceIcon name="user" /><span>Profile</span>
        </button>
      </footer>
    </main>
  );
}
