
import { useEffect, useMemo, useState } from "react";
import {
    ArrowLeft, Package, Plus, Pencil, Save, X,
    RefreshCw, AlertTriangle, Boxes, Ban
} from "lucide-react";
import "./AdminDashboard.css";

const API_URL = "http://localhost:5000/api/products";

const emptyForm = {
    name: "",
    description: "",
    category: "",
    price: "",
    image_url: "",
    stock: "0"
};

const money = (amount) =>
    new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        maximumFractionDigits: 0
    }).format(Number(amount) || 0);

function AdminDashboard({ token, onBack, showToast }) {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [stockInputs, setStockInputs] = useState({});
    const [stockOperations, setStockOperations] = useState({});

    async function loadProducts() {
        setLoading(true);
        setError("");

        try {
            const response = await fetch(API_URL);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Could not load products.");
            }

            setProducts(data.products || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadProducts();
    }, []);

    const totalStock = useMemo(
        () => products.reduce(
            (total, product) => total + Number(product.stock || 0), 0
        ),
        [products]
    );

    const lowStock = products.filter(
        (product) => Number(product.stock || 0) > 0 &&
            Number(product.stock || 0) <= 5
    ).length;

    const outOfStock = products.filter(
        (product) => Number(product.stock || 0) === 0
    ).length;

    function handleFormChange(event) {
        const { name, value } = event.target;
        setForm((previous) => ({ ...previous, [name]: value }));
    }

    function resetForm() {
        setForm(emptyForm);
        setEditingId(null);
    }

    function editProduct(product) {
        setEditingId(product.id);
        setForm({
            name: product.name || "",
            description: product.description || "",
            category: product.category || "",
            price: String(product.price ?? ""),
            image_url: product.image_url || "",
            stock: String(product.stock ?? 0)
        });

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    async function saveProduct(event) {
        event.preventDefault();

        if (!token) {
            showToast("Please log in again as an administrator.");
            return;
        }

        setSaving(true);

        try {
            const response = await fetch(
                editingId ? `${API_URL}/${editingId}` : API_URL,
                {
                    method: editingId ? "PUT" : "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        name: form.name.trim(),
                        description: form.description,
                        category: form.category.trim() || "General",
                        price: Number(form.price),
                        image_url: form.image_url,
                        stock: Number(form.stock)
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Could not save product.");
            }

            showToast(data.message || "Product saved successfully.");
            resetForm();
            await loadProducts();
        } catch (err) {
            showToast(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function changeStock(productId) {
        const quantity = Number(stockInputs[productId]);
        const operation = stockOperations[productId] || "add";

        if (!Number.isInteger(quantity) || quantity < 0) {
            showToast("Enter a valid whole-number quantity.");
            return;
        }

        try {
            const response = await fetch(
                `${API_URL}/${productId}/stock`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({ quantity, operation })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Could not update stock.");
            }

            showToast(data.message || "Stock updated successfully.");

            setStockInputs((previous) => ({
                ...previous,
                [productId]: ""
            }));

            await loadProducts();
        } catch (err) {
            showToast(err.message);
        }
    }

    return (
        <main className="admin-page">
            <div className="admin-topbar">
                <button className="admin-back-button" onClick={onBack}>
                    <ArrowLeft size={18} /> Back to Store
                </button>

                <div>
                    <span className="admin-label">MERCY STORE</span>
                    <h1>Inventory Management</h1>
                    <p>Manage your products and monitor available stock.</p>
                </div>

                <button
                    className="admin-refresh-button"
                    onClick={loadProducts}
                    disabled={loading}
                >
                    <RefreshCw size={17} /> Refresh
                </button>
            </div>

            <section className="admin-stat-grid">
                <div className="admin-stat-card">
                    <Package />
                    <span>Total Products</span>
                    <strong>{products.length}</strong>
                </div>

                <div className="admin-stat-card">
                    <Boxes />
                    <span>Total Stock Units</span>
                    <strong>{totalStock}</strong>
                </div>

                <div className="admin-stat-card warning">
                    <AlertTriangle />
                    <span>Low Stock (1–5)</span>
                    <strong>{lowStock}</strong>
                </div>

                <div className="admin-stat-card danger">
                    <Ban />
                    <span>Out of Stock</span>
                    <strong>{outOfStock}</strong>
                </div>
            </section>

            <section className="admin-form-card">
                <div className="admin-section-heading">
                    <div>
                        <h2>{editingId ? "Edit Product" : "Add New Product"}</h2>
                        <p>Enter the product details below.</p>
                    </div>

                    {editingId && (
                        <button className="admin-cancel-button" onClick={resetForm}>
                            <X size={16} /> Cancel Editing
                        </button>
                    )}
                </div>

                <form className="admin-product-form" onSubmit={saveProduct}>
                    <label>
                        Product Name
                        <input
                            name="name"
                            value={form.name}
                            onChange={handleFormChange}
                            placeholder="e.g. Wireless Headphones"
                            required
                        />
                    </label>

                    <label>
                        Category
                        <input
                            name="category"
                            value={form.category}
                            onChange={handleFormChange}
                            placeholder="e.g. Electronics"
                        />
                    </label>

                    <label>
                        Price (KSh)
                        <input
                            name="price"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={form.price}
                            onChange={handleFormChange}
                            placeholder="e.g. 2500"
                            required
                        />
                    </label>

                    <label>
                        Initial Stock
                        <input
                            name="stock"
                            type="number"
                            min="0"
                            step="1"
                            value={form.stock}
                            onChange={handleFormChange}
                            required
                        />
                    </label>

                    <label className="admin-full-field">
                        Product Image URL
                        <input
                            name="image_url"
                            type="url"
                            value={form.image_url}
                            onChange={handleFormChange}
                            placeholder="https://example.com/product-image.jpg"
                        />
                    </label>

                    <label className="admin-full-field">
                        Description
                        <textarea
                            name="description"
                            rows="3"
                            value={form.description}
                            onChange={handleFormChange}
                            placeholder="Describe the product..."
                        />
                    </label>

                    <div className="admin-form-actions admin-full-field">
                        <button
                            type="submit"
                            className="admin-save-button"
                            disabled={saving}
                        >
                            {saving ? "Saving..." : (
                                <>
                                    <Save size={17} />
                                    {editingId ? "Save Changes" : "Add Product"}
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </section>

            <section className="admin-inventory-card">
                <div className="admin-section-heading">
                    <div>
                        <h2>Product Inventory</h2>
                        <p>View products and update their stock quantities.</p>
                    </div>
                </div>

                {loading && <p>Loading inventory...</p>}

                {error && (
                    <p className="admin-error" role="alert">{error}</p>
                )}

                {!loading && !error && products.length === 0 && (
                    <p>No products have been added yet.</p>
                )}

                {!loading && products.length > 0 && (
                    <div className="admin-table-wrapper">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>Product</th>
                                    <th>Category</th>
                                    <th>Price</th>
                                    <th>Stock</th>
                                    <th>Status</th>
                                    <th>Update Stock</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {products.map((product) => {
                                    const stock = Number(product.stock || 0);

                                    return (
                                        <tr key={product.id}>
                                            <td>
                                                <strong>{product.name}</strong>
                                                <small>Product #{product.id}</small>
                                            </td>

                                            <td>{product.category || "General"}</td>
                                            <td>{money(product.price)}</td>
                                            <td><strong>{stock}</strong></td>

                                            <td>
                                                <span className={
                                                    stock === 0
                                                        ? "stock-status out"
                                                        : stock <= 5
                                                            ? "stock-status low"
                                                            : "stock-status available"
                                                }>
                                                    {stock === 0
                                                        ? "Out of stock"
                                                        : stock <= 5
                                                            ? "Low stock"
                                                            : "Available"}
                                                </span>
                                            </td>

                                            <td>
                                                <div className="stock-controls">
                                                    <select
                                                        value={stockOperations[product.id] || "add"}
                                                        onChange={(event) =>
                                                            setStockOperations((previous) => ({
                                                                ...previous,
                                                                [product.id]: event.target.value
                                                            }))
                                                        }
                                                    >
                                                        <option value="add">Add</option>
                                                        <option value="subtract">Subtract</option>
                                                        <option value="set">Set to</option>
                                                    </select>

                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="1"
                                                        placeholder="Qty"
                                                        value={stockInputs[product.id] ?? ""}
                                                        onChange={(event) =>
                                                            setStockInputs((previous) => ({
                                                                ...previous,
                                                                [product.id]: event.target.value
                                                            }))
                                                        }
                                                    />

                                                    <button
                                                        onClick={() => changeStock(product.id)}
                                                        title="Update stock"
                                                    >
                                                        <Save size={15} />
                                                    </button>
                                                </div>
                                            </td>

                                            <td>
                                                <button
                                                    className="admin-edit-button"
                                                    onClick={() => editProduct(product)}
                                                >
                                                    <Pencil size={15} /> Edit
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </main>
    );
}

export default AdminDashboard;
