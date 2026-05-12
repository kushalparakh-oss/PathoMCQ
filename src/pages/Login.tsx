import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db, googleProvider } from '../firebase';
import { signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { BookOpen, Mail, Lock, LogIn, UserPlus, Chrome } from 'lucide-react';
import { cn } from '../lib/utils';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [mobileNo, setMobileNo] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [place, setPlace] = useState('');
  const [state, setState] = useState('');
  const [role, setRole] = useState<'student' | 'admin'>('student');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const navigate = useNavigate();

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegistering) {
        const { user } = await createUserWithEmailAndPassword(auth, email, password);
        const isMasterAdmin = email === 'kushalparakh@gmail.com';
        await setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          email: user.email,
          role: isMasterAdmin ? 'admin' : 'student',
          displayName: displayName || email.split('@')[0],
          mobileNo,
          collegeName,
          place,
          state,
          isVerified: isMasterAdmin, // Master admin is already verified
          isPremium: false,
          createdAt: new Date().toISOString()
        });
      } else {
        const { user } = await signInWithEmailAndPassword(auth, email, password);
        // Master admin can always ensure their role is admin
        if (user.email === 'kushalparakh@gmail.com') {
          await setDoc(doc(db, 'users', user.uid), { role: 'admin', isVerified: true }, { merge: true });
        }
      }
      navigate('/dashboard');
    } catch (err: any) {
      console.error("Auth Error:", err.code, err.message);
      let message = "An unexpected error occurred. Please try again.";
      
      if (err.code === 'auth/invalid-credential') {
        message = "Invalid email or password. If you don't have an account, please click 'Sign Up' below.";
      } else if (err.code === 'auth/user-not-found') {
        message = "No account found with this email. Please sign up first.";
      } else if (err.code === 'auth/wrong-password') {
        message = "Incorrect password. Please try again.";
      } else if (err.code === 'auth/email-already-in-use') {
        message = "An account already exists with this email. Please sign in instead.";
      } else if (err.code === 'auth/weak-password') {
        message = "Password should be at least 6 characters.";
      } else if (err.code === 'auth/popup-closed-by-user') {
        message = "Sign-in window was closed before completion.";
      } else if (err.code === 'auth/operation-not-allowed') {
        message = "This sign-in method is not enabled. Please contact support.";
      }
      
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setError('Please enter your email address first.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setResetSent(true);
      setTimeout(() => setResetSent(false), 5000);
    } catch (err: any) {
      console.error("Reset Error:", err.code);
      setError(err.code === 'auth/user-not-found' ? "No account found with this email." : "Failed to send reset email.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const { user } = await signInWithPopup(auth, googleProvider);
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      const isMasterAdmin = user.email === 'kushalparakh@gmail.com';
      
      if (!userDoc.exists()) {
        await setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          email: user.email,
          role: isMasterAdmin ? 'admin' : 'student',
          displayName: user.displayName,
          photoURL: user.photoURL,
          isPremium: false,
          createdAt: new Date().toISOString()
        });
      } else if (isMasterAdmin) {
        await setDoc(doc(db, 'users', user.uid), { role: 'admin' }, { merge: true });
      }
      navigate('/dashboard');
    } catch (err: any) {
      console.error("Google Auth Error:", err.code, err.message);
      let message = "An unexpected error occurred with Google Sign-In.";
      
      if (err.code === 'auth/popup-closed-by-user') {
        message = "Sign-in window was closed before completion.";
      } else if (err.code === 'auth/popup-blocked') {
        message = "Sign-in popup was blocked by your browser. Please allow popups for this site.";
      } else if (err.code === 'auth/operation-not-allowed') {
        message = "Google Sign-In is not enabled in Firebase. Please enable it in the console.";
      } else if (err.code === 'auth/unauthorized-domain') {
        message = "This domain is not authorized for Google Sign-In. Please add it in Firebase console.";
      } else if (err.code === 'auth/cancelled-popup-request') {
        message = "Sign-in request was cancelled. Please try again.";
      } else if (err.code === 'permission-denied') {
        message = "Access denied. Your account might not have the required permissions.";
      } else if (err.message) {
        message = `Error: ${err.message}`;
      }
      
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-blue-50 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative Background Elements */}
      <div className="absolute top-0 right-0 -mt-20 -mr-20 w-96 h-96 bg-indigo-600 rounded-full opacity-20 blur-[120px]"></div>
      <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-80 h-80 bg-emerald-600 rounded-full opacity-10 blur-[100px]"></div>
      
      <div className="max-w-md w-full space-y-8 glass-card p-10 relative z-10 border-white/10 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto h-20 w-20 bg-indigo-600 rounded-3xl flex items-center justify-center shadow-2xl mb-8 transform -rotate-6">
            <BookOpen className="h-10 w-10 text-white" />
          </div>
          <h2 className="text-4xl font-bold text-slate-900 tracking-tighter font-display">Patho<span className="text-indigo-600">MCQ</span></h2>
          <p className="mt-3 text-sm font-bold text-slate-400 uppercase tracking-widest">
            {isRegistering ? 'Enroll in the Academy' : 'Welcome Back Scholar'}
          </p>
        </div>

        <form className="mt-10 space-y-6" onSubmit={handleAuth}>
          <div className="space-y-4">
            {isRegistering && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
                  <div className="relative">
                    <UserPlus className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="block w-full pl-10 pr-3 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary transition-all bg-slate-50/50"
                      placeholder="John Doe"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Mobile Number</label>
                  <div className="relative">
                    <LogIn className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={mobileNo}
                      onChange={(e) => setMobileNo(e.target.value)}
                      className="block w-full pl-10 pr-3 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary transition-all bg-slate-50/50"
                      placeholder="+91 98765 43210"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Name of College</label>
                  <div className="relative">
                    <BookOpen className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={collegeName}
                      onChange={(e) => setCollegeName(e.target.value)}
                      className="block w-full pl-10 pr-3 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary transition-all bg-slate-50/50"
                      placeholder="Medical College Name"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Place</label>
                    <input
                      type="text"
                      required
                      value={place}
                      onChange={(e) => setPlace(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary transition-all bg-slate-50/50"
                      placeholder="City/Town"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">State</label>
                    <input
                      type="text"
                      required
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary transition-all bg-slate-50/50"
                      placeholder="State"
                    />
                  </div>
                </div>
              </>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full pl-10 pr-3 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary transition-all bg-slate-50/50"
                  placeholder="name@example.com"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-10 pr-3 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary transition-all bg-slate-50/50"
                  placeholder="••••••••"
                />
              </div>
              {!isRegistering && (
                <div className="mt-1 text-right">
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-xs font-semibold text-primary hover:text-primary-dark"
                  >
                    Forgot Password?
                  </button>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-100 text-red-600 text-sm font-medium">
              {error}
            </div>
          )}

          {resetSent && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 text-sm font-medium">
              Password reset email sent! Check your inbox.
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={cn(
              "w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl text-base font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-all shadow-lg shadow-indigo-100",
              loading && "opacity-70 cursor-not-allowed"
            )}
          >
            {loading ? (
              <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : isRegistering ? (
              <><UserPlus className="h-5 w-5" /> Sign Up</>
            ) : (
              <><LogIn className="h-5 w-5" /> Sign In</>
            )}
          </button>
        </form>

        <div className="relative my-8">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200"></div>
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-2 bg-white text-slate-500 font-medium">Or continue with</span>
          </div>
        </div>

        <button
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full flex justify-center items-center gap-3 py-3 px-4 border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 bg-white hover:bg-slate-50 transition-all shadow-sm group"
        >
          <Chrome className="h-5 w-5 text-indigo-600 group-hover:scale-110 transition-transform" />
          Sign in with Google
        </button>

        <div className="text-center mt-6">
          <button
            onClick={() => setIsRegistering(!isRegistering)}
            className="text-sm font-semibold text-primary hover:text-primary-dark transition-colors"
          >
            {isRegistering ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
          </button>
        </div>
      </div>
    </div>
  );
}
