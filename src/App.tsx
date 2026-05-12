import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Quiz from './pages/Quiz';
import Performance from './pages/Performance';
import AdminTopics from './pages/AdminTopics';
import AdminQuestions from './pages/AdminQuestions';
import AdminUsers from './pages/AdminUsers';
import PendingVerification from './pages/PendingVerification';
import { useAuth } from './hooks/useAuth';

function ProtectedRoute({ children, role }: { children: React.ReactNode, role?: 'student' | 'admin' }) {
  const { user, profile, loading } = useAuth();

  if (loading) return null;
  if (!user) return <Navigate to="/login" />;
  
  // Verification check: Only students need to be verified to access protected routes
  // Admins are assumed verified or handle their own check
  if (profile?.role === 'student' && !profile?.isVerified) {
    return <Navigate to="/pending-verification" />;
  }

  if (role && profile?.role !== role) return <Navigate to="/dashboard" />;

  return <>{children}</>;
}

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/pending-verification" element={<PendingVerification />} />
        
        <Route path="/" element={
          <ProtectedRoute>
            <Layout>
              <Dashboard />
            </Layout>
          </ProtectedRoute>
        } />

        <Route path="/dashboard" element={
          <ProtectedRoute>
            <Layout>
              <Dashboard />
            </Layout>
          </ProtectedRoute>
        } />

        <Route path="/quiz/:topicId" element={
          <ProtectedRoute>
            <Layout>
              <Quiz />
            </Layout>
          </ProtectedRoute>
        } />

        <Route path="/performance" element={
          <ProtectedRoute>
            <Layout>
              <Performance />
            </Layout>
          </ProtectedRoute>
        } />

        <Route path="/admin/topics" element={
          <ProtectedRoute role="admin">
            <Layout>
              <AdminTopics />
            </Layout>
          </ProtectedRoute>
        } />

        <Route path="/admin/topics/:topicId/questions" element={
          <ProtectedRoute role="admin">
            <Layout>
              <AdminQuestions />
            </Layout>
          </ProtectedRoute>
        } />

        <Route path="/admin/users" element={
          <ProtectedRoute role="admin">
            <Layout>
              <AdminUsers />
            </Layout>
          </ProtectedRoute>
        } />

        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Router>
  );
}
