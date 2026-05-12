import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';
import { LogOut, User, LayoutDashboard, BookOpen, BarChart2, Settings, Users, Crown } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-blue-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-blue-50 flex flex-col font-sans">
      {/* Navbar */}
      <nav className="bg-white/90 backdrop-blur-lg border-b border-slate-100 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-20">
            <div className="flex items-center">
              <Link to="/" className="flex items-center gap-3 group">
                <div className="bg-midnight p-2.5 rounded-2xl group-hover:scale-110 transition-transform shadow-lg shadow-slate-200">
                  <BookOpen className="h-6 w-6 text-white" />
                </div>
                <span className="text-2xl font-bold text-slate-900 tracking-tighter font-display">Patho<span className="text-primary">MCQ</span></span>
              </Link>
            </div>

            <div className="flex items-center gap-6">
              {user ? (
                <>
                  <div className="hidden md:flex items-center gap-8 mr-4">
                    <Link to="/dashboard" className="text-sm font-bold text-slate-500 hover:text-primary transition-colors relative group">
                      Dashboard
                      <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-primary transition-all group-hover:w-full"></span>
                    </Link>
                    {profile?.role === 'admin' && (
                      <>
                        <Link to="/admin/topics" className="text-sm font-bold text-slate-500 hover:text-primary transition-colors relative group">
                          Topics
                          <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-primary transition-all group-hover:w-full"></span>
                        </Link>
                        <Link to="/admin/users" className="text-sm font-bold text-slate-500 hover:text-primary transition-colors relative group">
                          Students
                          <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-primary transition-all group-hover:w-full"></span>
                        </Link>
                      </>
                    )}
                    <Link to="/performance" className="text-sm font-bold text-slate-500 hover:text-primary transition-colors relative group">
                      Performance
                      <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-primary transition-all group-hover:w-full"></span>
                    </Link>
                  </div>
                  
                  <div className="flex items-center gap-4 pl-6 border-l border-slate-200">
                    <div className="text-right hidden sm:block">
                      <div className="flex items-center gap-1.5 justify-end">
                        <p className="text-sm font-black text-slate-900">{profile?.displayName?.split(' ')[0] || user.email?.split('@')[0]}</p>
                        {profile?.isPremium && <Crown className="h-3 w-3 text-amber-500 fill-amber-500" />}
                      </div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{profile?.role}</p>
                    </div>
                    <button
                      onClick={handleSignOut}
                      className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100"
                      title="Sign Out"
                    >
                      <LogOut className="h-5 w-5" />
                    </button>
                  </div>
                </>
              ) : (
                <Link
                  to="/login"
                  className="btn-primary py-2 px-6"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-sm text-slate-500">© 2026 PathoMCQ - Pathology Mastery Platform</p>
        </div>
      </footer>
    </div>
  );
}
