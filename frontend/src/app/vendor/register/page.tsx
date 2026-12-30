"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPin,
  Store,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";

const LocationPickerMap = dynamic(
  () =>
    import("@/components/LocationPickerMap").then(
      (mod) => mod.LocationPickerMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[320px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-center text-[12px] font-bold uppercase text-[#0F172A]">
        Loading map picker...
      </div>
    ),
  }
);

const SHOP_CATEGORIES = [
  "Kirana",
  "Sweet Shop",
  "Vegetables",
  "Bakery",
  "Chats & Snacks",
  "Fancy & General",
  "Dairy",
];

interface UploadedPhoto {
  url: string;
  preview: string;
  filename: string;
}

const STEPS = [
  { num: 1 as const, label: "Shop Details" },
  { num: 2 as const, label: "Pin Location" },
  { num: 3 as const, label: "Shop Photos" },
];

function VendorRegisterContent() {
  const router = useRouter();
  const { setSession } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [category, setCategory] = useState("Kirana");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [openHours, setOpenHours] = useState("7:00 AM – 9:30 PM");
  const [latitude, setLatitude] = useState(13.2793);
  const [longitude, setLongitude] = useState(77.6257);

  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim() || !ownerName.trim() || !address.trim() || !phone.trim()) {
      setErrorMsg("Please fill in all required shop details.");
      return;
    }
    setStep(2);
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(Number(pos.coords.latitude.toFixed(6)));
          setLongitude(Number(pos.coords.longitude.toFixed(6)));
        },
        () => {},
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  };

  const formatRequestError = (err: unknown, fallback: string) => {
    const raw = (err as Error)?.message || "";
    if (
      /failed to fetch|networkerror|load failed/i.test(raw) ||
      err instanceof TypeError
    ) {
      return "Server is waking up—please try again in a few seconds.";
    }
    return raw || fallback;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setUploadError(null);
    setIsUploading(true);
    try {
      for (const file of Array.from(fileList).slice(0, 4)) {
        const res = await api.uploadShopPhoto(file);
        const preview = URL.createObjectURL(file);
        setPhotos((prev) => [
          ...prev,
          { url: res.url, preview, filename: res.filename },
        ]);
      }
    } catch (err) {
      setUploadError(formatRequestError(err, "Photo upload failed."));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await api.registerShop({
        name: name.trim(),
        owner_name: ownerName.trim(),
        category,
        address: address.trim(),
        phone: phone.trim(),
        whatsapp_number: (whatsappNumber || phone).trim(),
        open_hours: openHours.trim() || "07:00 AM - 09:30 PM",
        latitude,
        longitude,
        photo_urls: photos.map((p) => p.url),
      });
      setSession(res.access_token, res.user);
      router.replace("/vendor");
    } catch (err) {
      setErrorMsg(formatRequestError(err, "Could not register shop."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F8FAFC] px-4 sm:px-8 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-3 mb-6">
          <Link
            href="/"
            className="lp-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[13px] font-bold text-[#0F172A] hover:bg-[#10B981]"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={2.2} />
            Back to Discover
          </Link>
          <span className="text-[12px] font-bold text-[#0F172A]/65">
            Step {step} of 3
          </span>
        </div>

        <div className="lp-panel rounded-2xl overflow-hidden">
          {/* Header & Progress Bar */}
          <div className="bg-[#10B981] border-b border-[#E2E8F0] px-6 sm:px-8 py-6">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#0F172A]/80">
              <Store className="w-3.5 h-3.5" strokeWidth={2.3} />
              <span>Vendor Onboarding</span>
            </div>
            <h1 className="font-display text-[28px] sm:text-[32px] font-extrabold tracking-[-0.02em] text-[#0F172A] mt-1">
              Register your neighborhood shop
            </h1>

            {/* Clean Progress Bar */}
            <div className="mt-5 grid grid-cols-3 gap-2">
              {STEPS.map((s) => {
                const done = step > s.num;
                const active = step === s.num;
                return (
                  <div key={s.num} className="space-y-1.5">
                    <div
                      className={`h-2 rounded-full border border-[#0F172A] transition-colors ${
                        done
                          ? "bg-[#10B981]"
                          : active
                          ? "bg-[#059669]"
                          : "bg-white"
                      }`}
                    />
                    <p
                      className={`text-[11px] font-bold ${
                        active || done ? "text-[#0F172A]" : "text-[#0F172A]/55"
                      }`}
                    >
                      {s.num}. {s.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {step === 1 && (
              <form onSubmit={handleStep1Next} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                      Shop Name *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Sri Annapurna Stores"
                      className="lp-input mt-1.5 w-full h-11 px-3.5 rounded-lg text-[14px] font-semibold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                      Owner Name *
                    </label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="e.g. Prakash Rao"
                      className="lp-input mt-1.5 w-full h-11 px-3.5 rounded-lg text-[14px] font-semibold"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                      Category *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="lp-input mt-1.5 w-full h-11 px-3.5 rounded-lg text-[14px] font-semibold"
                    >
                      {SHOP_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                      Opening Hours
                    </label>
                    <input
                      type="text"
                      value={openHours}
                      onChange={(e) => setOpenHours(e.target.value)}
                      placeholder="7:00 AM – 9:30 PM"
                      className="lp-input mt-1.5 w-full h-11 px-3.5 rounded-lg text-[14px] font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                    Street Address / Landmark *
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Main Road, opposite bus stop"
                    className="lp-input mt-1.5 w-full h-11 px-3.5 rounded-lg text-[14px] font-semibold"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                      Phone Number (Login) *
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9198XXXXXXXX"
                      className="lp-input mt-1.5 w-full h-11 px-3.5 rounded-lg text-[14px] font-semibold tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                      WhatsApp Number
                    </label>
                    <input
                      type="text"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="Same as login phone"
                      className="lp-input mt-1.5 w-full h-11 px-3.5 rounded-lg text-[14px] font-semibold tabular-nums"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-[12px] font-bold text-[#B91C1C] rounded-lg border border-[#E2E8F0] bg-[#FEE2E2] p-3">
                    {errorMsg}
                  </p>
                )}

                <div className="pt-3 flex items-center justify-between gap-4">
                  <Link
                    href="/auth"
                    className="text-[13px] font-bold text-[#0F172A]/70 hover:text-[#0F172A] underline underline-offset-4"
                  >
                    Already registered? Sign in
                  </Link>
                  <button
                    type="submit"
                    className="lp-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#059669] text-white text-[14px] font-bold hover:bg-[#059669]"
                  >
                    <span>Next: Pin Shop</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={2.2} />
                  </button>
                </div>
              </form>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#0F172A]">
                    <MapPin className="w-4 h-4 text-[#E11D48]" strokeWidth={2.3} />
                    <span>Drag the pin or click the map at your storefront</span>
                  </div>
                  <span className="text-[12px] font-bold text-[#0F172A]/70 tabular-nums">
                    {latitude.toFixed(5)}, {longitude.toFixed(5)}
                  </span>
                </div>

                <LocationPickerMap
                  latitude={latitude}
                  longitude={longitude}
                  onChange={(lat, lng) => {
                    setLatitude(lat);
                    setLongitude(lng);
                  }}
                />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/65">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={latitude}
                      onChange={(e) => setLatitude(Number(e.target.value))}
                      className="lp-input mt-1 w-full h-10 px-3 rounded-lg text-[13px] font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/65">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={longitude}
                      onChange={(e) => setLongitude(Number(e.target.value))}
                      className="lp-input mt-1 w-full h-10 px-3 rounded-lg text-[13px] font-semibold tabular-nums"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="lp-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white text-[#0F172A] text-[13px] font-bold hover:bg-[#10B981]"
                  >
                    <ArrowLeft className="w-4 h-4" strokeWidth={2.2} />
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="lp-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#059669] text-white text-[14px] font-bold hover:bg-[#059669]"
                  >
                    <span>Next: Shop Photos</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={2.2} />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <h2 className="font-display text-[18px] font-extrabold text-[#0F172A] flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#059669]" strokeWidth={2.2} />
                    <span>Upload storefront &amp; shelf photos</span>
                  </h2>
                  <p className="text-[13px] font-medium text-[#0F172A]/65 mt-1">
                    Stored in Supabase Storage and shown on Customer Discover
                    cards and map popups. Optional — you can also add photos
                    later.
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-8 px-4 rounded-xl border-[1.5px] border-dashed border-[#0F172A] bg-[#F8FAFC] hover:bg-[#10B981]/30 transition-colors flex flex-col items-center justify-center gap-2 text-center"
                >
                  <Upload className="w-6 h-6 text-[#0F172A]" strokeWidth={2} />
                  <span className="text-[14px] font-bold text-[#0F172A]">
                    {isUploading
                      ? "Uploading to Supabase Storage..."
                      : "Click to upload JPEG, PNG, or WebP (max 5 MB)"}
                  </span>
                </button>

                {uploadError && (
                  <p className="text-[12px] font-semibold text-[#92400E] rounded-lg border border-[#E2E8F0] bg-[#FEF3C7] p-3">
                    {uploadError}
                  </p>
                )}

                {photos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {photos.map((photo, idx) => (
                      <div
                        key={photo.url}
                        className="relative rounded-xl border border-[#E2E8F0] overflow-hidden aspect-[4/3] bg-[#F8FAFC]"
                      >
                        <img
                          src={photo.preview || photo.url}
                          alt={`Shop preview ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => prev.filter((p) => p.url !== photo.url))
                          }
                          aria-label="Remove photo"
                          className="absolute top-2 right-2 p-1.5 rounded-lg bg-white border border-[#0F172A] text-[#0F172A] hover:bg-[#E11D48] hover:text-white"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Summary Strip */}
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-[13px] space-y-1">
                  <p className="font-bold text-[#0F172A]">
                    {name} <span className="text-[#0F172A]/60">({category})</span>
                  </p>
                  <p className="text-[#0F172A]/75">{address}</p>
                  <p className="text-[12px] font-semibold text-[#0F172A]/65 tabular-nums">
                    Pin: {latitude.toFixed(5)}, {longitude.toFixed(5)} · Hours: {openHours}
                  </p>
                </div>

                <p className="text-[12px] font-medium text-[#0F172A]/65">
                  New shops enter the Admin Pending Approvals queue for
                  verification badge review, and can manage stock immediately on
                  the Vendor Console.
                </p>

                {errorMsg && (
                  <p className="text-[12px] font-bold text-[#B91C1C] rounded-lg border border-[#E2E8F0] bg-[#FEE2E2] p-3">
                    {errorMsg}
                  </p>
                )}

                <div className="pt-2 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="lp-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white text-[#0F172A] text-[13px] font-bold hover:bg-[#10B981]"
                  >
                    <ArrowLeft className="w-4 h-4" strokeWidth={2.2} />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || isUploading}
                    className="lp-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-600 text-white text-[14px] font-bold hover:bg-[#0F172A] hover:text-white disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" strokeWidth={2.3} />
                    <span>
                      {isSubmitting ? "Submitting shop..." : "Publish shop"}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VendorRegisterPage() {
  return (
    <ProtectedRoute allowedRoles={["vendor", "admin"]}>
      <VendorRegisterContent />
    </ProtectedRoute>
  );
}
