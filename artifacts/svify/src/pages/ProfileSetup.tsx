import { useState, useRef, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { uploadAvatar, getToken, MUSIC_GENRES, LISTENING_MOODS, type UserProfile } from "@/lib/authService";
import { validateUsername } from "@/lib/usernameValidation";
import { useAuthStore } from "@/store/useAuthStore";
import {
  Camera, Music2, ChevronRight, ChevronLeft,
  Globe, User, MapPin, Headphones,
  ArrowLeft, Check, Loader2, X, Lock, Mail, Eye, EyeOff
} from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const STEPS = ["Profile", "Music Taste"] as const;

export default function ProfileSetup() {
  const [, navigate] = useLocation();
  const { user, profile, setProfile, init } = useAuthStore();

  // Is this an edit (already set up) or first-time setup?
  const isEditMode = !!profile?.isSetupComplete;

  const [step, setStep] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Avatar state — keep existing if no new file chosen
  const [avatarPreview, setAvatarPreview] = useState<string>(profile?.avatarUrl || "");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Profile fields — pre-filled from existing profile
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || "");
  const [username, setUsername] = useState(profile?.username || "");
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [usernameFormatError, setUsernameFormatError] = useState<string | null>(null);
  const [usernameQuota, setUsernameQuota] = useState<{ used: number; remaining: number; limit: number; resetsAt: string | null } | null>(null);
  const usernameDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bio, setBio] = useState(profile?.bio || "");
  const [location, setLocation] = useState(profile?.location || "");

  // Music taste — pre-filled
  const [selectedGenres, setSelectedGenres] = useState<string[]>(profile?.musicGenres || []);
  const [favoriteArtists, setFavoriteArtists] = useState(profile?.favoriteArtists || "");
  const [listeningMood, setListeningMood] = useState(profile?.listeningMood || "");

  // Birthdate
  const [birthdate, setBirthdate] = useState(profile?.birthdate || "");

  // Socials — pre-filled
  const [websiteUrl, setWebsiteUrl] = useState(profile?.websiteUrl || "");

  // Email change
  const [newEmail, setNewEmail] = useState(user?.email || "");
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
  const [showEmailPassword, setShowEmailPassword] = useState(false);

  // Password change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  // Re-sync if the store profile loads after initial render
  useEffect(() => {
    if (profile) {
      setDisplayName(p => p || profile.displayName || user?.displayName || "");
      setUsername(p => p || profile.username || "");
      setBio(p => p || profile.bio || "");
      setLocation(p => p || profile.location || "");
      setSelectedGenres(p => p.length > 0 ? p : (profile.musicGenres || []));
      setFavoriteArtists(p => p || profile.favoriteArtists || "");
      setListeningMood(p => p || profile.listeningMood || "");
      setBirthdate(p => p || profile.birthdate || "");
      setWebsiteUrl(p => p || profile.websiteUrl || "");
      if (!avatarPreview && profile.avatarUrl) {
        setAvatarPreview(profile.avatarUrl);
      }
    }
    if (user?.email) {
      setNewEmail(e => e || user.email);
    }
  }, [profile, user]);

  // Fetch username change quota (only relevant if the user already has a username)
  useEffect(() => {
    const userId = user?.id;
    if (!userId || !profile?.username) return;

    fetch(`${BASE}/api/users/me/username-quota`, {
      headers: { "x-user-id": userId },
    })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setUsernameQuota(data); })
      .catch(() => {});
  }, [user, profile?.username]);

  // Check username format + availability with debounce
  useEffect(() => {
    const trimmed = username.trim();

    if (!trimmed) {
      setUsernameFormatError(null);
      setUsernameStatus("idle");
      return;
    }

    const formatErr = validateUsername(trimmed);
    setUsernameFormatError(formatErr);

    if (formatErr) {
      setUsernameStatus("idle");
      return;
    }

    // If it's the same as their current profile username, it's theirs — no need to check
    if (trimmed === (profile?.username ?? "")) {
      setUsernameStatus("idle");
      return;
    }

    setUsernameStatus("checking");
    if (usernameDebounceRef.current) clearTimeout(usernameDebounceRef.current);

    usernameDebounceRef.current = setTimeout(async () => {
      try {
        const userId = user?.id;
        const headers: Record<string, string> = {};
        if (userId) headers["x-user-id"] = userId;
        const res = await fetch(
          `${BASE}/api/users/check-username?username=${encodeURIComponent(trimmed)}`,
          { headers }
        );
        if (res.ok) {
          const { available } = await res.json() as { available: boolean };
          setUsernameStatus(available ? "available" : "taken");
        } else {
          setUsernameStatus("idle");
        }
      } catch {
        setUsernameStatus("idle");
      }
    }, 500);

    return () => {
      if (usernameDebounceRef.current) clearTimeout(usernameDebounceRef.current);
    };
  }, [username]);

  const toggleGenre = (genre: string) => {
    setSelectedGenres(prev =>
      prev.includes(genre) ? prev.filter(g => g !== genre) : [...prev, genre]
    );
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const emailChanged = newEmail.trim().toLowerCase() !== (user?.email || "").toLowerCase();
  const passwordFilled = !!(currentPassword || newPassword || confirmPassword);

  const handleSave = async () => {
    setIsSaving(true);
    setError("");
    setSaveSuccess(false);

    try {
      // ── Email change ──────────────────────────────────────────────────────
      if (emailChanged) {
        if (!emailCurrentPassword) {
          setError("Enter your current password to change your email address.");
          setIsSaving(false);
          return;
        }
        const emailRes = await fetch(`${BASE}/api/auth/change-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
          },
          body: JSON.stringify({ newEmail: newEmail.trim(), currentPassword: emailCurrentPassword }),
        });
        if (!emailRes.ok) {
          const d = await emailRes.json().catch(() => ({})) as { error?: string };
          setError(d.error || "Failed to update email address.");
          setIsSaving(false);
          return;
        }
      }

      // ── Password change ────────────────────────────────────────────────────
      if (passwordFilled) {
        if (!currentPassword) {
          setError("Enter your current password to change it.");
          setIsSaving(false);
          return;
        }
        if (!newPassword) {
          setError("Enter a new password.");
          setIsSaving(false);
          return;
        }
        if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
          setError("New password must be at least 8 characters and include an uppercase letter and a number.");
          setIsSaving(false);
          return;
        }
        if (newPassword !== confirmPassword) {
          setError("Passwords don't match.");
          setIsSaving(false);
          return;
        }
        const pwRes = await fetch(`${BASE}/api/auth/change-password`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
          },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        if (!pwRes.ok) {
          const d = await pwRes.json().catch(() => ({})) as { error?: string };
          setError(d.error || "Failed to update password.");
          setIsSaving(false);
          return;
        }
      }

      const cleanUsername = username.replace(/^@/, "").trim();

      // Final format check
      if (cleanUsername) {
        const formatErr = validateUsername(cleanUsername);
        if (formatErr) {
          setUsernameFormatError(formatErr);
          setStep(0);
          setError(formatErr);
          return;
        }
      }

      // Final uniqueness check — runs even if the user jumped to the last step
      if (cleanUsername && cleanUsername !== (profile?.username ?? "")) {
        const userId = user?.id;
        const headers: Record<string, string> = {};
        if (userId) headers["x-user-id"] = userId;
        const checkRes = await fetch(
          `${BASE}/api/users/check-username?username=${encodeURIComponent(cleanUsername)}`,
          { headers }
        );
        if (checkRes.ok) {
          const { available } = await checkRes.json() as { available: boolean };
          if (!available) {
            setUsernameStatus("taken");
            setStep(0);
            setError("That username is already taken. Please choose a different one.");
            return;
          }
        }
      }

      let avatarUrl = profile?.avatarUrl || "";
      let avatarFileId = profile?.avatarFileId || "";

      // Only upload if user picked a NEW photo
      if (avatarFile) {
        const result = await uploadAvatar(avatarFile);
        if (result) {
          avatarUrl = result.url;
          avatarFileId = result.fileId;
        }
        // If upload fails (bucket not configured), keep existing avatar
      }

      const updatedProfile: Partial<UserProfile> = {
        displayName,
        username: cleanUsername,
        bio,
        location,
        birthdate,
        avatarUrl,
        avatarFileId,
        musicGenres: selectedGenres,
        favoriteArtists,
        listeningMood,
        websiteUrl,
        isSetupComplete: true,
      };

      const syncRes = await fetch(`${BASE}/api/users/profile-sync`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
        },
        body: JSON.stringify({
          ...updatedProfile,
          isSetupComplete: true,
        }),
      });

      if (!syncRes.ok) {
        const syncData = await syncRes.json().catch(() => ({})) as { error?: string; reason?: string; resetsAt?: string };
        if (syncRes.status === 429 && syncData.reason === "username_rate_limit") {
          const resetsMsg = syncData.resetsAt
            ? ` You can change it again on ${new Date(syncData.resetsAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}.`
            : "";
          setStep(0);
          setUsernameQuota(q => q ? { ...q, remaining: 0 } : null);
          setError(`Username change limit reached (2 in 14 days).${resetsMsg}`);
          return;
        }
        if (!syncRes.ok) {
          const msg = (syncData.error) || "Failed to save profile.";
          setError(msg);
          return;
        }
      }

      setProfile({ ...updatedProfile, isSetupComplete: true });
      await init();

      if (isEditMode) {
        setSaveSuccess(true);
        setTimeout(() => navigate("/"), 1200);
      } else {
        navigate("/");
      }
    } catch (err: any) {
      setError(err?.message || "Failed to save profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const canProceedStep0 = displayName.trim().length > 0 && !usernameFormatError && usernameStatus !== "taken" && usernameStatus !== "checking";
  const canProceedStep1 = selectedGenres.length > 0;

  return (
    <div className="min-h-screen bg-[#121212] flex flex-col items-center px-4 py-10">
      {/* Header */}
      <div className="w-full max-w-lg flex items-center justify-between mb-8">
        {isEditMode ? (
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-1.5 text-[#B3B3B3] hover:text-white transition text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
            <Music2 className="w-4 h-4 text-black fill-current" />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-white">Svify</span>
        </div>

        <div className="w-16" />
      </div>

      <div className="w-full max-w-lg">
        {/* Step indicator */}
        <div className="flex items-center justify-center gap-3 mb-8">
          {STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-3">
              <button
                onClick={() => isEditMode && setStep(i)}
                className="flex flex-col items-center gap-1"
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  i < step ? 'bg-primary text-black' :
                  i === step ? 'bg-primary text-black' :
                  'bg-white/10 text-[#B3B3B3]'
                }`}>
                  {i < step ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}
                </div>
                <span className={`text-xs font-medium transition-colors ${i === step ? 'text-white' : 'text-[#B3B3B3]'}`}>
                  {s}
                </span>
              </button>
              {i < STEPS.length - 1 && (
                <div className={`h-px w-12 mb-4 transition-colors ${i < step ? 'bg-primary' : 'bg-white/10'}`} />
              )}
            </div>
          ))}
        </div>

        {/* STEP 0: Profile Info */}
        {step === 0 && (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-2xl font-bold text-white">
                {isEditMode ? "Edit your profile" : "Set up your profile"}
              </h2>
              <p className="text-[#B3B3B3] text-sm mt-1">
                {isEditMode ? "Update your info anytime." : "Tell the world who you are."}
              </p>
            </div>

            {/* Avatar picker */}
            <div className="flex flex-col items-center gap-2">
              <button onClick={() => fileInputRef.current?.click()} className="relative group">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Avatar"
                    className="w-28 h-28 rounded-full object-cover border-2 border-primary"
                  />
                ) : (
                  <div className="w-28 h-28 rounded-full bg-[#3E3E3E] flex items-center justify-center border-2 border-dashed border-white/20 group-hover:border-primary transition-colors">
                    <User className="w-10 h-10 text-[#B3B3B3]" />
                  </div>
                )}
                <div className="absolute bottom-0 right-0 w-9 h-9 bg-primary rounded-full flex items-center justify-center shadow-lg group-hover:scale-110 transition">
                  <Camera className="w-4 h-4 text-black" />
                </div>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-sm text-primary font-semibold hover:underline"
              >
                {avatarPreview ? "Change photo" : "Choose photo"}
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white flex items-center gap-1.5">
                <User className="w-4 h-4 text-[#B3B3B3]" /> Display Name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                placeholder="Your name"
                className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary transition"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-white">Username</label>
                {usernameQuota !== null && (
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    usernameQuota.remaining === 0
                      ? "bg-red-500/20 text-red-400"
                      : usernameQuota.remaining === 1
                      ? "bg-yellow-500/20 text-yellow-400"
                      : "bg-white/10 text-[#B3B3B3]"
                  }`}>
                    {usernameQuota.remaining === 0
                      ? "No changes left"
                      : `${usernameQuota.remaining} change${usernameQuota.remaining === 1 ? "" : "s"} left`}
                  </span>
                )}
              </div>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#B3B3B3] text-sm">@</span>
                <input
                  type="text"
                  value={username}
                  onChange={e => {
                    if (usernameQuota?.remaining === 0 && !!profile?.username) return;
                    setUsername(e.target.value.replace(/[^a-zA-Z0-9._]/g, "").toLowerCase());
                  }}
                  readOnly={usernameQuota?.remaining === 0 && !!profile?.username}
                  placeholder="your.handle"
                  maxLength={30}
                  className={`w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md pl-8 pr-10 py-3 text-sm outline-none focus:ring-2 transition ${
                    usernameQuota?.remaining === 0 && !!profile?.username ? "opacity-60 cursor-not-allowed" :
                    usernameFormatError || usernameStatus === "taken" ? "focus:ring-red-500 ring-1 ring-red-500" :
                    usernameStatus === "available" ? "focus:ring-primary ring-1 ring-primary" :
                    "focus:ring-primary"
                  }`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  {!usernameFormatError && usernameStatus === "checking" && <Loader2 className="w-4 h-4 text-[#B3B3B3] animate-spin" />}
                  {!usernameFormatError && usernameStatus === "available" && <Check className="w-4 h-4 text-primary" strokeWidth={3} />}
                  {(usernameFormatError || usernameStatus === "taken") && <X className="w-4 h-4 text-red-400" strokeWidth={3} />}
                </span>
              </div>
              {usernameQuota?.remaining === 0 && !!profile?.username ? (
                <p className="text-xs text-red-400">
                  Username change limit reached (2 in 14 days).
                  {usernameQuota.resetsAt && ` Resets ${new Date(usernameQuota.resetsAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}.`}
                </p>
              ) : (
                <>
                  {usernameFormatError && (
                    <p className="text-xs text-red-400">{usernameFormatError}</p>
                  )}
                  {!usernameFormatError && usernameStatus === "taken" && (
                    <p className="text-xs text-red-400">That username is already taken.</p>
                  )}
                  {!usernameFormatError && usernameStatus === "available" && (
                    <p className="text-xs text-primary">Username is available!</p>
                  )}
                  {!usernameFormatError && !username && (
                    <p className="text-xs text-[#B3B3B3]">3–30 chars · letters, numbers, periods, underscores only</p>
                  )}
                  {usernameQuota?.remaining === 1 && username !== profile?.username && (
                    <p className="text-xs text-yellow-400">This will be your last username change for 14 days.</p>
                  )}
                </>
              )}
            </div>

            {/* ── Password ─────────────────────────────────────────────── */}
            <div className="flex flex-col gap-3 rounded-xl border border-white/10 p-4">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#B3B3B3]" />
                <span className="text-sm font-semibold text-white">Change Password</span>
                <span className="text-xs text-[#B3B3B3] ml-auto">Leave blank to keep current</span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#B3B3B3]">Current Password</label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? "text" : "password"}
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    placeholder="Your current password"
                    autoComplete="current-password"
                    className="w-full bg-[#2A2A2A] text-white placeholder:text-[#666] rounded-md px-4 pr-10 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary transition"
                  />
                  <button type="button" onClick={() => setShowCurrentPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B3B3B3] hover:text-white transition">
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#B3B3B3]">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPw ? "text" : "password"}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="New password"
                    autoComplete="new-password"
                    className="w-full bg-[#2A2A2A] text-white placeholder:text-[#666] rounded-md px-4 pr-10 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary transition"
                  />
                  <button type="button" onClick={() => setShowNewPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B3B3B3] hover:text-white transition">
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {newPassword && (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) && (
                  <p className="text-xs text-yellow-400">Min. 8 chars · one uppercase · one number</p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#B3B3B3]">Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPw ? "text" : "password"}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                    className={`w-full bg-[#2A2A2A] text-white placeholder:text-[#666] rounded-md px-4 pr-10 py-2.5 text-sm outline-none focus:ring-2 transition ${
                      confirmPassword && confirmPassword !== newPassword ? "ring-1 ring-red-500 focus:ring-red-500" :
                      confirmPassword && confirmPassword === newPassword && newPassword ? "ring-1 ring-primary focus:ring-primary" :
                      "focus:ring-primary"
                    }`}
                  />
                  <button type="button" onClick={() => setShowConfirmPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B3B3B3] hover:text-white transition">
                    {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && confirmPassword !== newPassword && (
                  <p className="text-xs text-red-400">Passwords don't match</p>
                )}
                {confirmPassword && confirmPassword === newPassword && newPassword && (
                  <p className="text-xs text-primary">Passwords match</p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white">Bio</label>
              <textarea
                value={bio}
                onChange={e => setBio(e.target.value)}
                placeholder="Tell people about yourself and your music taste…"
                rows={3}
                maxLength={200}
                className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary transition resize-none"
              />
              <p className="text-xs text-[#B3B3B3] text-right">{bio.length}/200</p>
            </div>

            {/* ── Email Address ─────────────────────────────────────────────── */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#B3B3B3]" /> Email Address
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={e => setNewEmail(e.target.value)}
                placeholder="your@email.com"
                autoComplete="email"
                className={`w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 transition ${
                  emailChanged ? "ring-1 ring-primary focus:ring-primary" : "focus:ring-primary"
                }`}
              />
              {emailChanged && (
                <div className="flex flex-col gap-1.5 mt-1 p-3 rounded-lg bg-white/5 border border-white/10">
                  <p className="text-xs text-[#B3B3B3]">Enter your current password to confirm this change.</p>
                  <div className="relative">
                    <input
                      type={showEmailPassword ? "text" : "password"}
                      value={emailCurrentPassword}
                      onChange={e => setEmailCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      autoComplete="current-password"
                      className="w-full bg-[#2A2A2A] text-white placeholder:text-[#666] rounded-md px-4 pr-10 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary transition"
                    />
                    <button type="button" onClick={() => setShowEmailPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B3B3B3] hover:text-white transition">
                      {showEmailPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#B3B3B3]" /> Website / Blog
              </label>
              <input
                type="url"
                value={websiteUrl}
                onChange={e => setWebsiteUrl(e.target.value)}
                placeholder="https://yourwebsite.com"
                className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary transition"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#B3B3B3]" /> Location
              </label>
              <input
                type="text"
                value={location}
                onChange={e => setLocation(e.target.value)}
                placeholder="City, Country"
                className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary transition"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white">Date of Birth</label>
              <input
                type="date"
                value={birthdate}
                onChange={e => setBirthdate(e.target.value)}
                max={new Date().toISOString().split("T")[0]}
                className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary transition [color-scheme:dark]"
              />
              <p className="text-xs text-[#B3B3B3]">Your age may be shown on your public profile.</p>
            </div>
          </div>
        )}

        {/* STEP 1: Music Taste */}
        {step === 1 && (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-2xl font-bold text-white">Your music taste</h2>
              <p className="text-[#B3B3B3] text-sm mt-1">Pick at least one genre.</p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white flex items-center gap-1.5">
                <Headphones className="w-4 h-4 text-[#B3B3B3]" /> Favourite Genres <span className="text-red-400">*</span>
              </label>
              <div className="flex flex-wrap gap-2 mt-1">
                {MUSIC_GENRES.map(genre => (
                  <button
                    key={genre}
                    onClick={() => toggleGenre(genre)}
                    className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-all ${
                      selectedGenres.includes(genre)
                        ? "bg-primary border-primary text-black"
                        : "bg-transparent border-white/20 text-white hover:border-white/50"
                    }`}
                  >
                    {genre}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white">Favourite Artists</label>
              <textarea
                value={favoriteArtists}
                onChange={e => setFavoriteArtists(e.target.value)}
                placeholder="e.g. The Weeknd, Kendrick Lamar, Doja Cat…"
                rows={2}
                className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary transition resize-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-white">Listening Vibe</label>
              <div className="flex flex-wrap gap-2 mt-1">
                {LISTENING_MOODS.map(mood => (
                  <button
                    key={mood}
                    onClick={() => setListeningMood(mood === listeningMood ? "" : mood)}
                    className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-all ${
                      listeningMood === mood
                        ? "bg-primary border-primary text-black"
                        : "bg-transparent border-white/20 text-white hover:border-white/50"
                    }`}
                  >
                    {mood}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <p className="text-red-400 text-sm text-center bg-red-900/20 rounded-md px-3 py-2 mt-4">{error}</p>
        )}

        {/* Success */}
        {saveSuccess && (
          <div className="flex items-center justify-center gap-2 text-primary text-sm mt-4">
            <Check className="w-4 h-4" strokeWidth={3} /> Profile saved! Redirecting…
          </div>
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8">
          <button
            onClick={() => setStep(s => s - 1)}
            disabled={step === 0}
            className="flex items-center gap-1.5 text-sm text-[#B3B3B3] hover:text-white transition disabled:opacity-0 disabled:pointer-events-none"
          >
            <ChevronLeft className="w-4 h-4" /> Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              onClick={() => setStep(s => s + 1)}
              disabled={(step === 0 && !canProceedStep0) || (step === 1 && !canProceedStep1)}
              className="flex items-center gap-2 bg-primary hover:bg-primary/90 active:scale-[0.98] text-black font-bold rounded-full px-8 py-3 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleSave}
              disabled={isSaving || usernameStatus === "taken" || usernameStatus === "checking"}
              className="flex items-center gap-2 bg-primary hover:bg-primary/90 active:scale-[0.98] text-black font-bold rounded-full px-8 py-3 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? "Saving…" : isEditMode ? "Save changes" : "Finish & Start Listening"}
            </button>
          )}
        </div>

        {/* Skip for first-time setup only */}
        {step === STEPS.length - 1 && !isEditMode && (
          <button
            onClick={handleSave}
            className="w-full text-center text-xs text-[#B3B3B3] hover:text-white underline mt-4 transition"
          >
            Skip for now
          </button>
        )}
      </div>
    </div>
  );
}
