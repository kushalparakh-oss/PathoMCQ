import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { Topic, TOPIC_CATEGORIES, TopicCategory, CHAPTERS_BY_CATEGORY } from '../types';
import { BookOpen, ArrowLeft, Play, Clock, CheckCircle2, ChevronRight, GraduationCap, Settings, Book, Lock, Crown } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../lib/utils';

export default function Dashboard() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<TopicCategory | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const { profile } = useAuth();

  useEffect(() => {
    const fetchTopics = async () => {
      const q = query(collection(db, 'topics'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      setTopics(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Topic)));
      setLoading(false);
    };
    fetchTopics();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  const filteredTopics = topics.filter(t => 
    (!selectedCategory || t.category === selectedCategory) &&
    (!selectedChapter || t.chapterName === selectedChapter)
  );

  const chaptersForCategory = selectedCategory ? CHAPTERS_BY_CATEGORY[selectedCategory] : [];

  const isPremium = profile?.isPremium || profile?.role === 'admin';

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Welcome Header */}
      <div className="relative overflow-hidden bg-primary rounded-3xl p-8 md:p-12 text-white shadow-2xl shadow-blue-100">
        <div className="relative z-10 max-w-2xl">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tighter mb-4 font-display">
            Welcome back, {profile?.displayName?.split(' ')[0] || 'Scholar'}!
          </h1>
          <p className="text-blue-100 text-lg md:text-xl font-medium opacity-90 leading-relaxed">
            Ready to master pathology? Choose a category below to explore chapters and topics.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link 
              to="/performance" 
              className="inline-flex items-center gap-2 px-6 py-3 bg-white text-primary font-bold rounded-xl hover:bg-blue-50 transition-all shadow-lg"
            >
              <CheckCircle2 className="h-5 w-5" />
              View Progress
            </Link>
            {!isPremium && (
              <Link 
                to="/pricing" 
                className="inline-flex items-center gap-2 px-6 py-3 bg-secondary text-white font-bold rounded-xl hover:opacity-90 transition-all shadow-lg shadow-orange-100"
              >
                <Crown className="h-5 w-5" />
                Upgrade to Premium
              </Link>
            )}
            {profile?.role === 'admin' && (
              <Link 
                to="/admin/topics" 
                className="inline-flex items-center gap-2 px-6 py-3 bg-primary-dark text-white font-bold rounded-xl hover:opacity-90 transition-all border border-blue-400"
              >
                <Settings className="h-5 w-5" />
                Admin Panel
              </Link>
            )}
          </div>
        </div>
        {/* Decorative elements */}
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-64 h-64 bg-blue-500 rounded-full opacity-20 blur-3xl"></div>
        <div className="absolute bottom-0 left-0 -mb-12 -ml-12 w-48 h-48 bg-blue-400 rounded-full opacity-20 blur-2xl"></div>
        <GraduationCap className="absolute right-12 bottom-12 h-32 w-32 text-blue-500 opacity-20 transform rotate-12 hidden lg:block" />
      </div>

      {/* Breadcrumbs / Navigation */}
      <div className="flex items-center gap-2 text-sm font-bold">
        <button 
          onClick={() => { setSelectedCategory(null); setSelectedChapter(null); }}
          className={cn(
            "px-3 py-1.5 rounded-lg transition-all",
            !selectedCategory ? "bg-primary text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
          )}
        >
          Curriculum
        </button>
        {selectedCategory && (
          <>
            <ChevronRight className="h-4 w-4 text-slate-300" />
            <button 
              onClick={() => setSelectedChapter(null)}
              className={cn(
                "px-3 py-1.5 rounded-lg transition-all",
                selectedCategory && !selectedChapter ? "bg-primary text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              )}
            >
              {selectedCategory}
            </button>
          </>
        )}
        {selectedChapter && (
          <>
            <ChevronRight className="h-4 w-4 text-slate-300" />
            <button 
              className="px-3 py-1.5 rounded-lg bg-primary text-white"
            >
              {selectedChapter}
            </button>
          </>
        )}
      </div>

      {/* Main Content Area */}
      <div className="space-y-8">
        {!selectedCategory ? (
          /* Category Selection */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {TOPIC_CATEGORIES.map(category => {
              const categoryTopicCount = topics.filter(t => t.category === category).length;
              return (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className="group bg-white p-8 rounded-3xl border border-slate-100 hover:border-primary hover:shadow-2xl transition-all duration-300 text-left relative overflow-hidden"
                >
                  <div className="relative z-10">
                    <div className="bg-blue-50 w-14 h-14 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-primary transition-colors">
                      <BookOpen className="h-7 w-7 text-primary group-hover:text-white" />
                    </div>
                    <h3 className="text-2xl font-bold text-slate-900 mb-2 tracking-tighter font-display group-hover:text-primary transition-colors">
                      {category}
                    </h3>
                    <p className="text-slate-500 font-medium mb-4">
                      Explore chapters and master high-yield concepts.
                    </p>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-400 bg-slate-50 px-3 py-1 rounded-full">
                        {categoryTopicCount} Topics
                      </span>
                      <ChevronRight className="h-5 w-5 text-slate-300 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                    </div>
                  </div>
                  <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-blue-50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity blur-2xl"></div>
                </button>
              );
            })}
          </div>
        ) : !selectedChapter ? (
          /* Chapter Selection */
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tighter font-display flex items-center gap-3">
                <Book className="h-7 w-7 text-primary" />
                Chapters in {selectedCategory}
              </h2>
              <button 
                onClick={() => setSelectedCategory(null)}
                className="text-sm font-bold text-primary flex items-center gap-1 hover:underline"
              >
                <ArrowLeft className="h-4 w-4" /> Back to Categories
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {chaptersForCategory.map(chapter => {
                const chapterTopicCount = topics.filter(t => t.category === selectedCategory && t.chapterName === chapter).length;
                return (
                  <button
                    key={chapter}
                    onClick={() => setSelectedChapter(chapter)}
                    className="group bg-white p-6 rounded-2xl border border-slate-100 hover:border-primary hover:shadow-xl transition-all duration-300 text-left flex items-center justify-between"
                  >
                    <div className="flex items-center gap-4">
                      <div className="bg-slate-50 p-3 rounded-xl group-hover:bg-blue-50 transition-colors">
                        <Book className="h-6 w-6 text-slate-400 group-hover:text-primary" />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 group-hover:text-primary transition-colors">
                          {chapter}
                        </h4>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                          {chapterTopicCount} Topics Available
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-slate-300 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Topic Selection */
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tighter font-display flex items-center gap-3">
                <Play className="h-7 w-7 text-primary" />
                Topics in {selectedChapter}
              </h2>
              <button 
                onClick={() => setSelectedChapter(null)}
                className="text-sm font-bold text-primary flex items-center gap-1 hover:underline"
              >
                <ArrowLeft className="h-4 w-4" /> Back to Chapters
              </button>
            </div>

            {filteredTopics.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-100">
                <BookOpen className="h-12 w-12 text-slate-200 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-slate-900 mb-2">No topics in this chapter yet</h3>
                <p className="text-slate-500">Ask an admin to add some topics to this chapter.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTopics.map((topic) => {
                  const isLocked = topic.isPremium && !isPremium;
                  return (
                    <Link
                      key={topic.id}
                      to={isLocked ? '/pricing' : `/quiz/${topic.id}`}
                      className={cn(
                        "group bg-white p-6 rounded-2xl border border-slate-100 hover:border-primary hover:shadow-xl transition-all duration-300 flex flex-col h-full relative overflow-hidden",
                        isLocked && "grayscale-[0.5] opacity-90"
                      )}
                    >
                      {isLocked && (
                        <div className="absolute top-3 right-3 z-20">
                          <div className="bg-orange-100 p-1.5 rounded-lg">
                            <Lock className="h-4 w-4 text-secondary" />
                          </div>
                        </div>
                      )}
                      <div className="flex items-center justify-between mb-4">
                        <div className={cn(
                          "p-3 rounded-xl transition-colors",
                          isLocked ? "bg-slate-100 text-slate-400" : "bg-blue-50 text-primary group-hover:bg-primary group-hover:text-white"
                        )}>
                          {isLocked ? <Lock className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                        </div>
                        <div className={cn(
                          "text-[10px] font-bold px-3 py-1 rounded-full",
                          isLocked ? "bg-orange-50 text-secondary" : "bg-blue-50 text-primary"
                        )}>
                          {isLocked ? 'Premium' : 'Start Quiz'}
                        </div>
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mb-2 group-hover:text-primary transition-colors">
                        {topic.name}
                      </h3>
                      <p className="text-slate-500 text-sm line-clamp-2 flex-1 mb-4">
                        {topic.description || 'Master this topic through high-yield MCQs.'}
                      </p>
                      <div className="pt-4 border-t border-slate-50 flex items-center gap-4 text-xs font-bold text-slate-400">
                        <div className="flex items-center gap-1">
                          <Clock className="h-4 w-4" /> 30s / Q
                        </div>
                        <div className="flex items-center gap-1">
                          <CheckCircle2 className="h-4 w-4" /> 20 Questions
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
