import React, { useState, useEffect } from 'react';
import { Lock, Eye, EyeOff, ShieldCheck, Smartphone, CheckCircle2, RefreshCw, KeyRound, AlertCircle } from 'lucide-react';
import { getApiUrl } from '../../../api/config';

export default function ProfileSecurityTab({
  currentUser,
  showToast,
  onPasswordUpdated
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const rawPhone = currentUser?.phone || '';
  const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
  const registeredEmail = currentUser?.email && !currentUser.email.includes('@valuelifeessentials.com') ? currentUser.email : '';
  const identifier = cleanPhone || registeredEmail || currentUser?.id;

  // 60-Second Cooldown countdown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // STEP 1: Request OTP on registered mobile number
  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!newPassword || newPassword.length < 6) {
      const err = 'New password must be at least 6 characters long.';
      setErrorMsg(err);
      if (showToast) showToast('error', 'Weak Password', err);
      return;
    }

    if (newPassword !== confirmPassword) {
      const err = 'New password and confirm password do not match.';
      setErrorMsg(err);
      if (showToast) showToast('error', 'Mismatch Error', err);
      return;
    }

    if (!identifier) {
      const err = 'No verified phone number or email found on this account.';
      setErrorMsg(err);
      if (showToast) showToast('error', 'Account Error', err);
      return;
    }

    setIsSendingOtp(true);
    try {
      const res = await fetch(getApiUrl('/api/auth/forgot-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          email: registeredEmail,
          identifier: cleanPhone || registeredEmail
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setOtpSent(true);
        setCooldown(60);
        setSuccessMsg(data.message || `6-digit verification code sent to ${cleanPhone ? `+91 ${cleanPhone}` : registeredEmail}. Valid for 10 minutes.`);
        if (showToast) showToast('success', 'OTP Dispatched 📲', `6-digit code sent to ${cleanPhone ? `+91 ${cleanPhone}` : registeredEmail}`);
      } else {
        const err = data.error || 'Failed to send verification OTP. Please try again.';
        setErrorMsg(err);
        if (showToast) showToast('error', 'OTP Error', err);
      }
    } catch (err) {
      const netErr = 'Network error: Unable to contact OTP server. Please try again.';
      setErrorMsg(netErr);
      if (showToast) showToast('error', 'Connection Error', netErr);
    } finally {
      setIsSendingOtp(false);
    }
  };

  // STEP 2: Verify OTP and save new password
  const handleVerifyAndSavePassword = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanOtpDigits = otp.replace(/\D/g, '').trim();
    if (!cleanOtpDigits || cleanOtpDigits.length !== 6) {
      const err = 'Please enter the complete 6-digit OTP code received on your phone.';
      setErrorMsg(err);
      if (showToast) showToast('error', 'Invalid OTP', err);
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      const err = 'Password must be at least 6 characters.';
      setErrorMsg(err);
      return;
    }

    setIsVerifying(true);
    try {
      const res = await fetch(getApiUrl('/api/auth/reset-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          email: registeredEmail,
          identifier: cleanPhone || registeredEmail,
          otp: cleanOtpDigits,
          new_password: newPassword
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg('🎉 Password created & account secured successfully!');
        if (showToast) showToast('success', 'Password Updated! 🔒', 'Your new password is now active.');
        setNewPassword('');
        setConfirmPassword('');
        setOtp('');
        setOtpSent(false);
        setCooldown(0);
        if (typeof onPasswordUpdated === 'function') {
          onPasswordUpdated();
        }
      } else {
        const err = data.error || 'Invalid or expired OTP. Please check your SMS or resend code.';
        setErrorMsg(err);
        if (showToast) showToast('error', 'Verification Failed', err);
      }
    } catch (err) {
      const netErr = 'Could not verify OTP due to a network error.';
      setErrorMsg(netErr);
      if (showToast) showToast('error', 'Connection Error', netErr);
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-200/80 shadow-sm space-y-6" data-reticle-target="user-profile-security-card">
      {/* HEADER */}
      <div className="border-b pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-[#3b6e14] flex items-center justify-center font-bold text-lg border border-emerald-100">
            🔐
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-gray-900 font-['Outfit']">
              Set Account Password & Security
            </h2>
            <p className="text-xs text-gray-500 font-medium">
              Secure your account with an OTP-verified login password. No old password required.
            </p>
          </div>
        </div>
      </div>

      {/* REGISTERED MOBILE BADGE */}
      <div className="bg-gray-50 border border-gray-200/90 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-700 shadow-2xs">
            <Smartphone size={18} className="text-[#3b6e14]" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 block">
              Registered Verification Contact
            </span>
            <span className="font-mono font-bold text-sm text-gray-900 flex items-center gap-1.5">
              {cleanPhone ? `+91 ${cleanPhone.slice(0, 5)} ${cleanPhone.slice(5)}` : (registeredEmail || 'No mobile linked')}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-100/80 text-emerald-800 border border-emerald-200">
          <ShieldCheck size={14} />
          <span>OTP Verification Protected</span>
        </div>
      </div>

      {/* ERROR ALERT */}
      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <AlertCircle size={16} className="text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* SUCCESS ALERT */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 size={16} className="text-[#3b6e14] shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={otpSent ? handleVerifyAndSavePassword : handleSendOtp} className="space-y-4 max-w-lg text-xs">
        {/* NEW PASSWORD */}
        <div>
          <label className="block text-gray-800 font-extrabold mb-1">
            New Password * (Minimum 6 characters)
          </label>
          <div className="relative">
            <input 
              type={showNewPassword ? 'text' : 'password'} 
              required 
              minLength={6}
              disabled={otpSent}
              placeholder="Create strong new password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full p-3 pr-11 bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-900 focus:bg-white focus:border-[#3b6e14] focus:outline-none transition-colors disabled:opacity-70 disabled:bg-gray-100"
              data-reticle-target="user-security-new-password"
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowNewPassword(!showNewPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
            >
              {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        {/* CONFIRM NEW PASSWORD */}
        <div>
          <label className="block text-gray-800 font-extrabold mb-1">
            Confirm New Password *
          </label>
          <div className="relative">
            <input 
              type={showConfirmPassword ? 'text' : 'password'} 
              required 
              minLength={6}
              disabled={otpSent}
              placeholder="Re-enter password to match"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full p-3 pr-11 bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-900 focus:bg-white focus:border-[#3b6e14] focus:outline-none transition-colors disabled:opacity-70 disabled:bg-gray-100"
              data-reticle-target="user-security-confirm-password"
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
            >
              {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        {/* STEP 2: 6-DIGIT OTP INPUT (APPEARS ONCE OTP IS DISPATCHED) */}
        {otpSent && (
          <div className="bg-emerald-50/70 border-2 border-[#3b6e14]/40 p-4 rounded-2xl space-y-3 animate-fadeIn">
            <div className="flex justify-between items-center">
              <label className="block text-gray-900 font-extrabold text-xs flex items-center gap-1.5">
                <KeyRound size={14} className="text-[#3b6e14]" />
                <span>Enter 6-Digit OTP Code *</span>
              </label>
              <span className="text-[11px] font-bold text-gray-500">
                ⏱️ Valid for 10 minutes
              </span>
            </div>

            <input 
              type="text" 
              required 
              maxLength={6}
              autoFocus
              placeholder="• • • • • •"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full p-3 bg-white border border-gray-300 rounded-xl text-center font-mono font-black text-lg tracking-[0.4em] text-gray-900 focus:border-[#3b6e14] focus:ring-2 focus:ring-[#3b6e14]/20 outline-none"
              data-reticle-target="user-security-otp-input"
            />

            <div className="flex items-center justify-between text-[11px] font-bold pt-1">
              <span className="text-gray-500">Didn't receive the SMS code?</span>
              <button
                type="button"
                disabled={cooldown > 0 || isSendingOtp}
                onClick={handleSendOtp}
                className="text-[#3b6e14] hover:underline cursor-pointer disabled:text-gray-400 disabled:no-underline font-extrabold"
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP Code ↻'}
              </button>
            </div>
          </div>
        )}

        {/* BUTTON ACTIONS */}
        <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
          {!otpSent ? (
            <button
              type="submit"
              disabled={isSendingOtp}
              className="w-full sm:w-auto bg-[#3b6e14] hover:bg-[#2d560f] text-white font-extrabold text-xs px-6 py-3.5 rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              data-reticle-target="user-security-send-otp-btn"
            >
              {isSendingOtp ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Sending Verification Code...</span>
                </>
              ) : (
                <>
                  <Smartphone size={15} />
                  <span>Send OTP to {cleanPhone ? `+91 ${cleanPhone}` : 'Registered Contact'}</span>
                </>
              )}
            </button>
          ) : (
            <>
              <button
                type="submit"
                disabled={isVerifying || otp.length !== 6}
                className="w-full sm:w-auto bg-[#3b6e14] hover:bg-[#2d560f] text-white font-extrabold text-xs px-7 py-3.5 rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                data-reticle-target="user-security-verify-btn"
              >
                {isVerifying ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Verifying Code...</span>
                  </>
                ) : (
                  <>
                    <Lock size={15} />
                    <span>Verify OTP & Save Password 🔒</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtp('');
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className="w-full sm:w-auto px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs cursor-pointer text-center"
              >
                Change Password Inputs
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
