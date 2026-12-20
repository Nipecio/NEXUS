import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Mail,
  RefreshCw,
} from 'lucide-react';
import type { AuthConfigState, AuthView } from '../../types/nexus';
import {
  formatAuthError,
  getAuthCallbackUrl,
  getPasswordChecks,
  getPasswordResetRedirectUrl,
  getRememberMePreference,
  getSupabaseClient,
  isEmailNotConfirmedError,
  setRememberMePreference,
  validateEmail,
} from '../../lib/supabase';
import { NexusMark } from '../../lib/icons';
import { Button, Input } from '../ui/Primitives';

interface AuthPageProps {
  config: AuthConfigState;
  initialView?: AuthView;
  initialEmail?: string;
  externalMessage?: string | null;
  onRetryConfig: () => void;
  onAuthenticated: () => void;
  onPasswordUpdated: () => void;
}

const SLIDE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function AuthPage({
  config,
  initialView = 'login',
  initialEmail = '',
  externalMessage = null,
  onRetryConfig,
  onAuthenticated,
  onPasswordUpdated,
}: AuthPageProps) {
  const [view, setView] = useState<AuthView>(initialView);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(() => getRememberMePreference());

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(externalMessage);
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState(initialEmail);
  const [forgotSent, setForgotSent] = useState(false);

  // Field-level inline validation errors
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  // Sync when parent transitions view (e.g., PASSWORD_RECOVERY callback)
  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    if (externalMessage) {
      setSuccessMessage(externalMessage);
    }
  }, [externalMessage]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const isSignupPosition = view === 'signup';
  const isConfigReady = config.status === 'ready';
  const passwordChecks = getPasswordChecks(password);

  const switchView = (next: AuthView) => {
    setError(null);
    setSuccessMessage(null);
    setFieldErrors({});
    setNeedsVerificationEmail(null);
    if (next !== 'reset') {
      setPassword('');
      setConfirmPassword('');
    }
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (next === 'forgot') {
      setForgotSent(false);
    }
    setView(next);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMessage(null);
    setNeedsVerificationEmail(null);

    const nextFieldErrors: typeof fieldErrors = {};
    if (!validateEmail(email)) {
      nextFieldErrors.email = 'Enter a valid email address.';
    }
    if (!password) {
      nextFieldErrors.password = 'Enter your password.';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }
    setFieldErrors({});

    if (!isConfigReady) {
      setError('Configure SUPABASE_URL and SUPABASE_KEY to sign in.');
      return;
    }

    setSubmitting(true);
    try {
      setRememberMePreference(rememberMe);
      const client = await getSupabaseClient();
      if (!client) {
        setError('Supabase client is unavailable.');
        return;
      }

      const { data, error: authError } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        const msg = formatAuthError(authError);
        setError(msg);
        if (isEmailNotConfirmedError(authError.message)) {
          setNeedsVerificationEmail(email.trim());
        }
        return;
      }

      if (data.user && !data.user.email_confirmed_at) {
        await client.auth.signOut();
        setPendingEmail(email.trim());
        setError('Your email address has not been verified yet.');
        setNeedsVerificationEmail(email.trim());
        return;
      }

      onAuthenticated();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMessage(null);

    const nextFieldErrors: typeof fieldErrors = {};
    if (!validateEmail(email)) {
      nextFieldErrors.email = 'Enter a valid email address.';
    }
    if (!passwordChecks.valid) {
      nextFieldErrors.password = 'Use at least 8 characters including a letter and a number.';
    }
    if (!confirmPassword) {
      nextFieldErrors.confirmPassword = 'Confirm your password.';
    } else if (confirmPassword !== password) {
      nextFieldErrors.confirmPassword = 'Passwords do not match.';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }
    setFieldErrors({});

    if (!isConfigReady) {
      setError('Configure SUPABASE_URL and SUPABASE_KEY to create an account.');
      return;
    }

    setSubmitting(true);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        setError('Supabase client is unavailable.');
        return;
      }

      const targetEmail = email.trim();
      const { data, error: signUpError } = await client.auth.signUp({
        email: targetEmail,
        password,
        options: {
          emailRedirectTo: getAuthCallbackUrl(),
        },
      });

      if (signUpError) {
        setError(formatAuthError(signUpError));
        return;
      }

      // Supabase returns empty identities if email confirmation is enabled and user already exists
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError('An account with this email already exists. Try signing in instead.');
        return;
      }

      // If email verification is required (standard), user has no active session yet
      if (data.session && data.user?.email_confirmed_at) {
        onAuthenticated();
        return;
      }

      // Ensure no unverified session lingers
      if (data.session && !data.user?.email_confirmed_at) {
        await client.auth.signOut();
      }

      setPendingEmail(targetEmail);
      setPassword('');
      setConfirmPassword('');
      setResendCooldown(30);
      setView('verify');
      setSuccessMessage('Verification email sent. Check your inbox to activate your account.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async (targetEmailArg?: string) => {
    const targetEmail = (targetEmailArg || pendingEmail || email).trim();
    if (!targetEmail || resending || resendCooldown > 0) return;

    if (!isConfigReady) {
      setError('Configure SUPABASE_URL and SUPABASE_KEY to resend verification emails.');
      return;
    }

    setResending(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        setError('Supabase client is unavailable.');
        return;
      }
      const { error: resendErr } = await client.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: {
          emailRedirectTo: getAuthCallbackUrl(),
        },
      });
      if (resendErr) {
        setError(formatAuthError(resendErr));
        return;
      }
      setPendingEmail(targetEmail);
      setResendCooldown(45);
      setSuccessMessage(`Verification email resent to ${targetEmail}.`);
      if (view !== 'verify') {
        setView('verify');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setResending(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMessage(null);

    if (!validateEmail(email)) {
      setFieldErrors({ email: 'Enter a valid email address.' });
      return;
    }
    setFieldErrors({});

    if (!isConfigReady) {
      setError('Configure SUPABASE_URL and SUPABASE_KEY to send recovery emails.');
      return;
    }

    setSubmitting(true);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        setError('Supabase client is unavailable.');
        return;
      }
      const { error: resetErr } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: getPasswordResetRedirectUrl(),
      });
      if (resetErr) {
        setError(formatAuthError(resetErr));
        return;
      }
      setPendingEmail(email.trim());
      setForgotSent(true);
      setResendCooldown(45);
      setSuccessMessage('If an account matches this email, a recovery link has been sent.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMessage(null);

    const nextFieldErrors: typeof fieldErrors = {};
    if (!passwordChecks.valid) {
      nextFieldErrors.password = 'Use at least 8 characters including a letter and a number.';
    }
    if (!confirmPassword) {
      nextFieldErrors.confirmPassword = 'Confirm your new password.';
    } else if (confirmPassword !== password) {
      nextFieldErrors.confirmPassword = 'Passwords do not match.';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }
    setFieldErrors({});

    if (!isConfigReady) {
      setError('Supabase client is unavailable.');
      return;
    }

    setSubmitting(true);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        setError('Supabase client is unavailable.');
        return;
      }
      const { error: updateErr } = await client.auth.updateUser({ password });
      if (updateErr) {
        setError(formatAuthError(updateErr));
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onPasswordUpdated();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const renderConfigNotice = () => {
    if (config.status === 'loading') {
      return (
        <div className="mb-6 rounded-md border border-[#1C1C1C] bg-[#080808] px-3.5 py-2.5 flex items-center gap-2.5">
          <RefreshCw className="w-3.5 h-3.5 text-[#888888] animate-spin shrink-0" />
          <p className="text-[12px] text-[#A1A1A1]">Checking authentication configuration...</p>
        </div>
      );
    }
    if (config.status === 'error') {
      return (
        <div className="mb-6 rounded-md border border-[#2C2C2C] bg-[#080808] p-3.5">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#D99B52] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-medium text-white">
                {config.reason === 'service_role_detected'
                  ? 'Publishable key required'
                  : 'Supabase connection not configured'}
              </p>
              <p className="mt-1 text-[12px] text-[#A1A1A1] leading-relaxed">{config.message}</p>
              <div className="mt-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={onRetryConfig}
                  className="text-[12px] font-medium text-white underline underline-offset-4 hover:text-[#CCCCCC] transition-colors cursor-pointer"
                >
                  Recheck configuration
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  const renderFormContent = () => {
    if (view === 'verify') {
      return (
        <div className="w-full max-w-[380px]">
          <div className="w-10 h-10 rounded-md bg-[#0D0D0D] border border-[#1C1C1C] flex items-center justify-center text-white mb-6">
            <Mail className="w-4.5 h-4.5" strokeWidth={1.6} />
          </div>

          <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-white leading-tight">
            Check your inbox.
          </h1>
          <p className="mt-2 text-[14px] text-[#A1A1A1] leading-relaxed">
            We sent a verification link to{' '}
            <span className="text-white font-medium break-all">{pendingEmail || email}</span>.
            Open the link to verify your email and enter your workspace.
          </p>

          {error && (
            <div className="mt-5 rounded-md border border-[#3E1F1F] bg-[#100808] px-3.5 py-2.5 text-[12.5px] text-[#E57373] leading-snug">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mt-5 rounded-md border border-[#1F3527] bg-[#08110B] px-3.5 py-2.5 text-[12.5px] text-[#8BC99B] leading-snug">
              {successMessage}
            </div>
          )}

          <div className="mt-7 flex flex-col gap-3">
            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              loading={resending}
              disabled={resendCooldown > 0 || !isConfigReady}
              onClick={() => handleResendVerification(pendingEmail || email)}
            >
              {resendCooldown > 0
                ? `Resend email in ${resendCooldown}s`
                : 'Resend verification email'}
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="lg"
              fullWidth
              onClick={() => switchView('login')}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to log in
            </Button>
          </div>

          <p className="mt-6 text-[12px] text-[#666666] leading-relaxed">
            Did not receive the email? Check your spam or junk folder, or wait a moment before resending.
          </p>
        </div>
      );
    }

    if (view === 'forgot') {
      return (
        <div className="w-full max-w-[380px]">
          <button
            type="button"
            onClick={() => switchView('login')}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-[#A1A1A1] hover:text-white transition-colors mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to log in
          </button>

          <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-white leading-tight">
            {forgotSent ? 'Recovery link sent.' : 'Reset password.'}
          </h1>
          <p className="mt-2 text-[14px] text-[#A1A1A1] leading-relaxed">
            {forgotSent
              ? `Check ${pendingEmail || email} for a link to set a new password.`
              : 'Enter the email address for your NEXUS account and we will send a recovery link.'}
          </p>

          {renderConfigNotice()}

          {error && (
            <div className="mt-5 rounded-md border border-[#3E1F1F] bg-[#100808] px-3.5 py-2.5 text-[12.5px] text-[#E57373] leading-snug">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mt-5 rounded-md border border-[#1F3527] bg-[#08110B] px-3.5 py-2.5 text-[12.5px] text-[#8BC99B] leading-snug">
              {successMessage}
            </div>
          )}

          {!forgotSent ? (
            <form onSubmit={handleForgotPassword} noValidate className="mt-7 space-y-4">
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="you@domain.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                }}
                error={fieldErrors.email}
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!isConfigReady}
              >
                Send recovery link
              </Button>
            </form>
          ) : (
            <div className="mt-7 space-y-3">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={resendCooldown > 0 || !isConfigReady}
                onClick={handleForgotPassword}
              >
                {resendCooldown > 0
                  ? `Resend link in ${resendCooldown}s`
                  : 'Resend recovery email'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="lg"
                fullWidth
                onClick={() => switchView('login')}
              >
                Return to log in
              </Button>
            </div>
          )}
        </div>
      );
    }

    if (view === 'reset') {
      return (
        <div className="w-full max-w-[380px]">
          <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-white leading-tight">
            Set a new password.
          </h1>
          <p className="mt-2 text-[14px] text-[#A1A1A1] leading-relaxed">
            Choose a strong new password for your NEXUS account.
          </p>

          {error && (
            <div className="mt-5 rounded-md border border-[#3E1F1F] bg-[#100808] px-3.5 py-2.5 text-[12.5px] text-[#E57373] leading-snug">
              {error}
            </div>
          )}

          <form onSubmit={handleUpdatePassword} noValidate className="mt-7 space-y-4">
            <Input
              label="New password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              }}
              error={fieldErrors.password}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="p-1 text-[#666666] hover:text-white transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
            />

            <PasswordRequirements checks={passwordChecks} visible={password.length > 0} />

            <Input
              label="Confirm new password"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                }
              }}
              error={fieldErrors.confirmPassword}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="p-1 text-[#666666] hover:text-white transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              }
            />

            <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
              Update password
            </Button>
          </form>
        </div>
      );
    }

    if (view === 'signup') {
      return (
        <div className="w-full max-w-[380px]">
          <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-white leading-tight">
            Create your account.
          </h1>
          <p className="mt-2 text-[14px] text-[#A1A1A1]">
            Start organizing your workspace with NEXUS.
          </p>

          <div className="mt-6">{renderConfigNotice()}</div>

          {error && (
            <div className="mb-4 rounded-md border border-[#3E1F1F] bg-[#100808] px-3.5 py-2.5 text-[12.5px] text-[#E57373] leading-snug">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mb-4 rounded-md border border-[#1F3527] bg-[#08110B] px-3.5 py-2.5 text-[12.5px] text-[#8BC99B] leading-snug">
              {successMessage}
            </div>
          )}

          <form onSubmit={handleSignup} noValidate className="space-y-4">
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@domain.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
              }}
              error={fieldErrors.email}
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              }}
              error={fieldErrors.password}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="p-1 text-[#666666] hover:text-white transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
            />

            <PasswordRequirements checks={passwordChecks} visible={password.length > 0} />

            <Input
              label="Confirm password"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                }
              }}
              error={fieldErrors.confirmPassword}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="p-1 text-[#666666] hover:text-white transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              }
            />

            <div className="pt-1">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!isConfigReady}
              >
                Create account
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </form>

          <p className="mt-6 text-[13px] text-[#A1A1A1]">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => switchView('login')}
              className="text-white font-medium hover:underline underline-offset-4 cursor-pointer"
            >
              Log in
            </button>
          </p>
        </div>
      );
    }

    // Default: Login view
    return (
      <div className="w-full max-w-[380px]">
        <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-white leading-tight">
          Welcome back.
        </h1>
        <p className="mt-2 text-[14px] text-[#A1A1A1]">
          Sign in to continue to your workspace.
        </p>

        <div className="mt-6">{renderConfigNotice()}</div>

        {error && (
          <div className="mb-4 rounded-md border border-[#3E1F1F] bg-[#100808] px-3.5 py-2.5 text-[12.5px] text-[#E57373] leading-snug">
            <p>{error}</p>
            {needsVerificationEmail && (
              <button
                type="button"
                disabled={resending || resendCooldown > 0}
                onClick={() => handleResendVerification(needsVerificationEmail)}
                className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-medium text-white underline underline-offset-4 hover:text-[#CCCCCC] disabled:opacity-50 cursor-pointer"
              >
                {resending
                  ? 'Sending...'
                  : resendCooldown > 0
                    ? `Resend available in ${resendCooldown}s`
                    : 'Resend verification email'}
              </button>
            )}
          </div>
        )}

        {successMessage && (
          <div className="mb-4 rounded-md border border-[#1F3527] bg-[#08110B] px-3.5 py-2.5 text-[12.5px] text-[#8BC99B] leading-snug">
            {successMessage}
          </div>
        )}

        <form onSubmit={handleLogin} noValidate className="space-y-4">
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@domain.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
            }}
            error={fieldErrors.email}
          />

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
            }}
            error={fieldErrors.password}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="p-1 text-[#666666] hover:text-white transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />

          <div className="flex items-center justify-between gap-3 pt-0.5">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="sr-only"
              />
              <span
                className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center transition-colors ${
                  rememberMe ? 'bg-white border-white text-black' : 'bg-[#080808] border-[#2B2B2B]'
                }`}
              >
                {rememberMe && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
              </span>
              <span className="text-[12.5px] text-[#A1A1A1]">Remember me</span>
            </label>

            <button
              type="button"
              onClick={() => switchView('forgot')}
              className="text-[12.5px] text-[#A1A1A1] hover:text-white transition-colors cursor-pointer"
            >
              Forgot password?
            </button>
          </div>

          <div className="pt-1">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!isConfigReady}
            >
              Sign in
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </form>

        <p className="mt-6 text-[13px] text-[#A1A1A1]">
          Don&apos;t have an account?{' '}
          <button
            type="button"
            onClick={() => switchView('signup')}
            className="text-white font-medium hover:underline underline-offset-4 cursor-pointer"
          >
            Sign up
          </button>
        </p>
      </div>
    );
  };

  return (
    <div className="relative w-full min-h-screen bg-black text-white overflow-hidden">
      {/* Desktop: Two-panel horizontal sliding stage */}
      <div className="hidden lg:block relative w-full h-screen bg-black overflow-hidden">
        {/* Form Panel — Slides from LEFT (0%) to RIGHT (100%) on Sign up */}
        <motion.section
          initial={false}
          animate={{ x: isSignupPosition ? '100%' : '0%' }}
          transition={{ duration: 0.44, ease: SLIDE_EASE }}
          className="absolute inset-y-0 left-0 w-1/2 h-full bg-black z-10 flex flex-col justify-between p-12 xl:p-16 will-change-transform"
        >
          {/* Top Brand Mark */}
          <div className="flex items-center gap-2.5">
            <NexusMark className="w-9 h-8" />
            <span className="text-[14px] font-semibold tracking-[0.06em] text-white">NEXUS</span>
          </div>

          {/* Animated Form Content */}
          <div className="flex-1 flex items-center justify-center py-8">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                initial={{ opacity: 0, x: isSignupPosition ? 14 : -14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: isSignupPosition ? -14 : 14 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="w-full flex justify-center"
              >
                {renderFormContent()}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Quiet Footer */}
          <div className="flex items-center justify-between text-[12px] text-[#666666]">
            <span>Personal workspace</span>
            <span>End-to-end verified auth</span>
          </div>
        </motion.section>

        {/* Branding Panel — Slides from RIGHT (100%) to LEFT (0%) on Sign up */}
        <motion.aside
          initial={false}
          animate={{ x: isSignupPosition ? '0%' : '100%' }}
          transition={{ duration: 0.44, ease: SLIDE_EASE }}
          className={`absolute inset-y-0 left-0 w-1/2 h-full bg-[#040404] z-20 flex flex-col justify-between p-12 xl:p-16 will-change-transform ${
            isSignupPosition ? 'border-r border-[#1C1C1C]' : 'border-l border-[#1C1C1C]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#666666]">Workspace architecture</span>
            <span className="text-[12px] font-mono text-[#525252]">01</span>
          </div>

          {/* Minimal Monochrome Geometric Visual Composition */}
          <div className="relative flex flex-col items-start justify-center flex-1 py-10 max-w-[460px]">
            <MonochromeArchitecture />

            <h2 className="mt-10 text-[30px] xl:text-[34px] font-semibold tracking-[-0.03em] text-white leading-[1.15]">
              Quiet precision for everything you work with.
            </h2>
            <p className="mt-4 text-[14.5px] text-[#A1A1A1] leading-relaxed max-w-[400px]">
              Applications, nested collections, projects, bookmarks, and files unified inside a single focused environment.
            </p>
          </div>

          <div className="flex items-center gap-6 text-[12px] text-[#666666] border-t border-[#1C1C1C] pt-5">
            <span>Nested organization</span>
            <span aria-hidden="true">·</span>
            <span>Instant command search</span>
            <span aria-hidden="true">·</span>
            <span>Keyboard first</span>
          </div>
        </motion.aside>
      </div>

      {/* Tablet / Mobile: Clean responsive single-panel black layout */}
      <div className="lg:hidden min-h-screen w-full bg-black flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center gap-2.5">
          <NexusMark className="w-9 h-8" />
          <span className="text-[14px] font-semibold tracking-[0.06em] text-white">NEXUS</span>
        </div>

        <div className="flex-1 flex items-center justify-center py-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex justify-center"
            >
              {renderFormContent()}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="text-center text-[12px] text-[#666666]">
          NEXUS personal workspace
        </div>
      </div>
    </div>
  );
}

function PasswordRequirements({
  checks,
  visible,
}: {
  checks: { length: boolean; letter: boolean; number: boolean; valid: boolean };
  visible: boolean;
}) {
  if (!visible) return null;
  const items = [
    { ok: checks.length, label: '8+ characters' },
    { ok: checks.letter, label: 'Letter' },
    { ok: checks.number, label: 'Number' },
  ];
  return (
    <div className="flex items-center flex-wrap gap-x-3.5 gap-y-1 text-[11.5px]">
      {items.map((item) => (
        <span
          key={item.label}
          className={`inline-flex items-center gap-1 transition-colors ${
            item.ok ? 'text-[#8BC99B]' : 'text-[#666666]'
          }`}
        >
          <Check className={`w-3 h-3 ${item.ok ? 'opacity-100' : 'opacity-30'}`} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

function MonochromeArchitecture() {
  return (
    <svg
      viewBox="0 0 360 180"
      className="w-full max-w-[340px] h-auto"
      fill="none"
      aria-hidden="true"
    >
      {/* Subtle monochrome structural wireframe mimicking a workspace canvas */}
      <rect x="0.5" y="0.5" width="359" height="179" rx="6" fill="#080808" stroke="#1C1C1C" />
      <line x1="76" y1="1" x2="76" y2="179" stroke="#1C1C1C" />
      {/* Sidebar lines */}
      <rect x="14" y="16" width="16" height="16" rx="3" stroke="#444444" strokeWidth="1.2" />
      <line x1="36" y1="24" x2="60" y2="24" stroke="#666666" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="14" y1="52" x2="54" y2="52" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
      <line x1="14" y1="68" x2="48" y2="68" stroke="#2D2D2D" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="14" y1="84" x2="58" y2="84" stroke="#2D2D2D" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="14" y1="100" x2="42" y2="100" stroke="#2D2D2D" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="14" y1="126" x2="50" y2="126" stroke="#222222" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="14" y1="142" x2="44" y2="142" stroke="#222222" strokeWidth="1.5" strokeLinecap="round" />
      {/* Main workspace minimal wireframe */}
      <line x1="96" y1="28" x2="176" y2="28" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
      <line x1="96" y1="42" x2="230" y2="42" stroke="#333333" strokeWidth="1.5" strokeLinecap="round" />
      {/* 4 clean app tiles */}
      <rect x="96" y="64" width="52" height="40" rx="4" fill="#0D0D0D" stroke="#232323" />
      <rect x="158" y="64" width="52" height="40" rx="4" fill="#0D0D0D" stroke="#232323" />
      <rect x="220" y="64" width="52" height="40" rx="4" fill="#0D0D0D" stroke="#232323" />
      <rect x="282" y="64" width="56" height="40" rx="4" fill="#0D0D0D" stroke="#1C1C1C" strokeDasharray="3 3" />
      {/* Minimal nested list rows */}
      <line x1="96" y1="124" x2="338" y2="124" stroke="#1C1C1C" />
      <line x1="96" y1="140" x2="184" y2="140" stroke="#4D4D4D" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="96" y1="154" x2="338" y2="154" stroke="#161616" />
      <line x1="112" y1="166" x2="206" y2="166" stroke="#2B2B2B" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="304" y="18" width="34" height="16" rx="3" fill="#0D0D0D" stroke="#262626" />
    </svg>
  );
}
