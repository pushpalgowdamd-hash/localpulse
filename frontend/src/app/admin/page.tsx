"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Flag,
  LayoutDashboard,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StockIndicator } from "@/components/StockIndicator";
import {
  api,
  formatDisplayPhone,
  isValidIndianPhone,
  normalizeIndianMobile,
} from "@/lib/api";

type AdminTab = "overview" | "pending" | "verified" | "reports" | "survey";

function shopSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function AdminPhoneEditor({
  shopId,
  initialNumber,
  onSave,
  isSaving,
}: {
  shopId: string;
  initialNumber: string;
  onSave: (shopId: string, normalized: string) => void;
  isSaving: boolean;
}) {
  const valid = isValidIndianPhone(initialNumber);
  const normInitial = normalizeIndianMobile(initialNumber);
  const [val, setVal] = useState(normInitial ? normInitial.slice(2) : "");
  const [err, setErr] = useState<string | null>(null);

  const handleSave = () => {
    const norm = normalizeIndianMobile(val);
    if (!norm) {
      setErr("10 digits (6–9)");
      return;
    }
    setErr(null);
    onSave(shopId, norm);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        {valid ? (
          <span className="text-[11px] font-bold text-[#047857] tabular-nums">
            {formatDisplayPhone(initialNumber)}
          </span>
        ) : (
          <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] border border-[#0F172A]/40 text-[10px] font-bold text-[#92400E]">
            Not set
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="tel"
          value={val}
          onChange={(e) => {
            setVal(e.target.value);
            setErr(null);
          }}
          placeholder="10-digit mobile"
          className="lp-input h-8 w-32 px-2 rounded text-[12px] font-semibold tabular-nums"
        />
        <button
          type="button"
          disabled={isSaving}
          onClick={handleSave}
          className="lp-btn h-8 px-2.5 rounded bg-[#059669] text-white text-[11px] font-bold hover:bg-[#10B981] hover:text-[#0F172A] disabled:opacity-40"
        >
          Save
        </button>
      </div>
      {err && <p className="text-[10px] font-bold text-[#B91C1C]">{err}</p>}
    </div>
  );
}

function SurveyPhotoCard({
  shopName,
  ownerName,
  category,
  latitude,
  longitude,
  isVerified,
  uploadedPhotoUrl,
}: {
  shopName: string;
  ownerName: string;
  category: string;
  latitude: number;
  longitude: number;
  isVerified: boolean;
  uploadedPhotoUrl?: string | null;
}) {
  const [extIndex, setExtIndex] = useState(0);
  const candidates = uploadedPhotoUrl
    ? [uploadedPhotoUrl]
    : [
        `/images/survey/${shopSlug(shopName)}.jpeg`,
        `/images/survey/${shopSlug(shopName)}.jpg`,
        `/images/survey/${shopSlug(shopName)}.webp`,
        `/images/survey/${shopSlug(shopName)}.png`,
      ];
  const imgFailed = extIndex >= candidates.length;
  const src = candidates[extIndex];

  return (
    <div className="lp-panel rounded-xl overflow-hidden flex flex-col">
      <div className="aspect-[16/10] bg-[#F8FAFC] border-b border-[#E2E8F0] relative flex items-center justify-center overflow-hidden">
        {!imgFailed ? (
          <img
            src={src}
            alt={`Field survey photo — ${shopName}`}
            className="w-full h-full object-cover"
            onError={() => setExtIndex((i) => i + 1)}
          />
        ) : (
          <div className="p-4 text-center space-y-1">
            <Camera className="w-6 h-6 text-[#0F172A]/40 mx-auto" strokeWidth={1.8} />
            <p className="text-[11px] font-bold text-[#0F172A]/60">
              Drop file at
            </p>
            <code className="text-[10px] font-mono bg-white border border-[#0F172A]/25 px-1.5 py-0.5 rounded text-[#0F172A]/75">
              /public/images/survey/{shopSlug(shopName)}.jpeg
            </code>
          </div>
        )}
        <span
          className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded border border-[#0F172A] text-[10px] font-bold uppercase ${
            isVerified
              ? "bg-emerald-600 text-white"
              : "bg-emerald-600 text-white"
          }`}
        >
          {isVerified ? "Verified" : "Pending"}
        </span>
      </div>

      <div className="p-4 space-y-1.5">
        <p className="text-[14px] font-bold text-[#0F172A] truncate">{shopName}</p>
        <p className="text-[12px] font-medium text-[#0F172A]/65">
          {category} · Owner: {ownerName}
        </p>
        <a
          href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669] hover:underline tabular-nums pt-1"
        >
          <MapPin className="w-3 h-3" strokeWidth={2.2} />
          {latitude.toFixed(4)}, {longitude.toFixed(4)}
          <ExternalLink className="w-3 h-3" strokeWidth={2} />
        </a>
      </div>
    </div>
  );
}

function AdminPortalContent() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [adminToast, setAdminToast] = useState<string | null>(null);

  const showAdminToast = (msg: string) => {
    setAdminToast(msg);
    setTimeout(() => setAdminToast(null), 3000);
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: api.getAdminOverview,
  });

  const { data: dbHealth, isError: dbHealthError } = useQuery({
    queryKey: ["db-health"],
    queryFn: api.getDbHealth,
  });

  const invalidateAllShopCaches = () => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem("localpulse_cached_shops_v1");
      } catch {
        // ignore storage errors
      }
    }
    queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
    queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
    queryClient.invalidateQueries({ queryKey: ["shops"] });
    queryClient.invalidateQueries({ queryKey: ["nearby"] });
    queryClient.invalidateQueries({ queryKey: ["search"] });
  };

  const verifyMutation = useMutation({
    mutationFn: ({ shopId, isVerified }: { shopId: string; isVerified: boolean }) =>
      api.toggleShopVerify(shopId, isVerified),
    onSuccess: (res) => {
      invalidateAllShopCaches();
      showAdminToast(
        res.is_verified
          ? `${res.name} verified and live on home screen.`
          : `${res.name} verification revoked.`
      );
    },
    onError: (err) => {
      showAdminToast((err as Error).message || "Could not update verification status.");
    },
  });

  const suspendMutation = useMutation({
    mutationFn: (shopId: string) => api.suspendShop(shopId),
    onSuccess: (res) => {
      invalidateAllShopCaches();
      showAdminToast(`${res.name} permanently suspended and removed from live inventory.`);
    },
    onError: (err) => {
      showAdminToast((err as Error).message || "Could not suspend shop.");
    },
  });

  const handleSuspendClick = (shopId: string, shopName: string) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently suspend ${shopName}? It will be removed from live inventory for all users.`
    );
    if (!confirmed) return;
    suspendMutation.mutate(shopId);
  };

  const resolveMutation = useMutation({
    mutationFn: ({
      reportId,
      status,
    }: {
      reportId: string;
      status: "VERIFIED" | "DISMISSED";
    }) => api.resolveStockReport(reportId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
    },
  });

  const phoneMutation = useMutation({
    mutationFn: ({ shopId, whatsappNumber }: { shopId: string; whatsappNumber: string }) =>
      api.adminUpdateShopWhatsapp(shopId, whatsappNumber),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
      showAdminToast(`Updated ${res.name}: ${formatDisplayPhone(res.whatsapp_number)}`);
    },
    onError: (err) => {
      showAdminToast((err as Error).message || "Could not update shop phone.");
    },
  });

  const shops = useMemo(() => data?.shops ?? [], [data?.shops]);
  const pendingShops = useMemo(
    () => shops.filter((s) => !s.is_verified && !s.is_suspended),
    [shops]
  );
  const verifiedShops = useMemo(
    () => shops.filter((s) => s.is_verified && !s.is_suspended),
    [shops]
  );
  const suspendedShops = useMemo(
    () => shops.filter((s) => Boolean(s.is_suspended)),
    [shops]
  );
  const reports = useMemo(() => data?.reports ?? [], [data?.reports]);

  const navItems: {
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    {
      id: "pending",
      label: "Pending Approvals",
      icon: Clock,
      badge: pendingShops.length || undefined,
    },
    { id: "verified", label: "Verified Shops", icon: ShieldCheck, badge: verifiedShops.length || undefined },
    {
      id: "reports",
      label: "Reports & Trust",
      icon: Flag,
      badge: data?.stats.pending_reports || undefined,
    },
    { id: "survey", label: "Field Survey Gallery", icon: Camera },
  ];

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F8FAFC] text-[#0F172A]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Clean Sidebar Navigation */}
          <aside className="lg:col-span-3 lp-panel rounded-xl p-3 lg:sticky lg:top-[88px]">
            <div className="px-3 py-2 mb-1 border-b border-[#0F172A]/15">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#059669]">
                Admin Console
              </p>
              <p className="text-[15px] font-extrabold text-[#0F172A]">
                Trust &amp; Moderation
              </p>
            </div>

            <nav className="space-y-1 mt-2" aria-label="Admin sections">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-bold transition-colors ${
                      active
                        ? "bg-[#059669] text-white"
                        : "text-[#0F172A]/80 hover:bg-[#10B981]/50 hover:text-[#0F172A]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={2} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                          active
                            ? "bg-emerald-600 text-white"
                            : "bg-[#F8FAFC] border border-[#0F172A]/30 text-[#0F172A]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Compact Live DB Health Card */}
            <div className="mt-4 pt-3 border-t border-[#0F172A]/15 px-2.5 pb-1">
              <div className="flex items-center gap-2 text-[11px] font-bold text-[#0F172A]">
                <Database
                  className={`w-3.5 h-3.5 shrink-0 ${
                    dbHealthError ? "text-[#E11D48]" : "text-[#10B981]"
                  }`}
                  strokeWidth={2.3}
                />
                <span className="truncate">
                  {dbHealthError
                    ? "DB Disconnected"
                    : dbHealth
                    ? `PostGIS ${dbHealth.postgis_version || ""} OK`
                    : "Checking DB..."}
                </span>
              </div>
              {dbHealth && (
                <p className="text-[11px] text-[#0F172A]/60 tabular-nums mt-1">
                  {dbHealth.table_counts.shops} shops · {dbHealth.table_counts.products} items ·{" "}
                  {dbHealth.table_counts.search_logs} searches
                </p>
              )}
            </div>
          </aside>

          {/* Main Workspace */}
          <main className="lg:col-span-9 space-y-6">
            {isError && (
              <div className="lp-panel rounded-xl p-4 bg-[#FEE2E2] text-[13px] font-bold text-[#B91C1C]">
                {(error as Error).message}
              </div>
            )}

            {/* Overview */}
            {activeTab === "overview" && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="lp-panel rounded-xl p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/60">
                      Total Shops
                    </p>
                    <p className="font-display text-[30px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                      {data?.stats.total_shops ?? "—"}
                    </p>
                  </div>
                  <div className="lp-panel rounded-xl p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#047857]">
                      Verified
                    </p>
                    <p className="font-display text-[30px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                      {data?.stats.verified_shops ?? "—"}
                    </p>
                  </div>
                  <div className="lp-panel rounded-xl p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#92400E]">
                      Pending Reports
                    </p>
                    <p className="font-display text-[30px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                      {data?.stats.pending_reports ?? "—"}
                    </p>
                  </div>
                  <div className="lp-panel rounded-xl p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#059669]">
                      Indexed SKUs
                    </p>
                    <p className="font-display text-[30px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                      {data?.stats.total_products ?? "—"}
                    </p>
                  </div>
                </div>

                {/* Quick Pending Preview */}
                <section className="lp-panel rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                    <h2 className="font-display text-[17px] font-extrabold text-[#0F172A]">
                      Pending Shop Approvals ({pendingShops.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("pending")}
                      className="text-[12px] font-bold text-[#059669] hover:underline"
                    >
                      View queue
                    </button>
                  </div>
                  {pendingShops.length === 0 ? (
                    <div className="p-5 text-[13px] font-medium text-[#0F172A]/65">
                      No shops awaiting approval right now.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#0F172A]/15">
                      {pendingShops.slice(0, 3).map((shop) => (
                        <div
                          key={shop.id}
                          className="px-5 py-4 flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#0F172A] truncate">{shop.name}</p>
                            <p className="text-[12px] text-[#0F172A]/65 truncate">
                              {shop.category} · {shop.owner_name} · {shop.address}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                verifyMutation.mutate({ shopId: shop.id, isVerified: true })
                              }
                              className="lp-btn px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[12px] font-bold shrink-0"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={suspendMutation.isPending}
                              onClick={() => handleSuspendClick(shop.id, shop.name)}
                              className="lp-btn px-3 py-1.5 rounded-lg bg-rose-600 text-white text-[12px] font-bold hover:bg-rose-700 disabled:opacity-50 shrink-0"
                            >
                              Suspend permanently
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Recent Reports Preview */}
                <section className="lp-panel rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                    <h2 className="font-display text-[17px] font-extrabold text-[#0F172A]">
                      Recent Customer Stock Reports
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("reports")}
                      className="text-[12px] font-bold text-[#059669] hover:underline"
                    >
                      Manage all
                    </button>
                  </div>
                  {isLoading ? (
                    <div className="p-5 text-[13px] text-[#0F172A]/60">Loading...</div>
                  ) : reports.length === 0 ? (
                    <div className="p-5 text-[13px] text-[#0F172A]/60">
                      No stock reports submitted yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#0F172A]/15">
                      {reports.slice(0, 4).map((r) => (
                        <div
                          key={r.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 text-[13px]"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#0F172A] truncate">
                              {r.product_name}{" "}
                              <span className="font-medium text-[#0F172A]/60">
                                at {r.shop_name}
                              </span>
                            </p>
                            <p className="text-[11px] text-[#0F172A]/55 tabular-nums">
                              GPS distance: {r.distance_meters.toFixed(0)} m · {r.status}
                            </p>
                          </div>
                          <StockIndicator status={r.reported_status} compact />
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* Pending Approvals */}
            {activeTab === "pending" && (
              <section className="lp-panel rounded-xl overflow-hidden">
                <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <h2 className="font-display text-[20px] font-extrabold text-[#0F172A]">
                    Pending Vendor Approvals
                  </h2>
                  <p className="text-[13px] text-[#0F172A]/65 mt-0.5">
                    Inspect storefront coordinates and grant or reject verification badges.
                  </p>
                </div>

                {pendingShops.length === 0 ? (
                  <div className="p-8 text-center text-[13px] font-medium text-[#0F172A]/65">
                    <Store className="w-7 h-7 text-[#0F172A]/35 mx-auto mb-2" strokeWidth={1.8} />
                    All registered shops have been reviewed.
                  </div>
                ) : (
                  <div className="divide-y divide-[#0F172A]/15">
                    {pendingShops.map((shop) => (
                      <div
                        key={shop.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <p className="font-display text-[17px] font-extrabold text-[#0F172A]">
                            {shop.name}
                          </p>
                          <p className="text-[13px] text-[#0F172A]/70">
                            {shop.category} · Owner: {shop.owner_name} · {shop.address}
                          </p>
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${shop.latitude}&mlon=${shop.longitude}#map=18/${shop.latitude}/${shop.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[12px] font-bold text-[#059669] hover:underline tabular-nums"
                          >
                            <MapPin className="w-3.5 h-3.5" strokeWidth={2.2} />
                            Preview pin ({shop.latitude.toFixed(4)}, {shop.longitude.toFixed(4)})
                            <ExternalLink className="w-3 h-3" strokeWidth={2} />
                          </a>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              verifyMutation.mutate({ shopId: shop.id, isVerified: true })
                            }
                            className="lp-btn px-4 py-2 rounded-lg bg-emerald-600 text-white text-[12px] font-bold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              verifyMutation.mutate({ shopId: shop.id, isVerified: false })
                            }
                            className="lp-btn px-4 py-2 rounded-lg bg-white text-[#0F172A] text-[12px] font-bold hover:bg-[#E11D48] hover:text-white"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={suspendMutation.isPending}
                            onClick={() => handleSuspendClick(shop.id, shop.name)}
                            className="lp-btn px-3.5 py-2 rounded-lg bg-rose-600 text-white text-[12px] font-bold hover:bg-rose-700 disabled:opacity-50"
                          >
                            Suspend permanently
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Verified Shops */}
            {activeTab === "verified" && (
              <section className="lp-panel rounded-xl overflow-hidden">
                <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <h2 className="font-display text-[20px] font-extrabold text-[#0F172A]">
                    Verified Shops Directory ({verifiedShops.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-[#0F172A]/15 text-[11px] font-bold uppercase tracking-[0.05em] text-[#0F172A]/60">
                        <th className="py-3 px-5">Shop &amp; Owner</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" strokeWidth={2.2} />
                            WhatsApp / Mobile
                          </span>
                        </th>
                        <th className="py-3 px-4">Reliability</th>
                        <th className="py-3 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0F172A]/10">
                      {verifiedShops.map((shop) => (
                        <tr key={shop.id} className="hover:bg-[#F8FAFC]/50">
                          <td className="py-3.5 px-5">
                            <p className="font-bold text-[#0F172A] flex items-center gap-1.5">
                              {shop.name}
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" strokeWidth={2.5} />
                            </p>
                            <p className="text-[12px] text-[#0F172A]/60">
                              Owner: {shop.owner_name}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-[#0F172A]/75">
                            {shop.category}
                          </td>
                          <td className="py-3.5 px-4">
                            <AdminPhoneEditor
                              shopId={shop.id}
                              initialNumber={shop.whatsapp_number}
                              isSaving={phoneMutation.isPending}
                              onSave={(id, num) =>
                                phoneMutation.mutate({ shopId: id, whatsappNumber: num })
                              }
                            />
                          </td>
                          <td className="py-3.5 px-4 font-bold tabular-nums text-[#0F172A]">
                            {shop.reliability_score.toFixed(1)}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  verifyMutation.mutate({ shopId: shop.id, isVerified: false })
                                }
                                className="lp-btn px-3 py-1.5 rounded-lg bg-white text-[#0F172A] text-[12px] font-bold hover:bg-slate-100"
                              >
                                Revoke
                              </button>
                              <button
                                type="button"
                                disabled={suspendMutation.isPending}
                                onClick={() => handleSuspendClick(shop.id, shop.name)}
                                className="lp-btn px-3 py-1.5 rounded-lg bg-rose-600 text-white text-[12px] font-bold hover:bg-rose-700 disabled:opacity-50"
                              >
                                Suspend permanently
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {suspendedShops.length > 0 && (
                  <div className="border-t border-[#E2E8F0] bg-rose-50/50">
                    <div className="px-5 py-3 border-b border-rose-200/70">
                      <h3 className="text-[12px] font-extrabold uppercase tracking-[0.06em] text-rose-700">
                        Suspended Shops ({suspendedShops.length})
                      </h3>
                    </div>
                    <div className="divide-y divide-rose-200/60">
                      {suspendedShops.map((shop) => (
                        <div
                          key={shop.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate flex items-center gap-2">
                              {shop.name}
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-[10px] font-bold uppercase text-rose-700">
                                Suspended
                              </span>
                            </p>
                            <p className="text-[12px] text-slate-600 truncate">
                              {shop.category} · Owner: {shop.owner_name}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Reports & Trust */}
            {activeTab === "reports" && (
              <section className="lp-panel rounded-xl overflow-hidden">
                <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <h2 className="font-display text-[20px] font-extrabold text-[#0F172A]">
                    Customer Stock Reports &amp; Trust Queue
                  </h2>
                </div>
                {reports.length === 0 ? (
                  <div className="p-6 text-[13px] text-[#0F172A]/65">
                    No customer stock reports submitted yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-[#0F172A]/15 text-[11px] font-bold uppercase tracking-[0.05em] text-[#0F172A]/60">
                          <th className="py-3 px-5">Shop &amp; Product</th>
                          <th className="py-3 px-4">Reported</th>
                          <th className="py-3 px-4">GPS</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0F172A]/10">
                        {reports.map((report) => (
                          <tr key={report.id} className="hover:bg-[#F8FAFC]/50">
                            <td className="py-3.5 px-5">
                              <p className="font-bold text-[#0F172A]">{report.product_name}</p>
                              <p className="text-[12px] text-[#0F172A]/60">{report.shop_name}</p>
                            </td>
                            <td className="py-3.5 px-4">
                              <StockIndicator status={report.reported_status} compact />
                            </td>
                            <td className="py-3.5 px-4 tabular-nums font-semibold text-[#0F172A]/70 whitespace-nowrap">
                              {report.distance_meters.toFixed(1)} m
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#0F172A]/35">
                                {report.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={
                                    report.status === "VERIFIED" || resolveMutation.isPending
                                  }
                                  onClick={() =>
                                    resolveMutation.mutate({
                                      reportId: report.id,
                                      status: "VERIFIED",
                                    })
                                  }
                                  className="lp-btn px-3 py-1 rounded-lg bg-emerald-600 text-white text-[12px] font-bold disabled:opacity-35"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    report.status === "DISMISSED" || resolveMutation.isPending
                                  }
                                  onClick={() =>
                                    resolveMutation.mutate({
                                      reportId: report.id,
                                      status: "DISMISSED",
                                    })
                                  }
                                  className="lp-btn px-3 py-1 rounded-lg bg-[#E11D48] text-white text-[12px] font-bold disabled:opacity-35"
                                >
                                  Dismiss
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* Field Survey Gallery */}
            {activeTab === "survey" && (
              <section className="space-y-4">
                <div className="lp-panel rounded-xl px-5 py-4 bg-[#F8FAFC]">
                  <h2 className="font-display text-[20px] font-extrabold text-[#0F172A]">
                    Field Survey Gallery
                  </h2>
                  <p className="text-[13px] text-[#0F172A]/65 mt-0.5">
                    Admin-only verification photos from{" "}
                    <code className="font-mono text-[12px] bg-white px-1.5 py-0.5 rounded border border-[#0F172A]/25">
                      frontend/public/images/survey/
                    </code>{" "}
                    and uploaded storefront images. Kept separate from Customer Discover UI.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {shops.map((shop) => (
                    <SurveyPhotoCard
                      key={shop.id}
                      shopName={shop.name}
                      ownerName={shop.owner_name}
                      category={shop.category}
                      latitude={shop.latitude}
                      longitude={shop.longitude}
                      isVerified={shop.is_verified}
                      uploadedPhotoUrl={shop.photo_url}
                    />
                  ))}
                </div>
              </section>
            )}
          </main>
        </div>
      </div>

      {adminToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#059669] text-white border border-[#E2E8F0] shadow-[3px_3px_0px_#EFF6FF] px-4 py-2.5 rounded-lg text-[13px] font-bold">
          {adminToast}
        </div>
      )}
    </div>
  );
}

export default function AdminPortalPage() {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <AdminPortalContent />
    </ProtectedRoute>
  );
}
