import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, query, where, orderBy, doc, getDoc } from 'firebase/firestore';
import { QuizSession, UserProfile, Topic } from '../types';
import { useAuth } from '../hooks/useAuth';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  BarChart, Bar, Cell, Legend, PieChart, Pie
} from 'recharts';
import { 
  TrendingUp, CheckCircle2, XCircle, Award, Calendar, 
  Users, BookOpen, Target, ChevronRight, Search, User, 
  ArrowUpRight, ArrowDownRight, Filter, Crown, BarChart2,
  Sparkles, Trophy, Zap, Medal
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05
    }
  }
};

const item = {
  hidden: { y: 20, opacity: 0 },
  show: { y: 0, opacity: 1 }
};

export default function Performance() {
  const { user, profile } = useAuth();
  const [searchParams] = useSearchParams();
  const topicIdParam = searchParams.get('topicId');

  const [sessions, setSessions] = useState<QuizSession[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [topics, setTopics] = useState<Record<string, Topic>>({});
  const [loading, setLoading] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [leaderboard, setLeaderboard] = useState<{ studentName: string, score: number, timestamp: string }[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;

      const topicsSnapshot = await getDocs(collection(db, 'topics'));
      const topicsMap: Record<string, Topic> = {};
      topicsSnapshot.docs.forEach(doc => {
        topicsMap[doc.id] = { id: doc.id, ...doc.data() } as Topic;
      });
      setTopics(topicsMap);

      if (profile?.role === 'admin') {
        const sessionsSnapshot = await getDocs(collection(db, 'quizSessions'));
        const allSessions = sessionsSnapshot.docs
          .map(doc => ({ id: doc.id, ...doc.data() } as QuizSession))
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setSessions(allSessions);

        const usersSnapshot = await getDocs(query(collection(db, 'users'), where('role', '==', 'student')));
        setAllUsers(usersSnapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
      } else {
        const snapshot = await getDocs(query(collection(db, 'quizSessions'), where('studentId', '==', user.uid)));
        const userSessions = snapshot.docs
          .map(doc => ({ id: doc.id, ...doc.data() } as QuizSession))
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setSessions(userSessions);
      }
      setLoading(false);
    };
    fetchData();
  }, [user, profile]);

  useEffect(() => {
    if (topicIdParam && Object.keys(topics).length > 0) {
      setSelectedTopicId(topicIdParam);
    }
  }, [topicIdParam, topics]);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      if (!selectedTopicId) {
        setLeaderboard([]);
        return;
      }

      const snapshot = await getDocs(query(collection(db, 'quizSessions'), where('topicId', '==', selectedTopicId)));
      const topicSessions = snapshot.docs
        .map(doc => doc.data())
        .sort((a, b) => b.score - a.score);
      
      let usersMap: Record<string, string> = {};
      if (allUsers.length > 0) {
        allUsers.forEach(u => usersMap[u.uid] = u.displayName || u.email);
      } else {
        const uniqueStudentIds = Array.from(new Set(topicSessions.map(s => s.studentId)));
        for (const uid of uniqueStudentIds.slice(0, 50)) {
           const userDoc = await getDoc(doc(db, 'users', uid));
           if (userDoc.exists()) {
             const data = userDoc.data() as UserProfile;
             usersMap[uid] = data.displayName || data.email;
           }
        }
      }

      const userBestScores: Record<string, { studentName: string, score: number, timestamp: string }> = {};
      
      topicSessions.forEach(s => {
        if (!userBestScores[s.studentId] || s.score > userBestScores[s.studentId].score) {
          userBestScores[s.studentId] = {
            studentName: usersMap[s.studentId] || 'Anonymous Scholar',
            score: s.score,
            timestamp: s.timestamp
          };
        }
      });

      const sortedLeaderboard = Object.values(userBestScores).sort((a, b) => b.score - a.score);
      setLeaderboard(sortedLeaderboard);
    };

    fetchLeaderboard();
  }, [selectedTopicId, allUsers]);

  const filteredSessions = sessions.filter(s => {
    const studentMatch = selectedStudentId ? s.studentId === selectedStudentId : true;
    const topicMatch = selectedTopicId ? s.topicId === selectedTopicId : true;
    return studentMatch && topicMatch;
  });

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
    const targetStudentSessions = selectedStudentId 
      ? sessions.filter(s => s.studentId === selectedStudentId)
      : profile?.role === 'admin' ? sessions : sessions; 

    const topicSessions = targetStudentSessions.filter(s => s.topicId === topic.id);
    return {
      id: topic.id,
      name: topic.name,
      avgScore: topicSessions.length > 0 
        ? Math.round(topicSessions.reduce((acc, s) => acc + s.score, 0) / topicSessions.length) 
        : 0,
      count: topicSessions.length
    };
  }).filter(t => t.count > 0);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-96 gap-4">
        <div className="relative">
          <div className="h-16 w-16 rounded-full border-4 border-indigo-100 animate-pulse"></div>
          <div className="absolute inset-0 h-16 w-16 rounded-full border-t-4 border-primary animate-spin"></div>
        </div>
        <p className="text-slate-400 font-bold animate-pulse">Analyzing academic data...</p>
      </div>
    );
  }

  return (
    <div className="space-y-10 pb-20 bg-blue-50/50">
      {/* Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col md:flex-row md:items-end justify-between gap-8 px-2"
      >
        <div className="space-y-2">
          <div className="flex items-center gap-2">
             <div className="px-3 py-1 bg-indigo-50 text-primary rounded-lg border border-indigo-100 flex items-center gap-1.5 shadow-sm">
                <BarChart2 className="h-4 w-4" />
                <span className="text-[10px] font-black uppercase tracking-widest leading-none">Insight Engine v1.0</span>
             </div>
             {profile?.isPremium && profile?.role !== 'admin' && (
              <div className="bg-amber-100 px-3 py-1 rounded-lg flex items-center gap-1.5 border border-amber-200">
                <Crown className="h-4 w-4 text-amber-600" />
                <span className="text-[10px] font-black text-amber-600 uppercase tracking-widest">Premium Student</span>
              </div>
            )}
          </div>
          <h1 className="text-5xl font-black text-slate-900 tracking-tight font-display mb-2 drop-shadow-sm">
            {profile?.role === 'admin' ? 'Institutional Intelligence' : 'Performance Blueprint'}
          </h1>
          <p className="text-slate-500 font-medium text-lg max-w-2xl leading-relaxed">
            {profile?.role === 'admin' 
              ? 'Aggregate student progress metrics and curricular efficacy metrics.' 
              : 'Detailed assessment of your pathological mastery and curricular progression.'}
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 p-2 bg-white rounded-2xl border border-slate-100 shadow-sm shadow-indigo-500/5">
          {profile?.role === 'admin' && (
             <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Filter by student..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 bg-slate-50 border border-slate-100 rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none w-48 transition-all focus:w-64"
                />
             </div>
          )}
          
          <select 
            className="px-4 py-2 border border-slate-100 rounded-xl text-sm font-bold focus:ring-2 focus:ring-primary outline-none bg-slate-50"
            value={selectedTopicId || ''}
            onChange={(e) => setSelectedTopicId(e.target.value || null)}
          >
            <option value="">Curriculum Overview</option>
            {Object.values(topics).map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
      </motion.div>

      {/* Stats Cards */}
      <motion.div 
        variants={container}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
      >
        <StatCard 
          title="Curricular Efficacy" 
          value={`${stats.avgAccuracy}%`} 
          subtitle="Accuracy Average"
          icon={<Target className="h-6 w-6" />}
          color="indigo"
          trend="+5.2%"
        />
        <StatCard 
          title="Performance Ceiling" 
          value={stats.bestScore} 
          subtitle="Peak Output"
          icon={<Trophy className="h-6 w-6" />}
          color="amber"
          trend="Top 1%"
        />
        <StatCard 
          title="Learning Sessions" 
          value={stats.totalQuizzes} 
          subtitle="Total Completed"
          icon={<Zap className="h-6 w-6" />}
          color="emerald"
          trend="Active"
        />
        <StatCard 
          title="Composite Mean" 
          value={stats.avgScore} 
          subtitle="Point Average"
          icon={<TrendingUp className="h-6 w-6" />}
          color="rose"
        />
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Main Analytics Block */}
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-8 flex flex-col gap-8"
        >
          {selectedTopicId ? (
            <div className="bg-white rounded-[40px] border border-slate-100 shadow-2xl shadow-indigo-500/5 overflow-hidden flex flex-col">
              <div className="p-10 pb-6 flex items-center justify-between bg-gradient-to-br from-indigo-50 to-white">
                <div>
                    <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mb-1">Competitive Matrix</p>
                    <h3 className="text-3xl font-black text-slate-900 font-display">
                      {topics[selectedTopicId]?.name} Leaderboard
                    </h3>
                </div>
                <div className="h-14 w-14 rounded-2xl bg-white shadow-xl flex items-center justify-center text-primary border border-slate-50">
                  <Trophy className="h-7 w-7" />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto max-h-[500px]">
                {leaderboard.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-24 text-slate-400">
                     <div className="h-20 w-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
                        <Users className="h-10 w-10 opacity-20" />
                     </div>
                     <p className="text-xl font-bold italic">Awaiting first session data...</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-50">
                    <AnimatePresence>
                      {leaderboard.map((entry, idx) => (
                        <motion.div 
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.05 }}
                          key={idx} 
                          className={cn(
                            "px-10 py-6 flex items-center gap-6 group hover:bg-indigo-50/30 transition-all cursor-default",
                            entry.studentName === profile?.displayName && "bg-indigo-50/50"
                          )}
                        >
                          <div className={cn(
                            "h-12 w-12 rounded-2xl flex items-center justify-center font-black text-lg transition-all shadow-sm relative",
                            idx === 0 ? "bg-amber-100 text-amber-600 scale-110 shadow-amber-200/50 ring-2 ring-amber-200" :
                            idx === 1 ? "bg-slate-100 text-slate-600" :
                            idx === 2 ? "bg-orange-100 text-orange-600" : "bg-slate-50 text-slate-300"
                          )}>
                            {idx === 0 ? <Medal className="h-6 w-6" /> : idx === 1 ? <Award className="h-6 w-6" /> : idx === 2 ? <Trophy className="h-5 w-5" /> : idx + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-0.5">
                                <p className="font-black text-lg text-slate-900 truncate">
                                  {entry.studentName}
                                </p>
                                {entry.studentName === profile?.displayName && (
                                  <span className="px-2 py-0.5 bg-primary text-white text-[9px] font-black uppercase rounded-md tracking-widest">You</span>
                                )}
                            </div>
                            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest flex items-center gap-1.5">
                               <Calendar className="h-3 w-3" /> {format(new Date(entry.timestamp), 'MMM d, yyyy')}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-3xl font-black text-primary font-display group-hover:scale-110 transition-transform">{entry.score}</p>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Points Secured</p>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white p-10 rounded-[40px] border border-slate-100 shadow-2xl shadow-indigo-500/5">
              <div className="flex items-center justify-between mb-10">
                <div className="space-y-1">
                    <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Longitudinal Progress</p>
                    <h3 className="text-3xl font-black text-slate-900 font-display">Performance Momentum</h3>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5">
                        <div className="h-3 w-3 rounded-full bg-primary"></div>
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Mastery</span>
                    </div>
                </div>
              </div>
              <div className="h-96">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.15}/>
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis 
                      dataKey="date" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{fill: '#94a3b8', fontSize: 10, fontWeight: 800}} 
                      dy={10}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{fill: '#94a3b8', fontSize: 10, fontWeight: 800}} 
                    />
                    <Tooltip 
                      contentStyle={{ 
                        borderRadius: '24px', 
                        border: 'none', 
                        boxShadow: '0 25px 50px -12px rgb(0 0 0 / 0.15)',
                        padding: '16px'
                      }}
                      itemStyle={{ fontWeight: '900', color: '#4f46e5' }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="score" 
                      stroke="#4f46e5" 
                      strokeWidth={4} 
                      fillOpacity={1} 
                      fill="url(#colorScore)"
                      animationDuration={1500}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="bg-white rounded-[40px] border border-slate-100 shadow-2xl shadow-indigo-500/5 overflow-hidden">
            <div className="p-8 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-xl font-black text-slate-900 font-display">Recent Assessment Feed</h3>
                <span className="text-xs font-black text-slate-400 uppercase tracking-widest bg-slate-50 px-4 py-1.5 rounded-full">Historical Log</span>
            </div>
            <div className="divide-y divide-slate-50">
                {filteredSessions.slice(0, 5).map((session, idx) => (
                    <div key={session.id} className="p-8 flex items-center justify-between hover:bg-slate-50/50 transition-all group">
                        <div className="flex items-center gap-5">
                            <div className="h-14 w-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                <BookOpen className="h-7 w-7" />
                            </div>
                            <div>
                                <h4 className="font-black text-slate-900 text-lg group-hover:text-primary transition-colors">{topics[session.topicId]?.name || 'Assessment'}</h4>
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                                   <Calendar className="h-3 w-3 text-indigo-300" /> {format(new Date(session.timestamp), 'MMM d, h:mm a')}
                                </p>
                            </div>
                        </div>
                        <div className="text-right">
                           <p className="text-2xl font-black text-slate-900 font-display group-hover:scale-110 transition-transform">+{session.score}</p>
                           <div className="flex items-center gap-1 justify-end">
                              <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{Math.round((session.correctAnswers / session.totalQuestions) * 100)}% Acc</span>
                           </div>
                        </div>
                    </div>
                ))}
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-4 flex flex-col gap-8"
        >
          <div className="bg-white p-10 rounded-[40px] border border-slate-100 shadow-2xl shadow-indigo-500/5">
            <h3 className="text-xl font-black text-slate-900 mb-8 flex items-center gap-3 font-display">
              <Zap className="h-6 w-6 text-amber-500" />
              Topic Proficiency
            </h3>
            <div className="space-y-6 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
              {topicPerformance.length === 0 ? (
                <div className="text-center py-12 text-slate-400 font-medium italic">
                  Curriculum engagement required to build topic insights.
                </div>
              ) : (
                topicPerformance.map((tp, idx) => (
                  <button 
                    key={idx} 
                    onClick={() => setSelectedTopicId(tp.id)}
                    className={cn(
                      "w-full text-left space-y-3 p-5 rounded-[28px] transition-all border group",
                      selectedTopicId === tp.id ? "bg-primary border-primary shadow-xl shadow-indigo-200" : "bg-slate-50 border-transparent hover:border-slate-200"
                    )}
                  >
                    <div className="flex justify-between items-center text-sm font-black uppercase tracking-widest">
                      <span className={cn(selectedTopicId === tp.id ? "text-white" : "text-slate-900 group-hover:text-primary")}>{tp.name}</span>
                      <span className={cn(selectedTopicId === tp.id ? "text-indigo-100" : "text-primary")}>{tp.avgScore}pts</span>
                    </div>
                    <div className={cn("w-full h-2.5 rounded-full overflow-hidden", selectedTopicId === tp.id ? "bg-white/20" : "bg-white")}>
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, (tp.avgScore / 30) * 100)}%` }}
                        transition={{ duration: 1.5, delay: 0.5 }}
                        className={cn("h-full rounded-full", selectedTopicId === tp.id ? "bg-white" : "bg-primary")}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                       <p className={cn("text-[9px] font-black uppercase tracking-[0.15em]", selectedTopicId === tp.id ? "text-indigo-100" : "text-slate-400")}>
                         Impact Ratio: {Math.round((tp.avgScore/30)*100)}%
                       </p>
                       <div className={cn("h-6 w-6 rounded-lg flex items-center justify-center transition-all", selectedTopicId === tp.id ? "bg-white/20 text-white" : "bg-white text-slate-300")}>
                          <ChevronRight className="h-4 w-4" />
                       </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="bg-primary rounded-[40px] p-10 text-white relative overflow-hidden shadow-2xl shadow-indigo-200">
             <div className="relative z-10">
                <Sparkles className="h-10 w-10 text-indigo-200 mb-6" />
                <h4 className="text-2xl font-black font-display mb-4 leading-tight">Mastery Reached?</h4>
                <p className="text-indigo-100 font-medium text-sm leading-relaxed mb-8 opacity-90">
                  You've completed {stats.totalQuizzes} assessment cycles. Achieving a composite mean of 80%+ marks the transition to expert level concepts.
                </p>
                <button className="w-full py-4 bg-white text-primary font-black rounded-2xl hover:bg-indigo-50 transition-all flex items-center justify-center gap-3 shadow-xl">
                  Analyze Weak Points
                  <ArrowUpRight className="h-5 w-5" />
                </button>
             </div>
             <div className="absolute -top-10 -right-10 h-64 w-64 bg-indigo-500 rounded-full blur-[80px] opacity-30"></div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function StatCard({ title, value, subtitle, icon, color, trend }: { title: string, value: string | number, subtitle: string, icon: React.ReactNode, color: string, trend?: string }) {
  const colorMap: Record<string, { bg: string, text: string, light: string }> = {
    indigo: { bg: "bg-indigo-600", text: "text-indigo-600", light: "bg-indigo-50" },
    amber: { bg: "bg-amber-600", text: "text-amber-600", light: "bg-amber-50" },
    emerald: { bg: "bg-emerald-600", text: "text-emerald-600", light: "bg-emerald-50" },
    rose: { bg: "bg-rose-600", text: "text-rose-600", light: "bg-rose-50" }
  };

  const theme = colorMap[color] || colorMap.indigo;

  return (
    <motion.div 
      variants={item}
      whileHover={{ y: -8, transition: { duration: 0.2 } }}
      className="bg-white p-8 rounded-[35px] border border-slate-100 shadow-sm hover:shadow-2xl hover:shadow-indigo-500/10 transition-all relative overflow-hidden"
    >
      <div className="flex items-center justify-between mb-8 relative z-10">
        <div className={cn("p-4 rounded-2xl shadow-lg shadow-indigo-100", theme.bg, "text-white")}>
          {icon}
        </div>
        {trend && (
           <div className={cn("px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1", theme.light, theme.text)}>
              <TrendingUp className="h-3 w-3" />
              {trend}
           </div>
        )}
      </div>
      <div className="relative z-10">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">{title}</p>
        <p className="text-4xl font-black text-slate-900 font-display leading-none mb-2">{value}</p>
        <p className="text-xs font-bold text-slate-400 italic">{subtitle}</p>
      </div>
      <div className={cn("absolute -bottom-8 -right-8 h-32 w-32 rounded-full opacity-[0.03] blur-2xl", theme.bg)}></div>
    </motion.div>
  );
}
