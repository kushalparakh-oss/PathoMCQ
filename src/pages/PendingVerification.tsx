import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { signOut } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { Clock, ShieldAlert, LogOut, Mail, CheckCircle2, Phone, School, MapPin, Globe } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../lib/utils';

export default function PendingVerification() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    mobileNo: profile?.mobileNo || '',
    collegeName: profile?.collegeName || '',
    place: profile?.place || '',
    state: profile?.state || ''
  });

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/login');
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        ...formData,
        updatedAt: new Date().toISOString()
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (error) {
      console.error("Error updating profile:", error);
      alert("Failed to update profile details.");
    } finally {
      setLoading(false);
    }
  };

  const needsProfileCompletion = !profile?.mobileNo || !profile?.collegeName;

  return (
    <div className="min-h-screen bg-blue-50 flex items-center justify-center p-4">
      <div className="max-w-xl w-full bg-white rounded-[40px] p-8 md:p-12 shadow-2xl border border-slate-100 space-y-10 animate-in zoom-in duration-500 overflow-hidden relative">
        <div className="absolute top-0 right-0 p-8">
           <div className={cn(
             "px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2",
             profile?.isVerified ? "bg-emerald-50 text-emerald-600" : "bg-indigo-50 text-indigo-600"
           )}>
             <div className={cn("h-1.5 w-1.5 rounded-full animate-pulse", profile?.isVerified ? "bg-emerald-600" : "bg-indigo-600")}></div>
             {profile?.isVerified ? "Verified" : "Verification Pending"}
           </div>
        </div>

        <div className="text-center space-y-4">
          <div className="bg-indigo-50 w-20 h-20 rounded-3xl flex items-center justify-center mx-auto shadow-sm transform -rotate-6">
            <Clock className="h-10 w-10 text-indigo-600" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 font-display tracking-tight leading-tight pt-4">
            Registration {needsProfileCompletion ? 'Nearly Complete' : 'Under Review'}
          </h1>
          <p className="text-slate-500 font-bold max-w-sm mx-auto">
            Welcome, <span className="text-indigo-600">{profile?.displayName || 'Scholar'}</span>! We are verifying your account details.
          </p>
        </div>

        {needsProfileCompletion ? (
          <div className="space-y-6">
            <div className="bg-amber-50 p-6 rounded-3xl border border-amber-100 flex items-start gap-4">
              <ShieldAlert className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
              <div>
                 <p className="text-sm font-black text-amber-900 uppercase tracking-wide mb-1">Incomplete Profile</p>
                 <p className="text-xs text-amber-700 font-medium leading-relaxed">
                   Please provide your academic details to expedite the verification process. This information helps us confirm your student status.
                 </p>
              </div>
            </div>

            <form onSubmit={handleUpdateProfile} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Mobile Number</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    required
                    type="tel"
                    placeholder="Enter mobile"
                    className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl outline-none focus:ring-2 focus:ring-primary font-bold text-sm"
                    value={formData.mobileNo}
                    onChange={e => setFormData({...formData, mobileNo: e.target.value})}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">College/Institution</label>
                <div className="relative">
                  <School className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    required
                    type="text"
                    placeholder="College name"
                    className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl outline-none focus:ring-2 focus:ring-primary font-bold text-sm"
                    value={formData.collegeName}
                    onChange={e => setFormData({...formData, collegeName: e.target.value})}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Place/City</label>
                <div className="relative">
                  <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    required
                    type="text"
                    placeholder="Your city"
                    className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl outline-none focus:ring-2 focus:ring-primary font-bold text-sm"
                    value={formData.place}
                    onChange={e => setFormData({...formData, place: e.target.value})}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">State</label>
                <div className="relative">
                  <Globe className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    required
                    type="text"
                    placeholder="Your state"
                    className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl outline-none focus:ring-2 focus:ring-primary font-bold text-sm"
                    value={formData.state}
                    onChange={e => setFormData({...formData, state: e.target.value})}
                  />
                </div>
              </div>
              <div className="md:col-span-2 pt-4">
                <button
                  type="submit"
                  disabled={loading}
                  className={cn(
                    "w-full py-4 rounded-2xl font-black transition-all shadow-xl flex items-center justify-center gap-2 disabled:opacity-50",
                    success ? "bg-emerald-600 text-white" : "bg-primary text-white hover:bg-primary-dark shadow-indigo-100"
                  )}
                >
                  {loading ? (
                    <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : success ? (
                    <>
                      <CheckCircle2 className="h-5 w-5" /> Saved Successfully
                    </>
                  ) : (
                    'Complete Registration'
                  )}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-emerald-50 p-6 rounded-3xl border border-emerald-100 flex items-start gap-4">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                 <p className="text-sm font-black text-emerald-900 uppercase tracking-wide mb-1">Profile Details Received</p>
                 <p className="text-xs text-emerald-700 font-medium leading-relaxed">
                   Thank you for completing your profile. Our academic board is now reviewing your credentials. This usually takes 24 hours.
                 </p>
              </div>
            </div>

            <div className="pt-4 space-y-3">
              <button
                onClick={() => window.location.reload()}
                className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-100 flex items-center justify-center gap-2"
              >
                Check Approval Status
              </button>
            </div>
          </div>
        )}

        <div className="pt-8 border-t border-slate-100 flex flex-col md:flex-row items-center justify-between gap-6">
          <p className="text-xs text-slate-400 font-bold flex items-center gap-2">
            <Mail className="h-4 w-4" /> support@pathomcq.com
          </p>
          <button
            onClick={handleSignOut}
            className="text-xs font-black text-slate-400 hover:text-rose-600 uppercase tracking-[0.2em] transition-colors flex items-center gap-2"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
