import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, query, where, orderBy, doc, getDoc } from 'firebase/firestore';
import { QuizSession, UserProfile, Topic } from '../types';
import { useAuth } from '../hooks/useAuth';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  BarChart, Bar, Cell, Legend, PieChart, Pie 
} from 'recharts';
import { 
  TrendingUp, CheckCircle2, XCircle, Award, Calendar, 
  Users, BookOpen, Target, ChevronRight, Search, User, 
  ArrowUpRight, ArrowDownRight, Filter, Crown, BarChart2
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '../lib/utils';

export default function Performance() {
  const { user, profile } = useAuth();
  const [sessions, setSessions] = useState<QuizSession[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [topics, setTopics] = useState<Record<string, Topic>>({});
  const [loading, setLoading] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;

      // Fetch topics for lookup
      const topicsSnapshot = await getDocs(collection(db, 'topics'));
      const topicsMap: Record<string, Topic> = {};
      topicsSnapshot.docs.forEach(doc => {
        topicsMap[doc.id] = { id: doc.id, ...doc.data() } as Topic;
      });
      setTopics(topicsMap);

      if (profile?.role === 'admin') {
        // Admin: Fetch all sessions and all students
        const sessionsSnapshot = await getDocs(query(collection(db, 'quizSessions'), orderBy('timestamp', 'desc')));
        setSessions(sessionsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as QuizSession)));

        const usersSnapshot = await getDocs(query(collection(db, 'users'), where('role', '==', 'student')));
        setAllUsers(usersSnapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
      } else {
        // Student: Fetch only their sessions
        const q = query(
          collection(db, 'quizSessions'),
          where('studentId', '==', user.uid),
          orderBy('timestamp', 'desc')
        );
        const snapshot = await getDocs(q);
        setSessions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as QuizSession)));
      }
      setLoading(false);
    };
    fetchData();
  }, [user, profile]);

  const filteredSessions = selectedStudentId 
    ? sessions.filter(s => s.studentId === selectedStudentId)
    : sessions;

  const chartData = [...filteredSessions].reverse().map(s => ({
    date: format(new Date(s.timestamp), 'MMM d'),
    score: s.score,
    accuracy: (s.correctAnswers / s.totalQuestions) * 100
  }));

  const stats = {
    avgScore: filteredSessions.length > 0 
      ? Math.round(filteredSessions.reduce((acc, s) => acc + s.score, 0) / filteredSessions.length) 
      : 0,
    avgAccuracy: filteredSessions.length > 0 
      ? Math.round(filteredSessions.reduce((acc, s) => acc + (s.correctAnswers / s.totalQuestions), 0) / filteredSessions.length * 100) 
      : 0,
    totalQuizzes: filteredSessions.length,
    bestScore: filteredSessions.length > 0 ? Math.max(...filteredSessions.map(s => s.score)) : 0
  };

  const topicPerformance = Object.values(topics).map(topic => {
    const topicSessions = filteredSessions.filter(s => s.topicId === topic.id);
    return {
      name: topic.name,
      avgScore: topicSessions.length > 0 
        ? Math.round(topicSessions.reduce((acc, s) => acc + s.score, 0) / topicSessions.length) 
        : 0,
      count: topicSessions.length
    };
  }).filter(t => t.count > 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold text-slate-900 tracking-tighter font-display flex items-center gap-3">
            {profile?.role === 'admin' ? 'Institutional Analytics' : 'Your Performance'}
            {profile?.isPremium && profile?.role !== 'admin' && (
              <div className="bg-orange-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-orange-200">
                <Crown className="h-4 w-4 text-secondary" />
                <span className="text-[10px] font-black text-secondary uppercase tracking-widest">Premium</span>
              </div>
            )}
          </h1>
          <p className="text-slate-500 font-medium">
            {profile?.role === 'admin' 
              ? 'Comprehensive overview of student progress and topic mastery.' 
              : 'Track your pathology mastery and identify areas for improvement.'}
          </p>
        </div>
        
        {profile?.role === 'admin' && (
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search students..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none w-64"
              />
            </div>
            <select 
              className="px-4 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none bg-white"
              value={selectedStudentId || ''}
              onChange={(e) => setSelectedStudentId(e.target.value || null)}
            >
              <option value="">All Students</option>
              {allUsers.filter(u => u.displayName?.toLowerCase().includes(searchTerm.toLowerCase())).map(u => (
                <option key={u.uid} value={u.uid}>{u.displayName || u.email}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Average Score" 
          value={stats.avgScore} 
          icon={<TrendingUp className="h-6 w-6 text-primary" />}
          color="blue"
        />
        <StatCard 
          title="Avg. Accuracy" 
          value={`${stats.avgAccuracy}%`} 
          icon={<Target className="h-6 w-6 text-emerald-600" />}
          color="emerald"
        />
        <StatCard 
          title="Total Quizzes" 
          value={stats.totalQuizzes} 
          icon={<BookOpen className="h-6 w-6 text-secondary" />}
          color="orange"
        />
        <StatCard 
          title="Best Score" 
          value={stats.bestScore} 
          icon={<Award className="h-6 w-6 text-accent" />}
          color="purple"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Progress Chart */}
        <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2 font-display">
            <TrendingUp className="h-5 w-5 text-primary" />
            Progress Over Time
          </h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} />
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  itemStyle={{ fontWeight: 'bold' }}
                />
                <Line 
                  type="monotone" 
                  dataKey="score" 
                  stroke="#2563eb" 
                  strokeWidth={4} 
                  dot={{ r: 6, fill: '#2563eb', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 8, strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Topic Performance */}
        <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2 font-display">
            <BarChart2 className="h-5 w-5 text-primary" />
            Topic Mastery
          </h3>
          <div className="space-y-6">
            {topicPerformance.length === 0 ? (
              <div className="text-center py-12 text-slate-400 font-medium italic">
                No quiz data available for topics yet.
              </div>
            ) : (
              topicPerformance.map((tp, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="flex justify-between text-sm font-bold">
                    <span className="text-slate-700">{tp.name}</span>
                    <span className="text-primary">{tp.avgScore} pts avg</span>
                  </div>
                  <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                    <div 
                      className="bg-primary h-full rounded-full transition-all duration-1000"
                      style={{ width: `${Math.min(100, (tp.avgScore / 30) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-8 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-xl font-bold text-slate-900 font-display">Recent Quiz Sessions</h3>
          <button className="text-sm font-bold text-primary hover:text-primary-dark flex items-center gap-1">
            Export Data <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-500 text-xs font-bold uppercase tracking-wider">
              <tr>
                <th className="px-8 py-4">Topic</th>
                {profile?.role === 'admin' && <th className="px-8 py-4">Student</th>}
                <th className="px-8 py-4">Date</th>
                <th className="px-8 py-4">Score</th>
                <th className="px-8 py-4">Accuracy</th>
                <th className="px-8 py-4">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSessions.slice(0, 10).map((session) => (
                <tr key={session.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-8 py-5">
                    <span className="font-bold text-slate-900">{topics[session.topicId]?.name || 'Unknown Topic'}</span>
                  </td>
                  {profile?.role === 'admin' && (
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-blue-50 flex items-center justify-center text-primary font-bold text-xs">
                          {allUsers.find(u => u.uid === session.studentId)?.displayName?.[0] || 'U'}
                        </div>
                        <span className="text-sm text-slate-600 font-medium">
                          {allUsers.find(u => u.uid === session.studentId)?.displayName || 'Unknown'}
                        </span>
                      </div>
                    </td>
                  )}
                  <td className="px-8 py-5 text-sm text-slate-500">
                    {format(new Date(session.timestamp), 'MMM d, yyyy HH:mm')}
                  </td>
                  <td className="px-8 py-5">
                    <span className={cn(
                      "font-bold",
                      session.score > 0 ? "text-primary" : "text-red-600"
                    )}>
                      {session.score > 0 ? '+' : ''}{session.score}
                    </span>
                  </td>
                  <td className="px-8 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div 
                          className="bg-emerald-500 h-full" 
                          style={{ width: `${(session.correctAnswers / session.totalQuestions) * 100}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-600">
                        {Math.round((session.correctAnswers / session.totalQuestions) * 100)}%
                      </span>
                    </div>
                  </td>
                  <td className="px-8 py-5">
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-1 text-emerald-600 font-bold text-xs">
                        <CheckCircle2 className="h-3 w-3" /> {session.correctAnswers}
                      </div>
                      <div className="flex items-center gap-1 text-red-600 font-bold text-xs">
                        <XCircle className="h-3 w-3" /> {session.incorrectAnswers}
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, color }: { title: string, value: string | number, icon: React.ReactNode, color: string }) {
  const colors: Record<string, string> = {
    blue: "bg-blue-50 text-primary",
    emerald: "bg-emerald-50 text-emerald-600",
    orange: "bg-orange-50 text-secondary",
    purple: "bg-purple-50 text-accent"
  };

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-all">
      <div className="flex items-center justify-between mb-4">
        <div className={cn("p-3 rounded-2xl", colors[color])}>
          {icon}
        </div>
        <ArrowUpRight className="h-5 w-5 text-slate-300" />
      </div>
      <p className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">{title}</p>
      <p className="text-3xl font-bold text-slate-900 font-display">{value}</p>
    </div>
  );
}
