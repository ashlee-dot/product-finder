import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";

// ---- Supabase config (env variables) ----
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export default function App() {
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [types, setTypes] = useState([]);

  // filters
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [supplier, setSupplier] = useState("");

  useEffect(() => {
    fetchOptions();
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    let query = supabase
      .from("products_suppliers")
      .select(
        "sku, product_name, product_type, supplier, supplier_email, price_usd, moq_units, lead_time_days"
      );

    // server-side filtering where possible
    if (type) query = query.eq("product_type", type);
    if (supplier) query = query.eq("supplier", supplier);

    const { data, error } = await query.limit(2000);
    if (error) {
      console.error(error);
      setRows([]);
      setLoading(false);
      return;
    }

    // client-side free text filter across sku/product_name
    const needle = q.trim().toLowerCase();
    const filtered = needle
      ? data.filter(
          (r) =>
            (r.sku || "").toLowerCase().includes(needle) ||
            (r.product_name || "").toLowerCase().includes(needle)
        )
      : data;

    setRows(filtered);
    setLoading(false);
  }

  async function fetchOptions() {
    const [{ data: t }, { data: s }] = await Promise.all([
      supabase
        .from("products_suppliers")
        .select("product_type")
        .neq("product_type", null),
      supabase
        .from("products_suppliers")
        .select("supplier")
        .neq("supplier", null),
    ]);
    setTypes(Array.from(new Set((t || []).map((x) => x.product_type))).sort());
    setSuppliers(Array.from(new Set((s || []).map((x) => x.supplier))).sort());
  }

  // group by product and consolidate suppliers
  const grouped = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      const key = `${r.sku}__${r.product_name}__${r.product_type}`;
      if (!map.has(key))
        map.set(key, {
          sku: r.sku,
          product_name: r.product_name,
          product_type: r.product_type,
          suppliers: [],
        });
      map.get(key).suppliers.push({
        supplier: r.supplier,
        supplier_email: r.supplier_email,
        price_usd: r.price_usd,
        moq_units: r.moq_units,
        lead_time_days: r.lead_time_days,
      });
    }
    for (const g of map.values())
      g.suppliers.sort(
        (a, b) =>
          (a.price_usd ?? Infinity) - (b.price_usd ?? Infinity) ||
          (a.moq_units ?? Infinity) - (b.moq_units ?? Infinity)
      );
    return Array.from(map.values());
  }, [rows]);

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-7xl mx-auto">
        <header className="mb-6">
          <h1 className="text-2xl md:text-3xl font-semibold">
            Product Finder (Supabase)
          </h1>
          <p className="text-slate-600">
            Search by product type, supplier, product name or SKU. See product
            type and all suppliers with price, lead time, MOQ, and supplier
            email.
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
          <input
            className="rounded-2xl border p-3 shadow-sm"
            placeholder="Search (SKU or Product Name)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="rounded-2xl border p-3 shadow-sm"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">All product types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            className="rounded-2xl border p-3 shadow-sm"
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
          >
            <option value="">All suppliers</option>
            {suppliers.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            className="rounded-2xl bg-black text-white p-3 shadow"
            onClick={fetchData}
            disabled={loading}
          >
            {loading ? "Searching..." : "Search"}
          </button>
        </div>

        <div className="overflow-auto rounded-2xl bg-white shadow">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="text-left p-3">SKU</th>
                <th className="text-left p-3">Product Name</th>
                <th className="text-left p-3">Product Type</th>
                <th className="text-left p-3">
                  Suppliers (Price • MOQ • Lead time • Email)
                </th>
              </tr>
            </thead>
            <tbody>
              {grouped.map((g) => (
                <tr
                  key={`${g.sku}-${g.product_name}`}
                  className="border-t align-top"
                >
                  <td className="p-3 font-medium whitespace-nowrap">
                    {g.sku}
                  </td>
                  <td className="p-3">{g.product_name}</td>
                  <td className="p-3 whitespace-nowrap">{g.product_type}</td>
                  <td className="p-3">
                    <ul className="space-y-1">
                      {g.suppliers.map((s, i) => (
                        <li key={i} className="flex flex-wrap gap-x-3">
                          <span className="font-medium">{s.supplier}</span>
                          <span>• ${s.price_usd ?? "-"}</span>
                          <span>• MOQ: {s.moq_units ?? "-"}</span>
                          <span>• Lead: {s.lead_time_days ?? "-"}d</span>
                          <a
                            className="text-blue-600 underline"
                            href={`mailto:${s.supplier_email}`}
                          >
                            {s.supplier_email || "email unavailable"}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
              {grouped.length === 0 && (
                <tr>
                  <td
                    className="p-6 text-center text-slate-500"
                    colSpan={4}
                  >
                    No results match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-6 text-slate-600 text-xs">
          <p>
            Env needed: <code>VITE_SUPABASE_URL</code> and{" "}
            <code>VITE_SUPABASE_ANON_KEY</code>. Table name:{" "}
            <code>products_suppliers</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
