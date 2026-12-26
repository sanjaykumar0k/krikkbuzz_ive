import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Cake,
  Calendar,
  Camera,
  Check,
  Edit3,
  FileText,
  Flag,
  Hash,
  LogOut,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  getLeaderboardAvatarGradient,
  getLeaderboardInitials,
} from '@/components/match/LeaderboardTable';
import { api, ApiError } from '@/lib/api';
import { ChangePasswordCard } from '@/components/profile/ChangePasswordCard';
import { useAuthStore } from '@/store/authStore';
import type { UpdateProfilePayload } from '@/lib/types';
import { cn } from '@/lib/utils';

const FAVORITE_TEAMS = [
  'India',
  'Australia',
  'England',
  'South Africa',
  'New Zealand',
  'Pakistan',
  'Sri Lanka',
  'West Indies',
  'Afghanistan',
  'Bangladesh',
];

/** Resize & compress an uploaded image into a compact 256x256 JPEG data URL. */
function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }
        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ProfilePage() {
  const { user, setUser, logout } = useAuthStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    location: '',
    favoriteTeam: '',
    dateOfBirth: '',
    bio: '',
  });

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => api.getProfile('demo'),
    enabled: Boolean(user),
  });

  const profile = profileQuery.data?.user;

  useEffect(() => {
    if (profile && !isEditing) {
      setForm({
        name: profile.name || '',
        phone: profile.phone || '',
        location: profile.location || '',
        favoriteTeam: profile.favoriteTeam || '',
        dateOfBirth: profile.dateOfBirth || '',
        bio: profile.bio || '',
      });
    }
  }, [profile, isEditing]);

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateProfilePayload) => api.updateProfile(payload),
    onSuccess: (res) => {
      setUser(res.user);
      setIsEditing(false);
      toast.success('Profile saved!');
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not update profile.'
      );
    },
  });

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (PNG, JPG, WebP, GIF).');
      return;
    }

    try {
      const dataUrl = await resizeImageToDataUrl(file);
      updateMutation.mutate({ avatarUrl: dataUrl });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleRemoveAvatar = () => {
    updateMutation.mutate({ avatarUrl: null });
  };

  const handleSaveDetails = (e: FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      toast.error('Full name must be at least 2 characters.');
      return;
    }
    updateMutation.mutate({
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      location: form.location.trim() || null,
      favoriteTeam: form.favoriteTeam.trim() || null,
      dateOfBirth: form.dateOfBirth.trim() || null,
      bio: form.bio.trim() || null,
    });
  };

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully');
    navigate('/login', { replace: true });
  };

  if (profileQuery.isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <Skeleton className="h-[540px] w-full rounded-3xl" />
      </div>
    );
  }

  if (profileQuery.isError || !profile) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center space-y-4">
        <AlertCircle className="h-8 w-8 text-rose-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">
          Unable to Load Profile
        </h1>
        <Button onClick={() => void profileQuery.refetch()}>Retry</Button>
      </div>
    );
  }

  const memberSince = new Date(profile.createdAt).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const formattedDob = profile.dateOfBirth
    ? new Date(`${profile.dateOfBirth}T00:00:00`).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Not added';

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-12 sm:px-6 space-y-5">
      <Card className="relative overflow-hidden rounded-3xl border border-white/[0.09]">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-pitch-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-24 -bottom-24 h-56 w-56 rounded-full bg-sky-500/10 blur-3xl" />

        <CardContent className="relative p-6 sm:p-8 space-y-7">
          {/* Avatar + Identity Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex flex-wrap items-center gap-5">
              <div className="relative shrink-0">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={`${profile.name} profile picture`}
                    className={cn(
                      'h-24 w-24 rounded-3xl object-cover shadow-2xl',
                      profile.role === 'ADMIN'
                        ? 'ring-4 ring-amber-400/35'
                        : 'ring-4 ring-pitch-500/30'
                    )}
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className={cn(
                      'flex h-24 w-24 items-center justify-center rounded-3xl text-3xl font-extrabold text-navy-950 shadow-2xl',
                      profile.role === 'ADMIN'
                        ? 'bg-gradient-to-br from-amber-300 to-orange-400 ring-4 ring-amber-400/35'
                        : `bg-gradient-to-br ${getLeaderboardAvatarGradient(profile.name)} ring-4 ring-pitch-500/30`
                    )}
                  >
                    {getLeaderboardInitials(profile.name)}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => void handleAvatarChange(e)}
                  className="hidden"
                  aria-label="Upload profile picture"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={updateMutation.isPending}
                  aria-label="Change profile picture"
                  className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-xl bg-pitch-500 text-navy-950 shadow-lg ring-2 ring-navy-950 hover:bg-pitch-400 transition-colors disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={profile.role === 'ADMIN' ? 'warning' : 'success'}>
                    {profile.role}
                  </Badge>
                  {profile.favoriteTeam && (
                    <Badge variant="info">
                      <Flag className="h-3 w-3" aria-hidden="true" />
                      {profile.favoriteTeam}
                    </Badge>
                  )}
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight truncate">
                  {profile.name}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="font-semibold text-pitch-400 hover:text-pitch-300 transition-colors"
                  >
                    Upload Photo
                  </button>
                  {profile.avatarUrl && (
                    <>
                      <span className="text-slate-600">•</span>
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        disabled={updateMutation.isPending}
                        className="inline-flex items-center gap-1 font-semibold text-rose-400 hover:text-rose-300 transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Remove Photo
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isEditing && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsEditing(true)}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Details
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Logout
              </Button>
            </div>
          </div>

          {/* Details Section */}
          {isEditing ? (
            <form
              onSubmit={handleSaveDetails}
              className="space-y-4 border-t border-white/[0.07] pt-6"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pf-name" className="text-xs font-semibold text-slate-300">
                    Full Name
                  </label>
                  <Input
                    id="pf-name"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    maxLength={80}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pf-phone" className="text-xs font-semibold text-slate-300">
                    Phone Number
                  </label>
                  <Input
                    id="pf-phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    maxLength={24}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pf-location" className="text-xs font-semibold text-slate-300">
                    Location / City
                  </label>
                  <Input
                    id="pf-location"
                    placeholder="Mumbai, India"
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    maxLength={80}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pf-dob" className="text-xs font-semibold text-slate-300">
                    Date of Birth
                  </label>
                  <Input
                    id="pf-dob"
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="pf-team" className="text-xs font-semibold text-slate-300">
                    Favorite Cricket Team
                  </label>
                  <select
                    id="pf-team"
                    value={form.favoriteTeam}
                    onChange={(e) => setForm((f) => ({ ...f, favoriteTeam: e.target.value }))}
                    className="w-full h-11 rounded-xl bg-navy-900/90 border border-navy-700 px-3.5 text-sm text-white focus:outline-none focus:border-pitch-500 focus:ring-2 focus:ring-pitch-500/25"
                  >
                    <option value="">Select a team</option>
                    {FAVORITE_TEAMS.map((team) => (
                      <option key={team} value={team}>
                        {team}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="pf-bio" className="text-xs font-semibold text-slate-300">
                    Bio
                  </label>
                  <textarea
                    id="pf-bio"
                    rows={3}
                    maxLength={240}
                    placeholder="Tell us about your favorite cricket memories…"
                    value={form.bio}
                    onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                    className="w-full rounded-xl bg-navy-900/90 border border-navy-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-pitch-500 focus:ring-2 focus:ring-pitch-500/25 resize-none"
                  />
                  <p className="text-[10px] text-right text-slate-500 tabular-nums">
                    {form.bio.length}/240
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setIsEditing(false);
                    setForm({
                      name: profile.name || '',
                      phone: profile.phone || '',
                      location: profile.location || '',
                      favoriteTeam: profile.favoriteTeam || '',
                      dateOfBirth: profile.dateOfBirth || '',
                      bio: profile.bio || '',
                    });
                  }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  Cancel
                </Button>
                <Button type="submit" disabled={updateMutation.isPending}>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {updateMutation.isPending ? 'Saving…' : 'Save Changes'}
                </Button>
              </div>
            </form>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 border-t border-white/[0.07] pt-6">
              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <UserIcon className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
                  Full Name
                </span>
                <p className="mt-1 text-sm font-semibold text-white">{profile.name}</p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Mail className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                  Email Address
                </span>
                <p className="mt-1 text-sm font-semibold text-white break-all">
                  {profile.email}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Phone className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  Phone Number
                </span>
                <p className={cn('mt-1 text-sm font-semibold', profile.phone ? 'text-white' : 'text-slate-500')}>
                  {profile.phone || 'Not added'}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                  Location
                </span>
                <p className={cn('mt-1 text-sm font-semibold', profile.location ? 'text-white' : 'text-slate-500')}>
                  {profile.location || 'Not added'}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Flag className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  Favorite Team
                </span>
                <p className={cn('mt-1 text-sm font-semibold', profile.favoriteTeam ? 'text-white' : 'text-slate-500')}>
                  {profile.favoriteTeam || 'Not selected'}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Cake className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                  Date of Birth
                </span>
                <p className={cn('mt-1 text-sm font-semibold', profile.dateOfBirth ? 'text-white' : 'text-slate-500')}>
                  {formattedDob}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5 sm:col-span-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <FileText className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                  Bio
                </span>
                <p className={cn('mt-1 text-sm leading-relaxed', profile.bio ? 'text-slate-200' : 'text-slate-500')}>
                  {profile.bio || 'No bio added yet.'}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  Account Role
                </span>
                <p className="mt-1 text-sm font-semibold text-white">{profile.role}</p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Calendar className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
                  Member Since
                </span>
                <p className="mt-1 text-sm font-semibold text-white">{memberSince}</p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-navy-950/65 px-4 py-3.5 sm:col-span-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Hash className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  User ID
                </span>
                <p className="mt-1 text-xs font-mono text-slate-300 break-all">
                  {profile.id}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ChangePasswordCard />
    </div>
  );
}
