import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import "./marketplace.css";
import { useCart } from "../../context/useCart";
import { useAuth } from "../../context/useAuth";
import ReviewSection from "./ReviewSection";
import CustomerDashboardPanel from "./CustomerDashboardPanel";
import NotificationCenter from "../../components/NotificationCenter";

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
  const [checkoutError, setCheckoutError] = useState("");
  const [orderConfirmation, setOrderConfirmation] = useState(null);
  const [coordinates, setCoordinates] = useState({ lat: "", lng: "" });
  const [location, setLocation] = useState(null);
  const [radiusKm, setRadiusKm] = useState(5);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [shopFilter, setShopFilter] = useState("");
  const [shopSearch, setShopSearch] = useState("");
  const [selectedShop, setSelectedShop] = useState(null);
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);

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

  const loadCatalog = useCallback(async (coords, filters = {}) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        lat: String(coords.lat),
        lng: String(coords.lng),
        sort: filters.sort || "newest",
        limit: "40",
      });
      if (filters.search?.trim()) params.set("search", filters.search.trim());
      if (filters.category) params.set("category", filters.category);
      if (filters.shop) params.set("shop", filters.shop);
      const [nearbyResult, productResult] = await Promise.all([
        apiRequest(
          `/shops/nearby?lat=${encodeURIComponent(coords.lat)}&lng=${encodeURIComponent(coords.lng)}`,
        ),
        apiRequest(`/products?${params.toString()}`),
      ]);
      setShops(nearbyResult.data.shops);
      setRadiusKm(nearbyResult.data.radiusKm);
      setProducts(productResult.data.products);
    } catch (requestError) {
      setError(requestError.message);
      setShops([]);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiRequest("/products/categories")
      .then((result) => setCategories(result.data))
      .catch((requestError) => setError(requestError.message));
  }, []);

  function useCurrentLocation() {
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError(
        "Your browser does not support location. Enter coordinates manually instead.",
      );
      return;
    }
    setLocationBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = {
          lat: position.coords.latitude.toFixed(6),
          lng: position.coords.longitude.toFixed(6),
        };
        setCoordinates(next);
        setLocation(next);
        setLocationBusy(false);
        loadCatalog(next);
      },
      () => {
        setLocationError(
          "We could not access your location. Allow location permission or enter coordinates manually.",
        );
        setLocationBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  function applyManualLocation(event) {
    event.preventDefault();
    const lat = Number(coordinates.lat);
    const lng = Number(coordinates.lng);
    if (
      !Number.isFinite(lat) ||
      lat < -90 ||
      lat > 90 ||
      !Number.isFinite(lng) ||
      lng < -180 ||
      lng > 180
    ) {
      setLocationError(
        "Enter a valid latitude (−90 to 90) and longitude (−180 to 180).",
      );
      return;
    }
    setLocationError("");
    const next = { lat, lng };
    setLocation(next);
    loadCatalog(next);
  }

  const availableShops = useMemo(
    () => shops.filter((shop) => shop.isAcceptingOrders),
    [shops],
  );
  const visibleShops = useMemo(
    () =>
      shops.filter((shop) =>
        `${shop.name} ${shop.address}`
          .toLowerCase()
          .includes(shopSearch.toLowerCase()),
      ),
    [shops, shopSearch],
  );

  async function viewShop(shop) {
    try {
      const result = await apiRequest(`/shops/${shop.id}`);
      setSelectedShop(result.data);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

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

  async function placeOrder() {
    if (!selectedAddressId) {
      setCheckoutError("Please select or add a delivery address.");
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
        },
        token,
      });
      setOrderConfirmation(result.data);
      setCheckoutOpen(false);
      setCartOpen(false);
      await refreshCart();
    } catch (requestError) {
      setCheckoutError(requestError.message);
    } finally {
      setCheckoutBusy(false);
    }
  }

  function searchProducts(event) {
    event.preventDefault();
    if (location)
      loadCatalog(location, { search, category, shop: shopFilter, sort });
  }

  return (
    <main className="market-shell">
      <header className="market-header">
        <a className="market-brand" href="/">
          <span className="brand-mark">f</span>
          <span>freshlocal</span>
        </a>
        <div className="market-header-actions">
          <span>Local shops. Fresh essentials.</span>
          <button
            type="button"
            className="market-cart-trigger"
            onClick={() => setCartOpen(true)}
          >
            Cart ({cart.itemCount || 0})
          </button>
          {user ? (
            <>
              <NotificationCenter token={token} />
              <button type="button" onClick={() => setAccountOpen(true)}>
                My account
              </button>
              <button type="button" onClick={onSignOut}>
                Sign out
              </button>
            </>
          ) : (
            <button type="button" onClick={onSignIn}>
              Sign in
            </button>
          )}
        </div>
      </header>

      <section className="market-hero">
        <div className="market-hero-copy">
          <span className="eyebrow">YOUR NEIGHBOURHOOD MARKETPLACE</span>
          <h1>
            Good food, just
            <br />
            around the corner.
          </h1>
          <p>
            Discover independent grocery shops and everyday essentials close to
            home.
          </p>
        </div>
        <div className="market-location-card">
          <span className="market-card-label">START WITH YOUR LOCATION</span>
          <h2>Find shops near you</h2>
          <p>We show approved shops within the marketplace search radius.</p>
          <button
            className="market-location-button"
            type="button"
            onClick={useCurrentLocation}
            disabled={locationBusy}
          >
            {locationBusy
              ? "Finding your location…"
              : "◎ Use my current location"}
          </button>
          <div className="market-coordinate-divider">
            <span>or enter coordinates</span>
          </div>
          <form
            className="market-coordinate-form"
            onSubmit={applyManualLocation}
          >
            <label>
              Latitude
              <input
                inputMode="decimal"
                value={coordinates.lat}
                onChange={(event) =>
                  setCoordinates((current) => ({
                    ...current,
                    lat: event.target.value,
                  }))
                }
                placeholder="28.6139"
                required
              />
            </label>
            <label>
              Longitude
              <input
                inputMode="decimal"
                value={coordinates.lng}
                onChange={(event) =>
                  setCoordinates((current) => ({
                    ...current,
                    lng: event.target.value,
                  }))
                }
                placeholder="77.2090"
                required
              />
            </label>
            <button type="submit">Find nearby shops</button>
          </form>
          {locationError && (
            <p className="market-error" role="alert">
              {locationError}
            </p>
          )}
        </div>
      </section>

      {location && (
        <>
          <section className="market-section">
            <div className="market-section-heading">
              <div>
                <span className="eyebrow">LOCAL STORES</span>
                <h2>Shops near you</h2>
                <p>
                  {shops.length} approved shop(s) found in the configured search
                  radius
                </p>
              </div>
              <span className="market-radius">{radiusKm} km search radius</span>
            </div>
            {shops.length === 0 && !loading ? (
              <div className="market-empty">
                <strong>
                  Sorry! No registered grocery shops available in your area.
                </strong>
                <p>Try another location to discover more local stores.</p>
              </div>
            ) : (
              <>
                <div className="market-shop-search">
                  <input
                    aria-label="Search nearby shops"
                    placeholder="Search nearby shops…"
                    value={shopSearch}
                    onChange={(event) => setShopSearch(event.target.value)}
                  />
                </div>
                {visibleShops.length === 0 ? (
                  <div className="market-empty">
                    No nearby shops match that search.
                  </div>
                ) : (
                  <div className="market-shop-grid">
                    {visibleShops.map((shop) => (
                      <article className="market-shop-card" key={shop.id}>
                        <div className="market-shop-icon">⌂</div>
                        <div className="market-shop-card-main">
                          <h3>{shop.name}</h3>
                          <p>{shop.address}</p>
                          <small>
                            {shop.distanceKm} km away · ★{" "}
                            {shop.ratingSummary?.reviewCount
                              ? shop.ratingSummary.averageRating.toFixed(1) +
                                " (" +
                                shop.ratingSummary.reviewCount +
                                ")"
                              : "No ratings"}
                          </small>
                        </div>
                        <span
                          className={
                            shop.isAcceptingOrders
                              ? "market-shop-status open"
                              : "market-shop-status closed"
                          }
                        >
                          {shop.isAcceptingOrders
                            ? "Accepting orders"
                            : "Not accepting orders"}
                        </span>
                        <button
                          type="button"
                          className="market-detail-button"
                          onClick={() => viewShop(shop)}
                        >
                          View shop
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          <section className="market-section market-products-section">
            <div className="market-section-heading">
              <div>
                <span className="eyebrow">SHOP LOCAL</span>
                <h2>Products around you</h2>
                <p>Available products from nearby shops accepting orders</p>
              </div>
            </div>
            <form className="market-filters" onSubmit={searchProducts}>
              <input
                aria-label="Search products"
                placeholder="Search groceries…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <select
                aria-label="Filter by category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="">All categories</option>
                {categories.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by shop"
                value={shopFilter}
                onChange={(event) => setShopFilter(event.target.value)}
              >
                <option value="">All nearby shops</option>
                {availableShops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shop.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Sort products"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="newest">Newest</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
                <option value="name">Name</option>
              </select>
              <button type="submit">Search</button>
            </form>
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
            ) : products.length === 0 ? (
              <div className="market-empty">
                No available products match this location and filter. Try
                another category or shop.
              </div>
            ) : (
              <div className="market-product-grid">
                {products.map((product) => (
                  <article className="market-product-card" key={product.id}>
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
                      <small className="market-rating-line">
                        ★{" "}
                        {product.ratingSummary?.reviewCount
                          ? product.ratingSummary.averageRating.toFixed(1) +
                            " (" +
                            product.ratingSummary.reviewCount +
                            ")"
                          : "No product ratings"}{" "}
                        · Shop ★{" "}
                        {product.shopRatingSummary?.reviewCount
                          ? product.shopRatingSummary.averageRating.toFixed(1)
                          : "—"}
                      </small>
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
                        <button
                          type="button"
                          className="market-add-button"
                          onClick={async () => {
                            try {
                              setCartActionError("");
                              await addItem(product, 1);
                              setCartOpen(true);
                            } catch (e) {
                              setCartActionError(e.message);
                            }
                          }}
                        >
                          Add to cart
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {selectedShop && (
        <div
          className="market-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedShop(null);
          }}
        >
          <section
            className="market-modal market-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="market-shop-title"
          >
            <button
              type="button"
              className="market-modal-close"
              onClick={() => setSelectedShop(null)}
              aria-label="Close shop details"
            >
              ×
            </button>
            <span className="eyebrow">LOCAL SHOP PROFILE</span>
            <h2 id="market-shop-title">{selectedShop.name}</h2>
            <p>{selectedShop.address}</p>
            {selectedShop.phone && (
              <p>
                Contact:{" "}
                <a href={`tel:${selectedShop.phone}`}>{selectedShop.phone}</a>
              </p>
            )}
            <strong>
              {selectedShop.isAcceptingOrders
                ? "Currently accepting orders"
                : "Not accepting new orders right now"}
            </strong>
            <ReviewSection
              type="shop"
              targetId={selectedShop.id || selectedShop._id}
            />
            <button type="button" onClick={() => setSelectedShop(null)}>
              Close
            </button>
          </section>
        </div>
      )}
      {selectedProduct && (
        <div
          className="market-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedProduct(null);
          }}
        >
          <section
            className="market-modal market-detail-modal"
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
              ×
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
            <ReviewSection
              type="product"
              targetId={selectedProduct.id || selectedProduct._id}
            />
            <button type="button" onClick={() => setSelectedProduct(null)}>
              Close
            </button>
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
            className="market-modal market-cart-modal"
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
              ×
            </button>
            <span className="eyebrow">YOUR BASKET</span>
            <h2 id="market-cart-title">Shopping cart</h2>
            {cartMessage && (
              <p className="market-error" role="status">
                {cartMessage}
              </p>
            )}
            {cartLoading ? (
              <p>Updating cart…</p>
            ) : cart.items.length === 0 ? (
              <div className="market-empty">
                Your cart is empty. Add something fresh from a nearby shop.
              </div>
            ) : (
              <>
                <div className="market-cart-items">
                  {cart.items.map((item, index) => (
                    <article
                      className="market-cart-item"
                      key={`${item.shopId || "shop"}:${item.productId || "product"}:${index}`}
                    >
                      <div>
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
                              −
                            </button>
                            <span>{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(item.productId, item.quantity + 1)
                              }
                            >
                              +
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
                <div className="market-cart-total">
                  <span>Current subtotal</span>
                  <strong>{money(cart.subtotal)}</strong>
                </div>
                <p className="market-cart-note">
                  Prices and stock are refreshed from the server. Final checkout
                  validation happens in the next phase.
                </p>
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
              onClick={() => setCheckoutOpen(false)}
              aria-label="Close checkout"
            >
              ×
            </button>
            <span className="eyebrow">SECURE ORDER REVIEW</span>
            <h2 id="market-checkout-title">Delivery & payment</h2>
            <p className="market-cart-note">
              One checkout for{" "}
              {
                new Set(
                  cart.items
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
            {!addressFormOpen ? (
              <button
                type="button"
                className="market-detail-button"
                onClick={() => setAddressFormOpen(true)}
              >
                + Add new address
              </button>
            ) : (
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
            )}
            <div className="market-cart-total">
              <span>Order total · COD</span>
              <strong>{money(cart.subtotal)}</strong>
            </div>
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
                cart.items.length === 0 ||
                cart.items.some((item) => item.available === false)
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
              onClick={() => setOrderConfirmation(null)}
            >
              Continue shopping
            </button>
          </section>
        </div>
      )}
      {accountOpen && user && (
  <CustomerDashboardPanel
    onClose={() => setAccountOpen(false)}
    onSignOut={onSignOut}
  />
)}
      <footer className="market-footer">
        <span>freshlocal</span>
        <span>Supporting independent neighbourhood shops</span>
      </footer>
    </main>
  );
}
