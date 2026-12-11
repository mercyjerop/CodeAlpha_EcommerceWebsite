
import { useEffect, useMemo, useState } from "react";
import {
  ShoppingCart, Search, Menu, X, Plus, Minus, Trash2,
  User, ArrowRight, Package, ShieldCheck, Truck,
  Headphones, Star, ShoppingBag, LogIn, UserPlus
} from "lucide-react";
import "./App.css";
import AdminDashboard from "./AdminDashboard";

const money = (amount) =>
  new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0
  }).format(amount);

function App() {
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState("");

  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [page, setPage] = useState("home");
  const [selectedProduct, setSelectedProduct] = useState(null);

  // Password reset states
  const [resetToken, setResetToken] = useState(
    new URLSearchParams(window.location.search).get("token") || ""
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMessage, setResetMessage] = useState("");

  // Password visibility states
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Authentication states
  const [authMode, setAuthMode] = useState("login");
  const [showAuth, setShowAuth] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [loggedInUser, setLoggedInUser] = useState(null);

  const [authData, setAuthData] = useState({
    full_name: "",
    email: "",
    password: ""
  });

  // Forgot password states
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState("");

  const [mobileMenu, setMobileMenu] = useState(false);
  const [message, setMessage] = useState("");

  const [customer, setCustomer] = useState({
    name: "",
    email: "",
    phone: "",
    address: ""
  });

  // Pickup station and payment states
  const [pickupStations, setPickupStations] = useState([]);
  const [selectedPickupStation, setSelectedPickupStation] = useState("");
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [pendingPaymentOrderId, setPendingPaymentOrderId] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [mpesaPhone, setMpesaPhone] = useState("");

  // Load pickup stations
  useEffect(() => {
    async function fetchPickupStations() {
      try {
        const response = await fetch(
          "http://localhost:5000/api/pickup-stations"
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not load pickup stations.");
        }

        setPickupStations(data.stations || []);
      } catch (error) {
        console.error("Pickup station error:", error);
        setStationsError(error.message || "Could not load pickup stations.");
      } finally {
        setStationsLoading(false);
      }
    }

    fetchPickupStations();
  }, []);

  // Detect password reset links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (window.location.pathname === "/reset-password" && token) {
      setResetToken(token);
      setPage("reset-password");
    }
  }, []);

  // Restore logged-in user
  useEffect(() => {
    const token = localStorage.getItem("mercyStoreToken");
    const savedUser = localStorage.getItem("mercyStoreUser");

    if (token && savedUser) {
      try {
        setLoggedInUser(JSON.parse(savedUser));
      } catch (error) {
        localStorage.removeItem("mercyStoreUser");
        localStorage.removeItem("mercyStoreToken");
        setLoggedInUser(null);
      }
    } else {
      setLoggedInUser(null);
    }
  }, []);

  // Authentication input handler
  const handleAuthChange = (e) => {
    const { name, value } = e.target;

    setAuthData((previousData) => ({
      ...previousData,
      [name]: value
    }));
  };

  // Fetch products from backend
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/products");

        if (!response.ok) {
          throw new Error("Could not retrieve products.");
        }

        const data = await response.json();

        const databaseProducts = (data.products || []).map((product) => ({
          ...product,
          id: Number(product.id),
          stock: Number(product.stock ?? 0),
          price: Number(product.price),
          image: product.image_url,
          rating: null,
          oldPrice: null
        }));

        setProducts(databaseProducts);
      } catch (error) {
        setProductsError(error.message);
      } finally {
        setLoadingProducts(false);
      }
    };

    fetchProducts();
  }, []);

  const categories = ["All", "Electronics", "Fashion", "Accessories"];

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory =
        category === "All" || product.category === category;

      const matchesSearch = product.name
        .toLowerCase()
        .includes(search.toLowerCase());

      return matchesCategory && matchesSearch;
    });
  }, [products, category, search]);

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const subtotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  function showToast(text) {
    setMessage(text);
    setTimeout(() => setMessage(""), 4000);
  }

  // Add product while respecting available stock
  function addToCart(product) {
    const availableStock = Number(product.stock ?? 0);

    const existing = cart.find(
      (item) => item.id === product.id
    );

    const currentQuantity = existing ? existing.quantity : 0;

    if (availableStock <= 0) {
      showToast(`${product.name} is currently out of stock.`);
      return;
    }

    if (currentQuantity >= availableStock) {
      showToast(
        `Only ${availableStock} ${product.name} available in stock.`
      );
      return;
    }

    if (existing) {
      setCart((currentCart) =>
        currentCart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      );
    } else {
      setCart((currentCart) => [
        ...currentCart,
        { ...product, quantity: 1 }
      ]);
    }

    showToast(`${product.name} added to your cart!`);
  }

  // Increase or decrease cart quantity
  function changeQuantity(id, amount) {
    const item = cart.find(
      (product) => product.id === id
    );

    if (!item) return;

    const availableStock = Number(item.stock ?? 0);
    const newQuantity = item.quantity + amount;

    if (newQuantity > availableStock) {
      showToast(
        `Only ${availableStock} ${item.name} available in stock.`
      );
      return;
    }

    setCart((currentCart) =>
      currentCart
        .map((product) =>
          product.id === id
            ? {
              ...product,
              quantity: product.quantity + amount
            }
            : product
        )
        .filter((product) => product.quantity > 0)
    );
  }

  // Remove product from cart
  function removeFromCart(id) {
    setCart((currentCart) =>
      currentCart.filter((item) => item.id !== id)
    );

    showToast("Product removed from cart.");
  }

  function openProduct(product) {
    setSelectedProduct(product);
    setPage("product");
    window.scrollTo(0, 0);
  }

  function navigate(destination) {
    setPage(destination);
    setSelectedProduct(null);
    setMobileMenu(false);
    window.scrollTo(0, 0);
  }

  // Logout user
  function handleLogout() {
    localStorage.removeItem("mercyStoreToken");
    localStorage.removeItem("mercyStoreUser");

    setLoggedInUser(null);
    setShowAuth(false);
    setAuthMode("login");

    setAuthData({
      full_name: "",
      email: "",
      password: ""
    });

    showToast("You have logged out successfully.");
    navigate("home");
  }

  // Checkout and M-Pesa payment
  async function handleCheckout(event) {
    event.preventDefault();

    if (!showPaymentModal) {
      setShowPaymentModal(true);
      return;
    }

    if (!mpesaPhone.trim()) {
      showToast("Please enter the phone number to receive the M-Pesa prompt.");
      return;
    }

    if (cart.length === 0 && !pendingPaymentOrderId) {
      showToast("Your cart is empty!");
      return;
    }

    if (!selectedPickupStation && !pendingPaymentOrderId) {
      showToast("Please select a pickup station.");
      return;
    }

    setCheckoutLoading(true);

    try {
      let orderId = pendingPaymentOrderId;

      if (!orderId) {
        const orderResponse = await fetch("http://localhost:5000/api/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            customer_name: customer.name,
            email: customer.email,
            phone: mpesaPhone.trim(),
            delivery_address: customer.address,
            pickup_station_id: Number(selectedPickupStation),
            items: cart.map((item) => ({
              product_id: item.id,
              quantity: item.quantity
            }))
          })
        });

        const orderData = await orderResponse.json();

        if (!orderResponse.ok) {
          throw new Error(orderData.message || "Failed to create your order.");
        }

        orderId =
          orderData.order_id ||
          orderData.orderId ||
          orderData.id ||
          orderData.insertId ||
          orderData.order?.id ||
          orderData.order?.order_id ||
          orderData.data?.order_id ||
          orderData.data?.id;

        if (!orderId) {
          throw new Error(
            "The order was created, but the server did not return an order ID. Please contact support before trying again."
          );
        }

        setPendingPaymentOrderId(orderId);
      }

      const paymentResponse = await fetch(
        "http://localhost:5000/api/payments/stkpush",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            order_id: Number(orderId),
            orderId: Number(orderId),
            phone: mpesaPhone.trim(),
            phoneNumber: mpesaPhone.trim()
          })
        }
      );

      const paymentData = await paymentResponse.json();

      if (!paymentResponse.ok) {
        throw new Error(
          paymentData.message || "Could not start M-Pesa payment. You can retry."
        );
      }

      showToast(
        paymentData.message ||
        `M-Pesa prompt sent for Order #${orderId}. Check your phone.`
      );

      setPendingPaymentOrderId(null);
      setShowPaymentModal(false);
      setCart([]);
      setCustomer({
        name: "",
        email: "",
        phone: "",
        address: ""
      });
      setMpesaPhone("");
      setSelectedPickupStation("");
      setPage("home");
      window.scrollTo(0, 0);

    } catch (error) {
      console.error("Checkout/payment error:", error);
      showToast(error.message || "Could not complete checkout.");
    } finally {
      setCheckoutLoading(false);
    }
  }

  // Login and registration
  async function handleAuth(event) {
    event.preventDefault();
    setAuthLoading(true);

    try {
      const endpoint =
        authMode === "login" ? "login" : "register";

      const response = await fetch(
        `http://localhost:5000/api/auth/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(
            authMode === "login"
              ? {
                email: authData.email,
                password: authData.password
              }
              : authData
          )
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Authentication failed.");
      }

      if (authMode === "login") {
        localStorage.setItem("mercyStoreToken", data.token);
        localStorage.setItem(
          "mercyStoreUser",
          JSON.stringify(data.user)
        );

        setLoggedInUser(data.user);
        setShowAuth(false);

        setAuthData({
          full_name: "",
          email: "",
          password: ""
        });

        setShowPassword(false);
        showToast(`Welcome back, ${data.user.full_name}!`);
      } else {
        setAuthMode("login");

        setAuthData({
          full_name: "",
          email: authData.email,
          password: ""
        });

        showToast("Registration successful! Please log in.");
      }
    } catch (error) {
      showToast(error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  // Forgot password
  async function handleForgotPassword(event) {
    event.preventDefault();

    setForgotLoading(true);
    setForgotMessage("");

    try {
      const response = await fetch(
        "http://localhost:5000/api/forgot-password",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            email: forgotEmail
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Request failed.");
      }

      setForgotMessage(data.message);
    } catch (error) {
      setForgotMessage(error.message);
    } finally {
      setForgotLoading(false);
    }
  }

  // Reset password
  async function handleResetPassword(event) {
    event.preventDefault();
    setResetMessage("");

    if (!resetToken) {
      setResetMessage("Invalid or missing reset link.");
      return;
    }

    if (newPassword.length < 8) {
      setResetMessage("Password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setResetMessage("Passwords do not match.");
      return;
    }

    setResetLoading(true);

    try {
      const response = await fetch(
        "http://localhost:5000/api/reset-password",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            token: resetToken,
            password: newPassword
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Password reset failed.");
      }

      setResetMessage(data.message);
      setNewPassword("");
      setConfirmPassword("");
      setResetToken("");

      window.history.replaceState({}, "", "/");
    } catch (error) {
      setResetMessage(error.message);
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <div className="app">

      {/* RESET PASSWORD PAGE */}
      {page === "reset-password" && (
        <main className="content-page">
          <div className="checkout-form">
            <h1>Reset Your Password</h1>
            <p>Enter your new password below.</p>

            <form onSubmit={handleResetPassword}>
              <label>
                New Password
                <div className="password-wrapper">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    required
                    minLength="8"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    aria-label={showNewPassword ? "Hide password" : "Show password"}
                  >
                    {showNewPassword ? "🙈" : "👁️"}
                  </button>
                </div>
              </label>

              <label>
                Confirm New Password
                <div className="password-wrapper">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    required
                    minLength="8"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  >
                    {showConfirmPassword ? "🙈" : "👁️"}
                  </button>
                </div>
              </label>

              <button
                className="primary-button full-button"
                type="submit"
                disabled={resetLoading || !resetToken}
              >
                {resetLoading ? "Updating..." : "Reset Password"}
              </button>

              {resetMessage && <p role="status">{resetMessage}</p>}

              {resetMessage.includes("successfully") && (
                <button
                  type="button"
                  className="continue-button"
                  onClick={() => {
                    setPage("home");
                    setAuthMode("login");
                    setShowAuth(true);
                  }}
                >
                  Go to Login
                </button>
              )}
            </form>
          </div>
        </main>
      )}

      {/* ANNOUNCEMENT */}
      <div className="announcement">
        Free delivery on orders above KSh 5,000!
      </div>

      {/* HEADER */}
      <header className="header">
        <div className="header-inner">
          <button
            className="menu-button"
            onClick={() => setMobileMenu(!mobileMenu)}
            aria-label="Toggle menu"
          >
            {mobileMenu ? <X /> : <Menu />}
          </button>

          <button className="logo" onClick={() => navigate("home")}>
            MERCY<span>STORE.</span>
          </button>

          <nav className={mobileMenu ? "nav open" : "nav"}>
            <button onClick={() => navigate("home")}>Home</button>

            <button
              onClick={() => {
                navigate("home");
                setCategory("All");
              }}
            >
              Shop
            </button>

            <button
              onClick={() => {
                navigate("home");
                setCategory("Electronics");
              }}
            >
              Electronics
            </button>

            <button
              onClick={() => {
                navigate("home");
                setCategory("Fashion");
              }}
            >
              Fashion
            </button>
          </nav>

          <div className="header-actions">
            {loggedInUser ? (
              <>
                <span className="welcome-user">
                  Hi, {loggedInUser.full_name}
                </span>

                {loggedInUser.role === "admin" && (
                  <button
                    className="primary-button"
                    onClick={() => navigate("admin")}
                    style={{ padding: "9px 13px", fontSize: "12px" }}
                  >
                    Admin Dashboard
                  </button>
                )}

                <button
                  className="icon-button"
                  onClick={handleLogout}
                  title="Logout"
                  aria-label="Logout"
                >
                  <LogIn />
                </button>
              </>
            ) : (
              <button
                className="icon-button"
                onClick={() => {
                  setAuthMode("login");
                  setShowAuth(true);
                }}
                title="Account"
                aria-label="Account"
              >
                <User />
              </button>
            )}

            <button
              className="icon-button cart-icon"
              onClick={() => navigate("cart")}
              title="Shopping cart"
              aria-label="Shopping cart"
            >
              <ShoppingCart />
              <span className="cart-badge">{cartCount}</span>
            </button>
          </div>
        </div>
      </header>

      {message && <div className="toast">{message}</div>}

      {/* ADMIN INVENTORY DASHBOARD */}
      {page === "admin" && (
        loggedInUser?.role === "admin" ? (
          <AdminDashboard
            token={localStorage.getItem("mercyStoreToken")}
            onBack={() => navigate("home")}
            showToast={showToast}
          />
        ) : (
          <main className="content-page">
            <h2>Access Denied</h2>
            <p>You do not have permission to access this page.</p>
            <button className="primary-button" onClick={() => navigate("home")}>
              Return to Store
            </button>
          </main>
        )
      )}

      {/* HOME PAGE */}
      {page === "home" && (
        <>
          <section className="hero">
            <div className="hero-content">
              <p className="eyebrow">WELCOME TO MERCY STORE</p>
              <h1>
                Find what you love.
                <br />
                <span>Shop with confidence.</span>
              </h1>
              <p className="hero-description">
                Discover quality products at affordable prices.
                Enjoy a simple and convenient online shopping experience.
              </p>
              <button
                className="primary-button"
                onClick={() => {
                  document.getElementById("shop")?.scrollIntoView({
                    behavior: "smooth"
                  });
                }}
              >
                Shop Now <ArrowRight size={18} />
              </button>
            </div>

            <div className="hero-image">
              <img
                src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1000"
                alt="Modern shopping store"
              />
            </div>
          </section>

          <section className="benefits">
            <div>
              <Truck />
              <span>
                <strong>Fast Delivery</strong>
                <small>Convenient delivery</small>
              </span>
            </div>
            <div>
              <ShieldCheck />
              <span>
                <strong>Secure Shopping</strong>
                <small>Shop with confidence</small>
              </span>
            </div>
            <div>
              <Package />
              <span>
                <strong>Quality Products</strong>
                <small>Carefully selected items</small>
              </span>
            </div>
            <div>
              <Headphones />
              <span>
                <strong>Customer Support</strong>
                <small>We're here to help</small>
              </span>
            </div>
          </section>

          <main className="shop-section" id="shop">
            <div className="section-heading">
              <div>
                <p className="eyebrow">OUR COLLECTION</p>
                <h2>Explore Our Products</h2>
                <p>Find something you'll love.</p>
              </div>

              <div className="search-box">
                <Search size={19} />
                <input
                  type="text"
                  placeholder="Search products..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>

            <div className="category-list">
              {categories.map((item) => (
                <button
                  key={item}
                  className={category === item ? "category active" : "category"}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>

            {loadingProducts && <p>Loading products from Mercy Store...</p>}
            {productsError && <p className="empty-state">{productsError}</p>}

            <div className="product-grid">
              {filteredProducts.map((product) => (
                <article className="product-card" key={product.id}>
                  <div
                    className="product-image"
                    onClick={() => openProduct(product)}
                  >
                    <img src={product.image} alt={product.name} />
                    <button
                      className="quick-view"
                      onClick={(event) => {
                        event.stopPropagation();
                        openProduct(product);
                      }}
                    >
                      View Product
                    </button>
                  </div>

                  <div className="product-info">
                    <p className="product-category">{product.category}</p>
                    <h3>{product.name}</h3>

                    {product.rating && (
                      <div className="rating">
                        <Star size={15} fill="currentColor" />
                        {product.rating}
                      </div>
                    )}

                    <div className="product-bottom">
                      <div>
                        <strong>{money(product.price)}</strong>
                        {product.oldPrice && <del>{money(product.oldPrice)}</del>}
                      </div>

                      <button
                        className="add-button"
                        onClick={() => addToCart(product)}
                        aria-label={`Add ${product.name} to cart`}
                      >
                        <Plus size={20} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {filteredProducts.length === 0 &&
              !loadingProducts &&
              !productsError && (
                <div className="empty-state">
                  <ShoppingBag size={40} />
                  <h3>No products found</h3>
                  <p>Try another search or category.</p>
                  <button
                    className="primary-button"
                    onClick={() => {
                      setSearch("");
                      setCategory("All");
                    }}
                  >
                    Show all products
                  </button>
                </div>
              )}
          </main>
        </>
      )}

      {/* PRODUCT DETAILS PAGE */}
      {page === "product" && selectedProduct && (
        <main className="content-page">
          <button className="back-button" onClick={() => navigate("home")}>
            ← Back to shop
          </button>

          <div className="product-detail">
            <img src={selectedProduct.image} alt={selectedProduct.name} />
            <div>
              <p className="eyebrow">{selectedProduct.category}</p>
              <h1>{selectedProduct.name}</h1>

              {selectedProduct.rating && (
                <div className="rating">
                  <Star size={16} fill="currentColor" />
                  {selectedProduct.rating} customer rating
                </div>
              )}

              <h2>{money(selectedProduct.price)}</h2>
              <p>{selectedProduct.description}</p>
              <p className="stock">
                {selectedProduct.stock > 0
                  ? `In stock: ${selectedProduct.stock}`
                  : "Currently out of stock"}
              </p>

              <button
                className="primary-button"
                onClick={() => addToCart(selectedProduct)}
              >
                <ShoppingCart size={18} /> Add to Cart
              </button>
            </div>
          </div>
        </main>
      )}

      {/* SHOPPING CART PAGE */}
      {page === "cart" && (
        <main className="content-page">
          <p className="eyebrow">YOUR SHOPPING</p>
          <h1>Shopping Cart</h1>

          {cart.length === 0 ? (
            <div className="empty-state">
              <ShoppingCart size={48} />
              <h2>Your cart is empty</h2>
              <p>You haven't added any products yet.</p>
              <button className="primary-button" onClick={() => navigate("home")}>
                Continue Shopping
              </button>
            </div>
          ) : (
            <div className="cart-layout">
              <div className="cart-items">
                {cart.map((item) => (
                  <div className="cart-item" key={item.id}>
                    <img src={item.image} alt={item.name} />

                    <div className="cart-item-info">
                      <h3>{item.name}</h3>
                      <p>{money(item.price)}</p>

                      <div className="quantity">
                        <button onClick={() => changeQuantity(item.id, -1)}>
                          <Minus size={15} />
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          onClick={() => changeQuantity(item.id, 1)}
                          disabled={item.quantity >= item.stock}
                          aria-label="Increase quantity"
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                    </div>

                    <button
                      className="remove-button"
                      onClick={() => removeFromCart(item.id)}
                    >
                      <Trash2 size={19} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="summary-card">
                <h2>Order Summary</h2>
                <div className="summary-line">
                  <span>Subtotal</span>
                  <strong>{money(subtotal)}</strong>
                </div>
                <div className="summary-line">
                  <span>Delivery</span>
                  <strong>Calculated later</strong>
                </div>
                <div className="summary-total">
                  <span>Total</span>
                  <strong>{money(subtotal)}</strong>
                </div>
                <button
                  className="primary-button full-button"
                  onClick={() => navigate("checkout")}
                >
                  Proceed to Checkout <ArrowRight size={18} />
                </button>
                <button className="continue-button" onClick={() => navigate("home")}>
                  Continue Shopping
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* CHECKOUT PAGE */}
      {page === "checkout" && (
        <main className="content-page">
          <p className="eyebrow">ALMOST THERE</p>
          <h1>Checkout</h1>

          <div className="checkout-layout">
            <form className="checkout-form" onSubmit={handleCheckout}>
              <h2>Delivery Information</h2>

              <label>
                Full Name
                <input
                  required
                  value={customer.name}
                  onChange={(e) =>
                    setCustomer({ ...customer, name: e.target.value })
                  }
                  placeholder="Enter your full name"
                />
              </label>

              <label>
                Email Address
                <input
                  required
                  type="email"
                  value={customer.email}
                  onChange={(e) =>
                    setCustomer({ ...customer, email: e.target.value })
                  }
                  placeholder="Enter your email"
                />
              </label>

              <label>
                Delivery Address
                <textarea
                  required
                  value={customer.address}
                  onChange={(e) =>
                    setCustomer({ ...customer, address: e.target.value })
                  }
                  placeholder="Enter your delivery address"
                />
              </label>

              <div
                className="pickup-station-box"
                style={{
                  margin: "18px 0",
                  padding: "18px",
                  border: "1px solid #dbe4f0",
                  borderRadius: "14px",
                  background: "#f8fbff",
                  boxShadow: "0 4px 14px rgba(15, 23, 42, 0.05)"
                }}
              >
                <label
                  htmlFor="pickupStation"
                  style={{
                    display: "block",
                    marginBottom: "9px",
                    color: "#172554",
                    fontWeight: 700,
                    fontSize: "15px"
                  }}
                >
                  <span style={{ marginRight: "8px" }}>📍</span>
                  Choose Your Pickup Location
                </label>

                <p style={{
                  margin: "0 0 12px",
                  color: "#64748b",
                  fontSize: "13px",
                  lineHeight: 1.5
                }}>
                  Select where you would like to collect your order when it is ready.
                </p>

                <select
                  id="pickupStation"
                  required
                  value={selectedPickupStation}
                  onChange={(e) => setSelectedPickupStation(e.target.value)}
                  disabled={stationsLoading || pickupStations.length === 0}
                  style={{
                    display: "block",
                    width: "100%",
                    minHeight: "48px",
                    padding: "12px 14px",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    background: "#ffffff",
                    color: "#0f172a",
                    fontSize: "14px",
                    outline: "none",
                    cursor: stationsLoading || pickupStations.length === 0
                      ? "not-allowed"
                      : "pointer"
                  }}
                >
                  <option value="">
                    {stationsLoading
                      ? "Loading pickup stations..."
                      : pickupStations.length === 0
                        ? "No pickup stations available"
                        : "Select your preferred pickup station"}
                  </option>

                  {pickupStations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.station_name} - {station.town}
                    </option>
                  ))}
                </select>

                {selectedPickupStation && (
                  <p style={{
                    margin: "10px 0 0",
                    color: "#166534",
                    fontSize: "13px",
                    fontWeight: 600
                  }}>
                    ✓ Pickup location selected
                  </p>
                )}
              </div>

              {stationsError && (
                <p className="form-note" role="alert">
                  {stationsError} Please refresh the page or contact support.
                </p>
              )}

              <button
                className="primary-button full-button"
                type="submit"
                disabled={
                  checkoutLoading ||
                  (!pendingPaymentOrderId &&
                    (stationsLoading || pickupStations.length === 0 || cart.length === 0))
                }
              >
                {checkoutLoading
                  ? "Please wait..."
                  : pendingPaymentOrderId
                    ? "Retry M-Pesa Payment"
                    : "Pay with M-Pesa"}
              </button>

              <p className="form-note">
                Select your pickup station, then tap Pay with M-Pesa. An STK Push
                payment prompt will be sent to the phone number above. Your order
                will only be marked as paid after payment confirmation.
              </p>
            </form>

            <div className="summary-card">
              <h2>Your Order</h2>

              {cart.map((item) => (
                <div className="summary-line" key={item.id}>
                  <span>{item.name} × {item.quantity}</span>
                  <strong>{money(item.price * item.quantity)}</strong>
                </div>
              ))}

              <div className="summary-total">
                <span>Total</span>
                <strong>{money(subtotal)}</strong>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* M-PESA PHONE NUMBER MODAL */}
      {showPaymentModal && (
        <div
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !checkoutLoading) {
              setShowPaymentModal(false);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 3000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)"
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mpesaModalTitle"
            style={{
              width: "100%",
              maxWidth: "430px",
              padding: "28px",
              borderRadius: "18px",
              background: "#ffffff",
              boxShadow: "0 24px 70px rgba(0,0,0,0.25)"
            }}
          >
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "14px"
            }}>
              <div>
                <p style={{
                  margin: 0,
                  color: "#159447",
                  fontWeight: 800,
                  fontSize: "13px",
                  letterSpacing: "1px"
                }}>
                  M-PESA PAYMENT
                </p>
                <h2 id="mpesaModalTitle" style={{
                  margin: "6px 0 0",
                  color: "#172554",
                  fontSize: "22px"
                }}>
                  Enter phone number
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                disabled={checkoutLoading}
                aria-label="Close payment window"
                style={{
                  border: 0,
                  background: "#f1f5f9",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  fontSize: "21px",
                  cursor: "pointer",
                  color: "#334155"
                }}
              >
                ×
              </button>
            </div>

            <p style={{
              color: "#64748b",
              fontSize: "14px",
              lineHeight: 1.6,
              marginBottom: "18px"
            }}>
              Enter the M-Pesa number you want to use. We will send a payment
              request to this phone. Check the phone and enter your M-Pesa PIN
              only on the Safaricom prompt.
            </p>

            <form onSubmit={handleCheckout}>
              <label
                htmlFor="mpesaPhone"
                style={{
                  display: "block",
                  marginBottom: "8px",
                  color: "#334155",
                  fontWeight: 700,
                  fontSize: "14px"
                }}
              >
                M-Pesa phone number
              </label>

              <input
                id="mpesaPhone"
                type="tel"
                required
                autoFocus
                value={mpesaPhone}
                onChange={(e) => {
                  setMpesaPhone(e.target.value);
                  setCustomer({ ...customer, phone: e.target.value });
                }}
                placeholder="e.g. 0712345678"
                pattern="(0[17][0-9]{8}|254[17][0-9]{8}|\+254[17][0-9]{8})"
                title="Enter a valid Kenyan number, e.g. 0712345678 or 254712345678"
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "14px",
                  border: "1.5px solid #cbd5e1",
                  borderRadius: "10px",
                  fontSize: "16px",
                  marginBottom: "18px",
                  outlineColor: "#16a34a"
                }}
              />

              <div style={{
                display: "flex",
                gap: "10px",
                flexDirection: "column"
              }}>
                <button
                  type="submit"
                  className="primary-button full-button"
                  disabled={checkoutLoading}
                  style={{
                    width: "100%",
                    minHeight: "48px",
                    background: "#159447",
                    borderColor: "#159447"
                  }}
                >
                  {checkoutLoading
                    ? "Sending payment request..."
                    : pendingPaymentOrderId
                      ? "Retry M-Pesa Payment"
                      : `Continue · ${money(subtotal)}`}
                </button>

                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  disabled={checkoutLoading}
                  style={{
                    width: "100%",
                    minHeight: "44px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "9px",
                    background: "#ffffff",
                    color: "#475569",
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="footer">
        <div>
          <button className="logo footer-logo" onClick={() => navigate("home")}>
            MERCY<span>STORE.</span>
          </button>
          <p>Your favourite products, all in one place.</p>
        </div>

        <div className="footer-links">
          <button onClick={() => navigate("home")}>Home</button>
          <button onClick={() => navigate("cart")}>Shopping Cart</button>
          <button
            onClick={() => {
              setAuthMode("login");
              setShowAuth(true);
            }}
          >
            My Account
          </button>
        </div>

        <p className="copyright">
          © 2026 Mercy Store. All rights reserved.
        </p>
      </footer>

      {/* LOGIN, REGISTER AND FORGOT PASSWORD MODAL */}
      {showAuth && (
        <div
          className="modal-overlay"
          onClick={() => setShowAuth(false)}
        >
          <div
            className="auth-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" onClick={() => setShowAuth(false)}>
              <X />
            </button>

            <div className="auth-icon">
              <User />
            </div>

            <h2>
              {authMode === "login"
                ? "Welcome Back"
                : authMode === "register"
                  ? "Create an Account"
                  : "Forgot Password?"}
            </h2>

            <p>
              {authMode === "login"
                ? "Login to your account"
                : authMode === "register"
                  ? "Join Mercy Store today"
                  : "Enter your registered email to receive a reset link."}
            </p>

            <form
              onSubmit={
                authMode === "forgot"
                  ? handleForgotPassword
                  : handleAuth
              }
            >
              {authMode === "forgot" ? (
                <>
                  <label>
                    Email Address
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </label>

                  <button
                    className="primary-button full-button"
                    type="submit"
                    disabled={forgotLoading}
                  >
                    {forgotLoading ? "Sending..." : "Send Reset Link"}
                  </button>

                  {forgotMessage && <p role="status">{forgotMessage}</p>}
                </>
              ) : (
                <>
                  {authMode === "register" && (
                    <label>
                      Full Name
                      <input
                        type="text"
                        name="full_name"
                        required
                        value={authData.full_name}
                        onChange={handleAuthChange}
                        placeholder="Your name"
                      />
                    </label>
                  )}

                  <label>
                    Email Address
                    <input
                      type="email"
                      name="email"
                      required
                      value={authData.email}
                      onChange={handleAuthChange}
                      placeholder="you@example.com"
                    />
                  </label>

                  <label>
                    Password
                    <div className="password-wrapper">
                      <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        required
                        minLength="8"
                        value={authData.password}
                        onChange={handleAuthChange}
                        placeholder="Enter password"
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? "🙈" : "👁️"}
                      </button>
                    </div>
                  </label>

                  <button
                    className="primary-button full-button"
                    type="submit"
                    disabled={authLoading}
                  >
                    {authLoading
                      ? "Please wait..."
                      : authMode === "login"
                        ? <><LogIn size={17} /> Login</>
                        : <><UserPlus size={17} /> Register</>}
                  </button>
                </>
              )}
            </form>

            {authMode === "login" && (
              <p className="forgot-password-link">
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(authData.email);
                    setForgotMessage("");
                    setAuthMode("forgot");
                  }}
                >
                  Forgot Password?
                </button>
              </p>
            )}

            <p className="switch-auth">
              {authMode === "forgot" ? (
                <>
                  Remembered your password?
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setForgotMessage("");
                    }}
                  >
                    Back to Login
                  </button>
                </>
              ) : (
                <>
                  {authMode === "login"
                    ? "Don't have an account?"
                    : "Already have an account?"}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode(authMode === "login" ? "register" : "login");
                      setShowPassword(false);
                    }}
                  >
                    {authMode === "login" ? " Register" : " Login"}
                  </button>
                </>
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
