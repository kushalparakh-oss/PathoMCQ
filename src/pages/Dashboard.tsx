import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, query, orderBy, where } from 'firebase/firestore';
import { Topic, TOPIC_CATEGORIES, TopicCategory, CHAPTERS_BY_CATEGORY, QuizSession } from '../types';
import { BookOpen, ArrowLeft, Play, Clock, CheckCircle2, ChevronRight, GraduationCap, Settings, Book, Lock, Crown, Sparkles, Filter, Calendar, Target, Zap } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { subDays, startOfDay, isSameDay, format, differenceInHours, formatDistanceToNow, addHours } from 'date-fns';
import { History, Trophy } from 'lucide-react';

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

export default function Dashboard() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [sessions, setSessions] = useState<QuizSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<TopicCategory | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const { user, profile } = useAuth();

  useEffect(() => {
    const fetchData = async () => {
      const q = query(collection(db, 'topics'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      setTopics(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Topic)));

      if (user) {
        // Simplified query to avoid index requirement
        const sq = query(
          collection(db, 'quizSessions'),
          where('studentId', '==', user.uid)
        );
        const sSnapshot = await getDocs(sq);
        const thirtyDaysAgo = subDays(new Date(), 30);
        const userSessions = sSnapshot.docs
          .map(doc => doc.data() as QuizSession)
          .filter(s => new Date(s.timestamp) >= thirtyDaysAgo);
        
        setSessions(userSessions);
      }
      
      setLoading(false);
    };
    fetchData();
  }, [user]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-96 gap-4">
        <div className="relative">
          <div className="h-16 w-16 rounded-full border-4 border-indigo-100 animate-pulse"></div>
          <div className="absolute inset-0 h-16 w-16 rounded-full border-t-4 border-primary animate-spin"></div>
        </div>
        <p className="text-slate-400 font-bold animate-pulse">Preparing your curriculum...</p>
      </div>
    );
  }

  const filteredTopics = topics.filter(t => 
    (!selectedCategory || t.category === selectedCategory) &&
    (!selectedChapter || t.chapterName === selectedChapter)
  );

  const chaptersForCategory = selectedCategory ? (CHAPTERS_BY_CATEGORY as any)[selectedCategory] || [] : [];
  const isPremium = profile?.isPremium || profile?.role === 'admin';

  // Heatmap calculation
  const last30Days = Array.from({ length: 30 }, (_, i) => subDays(new Date(), 29 - i));
  const activityMap = last30Days.map(date => {
    const dailySessions = sessions.filter(s => isSameDay(new Date(s.timestamp), date));
    return {
      date,
      count: dailySessions.length
    };
  });

  return (
    <div className="space-y-10 pb-20">
      {/* Welcome Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden bg-primary rounded-[40px] p-8 md:p-14 text-white shadow-2xl shadow-indigo-200/50"
      >
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="max-w-xl">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 }}
              className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/10 backdrop-blur-md rounded-full border border-white/20 mb-6"
            >
              <Sparkles className="h-4 w-4 text-indigo-200" />
              <span className="text-xs font-black uppercase tracking-widest text-indigo-50">Academic Dashboard</span>
            </motion.div>
            <h1 className="text-4xl md:text-6xl font-black tracking-tight mb-6 font-display leading-[1.1]">
              Welcome back, <br/>
              <span className="text-indigo-200">{profile?.displayName?.split(' ')[0] || 'Scholar'}</span>!
            </h1>
            <p className="text-indigo-100 text-lg md:text-xl font-medium opacity-90 leading-relaxed max-w-lg mb-10">
              PathoMCQ is ready for your next session. Master high-yield concepts through precision analytics.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link 
                to="/performance" 
                className="inline-flex items-center gap-3 px-8 py-4 bg-white text-primary font-black rounded-2xl hover:bg-indigo-50 transition-all shadow-xl hover:-translate-y-1 active:translate-y-0"
              >
                <CheckCircle2 className="h-6 w-6" />
                View My Progress
              </Link>
              {!isPremium && (
                <Link 
                  to="/pricing" 
                  className="inline-flex items-center gap-3 px-8 py-4 bg-secondary text-white font-black rounded-2xl hover:brightness-110 transition-all shadow-xl shadow-emerald-500/20 hover:-translate-y-1 active:translate-y-0"
                >
                  <Crown className="h-6 w-6" />
                  Unlock Premium
                </Link>
              )}
            </div>
          </div>

          {/* Quick Stats Grid */}
          <div className="hidden lg:grid grid-cols-2 md:grid-cols-4 gap-6 mt-16 pt-12 border-t border-white/10 relative z-10">
            <div className="space-y-1">
              <p className="text-[10px] font-black text-indigo-200 uppercase tracking-[0.2em] mb-1">Topics Solved</p>
              <div className="flex items-center gap-3">
                 <div className="h-10 w-10 bg-white/10 rounded-xl flex items-center justify-center text-white">
                    <BookOpen className="h-5 w-5" />
                 </div>
                 <p className="text-3xl font-black text-white">{new Set(sessions.map(s => s.topicId)).size}</p>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-black text-indigo-200 uppercase tracking-[0.2em] mb-1">Avg Accuracy</p>
              <div className="flex items-center gap-3">
                 <div className="h-10 w-10 bg-white/10 rounded-xl flex items-center justify-center text-white">
                    <Target className="h-5 w-5" />
                 </div>
                 <p className="text-3xl font-black text-white">
                   {sessions.length > 0 ? Math.round(sessions.reduce((acc, s) => acc + (s.correctAnswers / s.totalQuestions), 0) / sessions.length * 100) : 0}%
                 </p>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-black text-indigo-200 uppercase tracking-[0.2em] mb-1">Total Points</p>
              <div className="flex items-center gap-3">
                 <div className="h-10 w-10 bg-white/10 rounded-xl flex items-center justify-center text-white">
                    <Zap className="h-5 w-5" />
                 </div>
                 <p className="text-3xl font-black text-white">
                   {sessions.reduce((acc, s) => acc + s.score, 0)}
                 </p>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-black text-indigo-200 uppercase tracking-[0.2em] mb-1">Solved (30d)</p>
              <div className="flex items-center gap-3">
                 <div className="h-10 w-10 bg-white/10 rounded-xl flex items-center justify-center text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                 </div>
                 <p className="text-3xl font-black text-white">{sessions.length}</p>
              </div>
            </div>
          </div>

          {/* Consistency Heatmap */}
          <div className="hidden lg:block bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-[35px] shadow-2xl">
             <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                   <Calendar className="h-5 w-5 text-indigo-200" />
                   <h4 className="font-black text-white text-sm uppercase tracking-widest">Consistency Map</h4>
                </div>
                <div className="text-[10px] text-indigo-200 font-black uppercase tracking-widest bg-white/10 px-3 py-1 rounded-lg">
                   Last 30 Days
                </div>
             </div>
             
             <div className="grid grid-cols-10 gap-3">
                {activityMap.map((day, idx) => (
                  <div key={idx} className="group relative">
                    <div 
                      className={cn(
                        "h-8 w-8 rounded-lg transition-all duration-300",
                        day.count === 0 ? "bg-white/5 border border-white/5" :
                        day.count === 1 ? "bg-indigo-300 shadow-lg shadow-indigo-400/20" :
                        day.count === 2 ? "bg-indigo-400 shadow-lg shadow-indigo-500/30" :
                        "bg-white shadow-xl shadow-white/20 transform scale-105"
                      )}
                    />
                    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-30">
                       <div className="bg-slate-900 text-white text-[10px] font-black px-3 py-1.5 rounded-lg whitespace-nowrap shadow-2xl border border-slate-700">
                          {format(day.date, 'MMM d')}: {day.count} sessions
                       </div>
                    </div>
                  </div>
                ))}
             </div>
             
             <div className="flex items-center justify-between mt-8 pt-6 border-t border-white/10">
                <div className="flex items-center gap-1.5">
                   <div className="h-2 w-2 rounded-full bg-indigo-500"></div>
                   <div className="text-[10px] font-black text-indigo-100 uppercase tracking-widest">Active Streak</div>
                </div>
                <div className="text-2xl font-black text-white font-display">
                   {activityMap.filter(d => d.count > 0).length} <span className="text-xs text-indigo-200">Days</span>
                </div>
             </div>
          </div>
        </div>
        
        {/* Decorative elements */}
        <div className="absolute top-0 right-0 -mt-20 -mr-20 w-80 h-80 bg-indigo-400 rounded-full opacity-30 blur-[100px]"></div>
        <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-64 h-64 bg-indigo-500 rounded-full opacity-30 blur-[80px]"></div>
        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none p-10 transform translate-x-1/4 translate-y-1/4">
           <GraduationCap className="h-[400px] w-[400px]" />
        </div>
      </motion.div>

      {/* Navigation & Content Wrapper */}
      <div className="space-y-8 px-2">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-2 p-1.5 bg-white rounded-2xl border border-slate-100 shadow-sm w-fit">
            <button 
              onClick={() => { setSelectedCategory(null); setSelectedChapter(null); }}
              className={cn(
                "px-5 py-2.5 rounded-xl transition-all font-bold text-sm",
                !selectedCategory ? "bg-primary text-white shadow-lg shadow-indigo-100" : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"
              )}
            >
              All Categories
            </button>
            {selectedCategory && (
              <>
                <ChevronRight className="h-4 w-4 text-slate-300" />
                <button 
                  onClick={() => setSelectedChapter(null)}
                  className={cn(
                    "px-5 py-2.5 rounded-xl transition-all font-bold text-sm",
                    selectedCategory && !selectedChapter ? "bg-primary text-white shadow-lg shadow-indigo-100" : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {selectedCategory}
                </button>
              </>
            )}
            {selectedChapter && (
              <>
                <ChevronRight className="h-4 w-4 text-slate-300" />
                <span className="px-5 py-2.5 rounded-xl bg-indigo-50 text-primary font-bold text-sm">
                  {selectedChapter}
                </span>
              </>
            )}
          </div>
          
          <div className="flex items-center gap-3">
             <div className="hidden md:flex flex-col items-end">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Current Focus</p>
                <p className="text-sm font-bold text-slate-700">{selectedChapter || selectedCategory || 'Unified Pathology'}</p>
             </div>
             <div className="h-10 w-10 rounded-xl bg-white border border-slate-100 flex items-center justify-center text-primary shadow-sm">
                <BookOpen className="h-5 w-5" />
             </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {!selectedCategory ? (
            <motion.div 
              key="categories"
              variants={container}
              initial="hidden"
              animate="show"
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8"
            >
              {TOPIC_CATEGORIES.map(category => {
                const categoryTopicCount = topics.filter(t => t.category === category).length;
                return (
                  <motion.button
                    variants={item}
                    key={category}
                    onClick={() => setSelectedCategory(category)}
                    className="group relative bg-white p-10 rounded-[35px] border border-slate-100 hover:border-primary/50 hover:shadow-2xl hover:shadow-indigo-500/10 transition-all duration-300 text-left overflow-hidden"
                  >
                    <div className="relative z-10">
                      <div className="bg-indigo-50/50 w-16 h-16 rounded-2xl flex items-center justify-center mb-8 group-hover:bg-primary group-hover:scale-110 transition-all duration-500">
                        <BookOpen className="h-8 w-8 text-primary group-hover:text-white" />
                      </div>
                      <h3 className="text-3xl font-black text-slate-900 mb-3 tracking-tight font-display group-hover:text-primary transition-colors">
                        {category}
                      </h3>
                      <p className="text-slate-500 font-medium mb-8 leading-relaxed">
                        Master the foundations and clinical complexities of {category.toLowerCase()} medicine.
                      </p>
                      <div className="flex items-center justify-between pt-6 border-t border-slate-50">
                        <div className="flex flex-col">
                           <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Curriculum</span>
                           <span className="text-lg font-black text-slate-900">
                             {categoryTopicCount} <span className="text-xs font-bold text-slate-400">modules</span>
                           </span>
                        </div>
                        <div className="h-12 w-12 rounded-2xl bg-slate-50 flex items-center justify-center text-slate-300 group-hover:bg-primary group-hover:text-white transition-all transform group-hover:rotate-45">
                          <ChevronRight className="h-6 w-6" />
                        </div>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </motion.div>
          ) : !selectedChapter ? (
            <motion.div 
              key="chapters"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between px-2">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display flex items-center gap-3">
                  <Book className="h-7 w-7 text-primary" />
                  Course Directory
                </h2>
                <button 
                  onClick={() => setSelectedCategory(null)}
                  className="px-4 py-2 bg-white text-slate-500 font-bold rounded-xl text-sm border border-slate-100 hover:bg-slate-50 flex items-center gap-2 transition-all"
                >
                  <ArrowLeft className="h-4 w-4" /> Change Category
                </button>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {chaptersForCategory.map((chapter, idx) => {
                  const chapterTopicCount = topics.filter(t => t.category === selectedCategory && t.chapterName === chapter).length;
                  return (
                    <motion.button
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      key={chapter}
                      onClick={() => setSelectedChapter(chapter)}
                      className="group bg-white p-7 rounded-3xl border border-slate-100 hover:border-primary/40 hover:shadow-xl hover:shadow-indigo-500/5 transition-all duration-300 text-left flex items-center justify-between"
                    >
                      <div className="flex items-center gap-5">
                        <div className="bg-slate-50 p-4 rounded-2xl group-hover:bg-indigo-50 transition-colors">
                          <Book className="h-7 w-7 text-slate-300 group-hover:text-primary" />
                        </div>
                        <div>
                          <h4 className="text-xl font-bold text-slate-900 group-hover:text-primary transition-colors leading-tight mb-1">
                            {chapter}
                          </h4>
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            <Play className="h-3 w-3" /> {chapterTopicCount} Modules
                          </span>
                        </div>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-300 group-hover:bg-primary group-hover:text-white transition-all">
                        <ChevronRight className="h-5 w-5" />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="topics"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 px-2">
                <div className="space-y-1">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">{selectedCategory} / {selectedChapter}</p>
                    <h2 className="text-3xl font-black text-slate-900 tracking-tight font-display">Specialized Modules</h2>
                </div>
                <button 
                  onClick={() => setSelectedChapter(null)}
                  className="px-5 py-2.5 bg-white text-primary font-bold rounded-xl text-sm border border-slate-100 hover:bg-slate-50 flex items-center gap-2 transition-all self-start md:self-auto"
                >
                  <ArrowLeft className="h-4 w-4" /> Curriculum Directory
                </button>
              </div>

              {filteredTopics.length === 0 ? (
                <div className="text-center py-24 bg-white rounded-[40px] border-2 border-dashed border-slate-100">
                  <div className="h-24 w-24 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                    <BookOpen className="h-10 w-10 text-slate-200" />
                  </div>
                  <h3 className="text-2xl font-black text-slate-900 mb-2">No active modules</h3>
                  <p className="text-slate-500 font-medium">This curriculum section is currently being updated by the medical board.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredTopics.map((topic, idx) => {
                    const isLocked = topic.isPremium && !isPremium;
                    
                    // Cooldown Check
                    const topicSessions = sessions.filter(s => s.topicId === topic.id);
                    const lastSession = topicSessions.length > 0 
                      ? topicSessions.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0]
                      : null;
                    
                    const cooldownActive = lastSession 
                      ? differenceInHours(new Date(), new Date(lastSession.timestamp)) < 48 
                      : false;
                    
                    const cooldownEnd = lastSession 
                      ? addHours(new Date(lastSession.timestamp), 48)
                      : null;

                    return (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: idx * 0.05 }}
                        key={topic.id}
                        className="relative group"
                      >
                        <Link
                          to={isLocked ? '/pricing' : `/quiz/${topic.id}`}
                          className={cn(
                            "bg-white p-8 rounded-[32px] border border-slate-100 hover:border-primary/50 hover:shadow-2xl hover:shadow-indigo-500/10 transition-all duration-300 flex flex-col h-full relative overflow-hidden",
                            (isLocked || (cooldownActive && !isPremium)) && "grayscale-[0.5] opacity-90",
                            cooldownActive && "pointer-events-none"
                          )}
                        >
                          {isLocked && (
                            <div className="absolute top-4 right-4 z-20">
                              <div className="bg-rose-100/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-rose-200 flex items-center gap-2 shadow-sm">
                                <Lock className="h-3.5 w-3.5 text-rose-600" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-rose-600">Premium</span>
                              </div>
                            </div>
                          )}

                          {cooldownActive && (
                            <div className="absolute inset-0 z-30 bg-slate-900/10 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
                               <div className="bg-white/90 backdrop-blur-md p-6 rounded-[30px] border border-slate-200 shadow-2xl scale-90 md:scale-100">
                                  <History className="h-8 w-8 text-primary mx-auto mb-3" />
                                  <p className="text-xs font-black text-slate-900 uppercase tracking-widest mb-1">Cooldown Mode</p>
                                  <p className="text-[10px] font-bold text-slate-500 mb-4 px-4 leading-tight">Restrictive attempt protection active for 48h.</p>
                                  <div className="bg-indigo-50 px-4 py-2 rounded-xl border border-indigo-100">
                                     <p className="text-[9px] font-black text-primary uppercase tracking-widest mb-0.5">Unlocks In</p>
                                     <p className="text-sm font-black text-slate-900">
                                        {cooldownEnd ? formatDistanceToNow(cooldownEnd, { addSuffix: false }) : 'Calculating...'}
                                     </p>
                                  </div>
                               </div>
                            </div>
                          )}
                          
                          <div className="flex items-center gap-4 mb-8">
                            <div className={cn(
                              "p-4 rounded-2xl transition-all duration-500",
                              isLocked ? "bg-slate-100 text-slate-400" : "bg-indigo-50 text-primary group-hover:bg-primary group-hover:text-white group-hover:scale-110"
                            )}>
                              {isLocked ? <Lock className="h-6 w-6" /> : cooldownActive ? <History className="h-6 w-6" /> : <Play className="h-6 w-6" />}
                            </div>
                            <div>
                               <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">MCQ Sequence</p>
                               <div className="flex items-center gap-2">
                                  <span className="text-[9px] font-black text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md uppercase tracking-widest">High Yield</span>
                                  {topicSessions.length > 0 && (
                                    <span className="text-[9px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md uppercase tracking-widest">Solved</span>
                                  )}
                               </div>
                            </div>
                          </div>

                          <h3 className="text-xl font-black text-slate-900 mb-3 group-hover:text-primary transition-colors leading-tight">
                            {topic.name}
                          </h3>
                          <p className="text-slate-500 font-medium text-sm line-clamp-2 flex-1 mb-8 leading-relaxed">
                            {topic.description || 'Comprehensive assessment focused on key pathological mechanisms and clinical correlations.'}
                          </p>

                          {topicSessions.length > 0 && (
                            <div className="mb-6 space-y-2">
                               <div className="flex justify-between items-end">
                                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Proficiency Level</p>
                                  <p className="text-xs font-black text-primary">
                                    {Math.max(...topicSessions.map(s => Math.round((s.correctAnswers / s.totalQuestions) * 100)))}%
                                  </p>
                               </div>
                               <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div 
                                     className="h-full bg-primary rounded-full transition-all duration-1000"
                                     style={{ width: `${Math.max(...topicSessions.map(s => (s.correctAnswers / s.totalQuestions) * 100))}%` }}
                                  />
                               </div>
                            </div>
                          )}
                          
                          <div className="pt-6 border-t border-slate-50 flex items-center justify-between text-[10px] font-black text-slate-400 uppercase tracking-[0.15em]">
                            <div className="flex items-center gap-4">
                              <span className="flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 text-indigo-400" /> 15m
                              </span>
                              <span className="flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> 20 Qs
                              </span>
                            </div>
                            {!isLocked && !cooldownActive && (
                              <ChevronRight className="h-4 w-4 text-primary group-hover:translate-x-1 transition-transform" />
                            )}
                          </div>
                        </Link>

                        {/* Top Right Floating Merit Link */}
                        <Link 
                          to={`/performance?topicId=${topic.id}`}
                          className="absolute -top-2 -right-2 z-40 bg-white border border-slate-100 p-2.5 rounded-xl shadow-lg hover:bg-slate-50 transition-all hover:scale-110 active:scale-95 group/merit"
                          title="View Merit List"
                        >
                           <Trophy className="h-4 w-4 text-amber-500 group-hover/merit:scale-125 transition-transform" />
                        </Link>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
